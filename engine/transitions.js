// engine/transitions.js: scene-to-scene transitions.
// A transition draws a mix of two display-ready images: A (the scene we leave)
// and B (the scene we enter), at progress p 0..1. Going backwards the deck plays
// the same transition from p = 1 to 0, faster. Colours are blended in linear light.
//
// A scene chooses how it is ENTERED:  transition: 'burn'  or  { type: 'wipe', dur: 1.4, angle: 30 }
// While a transition runs both scenes keep animating: they read s.enter / s.exit (0..1).
import * as THREE from 'three';
import { GLSL } from './glsl.js';
import { ease } from './math.js';

const HEAD = GLSL.noise + GLSL.color + /* glsl */ `
uniform sampler2D tA, tB; uniform float uP, uDir, uAspect, uSeed;
vec3 A(vec2 uv){ return toLin(texture(tA, uv).rgb); }
vec3 B(vec2 uv){ return toLin(texture(tB, uv).rgb); }
void outLin(vec3 c){ fragColor = vec4(toSrgb(c), 1.); }
`;

/** Every transition: default duration (s), shader body, default options, extra uniforms, sound. */
export const TRANSITIONS = {
  cut: { dur: 0.01, sound: null, frag: `void main(){ outLin(uP < .5 ? A(vUv) : B(vUv)); }` },

  fade: { dur: 0.9, sound: 'air', frag: `void main(){ outLin(mix(A(vUv), B(vUv), smoothstep(0., 1., uP))); }` },

  black: {
    dur: 1.2, sound: 'air',
    frag: `void main(){ float a = smoothstep(.5, 0., uP), b = smoothstep(.5, 1., uP); outLin(A(vUv) * a + B(vUv) * b); }`,
  },

  // soft directional wipe with a noisy, glowing edge
  wipe: {
    dur: 1.1, sound: 'swish', opts: { angle: 0, soft: 0.08, glow: 1 },
    uniforms: (o) => ({ uAngle: (o.angle * Math.PI) / 180, uSoft: o.soft, uGlow: o.glow }),
    frag: `uniform float uAngle, uSoft, uGlow;
    void main(){
      vec2 d = vec2(cos(uAngle), sin(uAngle));
      vec2 q = (vUv - .5) * vec2(uAspect, 1.);
      float span = abs(d.x) * uAspect * .5 + abs(d.y) * .5 + uSoft * 2.;
      float x = dot(q, d) / span * .5 + .5;
      x += (fbm(q * 4. + uSeed) - .5) * uSoft * 2.;
      float e = uP * (1. + uSoft * 4.) - uSoft * 2.;
      float m = smoothstep(e + uSoft, e - uSoft, x);
      float edge = exp(-pow((x - e) / (uSoft * .6 + 1e-3), 2.)) * uGlow * sin(uP * 3.14159);
      outLin(mix(A(vUv), B(vUv), m) + edge * vec3(1., .85, .7) * .6); }`,
  },

  // A rushes past the viewer while B comes up from depth
  zoom: {
    dur: 1.0, sound: 'whoosh', opts: { strength: 1 },
    uniforms: (o) => ({ uStr: o.strength }),
    frag: `uniform float uStr;
    vec3 radial(sampler2D t, vec2 uv, float s, float blur){
      vec2 c = vec2(.5); vec3 acc = vec3(0.);
      for(int i = 0; i < 12; i++){ float k = float(i) / 11.; vec2 u = c + (uv - c) / (s * (1. + blur * k)); acc += toLin(texture(t, clamp(u, 0., 1.)).rgb); }
      return acc / 12.; }
    void main(){
      float e = smoothstep(0., 1., uP);
      vec3 a = radial(tA, vUv, 1. + e * 2.5 * uStr, e * .25 * uStr);
      vec3 b = radial(tB, vUv, .55 + .45 * e, (1. - e) * .2 * uStr);
      float m = smoothstep(.3, .7, uP);
      outLin(mix(a, b, m) * (1. + sin(uP * 3.14159) * .25)); }`,
  },

  // A breaks into Voronoi shards that fall away
  shatter: {
    dur: 1.5, sound: 'shatter', opts: { cells: 9 },
    uniforms: (o) => ({ uCells: o.cells }),
    frag: `uniform float uCells;
    // nearest site id, distance to it, and edge distance (second - first)
    vec4 cellOf(vec2 p){ vec2 n = floor(p), f = fract(p); float d1 = 9., d2 = 9.; vec2 best = vec2(0.);
      for(int j = -1; j <= 1; j++) for(int i = -1; i <= 1; i++){ vec2 g = vec2(i, j); vec2 o = hash22(n + g); float d = length(g + o - f);
        if(d < d1){ d2 = d1; d1 = d; best = n + g + o; } else if(d < d2) d2 = d; }
      return vec4(best, d1, d2 - d1); }
    void main(){
      vec2 sc = vec2(uAspect, 1.) * uCells;
      vec2 p = vUv * sc;
      vec4 c = cellOf(p);
      vec2 site = c.xy;
      float h = hash12(floor(site * 7.1) + uSeed);
      // shards near the bottom go first, with a random delay
      float q = clamp(uP * 1.8 - h * .55 - (vUv.y) * .25, 0., 1.);
      float qq = q * q * (3. - 2. * q);
      float ang = (h - .5) * 5. * qq;
      float s = max(1. - qq, 1e-3);
      vec2 rel = p - site;
      rel = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * rel / s;
      vec2 src = site + rel;
      vec4 c2 = cellOf(src);
      vec3 col = B(vUv);
      if(q < .999 && distance(c2.xy, site) < 1e-3){
        vec2 uv = clamp(src / sc, 0., 1.);
        float crack = smoothstep(.0, .04, c2.w) ;
        float lit = .7 + .6 * dot(normalize(vec2(cos(ang + h * 6.), sin(ang + h * 6.))), vec2(.6, .8)) * qq;
        vec3 a = A(uv) * mix(1., lit, qq) * (1. - qq * .6);
        a = mix(vec3(1.2), a, mix(1., crack, smoothstep(0., .15, uP)));
        col = a; }
      outLin(col); }`,
  },

  // ink / burn: a noisy front eats A, with a hot rim
  burn: {
    dur: 1.6, sound: 'burn', opts: { scale: 2.2, color: [1, 0.45, 0.12] },
    uniforms: (o) => ({ uScale: o.scale, uRim: new THREE.Vector3(...o.color) }),
    frag: `uniform float uScale; uniform vec3 uRim;
    void main(){
      vec2 q = (vUv - .5) * vec2(uAspect, 1.);
      float n = fbm(q * uScale + uSeed) * .75 + (length(q) * .35);
      float e = uP * 1.25 - .1;
      float m = smoothstep(e - .02, e + .02, n);           // 1 = still A
      float rim = smoothstep(.09, 0., abs(n - e - .045)) * (1. - m);
      vec3 col = mix(B(vUv), A(vUv) * (1. - smoothstep(.12, 0., n - e) * .85), m);
      col += uRim * rim * 6.;
      outLin(col); }`,
  },

  // digital glitch: block offsets, channel split, scanlines; cuts at the middle
  glitch: {
    dur: 0.7, sound: 'glitch', opts: { amount: 1 },
    uniforms: (o) => ({ uAmt: o.amount }),
    frag: `uniform float uAmt;
    void main(){
      float k = sin(uP * 3.14159) * uAmt;
      float t = floor(uP * 24.);
      vec2 blk = floor(vUv * vec2(8., 24.));
      float r = hash12(blk + t + uSeed);
      vec2 uv = vUv;
      if(r < k * .5) uv.x += (hash12(blk.yx + t) - .5) * .25 * k;
      float split = .02 * k * (hash11(t) - .3);
      bool useB = uP > .5 ? hash12(blk + t * 3.) > k * .3 : hash12(blk + t * 3.) < k * .3;
      vec3 c = useB ? vec3(B(uv + vec2(split, 0.)).r, B(uv).g, B(uv - vec2(split, 0.)).b)
                    : vec3(A(uv + vec2(split, 0.)).r, A(uv).g, A(uv - vec2(split, 0.)).b);
      c *= 1. - k * .25 * step(.5, fract(vUv.y * uRes.y * .25));
      outLin(c); }`,
  },

  // water ripple from the centre (or opts.x, opts.y in 0..1)
  ripple: {
    dur: 1.4, sound: 'drop', opts: { x: 0.5, y: 0.5, amount: 1 },
    uniforms: (o) => ({ uC: new THREE.Vector2(o.x, 1 - o.y), uAmt: o.amount }),
    frag: `uniform vec2 uC; uniform float uAmt;
    void main(){
      vec2 d = (vUv - uC) * vec2(uAspect, 1.); float r = length(d);
      float front = uP * 1.6;
      float w = sin((r - front) * 40.) * exp(-abs(r - front) * 8.) * .02 * uAmt * sin(uP * 3.14159);
      vec2 uv = vUv + normalize(d + 1e-5) * w / vec2(uAspect, 1.);
      float m = smoothstep(front, front - .1, r);
      outLin(mix(A(uv), B(uv), m) * (1. + w * 18.)); }`,
  },

  // pixelate A up, then resolve B down
  pixel: {
    dur: 1.0, sound: 'bits', opts: { size: 64 },
    uniforms: (o) => ({ uSize: o.size }),
    frag: `uniform float uSize;
    void main(){
      float k = sin(uP * 3.14159);
      float cells = max(1., uRes.y / (1. + k * k * uSize));
      vec2 grid = vec2(cells * uAspect, cells);
      vec2 uv = k > .02 ? (floor(vUv * grid) + .5) / grid : vUv;
      float m = step(hash12(floor(vUv * grid) + uSeed) * .4 + .3, uP);
      outLin(mix(A(uv), B(uv), m)); }`,
  },

  // push: A slides out, B slides in (direction follows navigation)
  slide: {
    dur: 0.9, sound: 'swish', opts: { angle: 0 },
    uniforms: (o) => ({ uAngle: (o.angle * Math.PI) / 180 }),
    frag: `uniform float uAngle;
    void main(){
      float e = uP < .5 ? 4. * uP * uP * uP : 1. - pow(-2. * uP + 2., 3.) / 2.;
      vec2 d = vec2(cos(uAngle), -sin(uAngle));
      vec3 acc = vec3(0.);
      for(int i = 0; i < 8; i++){
        float ee = e + (float(i) / 7. - .5) * .06 * sin(uP * 3.14159);
        vec2 ua = vUv + d * ee, ub = vUv + d * (ee - 1.);
        acc += (ua.x >= 0. && ua.x <= 1. && ua.y >= 0. && ua.y <= 1.) ? A(ua) : B(ub);
      }
      outLin(acc / 8.); }`,
  },

  // B appears inside a window of A (A's portal() corners), then fills the screen
  portal: {
    dur: 1.6, sound: 'portal', opts: { rect: null, feather: 1 },
    frag: `uniform mat3 uH; uniform sampler2D tBm; uniform float uFeather;
    void main(){
      vec3 h = uH * vec3(vUv, 1.);
      vec2 uv = h.xy / h.z;
      vec2 fw = fwidth(uv) * 1.2 + 1e-5;
      vec2 d = min(uv, 1. - uv);
      vec2 soft = fw + uFeather * .035;
      vec2 e = smoothstep(vec2(0.), soft, d);
      float cov = e.x * e.y * step(0., h.z) * step(0., min(d.x, d.y));
      float md = min(d.x, d.y);
      float rim = exp(-abs(md) / (soft.x * .6 + 1e-4)) * uFeather * step(0., h.z) * step(md, 0.);
      vec3 b = toLin(texture(tBm, clamp(uv, 0., 1.)).rgb);
      vec3 a = A(vUv);
      outLin(mix(a, b, cov) + rim * .05 * vec3(1., .95, .85)); }`,
  },
};

