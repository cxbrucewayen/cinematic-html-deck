// Scene 4: andromeda. A whole spiral galaxy of ~80k points, steeply tilted and
// slowly turning (differential rotation in the vertex shader). The camera
// pulls back on a log scale from inside an arm to the whole galaxy; then one
// gold photon leaves its near edge and flies into the camera while a year
// counter runs to 2,500,000; on arrival a white flash and the last line.
export default {
  id: 'andromeda',
  title: 'Light older than us',
  transition: { type: 'portal', dur: 1.8 },
  music: { mood: 'epic' },
  beats: [
    { dur: 4.2, notes: 'This is the Andromeda galaxy, our nearest big neighbour. On a dark night, away from city lights, you can see it with your bare eyes as a faint smudge. It is the farthest thing most of us will ever see with our own eyes.' },
    { dur: 3.2, notes: 'The light hitting your eye from it set out two and a half million years ago.' },
    { dur: 1.8, notes: 'Our species, Homo sapiens, is only about 300,000 years old. When this light left, there was nobody here to see it. We arrived just in time to catch it.' },
  ],
  create(ctx) {
    const { THREE, view, theme, M, gfx } = ctx;
    const { lerp, logLerp, clamp } = M;
    const r = M.rng(2500000);

    // ------------------------------------------------------------------ stars
    const N_BULGE = 16000, N_ARM = 40000, N_DISC = 14000, N_DUSTSTAR = 5000, N_HALO = 5000;
    const N = N_BULGE + N_ARM + N_DISC + N_DUSTSTAR + N_HALO;
    const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N), seed = new Float32Array(N);
    const warm = ctx.color('accent'), cool = ctx.color('accent2'), white = new THREE.Color(1, 0.97, 0.94);
    const red = new THREE.Color(0.9, 0.35, 0.22);
    const c = new THREE.Color();
    const R_MAX = 11, ARM_B = 3.6, ARM_R0 = 0.45; // log spiral: theta = B * ln(r / r0)
    const armAngle = (rad, arm) => ARM_B * Math.log(Math.max(rad, ARM_R0) / ARM_R0) + arm * Math.PI;
    let n = 0;
    const put = (x, y, z, color, sz, b) => {
      pos[n * 3] = x; pos[n * 3 + 1] = y; pos[n * 3 + 2] = z;
      col[n * 3] = color.r * b; col[n * 3 + 1] = color.g * b; col[n * 3 + 2] = color.b * b;
      size[n] = sz; seed[n] = r(); n++;
    };
    // bulge: flattened gaussian, warm
    for (let i = 0; i < N_BULGE; i++) {
      const s = 0.55 + 0.9 * Math.abs(r.gauss()) * (r() < 0.25 ? 1.8 : 1);
      const v = new THREE.Vector3(r.gauss(), r.gauss() * 0.62, r.gauss()).multiplyScalar(s * 0.75);
      c.copy(warm).lerp(white, r() * 0.35);
      const b = 0.22 + r() ** 6 * 2.2;
      put(v.x, v.y, v.z, c, 0.03 + r() * 0.03, b);
    }
    // two logarithmic arms: blue-white, warmer near the centre
    for (let i = 0; i < N_ARM; i++) {
      const arm = i & 1;
      const rad = clamp(0.9 - Math.log(1 - r() * 0.985) * 2.6, 0.9, R_MAX);
      const th = armAngle(rad, arm) + r.gauss() * 0.16;
      const sc = 0.22 + rad * 0.045;
      const x = Math.cos(th) * rad + r.gauss() * sc, z = Math.sin(th) * rad + r.gauss() * sc;
      const y = r.gauss() * (0.06 + rad * 0.008);
      const inner = clamp((rad - 1) / 4);
      c.copy(warm).lerp(cool, inner).lerp(white, r() * 0.45);
      const knot = r() < 0.03 && rad < 8;
      const b = knot ? 2.5 + r() * 5 : 0.18 + r() ** 3 * 1.1;
      put(x, y, z, c, knot ? 0.07 : 0.03 + r() * 0.03, b * (1.15 - rad / R_MAX * 0.5) * M.smooth(clamp((R_MAX - rad) / 3)));
    }
    // inter-arm disc: dimmer, neutral-warm
    for (let i = 0; i < N_DISC; i++) {
      const rad = clamp(0.6 - Math.log(1 - r() * 0.99) * 2.8, 0.6, R_MAX + 1);
      const th = r() * M.TAU;
      c.copy(warm).lerp(white, 0.4).lerp(cool, clamp(rad / 9) * 0.6);
      put(Math.cos(th) * rad, r.gauss() * (0.08 + rad * 0.01), Math.sin(th) * rad, c, 0.03, 0.1 + r() ** 4 * 0.5);
    }
    // dim reddish points along the dust lanes (inner edge of each arm)
    const lanePt = (rad, arm, jitter) => {
      const th = armAngle(rad, arm) - 0.42 + r.gauss() * 0.07;
      return [Math.cos(th) * rad + r.gauss() * jitter, r.gauss() * 0.04, Math.sin(th) * rad + r.gauss() * jitter];
    };
    for (let i = 0; i < N_DUSTSTAR; i++) {
      const rad = 1.2 + r() ** 1.3 * 8.5;
      const [x, y, z] = lanePt(rad, i & 1, 0.12);
      put(x, y, z, red, 0.035, 0.08 + r() * 0.12);
    }
    // sparse halo
    for (let i = 0; i < N_HALO; i++) {
      const v = new THREE.Vector3(r.gauss(), r.gauss() * 0.8, r.gauss()).normalize().multiplyScalar(2 + Math.abs(r.gauss()) * 6);
      c.copy(warm).lerp(white, 0.6);
      put(v.x, v.y, v.z, c, 0.03, 0.08 + r() ** 5 * 0.8);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));

    const ROT = `
      uniform float uTime;
      vec3 spin(vec3 p){
        float rr = length(p.xz);
        float a = -uTime * .16 / (1. + rr) - .9;
        float cs = cos(a), sn = sin(a);
        return vec3(cs * p.x - sn * p.z, p.y, sn * p.x + cs * p.z);
      }`;
    const starMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uGain: { value: 1 } },
      vertexShader: ROT + `
        in vec3 aCol; in float aSize, aSeed;
        uniform float uPx, uGain;
        out vec3 vCol;
        void main(){
          vec4 mv = modelViewMatrix * vec4(spin(position), 1.);
          gl_Position = projectionMatrix * mv;
          float px = aSize * uPx / max(-mv.z, .01);
          float tw = .85 + .15 * sin(uTime * (1.5 + aSeed * 3.) + aSeed * 60.);
          // sub-pixel points: keep a minimum size, conserve their light
          float e = clamp(px / 1.6, 0., 1.);
          gl_PointSize = clamp(px, 1.6, 28.);
          float near = smoothstep(.04, .5, -mv.z);
          vCol = aCol * uGain * tw * e * e * near;
        }`,
      fragmentShader: `
        in vec3 vCol; out vec4 fragColor;
        void main(){
          vec2 d = gl_PointCoord - .5; float q = dot(d, d) * 4.;
          float a = exp(-q * 4.) * (1. - step(1., q));
          fragColor = vec4(vCol * a, 1.);
        }`,
    });
    const stars = new THREE.Points(geo, starMat);
    stars.frustumCulled = false;
    stars.renderOrder = 2;

    // ------------------------------------------------- dark dust lanes (darken)
    const N_DUST = 9000;
    const dpos = new Float32Array(N_DUST * 3), dsz = new Float32Array(N_DUST);
    for (let i = 0; i < N_DUST; i++) {
      const rad = 1.0 + r() ** 1.2 * 9;
      const [x, y, z] = lanePt(rad, i & 1, 0.14 + rad * 0.02);
      dpos.set([x, y * 0.6, z], i * 3);
      dsz[i] = 0.25 + r() * 0.35;
    }
    const dgeo = new THREE.BufferGeometry();
    dgeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
    dgeo.setAttribute('aSize', new THREE.BufferAttribute(dsz, 1));
    const dustMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcColorFactor,
      uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uAmt: { value: 0.13 } },
      vertexShader: ROT + `
        in float aSize; uniform float uPx;
        out float vE;
        void main(){
          vec4 mv = modelViewMatrix * vec4(spin(position), 1.);
          gl_Position = projectionMatrix * mv;
          float px = aSize * uPx / max(-mv.z, .01);
          gl_PointSize = clamp(px, 1., 160.);
          vE = clamp(px / 1., 0., 1.) * smoothstep(.2, 1.5, -mv.z);
        }`,
      fragmentShader: `
        uniform float uAmt; in float vE; out vec4 fragColor;
        void main(){
          vec2 d = gl_PointCoord - .5; float q = dot(d, d) * 4.;
          float a = exp(-q * 3.) * (1. - step(1., q)) * uAmt * vE;
          fragColor = vec4(vec3(a), 1.);
        }`,
    });
    const dust = new THREE.Points(dgeo, dustMat);
    dust.frustumCulled = false;
    dust.renderOrder = 3;

    // ------------------------------------- unresolved starlight: a disc glow
    const glowMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uWarm: { value: warm.clone() }, uCool: { value: cool.clone() }, uGain: { value: 1 } },
      vertexShader: `
        out vec2 vP;
        void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `
        uniform float uTime, uGain; uniform vec3 uWarm, uCool;
        in vec2 vP; out vec4 fragColor;
        void main(){
          float rr = length(vP);
          float th = atan(vP.y, vP.x) + uTime * .16 / (1. + rr) + .9;
          float arm = ${ARM_B.toFixed(2)} * log(max(rr, ${ARM_R0}) / ${ARM_R0});
          float s = .5 + .5 * cos(2. * (th - arm));
          float pattern = mix(.45, 1.3, pow(s, 3.));
          float disc = exp(-rr / 2.4) * smoothstep(${R_MAX + 0.5}, 6., rr);
          float core = exp(-rr * rr / .5);
          vec3 c = mix(uWarm, uCool, smoothstep(1., 7., rr)) * disc * pattern * .22 + uWarm * core * .5;
          fragColor = vec4(c * uGain, 1.);
        }`,
    });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2 * R_MAX + 2, 2 * R_MAX + 2), glowMat);
    glow.rotation.x = -Math.PI / 2; // into the disc (xz) plane
    glow.renderOrder = 1;

    // a camera-facing soft bulge (the bulge is a ball, not a disc)
    const bulgeMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uCol: { value: warm.clone().lerp(white, 0.3) }, uGain: { value: 1 } },
      vertexShader: `out vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `
        uniform vec3 uCol; uniform float uGain; in vec2 vP; out vec4 fragColor;
        void main(){
          vec2 q = vP * vec2(1., 1.25);
          float d = dot(q, q);
          float g = exp(-d / .35) * .9 + exp(-d / 2.2) * .18;
          fragColor = vec4(uCol * g * uGain, 1.);
        }`,
    });
    const bulge = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), bulgeMat);
    bulge.renderOrder = 0;

    const galaxy = new THREE.Group();
    galaxy.add(glow, stars, dust);
    const tilt = new THREE.Group(); // 75 deg inclination, then turned 35 deg in the view
    tilt.rotation.x = 0.2;
    const turn = new THREE.Group();
    turn.rotation.z = 35 * M.DEG;
    tilt.add(galaxy);
    turn.add(tilt);

    // our own galaxy's foreground stars, far around everything
    const NF = 2500;
    const fpos = new Float32Array(NF * 3), fcol = new Float32Array(NF * 3), fsz = new Float32Array(NF), fsd = new Float32Array(NF);
    for (let i = 0; i < NF; i++) {
      const v = new THREE.Vector3(r.gauss(), r.gauss(), r.gauss()).normalize().multiplyScalar(90 + r() * 60);
      fpos.set([v.x, v.y, v.z], i * 3);
      c.copy(white).lerp(r() < 0.5 ? warm : cool, r() * 0.6);
      const b = 0.15 + r() ** 8 * 3;
      fcol.set([c.r * b, c.g * b, c.b * b], i * 3);
      fsz[i] = 0.12 + r() * 0.12; fsd[i] = r();
    }
    const fgeo = new THREE.BufferGeometry();
    fgeo.setAttribute('position', new THREE.BufferAttribute(fpos, 3));
    fgeo.setAttribute('aCol', new THREE.BufferAttribute(fcol, 3));
    fgeo.setAttribute('aSize', new THREE.BufferAttribute(fsz, 1));
    fgeo.setAttribute('aSeed', new THREE.BufferAttribute(fsd, 1));
    const fmat = starMat.clone();
    fmat.vertexShader = starMat.vertexShader.replace('spin(position)', 'position');
    fmat.uniforms = { uTime: { value: 0 }, uPx: { value: 1 }, uGain: { value: 1 } };
    const fore = new THREE.Points(fgeo, fmat);
    fore.frustumCulled = false;

    const scene = new THREE.Scene();
    scene.add(bulge, turn, fore);
    const cam = ctx.camera({ fov: 40, near: 0.01, far: 400 });
    const rig = ctx.rig(cam);
    const hdr = ctx.target();

    // points in galaxy space -> world
    scene.updateMatrixWorld(true);
    const toWorld = (x, y, z) => galaxy.localToWorld(new THREE.Vector3(x, y, z));
    // where the pull-back starts: inside an arm
    const armR = 5.2, armTh = armAngle(armR, 0) - 0.9;
    const startT = toWorld(Math.cos(armTh) * armR, 0, Math.sin(armTh) * armR);
    const photonFrom = toWorld(-5.4, 0, 7.4); // near edge of the disc, lower-left side
    let flashK = 0;
    const centre = new THREE.Vector3(0, 0, 0);
    const tgt = new THREE.Vector3();

    // ------------------------------------------------- photon (screen space)
    const fxLayer = ctx.layer();
    const trailMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uCol: { value: warm.clone() }, uI: { value: 0 } },
      vertexShader: `out vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `
        uniform vec3 uCol; uniform float uI; in vec2 vUv; out vec4 fragColor;
        void main(){
          float along = vUv.x;                         // 0 tail -> 1 head
          float w = mix(.08, 1., along * along);       // tapering
          float y = (vUv.y - .5) * 2. / w;
          float a = exp(-y * y * 3.) * smoothstep(0., 1., along) * along * step(abs(y), 1.);
          fragColor = vec4(uCol * a * uI, 1.);
        }`,
    });
    const trail = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), trailMat);
    const headMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uCol: { value: warm.clone().lerp(white, 0.35) }, uI: { value: 0 } },
      vertexShader: `out vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `
        uniform vec3 uCol; uniform float uI; in vec2 vUv; out vec4 fragColor;
        void main(){
          float d = length(vUv - .5) * 2.;
          float a = exp(-d * d * 18.) * 1. + exp(-d * 5.) * .12;
          fragColor = vec4(uCol * a * uI * (1. - smoothstep(.9, 1., d)), 1.);
        }`,
    });
    const head = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), headMat);
    // full-frame flash on arrival
    const flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false });
    const flash = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flashMat);
    fxLayer.add(trail, head, flash);

    const ph = new THREE.Vector3(), tail = new THREE.Vector3(), end = new THREE.Vector3();
    const fwd = new THREE.Vector3(), upv = new THREE.Vector3(), rightv = new THREE.Vector3();

    // ------------------------------------------------------------------ text
    const ui = ctx.layer();
    const kicker = ctx.text('ANDROMEDA GALAXY', { font: 'mono', size: 24, x: 120, y: 140, color: theme.muted, letterSpacing: 0.3 });
    const title = ctx.text('2.5 million light years away', { font: theme.display, size: 60, x: 120, y: 210 });
    const eyes = ctx.text('You can see it with your own eyes on a dark night.', { font: 'sans', size: 30, x: 120, y: 268, color: theme.muted });
    const counter = ctx.text('0 years', { font: 'mono', size: 44, x: 1800, y: 960, align: 'right', color: theme.accent });
    const final = ctx.text('This light left before our species existed.', { font: theme.display, italic: true, size: 56, x: 960, y: 900, align: 'center', color: theme.accent, maxWidth: 1600 });
    ui.add(kicker.mesh, title.mesh, eyes.mesh, counter.mesh, final.mesh);
    let shown = '';
    const fmt = (v) => `${Math.round(v).toLocaleString('en-US')} years`;

    return {
      update(s) {
        const t = s.t;
        // the portal flies us in from far away (s.enter), then beat 1 pulls back out
        const pull = s.k(0, 1.2, 4.2, 'io3');
        const dive = M.ease.io3(clamp((s.enter - 0.25) / 0.75));
        const fly = s.k(1, 0, 3.2, 'in2');
        const arrive = s.k(2, 0, 0.35, 'in2');

        // galaxy
        for (const m of [starMat, dustMat, glowMat, fmat]) m.uniforms.uTime.value = t + 6;
        const px = gfx.height / (2 * Math.tan((cam.fov * Math.PI) / 360));
        starMat.uniforms.uPx.value = dustMat.uniforms.uPx.value = fmat.uniforms.uPx.value = px;

        // camera: from inside an arm out to the whole galaxy (log distance)
        // while the portal opens the whole galaxy sits small in the window (like the bead it came from), and we rush
        // into it; the dive only applies before the pull-back, so going back from a later beat just shrinks the window
        const far = 1 - pull;
        const radius = logLerp(0.9, 23, pull) * logLerp(Math.pow(70, far), 1, dive);
        tgt.copy(startT).lerp(centre, Math.max(M.ease.io2(clamp(pull * 1.25)), far * (1 - M.ease.in2(dive))));
        tgt.y += lerp(0, 0.2, pull); // galaxy centred a little right of the title
        tgt.x += lerp(0, -1.0, pull);
        tgt.y -= 1.3 * s.k(2, 0.1, 1.6, 'io2'); // beat 3: the galaxy rises to make room for the last line
        rig.sway(0.03 + radius * 0.004, 0.2)
          .orbit({ target: tgt, radius, yaw: lerp(-0.55, 0.05, pull) + Math.sin(t * 0.05) * 0.04, pitch: lerp(0.55, 0.03, pull) })
          .apply(t);
        bulge.quaternion.copy(cam.quaternion);
        const settle = (1 - 0.18 * s.k(2, 0.2, 1.4)) * lerp(0.28, 1, Math.max(pull * pull, (1 - dive) ** 2)); // dimmer while we are inside it
        starMat.uniforms.uGain.value = glowMat.uniforms.uGain.value = bulgeMat.uniforms.uGain.value = settle;

        // photon: log-spaced approach from the near edge into the camera
        cam.getWorldDirection(fwd);
        upv.set(0, 1, 0).applyQuaternion(cam.quaternion);
        rightv.set(1, 0, 0).applyQuaternion(cam.quaternion);
        end.copy(cam.position).addScaledVector(fwd, 0.6).addScaledVector(upv, -0.12).addScaledVector(rightv, 0.05);
        const w = fly <= 0 ? 1 : lerp(logLerp(1, 0.012, fly), 0, arrive); // remaining fraction of the way
        const wt = Math.min(1, w * 7 + 0.01);
        ph.copy(end).lerp(photonFrom, w);
        tail.copy(end).lerp(photonFrom, wt);
        const [hx, hy] = view.project(ph, cam);
        const [tx, ty] = view.project(tail, cam);
        const dist = Math.max(0.05, ph.distanceTo(cam.position));
        const live = s.k(1, 0, 0.25) * (1 - s.k(2, 0.2, 0.7));
        const hs = clamp(0.045 * px / dist, 10, 220);
        head.position.set(hx, hy, 0);
        head.scale.set(hs * 2.4, hs * 2.4, 1);
        headMat.uniforms.uI.value = live * 26;
        const dx = hx - tx, dy = hy - ty, len = Math.hypot(dx, dy);
        trail.position.set((hx + tx) / 2, (hy + ty) / 2, 0);
        trail.rotation.z = Math.atan2(dy, dx);
        trail.scale.set(Math.max(1, len), hs * 0.55, 1);
        trailMat.uniforms.uI.value = live * 9;
        trail.visible = head.visible = live > 0.001;
        const fl = s.k(2, 0.2, 0.32, 'out2') * (1 - s.k(2, 0.32, 1.3, 'out3'));
        flash.position.set(view.cx, view.cy, 0);
        flash.scale.set(view.w + 4, view.h + 4, 1);
        flashMat.color.setScalar(fl * 1.4);
        flash.visible = fl > 0.001;
        flashK = fl;

        // text
        const inT = s.k(0, 2.4, 3.8);
        kicker.show(s.k(0, 2.1, 3.0), { style: 'fade', by: 'char', stagger: 0.6 });
        title.show(inT, { style: 'rise', by: 'word', stagger: 0.45 });
        eyes.show(s.k(0, 3.0, 4.0), { style: 'rise', by: 'word', stagger: 0.4 });
        const years = 2500000 * s.k(1, 0.1, 3.2, 'out4');
        const str = fmt(years >= 2499500 ? 2500000 : Math.round(years / 1000) * 1000);
        if (str !== shown) { shown = str; counter.set(str); }
        counter.show(s.k(1, 0, 0.5), { style: 'fade', by: 'all' });
        const lift = s.k(2, 0.3, 1.1);
        counter.y = lerp(960, 800, lift);
        counter.opacity = lerp(1, 0.75, lift);
        final.show(s.k(2, 0.45, 1.8), { style: 'rise', by: 'word', stagger: 0.5 });

        // sound
        s.cue('riser', s.k(0, 1.2, 1.25) > 0, { dur: 2.6, gain: 0.45 });
        s.cue('impact', s.k(0, 3.75, 3.8) > 0, { dur: 2, gain: 0.4 });
        s.cue('whoosh', s.k(1, 0, 0.05) > 0, { dur: 3, gain: 0.3 });
        s.cue('bell', s.k(2, 0.2, 0.25) > 0, { degree: 4, gain: 0.5 });
        s.amb('drone', 0.5);
      },
      render(target) {
        ctx.draw(scene, cam, hdr, { color: ctx.color('bg') });
        ctx.draw(fxLayer, view.cam, hdr, { clear: false });
        ctx.post(hdr, target, { bloom: 1.0, threshold: 0.9, vignette: 0.5, grain: 0.03, exposure: 1.05 + flashK * 0.6 });
        ctx.draw(ui, view.cam, target, { clear: false });
      },
    };
  },
};
