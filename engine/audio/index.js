// engine/audio/index.js: the deck's sound system. All sound is synthesized.
//   - sfx: one-shot effects from sounds.js, rendered once and cached
//   - ambience: continuous layers driven by audio.param(name, 0..1) every frame
//     (they fade out by themselves when a scene stops setting them)
//   - music: a per-scene bed of PADsynth chords that moves on every beat
// Nothing makes sound until the first click or key press (browser rule).
import { SOUNDS, STRETCH, TONAL } from './sounds.js';
import { padsynth, reverbIR, noteHz, jiFreq, snap, white, pink } from './dsp.js';
import { clamp } from '../math.js';

const MOODS = {
  // chords as semitones over the root; harmonic profile; brightness
  warm: { chords: [[0, 4, 7, 11], [-3, 0, 4, 7], [-7, -3, 0, 4], [-5, -1, 2, 7]], harm: (h) => 1 / h ** 1.3, bw: 45, gain: 0.16 },
  bright: { chords: [[0, 4, 7, 14], [5, 9, 12, 16], [-3, 4, 7, 12], [7, 11, 14, 19]], harm: (h) => 1 / h ** 0.95, bw: 30, gain: 0.12 },
  dark: { chords: [[0, 3, 7, 10], [-4, 0, 3, 8], [-7, -4, 0, 3], [-2, 2, 5, 10]], harm: (h) => (h % 2 ? 1 : 0.35) / h ** 1.1, bw: 55, gain: 0.17 },
  tense: { chords: [[0, 1, 7, 13], [0, 6, 11, 13], [-1, 0, 6, 10], [0, 3, 6, 9]], harm: (h) => 1 / h ** 1.2, bw: 70, gain: 0.13 },
  dream: { chords: [[0, 7, 14, 16], [5, 12, 16, 21], [-3, 4, 11, 16], [2, 9, 14, 17]], harm: (h) => 1 / h ** 1.6, bw: 90, gain: 0.15 },
  epic: { chords: [[0, 7, 12, 16], [-4, 3, 8, 12], [-2, 5, 10, 14], [-5, 2, 7, 11]], harm: (h) => 1 / h ** 0.9, bw: 35, gain: 0.15 },
};

