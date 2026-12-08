// Scene 4: the last two seconds. A tunnel of time: thin aquamarine rings of
// light on a logarithmic scale of "time before midnight" (every power of ten
// takes the same flying time). We dive through the ember ring (Homo sapiens,
// the last ~2 s), the gold ring (all of written history, the last 0.03 s) and
// brake in front of the last ring, white-hot: one human life, half a
// millisecond. There time freezes: the dust hangs still, the camera stops,
// one heartbeat.
// Techniques: instanced ring quads with an analytic, anti-aliased ring
// coverage shader that smears each ring radially by the camera's travel
// during a virtual shutter (motion blur); 6k dust motes drawn as
// velocity-aligned capsules (streaks at speed, round bokeh at rest, depth of
// field by circle of confusion); a "world clock" tau that integrates to a
// halt so every ambient motion (sway, drift, shimmer) freezes smoothly; a
// dolly-zoom (fov widens while the camera brakes); HDR + bloom + CA.

const R = 4; // ring radius (world units)
const depthOf = (t) => 40 * Math.log10(2 / t); // time before midnight -> depth
const D_EMBER = 0;
const D_GOLD = depthOf(0.03); // 72.96
const D_LIFE = depthOf(0.0005); // 144.08
const STOP = 141; // the camera rests ~3 units in front of the life ring

// beat durations (motion keys end inside them)
const B1 = 3.6, B2 = 3.4, B3 = 4.0;
const MOVE1 = 3.6, MOVE2 = 3.4, MOVE3 = 3.4;
const FREEZE_A = 1.4, FREEZE_B = 2.8; // world clock slows to a halt (beat 3)

