#!/usr/bin/env node
// tools/record.mjs: render a deck playing in autoplay to an MP4, with its sound.
//   npm run record -- <deck> [--fps 30] [--size 1920x1080] [--from 1] [--to N]
//                            [--jobs 3] [--crf 20] [--no-audio] [--out file.mp4]
// Frames are rendered off-line with a fixed time step, so the video is smooth
// whatever the machine. Pacing is the deck's own autoplay (each beat's dur +
// hold, the real transitions). The end fades to black. Needs Playwright and ffmpeg.
//
// How: a quick timing pass at a tiny size plays the whole deck once, notes
// the frame and clocks at which every scene starts, and renders the
// synthesized sound off-line on the same clock (OfflineAudioContext). Then
// --jobs browsers render the scenes at full size in parallel, each starting
// from the exact state the timing pass saw, and the pieces are spliced to the
// timing pass's frame counts so picture and sound stay in sync.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { buildDeck } from './build.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};
const VALUED = ['--fps', '--size', '--from', '--to', '--crf', '--out', '--jobs'];
const name = args.find((a, i) => !a.startsWith('--') && !VALUED.includes(args[i - 1]));
const fps = +opt('fps', 30);
const dt = 1 / fps;
const [W, H] = opt('size', '1920x1080').split('x').map(Number);
const from = +opt('from', 1) - 1;
const crf = opt('crf', '20');
const jobs = Math.max(1, +opt('jobs', Math.max(1, Math.min(4, os.cpus().length - 1))));
const withAudio = !args.includes('--no-audio');
const TAIL = 1.2; // seconds of fade-out after the last beat

const req = createRequire(import.meta.url);
let pw = null;
for (const p of [process.cwd(), '/opt/node-tools/node_modules']) {
  try { pw = req(req.resolve('playwright', { paths: [p] })); break; } catch {}
}
if (!pw) { console.error('Playwright is missing: npm i -D playwright && npx playwright install chromium'); process.exit(2); }
try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { console.error('ffmpeg is missing'); process.exit(2); }

