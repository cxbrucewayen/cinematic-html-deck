// Scene 8: forever. Time runs out of things to count: the chyron's hand stops
// in the dark. Then a heartbeat, a spark, and a candle flame blooms in macro:
// a living teardrop of fire over a cream wax candle, heat shimmer above it,
// out-of-focus motes drifting around it. The universe has forever; you have now.
// Pattern: one full-screen HDR shader (flame + candle + bokeh) -> post -> 2-D layer.

const FLAME = /* glsl */ `
uniform vec4 uView;            // visible design rect: x0 y0 x1 y1
uniform float uT, uScale, uOn, uSpark, uHeart, uLight, uZoom;
uniform vec2 uDrift;
uniform vec3 uBg, uEmber, uAqua;

const vec2 PIV = vec2(960., 600.);   // camera pivot (design px)
const float BASEY = 676.;            // flame base line (design px, y down)
const float WICKTOP = 660.;
const float H0 = 236.;               // flame height (px)
const float W0 = 50.;                // flame half width at its widest (px)

// teardrop profile: rounded at the bottom, tapering to a point, widest at ~28%
float prof(float s){
  s = clamp(s, 0., 1.);
  return pow(s, .42) * pow(1. - s, 1.05) / .415;
}

// slow, organic flicker shared by the flame and the light it casts
float breath(float t){
  float b = .035 * sin(t * 1.7) + .022 * sin(t * 2.9 + 1.) + .05 * (vnoise(vec2(t * 1.25, 3.1)) - .5);
  float gust = smoothstep(.62, .9, vnoise(vec2(t * .33, 9.4)));
  b += gust * .045 * sin(t * 15.) ;
  return 1. + b;
}

// flame emission at design point P (y down), time t
vec3 flame(vec2 P, float t, float sc, float br, out float dens){
  dens = 0.;
  // local coords, y up, origin at the base centre, scaled about the wick tip
  vec2 q = vec2(P.x - 960., BASEY - P.y);
  vec2 piv = vec2(0., BASEY - WICKTOP);
  q = (q - piv) / sc + piv;
  float H = H0 * br;
  float h = q.y / H;
  float hh = clamp(h, 0., 1.2);
  // sideways sway, growing with height, travelling upward (the tip lags the body)
  float gust = smoothstep(.62, .9, vnoise(vec2(t * .33, 9.4)));
  float sway = 7. * sin(t * 1.05 - hh * 2.2) + 4. * sin(t * 2.3 + .7 - hh * 3.4)
             + 18. * (fbm(vec2(hh * 1.6 - t * 1.4, t * .31)) - .5)
             + gust * 6. * sin(t * 11. - hh * 6.);
  float x = q.x - sway * hh * hh;
  // fine turbulence licking up the edges
  float lick = vnoise(vec2(hh * 7. - t * 6.5, sign(x) * 4. + t * .4)) - .5;
  x *= 1. + lick * .22 * hh;
  float s = (h + .07) / 1.07;
  float w = W0 * (1. - .3 * (br - 1.)) * prof(s);
  float d = abs(x) / max(w, .001);
  if (s <= 0. || s >= 1.) d = 9.;
  float body = 1. - smoothstep(.55, 1.02, d);
  body *= smoothstep(-.02, .05, s);

  // luminous (soot) zone: a second, narrower teardrop starting higher
  float s2 = (h - .085) / .93;
  float d2 = abs(x) / max(.8 * W0 * prof(s2), .001);
  if (s2 <= 0. || s2 >= 1.) d2 = 9.;
  float lum = (1. - smoothstep(.25, 1., d2)) * smoothstep(0., .09, s2);
  // hottest core
  float s3 = (h - .12) / .58;
  float d3 = abs(x) / max(.5 * W0 * prof(s3), .001);
  if (s3 <= 0. || s3 >= 1.) d3 = 9.;
  float core = 1. - smoothstep(0., 1., d3);
  core *= core;

  // colours
  float T = mix(1900., 1200., smoothstep(.1, 1., d));
  vec3 fringe = blackbody(T) * body * (1.5 + 1.3 * smoothstep(.4, 1., s)) * (.15 + .85 * smoothstep(.04, .3, s));
  vec3 gold = mix(vec3(1., .5, .13), vec3(1., .3, .05), smoothstep(.4, 1., s2));
  lum *= .82 + .36 * fbm(vec2(x * .06 + 3., h * 5. - t * 3.2));
  vec3 lumC = gold * lum * 2.3 * (1. - .35 * smoothstep(.7, 1., s2));
  vec3 coreC = vec3(1., .84, .55) * core * 4.;
  // blue base: a cup around the bottom, strongest at the edges, below the luminous zone
  vec3 blue = mix(uAqua, vec3(.02, .12, 1.), .75);
  float cup = body * (1. - smoothstep(.0, .21, s)) * (.35 + .65 * smoothstep(.15, .9, d)) * (1. - lum);
  vec3 blueC = blue * cup * 2.8;
  dens = clamp(body * .6 + lum, 0., 1.);
  return fringe + lumC + coreC + blueC;
}

void main(){
  // design-space position of this pixel, then the slow camera (push + drift)
  vec2 P0 = vec2(mix(uView.x, uView.z, vUv.x), mix(uView.w, uView.y, vUv.y));
  vec2 P = PIV + (P0 - PIV) / uZoom + uDrift;
  float t = uT;
  float br = breath(t);
  float L = uLight * (.88 + 1.6 * (br - 1.));      // light the flame casts, flickering with it
  vec2 F = vec2(960., 590.);                          // optical centre of the flame

  // heat shimmer: everything seen above the flame wobbles
  float above = smoothstep(470., 330., P.y) * smoothstep(170., 60., abs(P.x - 960.)) * smoothstep(60., 220., P.y);
  vec2 sh = vec2(fbm(vec2(P.x * .035, P.y * .02 + t * 2.4)) - .5, fbm(vec2(P.x * .03 + 7., P.y * .025 + t * 1.9)) - .5);
  vec2 Ps = P + sh * 14. * above * uOn;

  // the stage: near black with a breath of violet
  vec3 c = uBg * (1. + .35 * (fbm(vec3(P0 * .0025, t * .05)) - .5));

  // warm air around the flame
  float r = length((Ps - F) * vec2(1., .9));
  c += uEmber * L * (.3 * exp(-r / 70.) + .03 * exp(-r / 230.) + .005 * exp(-r / 700.));

  // a faint rising heat plume above the tip, whose structure shows the shimmer
  float plume = smoothstep(450., 330., Ps.y) * smoothstep(120., 0., abs(Ps.x - 960. - 6. * sin(t * .7 + Ps.y * .01)) );
  plume *= fbm(vec2(Ps.x * .02, Ps.y * .012 + t * 1.1)) * smoothstep(120., 300., Ps.y);
  c += uEmber * plume * .05 * L;

  // ---- the candle --------------------------------------------------------
  vec2 rc = vec2(960., 704.);          // centre of the top rim ellipse
  float rx = 196., ry = 19.;
  vec2 e = (P - rc) / vec2(rx, ry);
  float er = length(e);
  float side = abs(P.x - 960.) / rx;
  float frontY = rc.y + ry * sqrt(max(0., 1. - side * side));   // front lip
  float topMask = 1. - smoothstep(.97, 1.03, er);
  // wall: below the front lip, inside the silhouette, soft (out of focus) downwards
  float depth = max(0., P.y - frontY);
  float wallEdge = 1. - smoothstep(rx - 2. - depth * .03, rx + 2. + depth * .05, abs(P.x - 960.));
  float wallMask = wallEdge * smoothstep(-1.5, 1.5, P.y - frontY);
  vec3 cream = vec3(1., .66, .36);
  vec3 amber = vec3(1., .3, .06);
  // light falling on the top from the flame
  float dl = length(P - vec2(960., 620.));
  float lit = L / (1. + pow(dl / 125., 2.));
  // top surface: a molten pool in the middle, a raised translucent rim around it
  float pool = 1. - smoothstep(.72, .8, er);
  vec3 topC = cream * .7 * lit;
  topC = mix(topC, amber * .5 * lit + cream * .12 * lit, pool);
  // the rim glows: light passing through thin wax
  float rimBand = smoothstep(.72, .86, er) * (1. - smoothstep(.95, 1.02, er));
  topC += mix(cream, amber, .35) * rimBand * lit * (.6 + .5 * smoothstep(0., .5, e.y));
  // reflection of the flame in the pool (squashed, wobbling)
  vec2 rf = (P - vec2(960. + 2. * sin(t * 1.3), 708.)) / vec2(11., 4.2);
  topC += vec3(1., .66, .3) * exp(-dot(rf, rf)) * 2.2 * uOn * pool * br;
  c = mix(c, topC, topMask);
  // wall: subsurface glow near the top, cylinder shading, falling into darkness
  float cyl = sqrt(max(0., 1. - side * side));
  float sss = exp(-depth / 34.) * 1.1 + exp(-depth / 90.) * .05;
  vec3 wallC = mix(amber, cream, exp(-depth / 12.)) * sss * (.2 + .8 * cyl) * L * .5;
  // a faint highlight down the left side where the flame catches the curve
  wallC += cream * .012 * L * exp(-pow((P.x - 960. + rx * .45) / 26., 2.)) * exp(-depth / 260.);
  c = mix(c, wallC + uBg * .3, wallMask * (1. - topMask));

  // ---- the wick ----------------------------------------------------------
  float wy = clamp((P.y - WICKTOP) / (rc.y - WICKTOP), 0., 1.);     // 0 at the tip, 1 at the base
  float bend = (1. - smoothstep(0., .45, wy)) * 3.5;               // curls at the top
  float wx = abs(P.x - 960. - bend);
  float wickM = (1. - smoothstep(1.4, 2.6, wx)) * smoothstep(WICKTOP - 3., WICKTOP + 1., P.y) * (1. - smoothstep(rc.y - 2., rc.y + 2., P.y));
  vec3 fl = vec3(0.);
  float dens = 0.;
  if (uScale > .001) fl = flame(P, t, uScale, br, dens) * uOn;
  c += fl * (1. - wickM * .85);
  c = mix(c, vec3(.006, .004, .003), wickM * .85);
  // glowing ember at the tip of the wick
  vec2 tip = vec2(960. + 3.5, WICKTOP + 1.);
  float te = length(P - tip);
  c += vec3(1., .3, .06) * uOn * (2.2 * exp(-te * te / 6.) + .3 * exp(-te / 6.));

  // ---- the spark and the heartbeat ----------------------------------------
  float sr = length(P - vec2(960., WICKTOP - 4.));
  c += vec3(1., .82, .55) * uSpark * (40. * exp(-sr * sr / 10.) + 3. * exp(-sr / 18.) + .25 * exp(-sr / 120.));
  c += uEmber * uHeart * (.35 * exp(-sr / 40.) + .04 * exp(-sr / 200.));

  // ---- out-of-focus motes drifting in the warm air -------------------------
  vec3 motes = vec3(0.);
  for (int i = 0; i < 40; i++){
    float fi = float(i);
    vec3 hsh = hash33(vec3(fi * 1.37, fi * 7.11 + 3., 11.7));
    vec3 hs2 = hash33(vec3(fi * 4.9 + 2., 5.3, fi * .73));
    float z = mix(.25, 1., hsh.z);                  // 1 far, small; .25 near, big and soft
    float rad = mix(70., 9., z) * (.75 + .5 * hs2.x);
    float span = 1400.;
    float y = mod(hsh.y * span - t * mix(9., 3., z) * (.6 + .8 * hs2.y), span) + 60. - (span - 1080.) * .5;
    float x = hsh.x * 2100. - 90. + 26. * sin(t * (.12 + .1 * hs2.z) + fi);
    vec2 mp = vec2(x, y) + uDrift * (1. / z - 1.) * 1.5;
    float md = length(Ps - mp);
    float disc = 1. - smoothstep(rad * .78, rad, md);
    disc *= .65 + .35 * smoothstep(rad * .3, rad * .95, md);      // bokeh: brighter rim
    float ml = 1. / (1. + pow(length(mp - F) / 420., 2.));          // lit by the flame
    float tw = (.7 + .3 * sin(t * (.6 + hs2.y) + fi * 2.)) * (.25 + .75 * hs2.y * hs2.y);
    vec3 mc = mix(vec3(1., .42, .12), vec3(1., .68, .32), hs2.z);
    motes += mc * disc * ml * tw * mix(.04, .3, z) / (rad * .03 + .5);
  }
  // keep the words clear: motes dim where the lines sit
  float band = smoothstep(90., 150., P0.y) * (1. - smoothstep(330., 400., P0.y)) * (1. - smoothstep(560., 720., abs(P0.x - 960.)));
  c += motes * uLight * (1. - .85 * band);

  fragColor = vec4(c, 1.);
}`;

