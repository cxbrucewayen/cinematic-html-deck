// engine/math.js: small maths kit shared by the engine and every scene.
// Everything here is pure (no state) so animation stays a function of time.

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
/** Where x sits between a and b, clamped to 0..1. */
export const invLerp = (a, b, x) => clamp((x - a) / (b - a));
export const remap = (x, a0, a1, b0, b1) => lerp(b0, b1, invLerp(a0, a1, x));
/** Smoothstep: zero slope at both ends. */
export const smooth = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
/** Smootherstep: zero slope and curvature at both ends (camera-grade). */
export const smoother = (x) => ((x = clamp(x)), x * x * x * (x * (x * 6 - 15) + 10));
/** 7th-order step: flat up to the third derivative. For moves that must settle invisibly. */
export const smoothest = (x) => ((x = clamp(x)), x ** 4 * (35 + x * (-84 + x * (70 - 20 * x))));

/** Easing functions. All take 0..1 (clamped) and return 0..1 (outBack/spring overshoot). */
export const ease = {
  lin: (x) => clamp(x),
  in2: (x) => clamp(x) ** 2,
  out2: (x) => 1 - (1 - clamp(x)) ** 2,
  io2: (x) => ((x = clamp(x)), x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2),
  in3: (x) => clamp(x) ** 3,
  out3: (x) => 1 - (1 - clamp(x)) ** 3,
  io3: (x) => ((x = clamp(x)), x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2),
  in4: (x) => clamp(x) ** 4,
  out4: (x) => 1 - (1 - clamp(x)) ** 4,
  io4: (x) => ((x = clamp(x)), x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2),
  in5: (x) => clamp(x) ** 5,
  out5: (x) => 1 - (1 - clamp(x)) ** 5,
  io5: (x) => ((x = clamp(x)), x < 0.5 ? 16 * x ** 5 : 1 - (-2 * x + 2) ** 5 / 2),
  inExpo: (x) => ((x = clamp(x)), x === 0 ? 0 : 2 ** (10 * x - 10)),
  outExpo: (x) => ((x = clamp(x)), x === 1 ? 1 : 1 - 2 ** (-10 * x)),
  ioExpo: (x) => ((x = clamp(x)), x === 0 ? 0 : x === 1 ? 1 : x < 0.5 ? 2 ** (20 * x - 10) / 2 : (2 - 2 ** (-20 * x + 10)) / 2),
  inSine: (x) => 1 - Math.cos((clamp(x) * Math.PI) / 2),
  outSine: (x) => Math.sin((clamp(x) * Math.PI) / 2),
  ioSine: (x) => -(Math.cos(Math.PI * clamp(x)) - 1) / 2,
  /** Overshoots by about 7% with s = 1.4, about 15% with s = 2.2. */
  outBack: (x, s = 1.4) => ((x = clamp(x) - 1), 1 + (s + 1) * x ** 3 + s * x * x),
  inBack: (x, s = 1.4) => ((x = clamp(x)), (s + 1) * x ** 3 - s * x * x),
  /** Damped spring: f = wobbles per unit, d = damping. x may run past 1. */
  spring: (x, f = 1.6, d = 5) => ((x = clamp(x, 0, 10)), 1 - Math.exp(-d * x) * Math.cos(TAU * f * x)),
  smooth,
  smoother,
  smoothest,
};

/** Fraction for frame-rate independent smoothing: x += (target - x) * damp(k, dt). */
export const damp = (k, dt) => 1 - Math.exp(-k * dt);
export const approach = (x, target, k, dt) => x + (target - x) * damp(k, dt);

/** Interpolate in log space: steady perceived zoom between distances/scales a and b. */
export const logLerp = (a, b, t) => Math.exp(lerp(Math.log(a), Math.log(b), t));
/** Smooth max(x, 0) with a rounded corner of size k. */
export const smoothMax0 = (x, k = 1) => (x + Math.sqrt(x * x + k * k)) / 2;
/** Soft clamp to (-1, 1): about x for small x, continuous derivatives. */
export const softClamp = (x) => x / Math.cbrt(1 + Math.abs(x) ** 3);
/** Wrap an angle to (-PI, PI]. */
export const wrapAngle = (a) => a - TAU * Math.floor((a + Math.PI) / TAU);
/** Shortest-path angle interpolation. */
export const lerpAngle = (a, b, t) => a + wrapAngle(b - a) * t;
/** Triangle wave 0..1..0 with period 1. */
export const pingpong = (x) => 1 - Math.abs(1 - 2 * (x - Math.floor(x)));
/** 0..1 bump: rises over [a,b], holds, falls over [c,d]. */
export const window4 = (x, a, b, c, d) => invLerp(a, b, x) * (1 - invLerp(c, d, x));

/** Seeded PRNG (mulberry32). Same seed, same sequence: layouts stay identical every run. */
export function rng(seed = 1) {
  let t = seed >>> 0;
  const next = () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (a, b) => a + (b - a) * next();
  next.int = (a, b) => Math.floor(a + (b - a + 1) * next());
  next.pick = (arr) => arr[Math.floor(next() * arr.length)];
  next.sign = () => (next() < 0.5 ? -1 : 1);
  /** Approximately normal (sum of 3 uniforms). */
  next.gauss = () => (next() + next() + next() - 1.5) / 0.5;
  return next;
}

