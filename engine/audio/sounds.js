// engine/audio/sounds.js: recipes for every sound effect.
// Each recipe is (sr, opts) -> stereo buffer. opts.dur (seconds) stretches the
// sounds that belong to a transition so they match its length; opts.freq sets
// the pitch of tonal sounds (the audio engine snaps it to the deck's key).
import { stereo, svf, white, pink, addDampedSine, addChirp, ad, normalize, declick, TAU } from './dsp.js';
import { rng } from '../math.js';

const S = {};

/** soft click, for beat changes inside a scene */
S.tick = (sr) => {
  const b = stereo(sr, 0.06), w = white(3), f = svf(sr);
  for (let i = 0; i < b.n; i++) {
    const t = i / sr;
    const x = f(w(), 3200, 1.2).bp * Math.exp(-t / 0.004);
    b.L[i] = b.R[i] = x;
  }
  addDampedSine(b.L, sr, 0, 1760, 0.25, 0.05);
  addDampedSine(b.R, sr, 0, 1760, 0.25, 0.05);
  return normalize(b, 0.22);
};

/** a soft plucked note in key (beats) */
S.pluck = (sr, { freq = 440 } = {}) => {
  const b = stereo(sr, 1.6);
  for (const [k, a, d] of [[1, 1, 1.2], [2, 0.35, 0.6], [3, 0.12, 0.35], [4.02, 0.05, 0.2]]) {
    addDampedSine(b.L, sr, 0, freq * k, a, d, 0.3);
    addDampedSine(b.R, sr, Math.round(sr * 0.004), freq * k * 1.001, a, d, 1.1);
  }
  const w = white(5), f = svf(sr);
  for (let i = 0; i < sr * 0.02; i++) {
    const x = f(w(), freq * 4, 1).bp * (1 - i / (sr * 0.02)) * 0.3;
    b.L[i] += x; b.R[i] += x;
  }
  return declick(normalize(b, 0.3), 2);
};

/** bell: inharmonic partials */
S.bell = (sr, { freq = 523 } = {}) => {
  const b = stereo(sr, 3.2);
  for (const [k, a, d] of [[1, 1, 3], [2.0, 0.6, 2.2], [2.76, 0.4, 1.6], [5.4, 0.25, 0.9], [8.93, 0.12, 0.5], [13.34, 0.06, 0.3]]) {
    addDampedSine(b.L, sr, 0, freq * k, a, d);
    addDampedSine(b.R, sr, 0, freq * k * 1.0015, a, d * 0.95, 0.7);
  }
  return normalize(b, 0.3);
};

S.chime = (sr, { freq = 1046 } = {}) => {
  const b = stereo(sr, 2);
  const r = rng(11);
  [0, 0.07, 0.15].forEach((dt, j) => {
    const f = freq * [1, 1.5, 2][j];
    for (const [k, a, d] of [[1, 1, 1.6], [2.76, 0.3, 0.7], [5.4, 0.1, 0.3]]) {
      addDampedSine(b.L, sr, Math.round(dt * sr), f * k, a * (0.7 + r() * 0.3), d);
      addDampedSine(b.R, sr, Math.round((dt + 0.01) * sr), f * k * 1.002, a * (0.7 + r() * 0.3), d);
    }
  });
  return normalize(b, 0.25);
};

S.ping = (sr, { freq = 880 } = {}) => {
  const b = stereo(sr, 1.4);
  addDampedSine(b.L, sr, 0, freq, 1, 1.3);
  addDampedSine(b.R, sr, 0, freq * 1.003, 1, 1.25, 1);
  addDampedSine(b.L, sr, 0, freq * 3, 0.1, 0.3);
  return normalize(b, 0.22);
};

S.pop = (sr) => {
  const b = stereo(sr, 0.14);
  addChirp(b.L, sr, 0, 0.12, 900, 260, 1, (t) => Math.exp(-t * 5) * Math.min(1, t * 60));
  b.R.set(b.L);
  return normalize(b, 0.3);
};

