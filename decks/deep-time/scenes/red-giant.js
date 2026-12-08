// Scene 6: The Sun swells. We hang just behind the night side of the Earth:
// its dark limb fills the lower right, rimmed by a hair-thin line of sunlit
// atmosphere, a few city lights still burning on it. Far away, upper left, the
// Sun as it is today: a small white-gold disc with boiling granulation and a
// streaming corona. Then five billion years pass in four seconds: the Sun
// swells (log growth, ever faster), cools to ember red, its convection cells
// grow huge and slow, its limb blows past the frame until the whole sky is a
// churning wall of fire, and the Earth's silhouette is rimmed in red.
// One full-screen HDR shader (ray-sphere in design space, animated 3-D
// Voronoi granulation + warped fbm, limb darkening, flame tongues, corona,
// stars, the Earth with its atmosphere and night lights) -> post; then a
// scrim pass, the text and the chyron on a 2-D layer.
export default {
  id: 'red-giant',
  title: 'The Sun swells',
  transition: { type: 'wipe', dur: 1.4, angle: 90, glow: 1 },
  music: { mood: 'epic' },
  beats: [
    { dur: 2.8, hold: 3.6, notes: 'Our Sun is middle aged: about halfway through its life.' },
    {
      dur: 4.4,
      hold: 2.8,
      notes:
        'In about five billion years it runs low on hydrogen in its core and swells into a red giant, hundreds of times wider than today.',
    },
    {
      dur: 2.6,
      hold: 2.6,
      notes: 'Long before that, Earth will have lost its oceans to the heat. Everything that burns, eventually burns out.',
    },
  ],
  create(ctx) {
    const { THREE, view, theme, M } = ctx;

    // ------------------------------------------------------------ the sky
    const sky = ctx.pass(
      ctx.GLSL.noise + ctx.GLSL.color + `
      uniform vec4 uView;                 // visible design rect: x0, y0, w, h
      uniform vec2 uSun, uEarth;          // centres (design px, already drifted)
      uniform float uR, uEarthR, uTemp, uI, uF, uT, uStars, uLife, uEmber, uRim, uCorona;
      uniform vec3 uBg, uEmberC;

      // animated 3-D cellular noise: feature points orbit inside their cells
      // returns nearest distance, second nearest, and the nearest cell's random id
      vec3 worley3(vec3 p, float t){
        vec3 n = floor(p), f = fract(p); float d1 = 9., d2 = 9., id = 0.;
        for(int k = -1; k <= 1; k++) for(int j = -1; j <= 1; j++) for(int i = -1; i <= 1; i++){
          vec3 g = vec3(float(i), float(j), float(k));
          vec3 h = hash33(n + g);
          vec3 o = .5 + .38 * sin(t * (.55 + .5 * h.yzx) + 6.2831 * h);
          vec3 r = g + o - f; float d = dot(r, r);
          if(d < d1){ d2 = d1; d1 = d; id = h.x; } else if(d < d2) d2 = d;
        }
        return vec3(sqrt(vec2(d1, d2)), id);
      }
      float fbm3(vec3 p){ float s = 0., a = .5; for(int i = 0; i < 3; i++){ s += a * vnoise(p); p = p * 2.03 + 11.7; a *= .5; } return s / .875; }

      // a convection cell field: bright domed cells, dark narrow lanes
      // each cell rises (bright) and sinks (dim) on its own slow cycle
      float cells(vec3 p, float t, float lw, float floorL){
        vec3 w = worley3(p, t);
        float lane = smoothstep(0., lw, w.y - w.x);
        float dome = 1. - smoothstep(0., 1., w.x);
        float life = .5 + .5 * sin(t * (.5 + .6 * w.z) + w.z * 40.);
        return mix(floorL * .4, (.25 + .75 * dome) * (.35 + .85 * life), lane);
      }

      vec3 hue(float T){ vec3 b = blackbody(T); return b / max(max(b.r, b.g), b.b); }
      // colour of the photosphere at local temperature Tl: true black-body for
      // the Sun today, pulled to the deck's ember as it cools into a giant
      vec3 sunHue(float Tl){
        vec3 h = hue(Tl);
        float x = Tl / uTemp;
        x = clamp(x, .6, 1.15);
        vec3 e = uEmberC * vec3(1., pow(x, 2.6), pow(x, 3.2));
        return mix(h, e, uEmber);
      }

      // the surface brightness at sphere normal n (px = on-screen radius)
      float surface(vec3 n, float px){
        vec3 p = n * uF;
        vec3 q = p * .32 + vec3(0., 0., uT * .035);
        float w1 = fbm3(q), w2 = fbm3(q + vec3(5.2, 1.3, 7.7));
        p += (vec3(w1, w2, w1 * w2 * 2.) - .5) * mix(.9, 1.35, uEmber);
        float big = cells(p, uT * .42, mix(.16, .13, uEmber), mix(.1, .3, uEmber));
        float cellPx = px / uF;
        // small granules inside the big cells, once they are big enough to resolve
        float ws = smoothstep(14., 60., cellPx);
        float small = ws > 0. ? cells(p * 3.2 + 7.3, uT * .75, .2, .12) : 1.;
        float s = big * mix(1., .5 + .6 * small, ws);
        // fine turbulent texture for the giant's surface
        float wf = smoothstep(80., 260., cellPx);
        if(wf > 0.){ vec3 fq = p * 5. + vec3(w1, w2, 0.) * 3. + vec3(0., 0., uT * .12); s *= mix(1., .35 + 2.2 * fbm3(fq) * fbm3(fq * 2.3 + 4.1), wf); }
        // large hot / cool patches
        float macro = fbm3(n * 2.4 + vec3(0., uT * .015, 3.1));
        return s * (.68 + .65 * macro);
      }

      void main(){
        vec2 p = vec2(uView.x + vUv.x * uView.z, uView.y + (1. - vUv.y) * uView.w);
        float aa = uView.z / uRes.x;              // design px per device px
        vec3 bg = toLin(uBg);
        vec3 col = bg + vec3(.0016, .0008, .0035) * fbm(p * .0016 + uT * .01);

        // -------- stars (only while the Sun is small)
        // keep the sky behind the text clean
        float sm = uStars * smoothstep(.55, 1., length((p - vec2(560., 150.)) / vec2(720., 120.)));
        if(sm > 0.){
          for(int L = 0; L < 2; L++){
            float cs = L == 0 ? 26. : 61.;
            vec2 g = p / cs; vec2 id = floor(g);
            vec3 h = hash33(vec3(id, float(L) * 7.));
            if(h.z < (L == 0 ? .38 : .3)){
              vec2 sp = (id + .2 + .6 * h.xy) * cs;
              float d2 = dot(p - sp, p - sp) / (aa * aa + .35);
              float b = pow(fract(h.x * 13.7 + h.z * 5.1), L == 0 ? 8. : 4.) * (L == 0 ? .7 : 2.);
              float tw = 1. + .35 * sin(uT * (1.3 + 2. * h.y) + h.x * 40.);
              vec3 sc = hue(mix(3800., 11000., h.y));
              col += sc * b * tw * exp(-d2 * .9) * sm;
            }
          }
        }

        // -------- the Sun
        vec2 d = p - uSun;
        float dl = length(d);
        float r = dl / uR;
        vec3 photo = sunHue(uTemp);
        // corona and flame tongues outside the limb
        float hp = max(dl - uR, 0.);
        vec2 dir = d / max(dl, 1e-3);
        float str = fbm3(vec3(dir * 3.6, hp / uR * .25 - uT * .04));
        float str2 = fbm(dir * 11. + vec2(hp / uR * .5 - uT * .05, uT * .02));
        float inner = exp(-hp / (uR * (.08 + .22 * str * str) + 2.));
        float stream = exp(-hp / (uR * (.35 + 1.1 * str2 * str2 * str) + 8.)) * (.3 + .9 * str);
        float halo = exp(-hp / (uR * 1.8 + 60.));
        float wide = 1. / (1. + pow(hp / (uR * 4. + 160.), 2.));
        vec3 corona = photo * mix(vec3(1., .86, .62), vec3(1.), uEmber) * uI * (inner * .45 + stream * .09 + halo * .008) * uCorona
                    + photo * min(uI, 6.) * wide * .0025;
        col += corona;

        if(r < 1.){
          vec3 n = vec3(d / uR, sqrt(max(0., 1. - r * r)));
          n.y = -n.y;
          // slow rotation of the star
          float ca = cos(uT * .012), sa = sin(uT * .012);
          n.xz = mat2(ca, sa, -sa, ca) * n.xz;
          float mu = sqrt(max(0., 1. - r * r));
          float s = surface(n, uR);
          float Tl = uTemp * (.84 + .16 * mu) * (1. + .09 * (s - .6));
          float limb = .28 + .72 * pow(mu, .6);
          vec3 c = sunHue(Tl) * uI * limb * (.06 + 1.5 * s * s);
          float m = smoothstep(1., 1. - 1.6 * aa / uR, r);
          col = mix(col, c, m);
        }

        // -------- the Earth: night side, its sunlit atmosphere, its last lights
        vec2 pe = p - uEarth;
        float re = length(pe);
        float edge = re - uEarthR;                       // design px, < 0 inside
        vec2 de = pe / max(re, 1e-3);
        vec2 toSun = normalize(uSun - uEarth);
        float facing = dot(de, toSun);
        float lit = smoothstep(-.35, 1., facing);
        vec3 rimC = photo * mix(vec3(1.), vec3(.78, .92, 1.15), (1. - uEmber) * .5);
        if(edge < 2. * aa){
          float er = clamp(re / uEarthR, 0., 1.);
          vec3 n3 = vec3(pe / uEarthR, sqrt(max(0., 1. - er * er)));
          vec3 ec = bg * 1.5 + vec3(.0012, .0009, .002) * fbm(n3.xy * 5.);
          // twilight scattered just inside the limb
          ec += rimC * exp(edge / (10. + 18. * lit)) * (.02 + .3 * lit * lit) * uRim * .05;
          // night lights: clustered on land, going out as the ages pass
          if(uLife > 0.){
            float land = smoothstep(.48, .62, fbm(n3 * 3.1 + 1.7));
            float clus = smoothstep(.45, .8, fbm(n3 * 16. + 4.2));
            vec3 q = n3 * 260.;
            vec3 id = floor(q);
            vec3 h = hash33(id);
            vec3 pt = id + .2 + .6 * h;
            float dd = length(q - pt);
            float city = exp(-dd * dd * 16.) * step(.72, h.x) * (.3 + 1.6 * h.y * h.y);
            float glow = clus * land * .006;
            ec += uEmberC * vec3(1., 1.35, 1.6) * (city * land * clus * 1.6 + glow) * uLife * smoothstep(.0, .25, n3.z);
          }
          float em = smoothstep(aa, -aa, edge);
          col = mix(col, ec, em);
        }
        // the atmosphere's thin bright line, brightest where the sunlight grazes it
        float w = mix(2., 6., lit);
        float line = exp(-pow(max(edge, -1.5) / w, 2.)) * smoothstep(-2.5, 0., edge);
        float haze = exp(-max(edge, 0.) / (30. + 40. * lit)) * smoothstep(-3., 0., edge);
        col += rimC * uRim * (line * (.06 + .94 * lit * lit) + haze * .025 * lit);

        fragColor = vec4(col, 1.);
      }`,
      {
        uView: new THREE.Vector4(0, 0, 1920, 1080),
        uSun: new THREE.Vector2(640, 380),
        uEarth: new THREE.Vector2(1720, 1520),
        uR: 70,
        uEarthR: 900,
        uTemp: 5800,
        uI: 20,
        uF: 14,
        uT: 0,
        uStars: 1,
        uLife: 1,
        uEmber: 0,
        uRim: 5,
        uCorona: 1,
        uBg: ctx.color('bg', 'srgb'),
        uEmberC: ctx.color('accent'),
      },
    );
    const hdr = ctx.target({ depth: false });

    // ------------------------------------------------------------ scrim
    // soft dark ellipses behind the text block and the chyron (sRGB, over post)
    const scrim = ctx.pass(
      `uniform vec4 uView; uniform vec3 uBg; uniform float uA, uB;
      void main(){
        vec2 p = vec2(uView.x + vUv.x * uView.z, uView.y + (1. - vUv.y) * uView.w);
        float e1 = length((p - vec2(560., 195.)) / vec2(860., 250.));
        float a = uA * .6 * (1. - smoothstep(.3, 1., e1));
        float e2 = length((p - vec2(250., 978.)) / vec2(380., 120.));
        a = max(a, uB * .45 * (1. - smoothstep(.25, 1., e2)));
        fragColor = vec4(uBg * a, a);
      }`,
      { uView: new THREE.Vector4(0, 0, 1920, 1080), uBg: ctx.color('bg', 'srgb'), uA: 0, uB: 0 },
      { blending: 'normal' },
    );

    // ------------------------------------------------------------ text
    const ui = ctx.layer();
    const line1 = ctx.text('Our Sun is about halfway through its life.', {
      font: 'sans', weight: 300, size: 56, x: 120, y: 170, align: 'left', maxWidth: 1600,
    });
    const line2 = ctx.text('IN ABOUT 5 BILLION YEARS', {
      font: 'mono', size: 24, color: theme.accent2, letterSpacing: 0.25, x: 120, y: 160, align: 'left',
    });
    const line3 = ctx.text('it swells into a red giant.', {
      font: 'sans', weight: 300, size: 64, x: 120, y: 240, align: 'left',
    });
    ui.add(line1.mesh, line2.mesh, line3.mesh);

    // ------------------------------------------------------------ the chyron
    const CHY = [
      { t: -1, s: 'T + 13.8 BILLION YEARS' },
      { t: 1.6, s: 'T + 15 BILLION YEARS' },
      { t: 2.7, s: 'T + 17 BILLION YEARS' },
      { t: 3.8, s: 'T + ~19 BILLION YEARS' },
    ];
    const a2 = ctx.color('accent2', 'srgb');
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(12.25, 13.75, 96),
      new THREE.MeshBasicMaterial({ color: a2, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthTest: false }),
    );
    ring.position.set(100, 981, 0);
    const handGeo = new THREE.PlaneGeometry(1.5, 10);
    handGeo.translate(0, -5, 0); // from the centre toward 12 o'clock (y points down on screen)
    const hand = new THREE.Mesh(handGeo, new THREE.MeshBasicMaterial({ color: a2, transparent: true, side: THREE.DoubleSide, depthTest: false }));
    hand.position.set(100, 981, 0);
    const stamp = ctx.text(CHY[0].s, { font: 'mono', size: 24, letterSpacing: 0.2, color: theme.accent2, x: 128, y: 990, align: 'left', anchor: 'baseline' });
    ui.add(ring, hand, stamp.mesh);
    let stampIdx = -1;

    const outE = ctx.ease.out3;
    let satV = 1, growV = 0;

    return {
      update(s) {
        const t = s.t;

        // ---- the swelling
        const g = s.k(1, 0.3, 4.4, 'in2');
        const hold = s.k(2, 0, 2.6, 'io2');
        const breathe = 1 + 0.012 * Math.sin(t * 0.37) + 0.006 * Math.sin(t * 0.91);
        const R = M.logLerp(70, 2600, g) * (1 + 0.07 * hold) * breathe;
        const cool = s.k(1, 0.3, 4.0, 'io2');
        const temp = M.lerp(5800, 3200, cool);
        const I = M.logLerp(14, 1.4, s.k(1, 0.6, 4.4, 'io2'));
        satV = 1 + 0.3 * g;
        growV = g;
        const F = M.lerp(15, 7.5, s.k(1, 0.3, 4.4, 'io2'));

        // ---- camera: slow crane settling down from the last scene, hand-held breath
        const settle = 1 - (0.45 * ctx.ease.out2(s.enter) + 0.55 * s.k(0, 0, 2.8, 'out3'));
        const sx = Math.sin(t * 0.11) * 6 + Math.sin(t * 0.29 + 1.3) * 2.2;
        const sy = Math.cos(t * 0.13) * 4 + Math.sin(t * 0.23 + 0.4) * 1.6;
        const sunX = 640 + sx * 0.35, sunY = 380 + sy * 0.35 - settle * 30;
        const eX = 1720 + sx * 1.6, eY = 1520 + sy * 1.6 - settle * 110;

        sky.set({
          uSun: sky.u.uSun.value.set(sunX, sunY),
          uEarth: sky.u.uEarth.value.set(eX, eY),
          uView: sky.u.uView.value.set(view.x0, view.y0, view.w, view.h),
          uR: R,
          uTemp: temp,
          uI: I,
          uF: F,
          uT: t,
          uStars: 1 - s.k(1, 0.3, 2.2, 'io2'),
          uLife: 1 - s.k(1, 0.2, 1.6, 'io2'),
          uEmber: s.k(1, 0.8, 4.4, 'io2'),
          uRim: M.lerp(3.5, 7, g),
          uCorona: M.lerp(1, 0.55, g),
        });
        scrim.set({
          uView: scrim.u.uView.value.set(view.x0, view.y0, view.w, view.h),
          uA: s.k(1, 1.0, 3.6, 'io2'),
          uB: s.k(1, 2.0, 4.2, 'io2'),
        });

        // ---- text
        line1.show(s.k(0, 0.3, 2.3), { style: 'rise', by: 'word', stagger: 0.5 });
        line1.opacity = 1 - s.k(1, 0, 0.45, 'io2');
        line2.show(s.k(1, 0.4, 1.6), { style: 'blur', by: 'char', stagger: 0.55 });
        line3.show(s.k(1, 2.8, 4.2), { style: 'rise', by: 'word', stagger: 0.5 });

        // ---- the chyron (identical in every scene)
        const fade = s.enter * (1 - s.exit);
        const lt1 = s.on(1) ? s.lt(1) : -2;
        let idx = 0;
        for (let i = 1; i < CHY.length; i++) if (lt1 >= CHY[i].t) idx = i;
        if (idx !== stampIdx) {
          stamp.set(CHY[idx].s);
          // engine workaround: three caches an instanced geometry's first instance
          // count, so a longer string set later would lose its last glyphs
          delete stamp.mesh.geometry._maxInstanceCount;
          stampIdx = idx;
        }
        const since = idx === 0 ? 1 : M.clamp((lt1 - CHY[idx].t) / 0.25, 0, 1);
        stamp.show(since, { style: 'rise', by: 'all', stagger: 0 });
        stamp.opacity = fade;
        for (let i = 1; i < CHY.length; i++) s.cue('tick', lt1 >= CHY[i].t, { id: 'chy' + i, gain: 0.25 });
        const sec = Math.floor(t);
        const step = outE(M.clamp((t - sec) / 0.12, 0, 1));
        hand.rotation.z = ((sec - 1 + step) * 6 * Math.PI) / 180;
        ring.material.opacity = 0.7 * fade;
        hand.material.opacity = fade;

        // ---- sound
        s.cue('riser', s.on(1) && s.lt(1) >= 0.2, { gain: 0.4, dur: 4 });
        s.cue('impact', s.on(1) && s.lt(1) >= 4.2, { gain: 0.5, dur: 2.5 });
        s.cue('burn', s.on(2) && s.lt(2) >= 0.2, { gain: 0.25, dur: 2.4 });
        const k0 = s.k(0, 0, 2.8, 'io2');
        s.amb('hum', 0.35 * k0 * (1 - 0.7 * s.k(1, 0, 2.0)));
        s.amb('tension', (0.1 + 0.5 * s.k(1, 0, 4.4, 'lin')) * (1 - s.k(2, 0, 1.6)));
        s.amb('drone', 0.4 * s.k(2, 0, 1.6));
      },
      render(target) {
        const sat = satV, bloomV = 1 - 0.4 * growV;
        sky.render(hdr);
        ctx.post(hdr, target, { threshold: 0.9, halation: 0.5, vignette: 0.5, grain: 0.04, tone: 'aces', saturation: sat, bloom: bloomV });
        scrim.render(target, false);
        ctx.draw(ui, view.cam, target, { clear: false });
      },
    };
  },
};
