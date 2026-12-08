// Scene 5: the hourglass. The hinge of the film. A macro shot of a giant glass
// hourglass standing in the dark, lit only by its own glowing sand. Beat 1 sits
// on the neck: a thin slow stream and one white grain hanging in the throat
// (now, you). Beat 2 cranes down to the dune of the past. Beat 3 cranes up past
// the neck into an upper bulb that never ends: the future.
//
// Pieces: glass = two LatheGeometry shells with an additive fresnel/specular
// shader (rim light, nearly invisible face-on); sand bodies = lathe solids with
// a procedural shader (3-D cellular grains with LOD, strata, limb darkening,
// height haze); ~60k points for glints and grain texture, a falling stream,
// splashes and rolling grains on the dune, dust and bokeh motes; one billboard
// "now" grain. Everything moves as a pure function of s.t and s.k().
export default {
  id: 'hourglass',
  title: 'You are here',
  transition: { type: 'ripple', dur: 1.6, x: 0.5, y: 0.5, sound: 'thud' },
  music: { mood: 'warm' },
  beats: [
    { dur: 3.2, hold: 4.4, notes: 'So here we are. Right now. A single grain passing through the neck of time.' },
    { dur: 3.0, hold: 2.2, notes: 'Below us, everything that has already happened: 13.8 billion years.' },
    { dur: 4.4, hold: 2.4, notes: 'And above us, everything still to come. It is far, far longer than the past.' },
  ],
  create(ctx) {
    const { THREE, view, theme, M, gfx, GLSL } = ctx;
    const { clamp, lerp, ease } = M;
    const r = M.rng(55);
    const TAU = Math.PI * 2;

    // ------------------------------------------------------------ the shape
    const flare = (y) => 0.12 + 2.88 * (1 - Math.exp(-((y / 1.7) ** 2)));
    const R = (y) => {
      let rr = flare(y);
      if (y < -4.2) { const u = Math.min(1, (-y - 4.2) / 1.8); rr *= (2.2 + 0.8 * Math.sqrt(1 - u * u)) / 3; }
      if (y > Y1 - 2) { const u = Math.min(1, (y - Y1 + 2) / 2); rr *= Math.sqrt(Math.max(0, 1 - u * u)); }
      return rr;
    };
    const WALL = 0.05; // glass thickness
    const Ri = (y) => Math.max(0.02, R(y) - WALL);
    // the upper bulb is a column far taller than the camera ever sees the end of
    const Y0 = -6, Y1 = 160;
    // profile samples, dense at the neck
    const ys = [];
    for (let i = 0; i <= 150; i++) ys.push(Y0 * (1 - i / 150) ** 1.9);
    for (let i = 1; i <= 320; i++) ys.push(Y1 * (i / 320) ** 2.3);

    // the dune of the past: a cone at the angle of repose with a rounded tip
    const PEAK = -2.55, SLOPE = 0.55;
    const dune = (rr) => PEAK - SLOPE * (Math.sqrt(rr * rr + 0.04) - 0.2);
    let RIM = 0;
    while (RIM < 3 && Ri(dune(RIM)) - 0.025 > RIM) RIM += 0.002;
    const YRIM = dune(RIM);

    // ------------------------------------------------------------ shared GLSL
    const FOG = /* glsl */ `
      uniform float uCamY; uniform vec3 uHaze;
      // haze: strongest high above the camera (the upper column dissolves), a little with distance
      float fogK(vec3 w, float dist){
        float up = 1. - exp(-max(0., w.y - uCamY - 1.) * .2);
        float top = smoothstep(45., 75., w.y);
        float far = 1. - exp(-dist * .018);
        return clamp(max(max(up, top), far * .5), 0., 1.);
      }`;

    // ------------------------------------------------------------ world
    const scene = new THREE.Scene();
    const cam = ctx.camera({ fov: 35, near: 0.05, far: 300, position: [0, 0, 3] });
    const rig = ctx.rig(cam).sway(0.03, 0.22);
    const hdr = ctx.target({ samples: 4 });

    const haze = ctx.color('#1e1020');
    const uni = {
      uT: { value: 0 }, uCamY: { value: 0 }, uHaze: { value: haze }, uPulse: { value: 0 }, uPx: { value: 800 },
    };

    // background: near-black with a breath of violet, a warm haze when looking up the column
    const bgMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.BackSide, depthWrite: false,
      uniforms: { ...uni, uBg: { value: ctx.color('bg') }, uViolet: { value: ctx.color('#2a1640') }, uEmber: { value: ctx.color('accent') } },
      vertexShader: `out vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: GLSL.noise + `
        uniform vec3 uBg, uViolet, uEmber, uHaze; uniform float uT;
        in vec3 vD; out vec4 fragColor;
        void main(){
          vec3 d = normalize(vD);
          float n = fbm(d * 2.5 + vec3(0., uT * .015, 0.));
          vec3 c = uBg * 1.2 + uViolet * .035 * (.4 + n);
          c += uHaze * smoothstep(.3, 1., d.y) * .35 * (.5 + .7 * n);
          c += uEmber * .006 * exp(-abs(d.y) * 3.);
          fragColor = vec4(c, 1.);
        }`,
    });
    const bgSphere = new THREE.Mesh(new THREE.SphereGeometry(200, 48, 24), bgMat);
    bgSphere.renderOrder = -10;
    scene.add(bgSphere);

    // ---- sand bodies
    const sandMat = (slope, boost, strata = 1) => new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.DoubleSide,
      uniforms: {
        ...uni, uSlope: { value: slope }, uBoost: { value: boost }, uStrata: { value: strata },
        uDeep: { value: ctx.color('#d8400c').multiplyScalar(0.45) },
        uMid: { value: ctx.color('accent') },
        uGold: { value: ctx.color('#ffb466') },
        uPeak: { value: new THREE.Vector3(0, PEAK, 0) },
      },
      vertexShader: `out vec3 vW; out vec3 vN;
        void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: GLSL.noise + FOG + `
        uniform vec3 uDeep, uMid, uGold, uPeak; uniform float uT, uSlope, uBoost, uPulse, uStrata;
        in vec3 vW; in vec3 vN; out vec4 fragColor;
        vec2 grains(vec3 p){
          vec3 i = floor(p), f = fract(p); float d1 = 9., id = 0.;
          for(int z = -1; z <= 1; z++) for(int y = -1; y <= 1; y++) for(int x = -1; x <= 1; x++){
            vec3 o = vec3(float(x), float(y), float(z));
            vec3 q = o + .15 + .7 * hash33(i + o) - f;
            float d = dot(q, q);
            if(d < d1){ d1 = d; id = hash13(i + o + 17.3); }
          }
          return vec2(sqrt(d1), id);
        }
        void main(){
          vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
          float ndv = abs(dot(normalize(vN), V));
          float rr = length(vW.xz);
          // strata: past layers nest like cones, future layers are flat
          float L = vW.y + uSlope * rr;
          float w = fbm(vec3(vW.x * .5, L * .12, vW.z * .5));
          float band = L * 1.9 + w * 2.6;
          float st = vnoise(vec2(band, 3.7)), st2 = vnoise(vec2(band * 3.1, 11.1));
          vec3 base = mix(uMid, uDeep, smoothstep(.4, .85, st) * .7 * uStrata);
          base = mix(base, uGold, smoothstep(.6, .9, st2) * .3 * uStrata);
          // a little darker where the sand meets the glass at the dune's rim
          base *= 1. - .35 * uSlope * smoothstep(${(RIM * 0.55).toFixed(3)}, ${RIM.toFixed(3)}, rr) * smoothstep(${(YRIM - 0.6).toFixed(3)}, ${YRIM.toFixed(3)}, vW.y);
          // grains, resolved only when they are bigger than a pixel
          vec3 gp = vW * 52.;
          float fw = length(fwidth(gp));
          float lod = 1. - smoothstep(.3, 1.2, fw);
          float g = .95, gid = .5;
          if(lod > .001){
            vec2 c = grains(gp);
            float bump = 1. - smoothstep(.1, .62, c.x);
            g = mix(.95, (.25 + .95 * bump) * (.55 + .85 * c.y), lod);
            gid = c.y;
          } else g = .8 + .35 * hash13(floor(gp));
          float limb = .38 + .62 * pow(ndv, .55);
          vec3 col = base * g * limb * uBoost * (1. + .12 * uPulse);
          // the stream lands on the peak: a hot, fresh spot
          vec3 dp = vW - uPeak;
          col += uMid * 2.2 * exp(-dot(dp, dp) * 5.) * g;
          // rare glints
          float tw = pow(max(0., sin(uT * (1.3 + gid * 2.) + gid * 400.)), 18.);
          col += vec3(1., .75, .5) * step(.975, gid) * tw * 5. * lod;
          col = mix(col, uHaze, fogK(vW, dist));
          fragColor = vec4(col, 1.);
        }`,
    });
    const lathe = (pts, segs = 160) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(Math.max(0, x), y)), segs);

    const upperPts = [[0, 0.1]];
    for (const y of ys) if (y > 0.11 && y < Y1 - 0.6) upperPts.push([Ri(y) - 0.025, y]);
    upperPts.push([0, Y1 - 0.5]);
    const upperSand = new THREE.Mesh(lathe(upperPts), sandMat(0, 0.95, 0.55));
    const wallPts = [];
    for (const y of ys) if (y >= Y0 + 0.05 && y <= YRIM) wallPts.push([Ri(y) - 0.025, y]);
    wallPts.push([RIM, YRIM]);
    const lowerWall = new THREE.Mesh(lathe(wallPts), sandMat(SLOPE, 0.85));
    const topPts = [];
    for (let i = 0; i <= 80; i++) { const rr = RIM * (1 - i / 80); topPts.push([rr, dune(rr)]); }
    const lowerTop = new THREE.Mesh(lathe(topPts), sandMat(SLOPE, 1.05, 0.25));
    scene.add(upperSand, lowerWall, lowerTop);

    // haze: a soft glow hanging around the column, so it stands in luminous air
    const haloPts = [];
    for (const y of ys) if (y > 1.2 && y < 120) haloPts.push([Ri(y) + 1.1 * Math.min(1, (y - 1.2) / 3), y]);
    const halo = new THREE.Mesh(lathe(haloPts, 96), new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.FrontSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { ...uni, uEmber: { value: ctx.color('accent') } },
      vertexShader: `out vec3 vW; out vec3 vN;
        void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: FOG + `
        uniform vec3 uEmber; in vec3 vW; in vec3 vN; out vec4 fragColor;
        void main(){
          vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
          float ndv = abs(dot(normalize(vN), V));
          float f = fogK(vW, dist);
          vec3 c = uEmber * .11 * pow(ndv, 2.5) * (1. - f * .75) * smoothstep(1.2, 4., vW.y);
          fragColor = vec4(c, 1.);
        }`,
    }));
    halo.renderOrder = 4;
    scene.add(halo);

    // ---- plinth and floor: dark, lit only by the sand above
    const plinthMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: { ...uni, uEmber: { value: ctx.color('accent') }, uRim: { value: ctx.color('#cfe9f0') } },
      vertexShader: `out vec3 vW; out vec3 vN;
        void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: FOG + `
        uniform vec3 uEmber, uRim; in vec3 vW; in vec3 vN; out vec4 fragColor;
        void main(){
          vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
          vec3 N = normalize(vN); float rr = length(vW.xz);
          float top = step(.5, N.y);
          vec3 c = vec3(.006, .005, .008);
          c += uEmber * top * (.22 * exp(-rr * rr / 5.) + .03);
          float fr = pow(1. - abs(dot(N, V)), 4.);
          c += uRim * fr * .25 * (1. - top) + uEmber * fr * .15;
          c += uEmber * .05 * (1. - top) * smoothstep(-6.4, -6.03, vW.y);
          fragColor = vec4(mix(c, uHaze * .3, fogK(vW, dist)), 1.);
        }`,
    });
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(3.25, 3.4, 0.36, 128), plinthMat);
    plinth.position.y = Y0 - 0.18;
    scene.add(plinth);
    const floorMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { ...uni, uEmber: { value: ctx.color('accent') } },
      vertexShader: `out vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 uEmber; in vec3 vW; out vec4 fragColor;
        void main(){ float rr = length(vW.xz); fragColor = vec4(uEmber * (.06 * exp(-rr * rr / 18.) + .012 * exp(-rr / 9.)), 1.); }`,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = Y0 - 0.37;
    scene.add(floor);

    // ---- points: glints, stream, splashes, dust
    const pointsMat = (vert, frag) => new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { ...uni, uEmber: { value: ctx.color('accent') }, uGold: { value: ctx.color('#ffc27a') } },
      vertexShader: GLSL.hash + FOG + 'uniform vec3 uEmber, uGold;\n' + vert, fragmentShader: frag,
    });
    const DOT = /* glsl */ `
      uniform vec3 uEmber, uGold; in vec3 vC; in float vSoft; out vec4 fragColor;
      void main(){
        vec2 d = gl_PointCoord - .5; float q = dot(d, d) * 4.;
        if(q > 1.) discard;
        float a = mix(exp(-q * 3.5), 1. - q * q, vSoft);
        fragColor = vec4(vC * a, 1.);
      }`;
    // energy-conserving size: points smaller than 1.5 px get dimmer instead
    const SIZE = /* glsl */ `
      float pxSize(float world, vec4 mv, inout vec3 c){
        float px = world * uPx / max(.01, -mv.z);
        if(px < 1.5){ c *= (px * px) / 2.25; px = 1.5; }
        return px;
      }`;
    const mkPoints = (n, fill, vert) => {
      const pos = new Float32Array(n * 3), a = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) fill(i, pos, a);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('aR', new THREE.BufferAttribute(a, 4));
      const p = new THREE.Points(g, pointsMat(vert, DOT));
      p.frustumCulled = false;
      return p;
    };

    // glints on every sand surface (grain texture where the shader's grains are too small)
    const NG = 56000;
    const glints = mkPoints(NG, (i, pos, a) => {
      const u = i / NG, ang = r() * TAU;
      let rr, y;
      if (u < 0.2) { rr = RIM * Math.sqrt(r()) * 0.99; y = dune(rr) + 0.006; }
      else if (u < 0.33) { y = Y0 + 0.1 + (YRIM - Y0 - 0.1) * r(); rr = Ri(y) - 0.019; }
      else if (u < 0.48) { y = 0.12 + 3 * r() ** 1.6; rr = Ri(y) - 0.019; }
      else { y = 3 + 55 * r() ** 1.5; rr = Ri(y) - 0.019; }
      pos.set([Math.cos(ang) * rr, y, Math.sin(ang) * rr], i * 3);
      a.set([r(), r(), r(), r()], i * 4);
    }, `
      in vec4 aR; uniform float uT, uPx, uPulse; out vec3 vC; out float vSoft;
      ` + SIZE + `
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mv;
        float tw = pow(max(0., sin(uT * (.7 + aR.y * 2.2) + aR.z * 80.)), 26.) * step(.75, aR.w);
        vec3 c = mix(uEmber, uGold, aR.x * .6) * (.25 + .5 * aR.x) + mix(uGold, vec3(1.), .3) * tw * 4.;
        c *= 1. + .25 * uPulse;
        float s = pxSize(.016 + .01 * aR.y, mv, c);
        vec3 w = (modelMatrix * vec4(position, 1.)).xyz;
        c *= 1. - fogK(w, -mv.z);
        gl_PointSize = s; vC = c; vSoft = .2;
      }`);

    // the falling stream through the neck: pure function of time
    const NS = 420;
    const stream = mkPoints(NS, (i, pos, a) => {
      pos.set([r.gauss(), r.gauss(), r()], i * 3);
      a.set([r(), r(), r(), r()], i * 4);
    }, `
      in vec4 aR; uniform float uT, uPx; out vec3 vC; out float vSoft;
      ` + SIZE + `
      void main(){
        float ph = fract(uT / (2.1 + aR.y * .5) + aR.x);
        float fall = -${(-PEAK).toFixed(3)} * (.22 * ph + .78 * ph * ph);
        float spread = .006 + .028 * ph * ph;
        vec3 p = vec3(position.x * spread, fall - .01, position.y * spread);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        vec3 c = mix(uEmber, uGold, aR.z * .7) * (1.6 + 1.4 * aR.w);
        c *= smoothstep(0., .03, ph) * (1. - smoothstep(.93, 1., ph));
        float s = pxSize(.013 + .006 * aR.z, mv, c);
        c *= 1. - fogK(p, -mv.z);
        gl_PointSize = s; vC = c; vSoft = .3;
      }`);

    // splashes on the peak and grains rolling down the dune
    const NP = 700;
    const splash = mkPoints(NP, (i, pos, a) => {
      pos.set([i < 260 ? 0 : 1, r(), r()], i * 3);
      a.set([r(), r(), r(), r()], i * 4);
    }, `
      in vec4 aR; uniform float uT, uPx; out vec3 vC; out float vSoft;
      ` + SIZE + `
      void main(){
        float ang = aR.x * 6.2832;
        vec3 p; float al;
        if(position.x < .5){
          float ph = fract(uT * (.9 + aR.y) + aR.z);
          float rr = .03 + ph * .32 * aR.w;
          p = vec3(cos(ang) * rr, ${PEAK.toFixed(3)} + .015 - ${SLOPE.toFixed(3)} * rr + 4. * ph * (1. - ph) * .09 * aR.y, sin(ang) * rr);
          al = 1. - ph;
        } else {
          float ph = fract(uT * (.06 + .1 * aR.y) + aR.z);
          float rr = .15 + ph * ${(RIM - 0.25).toFixed(3)};
          ang += ph * (aR.w - .5) * .6;
          p = vec3(cos(ang) * rr, ${PEAK.toFixed(3)} - ${SLOPE.toFixed(3)} * (sqrt(rr * rr + .04) - .2) + .01, sin(ang) * rr);
          al = sin(ph * 3.14159) * .8;
        }
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        vec3 c = mix(uEmber, uGold, aR.w * .8) * (1.4 + 1.6 * aR.y) * al;
        float s = pxSize(.014, mv, c);
        gl_PointSize = s; vC = c; vSoft = .3;
      }`);

    // dust in the air: inside the lower bulb and around the glass (near ones become bokeh)
    const ND = 1100;
    const dust = mkPoints(ND, (i, pos, a) => {
      let x, y, z;
      if (i < 260) { const ang = r() * TAU, yy = r.range(YRIM + 0.2, -0.6), rr = Ri(yy) * Math.sqrt(r()) * 0.9; x = Math.cos(ang) * rr; z = Math.sin(ang) * rr; y = yy; }
      else if (i < 520) { x = r.range(-6, 3); y = r.range(-5, 30); z = r.range(3.5, 13); }
      else { const ang = r() * TAU, rr = r.range(4, 16); x = Math.cos(ang) * rr; z = Math.sin(ang) * rr; y = r.range(-6, 50); }
      pos.set([x, y, z], i * 3);
      a.set([r(), r(), r(), i < 260 ? 1 : 0], i * 4);
    }, `
      in vec4 aR; uniform float uT, uPx; out vec3 vC; out float vSoft;
      void main(){
        vec3 p = position + vec3(sin(uT * (.11 + aR.x * .1) + aR.y * 40.) * .25, sin(uT * (.07 + aR.y * .08) + aR.z * 30.) * .35, cos(uT * (.09 + aR.z * .1) + aR.x * 50.) * .25) * (aR.w > .5 ? .25 : 1.);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        float z = max(.05, -mv.z);
        float px = (aR.w > .5 ? .01 : .035) * uPx / z;
        vec3 c = mix(uEmber, uGold, aR.x) * (aR.w > .5 ? .9 : .22) * (.4 + .6 * aR.y);
        c *= .5 + .5 * sin(uT * (.5 + aR.z) + aR.x * 20.);
        // out of focus close to the lens: bigger, softer, dimmer per pixel
        if(px > 4.){ c *= 6. / (px * px); }
        if(px < 1.5){ c *= px * px / 2.25; px = 1.5; }
        px = min(px, 140.);
        c *= 1. - fogK(p, z) * .7;
        gl_PointSize = px; vC = c; vSoft = px > 6. ? .85 : 0.;
      }`);
    scene.add(glints, stream, splash, dust);

    // ---- glass: two lathe shells, additive fresnel rim + a strip highlight
    const glassMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {
        ...uni, uRim: { value: ctx.color('#e6fbff').lerp(ctx.color('accent2'), 0.22) },
        uEmber: { value: ctx.color('accent') }, uBand: { value: 0 }, uScr: { value: new THREE.Vector2(1, 1) }, uBox: { value: new THREE.Vector4(0, 0, 1920, 1080) },
      },
      vertexShader: `out vec3 vW; out vec3 vN;
        void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: FOG + `
        uniform vec3 uRim, uEmber; uniform float uPulse, uBand; uniform vec2 uScr; uniform vec4 uBox;
        in vec3 vW; in vec3 vN; out vec4 fragColor;
        void main(){
          vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;
          vec3 N = normalize(vN); N *= sign(dot(N, V) + 1e-5);
          float ndv = clamp(dot(N, V), 0., 1.);
          float fr = pow(1. - ndv, 5.);                 // Schlick-like reflectance
          float edge = pow(1. - ndv, 18.);              // a soft rim close to the silhouette
          float line = 1. - smoothstep(0., 2.2 * fwidth(ndv) + .004, ndv);   // a crisp 2-px line exactly on it
          vec3 Rf = reflect(-V, N);
          // two tall softboxes reflected in the glass: thin vertical strokes, not blobs
          float az = atan(Rf.x, Rf.z), el = Rf.y;
          float tall = smoothstep(-.45, -.15, el) * smoothstep(.8, .45, el);
          float strip = (smoothstep(.07, .0, abs(az + .8)) * .5 + smoothstep(.035, .0, abs(az - 1.05)) * .22) * tall;
          float band = exp(-pow((vW.y - uBand) / .35, 2.)) * fr * .5;
          // the far side of the glass is seen through the near side: dimmer
          float far = dot(vW.xz, V.xz) > 0. ? 1. : .3;
          // the inside of the glass mirrors the sand where there is sand behind it
          float warm = vW.y > .05 ? 1. : (vW.y < ${YRIM.toFixed(3)} ? 1. : .25 + .75 * exp(-(vW.y - ${PEAK.toFixed(3)}) * 1.2));
          vec3 c = uRim * (line * 1.8 + edge * 1.3 + fr * .035 + .002 + strip + band) * (1. + .8 * uPulse) * far;
          c += uEmber * warm * (edge * .45 + line * .3 + fr * .05) * far;
          c *= 1. - fogK(vW, dist);
          // keep the chyron readable: the glass fades out behind it
          vec2 sp = gl_FragCoord.xy / uScr;
          vec2 dz = vec2(mix(uBox.x, uBox.z, sp.x), mix(uBox.w, uBox.y, sp.y));   // design px
          c *= 1. - .85 * smoothstep(820., 700., dz.x) * smoothstep(900., 945., dz.y);
          fragColor = vec4(c, 1.);
        }`,
    });
    const outerPts = [[0, Y0], ...ys.map((y) => [R(y), y])];
    const innerPts = [[0, Y0 + WALL], ...ys.filter((y) => y > Y0 + WALL && y < Y1 - WALL).map((y) => [Ri(y), y])];
    const glassOuter = new THREE.Mesh(lathe(outerPts, 192), glassMat);
    const glassInner = new THREE.Mesh(lathe(innerPts, 192), glassMat);
    glassOuter.renderOrder = glassInner.renderOrder = 5;
    scene.add(glassOuter, glassInner);

    // ---- the "now" grain: a billboard star at the neck
    const nowMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      uniforms: { ...uni, uEmber: { value: ctx.color('accent') }, uSize: { value: 1.6 }, uK: { value: 1 } },
      vertexShader: `uniform float uSize; out vec2 vP; out vec2 vQ;
        void main(){ vQ = position.xy; vec4 mv = modelViewMatrix * vec4(0., 0., 0., 1.); vP = position.xy * uSize; mv.xy += vP; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uEmber; uniform float uPulse, uK; in vec2 vP; in vec2 vQ; out vec4 fragColor;
        void main(){
          float d = length(vP);
          float p = 1. + uPulse * .8;
          vec3 c = vec3(1., .97, .92) * 10. * exp(-pow(d / .011, 2.)) * (1. + uPulse * .5);
          c += mix(uEmber, vec3(1.), .35) * 1.6 * exp(-d / (.035 * p));
          c += uEmber * .3 * exp(-d / (.16 * p));
          c += mix(uEmber, vec3(1.), .5) * .9 * exp(-abs(vP.y) / .003) * exp(-abs(vP.x) / (.22 * p));
          c *= smoothstep(.5, .28, length(vQ));
          fragColor = vec4(c * uK, 1.);
        }`,
    });
    const nowGrain = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), nowMat);
    nowGrain.position.set(0, -0.015, 0);
    nowGrain.renderOrder = 10;
    nowGrain.frustumCulled = false;
    scene.add(nowGrain);

    // ---- camera path, keyed on beat progress (0 = neck, 1 = dune, 2 = up the column)
    const path = ctx.cameraPath([
      { t: 0, pos: [0, 0.02, 3.0], target: [0, 0, 0], fov: 35, stop: true },
      { t: 1, pos: [-2.0, -2.3, 10.6], target: [-2.0, -3.45, 0], fov: 38, stop: true },
      { t: 1.55, pos: [-3.6, -1.6, 14.0], target: [-3.6, 3.5, 0], fov: 48 },
      { t: 2, pos: [-4.6, -2.0, 18.0], target: [-4.6, 8.5, 0], fov: 56, stop: true },
    ]);
    const P = new THREE.Vector3(), T = new THREE.Vector3();

    // ------------------------------------------------------------ 2-D layer
    const ui = ctx.layer();
    const disp = { font: theme.display, weight: 300 };
    const tNow = ctx.text('Now.', { ...disp, size: 120, x: 120, y: 470 });
    const tHere = ctx.text('You are here.', { ...disp, size: 48, x: 125, y: 545, color: theme.accent });
    const tPast = ctx.text('THE PAST · 13.8 BILLION YEARS', { font: 'mono', size: 24, x: 120, y: 860, color: theme.muted, letterSpacing: 0.25 });
    const tFut = ctx.text('THE FUTURE', { font: 'mono', size: 24, x: 120, y: 160, color: theme.accent2, letterSpacing: 0.35 });
    const tLonger = ctx.text('is far, far longer.', { ...disp, size: 64, x: 120, y: 240 });
    ui.add(tNow.mesh, tHere.mesh, tPast.mesh, tFut.mesh, tLonger.mesh);

    // THE CHYRON (shared motif)
    const a2 = ctx.color('accent2', 'srgb');
    const ringMat = new THREE.MeshBasicMaterial({ color: a2, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthTest: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(12.25, 13.75, 96), ringMat);
    ring.position.set(100, 981, 0);
    const handMat = new THREE.MeshBasicMaterial({ color: a2, transparent: true, opacity: 1, side: THREE.DoubleSide, depthTest: false });
    const hand = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 10).translate(0, -5, 0), handMat);
    hand.position.set(100, 981, 0);
    const chyron = ctx.text('T + 13.8 BILLION YEARS · NOW', { font: 'mono', size: 24, x: 128, y: 990, color: theme.accent2, letterSpacing: 0.2, anchor: 'baseline' });
    ui.add(ring, hand, chyron.mesh);

    return {
      update(s) {
        const k1 = s.k(1, 0, 3.0, 'lin'), k2 = s.k(2, 0, 4.4, 'lin');
        const u = k1 + k2;

        // heartbeat: in sync with the thuds during beat 1, softer after
        const lt0 = s.lt(0);
        const beat0 = s.beat === 0;
        const hb = beat0 ? Math.exp(-((lt0 / 1.2) % 1) * 5) : 0.35 * Math.exp(-((s.t / 1.2) % 1) * 5);
        const n = Math.floor(lt0 / 1.2);
        s.cue('thud', beat0 && n >= 1 && lt0 < 7.3, { id: n, gain: 0.25 });

        // camera
        const o = path.at(u);
        const drift = 0.28 * clamp(s.lt(2), 0, 30) * k2; // the crane never quite stops: the future keeps going
        const yaw = Math.sin(s.t * 0.13) * 0.16 + (1 - s.enter) * 0.12;
        const cy = Math.cos(yaw), sy = Math.sin(yaw);
        const push = 1 + (1 - s.enter) * 0.25;
        P.set(o.pos[0], o.pos[1] + drift, o.pos[2] * push);
        T.set(o.target[0], o.target[1] + drift, o.target[2]);
        P.set(P.x * cy + P.z * sy, P.y, -P.x * sy + P.z * cy);
        T.set(T.x * cy + T.z * sy, T.y, -T.x * sy + T.z * cy);
        ctx.cams.setFov(cam, o.fov);
        rig.at(P).look(T).apply(s.t);
        nowGrain.quaternion.copy(cam.quaternion);

        uni.uT.value = s.t;
        uni.uCamY.value = cam.position.y;
        uni.uPulse.value = hb;
        uni.uPx.value = gfx.height / (2 * Math.tan((cam.fov * Math.PI) / 360));
        glassMat.uniforms.uScr.value.set(hdr.width, hdr.height);
        glassMat.uniforms.uBox.value.set(view.x0, view.y0, view.x1, view.y1);
        glassMat.uniforms.uBand.value = ((s.t * 0.45) % 14) - 6;
        nowMat.uniforms.uSize.value = lerp(1.2, 2.6, clamp(u));

        // text
        const out1 = 1 - s.k(1, 0, 0.6);
        tNow.show(s.k(0, 0.3, 1.5), { style: 'rise', by: 'char', stagger: 0.35 });
        tHere.show(s.k(0, 1.6, 2.8), { style: 'rise', by: 'word', stagger: 0.4 });
        tNow.opacity = tHere.opacity = out1;
        tPast.show(s.k(1, 0.9, 2.4), { style: 'fade', by: 'char', stagger: 0.6 });
        tPast.opacity = 1 - s.k(2, 0, 0.6);
        tFut.show(s.k(2, 0.6, 1.6), { style: 'fade', by: 'char', stagger: 0.6 });
        tLonger.show(s.k(2, 1.6, 3.2), { style: 'rise', by: 'word', stagger: 0.45 });

        // chyron
        const cf = s.enter * (1 - s.exit);
        const tt = Math.max(0, s.t);
        const step = Math.floor(tt) - 1 + ease.out3(Math.min(1, (tt % 1) / 0.12));
        hand.rotation.z = Math.max(0, step) * 6 * M.DEG;
        ringMat.opacity = 0.7 * cf;
        handMat.opacity = cf;
        chyron.show(s.k(0, 0, 0.25, 'out3'), { style: 'rise', by: 'all' });
        chyron.opacity = cf;
        s.cue('tick', s.k(0, 0, 0.05) > 0, { gain: 0.25, id: 'chyron-hourglass' });

        // sound
        s.cue('swish', s.k(1, 0.2, 0.25) > 0, { gain: 0.25 });
        s.cue('riser', s.k(2, 0, 0.05) > 0, { gain: 0.3, dur: 4 });
        s.amb('hum', 0.15);
      },
      render(target) {
        ctx.draw(scene, cam, hdr);
        ctx.post(hdr, target, { bloom: 1.0, threshold: 0.85, halation: 0.3, vignette: 0.55, grain: 0.035, saturation: 1.1 });
        ctx.draw(ui, view.cam, target, { clear: false });
      },
    };
  },
};
