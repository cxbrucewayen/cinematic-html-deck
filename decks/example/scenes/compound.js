// Scene 2: compounding in 3-D. One bar per day of a year, height 1.01^day.
// Beat 1 sits close to the first month (nothing seems to happen), beat 2
// dollies out on a log scale while the year fills in, beat 3 adds the
// 0.99^day row in front: the same small step, the other way.
// Pattern shown here: 3-D world -> post() -> 2-D labels placed by projection.
export default {
  id: 'compound',
  title: 'Compounding',
  transition: { type: 'zoom', dur: 1.1 },
  music: { mood: 'bright' },
  beats: [
    { dur: 2.0, notes: 'Day one to day thirty. Improving by one percent a day looks like nothing at all.' },
    { dur: 3.2, notes: 'Keep going for a year and it is 37 times better. Same daily effort, wildly different result.' },
    { dur: 1.8, notes: 'And one percent worse a day? You end the year at 3 percent of where you started.' },
  ],
  create(ctx) {
    const { THREE, view, theme, M } = ctx;
    const { lerp, logLerp, clamp, ease } = M;
    const DAYS = 365, GAP = 0.1, W = 0.072, H0 = 0.5;
    const x0 = -((DAYS - 1) * GAP) / 2;
    const dayX = (d) => x0 + d * GAP;

    // ---- world
    const scene = new THREE.Scene();
    scene.background = ctx.color('bg');
    scene.fog = new THREE.FogExp2(ctx.color('bg'), 0.012);
    const cam = ctx.camera({ fov: 34, near: 0.05, far: 400 });
    const rig = ctx.rig(cam).sway(0.06, 0.2);

    const box = new THREE.BoxGeometry(W, 1, W).translate(0, 0.5, 0);
    const mkBars = (color, z, glow) => {
      const m = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.1 }), DAYS);
      m.position.z = z;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const c = new THREE.Color();
      for (let d = 0; d < DAYS; d++) {
        const t = d / (DAYS - 1);
        m.setColorAt(d, c.copy(ctx.color(theme.muted)).lerp(ctx.color(color), ease.in2(t) * 0.9 + 0.1).multiplyScalar(1 + glow * t ** 6));
      }
      scene.add(m);
      return m;
    };
    const up = mkBars(theme.accent, 0, 2.5);
    const down = mkBars(theme.accent2, 1.2, 0);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: ctx.color('bg').multiplyScalar(1.6), roughness: 0.9, metalness: 0 }));
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    scene.add(new THREE.HemisphereLight(0xfff1dd, 0x101018, 0.9));
    const key = new THREE.DirectionalLight(0xffe2b8, 3.2);
    key.position.set(-20, 30, 25);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x8fb0ff, 0.7);
    rim.position.set(25, 10, -30);
    scene.add(rim);

    const hdr = ctx.target({ samples: 4 });
    const mtx = new THREE.Matrix4();

    // ---- 2-D overlay
    const ui = ctx.layer();
    const head = ctx.text('Compounding, one day at a time', { font: theme.display, size: 58, x: 140, y: 170 });
    const counterLabel = ctx.text('DAY', { font: 'mono', size: 20, x: 140, y: 250, color: theme.muted, letterSpacing: 0.25 });
    const counter = ctx.text('1', { font: 'mono', size: 60, weight: 500, x: 140, y: 318 });
    const multLabel = ctx.text('TIMES BETTER', { font: 'mono', size: 20, x: 400, y: 250, color: theme.muted, letterSpacing: 0.25 });
    const mult = ctx.text('1.00×', { font: 'mono', size: 60, weight: 500, x: 400, y: 318, color: theme.accent });
    // "base^exp = result" from three text objects (the fonts have no superscript digits)
    const power = (base, exp, rest, color) => {
      const o = { font: theme.display, size: 54, color };
      const parts = [ctx.text(base, o), ctx.text(exp, { ...o, size: 30 }), ctx.text(rest, o)];
      const width = parts[0].width + parts[1].width + parts[2].width + 8;
      parts.forEach((t) => ui.add(t.mesh));
      return {
        width,
        place(x, y) {
          parts[0].x = x; parts[0].y = y;
          parts[1].x = x + parts[0].width + 4; parts[1].y = y - 26;
          parts[2].x = parts[1].x + parts[1].width + 4; parts[2].y = y;
        },
        show(p) { parts.forEach((t) => t.show(p, { style: 'blur', by: 'all' })); },
      };
    };
    ui.add(head.mesh, counterLabel.mesh, counter.mesh, multLabel.mesh, mult.mesh);
    const eqUp = power('1.01', '365', ' ≈ 37.8', theme.accent);
    const eqDown = power('0.99', '365', ' ≈ 0.03', theme.accent2);
    let shownDay = -1;

    return {
      update(s) {
        const a = s.k(0, 0, 2.0, 'out3'); // first month grows
        const b = s.k(1, 0, 3.2, 'io3'); // dolly out over the year
        const c = s.k(2, 0, 1.8, 'io3'); // the downward row

        // how many days are "built"
        const built = lerp(lerp(0, 30, a), DAYS, ease.in2(b));
        for (let d = 0; d < DAYS; d++) {
          const g = ease.out3(clamp((built - d) / 6));
          mtx.makeScale(1, Math.max(1e-4, H0 * 1.01 ** d * g), 1).setPosition(dayX(d), 0, 0);
          up.setMatrixAt(d, mtx);
          const gd = ease.out3(clamp((c * (DAYS + 40) - d) / 30));
          mtx.makeScale(1, Math.max(1e-4, H0 * 0.99 ** d * gd), 1).setPosition(dayX(d), 0, 0);
          down.setMatrixAt(d, mtx);
        }
        up.instanceMatrix.needsUpdate = down.instanceMatrix.needsUpdate = true;
        down.visible = c > 0;

        // camera: close on the first month, then a log-scale dolly out to the year
        const tgt0 = [dayX(15), 0.35, 0], tgt1 = [2, 7.5, 0], tgt2 = [1, 6, 0.6];
        const target = tgt0.map((v, i) => lerp(lerp(v, tgt1[i], b), tgt2[i], c));
        const dist = lerp(logLerp(3.4, 56, b), 50, c);
        rig.orbit({ target, radius: dist, yaw: lerp(lerp(0.62, 0.28, b), -0.42, c) - (1 - s.enter) * 0.35, pitch: lerp(lerp(0.16, 0.1, b), 0.22, c) }).apply(s.t);

        // numbers
        const day = Math.max(1, Math.round(built));
        if (day !== shownDay) {
          shownDay = day;
          counter.set(String(day));
          mult.set(`${(1.01 ** day).toFixed(day > 300 ? 1 : 2)}×`);
        }
        const inA = s.k(0, 0.2, 1.2);
        head.show(inA, { style: 'rise', by: 'word', stagger: 0.4 });
        for (const t of [counterLabel, counter, multLabel, mult]) t.opacity = inA * (1 - c * 0.7);

        // equations follow the ends of the two rows (3-D -> design px)
        const [ux, uy] = view.project(new THREE.Vector3(dayX(DAYS - 1), H0 * 1.01 ** (DAYS - 1) + 0.6, 0), cam);
        eqUp.place(ux - 30 - eqUp.width, Math.max(view.y0 + 90, uy));
        eqUp.show(s.k(1, 2.4, 3.2));
        const [dx, dy] = view.project(new THREE.Vector3(dayX(DAYS - 1), 0.2, 1.2), cam);
        eqDown.place(Math.min(dx + 30, view.x1 - eqDown.width - 60), dy + 70);
        eqDown.show(s.k(2, 0.8, 1.8));

        s.cue('riser', s.k(1, 0, 0.05) > 0, { dur: 3, gain: 0.5 });
        s.cue('impact', s.k(1, 2.9, 3.0) > 0, { dur: 2, gain: 0.7 });
        s.cue('drop', s.k(2, 0, 0.05) > 0, { gain: 0.6 });
        s.amb('wind', 0.25 + 0.4 * b * (1 - b) * 4);
      },
      render(target, s) {
        ctx.draw(scene, cam, hdr);
        ctx.post(hdr, target, { bloom: 0.7, threshold: 1.1, vignette: 0.45, grain: 0.025, exposure: 1.05, ca: 0.01 });
        ctx.draw(ui, view.cam, target, { clear: false });
      },
    };
  },
};