const built = await buildDeck(name);
const to = Math.min(+opt('to', built.meta.scenes.length), built.meta.scenes.length) - 1;
const out = path.resolve(opt('out', path.join(built.dir, 'dist', `${built.slug}.mp4`)));
fs.mkdirSync(path.dirname(out), { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-rec-'));
const t0 = Date.now();
const since = () => `${((Date.now() - t0) / 1000).toFixed(0)} s`;

const launch = () => pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function open(browser, w, h) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto('file://' + built.file + '?headless');
  await page.waitForFunction(() => window.__deck && window.__deck.test, null, { timeout: 300000 });
  return page;
}
const step = (page) => page.evaluate((d) => { window.__deck.test.frame(d); return window.__deck.test.snapshot(); }, dt);
// put the page where scene a's entrance starts: scene a-1 on its last beat at
// the clocks the timing pass saw, then the transition into a
async function enter(page, a, snap) {
  await page.evaluate(async ([a, s]) => {
    const T = window.__deck.test;
    if (a > 0) {
      await T.seek(a - 1, -1, { t: s.ts[a - 1] });
      T.setClock(s.clock);
      await window.__deck.next();
    }
    T.autoplay(true);
  }, [a, snap]);
}

// ---------------------------------------------------------------- 1. timing (and sound) pass
const browser0 = await launch();
const page0 = await open(browser0, 320, 180);
const scenes = await page0.evaluate(() => window.__deck.scenes.map((s) => ({ id: s.id, durs: s.durs, holds: s.holds, tdur: s.transitionDur })));
let expect = 0;
// transitions play over beat 0, so a scene lasts the sum of its beats' dur + hold
for (let i = from; i <= to; i++) expect += scenes[i].durs.reduce((a, d, b) => a + d + scenes[i].holds[b], 0);
const audioSecs = expect * 1.25 + 10;

// where scene `from` starts: a fresh page for scene 1, else after scene from-1
let startSnap = { clock: 0, ts: scenes.map(() => 0) };
if (from > 0) {
  startSnap.ts[from - 1] = scenes[from - 1].durs.reduce((a, d, b) => a + d + scenes[from - 1].holds[b], 0) + scenes[from - 1].tdur;
  startSnap.clock = 100;
}
await enter(page0, from, startSnap);
if (withAudio) {
  // frame k of the video is drawn after k+1 steps: lead the audio clock by one frame
  const ok = await page0.evaluate(([s, lead]) => window.__deck.test.recordAudio(s, lead), [audioSecs, dt]);
  if (!ok) console.warn('sound is off for this deck (meta.sound === false): recording without audio');
}
const starts = { [from]: { frame: -1, snap: startSnap } }; // scene -> the step before its first frame
let F = 0, prevIndex = from, snap;
for (;;) {
  snap = await step(page0);
  if (snap.index !== prevIndex) {
    if (snap.index > to) break;
    // this step drew the previous scene's last frame, then started the transition
    starts[snap.index] = { frame: F, snap: { clock: snap.clock, ts: snap.ts } };
    prevIndex = snap.index;
  }
  F++;
  if (!snap.autoplay && !snap.transition) break;
  if (F * dt > audioSecs - TAIL - 1) { console.warn('timing pass: longer than expected, stopping'); break; }
  if (F % fps === 0) process.stdout.write(`\rtiming pass: ${scenes[snap.index].id}, ${(F * dt).toFixed(0)} s   `);
}
const lastScene = prevIndex;
const ended = !snap.autoplay && !snap.transition;
const tailFrames = ended ? Math.round(TAIL * fps) : 0;
F += tailFrames;
// frames each scene owns: from its first step to the step that starts the next transition
const own = {};
for (let i = from; i <= lastScene; i++) {
  const a = starts[i].frame + 1;
  const b = i < lastScene ? starts[i + 1].frame + 1 : F;
  own[i] = b - a;
}
let wav = null;
if (withAudio) {
  const size = await page0.evaluate(() => window.__deck.test.renderAudio().catch(() => 0));
  if (size) {
    const parts = [];
    for (let o = 0; o < size; o += 4 << 20) parts.push(Buffer.from(await page0.evaluate(([a, b]) => window.__deck.test.audioChunk(a, b), [o, 4 << 20]), 'base64'));
    wav = path.join(tmp, 'sound.wav');
    fs.writeFileSync(wav, Buffer.concat(parts));
  }
}
await browser0.close();
console.log(`\rtiming pass: ${(F * dt).toFixed(1)} s, ${F} frames${wav ? ', sound rendered' : ''} (${since()})            `);

// ---------------------------------------------------------------- 2. pictures, in parallel
const queue = [];
for (let i = from; i <= lastScene; i++) queue.push(i);
// heaviest first is unknowable; longest first balances well enough
queue.sort((a, b) => own[b] - own[a]);
const done = {};
async function worker(w) {
  const browser = await launch();
  let page = null;
  while (queue.length) {
    const i = queue.shift();
    if (page) await page.close();
    page = await open(browser, W, H); // a fresh page per scene: clean clocks and memory
    const dir = path.join(tmp, `s${i}`);
    fs.mkdirSync(dir);
    await enter(page, i, starts[i].snap);
    let n = 0;
    const want = own[i] - (i === lastScene ? tailFrames : 0);
    for (; n < want + 3; ) {
      const s = await step(page);
      await page.screenshot({ path: path.join(dir, `f${String(n++).padStart(6, '0')}.jpg`), type: 'jpeg', quality: 94 });
      if (s.index !== i || (!s.autoplay && !s.transition)) break;
    }
    if (i === lastScene) for (let k = 0; k < tailFrames; k++) { await step(page); await page.screenshot({ path: path.join(dir, `f${String(n++).padStart(6, '0')}.jpg`), type: 'jpeg', quality: 94 }); }
    done[i] = n;
    console.log(`  [${w}] ${scenes[i].id}: ${n} frames (timing pass: ${own[i]}) (${since()})`);
  }
  await browser.close();
}
await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, (_, w) => worker(w + 1)));

// ---------------------------------------------------------------- 3. splice and encode
const seq = path.join(tmp, 'seq');
fs.mkdirSync(seq);
let k = 0;
for (let i = from; i <= lastScene; i++) {
  const dir = path.join(tmp, `s${i}`);
  for (let j = 0; j < own[i]; j++) {
    const src = path.join(dir, `f${String(Math.min(j, done[i] - 1)).padStart(6, '0')}.jpg`); // pad with the last frame if short
    fs.linkSync(src, path.join(seq, `f${String(k++).padStart(6, '0')}.jpg`));
  }
}
const secs = k / fps;
const fade = ended ? `fade=t=out:st=${(secs - TAIL).toFixed(3)}:d=${TAIL}` : 'null';
const ff = ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(seq, 'f%06d.jpg')];
if (wav) ff.push('-i', wav);
ff.push('-vf', fade, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', crf, '-preset', 'slow');
if (wav) ff.push('-af', `atrim=0:${secs.toFixed(3)}${ended ? `,afade=t=out:st=${(secs - TAIL).toFixed(3)}:d=${TAIL}` : ''}`, '-c:a', 'aac', '-b:a', '192k');
ff.push('-t', secs.toFixed(3), '-movflags', '+faststart', out);
execFileSync('ffmpeg', ff);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`wrote ${path.relative(process.cwd(), out)} (${(fs.statSync(out).size / 1048576).toFixed(1)} MB, ${secs.toFixed(1)} s${wav ? ', with sound' : ', silent'}, ${since()})`);
