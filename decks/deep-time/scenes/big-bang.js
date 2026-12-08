// Scene 1: big-bang. Total black and silence; one tiny point of white light
// breathes in the centre while "13.8 BILLION YEARS AGO" types under it. The
// point inhales, then EXPLODES: a white-out, 80,000 particles blasting out past
// the camera with god-rays and a hard shake, cooling from white-hot through
// gold and ember to deep red. The blast slows into a churning glowing foam the
// camera drifts back through; the title rises out of the glow; the film's clock
// (the chyron) starts at T + 0 SECONDS and runs to T + 3 MINUTES.
// Techniques: custom THREE.Points shader (pure function of time since the
// bang), additive billboard for the point / fireball, additive full-screen
// flash and haze passes, a radial-blur god-ray pass, HDR + post bloom.

const N = 80000;
const BANG = 0.5; // seconds into beat 2

// chyron timeline: [beat, seconds, string]
const CHY = [
  [1, BANG, 'T + 0 SECONDS'],
  [1, 1.6, 'T + 1 SECOND'],
  [2, 1.0, 'T + 1 MINUTE'],
  [2, 2.6, 'T + 3 MINUTES'],
];

export default {
  id: 'big-bang',
  title: 'Three Minutes of Forever',
  transition: 'black',
  music: { mood: 'none' },
  beats: [
    { dur: 3.6, hold: 2.8, notes: 'Before anything, there is a single moment. Thirteen point eight billion years ago, the clock of the universe starts.' },
    { dur: 2.8, hold: 2.0, notes: 'The Big Bang. Space, matter, light and time itself, all beginning at once.' },
    { dur: 3.8, hold: 2.4, notes: 'In its first three minutes the universe makes the hydrogen that is still in every glass of water you drink.' },
    { dur: 2.4, hold: 3.0, notes: 'This is the whole life of the universe, from its first instant to its last, in three minutes.' },
  ],
  create(ctx) {
    const { THREE, view, theme, M, gfx, GLSL } = ctx;
    const TAU = Math.PI * 2;
    const r = M.rng(1388);

    // ---------- particles: directions clumped into filaments ----------
    const hash3 = (x, y, z) => {
      const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
      return s - Math.floor(s);
    };
    const vn3 = (x, y, z) => {
      const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
      const fx = x - ix, fy = y - iy, fz = z - iz;
      const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), uz = fz * fz * (3 - 2 * fz);
      const l = (a, b, t) => a + (b - a) * t;
      const c = (dx, dy, dz) => hash3(ix + dx, iy + dy, iz + dz);
      return l(
        l(l(c(0, 0, 0), c(1, 0, 0), ux), l(c(0, 1, 0), c(1, 1, 0), ux), uy),
        l(l(c(0, 0, 1), c(1, 0, 1), ux), l(c(0, 1, 1), c(1, 1, 1), ux), uy),
        uz,
      );
    };
    const fbm3 = (x, y, z) => vn3(x, y, z) * 0.55 + vn3(x * 2.1 + 5, y * 2.1, z * 2.1) * 0.3 + vn3(x * 4.3, y * 4.3 + 9, z * 4.3) * 0.15;

    const dir = new Float32Array(N * 3), spd = new Float32Array(N), siz = new Float32Array(N), sed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      let x, y, z, ridge;
      for (let tries = 0; tries < 80; tries++) {
        const u = r() * 2 - 1, a = r() * TAU, q = Math.sqrt(1 - u * u);
        x = q * Math.cos(a); y = u; z = q * Math.sin(a);
        const n1 = fbm3(x * 2.2 + 3, y * 2.2, z * 2.2 - 1);
        const n2 = fbm3(x * 5.3 - 4, y * 5.3 + 2, z * 5.3);
        // iso-lines of two noise fields on the sphere: a web of thin filaments
        ridge = Math.max(Math.exp(-(((n1 - 0.47) / 0.02) ** 2)), 0.75 * Math.exp(-(((n2 - 0.47) / 0.018) ** 2)));
        if (r() < 0.015 + 0.985 * ridge) break;
      }
      dir.set([x, y, z], i * 3);
      // speed: gaussian, knotted along the filaments so the shell has depth structure
      const knot = fbm3(x * 4 + 11, y * 4, z * 4 + 7);
      let sp = 0.95 + r.gauss() * 0.3 + (knot - 0.5) * 0.5;
      if (i % 5 === 0) sp = 1.25 + r() * 0.35; // a thin bright outer shell
      spd[i] = M.clamp(sp, 0.3, 1.6);
      siz[i] = (0.18 + 0.5 * r() ** 3) * (r() < 0.012 ? 1.8 : 1);
      sed[i] = r();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(spd, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(siz, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(sed, 1));

    const pMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTb: { value: -1 }, uPx: { value: 800 }, uExpand: { value: 1 }, uFoam: { value: 0 },
        uT: { value: 0 }, uGain: { value: 1 }, uEmber: { value: ctx.color('accent') },
      },
      vertexShader: GLSL.hash + GLSL.color + `
        in vec3 aDir; in float aSpeed, aSize, aSeed;
        uniform float uTb, uPx, uExpand, uFoam, uT, uGain;
        uniform vec3 uEmber;
        out vec3 vCol;
        float vn(vec3 p){ vec3 i = floor(p), f = fract(p); vec3 u = f * f * (3. - 2. * f);
          float a = mix(mix(hash13(i), hash13(i + vec3(1,0,0)), u.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), u.x), u.y);
          float b = mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), u.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), u.x), u.y);
          return mix(a, b, u.z); }
        float fb(vec3 p){ return vn(p) * .57 + vn(p * 2.03 + 7.1) * .29 + vn(p * 4.1 + 3.3) * .14; }
        void main(){
          float tb = max(uTb, 0.);
          float R = aSpeed * 60. * (1. - exp(-tb * 2.2)) * uExpand;
          // early on, per-particle lag smears the shell into streaks along the radius
          R *= 1. - .18 * aSeed * exp(-tb * 1.5);
          vec3 p = aDir * R;
          if (uFoam > 0.001) {
            vec3 q = p * .05 + vec3(uT * .035, -uT * .02, uT * .03);
            vec3 d = vec3(fb(q), fb(q + vec3(5.2, 1.3, 2.8)), fb(q + vec3(9.1, 4.7, 7.3))) - .5;
            p += d * uFoam * (3. + R * .12);
          }
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * mv;
          float z = -mv.z;
          // points start small (a dense white-hot core) and swell as they fly
          float wsz = aSize * (.06 + .94 * smoothstep(0., 45., R)) * (1. + uFoam * .45);
          float sz = wsz * uPx / max(z, .05);
          float ps = clamp(sz, 1.6, 64.);
          gl_PointSize = ps;
          // temperature: hot at the core (slow particles), cooling with time and radius
          float sf = clamp((aSpeed - .3) / 1.3, 0., 1.);
          float T = 1450. + (28000. * exp(-tb * 2.4) + 3000.) * pow(1. - sf, 1.7) + 700. * (1. - sf);
          vec3 c = blackbody(min(T, 6800.));
          // lean the middle temperatures toward the deck's ember
          float emb = smoothstep(1700., 2600., T) * (1. - smoothstep(3200., 4800., T));
          c = mix(c, uEmber * .9, emb * .45);
          float I = 1.5 + 28.5 * exp(-tb * 4.);
          // energy: sub-pixel points dim by area; near points fade out instead of filling the lens
          float area = min(1., (sz * sz) / (ps * ps));
          float near = smoothstep(2., 9., z);
          float twinkle = .75 + .25 * sin(uT * (1.5 + aSeed * 3.) + aSeed * 40.);
          vCol = c * I * area * near * twinkle * uGain * step(0., uTb) * mix(.7, 1.3, aSeed);
        }`,
      fragmentShader: `
        in vec3 vCol; out vec4 fragColor;
        void main(){
          vec2 d = gl_PointCoord - .5; float r2 = dot(d, d) * 4.;
          float a = exp(-r2 * 4.) * (1. - smoothstep(.8, 1., r2));
          fragColor = vec4(vCol * a, 1.);
        }`,
    });
    const pts = new THREE.Points(geo, pMat);
    pts.frustumCulled = false;

    // ---------- the point before the bang / the fireball after ----------
    const coreMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uScale: { value: 1 }, uCore: { value: 0.01 }, uHalo: { value: 0.1 }, uI: { value: 0 }, uH: { value: 0 },
        uHaloCol: { value: new THREE.Color(1, 0.93, 0.9) },
      },
      vertexShader: `
        uniform float uScale; out vec2 vP;
        void main(){
          vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.);
          mv.xy += position.xy * uScale;
          vP = position.xy * uScale;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uCore, uHalo, uI, uH; uniform vec3 uHaloCol;
        in vec2 vP; out vec4 fragColor;
        void main(){
          float r = length(vP);
          float core = exp(-pow(r / uCore, 2.));
          float halo = exp(-r / uHalo) * .6 + exp(-pow(r / (uHalo * 3.5), 2.)) * .15;
          vec3 c = vec3(1.) * core * uI + uHaloCol * halo * uH;
          fragColor = vec4(c, 1.);
        }`,
    });
    const core = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), coreMat);
    core.frustumCulled = false;

    const scene = new THREE.Scene();
    scene.add(pts, core);
    const cam = ctx.camera({ fov: 40, near: 0.05, far: 600, position: [0, 0, 6], target: [0, 0, 0] });
    const rig = ctx.rig(cam).sway(0.03, 0.2);
    const hdr = ctx.target({ samples: 0 });
    const raysT = ctx.target({ scale: 0.5, depth: false });

    // ---------- full-screen passes ----------
    // haze: the hot fog of light the blast becomes (foam walls + soft glow)
    const haze = ctx.pass(GLSL.noise + GLSL.color + `
      uniform float uK, uZoom, uFlash; uniform vec3 uEmber, uDeep; uniform vec2 uC;
      void main(){
        vec2 q = (vUv - uC) * vec2(uRes.x / uRes.y, 1.);
        float rr = length(q);
        vec2 p = q * (1.5 + uZoom * .5);
        vec2 w = warp2(p * .7 + 3., uTime * .035) * 1.3;
        float n = fbm(p * 1.4 + w + vec2(uTime * .015, 0.));
        float wisp = pow(1. - abs(2. * n - 1.), 9.);
        float n2 = fbm(p * 3.1 - w * .6 + 9.);
        float centre = exp(-rr * rr * 1.6);
        float wisp2 = pow(1. - abs(2. * n2 - 1.), 8.);
        vec3 c = uEmber * (wisp * (.35 + .9 * n2) + wisp2 * .3) * (.2 + .8 * centre)
               + uDeep * n * n * centre * .35;
        fragColor = vec4(c * uK, 1.);
      }`, { uK: 0, uZoom: 0, uFlash: 0, uEmber: ctx.color('accent'), uDeep: new THREE.Color(0.35, 0.05, 0.03), uC: new THREE.Vector2(0.5, 0.5) }, { blending: 'add' });

    // white-out flash
    const flash = ctx.pass(`
      uniform float uF; uniform vec2 uC;
      void main(){
        vec2 q = (vUv - uC) * vec2(uRes.x / uRes.y, 1.);
        float r2 = dot(q, q);
        vec3 c = vec3(1., .97, .94) * uF * (.55 + 1.4 * exp(-r2 * 5.));
        fragColor = vec4(c, 1.);
      }`, { uF: 0, uC: new THREE.Vector2(0.5, 0.5) }, { blending: 'add' });

    // god rays: radial blur (12 taps) toward the screen-space centre of the blast
    const rays = ctx.pass(GLSL.hash + `
      uniform sampler2D tA; uniform vec2 uC; uniform float uK, uLen;
      void main(){
        vec2 d = uC - vUv;
        float j = hash12(gl_FragCoord.xy);
        vec3 acc = vec3(0.); float w = 0.;
        for (int i = 0; i < 12; i++) {
          float f = (float(i) + j) / 12.;
          vec3 s = texture(tA, vUv + d * f * uLen).rgb;
          float k = 1. - f * .6;
          acc += max(s - .6, 0.) * k; w += k;
        }
        fragColor = vec4(acc / w * uK, 1.);
      }`, { tA: null, uC: new THREE.Vector2(0.5, 0.5), uK: 0, uLen: 0.6 });
    const addRays = ctx.pass(`uniform sampler2D tA; void main(){ fragColor = vec4(texture(tA, vUv).rgb, 1.); }`, { tA: null }, { blending: 'add' });

    // ---------- 2-D layer: text, scrim, chyron ----------
    const ui = ctx.layer();
    const srgb = (n) => ctx.color(n, 'srgb');

    const scrim = new THREE.Mesh(
      new THREE.PlaneGeometry(1300, 420),
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uCol: { value: srgb('bg') }, uA: { value: 0 } },
        vertexShader: `out vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: `uniform vec3 uCol; uniform float uA; in vec2 vUv; out vec4 fragColor;
          void main(){ float r = length(vUv * 2. - 1.); float a = uA * exp(-r * r * 1.8) * (1. - smoothstep(.8, 1., r)); fragColor = vec4(uCol, a); }`,
      }),
    );
    scrim.position.set(960, 520, 0);
    scrim.renderOrder = -10;

    const ago = ctx.text('13.8 BILLION YEARS AGO', { font: 'mono', size: 26, x: 960, y: 640, align: 'center', color: theme.muted, letterSpacing: 0.35 });
    const caret = new THREE.Mesh(new THREE.PlaneGeometry(2, 28), new THREE.MeshBasicMaterial({ color: srgb('muted'), transparent: true, side: THREE.DoubleSide, depthTest: false }));

    // title: 118 px with .18 tracking is wider than its 1700 px box; scale it to fit on one line
    const TITLE = 'THREE MINUTES OF FOREVER';
    const tOpt = { font: 'sans', weight: 300, size: 118, x: 960, y: 540, align: 'center', color: theme.ink, letterSpacing: 0.18 };
    let title = ctx.text(TITLE, tOpt);
    if (title.width > 1700 || title.lines.length > 1) {
      const sz = Math.floor((118 * 1700) / title.width);
      title.dispose();
      title = ctx.text(TITLE, { ...tOpt, size: sz, maxWidth: 1760 });
    }
    const sub = ctx.text('The whole life of the universe, in three minutes.', { font: 'sans', weight: 300, size: 40, x: 960, y: 640, align: 'center', color: theme.accent });

    // the chyron (identical in every scene)
    const chyText = ctx.text(CHY[0][2], { font: 'mono', size: 24, x: 128, y: 990, align: 'left', anchor: 'baseline', color: theme.accent2, letterSpacing: 0.2 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(12.25, 13.75, 64), new THREE.MeshBasicMaterial({ color: srgb('accent2'), transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthTest: false }));
    ring.position.set(100, 981, 0);
    const hand = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 10), new THREE.MeshBasicMaterial({ color: srgb('accent2'), transparent: true, side: THREE.DoubleSide, depthTest: false }));
    let chyIdx = 0;

    ui.add(scrim, ago.mesh, caret, title.mesh, sub.mesh, ring, hand, chyText.mesh);

    const origin = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    const ember = ctx.color('accent');
    let shakeNow = 0, caNow = 0.01, raysNow = 0;

    return {
      update(s) {
        const lt1 = Math.min(s.lt(1), 2.8);
        const tb = s.on(1) ? lt1 - BANG : -1;
        const banged = tb >= 0;

        // ---- camera ----
        const back = s.k(2, 0, 3.8, 'out3');
        const dist = M.logLerp(6, 26, back);
        shakeNow = banged ? 0.6 * (1 - M.clamp(tb / 0.6, 0, 1)) ** 2 : 0;
        rig.orbit({ target: [0, 0, 0], radius: dist, yaw: s.t * 0.03 + back * 0.35, pitch: 0.04 + back * 0.12 + Math.sin(s.t * 0.13) * 0.02 })
          .shake(shakeNow)
          .apply(s.t);

        // ---- particles ----
        const u = pMat.uniforms;
        u.uTb.value = tb;
        u.uT.value = s.t;
        u.uPx.value = gfx.height / (2 * Math.tan((cam.fov * Math.PI) / 360));
        u.uExpand.value = 1 + 0.22 * back + 0.08 * s.k(3, 0, 2.4, 'io2');
        u.uFoam.value = s.k(1, 1.2, 2.8, 'io2') * 0.35 + s.k(2, 0, 3.2, 'io2') * 0.65;
        u.uGain.value = 0.12;

        // ---- the point, then the fireball ----
        const cu = coreMat.uniforms;
        if (!banged) {
          const up = s.k(0, 0, 1.5, 'io2');
          const breathe = Math.sin((s.t * TAU) / 4);
          const inhale = s.k(1, 0, BANG, 'in3');
          const shrink = 1 - 0.6 * inhale;
          cu.uCore.value = 0.0075 * shrink;
          cu.uHalo.value = 0.036 * (1 + 0.35 * breathe) * shrink;
          cu.uI.value = 6 * up * (1 - 0.45 * inhale);
          cu.uH.value = 0.8 * up * (1 - 0.6 * inhale) * (0.85 + 0.15 * breathe);
          cu.uScale.value = 0.6;
          cu.uHaloCol.value.setRGB(1, 0.93, 0.9);
        } else {
          cu.uCore.value = 0.06 + tb * 0.25;
          cu.uHalo.value = 0.25 + tb * 0.5;
          cu.uI.value = 30 * Math.exp(-tb * 6);
          cu.uH.value = 5 * Math.exp(-tb * 3) + 0.2 * s.k(2, 0, 3.8) + 0.04;
          cu.uScale.value = cu.uHalo.value * 9;
          const w = M.clamp(tb / 1.2, 0, 1);
          cu.uHaloCol.value.setRGB(M.lerp(1, ember.r, w), M.lerp(0.95, ember.g, w), M.lerp(0.9, ember.b, w));
        }

        // ---- passes ----
        tmp.copy(origin).project(cam);
        const cx = tmp.x * 0.5 + 0.5, cy = tmp.y * 0.5 + 0.5;
        const F = tb < -0.03 ? 0 : tb < 0 ? (1 + tb / 0.03) * 8 : 8 * (1 - M.clamp(tb / 0.6, 0, 1)) ** 5;
        flash.set({ uF: F });
        flash.u.uC.value.set(cx, cy);
        caNow = 0.01 + 0.02 * (banged ? Math.exp(-tb * 4) : 0);
        raysNow = banged ? 1 - s.k(1, BANG, 2.8, 'out2') : 0;
        rays.set({ uK: raysNow * 2.2, uLen: 0.75 });
        rays.u.uC.value.set(cx, cy);
        const hz = s.k(1, 0.9, 2.8, 'io2') * 0.5 + s.k(2, 0, 3.0, 'io2') * 0.5;
        haze.set({ uK: hz * 0.12 * (1 - s.exit * 0.3), uZoom: back });
        haze.u.uC.value.set(cx, cy);

        // ---- text ----
        const typ = s.k(0, 1.4, 3.2, 'lin');
        ago.show(typ, { style: 'type', stagger: 0.95 });
        ago.opacity = 1 - s.k(1, 0.25, BANG + 0.05, 'out2');
        const gl = ago.glyphs[Math.min(ago.glyphs.length - 1, Math.floor(typ * ago.glyphs.length))];
        if (gl) caret.position.set(ago.x + gl.x + gl.w + 8, 640 - 9, 0);
        caret.material.opacity = typ > 0 ? (Math.sin(s.t * 6.5) > -0.2 ? 0.8 : 0.1) * ago.opacity : 0;

        title.show(s.k(2, 0.8, 3.6), { style: 'focus', by: 'char', stagger: 0.6 });
        title.opacity = 1 - s.exit;
        sub.show(s.k(3, 0, 2.0), { style: 'rise', by: 'word', stagger: 0.5 });
        scrim.material.uniforms.uA.value = 0.55 * s.k(2, 0.8, 3.0) * (1 - s.exit);

        // ---- chyron ----
        let idx = -1;
        for (let i = 0; i < CHY.length; i++) if (s.k(CHY[i][0], CHY[i][1], CHY[i][1] + 0.01, 'lin') > 0) idx = i;
        const show = Math.max(0, idx);
        if (show !== chyIdx) { chyText.set(CHY[show][2]); chyIdx = show; }
        const [cb, ct] = CHY[show];
        chyText.show(s.k(cb, ct, ct + 0.25, 'out3'), { style: 'rise', by: 'all', stagger: 0, amount: 0.5 });
        const chyA = s.k(1, BANG, BANG + 0.4, 'out2') * s.enter * (1 - s.exit);
        chyText.opacity = chyA;
        ring.material.opacity = 0.7 * chyA;
        hand.material.opacity = chyA;
        const st = Math.floor(s.t), fr = s.t - st;
        const ang = ((st - 1 + M.ease.out3(Math.min(1, fr / 0.12))) * 6 * Math.PI) / 180;
        hand.rotation.z = ang;
        hand.position.set(100 + Math.sin(ang) * 5, 981 - Math.cos(ang) * 5, 0);
        for (let i = 0; i < CHY.length; i++) s.cue('tick', s.k(CHY[i][0], CHY[i][1], CHY[i][1] + 0.02, 'lin') > 0, { id: 'chy' + i, gain: 0.25 });

        // ---- sound ----
        s.cue('impact', s.k(1, BANG, BANG + 0.02, 'lin') > 0, { gain: 0.9, dur: 3.5 });
        s.cue('whoosh', s.k(1, 0.55, 0.57, 'lin') > 0, { gain: 0.5, dur: 2.2 });
        s.cue('air', s.k(2, 0, 0.02, 'lin') > 0, { gain: 0.35, dur: 3 });
        s.cue('bell', s.k(3, 0.4, 0.42, 'lin') > 0, { gain: 0.4, degree: 0 });
        if (banged) s.amb('drone', M.lerp(0.5, 0.35, s.k(3, 0, 2.4)));
      },
      render(target) {
        ctx.clear(hdr, ctx.color('bg'));
        if (haze.u.uK.value > 0.001) haze.render(hdr, false);
        ctx.draw(scene, cam, hdr, { clear: false });
        if (flash.u.uF.value > 0.001) flash.render(hdr, false);
        if (raysNow > 0.002) {
          rays.set({ tA: hdr }).render(raysT);
          addRays.set({ tA: raysT }).render(hdr, false);
        }
        ctx.post(hdr, target, { bloom: 1.2, threshold: 0.9, vignette: 0.5, grain: 0.04, ca: caNow });
        ctx.draw(ui, view.cam, target, { clear: false });
      },
    };
  },
};
