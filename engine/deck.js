// engine/deck.js: the presentation runtime.
// Owns the scenes, the beat clock, navigation, transitions, the render loop,
// adaptive quality and error isolation. See docs/SCENE_API.md for the contract
// a scene module follows.
import * as THREE from 'three';
import * as M from './math.js';
import { GLSL } from './glsl.js';
import { createGfx } from './gfx.js';
import { createView } from './view.js';
import { createTextSystem } from './text.js';
import { createCameraKit, raySphere } from './camera.js';
import { createTransitions } from './transitions.js';
import { createAudio } from './audio/index.js';
import { createHud } from './hud.js';

const { clamp, ease } = M;

export const DEFAULT_THEME = {
  bg: '#0b0b0f',
  ink: '#f2efe8',
  muted: '#8a877f',
  accent: '#2b5cff',
  accent2: '#ff6a3d',
  display: 'serif',
  body: 'sans',
  key: 'D3',
  mood: 'warm',
};

const PAST_RATE = 3; // earlier beats catch up 3x faster
const DRAIN_RATE = 2.4; // later beats rewind 2.4x faster (going back plays in reverse)
const BACK_SPEED = 0.55; // backward transitions take 55% of the time
const QUALITY = [1, 0.84, 0.7, 0.58];

export async function startDeck({ meta = {}, scenes: defs = [], assets = {} }) {
  const params = new URLSearchParams(location.search);
  const headless = params.has('headless');
  const theme = { ...DEFAULT_THEME, ...(meta.theme || {}) };
  document.documentElement.lang = meta.lang || 'en';
  document.title = meta.title || 'Deck';
  document.body.style.background = theme.bg;

  const canvas = document.querySelector('canvas#stage') || document.body.appendChild(Object.assign(document.createElement('canvas'), { id: 'stage' }));
  const hud = createHud({ meta, theme, headless });

  let gfx;
  try {
    gfx = createGfx(canvas, { preserve: headless });
  } catch (e) {
    hud.fatal('This presentation needs WebGL 2, which this browser or device does not provide.', e);
    throw e;
  }
  const view = createView();
  let pr = 1; // device px per css px
  let qLevel = headless ? 0 : clamp(+(params.get('q') ?? 0), 0, 3);
  const text = createTextSystem(() => view.scale * pr * QUALITY[qLevel]);
  const cams = createCameraKit(view);
  const trans = createTransitions(gfx, view);
  const audio = createAudio({ enabled: !headless && meta.sound !== false, key: theme.key });

  const errors = [];
  const runtimes = defs.map((def, i) => makeRuntime(def, i));
  let cur = 0; // current scene index
  let tr = null; // active transition
  let autoplay = params.has('autoplay');
  let black = 0, blackTarget = 0;
  let paused = false;
  let started = headless || meta.gate === false;
  let booted = false;
  let gateTarget = null; // deep link (#3.2) read at boot
  const final = (() => {
    gfx.owner = 'deck';
    const t = gfx.target({ depth: false });
    gfx.owner = null;
    return t;
  })();

  // ------------------------------------------------------------ runtimes
  function normBeats(b) {
    if (b == null) b = 1;
    if (typeof b === 'number') b = Array.from({ length: Math.max(1, b) }, () => ({}));
    return b.map((x) => (typeof x === 'number' ? { dur: x } : { ...x })).map((x) => ({ dur: 1.2, hold: 1.6, delay: 0, notes: '', ...x }));
  }

  function makeRuntime(def, i) {
    const beats = normBeats(def.beats);
    const rt = {
      def,
      i,
      id: def.id || `scene-${i + 1}`,
      title: def.title || def.id || `Scene ${i + 1}`,
      beats,
      lt: beats.map(() => 0),
      need: beats.map((b) => b.dur),
      beat: 0,
      t: 0,
      inst: null,
      target: null,
      error: null,
      created: false,
      cues: new Map(),
      enter: 1,
      exit: 0,
      dir: 1,
      seeking: false,
      disposers: [],
    };
    rt.s = makeState(rt);
    return rt;
  }

  const effDur = (rt, i) => Math.max(rt.beats[i].dur, rt.need[i]);

  function makeState(rt) {
    const pointer = { x: 960, y: 540, nx: 0, ny: 0, down: false };
    const s = {
      t: 0, dt: 0, time: 0, beat: 0, beats: rt.beats.length, enter: 1, exit: 0, dir: 1, active: false, seeking: false,
      view, pointer, theme,
      /**
       * Progress of beat i between `from` and `to` seconds of that beat's own
       * clock, eased. k(1, .2, 1.4, 'out3'). Beats that were passed are complete,
       * beats not yet reached are at 0; going back rewinds them.
       */
      k(i, from = 0, to, e = 'io3') {
        if (i < 0 || i >= rt.beats.length) return 0;
        if (to == null) to = rt.beats[i].dur;
        if (to > rt.need[i]) rt.need[i] = to;
        const x = clamp((rt.lt[i] - from) / Math.max(1e-4, to - from));
        return typeof e === 'function' ? e(x) : (ease[e] ?? ease.io3)(x);
      },
      /** 0..1 of beat i's duration (linear) */
      p(i) { return i < 0 || i >= rt.beats.length ? 0 : clamp(rt.lt[i] / effDur(rt, i)); },
      /** seconds on beat i's clock */
      lt(i) { return rt.lt[i] ?? 0; },
      /** has beat i started? */
      on(i) { return (rt.lt[i] ?? 0) > 0; },
      /** play a sound once when cond becomes true (not while seeking) */
      cue(name, cond, opts) {
        const was = rt.cues.get(name + (opts?.id ?? ''));
        rt.cues.set(name + (opts?.id ?? ''), !!cond);
        if (cond && !was && !s.seeking && s.active && rt.dir > 0) audio.play(name, opts);
        return !!cond;
      },
      /** continuous ambience, call every frame: s.amb('wind', .5) */
      amb(name, v) { if (s.active) audio.param(name, v); },
    };
    return s;
  }

  function makeCtx(rt) {
    const own = (fn) => (...a) => {
      const prev = gfx.owner;
      gfx.owner = rt.id;
      try { return fn(...a); } finally { gfx.owner = prev; }
    };
    const texLoader = new THREE.TextureLoader();
    const ctx = {
      THREE,
      M,
      math: M,
      ease,
      GLSL,
      gfx,
      view,
      theme,
      deck: meta,
      id: rt.id,
      index: rt.i,
      rng: M.rng,
      /** animated GPU text, see engine/text.js */
      text: (str, o = {}) => {
        const t = text(str, { font: theme.body, color: theme.ink, ...o });
        rt.disposers.push(() => t.dispose());
        return t;
      },
      camera: cams.camera,
      rig: cams.rig,
      cameraPath: cams.cameraPath,
      cams,
      raySphere,
      target: own(gfx.target),
      pass: own(gfx.pass),
      post: gfx.post,
      draw: gfx.draw,
      clear: gfx.clear,
      copy: gfx.copy,
      blur: gfx.blur,
      /** a THREE.Scene for 2-D drawing in design pixels; render it with view.cam */
      layer: () => new THREE.Scene(),
      /** a theme colour as THREE.Color: linear (for lit 3-D) or raw sRGB (for 2-D layers) */
      color: (c, space = 'linear') => {
        const col = new THREE.Color(theme[c] ?? c);
        if (space === 'srgb') { const o = {}; col.getRGB(o, THREE.SRGBColorSpace); col.setRGB(o.r, o.g, o.b, THREE.LinearSRGBColorSpace); }
        return col;
      },
      audio: {
        play: (n, o) => (rt.s.active && !rt.s.seeking ? audio.play(n, o) : undefined),
        param: (n, v) => (rt.s.active ? audio.param(n, v) : undefined),
        degree: audio.degree,
        chordTone: audio.chordTone,
        snap: audio.snap,
        sounds: audio.sounds,
      },
      /** url of a file in the deck's assets/ folder (embedded in the build) */
      asset: (name) => assets[name] ?? `assets/${name}`,
      /** a texture from assets/ (sRGB). Returns at once; the image appears when loaded. */
      texture: (name, o = {}) => {
        const t = texLoader.load(ctx.asset(name));
        t.colorSpace = o.colorSpace ?? THREE.SRGBColorSpace;
        t.anisotropy = 8;
        rt.disposers.push(() => t.dispose());
        return t;
      },
      onDispose: (fn) => rt.disposers.push(fn),
    };
    return ctx;
  }

  function fail(rt, phase, e) {
    if (rt.error) return;
    rt.error = { scene: rt.id, index: rt.i, phase, message: String(e?.message || e), stack: String(e?.stack || '') };
    errors.push(rt.error);
    console.error(`[deck] scene "${rt.id}" failed in ${phase}:`, e);
    hud.errorBadge(errors.length);
  }

  async function create(rt) {
    if (rt.created) return;
    rt.created = true;
    const prev = gfx.owner;
    gfx.owner = rt.id;
    rt.target = gfx.target({ samples: 0 });
    try {
      const r = rt.def.create ? rt.def.create(makeCtx(rt)) : null;
      rt.inst = r && typeof r.then === 'function' ? await r : r;
      if (!rt.inst || typeof rt.inst.render !== 'function') throw new Error('create(ctx) must return an object with render(target, s)');
    } catch (e) {
      fail(rt, 'create', e);
    } finally {
      gfx.owner = prev;
    }
  }

  function call(rt, name, ...args) {
    if (rt.error || !rt.inst || typeof rt.inst[name] !== 'function') return undefined;
    try {
      return rt.inst[name](...args);
    } catch (e) {
      fail(rt, name, e);
      return undefined;
    }
  }

  // error card: a readable message instead of a black frame
  let errTex = null;
  const errPass = gfx.pass('uniform sampler2D tA; void main(){ fragColor = vec4(texture(tA, vUv).rgb, 1.); }', { tA: null });
  function drawError(rt) {
    const c = document.createElement('canvas');
    c.width = 1280; c.height = 720;
    const g = c.getContext('2d');
    g.fillStyle = '#16080a'; g.fillRect(0, 0, 1280, 720);
    g.fillStyle = '#ff6a6a'; g.font = '600 34px "Geist Mono", monospace';
    g.fillText(`Scene "${rt.id}" failed (${rt.error.phase})`, 80, 140);
    g.fillStyle = '#f2d7d7'; g.font = '24px "Geist Mono", monospace';
    const lines = (rt.error.message + '\n' + rt.error.stack.split('\n').slice(0, 8).join('\n')).split('\n');
    lines.slice(0, 14).forEach((l, i) => g.fillText(l.slice(0, 90), 80, 210 + i * 34));
    errTex?.dispose();
    errTex = new THREE.CanvasTexture(c);
    errTex.colorSpace = THREE.NoColorSpace;
    errPass.set({ tA: errTex }).render(rt.target);
  }

  // ------------------------------------------------------------ clock
  function stepBeats(rt, dt) {
    for (let i = 0; i < rt.beats.length; i++) {
      const d = effDur(rt, i);
      if (i < rt.beat) rt.lt[i] = Math.max(rt.lt[i], Math.min(d, rt.lt[i] + dt * PAST_RATE));
      else if (i === rt.beat) rt.lt[i] += dt;
      else {
        if (rt.lt[i] > d) rt.lt[i] = d;
        rt.lt[i] = Math.max(-rt.beats[i].delay, rt.lt[i] - dt * DRAIN_RATE);
      }
    }
  }

  function syncState(rt, dt, time) {
    const s = rt.s;
    s.dt = dt; s.t = rt.t; s.time = time; s.beat = rt.beat; s.enter = rt.enter; s.exit = rt.exit; s.dir = rt.dir;
    s.active = rt.i === cur;
    s.seeking = rt.seeking;
  }

  function frameScene(rt, dt, time) {
    if (!rt.created) return;
    rt.t += dt;
    stepBeats(rt, dt);
    syncState(rt, dt, time);
    call(rt, 'update', rt.s);
    if (rt.error) return drawError(rt);
    gfx.owner = rt.id;
    call(rt, 'render', rt.target, rt.s);
    gfx.owner = null;
    if (rt.error) drawError(rt);
  }

  // ------------------------------------------------------------ navigation
  function setBeat(rt, b, forward) {
    rt.beat = b;
    if (forward) {
      if (rt.lt[b] < -rt.beats[b].delay || rt.lt[b] <= 0) rt.lt[b] = -rt.beats[b].delay;
    }
    audio.beat(b, forward);
    hud.update(info());
    updateHash();
  }

  function wake(rt) {
    gfx.park(rt.id, false);
    call(rt, 'resize', view);
  }
  function sleep(rt) {
    gfx.park(rt.id, true);
  }

  function enterScene(rt, dir) {
    rt.dir = dir;
    rt.cues.clear();
    if (dir > 0) {
      rt.t = 0;
      rt.lt = rt.beats.map(() => 0);
      rt.lt[0] = -rt.beats[0].delay;
      rt.beat = 0;
    } else {
      // arriving from the next scene: land on the last beat, fully played
      rt.beat = rt.beats.length - 1;
      rt.lt = rt.beats.map((_, i) => effDur(rt, i));
    }
    audio.setMood(rt.def.music ?? { mood: theme.mood }, 1.5);
    call(rt, 'enter', rt.s, dir);
  }

  async function next() {
    if (!started) return start();
    if (tr) return hurry(1);
    const rt = runtimes[cur];
    if (rt.beat < rt.beats.length - 1) {
      setBeat(rt, rt.beat + 1, true);
      if ((rt.def.beatSound ?? meta.beatSound) !== false) audio.play('tick', { gain: 0.6 });
      return;
    }
    if (cur < runtimes.length - 1) await go(cur + 1, 0, 'forward');
  }

  async function prev() {
    if (tr) return hurry(-1);
    const rt = runtimes[cur];
    if (rt.beat > 0) {
      setBeat(rt, rt.beat - 1, false);
      return;
    }
    if (cur > 0) await go(cur - 1, -1, 'back');
  }

  // a press during a transition speeds it up; one more press is remembered
  let pending = 0;
  function hurry(dir = 1) {
    if (!tr) return;
    if (tr.speed > 1) pending = dir;
    tr.speed = 4;
  }

  /**
   * Go to scene i. mode: 'forward' (transition in), 'back' (reverse transition),
   * 'jump' (quick fade). beat -1 = last beat.
   */
  async function go(i, beat = 0, mode = 'jump') {
    i = clamp(i | 0, 0, runtimes.length - 1);
    const from = runtimes[cur], to = runtimes[i];
    await create(to);
    if (tr) finishTransition();
    if (i === cur) {
      const b = beat < 0 ? to.beats.length - 1 : clamp(beat, 0, to.beats.length - 1);
      settle(to, b);
      return;
    }
    wake(to);
    if (mode === 'forward') {
      enterScene(to, 1);
      const info = trans.info(to.def.transition);
      tr = { a: from, b: to, spec: to.def.transition, dur: Math.max(0.01, info.dur), p: 0, back: false, speed: 1, seed: (Math.random() * 1000) | 0 };
      if (info.sound) audio.play(info.sound, { dur: info.dur, gain: 0.8 });
    } else if (mode === 'back') {
      // play the transition that brought us here in reverse
      enterScene(to, -1);
      const info = trans.info(from.def.transition);
      tr = { a: to, b: from, spec: from.def.transition, dur: Math.max(0.01, info.dur * BACK_SPEED), p: 1, back: true, speed: 1, seed: (Math.random() * 1000) | 0 };
      if (info.sound) audio.play(info.sound, { dur: info.dur * BACK_SPEED, gain: 0.5 });
    } else {
      enterScene(to, 1);
      const b = beat < 0 ? to.beats.length - 1 : clamp(beat, 0, to.beats.length - 1);
      settle(to, b);
      tr = { a: from, b: to, spec: 'fade', dur: 0.45, p: 0, back: false, speed: 1, seed: 0 };
    }
    cur = i;
    to.s.active = true;
    hud.update(info());
    updateHash();
  }

  function finishTransition() {
    if (!tr) return;
    const leaving = tr.back ? tr.b : tr.a;
    const staying = tr.back ? tr.a : tr.b;
    staying.enter = 1; staying.exit = 0;
    leaving.enter = 1; leaving.exit = 0;
    call(leaving, 'exit', leaving.s, tr.back ? -1 : 1);
    if (leaving !== staying) sleep(leaving);
    tr = null;
  }

  /** put a scene at beat b with every earlier beat complete (no animation) */
  function settle(rt, b) {
    rt.beat = b;
    rt.seeking = true;
    for (let pass = 0; pass < 2; pass++) {
      rt.lt = rt.beats.map((_, i) => (i <= b ? effDur(rt, i) : 0));
      syncState(rt, 0, performance.now() / 1000);
      call(rt, 'update', rt.s);
    }
    rt.seeking = false;
    audio.beat(b, false);
  }

  function start() {
    if (started) return;
    started = true;
    audio.unlock();
    hud.gate(false);
    const rt = runtimes[cur];
    enterScene(rt, 1);
    if (gateTarget) settle(rt, gateTarget.beat);
    hud.update(info());
  }

  // ------------------------------------------------------------ info / hash
  function info() {
    const rt = runtimes[cur];
    const nrt = rt.beat < rt.beats.length - 1 ? rt : runtimes[cur + 1];
    const nb = nrt === rt ? rt.beat + 1 : 0;
    return {
      index: cur,
      count: runtimes.length,
      id: rt.id,
      title: rt.title,
      beat: rt.beat,
      beats: rt.beats.length,
      notes: rt.beats[rt.beat]?.notes || rt.def.notes || '',
      next: nrt ? { title: nrt.title, beat: nb, notes: nrt.beats[nb]?.notes || '' } : null,
      hud: rt.def.hud !== false,
      autoplay,
      muted: audio.muted,
      progress: (cur + (rt.beat + 1) / rt.beats.length) / runtimes.length,
    };
  }

  function updateHash() {
    if (headless) return;
    const rt = runtimes[cur];
    const h = `#${cur + 1}${rt.beat ? '.' + (rt.beat + 1) : ''}`;
    if (location.hash !== h) history.replaceState(null, '', h);
  }

  function parseHash() {
    const h = decodeURIComponent(location.hash.slice(1));
    if (!h) return null;
    const [a, b] = h.split('.');
    let i = /^\d+$/.test(a) ? +a - 1 : runtimes.findIndex((r) => r.id === a);
    if (i < 0) return null;
    return { i: clamp(i, 0, runtimes.length - 1), beat: b ? Math.max(0, +b - 1) : 0 };
  }

  // ------------------------------------------------------------ size / quality
  function resize() {
    const w = Math.max(2, window.innerWidth), h = Math.max(2, window.innerHeight);
    pr = clamp(+(params.get('dpr') || Math.min(window.devicePixelRatio || 1, 2)), 0.5, 3);
    const q = QUALITY[qLevel];
    view.resize(w, h);
    gfx.resize(w * pr * q, h * pr * q);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    cams.resize();
    text.resize();
    for (const rt of runtimes) if (rt.created && !rt.error) call(rt, 'resize', view);
  }

  let ema = 16, slowFor = 0, fastFor = 0;
  function adapt(dtMs) {
    if (headless || params.has('q')) return;
    ema += (dtMs - ema) * 0.05;
    if (ema > 24) { slowFor += dtMs; fastFor = 0; } else if (ema < 13) { fastFor += dtMs; slowFor = 0; } else { slowFor = fastFor = 0; }
    if (slowFor > 1500 && qLevel < QUALITY.length - 1) { qLevel++; slowFor = 0; ema = 16; resize(); }
    if (fastFor > 6000 && qLevel > 0) { qLevel--; fastFor = 0; ema = 16; resize(); }
  }

  // ------------------------------------------------------------ frame
  let last = performance.now(), clock = 0;
  function frame(dt) {
    clock += dt;
    gfx.time = clock;
    blackTarget = hud.blackout ? 1 : 0;
    black = M.approach(black, blackTarget, 8, dt);
    if (tr) {
      const step = (dt / tr.dur) * tr.speed;
      tr.p = clamp(tr.p + (tr.back ? -step : step));
      tr.b.enter = tr.p;
      tr.a.exit = tr.p;
      frameScene(tr.a, dt, clock);
      frameScene(tr.b, dt, clock);
      const portal = tr.spec && (tr.spec === 'portal' || tr.spec.type === 'portal') ? call(tr.a, 'portal', tr.a.s) : null;
      trans.render(final, tr.spec, tr.a.target, tr.b.target, tr.p, tr.back ? -1 : 1, portal, tr.seed);
      gfx.present(final, black);
      if ((!tr.back && tr.p >= 1) || (tr.back && tr.p <= 0)) {
        finishTransition();
        const p = pending;
        pending = 0;
        if (p > 0) next();
        else if (p < 0) prev();
      }
    } else {
      const rt = runtimes[cur];
      if (started) frameScene(rt, dt, clock);
      if (started) gfx.present(rt.target, black);
      else {
        // waiting at the gate: show the first scene at rest, dimmed by the HUD
        frameScene(rt, 0, clock);
        gfx.present(rt.target, black);
      }
      if (autoplay && started) {
        const b = rt.beats[rt.beat];
        if (rt.lt[rt.beat] > effDur(rt, rt.beat) + (b.hold ?? 1.6)) {
          if (rt.beat < rt.beats.length - 1 || cur < runtimes.length - 1) next();
          else { autoplay = false; hud.toast('Autoplay finished'); hud.update(info()); }
        }
      }
    }
    audio.tick();
    hud.present?.(info(), clock);
  }

  function loop(now) {
    const dtMs = Math.min(100, now - last);
    last = now;
    if (!paused) {
      frame(dtMs / 1000);
      adapt(dtMs);
    }
    requestAnimationFrame(loop);
  }

  // ------------------------------------------------------------ input
  let digits = '', digitTimer = 0;
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || !booted) return;
    if (!started && !['F5'].includes(e.key)) { e.preventDefault(); return start(); }
    audio.unlock();
    const k = e.key;
    if (/^\d$/.test(k)) {
      digits += k;
      clearTimeout(digitTimer);
      digitTimer = setTimeout(() => (digits = ''), 1500);
      hud.toast(`Go to ${digits}`);
      return;
    }
    if (k === 'Enter' && digits) {
      go(+digits - 1, 0, 'jump');
      digits = '';
      return;
    }
    switch (k) {
      case 'ArrowRight': case 'ArrowDown': case 'PageDown': case ' ': case 'Enter': next(); break;
      case 'ArrowLeft': case 'ArrowUp': case 'PageUp': case 'Backspace': prev(); break;
      case 'Home': go(0, 0, 'jump'); break;
      case 'End': go(runtimes.length - 1, -1, 'jump'); break;
      case 'f': case 'F': toggleFullscreen(); break;
      case 'm': case 'M': hud.toast(audio.mute() ? 'Sound off' : 'Sound on'); break;
      case 'a': case 'A': autoplay = !autoplay; hud.toast(autoplay ? 'Autoplay on' : 'Autoplay off'); break;
      case 'n': case 'N': hud.toggleNotes(); break;
      case 'p': case 'P': hud.openPresenter((key) => window.dispatchEvent(new KeyboardEvent('keydown', { key }))); break;
      case 'b': case 'B': case '.': hud.blackout = !hud.blackout; break;
      case '?': case 'h': case 'H': case 'i': hud.toggleHelp(); break;
      case 'Escape': hud.closePanels(); break;
      default: return;
    }
    e.preventDefault();
    hud.update(info());
  });

  const toDesign = (e) => {
    const r = canvas.getBoundingClientRect();
    const x = view.x0 + ((e.clientX - r.left) / r.width) * view.w;
    const y = view.y0 + ((e.clientY - r.top) / r.height) * view.h;
    return [x, y];
  };
  let downAt = null;
  canvas.addEventListener('pointermove', (e) => {
    const [x, y] = toDesign(e);
    for (const rt of runtimes) {
      if (!rt.created) continue;
      Object.assign(rt.s.pointer, { x, y, nx: (x - 960) / 960, ny: (y - 540) / 540 });
    }
    const rt = runtimes[cur];
    call(rt, 'pointer', { type: 'move', x, y, event: e }, rt.s);
  });
  canvas.addEventListener('pointerdown', (e) => {
    downAt = [e.clientX, e.clientY, performance.now()];
    const rt = runtimes[cur];
    rt.s.pointer.down = true;
    audio.unlock();
  });
  canvas.addEventListener('pointerup', (e) => {
    const rt = runtimes[cur];
    rt.s.pointer.down = false;
    if (!downAt) return;
    const dx = e.clientX - downAt[0], dy = e.clientY - downAt[1], dtm = performance.now() - downAt[2];
    downAt = null;
    if (!booted) return;
    if (!started) return start();
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) && dtm < 800) return dx < 0 ? next() : prev();
    const [x, y] = toDesign(e);
    const used = call(rt, 'pointer', { type: 'click', x, y, event: e }, rt.s);
    if (used !== true && Math.hypot(dx, dy) < 10) (e.button === 2 ? prev() : next());
  });
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });
  window.addEventListener('resize', resize);
  window.addEventListener('hashchange', () => {
    const h = parseHash();
    if (h && (h.i !== cur || h.beat !== runtimes[cur].beat)) go(h.i, h.beat, 'jump');
  });

  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }

  // ------------------------------------------------------------ boot
  resize();
  hud.loading(0, meta.title);
  try {
    const fams = [['400 40px "Geist"'], ['400 40px "Newsreader"'], ['italic 400 40px "Newsreader"'], ['400 40px "Geist Mono"']];
    await Promise.race([Promise.all(fams.map(([f]) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 3000))]);
  } catch {}

  // warm-up: create every scene and draw it once at its first and last beat
  // (compiles shaders and uploads buffers before the audience sees anything)
  gateTarget = parseHash();
  for (const rt of runtimes) {
    await create(rt);
    if (!rt.error) {
      settle(rt, rt.beats.length - 1);
      frameScene(rt, 1 / 60, 0);
      settle(rt, 0);
      frameScene(rt, 1 / 60, 0);
    } else drawError(rt);
    if (rt.i !== (gateTarget?.i ?? 0)) sleep(rt);
    hud.loading((rt.i + 1) / runtimes.length, meta.title);
    await new Promise((r) => setTimeout(r, 0));
  }
  gfx.renderer.setRenderTarget(null);
  cur = gateTarget?.i ?? 0;
  for (const rt of runtimes) rt.t = 0;
  {
    const rt = runtimes[cur];
    rt.lt = rt.beats.map(() => 0);
    rt.beat = 0;
    if (gateTarget && !started) settle(rt, gateTarget.beat);
  }
  if (started) {
    enterScene(runtimes[cur], 1);
    if (gateTarget) settle(runtimes[cur], gateTarget.beat);
  }
  booted = true;
  hud.loaded(!started);
  hud.update(info());
  last = performance.now();
  if (!headless) requestAnimationFrame(loop);

  // ------------------------------------------------------------ public / test API
  const api = {
    meta,
    theme,
    errors,
    scenes: runtimes.map((r) => ({ id: r.id, title: r.title, beats: r.beats.length, notes: r.beats.map((b) => b.notes), transition: r.def.transition ?? 'fade', transitionDur: trans.info(r.def.transition).dur, holds: r.beats.map((b) => b.hold ?? 1.6), get durs() { return r.beats.map((_, i) => effDur(r, i)); } })),
    state: () => ({ ...info(), transition: tr ? { p: tr.p, back: tr.back } : null, quality: QUALITY[qLevel], fps: Math.round(1000 / ema) }),
    next, prev, go,
    audio,
    get gfx() { return gfx; },
    /** deterministic controls for tools/check.mjs */
    test: {
      /** show scene i at beat b, settled, as if `t` seconds had passed in the scene.
       *  p < 1 freezes beat b part-way through its animation (0..1 of its duration). */
      async seek(i, b = 0, { t = 3, p = 1 } = {}) {
        paused = true;
        started = true;
        finishTransition();
        const rt = runtimes[i];
        await create(rt);
        for (const r of runtimes) if (r !== rt && r.created) sleep(r);
        wake(rt);
        cur = i;
        rt.dir = 1;
        const bb = b < 0 ? rt.beats.length - 1 : Math.min(b, rt.beats.length - 1);
        settle(rt, bb);
        if (p < 1) {
          rt.lt[bb] = p * effDur(rt, bb);
          syncState(rt, 0, t);
          call(rt, 'update', rt.s);
        }
        rt.t = t;
        rt.enter = 1; rt.exit = 0;
        frameScene(rt, 0, t);
        gfx.present(rt.target, 0);
        return { error: rt.error, beats: rt.beats.length };
      },
      /** show the transition INTO scene i at progress p (0..1) */
      async trans(i, p = 0.5, { t = 3 } = {}) {
        paused = true;
        started = true;
        finishTransition();
        const a = runtimes[i - 1], b = runtimes[i];
        if (!a || !b) return { error: 'no transition into scene ' + i };
        await create(a); await create(b);
        for (const r of runtimes) if (r !== a && r !== b && r.created) sleep(r);
        wake(a); wake(b);
        settle(a, a.beats.length - 1);
        a.t = t; a.exit = p; a.enter = 1;
        settle(b, 0);
        const info = trans.info(b.def.transition);
        b.lt = b.beats.map(() => 0);
        b.lt[0] = p * info.dur - b.beats[0].delay;
        b.t = p * info.dur; b.enter = p; b.exit = 0;
        cur = i;
        tr = { a, b, spec: b.def.transition, dur: info.dur, p, back: false, speed: 1, seed: 1 };
        frameScene(a, 0, t);
        frameScene(b, 0, t);
        const portal = tr.spec && (tr.spec === 'portal' || tr.spec.type === 'portal') ? call(a, 'portal', a.s) : null;
        trans.render(final, tr.spec, a.target, b.target, p, 1, portal, 1);
        gfx.present(final, 0);
        tr = null;
        return { error: a.error || b.error };
      },
      /** advance the live clock by dt seconds (n frames) and draw */
      frame(dt = 1 / 60, n = 1) {
        for (let k = 0; k < n; k++) frame(dt);
      },
      pause(v = true) { paused = v; },
      /** clocks, for tools/record.mjs: the deck clock and every scene's own time */
      snapshot() { return { clock, index: cur, beat: runtimes[cur].beat, ts: runtimes.map((r) => r.t), transition: !!tr, autoplay }; },
      setClock(v) { clock = v; gfx.time = v; },
      /** autoplay on/off (tools/record.mjs plays the deck with its own pacing) */
      autoplay(v = true) { autoplay = v; },
      /** start off-line sound for a recording: `seconds` long, time 0 = now minus `lead` */
      recordAudio(seconds, lead = 0) {
        const c0 = clock + lead;
        audio.record(seconds, () => clock - c0);
        audio.setMood(runtimes[cur].def.music ?? { mood: theme.mood }, 0.05);
        return !!audio.context;
      },
      /** render the recorded sound to a 16-bit stereo WAV, kept in the page; returns its size */
      async renderAudio() {
        const buf = await audio.render();
        const n = buf.length, ch = [buf.getChannelData(0), buf.getChannelData(1)];
        const out = new DataView(new ArrayBuffer(44 + n * 4));
        const str = (o, t) => [...t].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
        str(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt ');
        out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true);
        out.setUint32(24, buf.sampleRate, true); out.setUint32(28, buf.sampleRate * 4, true);
        out.setUint16(32, 4, true); out.setUint16(34, 16, true); str(36, 'data'); out.setUint32(40, n * 4, true);
        for (let i = 0, o = 44; i < n; i++) for (let c = 0; c < 2; c++, o += 2) out.setInt16(o, Math.round(clamp(ch[c][i], -1, 1) * 32767), true);
        this._wav = new Uint8Array(out.buffer);
        return this._wav.length;
      },
      /** a base64 slice of the rendered WAV */
      audioChunk(offset, length) {
        const b = this._wav.subarray(offset, offset + length);
        let s = '';
        for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
        return btoa(s);
      },
    },
  };
  window.__deck = api;
  hud.bind(api);
  return api;
}
