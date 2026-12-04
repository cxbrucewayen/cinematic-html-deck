// engine/audio/dsp.js: sample-level building blocks for synthesized sound.
// Everything renders into plain Float32Arrays, so sounds are computed once,
// cached, and played with AudioBufferSourceNodes.
import { rng } from '../math.js';

export const TAU = Math.PI * 2;

/** a stereo buffer of `sec` seconds */
export const stereo = (sr, sec) => {
  const n = Math.max(1, Math.round(sr * sec));
  return { L: new Float32Array(n), R: new Float32Array(n), n, sr };
};

/**
 * Zero-delay-feedback state-variable filter (trapezoidal). Cutoff can change
 * every sample. Returns f(x, cutoffHz, q) -> { lp, bp, hp }.
 */
export function svf(sr) {
  let ic1 = 0, ic2 = 0;
  const out = { lp: 0, bp: 0, hp: 0 };
  return (x, fc, q = 0.707) => {
    const g = Math.tan((Math.PI * Math.min(Math.max(fc, 10), sr * 0.45)) / sr);
    const k = 1 / q;
    const a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2;
    const v3 = x - ic2;
    const v1 = a1 * ic1 + a2 * v3;
    const v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2 * v1 - ic1;
    ic2 = 2 * v2 - ic2;
    out.lp = v2; out.bp = v1; out.hp = x - k * v1 - v2;
    return out;
  };
}

/** one-pole low-pass: f(x, coefficient 0..1) */
export function onePole() {
  let y = 0;
  return (x, a) => (y += (x - y) * a);
}

/**
 * Damped sine by a rotating phasor (exact, cheap): add it into buffer ch
 * starting at sample `at`. decay = seconds to fall by 60 dB.
 */
export function addDampedSine(ch, sr, at, freq, amp, decay, phase = 0) {
  const w = (TAU * freq) / sr;
  const r = Math.exp(-6.91 / (decay * sr));
  let re = Math.cos(phase) * amp, im = Math.sin(phase) * amp;
  const c = Math.cos(w) * r, s = Math.sin(w) * r;
  const end = Math.min(ch.length, at + Math.ceil(decay * sr));
  for (let i = Math.max(0, at); i < end; i++) {
    ch[i] += im;
    const nre = re * c - im * s;
    im = re * s + im * c;
    re = nre;
  }
}

/** exponential chirp from f0 to f1 over `sec`, with env(t01) -> gain */
export function addChirp(ch, sr, at, sec, f0, f1, amp, env = (t) => Math.sin(Math.PI * t)) {
  const n = Math.round(sec * sr);
  let ph = 0;
  for (let i = 0; i < n && at + i < ch.length; i++) {
    const t = i / n;
    const f = f0 * (f1 / f0) ** t;
    ph += (TAU * f) / sr;
    if (at + i >= 0) ch[at + i] += Math.sin(ph) * amp * env(t);
  }
}

/** white noise source with a seed */
export const white = (seed = 1) => {
  const r = rng(seed);
  return () => r() * 2 - 1;
};

/** pink-ish noise (Paul Kellet's economy filter) */
export const pink = (seed = 1) => {
  const w = white(seed);
  let b0 = 0, b1 = 0, b2 = 0;
  return () => {
    const x = w();
    b0 = 0.99765 * b0 + x * 0.099046;
    b1 = 0.963 * b1 + x * 0.2965164;
    b2 = 0.57 * b2 + x * 1.0526913;
    return (b0 + b1 + b2 + x * 0.1848) * 0.2;
  };
};

/** attack/decay envelope: rises in `a` s, decays exponentially with time constant `d` s */
export const ad = (t, a, d) => (t < 0 ? 0 : (1 - Math.exp(-t / Math.max(a / 4, 1e-5))) * Math.exp(-Math.max(0, t - a) / d));

/** scale a buffer so its peak is `peak` */
export function normalize(b, peak = 0.5) {
  let m = 1e-9;
  for (let i = 0; i < b.n; i++) m = Math.max(m, Math.abs(b.L[i]), Math.abs(b.R[i]));
  const k = peak / m;
  for (let i = 0; i < b.n; i++) {
    b.L[i] *= k;
    b.R[i] *= k;
  }
  return b;
}

/** short fades at both ends against clicks */
export function declick(b, ms = 4) {
  const k = Math.min(b.n >> 1, Math.round((ms / 1000) * b.sr));
  for (let i = 0; i < k; i++) {
    const g = i / k;
    b.L[i] *= g; b.R[i] *= g;
    b.L[b.n - 1 - i] *= g; b.R[b.n - 1 - i] *= g;
  }
  return b;
}