export function createAudio({ enabled = true, key = 'D3', volume = 0.8 } = {}) {
  let ac = null, master, comp, sfxBus, musicBus, ambBus, verb, verbSend;
  let muted = !enabled;
  // record mode (tools/record.mjs): an OfflineAudioContext whose clock is the
  // deck's frame clock, so the sound lines up with off-line rendered video
  let offline = null; // { seconds, sampleRate, clock: () => seconds }
  const now = () => (offline ? Math.max(0, offline.clock()) : ac.currentTime);
  const wall = () => (offline ? offline.clock() * 1000 : performance.now());
  const running = () => !!ac && (offline ? true : ac.state === 'running');
  const root = noteHz(key);
  const cache = new Map();
  const ambience = new Map();
  const idleJobs = [];
  let bed = null; // { mood, chord, voices: [{src, gain}], step }
  let wantMood = null, beatIndex = 0;

  function ensure() {
    if (ac || !enabled) return ac;
    if (offline) {
      ac = new OfflineAudioContext(2, Math.ceil(offline.seconds * offline.sampleRate), offline.sampleRate);
    } else {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC({ latencyHint: 'interactive' });
    }
    master = ac.createGain();
    master.gain.value = muted ? 0 : volume;
    comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 3; comp.attack.value = 0.005; comp.release.value = 0.2;
    const clip = ac.createWaveShaper();
    const curve = new Float32Array(2048);
    for (let i = 0; i < curve.length; i++) { const x = (i / (curve.length - 1)) * 2 - 1; curve[i] = Math.tanh(x * 1.2) / Math.tanh(1.2); }
    clip.curve = curve;
    master.connect(comp).connect(clip).connect(ac.destination);
    sfxBus = ac.createGain(); musicBus = ac.createGain(); ambBus = ac.createGain();
    sfxBus.gain.value = 1; musicBus.gain.value = 0.9; ambBus.gain.value = 0.8;
    verb = ac.createConvolver();
    verb.buffer = toBuffer(reverbIR(ac.sampleRate));
    verbSend = ac.createGain();
    verbSend.gain.value = 0.35;
    for (const b of [sfxBus, musicBus, ambBus]) { b.connect(master); b.connect(verbSend); }
    verbSend.connect(verb).connect(master);
    // warm the cache with the sounds every deck uses
    for (const n of ['tick', 'swish', 'air', 'whoosh']) idleJobs.push(() => get(n, {}));
    pump();
    if (wantMood) setMood(wantMood, 2);
    return ac;
  }

  function pump() {
    const run = () => {
      const t0 = performance.now();
      while (idleJobs.length && performance.now() - t0 < 6) idleJobs.shift()();
      if (idleJobs.length) setTimeout(run, 30);
    };
    setTimeout(run, 30);
  }

  function toBuffer(b) {
    const buf = ac.createBuffer(2, b.n, ac.sampleRate);
    buf.copyToChannel(b.L, 0);
    buf.copyToChannel(b.R, 1);
    return buf;
  }

  function cacheKey(name, o) {
    let k = name;
    if (STRETCH.has(name)) k += ':' + (Math.round((o.dur ?? 1) * 5) / 5).toFixed(1);
    if (TONAL.has(name)) k += ':' + Math.round(o.freq ?? 0);
    if (o.seed) k += ':s' + o.seed;
    return k;
  }

  function get(name, o) {
    const recipe = SOUNDS[name];
    if (!recipe || !ac) return null;
    const k = cacheKey(name, o);
    if (!cache.has(k)) cache.set(k, toBuffer(recipe(ac.sampleRate, { ...o, dur: o.dur != null ? Math.round(o.dur * 5) / 5 || 0.2 : undefined })));
    return cache.get(k);
  }

  /**
   * Play a sound effect. opts: gain (1), pan (-1..1), rate (1), dur (for
   * stretchable sounds), freq (tonal sounds; snapped to the key unless snap:false),
   * degree (scale degree instead of freq), delay (s), verb (reverb send 0..1).
   */
  function play(name, o = {}) {
    if (!ensure() || muted || !running()) return;
    const opt = { ...o };
    if (TONAL.has(name)) {
      if (opt.degree != null) opt.freq = degree(opt.degree, opt.octave ?? 2);
      else if (opt.freq) opt.freq = opt.snap === false ? opt.freq : snap(opt.freq, root);
      else opt.freq = chordTone(beatIndex, 3);
    }
    const buf = get(name, opt);
    if (!buf) return;
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = opt.rate ?? 1;
    const g = ac.createGain();
    g.gain.value = opt.gain ?? 1;
    let node = src.connect(g);
    if (opt.pan) {
      const p = ac.createStereoPanner();
      p.pan.value = clamp(opt.pan, -1, 1);
      node = node.connect(p);
    }
    node.connect(sfxBus);
    src.start(now() + (opt.delay ?? 0));
  }

  // ---------------------------------------------------------------- ambience
  const AMB = {
    wind: (a) => noiseLayer(a, 'bp', 500, 0.8, (v, f) => f.frequency.setTargetAtTime(300 + v * 1400, now(), 0.4)),
    water: (a) => noiseLayer(a, 'lp', 900, 0.5, (v, f) => f.frequency.setTargetAtTime(500 + v * 1200, now(), 0.4), true),
    speed: (a) => noiseLayer(a, 'hp', 1500, 0.6, (v, f) => f.frequency.setTargetAtTime(800 + v * 5000, now(), 0.2)),
    hum: (a) => toneLayer(a, [root / 2, root, root * 1.5], 0.25),
    drone: (a) => padLayer(a, [{ f: root / 2 }, { f: root * 0.75 }], (h) => 1 / h ** 1.5, 60),
    tension: (a) => padLayer(a, [{ f: root }, { f: jiFreq(root, 1) }, { f: jiFreq(root, 6) }], (h) => 1 / h ** 1.1, 120),
  };

  function noiseLayer(a, type, freq, q, onValue, pinkish = false) {
    const n = a.sampleRate * 4;
    const buf = a.createBuffer(2, n, a.sampleRate);
    for (let c = 0; c < 2; c++) {
      const w = pinkish ? pink(c + 3) : white(c + 3);
      const d = buf.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = w();
      for (let i = 0; i < 2000; i++) { const g = i / 2000; d[i] = d[i] * g + d[n - 2000 + i] * (1 - g); }
    }
    const src = a.createBufferSource();
    src.buffer = buf; src.loop = true;
    const f = a.createBiquadFilter();
    f.type = { bp: 'bandpass', lp: 'lowpass', hp: 'highpass' }[type];
    f.frequency.value = freq; f.Q.value = q;
    const g = a.createGain(); g.gain.value = 0;
    src.connect(f).connect(g).connect(ambBus);
    src.start(now());
    return { gain: g, set: (v) => onValue(v, f) };
  }

  function toneLayer(a, freqs, amp) {
    const g = a.createGain(); g.gain.value = 0;
    for (const f of freqs) {
      const o = a.createOscillator(); o.frequency.value = f;
      const og = a.createGain(); og.gain.value = amp / freqs.length;
      o.connect(og).connect(g); o.start(now());
    }
    g.connect(ambBus);
    return { gain: g, set: () => {} };
  }

  function padLayer(a, notes, harm, bw) {
    const b = padsynth(a.sampleRate, notes, { harm, bw, N: 1 << 17, seed: 17 });
    const src = a.createBufferSource();
    src.buffer = toBuffer(b); src.loop = true;
    const g = a.createGain(); g.gain.value = 0;
    src.connect(g).connect(ambBus); src.start(now());
    return { gain: g, set: () => {} };
  }

  /** set an ambience layer (0..1). Call every frame while it should sound. */
  function param(name, value) {
    if (!ensure() || !AMB[name]) return;
    let L = ambience.get(name);
    if (!L) {
      L = { node: AMB[name](ac), value: 0, last: 0 };
      ambience.set(name, L);
    }
    L.value = clamp(value, 0, 1);
    L.last = wall();
  }

  // ---------------------------------------------------------------- music
  function chordTone(step, octave = 3, voice = null) {
    const m = MOODS[bed?.mood || wantMood?.mood || 'warm'] ?? MOODS.warm;
    const ch = m.chords[((step % m.chords.length) + m.chords.length) % m.chords.length];
    const v = voice ?? Math.floor(Math.random() * ch.length);
    return jiFreq(root, ch[v % ch.length]) * 2 ** (octave - 3);
  }
  const SCALE = [0, 2, 4, 5, 7, 9, 11];
  function degree(d, octave = 3) {
    const o = Math.floor(d / 7);
    return jiFreq(root, SCALE[((d % 7) + 7) % 7] + o * 12) * 2 ** (octave - 3);
  }

  function chordBuffer(mood, step) {
    const m = MOODS[mood] ?? MOODS.warm;
    const k = `bed:${mood}:${step % m.chords.length}`;
    if (!cache.has(k)) {
      const ch = m.chords[step % m.chords.length];
      const notes = [{ f: jiFreq(root, ch[0] - 12), amp: 0.8 }, ...ch.map((s) => ({ f: jiFreq(root, s), amp: 0.6 }))];
      cache.set(k, toBuffer(padsynth(ac.sampleRate, notes, { harm: m.harm, bw: m.bw, N: 1 << 17, seed: 5 + step })));
    }
    return cache.get(k);
  }

  function startVoice(mood, step, fade) {
    const m = MOODS[mood] ?? MOODS.warm;
    const src = ac.createBufferSource();
    src.buffer = chordBuffer(mood, step);
    src.loop = true;
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 2400; lp.Q.value = 0.3;
    const g = ac.createGain();
    g.gain.value = 0;
    g.gain.setTargetAtTime(m.gain, now(), fade / 3);
    src.connect(lp).connect(g).connect(musicBus);
    src.start(now(), Math.random() * 2);
    return { src, g };
  }
  function stopVoice(v, fade) {
    if (!v) return;
    v.g.gain.cancelScheduledValues(now());
    v.g.gain.setTargetAtTime(0, now(), fade / 3);
    v.src.stop(now() + fade * 2);
  }

  /** scene music: { mood: 'warm'|'bright'|'dark'|'tense'|'dream'|'epic'|'none', pluck: true } */
  function setMood(spec, fade = 1.5) {
    wantMood = spec;
    if (!ac) return;
    const mood = spec?.mood ?? 'none';
    if (bed && bed.mood === mood) return;
    if (bed) stopVoice(bed.voice, fade);
    bed = null;
    if (mood === 'none' || !MOODS[mood]) return;
    // render the first chord now, the others in idle time
    bed = { mood, step: beatIndex, voice: startVoice(mood, beatIndex, fade), pluck: spec.pluck !== false };
    for (let i = 1; i < 4; i++) idleJobs.push(() => chordBuffer(mood, i));
    pump();
  }

  /** the deck calls this on every beat change */
  function beat(i, forward = true) {
    beatIndex = i;
    if (!ac || !bed) return;
    if (bed.step !== i) {
      stopVoice(bed.voice, 2.2);
      bed.voice = startVoice(bed.mood, i, 1.6);
      bed.step = i;
    }
    if (forward && bed.pluck) play('pluck', { freq: chordTone(i, 4, 0), gain: 0.5, snap: false });
  }

  /** called by the deck every frame: ambience dead-man switch */
  function tick() {
    if (!ac) return;
    const t = wall();
    for (const L of ambience.values()) {
      const alive = t - L.last < 300;
      const v = alive && !muted ? L.value : 0;
      L.node.gain.gain.setTargetAtTime(v * 0.5, now(), alive ? 0.15 : 0.6);
      if (alive) L.node.set(L.value);
    }
  }

  const api = {
    get ready() { return running(); },
    /** record mode: render `seconds` of sound off-line, timed by clock() (seconds) */
    record(seconds, clock, sampleRate = 48000) {
      if (ac) throw new Error('audio.record() must be called before any sound plays');
      offline = { seconds, sampleRate, clock };
      enabled = true;
      muted = false;
      return ensure();
    },
    /** record mode: render everything scheduled so far; resolves to an AudioBuffer */
    render() {
      if (!offline || !ac) return Promise.reject(new Error('not recording'));
      return ac.startRendering();
    },
    get muted() { return muted; },
    /** first user gesture: create / resume the context */
    unlock() {
      if (!enabled) return;
      ensure();
      if (ac && ac.state !== 'running') ac.resume();
    },
    mute(m = !muted) {
      muted = m;
      if (ac) master.gain.setTargetAtTime(muted ? 0 : volume, now(), 0.05);
      return muted;
    },
    play,
    param,
    setMood,
    beat,
    tick,
    /** frequency of scale degree d (0 = root) in the deck's key, just intonation */
    degree,
    /** frequency of a tone of the current chord */
    chordTone: (voice = 0, octave = 3) => chordTone(beatIndex, octave, voice),
    /** snap any frequency into the deck's key */
    snap: (f) => snap(f, root),
    root,
    sounds: Object.keys(SOUNDS),
    ambience: Object.keys(AMB),
    moods: Object.keys(MOODS),
    get context() { return ac; },
  };
  return api;
}