export default {
  id: 'forever',
  title: 'You have now',
  transition: { type: 'black', dur: 2.0, sound: null },
  music: { mood: 'none' },
  beats: [
    { dur: 3.2, delay: 2.0, hold: 2.8, notes: 'And then there is nothing left to happen. When nothing changes any more, time has nothing left to measure.' },
    { dur: 3.8, hold: 2.6, notes: 'The universe has all the time there is. Trillions upon trillions of years.' },
    { dur: 2.8, hold: 3.0, notes: 'You have something rarer. You have now: a few heartbeats in the very last instant of a very long day.' },
    { dur: 2.2, hold: 3.6, notes: 'Thank you for spending these three minutes of it here.' },
  ],
  create(ctx) {
    const { THREE, view, theme, M, ease } = ctx;

    const fx = ctx.pass(ctx.GLSL.noise + ctx.GLSL.color + FLAME, {
      uView: new THREE.Vector4(0, 0, 1920, 1080),
      uT: 0, uScale: 0, uOn: 0, uSpark: 0, uHeart: 0, uLight: 0, uZoom: 1,
      uDrift: new THREE.Vector2(),
      uBg: ctx.color('bg'), uEmber: ctx.color('accent'), uAqua: ctx.color('accent2'),
    });
    const hdr = ctx.target({ depth: false });

    // ---- 2-D layer: words and the chyron -----------------------------------
    const ui = ctx.layer();
    const nothing = ctx.text('Nothing left to change. Nothing left to count.', {
      font: theme.display, weight: 300, size: 46, color: theme.ink, opacity: 0.86, x: 960, y: 540, align: 'center',
    });
    const forever = ctx.text('The universe has forever.', {
      font: theme.display, weight: 300, size: 76, color: theme.ink, x: 960, y: 210, align: 'center',
    });
    const now = ctx.text('You have now.', {
      font: theme.display, weight: 300, size: 110, color: theme.accent, x: 960, y: 330, align: 'center',
    });
    const thanks = ctx.text('THANK YOU FOR THESE THREE MINUTES', {
      font: 'mono', size: 24, color: theme.muted, letterSpacing: 0.35, x: 960, y: 960, align: 'center',
    });
    ui.add(nothing.mesh, forever.mesh, now.mesh, thanks.mesh);

    // THE CHYRON (identical in every scene)
    const aqua = ctx.color('accent2', 'srgb');
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(12.25, 13.75, 72),
      new THREE.MeshBasicMaterial({ color: aqua, transparent: true, opacity: 0.7, depthTest: false, side: THREE.DoubleSide }),
    );
    ring.position.set(100, 981, 0);
    const handGeo = new THREE.PlaneGeometry(1.5, 10);
    handGeo.translate(0, -5, 0); // from the centre "up" (y down in design space) to radius 10
    const hand = new THREE.Mesh(handGeo, new THREE.MeshBasicMaterial({ color: aqua, transparent: true, depthTest: false, side: THREE.DoubleSide }));
    hand.position.set(100, 981, 0);
    const MAIN = 24;
    const chy = ctx.text('T + 10', { font: 'mono', size: MAIN, letterSpacing: 0.2, color: theme.accent2, x: 128, y: 990, anchor: 'baseline' });
    const chyExp = ctx.text('100', { font: 'mono', size: MAIN * 0.6, letterSpacing: 0.2, color: theme.accent2, x: 128 + chy.width, y: 990 - MAIN * 0.4, anchor: 'baseline' });
    const chyTail = ctx.text(' YEARS', { font: 'mono', size: MAIN, letterSpacing: 0.2, color: theme.accent2, x: chyExp.x + chyExp.width, y: 990, anchor: 'baseline' });
    ui.add(ring, hand, chy.mesh, chyExp.mesh, chyTail.mesh);
    let chyStr = 'T + 10';

    const handAngle = (t) => {
      const f = t - Math.floor(t);
      return (Math.floor(t) - 1 + ease.out3(M.clamp(f / 0.12, 0, 1))) * 6 * M.DEG;
    };

    return {
      update(s) {
        // ---- flame timeline (beat 2: heartbeat 0.4 s, spark 0.7 s, bloom) ----
        const lt1 = s.lt(1);
        const ign = s.k(1, 0.7, 2.5, 'lin');
        const grow = ign <= 0 ? 0 : 0.05 + 0.95 * ease.outBack(ign, 1.4);
        const on = M.smooth(M.clamp((lt1 - 0.7) / 0.12, 0, 1)) * (s.on(1) ? 1 : 0);
        const spark = lt1 > 0.66 ? Math.exp(-Math.max(0, lt1 - 0.72) * 5) * M.smooth(M.clamp((lt1 - 0.66) / 0.06, 0, 1)) : 0;
        const heart = lt1 > 0.38 ? Math.exp(-Math.max(0, lt1 - 0.44) * 6) * M.smooth(M.clamp((lt1 - 0.38) / 0.06, 0, 1)) : 0;
        const light = s.k(1, 0.7, 3.2, 'out2') * (0.55 + 0.45 * grow);
        // slow, heavy camera: a push toward the flame across the last beats, breathing on s.t
        const live = s.k(1, 0.7, 3.8, 'io2');
        const zoom = 1 + 0.035 * live + 0.03 * s.k(2, 0, 2.8, 'io2') + 0.025 * s.k(3, 0, 2.2, 'io2') + 0.008 * Math.sin(s.t * 0.16) * live;
        fx.u.uDrift.value.set(
          (7 * Math.sin(s.t * 0.19) + 3 * Math.sin(s.t * 0.37 + 2)) * live,
          (4 * Math.sin(s.t * 0.15 + 1) + 2 * Math.sin(s.t * 0.41)) * live,
        );
        fx.u.uView.value.set(view.x0, view.y0, view.x1, view.y1);
        fx.set({ uT: s.t, uScale: grow, uOn: on, uSpark: spark, uHeart: heart * (s.on(1) ? 1 : 0), uLight: light, uZoom: zoom });

        // ---- words ----
        nothing.show(s.k(0, 0.8, 1.6, 'io2') * (1 - s.k(1, 0, 0.6, 'io2')), { style: 'fade', by: 'all' });
        forever.show(s.k(1, 2.0, 3.6, 'lin'), { style: 'rise', by: 'word', stagger: 0.5 });
        now.show(s.k(2, 0.3, 2.2, 'lin'), { style: 'focus', by: 'char', stagger: 0.4 });
        thanks.show(s.k(3, 0.2, 1.8, 'lin'), { style: 'fade', by: 'char', stagger: 0.5 });

        // ---- the chyron ----
        const nowP = s.k(2, 2.0, 2.25, 'out2');
        const want = nowP > 0 ? 'NOW' : 'T + 10';
        if (want !== chyStr) {
          chy.set(want);
          chyStr = want;
          // three.js caches the instance count of the first draw; a longer string would lose glyphs
          delete chy.mesh.geometry._maxInstanceCount;
        }
        const frame = s.enter * (1 - s.exit);
        let vis;
        let th;
        if (nowP > 0) {
          vis = nowP;
          chy.show(nowP, { style: 'rise', by: 'all' });
          chyExp.mesh.visible = chyTail.mesh.visible = false;
          th = s.t;
        } else {
          vis = 1 - s.k(0, 2.4, 3.2, 'io2');
          chy.show(1, { style: 'fade', by: 'all' });
          chyExp.mesh.visible = chyTail.mesh.visible = true;
          th = s.t - Math.max(0, s.lt(0) - 1.6); // the hand stops at 1.6 s and stays
        }
        chy.opacity = chyExp.opacity = chyTail.opacity = vis * frame;
        ring.material.opacity = 0.7 * vis * frame;
        hand.material.opacity = vis * frame;
        hand.rotation.z = handAngle(Math.max(0, th));

        // ---- sound ----
        s.cue('tick', s.lt(0) >= 1.6, { id: 'stop', gain: 0.35 });
        s.cue('thud', lt1 >= 0.4, { gain: 0.45 });
        s.cue('air', lt1 >= 0.7, { gain: 0.2, dur: 2 });
        s.cue('chime', s.k(2, 0.4, 0.45) > 0, { gain: 0.45, degree: 0 });
        s.cue('tick', nowP > 0, { id: 'now', gain: 0.25 });
        s.cue('bell', s.k(3, 0.3, 0.35) > 0, { gain: 0.4, degree: 0 });
        if (s.on(1)) s.amb('hum', 0.15 * s.k(1, 0.7, 2.2));
      },
      render(target) {
        fx.render(hdr);
        ctx.post(hdr, target, { bloom: 1.1, threshold: 0.75, halation: 0.6, vignette: 0.6, grain: 0.04, tone: 'agx', saturation: 1.12 });
        ctx.draw(ui, view.cam, target, { clear: false });
      },
    };
  },
};