/** Build the transition renderer. Returns { names, run(type) -> {dur, sound}, render(...) }. */
export function createTransitions(gfx, view) {
  const passes = new Map();
  let mip = null;
  const get = (type) => {
    const T = TRANSITIONS[type] ?? TRANSITIONS.fade;
    if (!passes.has(T)) {
      const prev = gfx.owner;
      gfx.owner = 'transitions';
      const extra = T.uniforms ? T.uniforms({ ...T.opts }) : {};
      const pass = gfx.pass(HEAD + T.frag, { tA: null, tB: null, uP: 0, uDir: 1, uAspect: 1, uSeed: 0, ...extra, ...(type === 'portal' ? { uH: new THREE.Matrix3(), tBm: null, uFeather: 1 } : {}) });
      gfx.owner = prev;
      passes.set(T, pass);
    }
    return { T, pass: passes.get(T) };
  };

  /**
   * spec: string or { type, dur, ...opts }.  p: 0..1.  a, b: render targets.
   * portalQuad: for 'portal', 4 corners [x, y] in design px (TL, TR, BR, BL)
   * where B starts; defaults to a centred rectangle.
   */
  function render(out, spec, a, b, p, dir = 1, portalQuad = null, seed = 0) {
    const s = normalize(spec);
    const { T, pass } = get(s.type);
    const o = { ...T.opts, ...s };
    if (T.uniforms) pass.set(T.uniforms(o));
    pass.set({ tA: a, tB: b, uP: p, uDir: dir, uAspect: gfx.aspect, uSeed: seed % 97 });
    if (s.type === 'portal') {
      if (!mip) {
        const prev = gfx.owner;
        gfx.owner = 'transitions';
        mip = gfx.target({ type: 'byte', depth: false, mips: true });
        gfx.owner = prev;
      }
      gfx.copy(b, mip);
      const e = ease.io3(p);
      const full = [[view.x0, view.y0], [view.x1, view.y0], [view.x1, view.y1], [view.x0, view.y1]];
      const start = portalQuad || (o.rect && rectQuad(o.rect)) || rectQuad({ x: 960 - 240, y: 540 - 135, w: 480, h: 270 });
      const quad = start.map((c, i) => [c[0] + (full[i][0] - c[0]) * e, c[1] + (full[i][1] - c[1]) * e]);
      const uvq = quad.map(([x, y]) => view.toUv(x, y));
      pass.set({ tBm: mip, uH: screenToUnit(uvq), uFeather: (1 - e) * (o.feather ?? 1) });
    }
    pass.render(out);
  }

  return {
    names: Object.keys(TRANSITIONS),
    info(spec) {
      const s = normalize(spec);
      const T = TRANSITIONS[s.type] ?? TRANSITIONS.fade;
      return { type: TRANSITIONS[s.type] ? s.type : 'fade', dur: s.dur ?? T.dur, sound: s.sound === undefined ? T.sound : s.sound };
    },
    render,
  };
}