S.type = (sr, { seed = 1 } = {}) => {
  const b = stereo(sr, 0.05), w = white(seed + 3), f = svf(sr);
  const r = rng(seed);
  const fc = 2600 + r() * 1600;
  for (let i = 0; i < b.n; i++) {
    const t = i / sr;
    const x = f(w(), fc, 2).bp * Math.exp(-t / 0.006) + Math.sin(TAU * 140 * t) * Math.exp(-t / 0.01) * 0.3;
    b.L[i] = x * (0.8 + r() * 0.0);
    b.R[i] = x;
  }
  return normalize(b, 0.16);
};

S.thud = (sr) => {
  const b = stereo(sr, 0.5), p = pink(2), f = svf(sr);
  for (let i = 0; i < b.n; i++) {
    const t = i / sr;
    const x = f(p(), 220, 0.8).lp * Math.exp(-t / 0.05) * 2 + Math.sin(TAU * 62 * t) * Math.exp(-t / 0.12);
    b.L[i] = b.R[i] = x;
  }
  return normalize(b, 0.5);
};

/** deep boom with a falling pitch */
S.impact = (sr, { dur = 2 } = {}) => {
  const b = stereo(sr, Math.max(1.2, dur)), w = white(4), f = svf(sr), f2 = svf(sr);
  addChirp(b.L, sr, 0, b.n / sr, 110, 32, 1, (t) => Math.exp(-t * 4) * Math.min(1, t * 200));
  b.R.set(b.L);
  for (let i = 0; i < b.n; i++) {
    const t = i / sr;
    const n = f(w(), 900 * Math.exp(-t * 4) + 80, 0.7).lp * Math.exp(-t / 0.25) * 0.8;
    const air = f2(w(), 5000, 0.5).hp * Math.exp(-t / 0.03) * 0.3;
    b.L[i] += n + air;
    b.R[i] += n - air;
  }
  return declick(normalize(b, 0.6));
};

/** filtered noise that sweeps up and down, panning across */
function sweep(sr, dur, { lo = 250, hi = 2600, q = 1.4, seed = 1, pan = 1, shape = 2, tone = 0 }) {
  const b = stereo(sr, dur), w = pink(seed), fl = svf(sr), fr = svf(sr), w2 = pink(seed + 9);
  let ph = 0;
  for (let i = 0; i < b.n; i++) {
    const t = i / b.n;
    const env = Math.sin(Math.PI * t) ** shape;
    const fc = lo * (hi / lo) ** Math.sin(Math.PI * Math.min(1, t * 1.15));
    const x = fl(w(), fc, q).bp, y = fr(w2(), fc * 1.05, q).bp;
    const pp = pan * (t * 2 - 1);
    ph += (TAU * fc * 0.25) / sr;
    const tn = tone ? Math.sin(ph) * tone : 0;
    b.L[i] = (x + tn) * env * (1 - pp * 0.6);
    b.R[i] = (y + tn) * env * (1 + pp * 0.6);
  }
  return b;
}

S.whoosh = (sr, { dur = 1 } = {}) => declick(normalize(sweep(sr, Math.max(0.3, dur), { lo: 180, hi: 2200, q: 1.1, seed: 2, shape: 2 }), 0.45));
S.swish = (sr, { dur = 0.6 } = {}) => declick(normalize(sweep(sr, Math.max(0.2, dur * 0.8), { lo: 900, hi: 7000, q: 1.6, seed: 6, shape: 3 }), 0.3));
S.air = (sr, { dur = 1 } = {}) => declick(normalize(sweep(sr, Math.max(0.4, dur * 1.1), { lo: 300, hi: 1200, q: 0.6, seed: 8, pan: 0.3, shape: 1.5 }), 0.18));

S.riser = (sr, { dur = 2 } = {}) => {
  const b = stereo(sr, dur), w = white(12), f = svf(sr), g = svf(sr), w2 = white(13);
  let ph = 0;
  for (let i = 0; i < b.n; i++) {
    const t = i / b.n;
    const fc = 400 * 20 ** (t * t);
    ph += (TAU * (110 * 4 ** t)) / sr;
    const env = t ** 2 * (1 - Math.max(0, (t - 0.96) / 0.04));
    b.L[i] = (f(w(), fc, 2).bp + Math.sin(ph) * 0.15) * env;
    b.R[i] = (g(w2(), fc * 1.03, 2).bp + Math.sin(ph * 1.005) * 0.15) * env;
  }
  return declick(normalize(b, 0.35));
};