/** Hash of a number to 0..1. */
export const hash1 = (x) => {
  const s = Math.sin(x * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** 1-D value noise in -1..1. Good for camera shake and drift. */
export const noise1 = (x) => {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(hash1(i), hash1(i + 1), u) * 2 - 1;
};
/** Fractal 1-D noise in about -1..1. */
export const fbm1 = (x, oct = 4) => {
  let a = 0.5, s = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * noise1(x);
    n += a;
    x = x * 2.03 + 17.1;
    a *= 0.5;
  }
  return s / n;
};

/** Cubic Hermite between p0 and p1 with tangents m0, m1 (already scaled by segment length). */
export const hermite = (p0, p1, m0, m1, t) => {
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * p1 + (t3 - t2) * m1;
};

/**
 * Keyframe track with non-uniform times and Catmull-Rom style tangents.
 * keys: [{ t: seconds, ...numbers or [arrays of numbers], stop?: true }]
 * A key with stop: true has zero velocity (the move comes to rest there).
 * Returns (time, out = {}) => out with every channel interpolated.
 * Channels whose name ends in "Log" are interpolated in log space.
 */
export function track(keys) {
  if (!keys.length) throw new Error('track() needs at least one key');
  keys = [...keys].sort((a, b) => a.t - b.t);
  const names = Object.keys(keys[0]).filter((k) => k !== 't' && k !== 'stop');
  const isArr = Object.fromEntries(names.map((k) => [k, Array.isArray(keys[0][k])]));
  const isLog = Object.fromEntries(names.map((k) => [k, k.endsWith('Log')]));
  const val = (key, n, j) => {
    const v = isArr[n] ? key[n][j] : key[n];
    return isLog[n] ? Math.log(v) : v;
  };
  const dims = Object.fromEntries(names.map((k) => [k, isArr[k] ? keys[0][k].length : 1]));
  // tangents in units per second
  const tan = keys.map((k, i) => {
    const o = {};
    for (const n of names) {
      o[n] = [];
      for (let j = 0; j < dims[n]; j++) {
        if (k.stop || i === 0 || i === keys.length - 1) o[n][j] = 0;
        else {
          const a = keys[i - 1], b = keys[i + 1];
          o[n][j] = (val(b, n, j) - val(a, n, j)) / (b.t - a.t);
        }
      }
    }
    return o;
  });
  const fn = (time, out = {}) => {
    let i = 0;
    while (i < keys.length - 2 && time > keys[i + 1].t) i++;
    const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)];
    const span = Math.max(1e-6, b.t - a.t);
    const u = clamp((time - a.t) / span);
    for (const n of names) {
      const res = [];
      for (let j = 0; j < dims[n]; j++) {
        let v = hermite(val(a, n, j), val(b, n, j), tan[i][n][j] * span, tan[Math.min(i + 1, keys.length - 1)][n][j] * span, u);
        if (isLog[n]) v = Math.exp(v);
        res.push(v);
      }
      out[n] = isArr[n] ? res : res[0];
    }
    return out;
  };
  fn.duration = keys[keys.length - 1].t;
  fn.keys = keys;
  return fn;
}

/**
 * Monotone cubic through points [[x, y], ...] (Fritsch-Carlson). Never overshoots
 * between data points. An optional third number per point sets that slope.
 */
export function monotone(points) {
  const n = points.length;
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const d = [];
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  const m = new Array(n).fill(0);
  m[0] = d[0] ?? 0;
  m[n - 1] = d[n - 2] ?? 0;
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  points.forEach((p, i) => p.length > 2 && (m[i] = p[2]));
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    return hermite(ys[i], ys[i + 1], m[i] * h, m[i + 1] * h, (x - xs[i]) / h);
  };
}

/**
 * Arc-length table for a 2-D or 3-D curve f(u), u in 0..1 returning [x, y(, z)].
 * Returns { length, at(s) -> u } so motion along the curve can have steady speed.
 */
export function arcLength(f, samples = 2048) {
  const us = [0], ls = [0];
  let prev = f(0), total = 0;
  for (let i = 1; i <= samples; i++) {
    const u = i / samples, p = f(u);
    total += Math.hypot(p[0] - prev[0], p[1] - prev[1], (p[2] ?? 0) - (prev[2] ?? 0));
    us.push(u);
    ls.push(total);
    prev = p;
  }
  return {
    length: total,
    at(s) {
      s = clamp(s, 0, total);
      let lo = 0, hi = ls.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (ls[mid] < s) lo = mid;
        else hi = mid;
      }
      const t = (s - ls[lo]) / Math.max(1e-9, ls[hi] - ls[lo]);
      return lerp(us[lo], us[hi], t);
    },
  };
}

/** Staggered progress for item i of n: each starts later and all end by p = 1. */
export const stagger = (p, i, n, amount = 0.5) => {
  const start = n > 1 ? (i / (n - 1)) * amount : 0;
  return clamp((p - start) / (1 - amount));
};

/** '#rrggbb' -> [r, g, b] in 0..1 (sRGB). */
export const hex = (h) => {
  const s = h.replace('#', '');
  const v = parseInt(s.length === 3 ? s.replace(/./g, (c) => c + c) : s, 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
};
export const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/** '#rrggbb' -> linear [r, g, b] for lighting maths. */
export const hexLinear = (h) => hex(h).map(srgbToLinear);