export default {
  id: 'last-second',
  title: 'The last two seconds',
  transition: { type: 'zoom', dur: 1.2, sound: null },
  music: { mood: 'tense' },
  beats: [
    { dur: B1, hold: 3.6, notes: 'Here are the last two seconds before midnight. Our species, Homo sapiens, has been around for about 300,000 years: just the last two seconds of the day.' },
    { dur: B2, hold: 2.6, notes: 'All of written history, every empire, every book, every name we remember: the last three hundredths of a second.' },
    { dur: B3, hold: 3.6, notes: 'And one human life, eighty years? Half a millisecond. Shorter than a blink.' },
  ],
  create(ctx) {
    const { THREE, view, theme, M, ease } = ctx;
    const { clamp, lerp, smooth } = M;
    const io3 = ease.io3;

    // ---------------------------------------------------------------- motion
    // brake: fast start (derivative 0 at 0, peak early), long exponential stop
    const brake = (x) => (1 - Math.pow(2, -10 * Math.pow(x, 1.5))) / (1 - Math.pow(2, -10));
    const depthAt = (l0, l1, l2) =>
      -8 + 10 * io3(clamp(l0 / MOVE1)) + 76 * io3(clamp(l1 / MOVE2)) + (STOP - 78) * brake(clamp(l2 / MOVE3));
    // integral of smoothstep(FREEZE_A, FREEZE_B, u) du from 0 to x
    const freezeInt = (x) => {
      if (x <= FREEZE_A) return 0;
      const w = FREEZE_B - FREEZE_A;
      if (x >= FREEZE_B) return w * 0.5 + (x - FREEZE_B);
      const a = (x - FREEZE_A) / w;
      return w * (a * a * a - (a * a * a * a) / 2);
    };

    // ---------------------------------------------------------------- rings
    const majors = [5, 2, 1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01, 0.005, 0.002, 0.001, 0.0005];
    const rings = []; // { d, kind, tag }
    // kind: 0 minor, 1 major, 2 ember, 3 gold, 4 white
    const TAGS = { 1: '23:59:59', 0.1: '23:59:59.9', 0.01: '23:59:59.99', 0.001: '23:59:59.999' };
    for (let i = 0; i < majors.length; i++) {
      const t = majors[i], d = depthOf(t);
      rings.push({ d, kind: t === 2 ? 2 : t === 0.0005 ? 4 : 1, tag: TAGS[t] });
      if (i < majors.length - 1) {
        const d2 = depthOf(majors[i + 1]);
        for (let k = 1; k <= 9; k++) {
          const dm = lerp(d, d2, k / 10);
          if (Math.abs(dm - D_GOLD) < 0.55) continue;
          rings.push({ d: dm, kind: 0 });
        }
      }
    }
    rings.push({ d: D_GOLD, kind: 3 });
    const NR = rings.length;
    const rr = ctx.rng(41);

    const ringGeo = new THREE.InstancedBufferGeometry();
    const base = new THREE.PlaneGeometry(2, 2);
    ringGeo.index = base.index;
    ringGeo.setAttribute('position', base.getAttribute('position'));
    const aRing = new Float32Array(NR * 3);
    rings.forEach((r, i) => aRing.set([r.d, r.kind, rr()], i * 3));
    ringGeo.setAttribute('aRing', new THREE.InstancedBufferAttribute(aRing, 3));
    ringGeo.instanceCount = NR;

    const lin = (n, k = 1) => ctx.color(n).multiplyScalar(k);
    const goldCol = ctx.color('#ffc56a');
    const ringMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uCam: { value: 0 },
        uShutter: { value: 0 },
        uTau: { value: 0 },
        uIgn: { value: new THREE.Vector3() }, // ember, gold, white intensities
        uPulse: { value: 0 },
        uSpill: { value: new THREE.Vector3() },
        uTime: { value: lin('accent2') },
        uEmber: { value: lin('accent') },
        uGold: { value: goldCol },
        uWhite: { value: lin('ink') },
        uDG: { value: D_GOLD },
        uDL: { value: D_LIFE },
      },
      vertexShader: `
        in vec3 aRing;
        uniform float uCam, uShutter;
        out vec2 vQ; out float vD; out float vKind; out float vSeed; out float vE; out float vDepth;
        void main(){
          float kind = aRing.y;
          float ext = kind > 1.5 ? 1.45 : 1.16;
          vQ = position.xy * ext;
          vec3 w = vec3(vQ * ${R.toFixed(1)}, -aRing.x);
          vD = aRing.x - uCam;
          vKind = kind; vSeed = aRing.z; vDepth = aRing.x;
          // radial smear: during the shutter the ring was this much smaller on screen
          vE = clamp(uShutter / max(vD, .25), 0., .9);
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
        }`,
      fragmentShader: `
        uniform float uTau, uPulse, uDG, uDL;
        uniform vec3 uIgn, uSpill, uTime, uEmber, uGold, uWhite;
        in vec2 vQ; in float vD; in float vKind; in float vSeed; in float vE; in float vDepth;
        out vec4 fragColor;
        void main(){
          if (vD < .06) discard;
          float r = length(vQ);
          float fw = max(fwidth(r), 1e-5);
          bool special = vKind > 1.5;
          float halfW = vKind < .5 ? .0055 : (special ? .0085 : .0075);
          float rIn = 1. / (1. + vE);
          float lo = rIn - halfW, hi = 1. + halfW;
          // exact pixel coverage of the (smeared) band, energy kept constant
          float ov = max(0., min(r + fw * .5, hi) - max(r - fw * .5, lo));
          float cover = ov / fw;
          float line = cover * (2. * halfW) / (hi - lo);
          // soft halo around the band (world-scaled)
          float dist = max(max(lo - r, r - hi), 0.);
          float hw = (special ? .035 : .02) + vE * .5;
          if (dist > max(.07, hw * 6.) + fw && (r < .92 || r > 1.)) discard; // early out: most of the quad is empty
          float halo = exp(-dist / hw) * (special ? .1 : .035) * (2. * halfW) / (hi - lo) * 2.;
          halo *= smoothstep(.002, .0, fw * .02); // no halo on tiny far rings (avoids mush)
          // second ticks on the rim (majors and specials), only when close enough to resolve
          float ticks = 0.;
          if (vKind > .5) {
            float a = atan(vQ.y, vQ.x) / 6.2831853 * 60.;
            float fa = abs(fract(a + .5) - .5) * 6.2831853 / 60. * r;
            float five = step(abs(fract(a / 5. + .5) - .5), .5 / 5. + .001);
            float len = mix(.018, .04, five);
            float tw = .0022;
            float ta = 1. - smoothstep(tw, tw + fw, fa);
            float tr = smoothstep(1. - halfW - len - fw, 1. - halfW - len, r) * (1. - smoothstep(1. - halfW - .004, 1. - halfW, r));
            ticks = ta * tr * mix(.35, .8, five) * smoothstep(.012, .004, fw) * (1. - vE * 4.);
          }
          // colour and intensity by kind
          vec3 col; float k; float fogL;
          float shimmer = 1. + .1 * sin(uTau * 2.3 + vSeed * 40.);
          if (vKind < .5) { col = uTime; k = .35; fogL = 52.; }
          else if (vKind < 1.5) { col = uTime; k = 1.5; fogL = 60.; }
          else if (vKind < 2.5) { col = mix(uTime * .8, uEmber, smoothstep(.0, .3, uIgn.x)); k = max(1.5, uIgn.x * 9.); fogL = 220.; }
          else if (vKind < 3.5) { col = uGold; k = uIgn.y * 7.; fogL = 260.; }
          else { col = uWhite; k = uIgn.z * 6. * (1. + uPulse * 1.2); fogL = 320.; shimmer = 1. + .06 * sin(uTau * 3.1); }
          // light from the special rings spilling onto their neighbours
          if (!special) {
            col += uEmber * uSpill.x * exp(-abs(vDepth) / 5.) * 3.
                 + uGold * uSpill.y * exp(-abs(vDepth - uDG) / 5.) * 3.
                 + uWhite * uSpill.z * exp(-abs(vDepth - uDL) / 6.) * 2.;
          }
          float fog = exp(-max(vD - 4., 0.) / fogL);
          float nearF = smoothstep(.06, .9, vD);
          // hot core: special rings burn whiter at their centre line
          vec3 lc = special ? mix(col, uWhite, .35) : col;
          vec3 c = (lc * line + col * (halo + ticks * (1. - cover))) * k * shimmer * fog * nearF;
          fragColor = vec4(c, 1.);
        }`,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.frustumCulled = false;

    // ---------------------------------------------------------------- dust
    const ND = 6000, SPAN = 60;
    const dr = ctx.rng(7);
    const aDust = new Float32Array(ND * 4);
    for (let i = 0; i < ND; i++) {
      const rad = Math.sqrt(lerp(0.02, 0.86, dr())) * 3.9;
      aDust.set([rad, dr() * Math.PI * 2, dr() * SPAN, dr()], i * 4);
    }
    const dustGeo = new THREE.InstancedBufferGeometry();
    dustGeo.index = base.index;
    dustGeo.setAttribute('position', base.getAttribute('position'));
    dustGeo.setAttribute('aP', new THREE.InstancedBufferAttribute(aDust, 4));
    dustGeo.instanceCount = ND;
    const dustMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uCam: { value: 0 },
        uDrift: { value: 0 },
        uStreak: { value: 0 },
        uRes: { value: new THREE.Vector2(1920, 1080) },
        uPx: { value: 1 },
        uFocus: { value: 12 },
        uCoc: { value: 5 },
        uDL: { value: D_LIFE },
        uWhiteGlow: { value: 0 },
        uGain: { value: 4 },
        uEmberGlow: { value: 0 },
        uTime: { value: lin('accent2') },
        uEmber: { value: lin('accent') },
        uWhite: { value: lin('ink') },
      },
      vertexShader: `
        in vec4 aP;
        uniform float uCam, uDrift, uStreak, uPx, uFocus, uCoc, uDL, uWhiteGlow, uEmberGlow, uGain;
        uniform vec2 uRes;
        uniform vec3 uTime, uEmber, uWhite;
        out vec2 vL; out float vLen; out float vW; out vec3 vCol;
        void main(){
          float seed = aP.w;
          float pd = uCam - 1.5 + mod(aP.z - uCam - uDrift * (.6 + seed * .8), ${SPAN.toFixed(1)});
          float ang = aP.y + uDrift * (seed - .5) * .05;
          vec3 head = vec3(cos(ang) * aP.x, sin(ang) * aP.x, -pd);
          vec3 tail = head - vec3(0., 0., uStreak * (.8 + seed * .5));
          vec4 vh = viewMatrix * vec4(head, 1.);
          vec4 vt = viewMatrix * vec4(tail, 1.);
          float D = -vh.z;
          if (D < .2) { gl_Position = vec4(2., 2., 2., 1.); vCol = vec3(0.); return; }
          vec4 ch = projectionMatrix * vh;
          vec4 ct = projectionMatrix * vt;
          vec2 sh = ch.xy / ch.w * uRes * .5;
          vec2 st = ct.xy / ct.w * uRes * .5;
          vec2 dir = st - sh;
          float len = length(dir);
          vec2 n = len > 1e-3 ? dir / len : vec2(1., 0.);
          vec2 pp = vec2(-n.y, n.x);
          float w0 = (1.1 + seed * 1.6) * uPx;
          float coc = uCoc * uPx * (max(0., uFocus - D) / D + .12 * max(0., D - uFocus) / D);
          float w = w0 + min(coc, 60. * uPx);
          float along = position.y > 0. ? len + w : -w;
          float across = position.x * w;
          vec2 sp = sh + n * along + pp * across;
          gl_Position = vec4(sp / (uRes * .5) * ch.w, ch.z, ch.w);
          vL = vec2(along, across); vLen = len; vW = w;
          // colour: pale time-dust, a few embers; lit by nearby special rings
          vec3 c = mix(uTime * .55 + vec3(.25), uWhite, .35);
          if (seed > .955) c = uEmber * 1.6;
          c += uWhite * uWhiteGlow * exp(-abs(pd - uDL) / 2.5) * 1.2;
          c += uEmber * uEmberGlow * exp(-abs(pd) / 3.) * 2.;
          float fog = exp(-max(D - 2., 0.) / 11.);
          float energy = (w0 * w0) / (w * w) * pow(w / (w + len), .55);
          float tw = .55 + .45 * fract(seed * 91.7);
          fog *= 1. - smoothstep(uDL - 1.5, uDL + 3., pd);
          vCol = c * fog * energy * tw * smoothstep(.2, .8, D) * uGain;
        }`,
      fragmentShader: `
        in vec2 vL; in float vLen; in float vW; in vec3 vCol;
        out vec4 fragColor;
        void main(){
          float a = clamp(vL.x, 0., vLen);
          float d = length(vec2(vL.x - a, vL.y)) / vW;
          float disc = 1. - smoothstep(.55, 1., d);
          float core = exp(-d * d * 4.);
          float big = clamp((vW - 3.) / 10., 0., 1.); // bokeh: flatter disc, faint rim
          float m = mix(core, disc * (.7 + .3 * smoothstep(.6, .95, d)), big);
          fragColor = vec4(vCol * m, 1.);
        }`,
    });
    const dust = new THREE.Mesh(dustGeo, dustMat);
    dust.frustumCulled = false;

    const scene = new THREE.Scene();
    scene.add(ringMesh, dust);
    const cam = ctx.camera({ fov: 62, near: 0.05, far: 600 });
    const rig = ctx.rig(cam).sway(0.03, 0.3);
    const hdr = ctx.target({ samples: 4 });

    // background: violet breath, light at the vanishing point, edge flash when crossing a special ring
    const bg = ctx.pass(ctx.GLSL.noise + `
      uniform vec3 uBg, uViolet, uGlowCol, uFlashCol;
      uniform vec2 uVP;
      uniform float uGlow, uFlash, uTau;
      void main(){
        float asp = uRes.x / uRes.y;
        vec2 q = (vUv - .5) * vec2(asp, 1.);
        vec2 v = (vUv - uVP) * vec2(asp, 1.);
        float dv = length(v);
        vec3 c = uBg;
        float n = fbm(vec3(q * 1.6, uTau * .03));
        c += uViolet * (.6 + .8 * n) * (1. - smoothstep(.0, 1.2, length(q)) * .4);
        c += uGlowCol * uGlow * (exp(-dv * 9.) * .5 + exp(-dv * 40.) * .8 + exp(-dv * 2.5) * .06);
        float e = smoothstep(.25, 1.05, length(q));
        c += uFlashCol * uFlash * e * e;
        fragColor = vec4(c, 1.);
      }`, {
      uBg: ctx.color('bg'), uViolet: ctx.color('#140c2a').multiplyScalar(0.35), uGlowCol: lin('accent2').lerp(ctx.color('ink'), 0.5),
      uFlashCol: lin('accent'), uVP: new THREE.Vector2(0.5, 0.5), uGlow: 0.3, uFlash: 0, uTau: 0,
    });

    // ---------------------------------------------------------------- 2-D layer
    const ui = ctx.layer();
    const srgb = (n) => ctx.color(n, 'srgb');
    const mkScrim = (x, y, w, h, a) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({
        transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uA: { value: a }, uC: { value: srgb('bg') } },
        vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: 'uniform float uA; uniform vec3 uC; varying vec2 vU; void main(){ float d = length((vU - .5) * 2.); gl_FragColor = vec4(uC, uA * pow(1. - smoothstep(0., 1., d), 1.4)); }',
      }));
      m.position.set(x, y, 0);
      m.userData.base = a;
      ui.add(m);
      return m;
    };
    const scrimTop = mkScrim(960, 140, 1100, 240, 0.7);
    const scrimLeft = mkScrim(420, 870, 1000, 300, 0.6);
    const scrimLow = mkScrim(960, 860, 1300, 330, 0.55);
    const scrimChy = mkScrim(330, 985, 760, 150, 0.75);

    // ring tags: the moment each decade ring stands for, beside its left edge
    const tagRings = rings.filter((r) => r.tag);
    const tags = tagRings.map((r) => {
      const t = ctx.text(r.tag, { font: 'mono', size: 17, color: theme.muted, letterSpacing: 0.2, anchor: 'middle' });
      ui.add(t.mesh);
      return { t, d: r.d };
    });

    // readout: fixed template, digits drawn from strips (no re-raster per frame)
    // "23:59:5" + strip(8/9) + "." + 4 strips
    const RO_STR = '23:59:5' + '0123456789' + '.' + '0123456789'.repeat(4);
    const roOpts = { font: 'mono', size: 64, color: theme.accent2, letterSpacing: 0.04, y: 150, anchor: 'baseline' };
    const ro = ctx.text(RO_STR, roOpts);
    const roGlow = ctx.text(RO_STR, { ...roOpts, opacity: 0.55 });
    const adv = ro.glyphs[1].x - ro.glyphs[0].x;
    const roW = adv * 13;
    ro.x = roGlow.x = 960 - roW / 2 - ro.glyphs[0].x;
    ui.add(roGlow.mesh, ro.mesh);
    // slot of each glyph in the 13-char template and the digit it shows (-1 = fixed glyph)
    const slotOf = [], digitOf = [];
    ro.glyphs.forEach((g, i) => {
      if (i < 7) { slotOf.push(i); digitOf.push(-1); }
      else if (i < 17) { slotOf.push(7); digitOf.push(i - 7); }
      else if (i === 17) { slotOf.push(8); digitOf.push(-1); }
      else { const j = i - 18; slotOf.push(9 + Math.floor(j / 10)); digitOf.push(j % 10); }
    });
    const x0g = ro.glyphs[0].x;
    const want = new Int8Array(13);
    let roKey = -1;
    const setReadout = (tb, alpha, rise) => {
      // tb: seconds before midnight -> "23:59:SS.ffff"
      const units = Math.min(599999, Math.round((60 - tb) * 1e4)); // 1e-4 s units within the minute
      const sec = Math.floor(units / 1e4), frac = units % 1e4;
      want[7] = sec % 10;
      want[9] = Math.floor(frac / 1000); want[10] = Math.floor(frac / 100) % 10; want[11] = Math.floor(frac / 10) % 10; want[12] = frac % 10;
      const key = units + '|' + alpha.toFixed(3) + '|' + rise.toFixed(2);
      if (key === roKey) return;
      roKey = key;
      const fill = (txt, blur) => txt.each((g, i) => {
        const slot = slotOf[i], dg = digitOf[i];
        const on = dg < 0 || (slot === 7 ? want[7] === dg : want[slot] === dg);
        g.dx = x0g + slot * adv - g.x;
        g.dy = rise * (1 + slot * 0.08);
        g.alpha = on ? alpha : 0;
        g.blur = blur;
      });
      fill(ro, 0);
      fill(roGlow, 14);
    };

    // labels
    const lab = (str, o) => { const t = ctx.text(str, o); ui.add(t.mesh); return t; };
    const kSap = lab('HOMO SAPIENS', { font: 'mono', size: 24, color: theme.accent, letterSpacing: 0.25, x: 120, y: 840 });
    const tSap = lab('the last ~2 seconds', { font: 'sans', weight: 300, size: 48, x: 120, y: 900 });
    const kWri = lab('ALL OF WRITTEN HISTORY', { font: 'mono', size: 24, color: theme.accent, letterSpacing: 0.25, x: 120, y: 840 });
    const tWri = lab('the last 0.03 seconds', { font: 'sans', weight: 300, size: 48, x: 120, y: 900 });
    const kLife = lab('ONE HUMAN LIFE', { font: 'mono', size: 26, letterSpacing: 0.3, x: 960, y: 790, align: 'center' });
    const tLife = lab('half a millisecond', { font: 'sans', weight: 300, size: 64, x: 960, y: 870, align: 'center' });
    const tBlink = lab('Shorter than a blink.', { font: 'sans', weight: 300, size: 40, color: theme.accent, x: 960, y: 935, align: 'center' });

    // the chyron (identical in every scene)
    const chyText = lab('1 SECOND ≈ 160,000 YEARS', { font: 'mono', size: 24, x: 128, y: 990, align: 'left', anchor: 'baseline', color: theme.accent2, letterSpacing: 0.2 });
    const chyRing = new THREE.Mesh(new THREE.RingGeometry(12.25, 13.75, 64), new THREE.MeshBasicMaterial({ color: srgb('accent2'), transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthTest: false }));
    chyRing.position.set(100, 981, 0);
    const hand = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 10), new THREE.MeshBasicMaterial({ color: srgb('accent2'), transparent: true, side: THREE.DoubleSide, depthTest: false }));
    ui.add(chyRing, hand);

    let postCa = 0.02, postExp = 1;
    const v3 = new THREE.Vector3();
    const proj = (x, y, z) => {
      v3.set(x, y, z).project(cam);
      return view.fromClip(v3.x, v3.y);
    };

    return {
      update(s) {
        const l0 = s.lt(0), l1 = s.lt(1), l2 = s.lt(2);
        // camera depth along the tunnel (pure function of the beat clocks)
        const enterK = ease.out3(clamp(s.enter));
        let depth = depthAt(l0, l1, l2) - (1 - enterK) * 9;
        const h = 1 / 60;
        const beat = s.beat;
        const prev = depthAt(beat === 0 ? l0 - h : l0, beat === 1 ? l1 - h : l1, beat === 2 ? l2 - h : l2);
        let speed = Math.abs(depthAt(l0, l1, l2) - prev) / h + (1 - enterK) * 22;
        if (!s.active && s.exit > 0) speed = 0;
        const freeze = smooth(clamp((l2 - FREEZE_A) / (FREEZE_B - FREEZE_A)));
        const tau = s.t - freezeInt(Math.max(0, l2));
        const shutter = Math.min(speed, 90) / 40; // world units smeared per frame (virtual 1/40 s)

        // camera: a slow meander around the axis (function of depth, so it freezes with it), dolly-zoom at the stop
        const stopK = smooth(clamp((depth - 112) / (STOP - 112)));
        const mx = 0.45 * Math.sin(depth * 0.021 + 0.6) * (1 - stopK * 0.85);
        const my = 0.32 * Math.cos(depth * 0.017) * (1 - stopK * 0.85) - 0.12 * stopK;
        rig.at([mx, my, -depth]).look([mx * 0.2, my * 0.2, -depth - 40]).roll(0.06 * Math.sin(depth * 0.013) + 0.02 * Math.sin(tau * 0.21));
        rig.fov(lerp(62, 86, ease.io2(stopK)));
        rig.sway(0.03, 0.3).apply(tau);

        // special rings
        const ignEmber = lerp(0.18, 1, s.k(0, 0.4, 2.2, 'in2'));
        const ignGold = 0.85 + 0.25 * s.k(1, 1.0, 2.6, 'io2');
        const pulse = Math.exp(-(((l2 - 2.62) / 0.09) ** 2)) + 0.45 * Math.exp(-(((l2 - 2.92) / 0.1) ** 2));
        const ignWhite = 0.55 + 0.6 * s.k(2, 0.3, 2.8, 'io2');
        ringMat.uniforms.uCam.value = depth;
        ringMat.uniforms.uShutter.value = shutter;
        ringMat.uniforms.uTau.value = tau;
        ringMat.uniforms.uIgn.value.set(ignEmber, ignGold, ignWhite);
        ringMat.uniforms.uPulse.value = pulse;
        ringMat.uniforms.uSpill.value.set(s.k(0, 0.8, 2.6) * 0.5, 0.15 + 0.35 * s.k(1, 1.6, 3.0), 0.1 + 0.5 * s.k(2, 1.0, 3.0));

        // dust
        dustMat.uniforms.uCam.value = depth;
        dustMat.uniforms.uDrift.value = tau * 0.35;
        dustMat.uniforms.uStreak.value = Math.min(speed, 90) / 40 * 2.2;
        dustMat.uniforms.uRes.value.set(hdr.width, hdr.height);
        dustMat.uniforms.uPx.value = hdr.height / 1080;
        dustMat.uniforms.uFocus.value = lerp(14, D_LIFE - STOP, stopK);
        dustMat.uniforms.uCoc.value = lerp(2.2, 7, stopK);
        dustMat.uniforms.uWhiteGlow.value = ignWhite * (0.3 + 0.7 * stopK) * (1 + pulse);
        dustMat.uniforms.uEmberGlow.value = ignEmber * 0.6;

        // background: vanishing-point glow and the edge flash when we fly through a special ring
        const vp = proj(0, 0, -depth - 400);
        const [u, v] = view.toUv(vp[0], vp[1]);
        const dE = depth - D_EMBER, dG = depth - D_GOLD;
        const flashE = (dE < 0 ? Math.exp(-((dE / 2.2) ** 2)) : Math.exp(-dE / 0.9) * 0.85 + 0.02 * Math.exp(-dE / 8)) * ignEmber;
        const flashG = dG < 0 ? Math.exp(-((dG / 3) ** 2)) : Math.exp(-dG / 1.6);
        bg.set({ uVP: bg.u.uVP.value.set(u, v), uGlow: lerp(0.22, 0.1, stopK) * (1 + pulse * 1.5), uFlash: flashE * 0.35 + flashG * 0.3, uTau: tau });
        bg.u.uFlashCol.value.copy(ctx.color('accent')).lerp(goldCol, clamp(depth / 40));

        // ---------------- 2-D
        const vis = s.enter * (1 - s.exit);
        // readout: pinned at 23:59:58.0000 until we cross into the last two seconds
        const dStar = depth <= 0 ? 0 : depth + (D_LIFE - STOP) * smooth(clamp((depth - 100) / (STOP - 100)));
        const tb = 2 / Math.pow(10, dStar / 40);
        const roIn = s.k(0, 0.1, 0.9, 'out3');
        setReadout(tb, roIn, (1 - roIn) * 18);
        ro.opacity = vis;
        roGlow.opacity = vis * 0.5;
        scrimTop.material.uniforms.uA.value = scrimTop.userData.base * vis;

        // ring tags
        for (const tg of tags) {
          const D = tg.d - depth;
          let a = 0;
          if (D > 0.5) {
            const [x, y] = proj(-R, 0, -tg.d);
            const [cx] = proj(0, 0, -tg.d);
            const rpx = cx - x;
            tg.t.x = x + 16;
            tg.t.y = y;
            a = smooth(clamp((rpx - 90) / 80)) * (1 - smooth(clamp((rpx - 700) / 160))) * (1 - freeze);
          }
          tg.t.opacity = a * vis * 0.9;
        }

        // labels
        const pSap = s.k(0, 1.4, 2.6) * (1 - s.k(1, 0, 0.5));
        kSap.show(pSap, { style: 'type', by: 'char', stagger: 0.7 });
        tSap.show(pSap, { style: 'rise', by: 'word', stagger: 0.4 });
        const pWri = s.k(1, 2.0, 3.2) * (1 - s.k(2, 0, 0.5));
        kWri.show(pWri, { style: 'type', by: 'char', stagger: 0.7 });
        tWri.show(pWri, { style: 'rise', by: 'word', stagger: 0.4 });
        scrimLeft.material.uniforms.uA.value = scrimLeft.userData.base * Math.max(pSap, pWri) * vis;
        kLife.show(s.k(2, 2.6, 3.4), { style: 'rise', by: 'char', stagger: 0.5 });
        tLife.show(s.k(2, 2.8, 3.8), { style: 'focus', by: 'word', stagger: 0.35 });
        tBlink.show(s.k(2, 3.4, 4.0), { style: 'blur', by: 'word', stagger: 0.3 });
        scrimLow.material.uniforms.uA.value = scrimLow.userData.base * s.k(2, 2.2, 3.2) * vis;
        scrimChy.material.uniforms.uA.value = scrimChy.userData.base * vis * (0.5 + 0.5 * stopK);
        for (const t of [kSap, tSap, kWri, tWri, kLife, tLife, tBlink]) t.opacity = vis;

        // chyron
        const chyA = vis;
        chyText.show(s.k(0, 0, 0.25, 'out3'), { style: 'rise', by: 'all' });
        chyText.opacity = chyA;
        chyRing.material.opacity = 0.7 * chyA;
        hand.material.opacity = chyA;
        const st = Math.floor(s.t), fr = s.t - st;
        const ang = ((st - 1 + ease.out3(Math.min(1, fr / 0.12))) * 6 * Math.PI) / 180;
        hand.rotation.z = ang;
        hand.position.set(100 + Math.sin(ang) * 5, 981 - Math.cos(ang) * 5, 0);

        // sound
        s.cue('tick', s.k(0, 0, 0.02, 'lin') > 0, { id: 'chy0', gain: 0.25 });
        s.cue('whoosh', s.k(0, 0.2, 0.22, 'lin') > 0, { id: 'w1', gain: 0.45, dur: 2 });
        s.cue('pluck', s.on(0) && depthAt(l0, 0, 0) >= D_EMBER, { id: 'p1', degree: 0, gain: 0.35 });
        s.cue('whoosh', s.k(1, 0, 0.02, 'lin') > 0, { id: 'w2', gain: 0.4, dur: 2 });
        s.cue('pluck', s.on(1) && depthAt(MOVE1, l1, 0) >= D_GOLD, { id: 'p2', degree: 4, gain: 0.35 });
        s.cue('thud', s.k(2, 2.6, 2.62, 'lin') > 0, { id: 'heart', gain: 0.5 });
        s.amb('speed', 0.5 * (1 - freeze));

        postCa = 0.02 * (1 - freeze);
        postExp = 1 + pulse * 0.08;
      },
      render(target) {
        bg.render(hdr);
        ctx.draw(scene, cam, hdr, { clear: false });
        ctx.post(hdr, target, { bloom: 1.1, threshold: 0.8, vignette: 0.55, grain: 0.035, ca: postCa, exposure: postExp });
        ctx.draw(ui, view.cam, target, { clear: false });
      },
    };
  },
};
