// Scene 2: light-speed. The Earth and the Moon at true scale (1 unit = one
// Earth diameter). A gold photon leaves the Moon and reaches the Earth in
// exactly 1.3 s of real time; then a log-scale pull-back shrinks both to a dot,
// the Sun blooms in at the far left and a second photon crosses to the Earth
// while a (sped up) stopwatch runs to 8:20.
// Layers: faint 2-D star field -> 3-D bodies (MSAA HDR) -> additive 2-D glows
// (photon, trail, Sun corona, markers) in the same HDR target -> post -> text.
export default {
  id: 'light-speed',
  title: 'Fast, but not instant',
  transition: { type: 'zoom', dur: 1.0 },
  music: { mood: 'bright' },
  beats: [
    { dur: 1.8, notes: 'Light is the fastest thing there is: about 300,000 kilometres every second. Here are the Earth and the Moon, drawn to scale. The Moon is about 30 Earths away.' },
    { dur: 1.3, notes: 'Light from the Moon takes about 1.3 seconds to reach us. So the Moon you see is the Moon of 1.3 seconds ago.' },
    { dur: 3.6, notes: 'The Sun is 150 million kilometres away. Its light takes about 8 minutes and 20 seconds. If the Sun switched off right now, we would not know for more than eight minutes.' },
  ],
  create(ctx) {
    const { THREE, view, theme, M, gfx } = ctx;
    const { lerp, clamp, logLerp, ease } = M;

    // ---------------------------------------------------------------- units
    const EARTH = new THREE.Vector3(0, 0, 0), R_E = 0.5;
    const MOON = new THREE.Vector3(30, 0, 0), R_M = 0.135;
    const SUN = new THREE.Vector3(-11740, 0, 0), R_S = 54.6;
    // photon paths: surface to surface
    const MOON0 = new THREE.Vector3(30 - R_M, 0, 0), EARTH0 = new THREE.Vector3(R_E, 0, 0);
    const SUN1 = new THREE.Vector3(-11740 + R_S, 0, 0), EARTH1 = new THREE.Vector3(-R_E, 0, 0);
    const BG = ctx.color('bg');
    const D0 = 44, D1 = 16200; // camera distances: Earth-Moon framing, Earth-Sun framing
    const MID0 = 15, MID1 = -5870; // camera target x for those distances
    const LIFT = 1.2 / 44; // target y per unit distance: bodies sit a little below centre

    // ---------------------------------------------------------------- 3-D world
    const scene = new THREE.Scene();
    const cam = ctx.camera({ fov: 30, near: 0.2, far: 30000 });
    const rig = ctx.rig(cam);
    const L = new THREE.Vector3(-1, 0.06, 0.32).normalize(); // towards the Sun (far left, a touch toward us)

    const sunLight = new THREE.DirectionalLight(0xfff4e6, 3.2);
    sunLight.position.copy(L).multiplyScalar(100);
    scene.add(sunLight, sunLight.target);
    scene.add(new THREE.HemisphereLight(0x8fa8d8, 0x000000, 0.025));

    // Earth: one small shader (oceans, noise continents, ice, clouds, terminator, rim)
    const earthMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: {
        uL: { value: L }, uRim: { value: ctx.color('accent2').multiplyScalar(1.6) },
        uFade: { value: 0 }, uFlash: { value: 0 }, uT: { value: 0 },
      },
      vertexShader: `
        out vec3 vP; out vec3 vN; out vec3 vW;
        void main(){
          vP = position;
          vN = normalize(mat3(modelMatrix) * normal);
          vec4 w = modelMatrix * vec4(position, 1.);
          vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: ctx.GLSL.noise + `
        uniform vec3 uL, uRim; uniform float uFade, uFlash, uT;
        in vec3 vP; in vec3 vN; in vec3 vW;
        out vec4 fragColor;
        void main(){
          vec3 N = normalize(vN), V = normalize(cameraPosition - vW), p = normalize(vP);
          float c = fbm(p * 1.9 + vec3(3.1, 1.7, .4)) + .12 * (fbm(p * 7.) - .5);
          float land = smoothstep(.535, .56, c);
          float veg = fbm(p * 4.3 + 9.);
          vec3 ocean = mix(vec3(.004, .018, .07), vec3(.01, .05, .14), smoothstep(.3, .55, c));
          vec3 ground = mix(vec3(.035, .07, .02), vec3(.16, .1, .045), smoothstep(.4, .65, veg));
          vec3 alb = mix(ocean, ground, land);
          alb = mix(alb, vec3(.75, .8, .85), smoothstep(.8, .86, abs(p.y) + .05 * fbm(p * 6.)));
          float cl = smoothstep(.56, .78, fbm(p * 3.2 + vec3(uT * .01, 0., 0.)) * .7 + fbm(p * 9.) * .3 + .08);
          alb = mix(alb, vec3(.82), cl * .85);
          float ndl = dot(N, uL);
          float day = smoothstep(-.06, .3, ndl);
          vec3 col = alb * day * 2.4;
          col += vec3(1., .92, .8) * pow(max(dot(reflect(-uL, N), V), 0.), 36.) * (1. - land) * (1. - cl) * day * 1.4;
          float f = pow(1. - max(dot(N, V), 0.), 2.4);
          col += uRim * f * (smoothstep(-.35, .35, ndl) * 1.4 + .04);
          col += uRim * uFlash * (f * 2.5 + .25);
          fragColor = vec4(col * uFade, 1.);
        }`,
    });
    const earth = new THREE.Mesh(new THREE.SphereGeometry(R_E, 96, 64), earthMat);
    const earthTilt = new THREE.Group();
    earthTilt.rotation.z = 0.41;
    earthTilt.add(earth);
    scene.add(earthTilt);

    // thin atmosphere shell, back faces, additive
    const atmoMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
      uniforms: { uL: { value: L }, uC: { value: ctx.color('accent2') }, uFade: { value: 0 } },
      vertexShader: `
        out vec3 vN; out vec3 vW;
        void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
        uniform vec3 uL, uC; uniform float uFade;
        in vec3 vN; in vec3 vW; out vec4 fragColor;
        void main(){
          vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
          float e = pow(clamp(1. + dot(N, V) * 1.0, 0., 1.), 3.);
          float lit = smoothstep(-.4, .5, dot(N, uL));
          fragColor = vec4(uC * e * (lit * 1.2 + .03) * uFade, 1.);
        }`,
    });
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(R_E * 1.07, 64, 48), atmoMat);
    scene.add(atmo);

    // Moon: grey, rough, with a procedural crater / maria map used for colour and bump
    const mc = document.createElement('canvas');
    mc.width = 512; mc.height = 256;
    {
      const g = mc.getContext('2d');
      const r = M.rng(11);
      g.fillStyle = '#9c9a96'; g.fillRect(0, 0, 512, 256);
      for (let i = 0; i < 14; i++) { // maria: big soft dark patches
        const x = r() * 512, y = 50 + r() * 156, rad = 20 + r() * 55;
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, 'rgba(40,40,44,0.55)'); gr.addColorStop(1, 'rgba(40,40,44,0)');
        g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      for (let i = 0; i < 260; i++) { // craters: dark floor, bright rim
        const x = r() * 512, y = r() * 256, rad = 1.5 + r() ** 3 * 16;
        g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fillStyle = 'rgba(55,55,58,0.35)'; g.fill();
        g.lineWidth = Math.max(1, rad * 0.25); g.strokeStyle = 'rgba(215,212,205,0.35)'; g.stroke();
      }
    }
    const moonTex = new THREE.CanvasTexture(mc);
    moonTex.colorSpace = THREE.SRGBColorSpace;
    const moonBump = new THREE.CanvasTexture(mc);
    const moonMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: moonTex, bumpMap: moonBump, bumpScale: 2, roughness: 1, metalness: 0, transparent: true, opacity: 0 });
    const moon = new THREE.Mesh(new THREE.SphereGeometry(R_M, 64, 48), moonMat);
    moon.position.copy(MOON);
    scene.add(moon);

    // Sun: a true-scale disc, very bright (HDR) so it blooms
    const sunCol = new THREE.Color(1, 0.86, 0.62);
    const sunMat = new THREE.MeshBasicMaterial({ color: sunCol.clone().multiplyScalar(40) });
    const sun = new THREE.Mesh(new THREE.SphereGeometry(R_S, 48, 32), sunMat);
    sun.position.copy(SUN);
    scene.add(sun);

    const hdr = ctx.target({ samples: 4 });

    // ---------------------------------------------------------------- 2-D star field (static: stars are infinitely far)
    const starLayer = ctx.layer();
    let starMat;
    {
      const N = 520, r = M.rng(5);
      const pos = new Float32Array(N * 3), size = new Float32Array(N), col = new Float32Array(N * 3), ph = new Float32Array(N);
      const warm = ctx.color('accent'), cool = ctx.color('accent2');
      for (let i = 0; i < N; i++) {
        pos.set([-700 + r() * 3320, -620 + r() * 2320, 0], i * 3);
        const b = r() ** 4;
        size[i] = 1.4 + b * 2.6;
        const c = new THREE.Color(1, 1, 1).lerp(r() < 0.5 ? warm : cool, 0.35 + r() * 0.4).multiplyScalar(0.09 + b * 0.7);
        col.set([c.r, c.g, c.b], i * 3);
        ph[i] = r() * 100;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
      g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
      g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
      starMat = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
        uniforms: { uPx: { value: 1 }, uT: { value: 0 }, uA: { value: 0 } },
        vertexShader: `
          in float aSize; in vec3 aCol; in float aPh;
          uniform float uPx, uT, uA;
          out vec3 vC;
          void main(){
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
            gl_PointSize = max(1., aSize * uPx);
            vC = aCol * uA * (.8 + .2 * sin(uT * (1. + fract(aPh) * 2.) + aPh));
          }`,
        fragmentShader: `
          in vec3 vC; out vec4 fragColor;
          void main(){ vec2 d = gl_PointCoord - .5; float a = exp(-dot(d, d) * 14.); fragColor = vec4(vC * a, 1.); }`,
      });
      const pts = new THREE.Points(g, starMat);
      pts.frustumCulled = false;
      starLayer.add(pts);
    }

    // ---------------------------------------------------------------- additive glows (design px, drawn into the HDR target)
    const glowLayer = ctx.layer();
    const quad = new THREE.PlaneGeometry(1, 1);
    const vtx = `out vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
    const glowFrag = {
      // soft point: a tight core plus a wide halo
      glow: `uniform vec3 uC; uniform float uI, uCore, uHalo; in vec2 vUv; out vec4 fragColor;
        void main(){ float d = length(vUv - .5) * 2.;
          float a = exp(-pow(d / uCore, 2.)) + uHalo * exp(-d * 7.);
          fragColor = vec4(uC * uI * a * smoothstep(1., .6, d), 1.); }`,
      // thin ring of radius uR (uv units), line width uW
      ring: `uniform vec3 uC; uniform float uI, uR, uW; in vec2 vUv; out vec4 fragColor;
        void main(){ float d = length(vUv - .5) * 2.;
          float a = exp(-pow((d - uR) / uW, 2.));
          fragColor = vec4(uC * uI * a, 1.); }`,
      // tapering trail: x = 0 tail, 1 head
      trail: `uniform vec3 uC; uniform float uI; in vec2 vUv; out vec4 fragColor;
        void main(){ float x = vUv.x, y = abs(vUv.y - .5) * 2.;
          float w = mix(.08, 1., x * x);
          float a = smoothstep(w, w * .1, y) * pow(x, 2.2);
          fragColor = vec4(uC * uI * a, 1.); }`,
    };
    const sprite = (kind, color, u = {}) => {
      const uniforms = { uC: { value: color }, uI: { value: 1 } };
      for (const k in u) uniforms[k] = { value: u[k] };
      const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, depthTest: false,
        blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms, vertexShader: vtx, fragmentShader: glowFrag[kind],
      }));
      m.frustumCulled = false;
      glowLayer.add(m);
      return m;
    };
    const gold = ctx.color('accent');
    const photonCol = new THREE.Color(1, 0.8, 0.45);
    const sunGlow = sprite('glow', new THREE.Color(1, 0.72, 0.38), { uCore: 0.06, uHalo: 0.35 });
    const earthDot = sprite('glow', ctx.color('accent2').multiplyScalar(1.2), { uCore: 0.25, uHalo: 0.25 });
    const earthRing = sprite('ring', ctx.color(theme.ink).multiplyScalar(0.55), { uR: 0.8, uW: 0.04 });
    const moonRing = sprite('ring', ctx.color(theme.ink).multiplyScalar(0.45), { uR: 0.8, uW: 0.04 });
    const flash = sprite('glow', ctx.color('accent2').lerp(new THREE.Color(1, 1, 1), 0.4), { uCore: 0.12, uHalo: 0.6 });
    const mkPhoton = () => ({
      trail: sprite('trail', photonCol.clone()),
      head: sprite('glow', photonCol.clone().lerp(new THREE.Color(1, 1, 1), 0.3), { uCore: 0.05, uHalo: 0.18 }),
    });
    const ph1 = mkPhoton(), ph2 = mkPhoton();

    // ---------------------------------------------------------------- text
    const ui = ctx.layer();
    const head = ctx.text('Light is fast. Not instant.', { font: theme.display, size: 64, x: 120, y: 150 });
    const speed = ctx.text('300,000 km every second', { font: 'mono', size: 30, x: 120, y: 210, color: theme.muted, letterSpacing: 0.08 });
    const watch = ctx.text('0.0 s', { font: 'mono', size: 56, x: 1800, y: 160, align: 'right', color: theme.accent });
    const sped = ctx.text('sped up', { font: 'mono', size: 26, x: 1800, y: 208, align: 'right', color: theme.muted, letterSpacing: 0.2 });
    const moonLbl = ctx.text('MOON · 1.3 SECONDS', { font: 'mono', size: 30, color: theme.ink, letterSpacing: 0.2, align: 'center' });
    const sunLbl = ctx.text('SUN · 8 MINUTES 20 SECONDS', { font: 'mono', size: 30, color: theme.accent, letterSpacing: 0.2, align: 'center' });
    const earthLbl = ctx.text('EARTH', { font: 'mono', size: 28, color: theme.muted, letterSpacing: 0.25, align: 'center' });
    ui.add(head.mesh, speed.mesh, watch.mesh, sped.mesh, moonLbl.mesh, sunLbl.mesh, earthLbl.mesh);
    let watchStr = '0.0 s';

    // ---------------------------------------------------------------- helpers (no allocation per frame)
    const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), camUp = new THREE.Vector3();
    const P = new THREE.Vector3(), Q = new THREE.Vector3();
    const tgt = new THREE.Vector3();
    const out = [0, 0, 0], out2 = [0, 0, 0];
    const proj = (p, o) => {
      tmp.copy(p).project(cam);
      const [x, y] = view.fromClip(tmp.x, tmp.y);
      o[0] = x; o[1] = y; o[2] = tmp.z;
      return o;
    };
    // projected radius (design px) of a sphere of radius r at p
    const projR = (p, r) => {
      proj(p, out2);
      const x0 = out2[0], y0 = out2[1];
      tmp2.copy(p).addScaledVector(camUp, r);
      proj(tmp2, out2);
      return Math.hypot(out2[0] - x0, out2[1] - y0);
    };
    const place = (m, x, y, w, h = w, rot = 0) => { m.position.set(x, y, 0); m.scale.set(w, h, 1); m.rotation.z = rot; };
    // a photon from A to B at progress u (0..1); fade = overall visibility
    const photon = (ph, A, B, u, vis, trailPx, headPx, inten) => {
      const on = vis > 0.001;
      ph.trail.visible = ph.head.visible = on;
      if (!on) return;
      P.lerpVectors(A, B, u);
      proj(P, out);
      const hx = out[0], hy = out[1];
      Q.lerpVectors(A, B, Math.max(0, u - 0.02));
      proj(Q, out);
      let dx = hx - out[0], dy = hy - out[1];
      const dl = Math.hypot(dx, dy) || 1;
      dx /= dl; dy /= dl;
      const len = trailPx * Math.min(1, u * 8 + 0.15);
      place(ph.trail, hx - dx * len * 0.5, hy - dy * len * 0.5, len, 14, Math.atan2(dy, dx));
      ph.trail.material.uniforms.uI.value = inten * 0.35 * vis;
      place(ph.head, hx, hy, headPx);
      ph.head.material.uniforms.uI.value = inten * vis;
    };
    const fmtMS = (sec) => {
      const m = Math.floor(sec / 60), ss = Math.floor(sec % 60);
      return `${m}:${String(ss).padStart(2, '0')}`;
    };

    return {
      update(s) {
        // ---- timing
        const fadeUp = s.k(0, 0, 1.6, 'out3');
        const p1 = s.k(1, 0, 1.3, 'lin'); // the Moon photon: exactly 1.3 s, constant speed (on purpose)
        const arrive1 = s.k(1, 1.3, 1.31, 'lin');
        const pull = s.k(2, 0, 1.9, 'io3'); // log pull-back
        const p2 = s.k(2, 1.75, 3.05, 'lin'); // the Sun photon (sped up)
        const arrive2 = s.k(2, 3.05, 3.06, 'lin');

        // ---- camera: side view; distance on a log scale, target slides with it
        const d = logLerp(D0, D1, pull) * (1 + (1 - s.enter) * 1.6);
        const f = clamp((d - D0) / (D1 - D0));
        const dr = M.noise1(s.t * 0.15 + 3) - 0.5, du = M.noise1(s.t * 0.13 + 17) - 0.5;
        tgt.set(lerp(MID0, MID1, f) + dr * d * 0.012, d * LIFT + du * d * 0.01, 0);
        rig.orbit({ target: tgt, radius: d, yaw: lerp(-0.2, 0, ease.io2(Math.min(1, pull * 1.4))) + dr * 0.02, pitch: 0.035 + du * 0.015 }).apply(s.t);
        cam.near = d * 0.004;
        cam.far = d * 2 + 14000;
        cam.updateProjectionMatrix();
        cam.updateMatrixWorld();
        camUp.setFromMatrixColumn(cam.matrixWorld, 1).normalize();

        // ---- bodies
        earth.rotation.y = 1.9 + s.t * 0.06;
        earthMat.uniforms.uT.value = s.t;
        earthMat.uniforms.uFade.value = fadeUp;
        atmoMat.uniforms.uFade.value = fadeUp;
        moonMat.opacity = fadeUp;
        moon.visible = fadeUp > 0.001;
        const fl1 = arrive1 * (1 - s.k(1, 1.3, 2.0, 'out2')) * (1 - s.k(2, 0, 0.3));
        const fl2 = arrive2 * (1 - s.k(2, 3.05, 3.6, 'out2'));
        earthMat.uniforms.uFlash.value = fl1 * 1.5 + fl2 * 1.5;

        // ---- screen positions
        const eR = projR(EARTH, R_E);
        proj(EARTH, out); const ex = out[0], ey = out[1];
        const mR = projR(MOON, R_M);
        proj(MOON, out); const mx = out[0], my = out[1];
        const sR = projR(SUN, R_S);
        proj(SUN, out); const sx = out[0], sy = out[1], sz = out[2];

        // Earth becomes a dot: a small blue glow that keeps it visible, then a ring marker
        const small = clamp(1 - (eR - 2) / 10);
        place(earthDot, ex, ey, 34);
        earthDot.material.uniforms.uI.value = (0.25 + small * 1.4) * fadeUp;
        const ringIn = s.k(2, 0.8, 1.5, 'out3');
        place(earthRing, ex, ey, 48 * lerp(1.6, 1, ringIn));
        earthRing.material.uniforms.uI.value = ringIn;
        earthRing.visible = ringIn > 0.001;

        // a thin marker ring so the small true-scale Moon is easy to find; gone on the pull-back
        const mIn = s.k(0, 0.8, 1.6, 'out3') * (1 - s.k(2, 0, 0.4));
        place(moonRing, mx, my, Math.max(mR * 2, 8) + 34 * lerp(1.5, 1, mIn));
        moonRing.material.uniforms.uI.value = mIn;
        moonRing.visible = mIn > 0.001;

        // arrival flash at the Earth
        const fl = fl1 * 0.6 + fl2;
        place(flash, ex, ey, 60 + fl2 * 120);
        flash.material.uniforms.uI.value = fl * 3;
        flash.visible = fl > 0.002;

        // Sun corona: grows as the Sun comes into view
        const sunIn = s.k(2, 1.0, 2.0, 'out2');
        const sunOn = sz < 1 && sx > view.x0 - 600;
        sunGlow.visible = sunOn && sunIn > 0.001;
        place(sunGlow, sx, sy, Math.max(sR * 10, 300));
        sunGlow.material.uniforms.uI.value = sunIn * 2.6 * (1 + 0.04 * Math.sin(s.t * 1.7));

        // photons
        const vis1 = clamp(p1 * 40) * (1 - arrive1);
        photon(ph1, MOON0, EARTH0, p1, vis1, 150, 70, 14);
        const vis2 = clamp(p2 * 40) * (1 - arrive2);
        photon(ph2, SUN1, EARTH1, p2, vis2, 260, 80, 16);

        // stars: up with the scene, a hair dimmer while the Sun is out
        starMat.uniforms.uA.value = fadeUp * (1 - 0.25 * sunIn);
        starMat.uniforms.uT.value = s.t;
        starMat.uniforms.uPx.value = gfx.height / view.h;

        // ---- text
        const inA = s.k(0, 0.15, 1.3);
        head.show(inA, { style: 'rise', by: 'word', stagger: 0.4 });
        speed.show(s.k(0, 0.6, 1.6), { style: 'rise', by: 'all' });

        let str;
        if (s.on(2)) str = fmtMS(500 * p2);
        else str = `${(1.3 * p1).toFixed(1)} s`;
        if (str !== watchStr) { watchStr = str; watch.set(str); }
        watch.opacity = s.on(2) ? s.k(2, 0.05, 0.5) : s.k(0, 0.9, 1.7);
        sped.show(s.k(2, 0.3, 0.9), { style: 'fade', by: 'all' });

        const lblOut = 1 - s.k(2, 0, 0.5);
        moonLbl.x = mx; moonLbl.y = my + Math.max(mR, 6) + 46;
        moonLbl.show(s.k(1, 1.3, 2.0, 'lin') * lblOut, { style: 'type' });
        earthLbl.x = ex; earthLbl.y = ey + lerp(Math.max(eR, 8) + 44, 50, ringIn);
        earthLbl.show(s.k(0, 0.6, 1.6) , { style: 'fade', by: 'all' });

        const sw = sunLbl.width;
        sunLbl.x = clamp(sx, 110 + sw / 2, 1810 - sw / 2);
        sunLbl.y = sy + Math.max(sR, 10) + 70;
        sunLbl.show(s.k(2, 1.8, 2.5), { style: 'rise', by: 'word', stagger: 0.4 });

        // ---- sound
        s.amb('hum', 0.25);
        s.amb('speed', 0.5 * M.window4(s.lt(2), 0, 0.3, 1.5, 2.2) * (s.on(2) ? 1 : 0));
        s.cue('ping', arrive1 > 0, { gain: 0.5, degree: 4 });
        s.cue('whoosh', s.k(2, 0, 0.05) > 0, { gain: 0.5, dur: 1.9 });
        s.cue('bell', arrive2 > 0, { gain: 0.55, degree: 0 });
      },
      render(target) {
        ctx.draw(starLayer, view.cam, hdr, { color: BG });
        ctx.draw(scene, cam, hdr, { clear: false });
        ctx.draw(glowLayer, view.cam, hdr, { clear: false });
        ctx.post(hdr, target, { bloom: 0.9, threshold: 1.0, vignette: 0.4, grain: 0.025, exposure: 1.0 });
        ctx.draw(ui, view.cam, target, { clear: false });
      },
    };
  },
};
