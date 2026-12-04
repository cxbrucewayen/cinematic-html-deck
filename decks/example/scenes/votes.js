// Scene 3: votes. 40,000 points drift as loose dust; on the next beat they
// cast their "votes" one by one and fall into a single shape: a shell with a
// ring around it. The camera orbits the whole time.
// Pattern shown here: a custom THREE.Points shader, additive HDR + bloom.
export default {
  id: 'votes',
  title: 'Votes',
  transition: { type: 'burn', dur: 1.7 },
  music: { mood: 'dream' },
  beats: [
    { dur: 1.6, notes: 'Every single thing you do is a small, almost meaningless action on its own.' },
    { dur: 3.4, notes: 'But each one is a vote for who you are becoming. Enough votes and a shape appears.' },
    { dur: 1.4, notes: 'You do not need a unanimous vote. You need a majority.' },
  ],
  create(ctx) {
    const { THREE, view, theme, M, gfx } = ctx;
    const N = 40000;
    const r = M.rng(7);

    const A = new Float32Array(N * 3), B = new Float32Array(N * 3), seed = new Float32Array(N), side = new Float32Array(N);
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      // scattered: a wide, flattened cloud
      const u = r(), v = r(), rad = 14 * Math.cbrt(r());
      const th = u * Math.PI * 2, ph = Math.acos(2 * v - 1);
      A.set([rad * Math.sin(ph) * Math.cos(th), rad * Math.cos(ph) * 0.45, rad * Math.sin(ph) * Math.sin(th)], i * 3);
      // shape: 70% on a sphere (Fibonacci spiral), 30% on a tilted ring
      if (i < N * 0.7) {
        const k = i / (N * 0.7), y = 1 - 2 * k, rr = Math.sqrt(1 - y * y), a = i * golden;
        const R = 3 + (r() - 0.5) * 0.08;
        B.set([Math.cos(a) * rr * R, y * R, Math.sin(a) * rr * R], i * 3);
      } else {
        const a = r() * Math.PI * 2, R = 5.2 + r.gauss() * 0.35;
        const x = Math.cos(a) * R, z = Math.sin(a) * R, y = r.gauss() * 0.06;
        const t = 0.42; // ring tilt
        B.set([x, y * Math.cos(t) - z * Math.sin(t), y * Math.sin(t) + z * Math.cos(t)], i * 3);
      }
      seed[i] = r();
      side[i] = r() < 0.82 ? 1 : 0; // most votes go one way
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(A, 3));
    geo.setAttribute('aB', new THREE.BufferAttribute(B, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    geo.setAttribute('aSide', new THREE.BufferAttribute(side, 1));

    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 }, uMix: { value: 0 }, uPx: { value: 1 }, uSize: { value: 0.05 }, uSplit: { value: 0 },
        uWarm: { value: ctx.color('accent').multiplyScalar(0.9) }, uCool: { value: ctx.color('accent2').multiplyScalar(1.4) }, uDust: { value: new THREE.Color(0.55, 0.52, 0.48) },
      },
      vertexShader: ctx.GLSL.noise + `
        in vec3 aB; in float aSeed, aSide;
        uniform float uTime, uMix, uPx, uSize, uSplit;
        out float vM; out float vSide; out float vFade;
        void main(){
          float m = smoothstep(0., 1., clamp(uMix * 1.8 - aSeed * .8, 0., 1.));
          vec3 drift = vec3(vnoise(position * .3 + uTime * .1), vnoise(position.zxy * .3 + uTime * .1 + 7.), vnoise(position.yzx * .3 - uTime * .1)) - .5;
          vec3 a = position + drift * 2.5;
          vec3 b = aB * (1. + .015 * sin(uTime * 1.3 + aSeed * 30.));
          // the minority drifts a little outside the shape
          b *= mix(1., 1.35 + aSeed * .5, (1. - aSide) * uSplit);
          // arc toward the shape instead of a straight line
          vec3 p = mix(a, b, m) + vec3(0., sin(m * 3.14159) * (2. + aSeed * 3.), 0.);
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = max(1.5, uSize * (1. + m * .6) * uPx / -mv.z);
          vM = m; vSide = aSide; vFade = smoothstep(60., 10., -mv.z);
        }`,
      fragmentShader: `
        uniform vec3 uWarm, uCool, uDust;
        in float vM; in float vSide; in float vFade;
        out vec4 fragColor;
        void main(){
          vec2 d = gl_PointCoord - .5; float r = dot(d, d) * 4.;
          float a = exp(-r * 3.) * (1. - step(1., r));
          vec3 c = mix(uDust * .35, mix(uCool, uWarm, vSide), vM);
          fragColor = vec4(c * a * vFade, 1.);
        }`,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(pts);
    const cam = ctx.camera({ fov: 38, far: 200 });
    const rig = ctx.rig(cam).sway(0.15, 0.15);
    const hdr = ctx.target();

    const ui = ctx.layer();
    const l1 = ctx.text('Every action is a vote', { font: theme.display, size: 76, x: 960, y: 900, align: 'center' });
    const l2 = ctx.text('for the person you are becoming.', { font: theme.display, italic: true, size: 50, x: 960, y: 975, align: 'center', color: theme.accent });
    const l3 = ctx.text('Not unanimous. Just a majority.', { font: 'mono', size: 24, x: 960, y: 150, align: 'center', color: theme.muted, letterSpacing: 0.12 });
    ui.add(l1.mesh, l2.mesh, l3.mesh);

    return {
      update(s) {
        const gather = s.k(1, 0, 3.4, 'io2');
        mat.uniforms.uTime.value = s.t;
        mat.uniforms.uMix.value = gather;
        mat.uniforms.uSplit.value = s.k(2, 0, 1.4);
        mat.uniforms.uPx.value = gfx.height / (2 * Math.tan((cam.fov * Math.PI) / 360));
        const dist = M.lerp(28, 19, gather) + (1 - s.enter) * 10;
        rig.orbit({ target: [0, -1.6, 0], radius: dist, yaw: s.t * 0.12 + 0.4, pitch: M.lerp(0.35, 0.18, gather) }).apply(s.t);
        l1.show(s.k(0, 0.3, 1.6), { style: 'blur', by: 'word', stagger: 0.5 });
        l2.show(s.k(1, 2.2, 3.4), { style: 'rise', by: 'word', stagger: 0.5 });
        l3.show(s.k(2, 0.2, 1.4), { style: 'type' });
        s.cue('sparkle', s.k(1, 0.3, 0.35) > 0, { dur: 2.5 });
        s.cue('bell', s.k(1, 3.1, 3.15) > 0, { degree: 4, gain: 0.5 });
        for (let i = 0; i < 4; i++) s.cue('type', s.k(2, 0.2 + i * 0.25, 0.21 + i * 0.25) > 0, { id: i, seed: i, gain: 0.7 });
        s.amb('drone', 0.4);
      },
      render(target) {
        ctx.draw(scene, cam, hdr, { color: 0x05050a });
        ctx.post(hdr, target, { bloom: 0.9, threshold: 0.8, vignette: 0.55, grain: 0.03, exposure: 1.1 });
        ctx.draw(ui, view.cam, target, { clear: false });
      },
    };
  },
};
