#!/usr/bin/env node
// tools/sounds.mjs: render every synthesized sound to a WAV file to listen to.
//   npm run sounds  -> sounds-preview/*.wav
import fs from 'node:fs';
import path from 'node:path';
import { SOUNDS } from '../engine/audio/sounds.js';
import { padsynth, noteHz, jiFreq } from '../engine/audio/dsp.js';
import { ROOT } from './build.mjs';

const sr = 48000;
const out = path.join(ROOT, 'sounds-preview');
fs.mkdirSync(out, { recursive: true });

function wav(file, b) {
  const n = b.n, data = Buffer.alloc(44 + n * 4);
  data.write('RIFF', 0); data.writeUInt32LE(36 + n * 4, 4); data.write('WAVE', 8);
  data.write('fmt ', 12); data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(2, 22);
  data.writeUInt32LE(sr, 24); data.writeUInt32LE(sr * 4, 28); data.writeUInt16LE(4, 32); data.writeUInt16LE(16, 34);
  data.write('data', 36); data.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    data.writeInt16LE(Math.max(-1, Math.min(1, b.L[i])) * 32767, 44 + i * 4);
    data.writeInt16LE(Math.max(-1, Math.min(1, b.R[i])) * 32767, 46 + i * 4);
  }
  fs.writeFileSync(path.join(out, file), data);
}

const root = noteHz('D3');
for (const [name, recipe] of Object.entries(SOUNDS)) wav(`${name}.wav`, recipe(sr, { dur: 1.4, freq: jiFreq(root, 12) }));
wav('pad-warm.wav', padsynth(sr, [0, 4, 7, 11].map((s) => ({ f: jiFreq(root, s) })), { harm: (h) => 1 / h ** 1.3, bw: 45 }));
console.log(`wrote ${Object.keys(SOUNDS).length + 1} files to ${path.relative(process.cwd(), out)}/`);
