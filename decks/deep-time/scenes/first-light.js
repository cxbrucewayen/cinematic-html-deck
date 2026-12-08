// Scene 2: first light. We are inside the glowing fog of the young universe;
// it drains and turns clear from the centre outward and reveals a vast 3-D
// cosmic web of dark gas filaments. A long darkness, a slow glide between the
// strands. Then the first star ignites in a knot ahead, a cascade of fifteen
// more follows along the strands, and the camera pushes into the nearest one
// (the next scene opens from it through a portal).
//
// Technique: the web is baked once into a 128^3 tileable 3-D texture on the GPU
// (warped periodic Voronoi: edges where three cells meet = filaments, four =
// knots, two = sheets; plus 4-octave ridged fbm for wispy detail). A 64-step
// emission/absorption raymarch at half resolution reads it (2 taps per step),
// lit by 16 star lights; star cores are crisp additive billboards at full
// resolution with the same camera. Star sites are found by reading the baked
// field back at candidate points (knots inside filaments, on screen).
export default {
  id: 'first-light',
  title: 'The fog clears',
  transition: { type: 'fade', dur: 1.4, sound: null },
  music: { mood: 'dream' },
  beats: [
    {
      dur: 3.4,
      hold: 3.4, // 2.0 + the 1.4 s fade, which runs on beat 0's clock
      notes: 'For 380,000 years the universe is a glowing fog. Then it cools enough to turn clear, and light can travel freely for the first time.',
    },
    { dur: 2.6, hold: 2.4, notes: 'And then, for millions of years, nothing shines. The dark ages.' },
    {
      dur: 4.0,
      hold: 2.4,
      notes: 'About a hundred to two hundred million years in, gravity pulls the gas together tightly enough to light the first stars.',
    },
    { dur: 3.0, hold: 1.4, notes: "Hard to picture. So let's squeeze all of it into something we know." },
  ],

  create(ctx) {
    const { THREE, M, view, theme, gfx, GLSL, ease } = ctx;
    const R = gfx.renderer;
    const VOX = 128; // voxels per side of the baked web
    const L = 9; // world units per tile of the web
    const NC = 5; // Voronoi cells per tile (one cell = 1.8 units)
    const FOV = 50;
    const NS = 16; // stars

    // ------------------------------------------------------------ bake the web
    const vol = new THREE.WebGL3DRenderTarget(VOX, VOX, VOX, {
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
      generateMipmaps: false,
    });
    vol.texture.wrapR = THREE.RepeatWrapping;
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const genMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      depthTest: false,
      depthWrite: false,
      uniforms: { uZ: { value: 0 } },
      vertexShader: `precision highp float; in vec3 position; out vec2 vUv;
        void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: `precision highp float; in vec2 vUv; out vec4 fragColor; uniform float uZ;
        ${GLSL.hash}
        const float N = ${NC.toFixed(1)};
        // periodic value noise: lattice of period P (so the tile wraps seamlessly)
        float ph(vec3 c, float P){ return hash13(mod(c, P) + 7.31); }
        float pn(vec3 p, float P){
          vec3 i = floor(p), f = fract(p); vec3 u = f * f * (3. - 2. * f);
          float a = mix(mix(ph(i, P), ph(i + vec3(1,0,0), P), u.x), mix(ph(i + vec3(0,1,0), P), ph(i + vec3(1,1,0), P), u.x), u.y);
          float b = mix(mix(ph(i + vec3(0,0,1), P), ph(i + vec3(1,0,1), P), u.x), mix(ph(i + vec3(0,1,1), P), ph(i + vec3(1,1,1), P), u.x), u.y);
          return mix(a, b, u.z); }
        float ridged(vec3 p){ float s = 0., a = .5, w = 0., P = 6.;
          for(int o = 0; o < 4; o++){ float n = pn(p * P + float(o) * 13., P); float r = 1. - abs(2. * n - 1.); s += a * r * r; w += a; a *= .5; P *= 2.; }
          return s / w; }
        vec4 vor(vec3 p){
          vec3 n = floor(p), f = fract(p); float d1 = 9., d2 = 9., d3 = 9., d4 = 9.;
          for(int k = -1; k <= 1; k++) for(int j = -1; j <= 1; j++) for(int i = -1; i <= 1; i++){
            vec3 g = vec3(float(i), float(j), float(k));
            vec3 o = .1 + .8 * hash33(mod(n + g, N) + 3.17);
            float d = length(g + o - f);
            if(d < d1){ d4 = d3; d3 = d2; d2 = d1; d1 = d; }
            else if(d < d2){ d4 = d3; d3 = d2; d2 = d; }
            else if(d < d3){ d4 = d3; d3 = d; }
            else if(d < d4){ d4 = d; } }
          return vec4(d1, d2, d3, d4); }
        void main(){
          vec3 p = vec3(vUv, uZ);
          vec3 w = vec3(pn(p * 3., 3.), pn(p * 3. + vec3(31., 0., 0.), 3.), pn(p * 3. + vec3(0., 57., 0.), 3.)) - .5;
          vec4 d = vor(p * N + w * .95);
          float x3 = d.z - d.x, x2 = d.y - d.x, x4 = d.w - d.x;
          float fil = exp(-x3 * x3 / .0049) + .18 * exp(-x3 * x3 / .025);
          float sheet = exp(-x2 * x2 / .0015);
          float knot = exp(-x4 * x4 / .02);
          float det = ridged(p + w * .04);
          fragColor = vec4(fil * .84, knot, sheet, det);
        }`,
    });
    const genMesh = new THREE.Mesh(tri, genMat);
    genMesh.frustumCulled = false;
    const genScene = new THREE.Scene();
    genScene.add(genMesh);
    const genCam = new THREE.Camera();
    for (let z = 0; z < VOX; z++) {
      genMat.uniforms.uZ.value = (z + 0.5) / VOX;
      R.setRenderTarget(vol, z);
      R.render(genScene, genCam);
    }
    R.setRenderTarget(null);
    genMat.dispose();

    // read the field back at a list of world points (tile coordinates)
    const probePass = ctx.pass(
      `uniform sampler2D uPts; uniform sampler3D uVol;
       void main(){ vec3 p = texelFetch(uPts, ivec2(gl_FragCoord.xy), 0).xyz; fragColor = texture(uVol, p / ${L.toFixed(1)}); }`,
      { uPts: null, uVol: vol.texture },
    );
    const PS = 64;
    function probe(pts) {
      const data = new Float32Array(PS * PS * 4);
      for (let i = 0; i < pts.length && i < PS * PS; i++) data.set([pts[i].x, pts[i].y, pts[i].z, 1], i * 4);
      const tex = new THREE.DataTexture(data, PS, PS, THREE.RGBAFormat, THREE.FloatType);
      tex.needsUpdate = true;
      const rt = new THREE.WebGLRenderTarget(PS, PS, { type: THREE.UnsignedByteType, depthBuffer: false });
      probePass.set({ uPts: tex }).render(rt);
      const buf = new Uint8Array(PS * PS * 4);
      R.readRenderTargetPixels(rt, 0, 0, PS, PS, buf);
      R.setRenderTarget(null);
      rt.dispose();
      tex.dispose();
      return buf;
    }

    // ------------------------------------------------------------ camera path
    // the glide: a gentle meander along -z, a pure function of distance g
    const pathAt = (g, out) => out.set(0.32 * Math.sin(g * 0.42 + 0.4), 0.18 * Math.sin(g * 0.31 + 1.3), -g);
    const G0 = 0.55, G1 = 1.7, G2 = 0.55; // glide per beat
    const CREEP = 0.14; // units / s of slow forward drift during holds
    const HOLDS = [2.0, 2.4, 2.4, 1.4];
    const DURS = [3.4, 2.6, 4.0, 3.0];

    // pick where in the tiled web the camera flies: the emptiest corridor
    const rr = ctx.rng(20);
    const tmp = new THREE.Vector3();
    let off = new THREE.Vector3();
    {
      const offs = [], pts = [];
      const NP = 120; // 24 stations along the path, each with 4 neighbours .25 off-axis
      const ring = [[0, 0], [0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]];
      for (let o = 0; o < 34; o++) {
        const ov = new THREE.Vector3(rr() * L, rr() * L, rr() * L);
        offs.push(ov);
        for (let i = 0; i < NP; i++) {
          const [dx, dy] = ring[i % 5];
          pts.push(pathAt((Math.floor(i / 5) / 23) * 4.2 - 0.3, new THREE.Vector3()).add(ov).add(new THREE.Vector3(dx, dy, 0)));
        }
      }
      const buf = probe(pts);
      let best = Infinity;
      for (let o = 0; o < offs.length; o++) {
        let mx = 0, sum = 0;
        for (let i = 0; i < NP; i++) {
          const k = (o * NP + i) * 4;
          const v = buf[k] / 255 + 1.5 * (buf[k] / 255) * (buf[k + 1] / 255) + 0.15 * (buf[k + 2] / 255);
          mx = Math.max(mx, v);
          sum += v;
        }
        const score = mx + sum / NP;
        if (score < best) { best = score; off = offs[o]; }
      }
    }

    // ------------------------------------------------------------ choose star sites
    const cam = ctx.camera({ fov: FOV, near: 0.03, far: 200 });
    const rig = ctx.rig(cam).sway(0.03, 0.2);
    const starPos = [], starAmp = [], starCol = [];
    {
      const g3 = G0 + G1 + G2 + 0.15;
      const B3 = pathAt(g3, new THREE.Vector3());
      const F3 = pathAt(g3 + 1.2, new THREE.Vector3()).sub(B3).normalize();
      cam.position.copy(B3);
      cam.lookAt(tmp.copy(B3).add(F3));
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();
      const tanV = Math.tan((FOV * Math.PI) / 360), tanH = tanV * (16 / 9);
      const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
      const cand = [];
      for (let i = 0; i < PS * PS; i++) {
        const d = 1.6 + 8 * rr() ** 1.2;
        const x = (rr() * 2 - 1) * 0.9, y = (rr() * 2 - 1) * 0.9;
        const p = B3.clone().addScaledVector(F3, d).addScaledVector(right, x * tanH * d).addScaledVector(up, y * tanV * d);
        cand.push({ p, d });
      }
      const buf = probe(cand.map((c) => c.p.clone().add(off)));
      const W = 1920, H = 1080;
      for (let i = 0; i < cand.length; i++) {
        const c = cand[i];
        const fil = buf[i * 4] / 255, knot = buf[i * 4 + 1] / 255;
        c.score = knot * fil + 0.25 * fil;
        const pr = c.p.clone().project(cam);
        c.sx = (pr.x * 0.5 + 0.5) * W;
        c.sy = (0.5 - pr.y * 0.5) * H;
      }
      cand.sort((a, b) => b.score - a.score);
      const okScreen = (c) =>
        c.sx > 110 && c.sx < W - 110 && c.sy > 110 && c.sy < H - 150 && !(c.sx < 1000 && c.sy < 300) && !(c.sx < 1000 && c.sy > 800);
      const picked = [];
      const far = (c, minW, minS) => picked.every((q) => q.p.distanceTo(c.p) > minW && Math.hypot(q.sx - c.sx, q.sy - c.sy) > minS);
      // the portal star: close, central, in a dense knot
      let portal = cand[0], pBest = Infinity;
      for (const c of cand) {
        if (c.d < 2.2 || c.d > 5 || c.score < 0.1) continue;
        const v = Math.hypot(c.sx - 960, c.sy - 540) - 400 * c.score;
        if (v < pBest) { pBest = v; portal = c; }
      }
      // star 0: the first light, ahead in a knot, off to one side of the portal star
      const first =
        cand.find((c) => c !== portal && okScreen(c) && c.d > 2.5 && c.d < 6.5 && Math.hypot(c.sx - 960, c.sy - 540) < 520 && Math.hypot(c.sx - portal.sx, c.sy - portal.sy) > 260) ||
        cand.find((c) => c !== portal && okScreen(c)) ||
        cand[1];
      picked.push(first, portal);
      for (const [minW, minS, minScore] of [[0.8, 90, 0.05], [0.5, 60, 0.03], [0.25, 30, 0]]) {
        for (const c of cand) {
          if (picked.length >= NS) break;
          if (picked.includes(c) || !okScreen(c) || c.score < minScore) continue;
          if (far(c, minW, minS)) picked.push(c);
        }
      }
      for (const c of cand) if (picked.length < NS && !picked.includes(c)) picked.push(c);
      // order: 0 first, then the cascade spreads out from it, the portal star last
      const rest = picked.slice(2).sort((a, b) => a.p.distanceTo(first.p) - b.p.distanceTo(first.p));
      const order = [first, ...rest.slice(0, NS - 2), portal];
      const cBlue = new THREE.Color(0.6, 0.76, 1.0), cWarm = new THREE.Color(1.0, 0.8, 0.6);
      order.forEach((c, j) => {
        starPos.push(c.p.clone());
        starAmp.push(j === NS - 1 ? 1.6 : j === 0 ? 1.3 : 0.55 + rr() * 0.6);
        starCol.push(j % 5 === 3 ? cWarm.clone() : cBlue.clone().lerp(cWarm, rr() * 0.2));
      });
    }
    // ignition times on beat 3's clock: star 0 at .2 s, then an accelerating cascade, the portal star at 3.4 s
    const IGN = starPos.map((_, j) => (j === 0 ? 0.2 : j === NS - 1 ? 3.4 : 0.9 + 2.3 * ((j - 1) / (NS - 3)) ** 1.25));
    const PING_DEG = [0, 2, 4, 5, 7, 9];

    // ------------------------------------------------------------ the raymarch
    const uSP = starPos.map((p) => p.clone());
    const uSL = starPos.map(() => new THREE.Vector4());
    const uSC = starCol.map((c) => new THREE.Vector3(c.r, c.g, c.b));
    const camPos = new THREE.Vector3();
    const lin = (n) => { const c = ctx.color(n); return new THREE.Vector3(c.r, c.g, c.b); };
    const march = ctx.pass(
      GLSL.hash + `
      uniform sampler3D uVol;
      uniform vec3 uCamPos, uOff; uniform mat4 uCamW, uInvP;
      uniform float uFog, uClear, uHot, uGlow, uRim, uSig, uFlowT, uAsp;
      uniform vec3 uEmber, uDeep, uCold, uHaze;
      uniform vec3 uSP[${NS}]; uniform vec4 uSL[${NS}]; uniform vec3 uSC[${NS}];
      const float IL = 1. / ${L.toFixed(1)};
      void main(){
        vec2 ndc = vUv * 2. - 1.;
        vec4 v = uInvP * vec4(ndc, 1., 1.); v.xyz /= v.w;
        vec3 rd = normalize((uCamW * vec4(v.xyz, 0.)).xyz);
        vec3 ro = uCamPos;
        vec2 sc = (vUv - .5) * vec2(uAsp, 1.);

        // the fog: thick, glowing, churning; it clears from the centre outward
        float ch1 = texture(uVol, vec3(sc * .32 + vec2(uFlowT * .011, 0.), uFlowT * .009)).a;
        float ch2 = texture(uVol, vec3(sc.yx * .21 + vec2(.5, uFlowT * -.008), .37 + uFlowT * .006)).a;
        float churn = (ch1 + ch2) * .5;
        float edge = length(sc) + (churn - .4) * .35;
        float front = uClear * 2.4 - 1.;
        float fpx = smoothstep(front - .1, front + .6, edge) * (1. - smoothstep(.9, 1., uClear)) * uFog;
        float fogS = 6. * fpx * fpx;
        vec3 fogC = mix(uDeep, uEmber, smoothstep(.2, .8, churn)) * uGlow * (.4 + 1.2 * churn * churn);

        float T = 1.; vec3 col = vec3(0.);
        float jit = hash12(gl_FragCoord.xy);
        float t = .03 + .055 * jit;
        for(int i = 0; i < 64; i++){
          float dt = .055 + .03 * t;
          vec3 p = ro + rd * t;
          vec3 wp = p + .05 * sin(p.zxy * .9 + uFlowT * vec3(.21, .17, .13));
          vec4 tx = texture(uVol, (wp + uOff) * IL);
          float big = texture(uVol, (wp.yzx + uOff * 1.7) * (.37 * IL)).a;
          float nf = smoothstep(.12, .9, t);
          float fil = tx.r * (.55 + .8 * tx.a) * (.15 + 1.8 * smoothstep(.3, .75, big)) * nf;
          float kn = tx.g * fil;
          float dens = fil + tx.b * tx.a * .03 * nf + kn * 2.;
          float sig = dens * uSig + fogS + .13;
          // cold rim glow: the edges of the strands glow, their cores absorb
          vec3 em = uCold * (uRim * (fil * fil + kn * 2.5));
          em += uEmber * (uHot * dens * 1.6);
          em += fogC * fogS;
          em += uHaze;
          // light of the first stars, scattered by the gas around them
          vec3 sl = vec3(0.);
          for(int j = 0; j < ${NS}; j++){
            vec4 S = uSL[j];
            if(S.x <= 0.) continue;
            vec3 d = p - uSP[j]; float d2 = dot(d, d);
            float l = S.x / (1. + 6. * d2 / S.y) * exp(-d2 / (S.y * 6.));
            float sh = S.w * exp(-pow(sqrt(d2) - S.z, 2.) * 30.);
            sl += (l + sh) * mix(uEmber, uSC[j], exp(-d2 * 2.5 / S.y));
          }
          em += sl * (dens * 1.5 + .003);
          float a = exp(-sig * dt);
          col += T * em * (1. - a) / sig;
          T *= a;
          t += dt;
          if(T < .01) break;
        }
        // what is left: the faintest afterglow behind everything
        vec3 bg = mix(vec3(.0012, .0008, .003), uEmber * .002, big_bg(rd));
        col += T * bg;
        fragColor = vec4(col, 1.);
      }`.replace('big_bg(rd)', 'texture(uVol, rd * .4 + .3).a'),
      {
        uVol: vol.texture,
        uCamPos: camPos,
        uOff: off,
        uCamW: cam.matrixWorld,
        uInvP: cam.projectionMatrixInverse,
        uFog: 1, uClear: 0, uHot: 1, uGlow: 1, uRim: 0.45, uSig: 1.4, uFlowT: 0, uAsp: 16 / 9,
        uEmber: lin('accent'),
        uDeep: new THREE.Vector3(0.22, 0.02, 0.012),
        uCold: new THREE.Vector3(0.5, 0.62, 0.66),
        uHaze: new THREE.Vector3(0.00012, 0.00016, 0.00028),
        uSP, uSL, uSC,
      },
    );
    const lo = ctx.target({ scale: 0.5, depth: false });
    const hdr = ctx.target({ depth: false });

    // upscale + a soft scrim behind the headline while the fog glows
    const upPass = ctx.pass(
      `uniform sampler2D tA; uniform vec2 uSc, uSr; uniform float uScrim;
       void main(){ vec2 e = .75 / vec2(textureSize(tA, 0));
         vec3 c = (texture(tA, vUv + vec2(e.x, e.y)).rgb + texture(tA, vUv + vec2(-e.x, e.y)).rgb + texture(tA, vUv + vec2(e.x, -e.y)).rgb + texture(tA, vUv - e).rgb) * .25;
         vec2 d = (vUv - uSc) / uSr; c *= 1. - uScrim * exp(-dot(d, d) * 1.6); fragColor = vec4(c, 1.); }`,
      { tA: lo, uSc: new THREE.Vector2(), uSr: new THREE.Vector2(), uScrim: 0 },
    );

    // ------------------------------------------------------------ star cores
    const quad = new THREE.PlaneGeometry(2, 2);
    const sgeo = new THREE.InstancedBufferGeometry();
    sgeo.index = quad.index;
    sgeo.setAttribute('position', quad.getAttribute('position'));
    sgeo.setAttribute('uv', quad.getAttribute('uv'));
    sgeo.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(starPos.flatMap((p) => [p.x, p.y, p.z])), 3));
    sgeo.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(starCol.flatMap((c) => [c.r, c.g, c.b])), 3));
    sgeo.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(starPos.map((_, i) => i)), 1));
    sgeo.instanceCount = NS;
    const sMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uI: { value: new Array(NS).fill(0) }, uPx: { value: 1000 }, uT: { value: 0 } },
      vertexShader: `
        in vec3 aPos, aCol; in float aI;
        uniform float uI[${NS}]; uniform float uPx, uT;
        out vec2 vQ; out vec3 vCol; out float vI;
        void main(){
          int i = int(aI + .5);
          vec4 mv = viewMatrix * vec4(aPos, 1.);
          float dist = max(.05, -mv.z);
          float sz = max(.26, 16. * dist / uPx);      // world half-size, at least 16 px
          float rot = .35 + aI * .7;
          vec2 c = vec2(cos(rot), sin(rot));
          vec2 o = mat2(c.x, c.y, -c.y, c.x) * position.xy;
          mv.xy += o * sz;
          gl_Position = projectionMatrix * mv;
          vQ = position.xy; vCol = aCol;
          // far stars are smaller than their minimum sprite: keep their energy constant
          vI = uI[i] * min(1., .26 / sz * 1.6) * (1. + .06 * sin(uT * 2.3 + aI * 4.1)) * mix(.3, 1., smoothstep(.4, 2.5, dist));
          if(uI[i] <= 0.) gl_Position = vec4(2., 2., 2., 1.);
        }`,
      fragmentShader: `
        in vec2 vQ; in vec3 vCol; in float vI; out vec4 fragColor;
        void main(){
          float r2 = dot(vQ, vQ);
          float core = exp(-r2 * 90.) * 2.4 + exp(-r2 * 16.) * .3 + exp(-r2 * 4.5) * .05;
          float g = exp(-abs(vQ.y) * 70.) * pow(max(0., 1. - abs(vQ.x)), 3.) + exp(-abs(vQ.x) * 70.) * pow(max(0., 1. - abs(vQ.y)), 3.);
          float a = (core + g * .45) * (1. - smoothstep(.85, 1., sqrt(r2)));
          vec3 c = mix(vCol, vec3(1.), exp(-r2 * 90.) * .6);
          fragColor = vec4(c * a * vI, 1.);
        }`,
    });
    const sMesh = new THREE.Mesh(sgeo, sMat);
    sMesh.frustumCulled = false;
    const starScene = new THREE.Scene();
    starScene.add(sMesh);

    // ------------------------------------------------------------ 2-D layer
    const ui = ctx.layer();
    const head = { font: theme.display, weight: 300 };
    const t1 = ctx.text('The fog clears', { ...head, size: 64, x: 120, y: 170 });
    const t2 = ctx.text('Then, a long darkness.', { ...head, size: 52, x: 120, y: 170, color: theme.muted });
    const t3 = ctx.text('The first stars', { ...head, size: 64, x: 120, y: 170 });
    ui.add(t1.mesh, t2.mesh, t3.mesh);

    // THE CHYRON (deck-wide motif)
    const chyCol = ctx.color('accent2', 'srgb');
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(12.25, 13.75, 72),
      new THREE.MeshBasicMaterial({ color: chyCol, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthTest: false, depthWrite: false }),
    );
    ring.position.set(100, 981, 0);
    const hand = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 10).translate(0, -5, 0),
      new THREE.MeshBasicMaterial({ color: chyCol, transparent: true, opacity: 1, side: THREE.DoubleSide, depthTest: false, depthWrite: false }),
    );
    hand.position.set(100, 981, 0);
    const CHY = [
      { s: 'T + 3 MINUTES', b: -1, at: 0 }, // where the last scene left the clock
      { s: 'T + 380,000 YEARS', b: 0, at: 1.2 },
      { s: 'T + 1 MILLION YEARS', b: 1, at: 0.1 },
      { s: 'T + 10 MILLION YEARS', b: 1, at: 0.95 },
      { s: 'T + 50 MILLION YEARS', b: 1, at: 1.8 },
      { s: 'T + 100–200 MILLION YEARS', b: 2, at: 0.2 },
    ];
    const chy = ctx.text(CHY[0].s, { font: 'mono', size: 24, letterSpacing: 0.2, color: theme.accent2, x: 128, y: 990, anchor: 'baseline' });
    let chyShown = 0;
    ui.add(ring, hand, chy.mesh);

    // ------------------------------------------------------------ per frame
    const B = new THREE.Vector3(), Bf = new THREE.Vector3(), look = new THREE.Vector3(), pos = new THREE.Vector3(), v3 = new THREE.Vector3();
    const portalStar = starPos[NS - 1];
    const sv = new THREE.Vector3();

    return {
      update(s) {
        // ---- the clearing
        const clear = s.k(0, 0.4, 3.2, 'io3');
        march.set({
          uFog: 1,
          uClear: clear,
          uHot: (1 - s.k(0, 0.4, 3.0, 'io2')) * 0.9,
          uGlow: 0.75 - 0.45 * clear,
          uRim: 0.2 - 0.09 * s.k(1, 0, 2.6, 'io2'),
          uFlowT: s.t,
          uAsp: view.aspect,
        });

        // ---- camera: a slow glide along the corridor, then a push into the portal star
        let creep = 0;
        for (let i = 0; i < 4; i++) creep += CREEP * M.clamp(s.lt(i) - DURS[i], 0, HOLDS[i] + 2);
        const g = G0 * s.k(0, 0.2, 3.4, 'io2') + G1 * s.k(1, 0, 2.6, 'ioSine') + G2 * s.k(2, 0, 4.0, 'io2') + creep;
        pathAt(g, B);
        pathAt(g + 1.2, Bf).sub(B).normalize();
        look.copy(B).addScaledVector(Bf, 3);
        look.x += Math.sin(s.t * 0.13) * 0.14;
        look.y += Math.sin(s.t * 0.09 + 1) * 0.08;
        const pp = s.k(3, 0, 3.0, 'io3');
        const aim = s.k(3, 0, 1.9, 'io2');
        if (pp > 0 || aim > 0 || s.exit > 0) {
          const D0 = B.distanceTo(portalStar);
          const dist = M.logLerp(D0, 0.75, pp) * (1 - 0.45 * s.exit);
          pos.copy(B).sub(portalStar).normalize().multiplyScalar(dist).add(portalStar);
          look.lerp(portalStar, Math.min(1, aim + s.exit));
        } else pos.copy(B);
        rig.sway(0.03 * (1 - 0.8 * pp), 0.2).at(pos).look(look).apply(s.t);
        cam.updateMatrixWorld();
        camPos.copy(cam.position);

        // ---- stars
        const uI = sMat.uniforms.uI.value;
        for (let j = 0; j < NS; j++) {
          const x = s.k(2, IGN[j], IGN[j] + 0.6, 'lin');
          const ign = ease.out3(x);
          const flash = x > 0 ? Math.min(1, x * 14) * Math.exp(-x * 5) : 0;
          const a = starAmp[j];
          const near = j === NS - 1 ? 1 - 0.75 * pp : 1;
          uSL[j].set((ign * a * 2.2 + flash * 3) * near, (0.02 + 0.2 * ign * a) * near, ign * 1.4, flash * 0.6 * a);
          uI[j] = x > 0 ? (10 * ign + 18 * flash) * a : 0;
        }
        sMat.uniforms.uPx.value = gfx.height / (2 * Math.tan((cam.fov * Math.PI) / 360));
        sMat.uniforms.uT.value = s.t;

        // ---- text
        t1.show(s.k(0, 0.7, 2.3), { style: 'rise', by: 'word', stagger: 0.35 });
        t1.opacity = 1 - s.k(1, 0, 0.7);
        t2.show(s.k(1, 0.5, 1.9), { style: 'rise', by: 'word', stagger: 0.4 });
        t2.opacity = 1 - s.k(2, 0, 0.5);
        t3.show(s.k(2, 0.4, 1.8), { style: 'rise', by: 'word', stagger: 0.35 });
        t3.opacity = 1 - s.k(3, 0, 0.8);
        // scrim behind the headline while the fog still glows there
        const [ux, uy] = view.toUv(470, 170);
        upPass.u.uSc.value.set(ux, uy);
        upPass.u.uSr.value.set(620 / view.w, 150 / view.h);
        upPass.u.uScrim.value = 0.5 * (1 - s.k(0, 2.0, 3.4, 'io2'));

        // ---- chyron
        let ci = 0;
        for (let i = 1; i < CHY.length; i++) if (s.lt(CHY[i].b) >= CHY[i].at) ci = i;
        if (ci !== chyShown) { chy.set(CHY[ci].s); chyShown = ci; }
        const c = CHY[ci];
        const cp = c.b < 0 ? 1 : s.k(c.b, c.at, c.at + 0.25, 'out2');
        const vis = s.enter * (1 - s.exit);
        chy.opacity = cp * vis;
        chy.y = 990 + (1 - cp) * 10;
        ring.material.opacity = 0.7 * vis;
        hand.material.opacity = vis;
        const st = Math.floor(s.t), fr = s.t - st;
        hand.rotation.z = (st - 1 + ease.out3(Math.min(1, fr / 0.12))) * 6 * M.DEG;
        for (let i = 1; i < CHY.length; i++) s.cue('tick', s.lt(CHY[i].b) >= CHY[i].at, { id: 'chy' + i, gain: 0.25 });

        // ---- sound
        s.amb('drone', 0.3);
        s.cue('air', s.k(0, 0.3, 0.35) > 0, { gain: 0.3, dur: 3 });
        for (let j = 0; j < 6; j++) {
          sv.copy(starPos[j]).project(cam);
          s.cue('ping', s.lt(2) >= IGN[j], { id: 'star' + j, degree: PING_DEG[j], gain: 0.3, pan: M.clamp(sv.x * 0.8, -0.8, 0.8) });
        }
        s.cue('riser', s.k(3, 0.3, 0.35) > 0, { gain: 0.3, dur: 2.6 });
      },

      render(target, s) {
        const expo = 1.2 * (1 - 0.4 * s.k(3, 0, 3.0, 'io3'));
        march.render(lo);
        upPass.render(hdr);
        ctx.draw(starScene, cam, hdr, { clear: false });
        ctx.post(hdr, target, { bloom: 1.0, threshold: 0.8, vignette: 0.45, grain: 0.035, exposure: expo });
        ctx.draw(ui, view.cam, target, { clear: false });
      },

      portal() {
        v3.copy(portalStar).project(cam);
        const [x, y] = view.fromClip(v3.x, v3.y);
        const h = 75;
        return [[x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h]];
      },
    };
  },
};
