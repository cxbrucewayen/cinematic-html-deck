// Scene 3: cosmic day. The whole 13.8-billion-year history as one 24-hour day
// on a colossal clock dial made only of light, lying flat in the dark like a
// frozen lake. Ticks calibrate clockwise from midnight, a long hand of
// aquamarine light sweeps the day and leaves a glowing wake; pillars of light
// rise from the rim at each event (with faint reflections under the "ice").
// The hand stops at 23:59:58 and the camera cranes into the gap before
// midnight: everything human is in there.
// Pattern: instanced ticks + custom additive shaders in an MSAA HDR target ->
// post() -> 2-D labels placed by projection, readout from fixed glyph slots.

const DAY = 86400;
const T_DINO = (23 * 60 + 53) * 60; // 23:53:00
const T_END = DAY - 2; // 23:59:58

export default {
  id: 'cosmic-day',
  title: 'One day',
  transition: { type: 'portal', dur: 1.8 },
  music: { mood: 'warm', pluck: false },
  beats: [
    {
      dur: 3.2,
      hold: 3.8, // 2.0 + the 1.8 s portal, which runs on beat 0's clock
      notes: "Let's squeeze the whole 13.8 billion years into a single day. Midnight is the Big Bang. Each second on this clock is about 160,000 years.",
    },
    {
      dur: 4.4,
      hold: 2.6,
      notes: 'The first stars arrive a quarter of an hour after midnight. And then... a whole night, a whole morning, most of the afternoon. Our Sun and our Earth only form at four in the afternoon.',
    },
    {
      dur: 4.0,
      hold: 2.6,
      notes: 'Life appears by about six in the evening. The dinosaurs die out at seven minutes to midnight.',
    },
    {
      dur: 3.2,
      hold: 2.8,
      notes: "And us? We're not on this dial yet. We have to look much, much closer.",
    },
  ],
  create(ctx) {
    const { THREE, view, theme, M, gfx } = ctx;
    const { clamp, lerp, logLerp, ease } = M;

    const R = 10; // dial radius
    const SWEEP1 = 3.8; // beat 2: hand reaches 16:00 at this second (pillar + chime inside dur)
    const SWEEP2 = 3.4; // beat 3: hand reaches 23:53 at this second
    const REVEAL = 2.6; // beat 1: ticks calibrate over this

    // inverse of the easings (when does an eased sweep reach fraction f?)
    const invIo2 = (f) => (f < 0.5 ? Math.sqrt(f / 2) : 1 - Math.sqrt((1 - f) * 2) / 2);
    const invIo3 = (f) => (f < 0.5 ? Math.cbrt(f / 4) : 1 - Math.cbrt(2 * (1 - f)) / 2);
    const angOf = (sec) => (sec / DAY) * Math.PI * 2; // clockwise from midnight
    const onDial = (a, r, y = 0, out = new THREE.Vector3()) => out.set(r * Math.sin(a), y, -r * Math.cos(a));

    // ------------------------------------------------------------------ world
    const scene = new THREE.Scene();
    const cam = ctx.camera({ fov: 50, near: 0.05, far: 600 });
    const rig = ctx.rig(cam).sway(0.03, 0.2);
    const hdr = ctx.target({ samples: 4 });

    const cAqua = ctx.color('accent2');
    const cEmber = ctx.color('accent');
    const blend = { transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending };
    const additive = { glslVersion: THREE.GLSL3, ...blend };

    // backdrop: near-black with a breath of violet at the horizon
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(300, 32, 16),
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { uBg: { value: ctx.color('bg') }, uViolet: { value: ctx.color('#3a2a66') }, uAqua: { value: cAqua.clone() } },
        vertexShader: `out vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: `
          uniform vec3 uBg, uViolet, uAqua; in vec3 vDir; out vec4 fragColor;
          void main(){
            float h = vDir.y;
            vec3 c = uBg + uViolet * (.035 * exp(-abs(h) * 7.) + .012 * exp(-abs(h + .25) * 2.5));
            c += uAqua * .006 * exp(-abs(h) * 14.);
            fragColor = vec4(c, 1.);
          }`,
      }),
    );
    sky.renderOrder = -10;
    scene.add(sky);

    // sparse background stars, far beneath and around
    {
      const N = 600, r = M.rng(31);
      const pos = new Float32Array(N * 3), sz = new Float32Array(N), sd = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const u = r() * 2 - 1, th = r() * Math.PI * 2;
        let y = u < 0.2 ? u : u * 0.6; // bias below the plane
        const rr = Math.sqrt(1 - y * y), d = 90 + r() * 140;
        pos.set([Math.cos(th) * rr * d, y * d - 8, Math.sin(th) * rr * d], i * 3);
        sz[i] = 0.8 + r() ** 3 * 2.4;
        sd[i] = r();
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
      g.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1));
      var starMat = new THREE.ShaderMaterial({
        ...additive,
        uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uA: { value: 1 } },
        vertexShader: `
          in float aSize, aSeed; uniform float uTime, uPx; out float vA;
          void main(){
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
            gl_PointSize = aSize * uPx;
            vA = (.35 + .65 * aSeed) * (.75 + .25 * sin(uTime * (.6 + aSeed * 1.7) + aSeed * 40.));
          }`,
        fragmentShader: `
          uniform float uA; in float vA; out vec4 fragColor;
          void main(){ vec2 d = gl_PointCoord - .5; float a = exp(-dot(d, d) * 18.);
            fragColor = vec4(vec3(.75, .78, 1.) * a * vA * .55 * uA, 1.); }`,
      });
      const stars = new THREE.Points(g, starMat);
      stars.frustumCulled = false;
      stars.renderOrder = -9;
      scene.add(stars);
    }

    // faint structure of the dial: concentric rings lying on the plane
    const ringMat = (rad, w, inten) => {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(rad - w / 2, rad + w / 2, 256, 1),
        new THREE.MeshBasicMaterial({ color: cAqua.clone().multiplyScalar(inten), ...blend }),
      );
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 1;
      scene.add(m);
      return m;
    };
    const rings = [ringMat(10.42, 0.025, 0.55), ringMat(9.62, 0.012, 0.25), ringMat(6.4, 0.01, 0.09), ringMat(3.2, 0.01, 0.07)];

    // the wake: elapsed part of the day glows behind the hand
    const wakeMat = new THREE.ShaderMaterial({
      ...additive,
      uniforms: { uAngle: { value: 0 }, uColor: { value: cAqua.clone() }, uK: { value: 0 }, uTime: { value: 0 } },
      vertexShader: `out vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `
        uniform float uAngle, uK, uTime; uniform vec3 uColor; in vec2 vP; out vec4 fragColor;
        void main(){
          float r = length(vP);
          if (r > 9.6) discard;
          float a = atan(vP.x, vP.y); if (a < 0.) a += 6.28318530718;
          float behind = uAngle - a;
          float lead = smoothstep(-.012, .004, behind);
          float tail = .075 + .8 * exp(-max(behind, 0.) / .55) + .4 * exp(-max(behind, 0.) / .07);
          float radial = pow(r / 9.6, 1.6) * smoothstep(9.6, 9.35, r) + .05;
          float strata = .9 + .1 * cos(r * 6.3 + sin(a * 3. + uTime * .2) * .6);
          fragColor = vec4(uColor * lead * tail * radial * strata * .55 * uK, 1.);
        }`,
    });
    const wake = new THREE.Mesh(new THREE.PlaneGeometry(19.4, 19.4), wakeMat);
    wake.rotation.x = -Math.PI / 2;
    wake.position.y = -0.01;
    wake.renderOrder = 0;
    scene.add(wake);

    // ticks: 1,440 minute ticks + 24 hour ticks, ordered clockwise from midnight
    const ticks = [];
    for (let m = 0; m < 1440; m++) {
      const a = (m / 1440) * Math.PI * 2;
      if (m % 60 === 0) ticks.push({ a, kind: 2, rc: 9.98, len: 0.76, w: 0.06, h: 0.09, I: 3 }); // hour (r 9.6 .. 10.36)
      if (m % 10 === 0) ticks.push({ a, kind: 1, rc: 9.84, len: 0.36, w: 0.024, h: 0.035, I: 1.0 });
      else ticks.push({ a, kind: 0, rc: 9.88, len: 0.24, w: 0.014, h: 0.02, I: 0.6 });
    }
    const NT = ticks.length; // 1464
    const tickMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, ...blend }), NT);
    tickMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    tickMesh.frustumCulled = false;
    tickMesh.renderOrder = 2;
    const tq = new THREE.Quaternion(), tp = new THREE.Vector3(), ts = new THREE.Vector3(), tm = new THREE.Matrix4(), yAxis = new THREE.Vector3(0, 1, 0);
    const tc = new THREE.Color();
    for (let i = 0; i < NT; i++) tickMesh.setColorAt(i, tc.setRGB(0, 0, 0));
    tickMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    scene.add(tickMesh);
    const tickCol = tickMesh.instanceColor.array;

    // the four quarter labels, lying on the plane inside the rim (tilted a little to stay legible)
    const quarters = ['00', '06', '12', '18'].map((str, q) => {
      const t = ctx.text(str, { font: 'mono', size: 104, weight: 400, world: 0.0085, x: 0, y: 0, align: 'center', anchor: 'middle', color: theme.accent2, linear: true, intensity: 1.25 });
      const a = (q / 4) * Math.PI * 2;
      onDial(a, 7.9, 0.02, t.mesh.position);
      t.mesh.rotation.order = 'YXZ';
      t.mesh.renderOrder = 3;
      scene.add(t.mesh);
      return { t, a, at: REVEAL * invIo3(q / 4) };
    });

    // ---- billboard glows (beads, hand tip, pivot, flare) and flat glows (pools on the plane)
    const glowFrag = `
      uniform vec3 uColor; uniform float uI, uSharp; in vec2 vUv; out vec4 fragColor;
      void main(){ float d = length(vUv - .5) * 2.;
        float a = exp(-d * d * uSharp) * .85 + exp(-d * d * uSharp * 9.) * 1.6;
        a *= smoothstep(1., .7, d);
        fragColor = vec4(uColor * a * uI, 1.); }`;
    const billboard = (color, size, sharp = 6) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.ShaderMaterial({
          ...additive,
          uniforms: { uColor: { value: color.clone() }, uI: { value: 1 }, uSharp: { value: sharp }, uSize: { value: size } },
          vertexShader: `uniform float uSize; out vec2 vUv;
            void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.); mv.xy += position.xy * uSize; gl_Position = projectionMatrix * mv; }`,
          fragmentShader: glowFrag,
        }),
      );
      m.frustumCulled = false;
      m.renderOrder = 6;
      scene.add(m);
      return m;
    };
    const pool = (color, size) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(size, size),
        new THREE.ShaderMaterial({
          ...additive,
          uniforms: { uColor: { value: color.clone() }, uI: { value: 1 }, uSharp: { value: 5 } },
          vertexShader: `out vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
          fragmentShader: glowFrag,
        }),
      );
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 1;
      scene.add(m);
      return m;
    };

    // ---- pillars: vertical, camera-facing (around y) columns of light + reflection below the plane
    const pillarMat = (color, refl) =>
      new THREE.ShaderMaterial({
        ...additive,
        uniforms: { uBase: { value: new THREE.Vector3() }, uH: { value: 0 }, uW: { value: 0.2 }, uColor: { value: color.clone() }, uI: { value: 1 }, uTime: { value: 0 }, uRefl: { value: refl ? 1 : 0 } },
        vertexShader: `
          uniform vec3 uBase; uniform float uH, uW, uRefl; out vec2 vUv;
          void main(){
            vUv = uv;
            vec3 toCam = cameraPosition - uBase; toCam.y = 0.;
            vec3 right = normalize(cross(vec3(0., 1., 0.), toCam + vec3(1e-4, 0., 0.)));
            float y = uv.y * uH * (uRefl > .5 ? -1. : 1.);
            vec3 w = uBase + right * (uv.x - .5) * uW + vec3(0., y, 0.);
            gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
          }`,
        fragmentShader: `
          uniform vec3 uColor; uniform float uI, uTime, uRefl; in vec2 vUv; out vec4 fragColor;
          void main(){
            float x = (vUv.x - .5) * 2., y = vUv.y;
            float core = exp(-x * x * 40.) * 1.4 + exp(-x * x * 5.) * .35;
            float v = uRefl > .5 ? pow(1. - y, 3.) * .22 : mix(1., .45, y) * smoothstep(1., .93, y);
            float shimmer = .9 + .1 * sin(y * 30. - uTime * 2.4);
            fragColor = vec4(uColor * core * v * shimmer * uI, 1.);
          }`,
      });

    const hx = (h) => ctx.color(h);
    const EVENTS = [
      // sec, colour (linear), HDR intensity, height, label side, time label, name
      { sec: 0, col: hx('#ffffff'), I: 7, H: 3.0, side: 'above', time: '00:00', name: 'BIG BANG' },
      { sec: 16 * 60, col: hx('#bcd4ff'), I: 4.5, H: 2.0, side: 'right', time: '~00:16', name: 'FIRST STARS' },
      { sec: 16 * 3600, col: hx('#ffb347'), I: 4.5, H: 3.1, side: 'right', time: '16:00', name: 'SUN AND EARTH' },
      { sec: (17 * 60 + 55) * 60, col: cEmber.clone(), I: 2.6, H: 1.55, side: 'right', time: 'BY ~18:00', name: 'LIFE' },
      { sec: T_DINO, col: hx('#ff2414'), I: 4.2, H: 2.35, side: 'left', time: '23:53', name: 'DINOSAURS GONE' },
    ];
    // when does each pillar rise? (beat, second on that beat's clock)
    EVENTS[0].beat = 0; EVENTS[0].tp = 0.45;
    EVENTS[1].beat = 1; EVENTS[1].tp = SWEEP1 * invIo2(EVENTS[1].sec / (16 * 3600));
    EVENTS[2].beat = 1; EVENTS[2].tp = SWEEP1;
    EVENTS[3].beat = 2; EVENTS[3].tp = SWEEP2 * invIo2((EVENTS[3].sec - 16 * 3600) / (T_DINO - 16 * 3600));
    EVENTS[4].beat = 2; EVENTS[4].tp = SWEEP2;
    const ui = ctx.layer();
    for (const e of EVENTS) {
      e.a = angOf(e.sec);
      e.base = onDial(e.a, 10.62, 0);
      e.top = new THREE.Vector3();
      e.pillar = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), pillarMat(e.col.clone().multiplyScalar(e.I), false));
      e.refl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), pillarMat(e.col.clone().multiplyScalar(e.I), true));
      for (const p of [e.pillar, e.refl]) {
        p.frustumCulled = false;
        p.renderOrder = 5;
        p.material.uniforms.uBase.value.copy(e.base);
        scene.add(p);
      }
      e.bead = billboard(e.col.clone().multiplyScalar(e.I * 1.3), 0.9, 7);
      e.pool = pool(e.col.clone().multiplyScalar(e.I * 0.35), 1.8);
      e.pool.position.copy(e.base).setY(0.005);
      e.tLabel = ctx.text(e.time, { font: 'mono', size: 20, color: theme.accent2, letterSpacing: 0.1, align: e.side === 'left' ? 'right' : e.side === 'above' ? 'center' : 'left' });
      e.nLabel = ctx.text(e.name, { font: 'mono', size: 22, color: theme.ink, letterSpacing: 0.15, align: e.side === 'left' ? 'right' : e.side === 'above' ? 'center' : 'left' });
      ui.add(e.tLabel.mesh, e.nLabel.mesh);
    }
    // the Big Bang flare: the star of the previous scene becomes midnight
    const flare = billboard(hx('#ffffff'), 3.2, 5);
    flare.position.copy(EVENTS[0].base).setY(0.25);

    // ---- the hand: flat tapered quad of light (+ short counterweight tail), pivot, tip glow
    const handGeo = new THREE.BufferGeometry();
    {
      const TAIL = 1.4, TIP = 9.4, wT = 0.09, wB = 0.16, wTip = 0.018;
      const L = TIP + TAIL;
      const v = (x, z) => [x, 0, z];
      const P = [...v(-wT, TAIL), ...v(wT, TAIL), ...v(-wB, 0), ...v(wB, 0), ...v(-wTip, -TIP), ...v(wTip, -TIP)];
      const UV = [-1, 0, 1, 0, -1, TAIL / L, 1, TAIL / L, -1, 1, 1, 1];
      handGeo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      handGeo.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
      handGeo.setIndex([0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5]);
    }
    const handMat = new THREE.ShaderMaterial({
      ...additive,
      side: THREE.DoubleSide,
      uniforms: { uColor: { value: cAqua.clone() }, uI: { value: 6 }, uK: { value: 0 }, uSplit: { value: 1.4 / 10.8 } },
      vertexShader: `out vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `
        uniform vec3 uColor; uniform float uI, uK, uSplit; in vec2 vUv; out vec4 fragColor;
        void main(){
          float x = vUv.x, v = vUv.y;
          float body = exp(-x * x * 3.) * .55 + exp(-x * x * 40.) * 1.1;
          float along = v < uSplit ? .35 : mix(.75, 1.15, (v - uSplit) / (1. - uSplit));
          float grow = smoothstep(uK + .02, uK - .02, v);
          fragColor = vec4(uColor * body * along * grow * uI, 1.);
        }`,
    });
    const hand = new THREE.Mesh(handGeo, handMat);
    hand.position.y = 0.045;
    hand.renderOrder = 7;
    hand.frustumCulled = false;
    scene.add(hand);
    const tip = billboard(cAqua.clone().multiplyScalar(4.5), 1.0, 8);
    const pivot = billboard(cAqua.clone().multiplyScalar(3), 1.3, 6);
    const pivotCore = billboard(hx('#ffffff').multiplyScalar(5), 0.35, 10);
    pivot.position.set(0, 0.06, 0);
    pivotCore.position.set(0, 0.07, 0);
    const pivotRing = ringMat(0.55, 0.03, 1.6);
    pivotRing.position.y = 0.03;

    // ------------------------------------------------------------------ 2-D overlay
    const scrim = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uA: { value: 0.75 } },
        vertexShader: `out vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: `uniform float uA; in vec2 vUv; out vec4 fragColor;
          void main(){ float a = smoothstep(0., 1., vUv.y); fragColor = vec4(0.008, 0.008, 0.02, a * a * uA); }`,
      }),
    );
    scrim.renderOrder = -1;
    ui.add(scrim);

    const head = ctx.text("If the universe's history were one day", { font: theme.display, weight: 300, size: 56, x: 120, y: 160, color: theme.ink });
    const scale = ctx.text('1 SECOND ≈ 160,000 YEARS', { font: 'mono', size: 22, x: 120, y: 210, color: theme.muted, letterSpacing: 0.2 });
    const twoThirds = ctx.text('Two thirds of the day: no Sun, no Earth.', { font: theme.display, weight: 300, size: 40, x: 120, y: 900, color: theme.accent });
    const andUs = ctx.text('And us?', { font: theme.display, weight: 300, size: 64, x: 960, y: 900, align: 'center', color: theme.ink });
    ui.add(head.mesh, scale.mesh, twoThirds.mesh, andUs.mesh);

    // clock readout: 8 fixed slots. Colons come from a reference string, each
    // digit slot is one "0123456789" text that shows only the needed glyph.
    const RO = { font: 'mono', size: 72, color: theme.accent2 };
    const roRef = ctx.text('00:00:00', { ...RO, x: 1800, y: 170, align: 'right' });
    roRef.each((g) => { g.alpha = g.ch === ':' ? 1 : 0; });
    ui.add(roRef.mesh);
    const slots = [0, 1, 3, 4, 6, 7].map((gi) => {
      const t = ctx.text('0123456789', { ...RO, x: 1800 + roRef.glyphs[gi].x, y: 170 });
      ui.add(t.mesh);
      return t;
    });
    let shownTime = '';
    const pad2 = (n) => String(n).padStart(2, '0');
    const setReadout = (sec) => {
      const s = Math.floor(sec + 1e-6);
      const str = pad2(Math.floor(s / 3600)) + pad2(Math.floor(s / 60) % 60) + pad2(s % 60);
      if (str === shownTime) return;
      shownTime = str;
      slots.forEach((t, k) => {
        const d = str.charCodeAt(k) - 48;
        const gx = t.glyphs[d].x;
        t.each((g) => { g.alpha = g.i === d ? 1 : 0; g.dx = -gx; g.dy = 0; g.scale = 1; g.blur = 0; });
      });
    };

    // THE CHYRON (identical in every scene)
    const chyRing = new THREE.Mesh(new THREE.RingGeometry(12.25, 13.75, 64), new THREE.MeshBasicMaterial({ color: ctx.color('accent2', 'srgb'), transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthTest: false }));
    chyRing.position.set(100, 981, 0);
    const chyHand = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 10).translate(0, -5, 0), new THREE.MeshBasicMaterial({ color: ctx.color('accent2', 'srgb'), transparent: true, side: THREE.DoubleSide, depthTest: false }));
    chyHand.position.set(100, 981, 0);
    const chyText = ctx.text('13.8 BILLION YEARS = 1 DAY', { font: 'mono', size: 24, letterSpacing: 0.2, color: theme.accent2, x: 128, y: 990, align: 'left', anchor: 'baseline' });
    ui.add(chyRing, chyHand, chyText.mesh);

    // scratch
    const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vTgt = new THREE.Vector3();
    const MID = onDial(0, 9.5, 0); // the gap before midnight
    const project = (p) => {
      vB.copy(p).project(cam);
      return view.fromClip(vB.x, vB.y);
    };
    let lastSweep = -1, lastHandA = -1;

    return {
      update(s) {
        const enterE = ease.io3(s.enter);
        const out = 1 - s.exit;

        // ---- the hand's time (seconds of the cosmic day), pure function of the beats
        const k1 = s.k(1, 0, SWEEP1, 'io2');
        const k2 = s.k(2, 0, SWEEP2, 'io2');
        const k3 = s.k(3, 0, 3.0, 'outExpo');
        const T = 16 * 3600 * k1 + (T_DINO - 16 * 3600) * k2 + (T_END - T_DINO) * k3;
        const hA = angOf(T);
        setReadout(T);

        // ---- camera: flies out of the flare on entry, breathes, then cranes into the gap
        const push = s.k(3, 0.4, 3.2, 'io3');
        const yaw = 0.35 + 0.025 * Math.sin(s.t * 0.11) + (1 - enterE) * 0.1 + push * 0.12;
        const pitch = lerp(0.22, 0.55, push) + 0.008 * Math.sin(s.t * 0.07) + (1 - enterE) * 0.06;
        vTgt.set(0, -0.15, 0).lerp(MID, Math.max(push, 1 - enterE));
        let radius = logLerp(18, 2.6, push) * logLerp(0.4, 1, enterE);
        radius *= 1 - 0.55 * ease.in3(s.exit);
        rig.orbit({ target: [vTgt.x, vTgt.y, vTgt.z], radius, yaw, pitch }).apply(s.t);
        cam.updateMatrixWorld();

        // ---- dial calibration (beat 1)
        const sweep = s.k(0, 0, REVEAL);
        const handOn = s.k(0, 1.8, 3.0, 'out3');
        const sweepN = sweep * NT;
        if (sweep !== lastSweep) {
          lastSweep = sweep;
          for (let i = 0; i < NT; i++) {
            const tk = ticks[i];
            const g = ease.out3(clamp((sweepN - i) / 30));
            tq.setFromAxisAngle(yAxis, -tk.a);
            onDial(tk.a, tk.rc, 0, tp);
            ts.set(tk.w, Math.max(1e-4, tk.h * g), Math.max(1e-4, tk.len * g));
            tickMesh.setMatrixAt(i, tm.compose(tp, tq, ts));
          }
          tickMesh.instanceMatrix.needsUpdate = true;
        }
        // tick colours: reveal flash + the hand lights the ticks it passes
        if (sweep < 1 || hA !== lastHandA || lastHandA < 0) {
          lastHandA = hA;
          for (let i = 0; i < NT; i++) {
            const tk = ticks[i];
            const age = sweepN - i;
            let I = age < 0 ? 0 : tk.I * (1 + 4 * Math.exp(-age / 25));
            const d = hA - tk.a; // >0: already passed
            if (handOn > 0) I *= 1 + handOn * (d >= 0 ? 0.35 + 3.2 * Math.exp(-d / 0.05) : 1.5 * Math.exp(d / 0.015));
            tickCol[i * 3] = cAqua.r * I; tickCol[i * 3 + 1] = cAqua.g * I; tickCol[i * 3 + 2] = cAqua.b * I;
          }
          tickMesh.instanceColor.needsUpdate = true;
        }
        const ringK = s.k(0, 0, 1.6, 'out2');
        rings.forEach((m, i) => { m.material.opacity = ringK * (i === 0 ? 1 : 0.9); });

        // quarter labels: lie on the plane, face the camera's side, fade on as the sweep passes them
        const fadeLabels = 1 - s.k(3, 0.3, 1.3);
        for (const q of quarters) {
          q.t.mesh.rotation.set(-Math.PI / 2 + 0.42, yaw, 0);
          q.t.opacity = s.k(0, q.at, q.at + 0.5, 'out2') * fadeLabels;
          s.cue('tick', s.k(0, q.at, q.at + 0.05) > 0, { id: 'q' + q.at.toFixed(2), gain: 0.2 });
        }

        // ---- hand, wake, pivot
        hand.rotation.y = -hA;
        handMat.uniforms.uK.value = handOn * 1.04;
        handMat.uniforms.uI.value = 6;
        wakeMat.uniforms.uAngle.value = hA;
        wakeMat.uniforms.uK.value = handOn * (1 - 0.6 * push);
        wakeMat.uniforms.uTime.value = s.t;
        onDial(hA, 9.4, 0.06, tip.position);
        tip.material.uniforms.uI.value = ease.in2(handOn) * (1 + 0.08 * Math.sin(s.t * 3.1)) * (1 - 0.45 * push);
        tip.material.uniforms.uSize.value = lerp(1.0, 0.26, push);
        pivot.material.uniforms.uI.value = handOn;
        pivotCore.material.uniforms.uI.value = handOn;
        pivotRing.material.opacity = handOn;

        // ---- pillars
        for (const e of EVENTS) {
          const g = s.k(e.beat, e.tp, e.tp + 0.5, 'outBack');
          const gl = clamp(g);
          const dim = 1 - 0.55 * push;
          const H = e.H * Math.max(0, g);
          for (const p of [e.pillar, e.refl]) {
            const u = p.material.uniforms;
            u.uH.value = H;
            u.uW.value = 0.22 * (0.4 + 0.6 * gl);
            u.uI.value = gl * dim * (1 + 0.05 * Math.sin(s.t * 1.7 + e.a * 9));
            u.uTime.value = s.t;
          }
          e.top.copy(e.base).setY(H);
          e.bead.position.copy(e.top);
          e.bead.material.uniforms.uI.value = gl * dim * (1 + 0.1 * Math.sin(s.t * 2.3 + e.a * 5));
          e.pool.material.uniforms.uI.value = gl * dim;

          // labels by projection, next to the bead
          const [bx, by] = project(e.top);
          const la = s.k(e.beat, e.tp + 0.1, e.tp + 0.6, 'out3') * fadeLabels * out;
          let x = bx, yt, yn;
          if (e.side === 'above') { yt = by - 50; yn = by - 22; }
          else { x = bx + (e.side === 'left' ? -22 : 22); yt = by - 4; yn = by + 24; }
          x = clamp(x, 100, 1820);
          e.tLabel.x = e.nLabel.x = x;
          e.tLabel.y = yt; e.nLabel.y = yn;
          e.tLabel.show(la, { style: 'rise', by: 'all' });
          e.nLabel.show(la, { style: 'rise', by: 'char', stagger: 0.35 });
        }
        const fl = 1 - enterE;
        flare.material.uniforms.uI.value = 9 * fl * fl + 1.5 * fl;
        flare.material.uniforms.uSize.value = 3.2 + 4 * fl;

        starMat.uniforms.uTime.value = s.t;
        starMat.uniforms.uPx.value = gfx.height / 1080;

        // ---- 2-D text
        const fadeHead = 1 - s.k(3, 0.4, 1.4);
        head.show(s.k(0, 0.3, 1.6) * fadeHead * out, { style: 'rise', by: 'word', stagger: 0.5 });
        scale.show(s.k(0, 1.2, 2.6, 'lin') * fadeHead * out, { style: 'type' });
        const ro = s.k(0, 0.8, 1.8) * out;
        roRef.opacity = ro;
        for (const t of slots) t.opacity = ro;
        twoThirds.show(s.k(1, 3.6, 4.4) * (1 - s.k(2, 0, 0.6)) * out, { style: 'rise', by: 'word', stagger: 0.45 });
        andUs.show(s.k(3, 2.6, 3.2, 'out3') * out, { style: 'focus', by: 'char', stagger: 0.4 });

        // scrim behind the bottom text and the chyron
        scrim.position.set((view.x0 + view.x1) / 2, (790 + view.y1) / 2, 0);
        scrim.scale.set(view.x1 - view.x0, view.y1 - 790, 1);

        // THE CHYRON
        const chyIn = clamp((s.enter * 1.8 - 0.5) / 0.25);
        const chyA = clamp(s.enter * 1.6) * out;
        chyRing.material.opacity = 0.7 * chyA;
        chyHand.material.opacity = chyA;
        const st = Math.floor(s.t), fr = s.t - st;
        chyHand.rotation.z = (st - 1 + ease.out3(clamp(fr / 0.12))) * 6 * M.DEG;
        chyText.show(chyIn * out, { style: 'rise', by: 'all' });

        // ---- sound
        s.cue('tick', s.enter > 0.3, { id: 'chyron', gain: 0.25 });
        for (let h = 1; h <= 16; h++) s.cue('tick', T >= h * 3600 && s.beat === 1, { id: 'h' + h, gain: 0.15 });
        for (let h = 17; h <= 23; h++) s.cue('tick', T >= h * 3600 && s.beat === 2, { id: 'h' + h, gain: 0.15 });
        s.cue('chime', s.k(1, SWEEP1, SWEEP1 + 0.05) > 0, { gain: 0.45 });
        s.cue('pluck', s.k(2, EVENTS[3].tp, EVENTS[3].tp + 0.05) > 0, { degree: 4, gain: 0.35 });
        s.cue('drop', s.k(2, SWEEP2, SWEEP2 + 0.05) > 0, { gain: 0.4, dur: 1.2 });
        [0.4, 1.1, 2.1].forEach((at, i) => s.cue('tick', s.k(3, at, at + 0.05) > 0, { id: 'end' + i, gain: 0.3 }));
        s.amb('hum', 0.2 * out);
      },
      render(target) {
        ctx.draw(scene, cam, hdr, { color: ctx.color('bg') });
        ctx.post(hdr, target, { bloom: 0.9, threshold: 0.85, vignette: 0.5, grain: 0.035 });
        ctx.draw(ui, view.cam, target, { clear: false });
      },
    };
  },
};