/** in-place iterative radix-2 FFT; inverse = true for iFFT (unscaled) */
export function fft(re, im, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const a = i + j, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

/**
 * PADsynth: a seamless, lush loop for a set of notes. Each harmonic is
 * spread into a Gaussian band of frequencies with random phases, then one
 * inverse FFT gives a loop of N samples with no audible seam.
 * notes: [{ f, amp }]   harm(h) -> amplitude of harmonic h   bw: band width in cents
 * Returns { L, R } (decorrelated by different phase seeds), length N.
 */
export function padsynth(sr, notes, { N = 1 << 17, harm = (h) => 1 / h, harmonics = 24, bw = 40, bwScale = 1, seed = 3 } = {}) {
  const amp = new Float64Array(N / 2);
  for (const { f, amp: a = 1 } of notes) {
    for (let h = 1; h <= harmonics; h++) {
      const fh = f * h;
      if (fh > sr * 0.45) break;
      const A = harm(h) * a;
      if (A < 1e-4) continue;
      const bwHz = ((2 ** (bw / 1200) - 1) * f * h ** bwScale) / 2;
      const bwi = Math.max(1e-3, bwHz / sr) * N;
      const fi = (fh / sr) * N;
      const lo = Math.max(1, Math.floor(fi - bwi * 3)), hi = Math.min(N / 2 - 1, Math.ceil(fi + bwi * 3));
      for (let i = lo; i <= hi; i++) {
        const x = (i - fi) / bwi;
        amp[i] += (A * Math.exp(-x * x)) / Math.sqrt(bwi);
      }
    }
  }
  const make = (sd) => {
    const r = rng(sd);
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 1; i < N / 2; i++) {
      const ph = r() * TAU;
      re[i] = amp[i] * Math.cos(ph);
      im[i] = amp[i] * Math.sin(ph);
      re[N - i] = re[i];
      im[N - i] = -im[i];
    }
    fft(re, im, true);
    const out = new Float32Array(N);
    let m = 1e-9;
    for (let i = 0; i < N; i++) m = Math.max(m, Math.abs(re[i]));
    for (let i = 0; i < N; i++) out[i] = (re[i] / m) * 0.7;
    return out;
  };
  return { L: make(seed), R: make(seed + 101), n: N, sr };
}

/** stereo reverb impulse response: decaying noise that gets darker over time */
export function reverbIR(sr, { sec = 2.8, t60 = 2.4, damp = 0.6, seed = 9 } = {}) {
  const b = stereo(sr, sec);
  const wl = white(seed), wr = white(seed + 7);
  const lpL = onePole(), lpR = onePole();
  for (let i = 0; i < b.n; i++) {
    const t = i / sr;
    const g = Math.exp((-6.91 * t) / t60) * Math.min(1, t / 0.006);
    const a = Math.max(0.03, 0.9 * Math.exp(-t * damp * 2.2));
    b.L[i] = lpL(wl(), a) * g;
    b.R[i] = lpR(wr(), a) * g;
  }
  return normalize(b, 0.4);
}

// ---------------------------------------------------------------- tuning

/** just-intonation ratios for the 12 semitones above a root */
export const JI = [1, 16 / 15, 9 / 8, 6 / 5, 5 / 4, 4 / 3, 45 / 32, 3 / 2, 8 / 5, 5 / 3, 9 / 5, 15 / 8];

/** frequency of `semi` semitones above root (any integer, JI per octave) */
export const jiFreq = (root, semi) => {
  const oct = Math.floor(semi / 12);
  return root * 2 ** oct * JI[((semi % 12) + 12) % 12];
};

const NAMES = { C: -9, 'C#': -8, Db: -8, D: -7, 'D#': -6, Eb: -6, E: -5, F: -4, 'F#': -3, Gb: -3, G: -2, 'G#': -1, Ab: -1, A: 0, 'A#': 1, Bb: 1, B: 2 };

/** 'D3' or 'D' (octave 3) -> Hz (equal temperament, A4 = 440) */
export function noteHz(name = 'D3') {
  const m = /^([A-G](?:#|b)?)(-?\d)?$/.exec(String(name).trim());
  if (!m) return 146.83;
  const oct = m[2] != null ? +m[2] : 3;
  return 440 * 2 ** ((NAMES[m[1]] + (oct - 4) * 12) / 12);
}

/** snap a frequency to the nearest JI degree of a scale over root */
export function snap(f, root, scale = [0, 2, 4, 5, 7, 9, 11]) {
  let best = f, bd = Infinity;
  const base = Math.floor(Math.log2(f / root)) * 12;
  for (let o = -12; o <= 12; o += 12)
    for (const s of scale) {
      const c = jiFreq(root, base + o + s);
      const d = Math.abs(Math.log2(c / f));
      if (d < bd) { bd = d; best = c; }
    }
  return best;
}
