// Scene 7: the long dark. The far future on powers of ten. A deep field of
// 40,000 dim dwarf stars drifts past; the chyron leaves its corner and takes
// the stage, 2.6x larger, reading T + 10^11 YEARS. The exponent ticks up
// heavily (11, 12, 13, 14) and the stars go out by type until one red point in
// the centre flickers and dies. In the dark, six black holes (black discs
// rimmed by thin photon rings) appear; the exponent races to 100 and they
// evaporate one by one, the biggest last, in a white flare.
// Techniques: custom Points shader (per-star death exponent, flicker, depth of
// field by point size), ray-direction haze pass, billboard SDF black holes with
// premultiplied blending, additive flash sprites, HDR + bloom, and a chyron
// laid out from three text objects (10, raised exponent, YEARS) under one
// group transform, with a crossfade between a 1x and a 2.6x raster so the
// type is crisp at both ends of the move.

const NOTES = [
  'From here on, an ordinary scale is useless. Every tick of this clock is ten times longer than all the time before it.',
  'The biggest stars die first, then stars like the Sun, then the small red dwarfs, which can burn for trillions of years. After about a hundred trillion years, the last of them goes out.',
  'Only black holes are left. Even they slowly leak away. The biggest ones last about ten to the power of one hundred years. Then they are gone too.',
];