/** glass: many tiny high resonances, plus a low hit */
S.shatter = (sr, { dur = 1.4 } = {}) => {
  const b = stereo(sr, Math.max(1, dur + 0.6)), r = rng(21), w = white(22), f = svf(sr);
  const n = 70;
  for (let k = 0; k < n; k++) {
    const t = (r() ** 2.2) * dur * 0.9;
    const fq = 2200 + r() * 6500, a = (0.2 + r() * 0.8) * (1 - t / (dur + 0.6)), d = 0.04 + r() * 0.35;
    const at = Math.round(t * sr);
    addDampedSine(r() < 0.5 ? b.L : b.R, sr, at, fq, a, d, r() * 6);
    addDampedSine(r() < 0.5 ? b.L : b.R, sr, at, fq * 1.41, a * 0.4, d * 0.6);
  }
  for (let i = 0; i < sr * 0.25; i++) {
    const t = i / sr;
    const x = f(w(), 2400, 0.6).hp * Math.exp(-t / 0.02) * 2 + Math.sin(TAU * 70 * t) * Math.exp(-t / 0.08) * 1.5;
    b.L[i] += x; b.R[i] += x;
  }
  return declick(normalize(b, 0.4));
};

/** crackling fire and a low roar */
S.burn = (sr, { dur = 1.6 } = {}) => {
  const b = stereo(sr, dur + 0.4), r = rng(31), w = white(32), f = svf(sr), fb = svf(sr);
  for (let i = 0; i < b.n; i++) {
    const t = i / b.n;
    const env = Math.sin(Math.PI * Math.min(1, t * 1.2)) ** 1.5;
    const roar = fb(w(), 140 + 400 * env, 0.7).lp * env * 1.2;
    b.L[i] += roar; b.R[i] += roar;
  }
  const cr = Math.round(dur * 140);
  for (let k = 0; k < cr; k++) {
    const t = r() * dur;
    const env = Math.sin(Math.PI * Math.min(1, t / dur * 1.2));
    if (r() > env) continue;
    addDampedSine(r() < 0.5 ? b.L : b.R, sr, Math.round(t * sr), 1200 + r() * 3000, 0.25 * r(), 0.004 + r() * 0.01);
  }
  for (let i = 0; i < b.n; i++) {
    const x = f(b.L[i] + b.R[i], 600, 0.5).hp * 0.2;
    b.L[i] += x;
  }
  return declick(normalize(b, 0.35));
};

/** digital stutter */
S.glitch = (sr, { dur = 0.7 } = {}) => {
  const b = stereo(sr, dur), r = rng(41);
  const block = Math.round(sr * 0.028);
  let f = 200, ph = 0, crush = 8, on = 1, held = 0;
  for (let i = 0; i < b.n; i++) {
    if (i % block === 0) {
      f = 80 * 2 ** (r() * 5);
      crush = 2 + Math.floor(r() * 12);
      on = r() < 0.75 ? 1 : 0;
    }
    ph += (TAU * f) / sr;
    if (i % crush === 0) held = (Math.sin(ph) > 0 ? 1 : -1) * 0.5 + (r() * 2 - 1) * 0.3;
    const env = Math.sin((Math.PI * i) / b.n);
    b.L[i] = held * on * env;
    b.R[i] = held * on * env * (i % (block * 2) < block ? 1 : 0.4);
  }
  return declick(normalize(b, 0.16));
};

