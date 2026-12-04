// Scene 5: look-up. A quiet night sky over a soft hill. On the hilltop, a tiny
// glowing point: you. From each of ~40 stars a thin wavefront of light expands;
// far stars set out first, near stars last, and every ring reaches "you" at the
// same instant (one gentle flash). Then the rings pass, fade, and the sky calms
// under the closing words.
// Technique: 2-D design-px layer rendered into an HDR target: a full-screen sky
// pass (airglow, haze, faint field stars), instanced star glows, instanced ring
// quads with a ring-SDF shader, two hill silhouettes, then post + text on top.
export default {
  id: 'look-up',
  title: 'All at once',
  transition: { type: 'ripple', dur: 1.6, x: 0.5, y: 0.5, amount: 0.55 },
  music: { mood: 'warm' },
  beats: [
    { dur: 3.0, notes: 'So here is what really happens when you look up. Light from all those stars arrives in your eye in the same instant. But it set out at very different times: years, centuries, millions of years apart.' },
    { dur: 1.8, notes: 'The night sky is not one picture. It is thousands of different moments of the past, all reaching you at once.' },
    { dur: 1.6, notes: 'So tonight, if it is clear, step outside and look up. You will be looking back in time. Thank you.' },
  ],
  create(ctx) {
    const { THREE, view, theme, M } = ctx;
    const YOU = [960, 900];
    const T = 2.6; // meeting time on beat 1's clock
    const N = 40;

    // ---------- star layout (seeded, avoiding the text block and the hill) ----------
    const r = M.rng(23);
    const hillY = (x) => 1078 - 174 * Math.exp(-(((x - 960) / 640) ** 2)) + 7 * M.fbm1(x / 180 + 3.1) * (1 - Math.exp(-(((x - 960) / 160) ** 2)));
    const stars = [];
    let guard = 0;
    while (stars.length < N && guard++ < 20000) {
      const x = r.range(110, 1810), y = r.range(80, 790);
      if (x > 300 && x < 1620 && y > 315 && y < 690) continue; // text block stays clean
      if (y > hillY(x) - 120) continue;
      if (Math.hypot(x - YOU[0], y - YOU[1]) < 190) continue;
      if (stars.some((p) => Math.hypot(p.x - x, p.y - y) < 105)) continue;
      stars.push({ x, y });
    }
    let Dmin = Infinity, Dmax = 0;
    for (const p of stars) {
      p.D = Math.hypot(p.x - YOU[0], p.y - YOU[1]);
      Dmin = Math.min(Dmin, p.D);
      Dmax = Math.max(Dmax, p.D);
    }
    const C = Dmax / (T - 0.5); // ring speed in design px per second: farthest sets out at 0.5 s
    const warm = ctx.color('accent'), cool = ctx.color('accent2');
    stars.forEach((p, i) => {
      p.age = (p.D - Dmin) / (Dmax - Dmin); // 0 = near/recent, 1 = far/old
      p.t0 = T - p.D / C;
      const u = r();
      p.bright = 0.45 + 1.4 * u ** 3 + 0.35 * (1 - p.age);
      p.big = u > 0.82;
      p.col = warm.clone().lerp(cool, M.smooth(p.age));
      p.tw = r.range(0.8, 2.6);
      p.ph = r.range(0, 6.28);
      p.rank = 0;
    });
    // brightest appear first (eyes adjusting)
    [...stars].sort((a, b) => b.bright - a.bright).forEach((p, i) => (p.rank = i / (N - 1)));

    // ---------- sky: airglow, faint haze, field stars (linear HDR) ----------
    const sky = ctx.pass(ctx.GLSL.noise + `
      uniform vec4 uView;
      uniform vec3 uBg, uGlow, uWarm, uCool;
      uniform float uOpen, uCalm;
      void main(){
        vec2 P = vec2(uView.x + vUv.x * uView.z, uView.y + (1. - vUv.y) * uView.w);
        vec3 c = uBg;
        float h = clamp((P.y - 150.) / 850., 0., 1.);
        c += uGlow * (pow(h, 3.) * .38 + .015);
        vec2 q = P / 1080.;
        float n = fbm(q * 2.3 + warp2(q * 1.4, uTime * .015) * 1.2);
        float band = exp(-pow((q.y - .55 + (q.x - .9) * .42) / .30, 2.));
        c += mix(uCool, uWarm, smoothstep(.6, .9, n) * .35) * band * n * .022 * (.5 + .5 * uOpen);
        // faint field stars on a hashed cell grid (two layers)
        float fs = 0.;
        for (int l = 0; l < 2; l++) {
          float cs = l == 0 ? 17. : 31.;
          vec2 g = P / cs + float(l) * 13.7;
          vec2 id = floor(g), f = fract(g) - .5;
          vec2 o = (hash22(id) - .5) * .7;
          float b = pow(hash12(id + 3.1), l == 0 ? 16. : 9.);
          float d = length(f - o) * cs;
          float tw = .65 + .35 * sin(uTime * (.7 + hash12(id + 9.) * 2.2) + hash12(id) * 40.) * (1. - uCalm * .6);
          fs += exp(-d * d / (l == 0 ? 1.1 : 1.8)) * b * tw * (l == 0 ? 1.1 : 1.6);
        }
        fs *= smoothstep(1010., 760., P.y);
        c += mix(uWarm, uCool, .7) * fs * (.35 + .65 * uOpen);
        fragColor = vec4(c, 1.);
      }`, {
      uView: new THREE.Vector4(0, 0, 1920, 1080),
      uBg: ctx.color('bg'), uGlow: ctx.color('#16264a'),
      uWarm: warm.clone(), uCool: cool.clone(), uOpen: 0, uCalm: 0,
    });

    // ---------- shared instanced quad ----------
    const quad = new THREE.PlaneGeometry(2, 2);
    const instGeo = (count, attrs) => {
      const g = new THREE.InstancedBufferGeometry();
      g.index = quad.index;
      g.setAttribute('position', quad.getAttribute('position'));
      for (const [name, size] of attrs) {
        const a = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size);
        a.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute(name, a);
      }
      g.instanceCount = count;
      return g;
    };

    // glows: stars and "you"
    const glowMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `
        in vec4 aG; in vec3 aC; in vec2 aP;
        out vec2 vL; out vec3 vC; out vec2 vP; out float vI; out float vE;
        void main(){
          vE = aG.z; vL = position.xy * aG.z; vC = aC; vP = aP; vI = aG.w;
          if (aG.w <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
          gl_Position = projectionMatrix * modelViewMatrix * vec4(aG.xy + vL, 0., 1.);
        }`,
      fragmentShader: `
        in vec2 vL; in vec3 vC; in vec2 vP; in float vI; in float vE;
        out vec4 fragColor;
        void main(){
          float L = length(vL);
          float cs = vP.x;
          float core = exp(-L * L / (cs * cs));
          float halo = exp(-L / (cs * 1.8)) * .16;
          float sp = vP.y * (exp(-abs(vL.y) / .9) * exp(-abs(vL.x) / (vE * .28)) + exp(-abs(vL.x) / .9) * exp(-abs(vL.y) / (vE * .28)));
          float edge = 1. - smoothstep(.75, 1., L / vE);
          vec3 c = vC * vI * (core * 2.2 + halo + sp * .9) * edge + vec3(1., .97, .9) * core * vI * .6;
          fragColor = vec4(c, 1.);
        }`,
    });
    const starGeo = instGeo(N, [['aG', 4], ['aC', 3], ['aP', 2]]);
    const starMesh = new THREE.Mesh(starGeo, glowMat);
    const youGeo = instGeo(1, [['aG', 4], ['aC', 3], ['aP', 2]]);
    const youMesh = new THREE.Mesh(youGeo, glowMat);
    {
      const aC = starGeo.getAttribute('aC'), aP = starGeo.getAttribute('aP');
      stars.forEach((p, i) => {
        aC.setXYZ(i, p.col.r, p.col.g, p.col.b);
        aP.setXY(i, 1.6 + p.bright * 1.1, p.big ? 1 : 0);
      });
      const you = ctx.color('#fff0d0');
      youGeo.getAttribute('aC').setXYZ(0, you.r, you.g, you.b);
      youGeo.getAttribute('aP').setXY(0, 2.6, 0.35);
    }

    // rings: one per star + the flash ring and the pulse ring from "you"
    const NR = N + 2;
    const ringMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uW: { value: 1.6 } },
      vertexShader: `
        in vec4 aR; in vec3 aC;
        out vec2 vL; out float vR; out float vA; out vec3 vC;
        void main(){
          float ext = aR.z + 70.;
          vL = position.xy * ext; vR = aR.z; vA = aR.w; vC = aC;
          if (aR.w <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
          gl_Position = projectionMatrix * modelViewMatrix * vec4(aR.xy + vL, 0., 1.);
        }`,
      fragmentShader: `
        uniform float uW;
        in vec2 vL; in float vR; in float vA; in vec3 vC;
        out vec4 fragColor;
        void main(){
          float d = length(vL) - vR;
          float core = exp(-d * d / (uW * uW));
          float halo = exp(-d * d / (uW * uW * 30.)) * .05;
          float wake = d < 0. ? exp(d / 50.) * .012 * smoothstep(0., 40., vR) : 0.;
          fragColor = vec4(vC * vA * (core * 1.15 + halo + wake), 1.);
        }`,
    });
    const ringGeo = instGeo(NR, [['aR', 4], ['aC', 3]]);
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    {
      const aC = ringGeo.getAttribute('aC');
      stars.forEach((p, i) => aC.setXYZ(i, p.col.r, p.col.g, p.col.b));
      const fl = ctx.color('#ffe2b0');
      aC.setXYZ(N, fl.r, fl.g, fl.b);
      aC.setXYZ(N + 1, fl.r, fl.g, fl.b);
    }

    // hills: a far ridge (a touch lighter, atmospheric) and the near hill with "you" on top
    const hillShape = (fy, color, order) => {
      const xs = [];
      for (let x = -1400; x <= 3320; x += 8) xs.push(x);
      const pos = new Float32Array(xs.length * 2 * 3), idx = [];
      xs.forEach((x, i) => {
        pos.set([x, fy(x), 0, x, 2600, 0], i * 6);
        if (i) idx.push((i - 1) * 2, i * 2, (i - 1) * 2 + 1, i * 2, i * 2 + 1, (i - 1) * 2 + 1);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setIndex(idx);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 1, depthTest: false, depthWrite: false }));
      m.renderOrder = order;
      m.frustumCulled = false;
      return m;
    };
    const ridge = hillShape((x) => 985 + 34 * M.fbm1(x / 260 + 11.3) - 18 * Math.exp(-(((x - 300) / 260) ** 2)) - 14 * Math.exp(-(((x - 1650) / 300) ** 2)), ctx.color('#0b111f'), 3);
    const hill = hillShape(hillY, ctx.color('#070a12'), 4);
    // a faint cool rim along the near crest so the silhouette reads
    const rimPos = [];
    for (let x = -1400; x <= 3320; x += 8) rimPos.push(x, hillY(x), 0);
    const rimGeo = new THREE.BufferGeometry();
    rimGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rimPos), 3));
    const rimMat = new THREE.LineBasicMaterial({ color: ctx.color('#2a3a5e'), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false });
    const rim = new THREE.Line(rimGeo, rimMat);
    rim.renderOrder = 5;

    starMesh.renderOrder = 1;
    ringMesh.renderOrder = 2;
    youMesh.renderOrder = 6;
    for (const m of [starMesh, ringMesh, youMesh, rim]) m.frustumCulled = false;

    const world = ctx.layer();
    const group = new THREE.Group();
    group.add(starMesh, ringMesh, ridge, hill, rim, youMesh);
    world.add(group);

    const hdr = ctx.target({ samples: 4 });

    // ---------- text ----------
    const ui = ctx.layer();
    const t1 = ctx.text('Look up tonight.', { font: theme.display, size: 96, x: 960, y: 430, align: 'center' });
    const t2 = ctx.text('Every star is a different moment in the past, arriving at once.', { font: theme.display, italic: true, size: 40, x: 960, y: 520, align: 'center', color: theme.accent, maxWidth: 1400 });
    const t3 = ctx.text('THANK YOU', { font: 'mono', size: 26, x: 960, y: 640, align: 'center', color: theme.muted, letterSpacing: 0.4 });
    ui.add(t1.mesh, t2.mesh, t3.mesh);

    const sAG = starGeo.getAttribute('aG'), yAG = youGeo.getAttribute('aG'), rAR = ringGeo.getAttribute('aR');

    return {
      update(s) {
        // ring clock: beat 1 in real time; while the speaker holds beat 1 the
        // rings ease on a little further, then beat 2 carries them out and away
        const l0 = Math.max(0, s.lt(0));
        let tau = l0 <= 3 ? l0 : 3 + (1 - Math.exp(-(l0 - 3) / 1.5)) * 0.5;
        tau += 2.2 * s.k(1, 0, 1.8, 'out2');
        const since = tau - T;
        const calm = s.k(1, 0, 1.8);
        const open = s.k(0, 0, 1.4, 'out3');

        sky.set({ uOpen: open, uCalm: calm });
        sky.u.uView.value.set(view.x0, view.y0, view.w, view.h);

        // camera breath: a few px of slow drift
        group.position.set(Math.sin(s.t * 0.11) * 5, Math.sin(s.t * 0.083 + 1.3) * 3, 0);

        // stars and their wavefronts
        for (let i = 0; i < N; i++) {
          const p = stars[i];
          const appear = s.k(0, 0.05 + p.rank * 0.45, 0.55 + p.rank * 0.45, 'out2');
          const dt0 = tau - p.t0;
          const flare = dt0 > 0 ? Math.exp(-dt0 * 3.2) * (1 - Math.exp(-dt0 * 40)) * 1.6 : 0;
          const tw = 1 + 0.16 * Math.sin(s.t * p.tw + p.ph) * (1 - calm * 0.6);
          const I = appear * (p.bright * tw * (1 - calm * 0.12) + flare);
          sAG.setXYZW(i, p.x, p.y, p.big ? 34 + p.bright * 12 : 18, I);

          const rad = p.D - (T - tau) * C;
          let a = 0;
          if (rad > 0) {
            const birth = M.smooth(M.clamp(rad / 40, 0, 1));
            const fade = 1 - M.smooth(M.clamp(since / 1.0, 0, 1));
            const meet = 1 + 0.9 * Math.exp(-Math.abs(since) * 6);
            a = birth * fade * meet * (0.5 + 0.3 * p.age);
          }
          rAR.setXYZW(i, p.x, p.y, Math.max(rad, 0), a);
        }

        // "you": steady glow, a gentle flash at the meeting, one soft pulse at the end
        const flash = since > 0 ? Math.exp(-since * 3.0) * (1 - Math.exp(-since * 30)) : 0;
        const pre = M.smooth(M.clamp((tau - (T - 0.6)) / 0.6, 0, 1));
        const pulse = Math.sin(Math.PI * s.k(2, 0.7, 1.7, 'lin'));
        const youI = (0.35 + 0.65 * s.k(0, 0, 1.0)) * (1.1 + 0.25 * pre) + 5.5 * flash + 2.2 * pulse;
        yAG.setXYZW(0, YOU[0], YOU[1] - 3, 34 + 26 * flash + 12 * pulse, youI);
        // flash ring and pulse ring from "you"
        rAR.setXYZW(N, YOU[0], YOU[1] - 3, Math.max(0, since) * 230, since > 0 ? 1.2 * Math.exp(-since * 1.6) * M.smooth(M.clamp(since * 8, 0, 1)) * (1 - M.smooth(M.clamp(since / 1.4, 0, 1))) : 0);
        const pk = s.k(2, 0.7, 2.2, 'out2');
        rAR.setXYZW(N + 1, YOU[0], YOU[1] - 3, pk * 160, pk > 0 && pk < 1 ? 0.9 * (1 - pk) : 0);

        sAG.needsUpdate = yAG.needsUpdate = rAR.needsUpdate = true;
        rimMat.opacity = 0.3 + 0.5 * flash;

        // text
        t1.show(s.k(1, 0.3, 1.8), { style: 'focus', stagger: 0.45 });
        t2.show(s.k(2, 0, 1.0), { style: 'rise', by: 'word', stagger: 0.5 });
        t3.show(s.k(2, 0.8, 1.6, 'out2'), { style: 'fade', stagger: 0.4 });

        // sound
        s.cue('chime', s.k(0, T, T + 0.01) > 0, { gain: 0.5 });
        s.cue('bell', s.k(2, 0.8, 0.81) > 0, { gain: 0.5, degree: 4 });
        s.amb('wind', 0.2);
      },
      render(target) {
        sky.render(hdr);
        ctx.draw(world, view.cam, hdr, { clear: false });
        ctx.post(hdr, target, { bloom: 0.8, threshold: 0.9, vignette: 0.4, grain: 0.03 });
        ctx.draw(ui, view.cam, target, { clear: false });
      },
    };
  },
};