export default {
  id: 'long-dark',
  title: 'The long dark',
  transition: { type: 'burn', dur: 1.8, color: [1, 0.45, 0.2] },
  music: { mood: 'dark' },
  beats: [
    { dur: 3.2, delay: 1.8, hold: 2.2, notes: NOTES[0] }, // delay = the burn: the field settles before the chyron moves
    { dur: 4.4, hold: 2.6, notes: NOTES[1] },
    { dur: 4.4, hold: 2.8, notes: NOTES[2] },
  ],
  create(ctx) {
    const { THREE, view, theme, M, gfx, GLSL } = ctx;
    const { clamp, lerp, ease } = M;
    const sstep = (a, b, x) => ease.smooth((x - a) / (b - a));

    // =================================================================== world
    const scene = new THREE.Scene();
    const cam = ctx.camera({ fov: 50, near: 0.1, far: 600 });
    const rig = ctx.rig(cam).sway(0.03, 0.18);
    const hdr = ctx.target();

    // ------------------------------------------------------------ star field
    const N = 40000;
    const r = M.rng(1407);
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
    const aB = new Float32Array(N), aD = new Float32Array(N), aSeed = new Float32Array(N), aLast = new Float32Array(N);
    const cYel = ctx.color('#ffd892'), cOra = ctx.color('accent'), cRed = ctx.color('#ff5530'), cDeep = ctx.color('#b0200c');
    const tmp = new THREE.Color();
    const tanH = Math.tan((50 * Math.PI) / 360);
    for (let i = 0; i < N; i++) {
      // uniform in the view volume: depth ~ cbrt(u), spread with depth (plus margin for sway/4:3)
      const z = -(3 + 330 * Math.cbrt(r()));
      const hy = -z * tanH * 1.45, hx = hy * 1.9;
      pos.set([(r() * 2 - 1) * hx, (r() * 2 - 1) * hy, z], i * 3);
      const u = r();
      let lum, d;
      if (u < 0.035) {
        // a few yellow stars: the first to go
        tmp.copy(cYel).lerp(cOra, r() * 0.25);
        lum = 1.5; d = r.range(10.9, 11.8);
      } else if (u < 0.34) {
        tmp.copy(cOra).lerp(cRed, r() * 0.35);
        lum = 1.0; d = r.range(11.8, 13.0);
      } else {
        // red dwarfs: most die early, a thin tail lasts to almost 10^14
        tmp.copy(cRed).lerp(cDeep, r());
        lum = 0.75; d = 12.8 + 1.18 * (1 - Math.cbrt(1 - r()));
      }
      col.set([tmp.r, tmp.g, tmp.b], i * 3);
      aB[i] = lum * (0.2 + 2.6 * r() ** 7);
      aD[i] = d;
      aSeed[i] = r();
    }
    // the last red dwarf, dead centre of the view, far away
    pos.set([0, 0, -150], 0);
    tmp.copy(cRed).lerp(cDeep, 0.25);
    col.set([tmp.r, tmp.g, tmp.b], 0);
    aB[0] = 2.2; aD[0] = 99; aLast[0] = 1;
    const sgeo = new THREE.BufferGeometry();
    sgeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sgeo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    sgeo.setAttribute('aB', new THREE.BufferAttribute(aB, 1));
    sgeo.setAttribute('aD', new THREE.BufferAttribute(aD, 1));
    sgeo.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 1));
    sgeo.setAttribute('aLast', new THREE.BufferAttribute(aLast, 1));
    const smat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uE: { value: 11 }, uPx: { value: 1 }, uTime: { value: 0 }, uLastB: { value: 1 }, uFade: { value: 1 } },
      vertexShader: GLSL.noise + `
        in vec3 aCol; in float aB, aD, aSeed, aLast;
        uniform float uE, uPx, uTime, uLastB, uFade;
        out vec3 vC; out float vSoft;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.);
          float dep = max(.1, -mv.z);
          // alive until the exponent passes this star's death exponent
          float life = smoothstep(aD + .08, aD - .08, uE);
          // a short flicker just before death
          float nearDeath = smoothstep(aD - .14, aD - .02, uE) * step(aLast, .5);
          float fl = vnoise(vec2(uTime * (6. + aSeed * 10.), aSeed * 97.));
          float flick = mix(1., smoothstep(.3, .7, fl) * 1.25, nearDeath);
          float b = aLast > .5 ? uLastB : life * flick;
          // red dwarfs dim a little as the era closes
          b *= mix(1., .7, smoothstep(12., 13.8, uE) * step(aD, 13.99));
          float soft = smoothstep(16., 3.5, dep);          // near stars fall out of focus
          float flux = clamp(70. / (dep + 12.), .35, 2.6);
          float px = uPx * (1.9 + 1.5 * min(aB, 2.5)) * (1. + 5. * soft) * (1. + aLast * .8);
          gl_PointSize = b * uFade < .002 ? 0. : px;
          gl_Position = projectionMatrix * mv;
          // keep the words clean: stars dim behind the title band and the chyron
          vec2 nd = gl_Position.xy / gl_Position.w;
          float band = exp(-pow((nd.y - .667) / .1, 2.)) * exp(-pow(nd.x / .48, 4.))
                     + exp(-pow((nd.y + .72) / .09, 2.)) * exp(-pow(nd.x / .45, 4.));
          b *= 1. - .6 * min(band, 1.) * (1. - aLast);
          vC = aCol * aB * flux * b * uFade * (1.5 + aLast * 6.) / (1. + 3. * soft);   // 1.5: the field must read before it dies
          vSoft = soft;
        }`,
      fragmentShader: `
        in vec3 vC; in float vSoft;
        out vec4 fragColor;
        void main(){
          vec2 d = gl_PointCoord - .5; float r = length(d) * 2.;
          if (r > 1.) discard;
          float sharp = exp(-r * r * 7.) + exp(-r * 5.) * .06;
          float bokeh = smoothstep(1., .82, r) * (.55 + .45 * r * r);
          fragColor = vec4(vC * mix(sharp, bokeh * .55, vSoft), 1.);
        }`,
    });
    const stars = new THREE.Points(sgeo, smat);
    stars.frustumCulled = false;
    stars.renderOrder = 1;
    scene.add(stars);

    // ------------------------------------------------------------ black holes
    const quad = new THREE.PlaneGeometry(2, 2);
    const billboardVS = `
      uniform float uSize; out vec2 vP;
      void main(){
        vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.);
        mv.xy += position.xy * uSize;
        vP = position.xy * uSize;
        gl_Position = projectionMatrix * mv;
      }`;
    const ringCol = new THREE.Color(1, 1, 1).lerp(ctx.color('accent2'), 0.5);
    const bgLin = ctx.color('bg');
    // evaporation exponent, radius, position (biggest one where the last star died)
    const HOLES = [
      { e: 67, r: 0.62, p: [-15.5, 5.2, -44] },
      { e: 76, r: 0.8, p: [17.5, -4.6, -50] },
      { e: 84, r: 0.95, p: [-11, -6.8, -38] },
      { e: 90, r: 1.15, p: [12.5, 6.4, -41] },
      { e: 96, r: 1.45, p: [-25, -0.6, -60] },
      { e: 100, r: 2.0, p: [1.2, 1.0, -34] },
    ];
    const RAMP0 = 0, RAMP = 4.1; // beat 3: exponent 14 -> 100, in3
    const crossT = (e) => RAMP0 + RAMP * Math.cbrt(clamp((e - 14) / 86));
    const holes = HOLES.map((h, i) => {
      const mat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { uSize: { value: h.r * 3 }, uR: { value: h.r }, uA: { value: 0 }, uRot: { value: 0 }, uHot: { value: 1 }, uRing: { value: ringCol }, uBg: { value: bgLin } },
        vertexShader: billboardVS,
        fragmentShader: `
          uniform float uR, uA, uRot, uHot; uniform vec3 uRing, uBg;
          in vec2 vP; out vec4 fragColor;
          void main(){
            float d = length(vP);
            float aa = fwidth(d);
            float core = 1. - smoothstep(uR - aa, uR + aa, d);
            float rr = 1.5 * uR;
            float w = max(uR * .02, aa * .8);
            float ring = exp(-pow((d - rr) / w, 2.));
            float ring2 = exp(-pow((d - rr * .955) / (w * .7), 2.)) * .28;
            float ang = atan(vP.y, vP.x);
            float dop = .18 + 1.35 * pow(.5 + .5 * cos(ang - uRot), 2.2);   // Doppler-like brightening, .18..1.53
            float inner = smoothstep(uR, rr, d) * smoothstep(rr + w, rr - w * 2., d) * .07;
            float halo = exp(-max(d - rr, 0.) / (uR * .3)) * step(rr, d) * .035 * smoothstep(2.9 * uR, 2.2 * uR, d);
            vec3 c = uRing * ((ring * 1.15 + ring2) * dop + (inner + halo) * (.6 + .4 * dop)) * uHot * uA;
            float a = core * uA;
            fragColor = vec4(c * (1. - a) + uBg * a, a);
          }`,
      });
      const m = new THREE.Mesh(quad, mat);
      m.position.set(...h.p);
      m.frustumCulled = false;
      m.renderOrder = 2;
      scene.add(m);
      // the pop: additive flash sprite
      const big = i === HOLES.length - 1;
      const fmat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        uniforms: { uSize: { value: big ? 26 : 5 }, uF: { value: 0 }, uShell: { value: 0 }, uStreak: { value: big ? 1 : 0.25 }, uCol: { value: big ? new THREE.Color(1, 1, 1) : ringCol } },
        vertexShader: billboardVS,
        fragmentShader: `
          uniform float uF, uShell, uStreak, uSize; uniform vec3 uCol;
          in vec2 vP; out vec4 fragColor;
          void main(){
            vec2 q = vP / uSize; float r = length(q);
            float core = exp(-r * r * 900.) + exp(-r * 38.) * .16 + exp(-r * 9.) * .008;
            float streak = exp(-abs(q.y) * 260.) * exp(-abs(q.x) * 5.) * .35 * uStreak;
            float shell = exp(-pow((r - uShell * mix(.5, .2, uStreak)) / .006, 2.)) * .05 * (1. - uShell);
            fragColor = vec4(uCol * uF * (core + streak + shell), 1.);
          }`,
      });
      const f = new THREE.Mesh(quad, fmat);
      f.position.set(...h.p);
      f.frustumCulled = false;
      f.renderOrder = 3;
      scene.add(f);
      return { ...h, mesh: m, mat, flash: f, fmat, t: crossT(h.e), big, seed: i * 1.7 };
    });

    // ------------------------------------------------------------ haze: the galaxy's last glow
    const haze = ctx.pass(GLSL.noise + `
      uniform mat4 uPI, uCW; uniform float uLife; uniform vec3 uWarm, uDeep, uBg;
      void main(){
        vec4 v = uPI * vec4(vUv * 2. - 1., 1., 1.); v /= v.w;
        vec3 d = normalize(mat3(uCW) * v.xyz);
        vec3 n = normalize(vec3(.32, 1., .12));
        float b = dot(d, n);
        float band = exp(-b * b * 22.) + exp(-b * b * 4.) * .25;
        float f = fbm(d * 3.2 + vec3(1.7, .3, 4.1));
        float lanes = smoothstep(.38, .62, fbm(d * 7. + 11.));
        float glow = band * (.35 + f) * mix(.55, 1., lanes);
        vec3 c = mix(uDeep, uWarm, f * f * band) * glow * glow * .06 * uLife;
        // the stage: near-black with a breath of violet
        c += uBg * (1. + .6 * (1. - length(vUv - .5)));
        fragColor = vec4(c, 1.);
      }`, { uPI: cam.projectionMatrixInverse, uCW: cam.matrixWorld, uLife: 1, uWarm: ctx.color('accent'), uDeep: ctx.color('#7a1408'), uBg: bgLin });

    // =================================================================== 2-D
    const ui = ctx.layer();
    const txt = (s, o) => { const t = ctx.text(s, o); ui.add(t.mesh); return t; };
    const disp = { font: theme.display, weight: 300, align: 'center', anchor: 'baseline' };
    const kicker = txt('Each tick: ten times longer.', { ...disp, size: 44, color: theme.muted, x: 960, y: 180 });
    const lastA = txt('The last stars go out.', { ...disp, size: 64, color: theme.ink, x: 960, y: 180 });
    const lastB = txt('~100 TRILLION YEARS', { font: 'mono', size: 24, color: theme.accent, letterSpacing: 0.25, align: 'center', x: 960, y: 240 });
    const holesT = txt('Even black holes evaporate.', { ...disp, size: 64, color: theme.ink, x: 960, y: 180 });

    // ------------------------------------------------------------ THE CHYRON
    // Corner layout (design px): glyph at (100, 981) r 13; text at x 128, baseline 990, size 24.
    const CH = { gx: 100, gy: 981, R: 13, tx: 128, ty: 990, size: 24, big: 2.6, cx: 960, cy: 930 };
    const glyphMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      uniforms: { uAng: { value: 0 }, uOp: { value: 1 }, uCol: { value: ctx.color('accent2', 'srgb') } },
      vertexShader: `out vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `
        uniform float uAng, uOp; uniform vec3 uCol;
        in vec2 vP; out vec4 fragColor;
        float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h); }
        void main(){
          // vP in corner design px, y down; 12 o'clock is -y
          float aa = fwidth(length(vP)) * .9;
          float ring = 1. - smoothstep(-aa, aa, abs(length(vP) - 13.) - .75);
          vec2 dir = vec2(sin(uAng), -cos(uAng));
          float hand = 1. - smoothstep(-aa, aa, seg(vP, vec2(0.), dir * 10.) - .75);
          float a = max(ring * .7, hand) * uOp;
          if (a < .002) discard;
          fragColor = vec4(uCol, a);
        }`,
    });
    const glyph = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), glyphMat);
    glyph.renderOrder = 5;
    ui.add(glyph);

    // two rasters of the same line: 1x (crisp in the corner) and 2.6x (crisp on stage)
    const mkLine = (sc, order) => {
      const o = { font: 'mono', size: CH.size * sc, letterSpacing: 0.2, color: theme.accent2, x: 0, y: 0, anchor: 'baseline', renderOrder: order };
      const head = txt('T + 10', o);
      const exp = txt('11', { ...o, size: CH.size * 0.6 * sc });
      const tail = txt(' YEARS', o);
      return { sc, head, exp, tail, str: '11', all: [head, exp, tail] };
    };
    const small = mkLine(1, 6), big = mkLine(CH.big, 7);
    // corner-space measures from the 2.6x raster (the one the audience reads)
    const wHead = big.head.width / CH.big;
    const wDigit = big.exp.width / 2 / CH.big;     // mono: width is linear in the digit count
    const wTail = big.tail.width / CH.big;
    const trail = 0.2 * CH.size;                     // tracking after the last S (invisible)
    const P = new THREE.Vector2();

    const setExp = (line, str) => {
      if (line.str !== str) { line.str = str; line.exp.set(str); }
    };
    const placeLine = (line, S, A, wExpAnim, alpha, rise, riseW) => {
      const k = S / line.sc;
      const put = (t, lx, ly) => {
        t.mesh.position.set(P.x + S * (lx - A.x), P.y + S * (ly - A.y), 0);
        t.mesh.scale.set(k, k, 1);
        t.opacity = alpha;
      };
      put(line.head, CH.tx, CH.ty);
      put(line.exp, CH.tx + wHead, CH.ty - 0.4 * CH.size);
      put(line.tail, CH.tx + wHead + wExpAnim, CH.ty);
      // the new exponent rises into place
      const e = ease.out3(rise);
      const sz = CH.size * 0.6 * line.sc;
      line.exp.each((g) => {
        g.dy = (1 - e) * sz * 0.38 * riseW;
        g.alpha = lerp(1, e, riseW);
        g.blur = (1 - e) * sz * 0.06 * riseW;
      });
    };

    // beat 2 step times (heavy ticks)
    const STEP = [0.2, 1.4, 2.6];
    const cExp = new THREE.Vector2();

    return {
      update(s) {
        // ------------------------------------------------ the exponent
        const st = STEP.map((t0) => s.k(1, t0, t0 + 0.5, 'io3'));
        const creep = s.k(1, 3.1, 3.8, 'io2');
        const uS = 11 + st[0] + st[1] + 0.6 * st[2] + 0.52 * creep; // what the stars feel
        const ramp = s.k(2, RAMP0, RAMP0 + RAMP, 'in3');
        const uE3 = 14 + 86 * ramp;
        let n, age = 9, interval = 9;
        if (s.on(2) && ramp > 0) {
          n = Math.min(100, Math.floor(uE3 + 1e-6));
          if (n > 14) {
            age = s.lt(2) - crossT(n);
            interval = n < 100 ? crossT(n + 1) - crossT(n) : 9;
          }
        } else {
          const passed = STEP.filter((t0) => s.lt(1) > t0).length;
          n = 11 + passed;
          if (passed > 0 && !s.on(2)) age = s.lt(1) - STEP[passed - 1];
        }
        const str = String(n);
        const riseDur = Math.min(0.25, interval * 0.9);
        const rise = clamp(age / riseDur);
        const riseW = sstep(0.025, 0.2, interval);

        // ------------------------------------------------ chyron layout
        const m = s.k(0, 1.0, 2.4, 'io3');
        const S = lerp(1, CH.big, m);
        const digits = str.length;
        const grow = digits === 3 ? ease.out3(clamp(age / 0.3)) : 0;
        const wExp = wDigit * (2 + grow);
        const left = CH.gx - CH.R - 0.75;
        const right = CH.tx + wHead + wExp + wTail - trail;
        const A = cExp.set((left + right) / 2, CH.gy);
        P.set(lerp(A.x, CH.cx, m), lerp(A.y, CH.cy, m));
        const vis = s.enter * (1 - s.exit);
        const bigA = sstep(1.12, 1.6, S);
        setExp(big, str);
        if (bigA < 1) setExp(small, str);
        placeLine(big, S, A, wExp, vis * bigA, rise, riseW);
        placeLine(small, S, A, wExp, bigA < 1 ? vis : 0, rise, riseW);
        for (const t of small.all) t.mesh.visible = bigA < 1;
        // the clock glyph: quartz steps, pure function of s.t
        const sec = Math.floor(s.t), f = s.t - sec;
        glyphMat.uniforms.uAng.value = ((sec - 1 + ease.out3(clamp(f / 0.12))) * 6 * Math.PI) / 180;
        glyphMat.uniforms.uOp.value = vis;
        glyph.position.set(P.x + S * (CH.gx - A.x), P.y + S * (CH.gy - A.y), 0);
        glyph.scale.set(S, S, 1);

        // ------------------------------------------------ stars
        // the last red dwarf: steady, then flickering, then gone at 3.8 s
        const fl = s.k(1, 2.9, 3.75, 'in2');
        const gone = s.k(1, 3.62, 3.8, 'in2');
        const flick = 1 - fl * clamp(0.5 + 0.9 * M.noise1(s.t * 11 + 3.1) + 0.4 * M.noise1(s.t * 27)) ;
        smat.uniforms.uE.value = uS;
        smat.uniforms.uLastB.value = (1 - gone) * flick * (1 + 0.25 * st[2]);
        smat.uniforms.uTime.value = s.t;
        smat.uniforms.uFade.value = 1;
        smat.uniforms.uPx.value = gfx.height / 720;
        haze.set({ uLife: (1 - sstep(11.0, 13.95, uS)) ** 1.4 });

        // ------------------------------------------------ black holes
        const shrinkSpan = [16, 14, 12, 10, 9, 10];
        holes.forEach((h, i) => {
          const fadeIn = s.k(2, 0.08 * i, 0.55 + 0.08 * i, 'out2');
          const left2 = clamp((h.e - uE3) / shrinkSpan[i]);
          const rr = h.r * left2 ** 0.42;
          const alive = uE3 < h.e;
          h.mesh.visible = alive && fadeIn > 0;
          h.mat.uniforms.uR.value = rr;
          h.mat.uniforms.uSize.value = Math.max(rr * 3, 0.02);
          h.mat.uniforms.uA.value = fadeIn;
          h.mat.uniforms.uRot.value = s.t * 0.22 + h.seed;
          h.mat.uniforms.uHot.value = 1 + 5 * (1 - left2) ** 3;
          const fp = s.k(2, h.t, h.t + 0.3, 'lin');
          const F = fp > 0 && fp < 1 ? (1 - fp) ** 2 * clamp(fp * 14) : 0;
          h.flash.visible = F > 0;
          h.fmat.uniforms.uF.value = F * 15;
          h.fmat.uniforms.uShell.value = ease.out2(fp);
          s.cue('pop', fp > 0, { id: 'h' + i, gain: 0.3 });
        });
        s.cue('ping', s.k(2, RAMP0 + RAMP, RAMP0 + RAMP + 0.01) > 0, { degree: 7, gain: 0.4 });

        // ------------------------------------------------ camera: a slow, heavy drift forward
        const z = -0.3 * s.t;
        rig.at([0, 0, z]).look([0, 0, z - 100]).apply(s.t);
        cam.updateMatrixWorld();

        // ------------------------------------------------ words
        kicker.show(s.k(0, 1.2, 2.6), { style: 'rise', by: 'word', stagger: 0.45 });
        kicker.opacity = 1 - s.k(1, 0, 0.5);
        const out3 = 1 - s.k(2, 0, 0.5);
        lastA.show(s.k(1, 3.9, 4.4, 'lin'), { style: 'rise', by: 'word', stagger: 0.4 });
        lastB.show(s.k(1, 3.95, 4.4, 'lin'), { style: 'fade', by: 'char', stagger: 0.6 });
        lastA.opacity = lastB.opacity = out3;
        holesT.show(s.k(2, 0.6, 1.8, 'lin'), { style: 'rise', by: 'word', stagger: 0.45 });

        // ------------------------------------------------ sound
        s.cue('tick', s.k(0, 2.4, 2.41) > 0, { id: 'land', gain: 0.3 });
        STEP.forEach((t0, i) => s.cue('tick', s.k(1, t0, t0 + 0.01) > 0, { id: 'step' + i, gain: 0.4, rate: 0.8 }));
        s.cue('drop', s.k(1, 3.75, 3.8) > 0, { gain: 0.35, dur: 1.5 });
        for (let e = 20; e <= 100; e += 10) s.cue('tick', s.on(2) && n >= e, { id: 'race' + e, gain: 0.25 });
        // fade with the exit so the last scene opens in true silence
        s.amb('drone', 0.25 * (1 - s.exit));
        s.amb('wind', 0.15 * (1 - s.exit));
      },
      render(target) {
        haze.render(hdr);
        ctx.draw(scene, cam, hdr, { clear: false });
        ctx.post(hdr, target, { bloom: 1.0, threshold: 0.8, vignette: 0.55, grain: 0.04 });
        ctx.draw(ui, view.cam, target, { clear: false });
      },
    };
  },
};