/** water drop and a few wet ripples */
S.drop = (sr, { dur = 1.2, freq = 600 } = {}) => {
  const b = stereo(sr, Math.max(0.8, dur));
  addChirp(b.L, sr, 0, 0.06, freq, freq * 2.6, 1, (t) => Math.sin(Math.PI * t));
  addChirp(b.R, sr, 0, 0.06, freq * 1.01, freq * 2.6, 1, (t) => Math.sin(Math.PI * t));
  const r = rng(51);
  for (let k = 0; k < 5; k++) {
    const t = 0.15 + r() * (b.n / sr - 0.4);
    const f = freq * (0.9 + r()) * 1.5;
    addChirp(r() < 0.5 ? b.L : b.R, sr, Math.round(t * sr), 0.05, f, f * 2.2, 0.25 / (k + 1), (x) => Math.sin(Math.PI * x));
  }
  return declick(normalize(b, 0.3));
};

/** rising arpeggio of square blips */
S.bits = (sr, { dur = 1, freq = 440 } = {}) => {
  const b = stereo(sr, dur);
  const steps = [0, 4, 7, 12, 16, 19, 24];
  const each = b.n / steps.length;
  for (let i = 0; i < b.n; i++) {
    const k = Math.floor(i / each), ti = (i % each) / sr;
    const f = freq * 2 ** (steps[k] / 12);
    const sq = Math.sin(TAU * f * ti) > 0 ? 1 : -1;
    const env = Math.exp(-ti / 0.05);
    b.L[i] = sq * env * (k % 2 ? 0.6 : 1);
    b.R[i] = sq * env * (k % 2 ? 1 : 0.6);
  }
  return declick(normalize(b, 0.12));
};

/** rising shimmer that blooms at the end */
S.portal = (sr, { dur = 1.6, freq = 220 } = {}) => {
  const b = stereo(sr, dur + 0.8), w = white(61), f = svf(sr), g = svf(sr);
  const n = Math.round(dur * sr);
  for (const [k, a] of [[1, 1], [1.5, 0.6], [2, 0.5], [3, 0.3], [4, 0.2]]) {
    addChirp(b.L, sr, 0, dur, freq * k, freq * k * 4, a, (t) => t * t * (1 + Math.sin(TAU * 7 * t) * 0.3));
    addChirp(b.R, sr, 0, dur, freq * k * 1.004, freq * k * 4.02, a, (t) => t * t * (1 + Math.cos(TAU * 7 * t) * 0.3));
  }
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const x = f(w(), 500 * 16 ** t, 2).bp * t * t * 0.8;
    b.L[i] += x; b.R[i] += g(x, 3000, 0.7).lp;
  }
  for (const k of [1, 1.5, 2, 3]) {
    addDampedSine(b.L, sr, n, freq * 4 * k, 0.5 / k, 1.2);
    addDampedSine(b.R, sr, n + 200, freq * 4 * k * 1.002, 0.5 / k, 1.2);
  }
  return declick(normalize(b, 0.32));
};

/** a scatter of tiny high pings */
S.sparkle = (sr, { dur = 1 } = {}) => {
  const b = stereo(sr, dur + 0.5), r = rng(71);
  for (let k = 0; k < 24; k++) {
    const t = r() * dur;
    addDampedSine(r() < 0.5 ? b.L : b.R, sr, Math.round(t * sr), 3000 + r() * 5000, 0.3 + r() * 0.7, 0.08 + r() * 0.25);
  }
  return normalize(b, 0.18);
};

/** heartbeat-like low double pulse */
S.pulse = (sr) => {
  const b = stereo(sr, 0.8);
  for (const at of [0, 0.22]) addChirp(b.L, sr, Math.round(at * sr), 0.18, 90, 45, at ? 0.7 : 1, (t) => Math.exp(-t * 5) * Math.min(1, t * 80));
  b.R.set(b.L);
  return normalize(b, 0.45);
};

export const SOUNDS = S;
/** sounds whose length follows opts.dur (rendered per duration bucket) */
export const STRETCH = new Set(['impact', 'whoosh', 'swish', 'air', 'riser', 'shatter', 'burn', 'glitch', 'drop', 'bits', 'portal', 'sparkle']);
/** sounds whose pitch follows opts.freq */
export const TONAL = new Set(['pluck', 'bell', 'chime', 'ping', 'drop', 'bits', 'portal']);
