// Scene 1: Looking Back. A real-feeling night sky drawn in one HDR shader:
// three parallax layers of hashed stars that fade up brightest-first (eyes
// adjusting to the dark), a faint Milky Way band (cool dust, warm core), the
// whole sky turning imperceptibly around an off-screen pole. On beat 2 the
// star right of the title flares and sends out a thin gold ring: the first
// photon of the talk. Text on a 2-D layer on top.
export default {
  id: 'title',
  title: 'Looking Back',
  transition: { type: 'black', dur: 1.2 },
  music: { mood: 'dream' },
  beats: [
    {
      dur: 2.8,
      notes:
        'Think of the last time you stood under a really dark sky. Thousands of stars, the faint band of the Milky Way. It feels like a photograph of right now.',
    },
    {
      dur: 1.8,
      notes:
        "It isn't. Every point of light up there is a message that left a long time ago. Tonight I want to show you how long.",
    },
  ],
  create(ctx) {
    const { THREE, view, theme } = ctx;

    const sky = ctx.pass(
      ctx.GLSL.noise + ctx.GLSL.color + `
      uniform float uT, uReveal, uMilky, uFlare, uRing, uRingA, uAspectFix;
      uniform vec2 uHero, uDrift;
      uniform vec3 uWarm, uCool, uBg;

      const vec2 PIVOT = vec2(-.6, 1.2);
      // Milky Way band: lower left -> upper right
      const vec2 BDIR = vec2(.8829, .4695);          // ~28 deg
      const vec2 BC = vec2(.0, -.13);                 // passes a little below the centre
      float bandS(vec2 p){ vec2 d = p - BC; return dot(d, vec2(-BDIR.y, BDIR.x)); }
      float bandA(vec2 p){ return dot(p - BC, BDIR); }
      float bandMask(vec2 p){
        float s = bandS(p), a = bandA(p);
        float w = .15 + .045 * sin(a * 3.1 + 1.3) + .03 * sin(a * 7.3);
        return exp(-s * s / (w * w));
      }

      // one star layer: hashed cell grid, star at a jittered point of each cell.
      // lo/hi: brightness range of this layer (0..1 of the whole sky's rank)
      vec3 starLayer(vec2 p, float cells, float prob, float lo, float hi, float seed, float px, bool glints, float band){
        vec3 acc = vec3(0.);
        vec2 g = p * cells;
        vec2 id0 = floor(g);
        int R = glints ? 1 : 0;
        for(int j = -1; j <= 1; j++) for(int i = -1; i <= 1; i++){
          if(abs(i) > R || abs(j) > R) continue;
          vec2 id = id0 + vec2(float(i), float(j));
          vec3 h = hash33(vec3(id, seed));
          float h2 = hash12(id + seed * 17.31);
          float pr = prob + band * .45 * bandMask(id / cells);
          if(h.z > pr) continue;
          vec2 sp = (id + .22 + .56 * h.xy) / cells;
          vec2 d = (p - sp) / px;                           // in pixels
          float r2 = dot(d, d);
          // brightness: most faint, a few bright
          float u = fract(h2 * 7.13 + h.z * 3.7);
          float b = mix(lo, hi, pow(u, 2.2));
          // eyes adjusting: brightest first
          float vis = smoothstep(1. - b, 1. - b + .22, uReveal * 1.22);
          if(vis <= 0.) continue;
          float tw = 1. + (.18 + .3 * b) * sin(uT * (1.3 + 3. * h.x) + h2 * 60.) * sin(uT * (.7 + 1.9 * h.y) + h.x * 30.);
          float sig = mix(.75, 1.7, b);
          float I = mix(.07, 7., pow(b, 3.)) * tw;
          float core = exp(-r2 / (2. * sig * sig));
          float halo = glints ? exp(-sqrt(r2) / (2. + 5. * b)) * .04 * b * b : 0.;
          float gl = 0.;
          if(glints && b > .86){
            float L = 3. + 11. * (b - .86) / .14;
            vec2 a = abs(d);
            gl = (exp(-a.x / L) * exp(-a.y * a.y / .9) + exp(-a.y / L) * exp(-a.x * a.x / .9)) * .3 * smoothstep(.86, 1., b);
          }
          // temperature: mostly white, some warm, some blue
          float kel = mix(3400., 12000., pow(fract(h.y * 5.37 + h2), .8));
          vec3 col = mix(vec3(1.), blackbody(kel) / max(.001, max(blackbody(kel).r, max(blackbody(kel).g, blackbody(kel).b))), .55);
          acc += col * I * (core + halo + gl) * vis;
        }
        return acc;
      }

      void main(){
        vec2 q = (vUv - .5) * vec2(uRes.x / uRes.y, 1.);
        float px = 1. / uRes.y;
        // sidereal drift: rotate the sample point around an off-screen pole (top left)
        float ang = -uT * .0015 + .02;
        float cs = cos(ang), sn = sin(ang);
        vec2 p = PIVOT + mat2(cs, sn, -sn, cs) * (q - PIVOT);

        vec3 c = uBg;
        // faint sky glow, slightly lighter towards the horizon (bottom)
        c += uCool * .012 * smoothstep(.6, -.6, q.y) * uReveal;

        // Milky Way
        float m = bandMask(p);
        float a = bandA(p);
        vec2 wp = p + warp2(p * 1.6, uT * .004) * .25;
        float n1 = fbm(wp * 3.2 + 4.);
        float n2 = fbm(wp * 9. + 11.);
        float cloud = m * smoothstep(.25, .85, n1) * (.55 + .6 * n2);
        float lane = smoothstep(.48, .72, fbm(wp * 6. + vec2(2.7, 9.1))) * exp(-pow(bandS(p) / .06, 2.)) * .85;
        float core = exp(-pow((a + .62) / .32, 2.)) * exp(-pow(bandS(p) / .11, 2.));
        vec3 mw = uCool * cloud * .11 + uWarm * core * (.22 + .25 * n1) * (.6 + .6 * cloud);
        // unresolved star dust in the band
        float grit = pow(hash12(floor(p * uRes.y * .7)), 24.) * m * .8;
        mw += vec3(.9, .95, 1.) * grit * (.4 + .6 * n2);
        mw *= 1. - lane;
        c += mw * uMilky;

        // stars: three parallax layers (the camera breathes a little)
        c += starLayer(p + uDrift * .35, 105., .16, .0, .38, 1.7, px, false, 1.);
        c += starLayer(p + uDrift * .7, 34., .22, .28, .72, 7.3, px, false, .6);
        c += starLayer(p + uDrift, 8.5, .3, .6, 1., 13.9, px, true, 0.);

        // the hero star, right of the title (screen space) and its ring
        vec2 hd = (q - uHero) / px;
        float hr = length(hd);
        float hb = smoothstep(.0, .25, uReveal);
        float hI = (7. + 60. * uFlare) * hb;
        vec2 ha = abs(hd);
        float L = 7. + 30. * uFlare;
        float hglint = exp(-ha.x / L) * exp(-ha.y * ha.y / 1.2) + exp(-ha.y / L) * exp(-ha.x * ha.x / 1.2);
        vec3 heroCol = mix(vec3(1.), uWarm / max(uWarm.r, .001), .35 + .4 * uFlare);
        c += heroCol * (hI * (exp(-hr * hr / 4.5) + exp(-hr / 9.) * .06) + hglint * (1.6 + 14. * uFlare) * hb);
        c += uWarm * exp(-hr / 60.) * .25 * uFlare;

        // ring of light leaving it
        float rd = abs(hr * px - uRing);
        float ring = exp(-rd / (1.3 * px)) * 1. + exp(-rd / (14. * px)) * .1 + exp(-max(0., uRing - hr * px) / .07) * step(hr * px, uRing) * .03;
        c += uWarm * ring * uRingA;

        // a gentle scrim behind the text so it always reads
        vec2 tq = (q - vec2(0., .01)) / vec2(.75, .2);
        c *= 1. - .6 * exp(-dot(tq, tq) * 1.4);
        vec2 kq = (q - vec2(0., .135)) / vec2(.42, .035);
        c *= 1. - .7 * exp(-dot(kq, kq));

        fragColor = vec4(c * uReveal, 1.);
      }`,
      {
        uT: 0, uReveal: 0, uMilky: 0, uFlare: 0, uRing: 0, uRingA: 0, uAspectFix: 1,
        uHero: new THREE.Vector2(0.55, 0.06),
        uDrift: new THREE.Vector2(),
        uWarm: ctx.color('accent'),
        uCool: ctx.color('accent2'),
        uBg: ctx.color('bg'),
      },
    );
    const hdr = ctx.target({ depth: false });

    const ui = ctx.layer();
    const kicker = ctx.text('A SHORT TALK ABOUT STARLIGHT', {
      font: 'mono', size: 24, x: 960, y: 400, align: 'center', color: theme.muted, letterSpacing: 0.3,
    });
    const title = ctx.text('Looking Back', {
      font: theme.display, size: 180, x: 960, y: 520, align: 'center', anchor: 'middle', color: theme.ink, maxWidth: 1600,
    });
    const sub = ctx.text('Every time you look up, you see the past.', {
      font: theme.display, italic: true, size: 52, x: 960, y: 650, align: 'center', color: theme.accent, maxWidth: 1600,
    });
    ui.add(kicker.mesh, title.mesh, sub.mesh);

    // hero star: just right of the title, a little above its middle
    const heroX = Math.min(1760, 960 + title.width / 2 + 120);
    const heroY = 462;
    sky.set({ uHero: new THREE.Vector2((heroX - 960) / 1080, (540 - heroY) / 1080) });

    return {
      update(s) {
        const reveal = s.k(0, 0, 2.6, 'out2');
        const milky = s.k(0, 1.2, 2.8, 'io2');
        // flare: quick rise, settles to a slightly brighter star
        const flare = s.k(1, 0, 0.25, 'out2') * (1 - 0.75 * s.k(1, 0.25, 1.6, 'out3'));
        const ringP = s.k(1, 0.05, 1.8, 'out2');
        const ringA = Math.pow(1 - ringP, 1.4) * Math.min(1, ringP * 30) * 2.4;
        sky.set({
          uT: s.t,
          uReveal: reveal,
          uMilky: milky,
          uFlare: flare + 0.25 * s.k(1, 0.2, 1.2),
          uRing: ringP * 1.75,
          uRingA: ringA,
        });
        // the camera breathes: tiny parallax drift
        sky.u.uDrift.value.set(Math.sin(s.t * 0.11) * 0.006, Math.cos(s.t * 0.083) * 0.004);

        kicker.show(s.k(0, 0.5, 1.7), { style: 'fade', by: 'char', stagger: 0.6 });
        title.show(s.k(0, 0.8, 2.8), { style: 'focus', stagger: 0.5 });
        sub.show(s.k(1, 0.15, 1.8), { style: 'rise', by: 'word', stagger: 0.55 });

        s.cue('chime', s.k(1, 0, 0.05) > 0, { gain: 0.5 });
        s.amb('drone', 0.3 + 0.2 * reveal);
      },
      render(target) {
        sky.render(hdr);
        ctx.post(hdr, target, { bloom: 0.7, vignette: 0.45, grain: 0.03 });
        ctx.draw(ui, view.cam, target, { clear: false });
      },
    };
  },
};