export function normalize(spec) {
  if (!spec) return { type: 'fade' };
  if (typeof spec === 'string') return { type: spec };
  return { type: 'fade', ...spec };
}

const rectQuad = (r) => [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];

/**
 * Homography that maps a screen uv inside the quad to 0..1 texture uv.
 * quad corners in uv space (y up): TL, TR, BR, BL of the image.
 */
function screenToUnit(q) {
  // unit square (0,1)TL (1,1)TR (1,0)BR (0,0)BL in texture uv -> quad: solve square->quad, then invert
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = [q[3], q[2], q[1], q[0]]; // (0,0) (1,0) (1,1) (0,1)
  const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2;
  const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
  let g = 0, h = 0;
  if (Math.abs(sx) > 1e-9 || Math.abs(sy) > 1e-9) {
    const den = dx1 * dy2 - dx2 * dy1;
    g = (sx * dy2 - dx2 * sy) / den;
    h = (dx1 * sy - sx * dy1) / den;
  }
  const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, c = x0;
  const d = y1 - y0 + g * y1, e = y3 - y0 + h * y3, f = y0;
  // square->quad: [a b c; d e f; g h 1]; three.js Matrix3.set takes row-major
  const m = new THREE.Matrix3().set(a, b, c, d, e, f, g, h, 1);
  return m.invert();
}
