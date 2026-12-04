// Scene 3: the time ruler. One glowing log-scale line runs from "now" at the
// right into the deep past at the left. Distance becomes time: beads of light
// hang on it at their light-travel times, warm and near on the right, cool and
// old on the left; last, alone far out, Andromeda (which opens the next scene).
// Pattern: flat 2-D meshes rendered in linear HDR (haze pass + additive glow
// shaders) -> post() for bloom -> crisp text on top.
export default {
  id: 'time-ruler',
  title: 'The farther, the older',
  transition: { type: 'wipe', dur: 1.1, angle: 180, soft: 0.008, glow: 0.45 },
  music: { mood: 'warm' },
  beats: [
    {
      dur: 2.2,
      notes: "Let's put everything on one line. On the right is now, you. The farther left, the longer the light has been travelling. Each tick is a much bigger jump than the last.",
    },
    {
      dur: 2.6,
      notes: 'Astronomers measure these distances in light years: how far light goes in a year, about nine and a half trillion kilometres. Sirius, the brightest star in the sky: you see it as it was 8.6 years ago. Vega: 25 years. The Pleiades: about 440 years, light that left around the time of Shakespeare. The Orion Nebula: about 1,300 years.',
    },
    { dur: 1.8, notes: 'And way out here: the Andromeda galaxy. Two and a half million years.' },
  ],
  create(ctx) {
    const { THREE, view, theme, M } = ctx;
    const { clamp, lerp, ease } = M;

    const LY = 600; // the line's y
    const XL = 104, XR = 1800; // line extent (left end, NOW)
    const GAP0 = 1720, GAP1 = 1760; // the "//" break: now is not on the log scale
    const X_COOL = 179, X_WARM = 1400; // colour ramp: gold (near) -> blue (far)
    const ageT = (x) => clamp((X_WARM - x) / (X_WARM - X_COOL));

    // hex mixing in sRGB for text colours
    const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const mixHex = (a, b, t) => {
      const A = hexRgb(a), B = hexRgb(b);
      return '#' + A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join('');
    };
    const ageHex = (x) => mixHex(theme.accent, theme.accent2, ease.io2(ageT(x)));

    // ---------------------------------------------------------------- haze
    const haze = ctx.pass(
      ctx.GLSL.noise + `
      uniform vec3 uBg, uWarm, uCool; uniform vec4 uView; uniform float uK, uBand, uLeft;
      void main(){
        vec2 d = vec2(uView.x + vUv.x * uView.z, uView.y + (1. - vUv.y) * uView.w); // design px
        vec2 q = d / 1080.;
        vec2 w = warp2(q * 1.3, uTime * .025);
        float n = fbm(q * 2.2 + w * .9 + vec2(uTime * .008, 0.));
        float age = clamp((1400. - d.x) / 1220., 0., 1.);
        vec3 tint = mix(uWarm, uCool, smoothstep(0., 1., age));
        vec3 c = uBg;
        c += tint * pow(n, 2.2) * mix(.010, .02, age) * uK;
        // a faint luminous band along the ruler, only where it is already drawn
        float band = exp(-pow((d.y - 600.) / 120., 2.)) * smoothstep(uLeft - 60., uLeft + 200., d.x);
        c += tint * band * .010 * uK;
        fragColor = vec4(c, 1.);
      }`,
      {
        uBg: ctx.color('bg'), uWarm: ctx.color('accent'), uCool: ctx.color('accent2'),
        uView: new THREE.Vector4(0, 0, 1920, 1080), uK: 0, uBand: 0, uLeft: XR,
      },
    );

    // ---------------------------------------------------------------- glow layer (linear HDR)
    const glow = ctx.layer();
    const quad = new THREE.PlaneGeometry(1, 1);

    // the line of light: one quad, drawn from the right; core + halo + bright head
    const LH = 48;
    const lineMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: {
        uWarm: { value: ctx.color('accent') }, uCool: { value: ctx.color('accent2') },
        uFront: { value: XR }, uHead: { value: 0 }, uI: { value: 1 },
      },
      vertexShader: `out vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `
        uniform vec3 uWarm, uCool; uniform float uFront, uHead, uI;
        in vec2 vUv; out vec4 fragColor;
        void main(){
          float x = mix(${XL.toFixed(1)}, ${XR.toFixed(1)}, vUv.x);
          float y = (vUv.y - .5) * ${LH.toFixed(1)};
          float age = clamp((1400. - x) / 1221., 0., 1.);
          vec3 col = mix(uWarm, uCool, smoothstep(0., 1., age));
          float core = exp(-y * y / (2. * .85 * .85));
          float halo = (exp(-abs(y) / 3.5) * .2 + exp(-abs(y) / 9.) * .035) * smoothstep(24., 12., abs(y));
          float vis = smoothstep(uFront - 1., uFront + 6., x);
          // the "//" break
          vis *= 1. - step(${GAP0.toFixed(1)}, x) * step(x, ${GAP1.toFixed(1)});
          // the far end fades softly into the past
          vis *= smoothstep(${XL.toFixed(1)}, ${(XL + 70).toFixed(1)}, x);
          float head = exp(-max(x - uFront, 0.) / 26.) * vis * uHead;
          float headCore = exp(-pow((x - uFront - 3.) / 5., 2.) - y * y / 8.) * uHead;
          vec3 c = col * (core * .95 + halo) * vis * uI;
          c += mix(col, vec3(1.), .5) * (head * (core * 3. + halo * 2.) + headCore * 6.);
          fragColor = vec4(c, 1.);
        }`,
    });
    const line = new THREE.Mesh(quad, lineMat);
    line.scale.set(XR - XL, LH, 1);
    line.position.set((XL + XR) / 2, LY, 0);
    glow.add(line);

    // a soft-edged rectangle material (ticks, stems, the "//")
    const rectMat = (color, opacity = 1) =>
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });

    // the "//" break marks
    const slashes = [GAP0 + 13, GAP0 + 27].map((x) => {
      const m = new THREE.Mesh(quad, rectMat(ctx.color('muted').multiplyScalar(1.1)));
      m.position.set(x, LY, 0);
      m.scale.set(1.6, 18, 1);
      m.rotation.z = 0.42; // y points down in design space: this leans like '/'
      glow.add(m);
      return m;
    });

    // ticks: x(seconds) = 1680 - 108 log10(seconds)
    const TICKS = [
      ['1 SECOND', 1680], ['1 MINUTE', 1488], ['1 HOUR', 1296], ['1 DAY', 1147],
      ['1 YEAR', 870], ['100 YEARS', 654], ['10,000 YEARS', 438], ['1 MILLION YEARS', 222],
    ].map(([label, x]) => {
      const col = ctx.color('muted').lerp(ctx.color(ageHex(x)), 0.35).multiplyScalar(1.15);
      const m = new THREE.Mesh(quad, rectMat(col));
      m.position.set(x, LY, 0);
      glow.add(m);
      const t = ctx.text(label, { font: 'mono', size: 20, x, y: LY + 42, align: 'center', color: theme.muted, letterSpacing: 0.05 });
      return { x, m, t };
    });

    // glowing beads: core disc + halo + a ring that pulses out when it lands
    const BEAD_Q = 220;
    const beadMat = (color, core) =>
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, transparent: true, depthTest: false, depthWrite: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uCol: { value: color }, uI: { value: 0 }, uCore: { value: core }, uRing: { value: 0 }, uRingA: { value: 0 } },
        vertexShader: `out vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: `
          uniform vec3 uCol; uniform float uI, uCore, uRing, uRingA;
          in vec2 vUv; out vec4 fragColor;
          void main(){
            float d = length(vUv - .5) * ${BEAD_Q.toFixed(1)};
            float core = smoothstep(uCore + 1., uCore - 1., d);
            float hot = exp(-d * d / (uCore * uCore * .5));
            float halo = exp(-d * d / (2. * 10. * 10.)) * .45 + exp(-d / 22.) * .06;
            float ring = exp(-pow((d - uRing) / 1.6, 2.)) * uRingA;
            float edge = smoothstep(${(BEAD_Q / 2).toFixed(1)}, ${(BEAD_Q / 2 - 25).toFixed(1)}, d);
            vec3 c = uCol * (core * 2.2 + halo) * uI + mix(uCol, vec3(1.), .6) * hot * uI * 1.2 + uCol * ring * 1.6;
            fragColor = vec4(c * edge, 1.);
          }`,
      });
    const mkBead = (x, color, core) => {
      const m = new THREE.Mesh(quad, beadMat(color, core));
      m.scale.set(BEAD_Q, BEAD_Q, 1);
      m.position.set(x, LY, 0);
      glow.add(m);
      return m;
    };

    // NOW marker
    const nowBead = mkBead(XR, ctx.color('#fff1d6'), 4.2);
    const ui = ctx.layer();
    const nowLabel = ctx.text('NOW · YOU', { font: 'mono', size: 22, x: 1822, y: LY - 30, align: 'right', color: theme.ink, letterSpacing: 0.12 });

    // objects: x from the log formula, label side and stem length
    const OBJ = [
      { name: 'Moon', time: '1.3 seconds', x: 1668, up: 1, h: 175 },
      { name: 'Sun', time: '8 min 20 s', x: 1389, up: 1, h: 120 },
      { name: 'Sirius', time: '8.6 years', x: 769, up: 1, h: 150 },
      { name: 'Vega', time: '25 years', x: 719, up: 0, h: 100 },
      { name: 'Pleiades', time: 'about 440 years', x: 584, up: 1, h: 110 },
      { name: 'Orion Nebula', time: 'about 1,300 years', x: 532, up: 0, h: 170 },
      { name: 'Andromeda galaxy', time: '2.5 million years', x: 179, up: 1, h: 160, left: true },
    ].map((o, i) => {
      const gold = i < 2;
      const hex = i === 6 ? theme.accent2 : gold ? theme.accent : ageHex(o.x);
      const bead = mkBead(o.x, ctx.color(hex).multiplyScalar(i === 6 ? 1.25 : 1), i === 6 ? 5 : 3.6);
      const stem = new THREE.Mesh(quad, rectMat(ctx.color(hex).multiplyScalar(0.55)));
      stem.position.set(o.x, LY, 0);
      glow.add(stem);
      const align = o.left ? 'left' : 'center';
      const tx = o.left ? o.x - 12 : o.x;
      let name, time;
      if (o.up) {
        time = ctx.text(o.time, { font: 'mono', size: 24, x: tx, y: LY - o.h - 14, align, color: hex, letterSpacing: 0.04 });
        name = ctx.text(o.name, { font: theme.body, size: 30, x: tx, y: LY - o.h - 50, align, color: theme.ink });
      } else {
        name = ctx.text(o.name, { font: theme.body, size: 30, x: tx, y: LY + o.h + 10, align, anchor: 'top', color: theme.ink });
        time = ctx.text(o.time, { font: 'mono', size: 24, x: tx, y: LY + o.h + 48, align, anchor: 'top', color: hex, letterSpacing: 0.04 });
      }
      ui.add(name.mesh, time.mesh);
      return { ...o, bead, stem, name, time };
    });

    // ---------------------------------------------------------------- text
    const head = ctx.text('The farther away, the older the light', { font: theme.display, size: 64, x: 120, y: 170, color: theme.ink, maxWidth: 1680 });
    const ly = ctx.text('1 light year = the distance light travels in a year ≈ 9.5 trillion km', { font: 'mono', size: 26, x: 120, y: 234, color: theme.muted, maxWidth: 1680 });
    ui.add(head.mesh, ly.mesh, nowLabel.mesh);
    for (const t of TICKS) ui.add(t.t.mesh);

    const hdr = ctx.target({ samples: 4 });

    // when each object drops in: [beat, start time]
    const DROP = [[0, 0.75], [0, 1.15], [1, 0.15], [1, 0.65], [1, 1.15], [1, 1.65], [2, 0.85]];
    const PLUCK_DEG = [0, 2, 4, 5];

    let front = XR;

    return {
      update(s) {
        // the line: draws right -> left to ~x 470 on beat 1, then to the far past on beat 3
        const a = s.k(0, 0.05, 1.9, 'io2');
        const c = s.k(2, 0, 1.25, 'io3');
        front = lerp(lerp(XR, 455, a), XL, c);
        lineMat.uniforms.uFront.value = front;
        lineMat.uniforms.uHead.value = Math.max(Math.sin(Math.PI * a), Math.sin(Math.PI * c)) * 1.0;
        lineMat.uniforms.uI.value = 1;

        haze.set({ uK: s.k(0, 0, 1.6, 'out2'), uLeft: front });
        haze.u.uView.value.set(view.x0, view.y0, view.w, view.h);

        // NOW marker and the break
        const nowIn = s.k(0, 0, 0.5, 'out3');
        nowBead.material.uniforms.uI.value = nowIn * (1.05 + 0.08 * Math.sin(s.t * 2.1));
        nowLabel.show(s.k(0, 0.1, 0.9), { style: 'fade', by: 'char', stagger: 0.5 });
        const brk = clamp((GAP1 - front) / 30);
        slashes.forEach((m) => (m.material.opacity = brk));

        // ticks pop in as the front passes them
        TICKS.forEach((t, i) => {
          const p = clamp((t.x - front) / 70);
          const sc = p > 0 ? ease.outBack(p, 2.2) : 0;
          t.m.scale.set(1.5, Math.max(1e-3, 16 * sc), 1);
          t.t.show(clamp((t.x - front - 20) / 110), { style: 'rise', by: 'all' });
          s.cue('tick', front < t.x, { id: i, gain: 0.3 });
        });

        // beads drop onto the line, ring out, then stems grow and labels rise
        OBJ.forEach((o, i) => {
          const [b, t0] = DROP[i];
          const fall = s.k(b, t0, t0 + 0.45, 'in3');
          const land = s.k(b, t0 + 0.45, t0 + 1.3, 'out3');
          const grow = s.k(b, t0 + 0.4, t0 + 0.95, 'out3');
          const lab = s.k(b, t0 + 0.65, t0 + 1.35);
          const vis = s.k(b, t0, t0 + 0.2, 'out2');
          const andro = i === 6;
          const pulse = andro ? 1 + 0.35 * land * (0.5 + 0.5 * Math.sin(s.t * 1.7 - 1.2)) : 1;
          const flare = andro ? 1 + 2.5 * s.exit : 1;
          const flash = land > 0 ? (1 - land) * 2.2 : 0;
          o.bead.position.y = LY - (1 - fall) * (o.up ? 150 : 150);
          o.bead.material.uniforms.uI.value = vis * (1 + flash) * pulse * flare * (andro ? 1.2 : 1);
          o.bead.material.uniforms.uRing.value = 4 + land * (andro ? 70 : 46);
          o.bead.material.uniforms.uRingA.value = land > 0 ? (1 - land) ** 1.5 : 0;
          const h = o.h - 6;
          o.stem.scale.set(1.5, Math.max(1e-3, h * grow), 1);
          o.stem.position.y = o.up ? LY - (h * grow) / 2 - 4 : LY + (h * grow) / 2 + 4;
          o.stem.material.opacity = grow;
          o.name.show(lab, { style: 'rise', by: 'all' });
          o.time.show(s.k(b, t0 + 0.8, t0 + 1.5), { style: 'fade', by: 'char', stagger: 0.4 });
          if (b === 1) s.cue('pluck', fall >= 1, { id: i, degree: PLUCK_DEG[i - 2], gain: 0.45 });
        });
        s.cue('drop', s.k(2, 1.28, 1.3) > 0, { degree: 0, octave: 2, gain: 0.5 });

        head.show(s.k(0, 0.15, 1.3), { style: 'rise', by: 'word', stagger: 0.45 });
        ly.show(s.k(1, 0.1, 2.4, 'lin'), { style: 'type' });
      },
      render(target) {
        haze.render(hdr);
        ctx.draw(glow, view.cam, hdr, { clear: false });
        ctx.post(hdr, target, { bloom: 0.6, threshold: 0.8, vignette: 0.35, grain: 0.025 });
        ctx.draw(ui, view.cam, target, { clear: false });
      },
      portal() {
        // a 16:9 window (so the galaxy is not squashed) centred on the bead
        const x = OBJ[6].x, y = LY, w = 80, h = 45;
        return [[x - w, y - h], [x + w, y - h], [x + w, y + h], [x - w, y + h]];
      },
    };
  },
};
