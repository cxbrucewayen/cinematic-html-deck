#!/usr/bin/env node
// tools/record.mjs: render a deck playing in autoplay to an MP4, with its sound.
//   npm run record -- <deck> [--fps 30] [--size 1920x1080] [--from 1] [--to N]
//                            [--crf 20] [--no-audio] [--out file.mp4]
// Frames are rendered off-line with a fixed time step, so the video is smooth
// whatever the machine. Pacing is the deck's own autoplay: each beat plays for
// its dur + hold, transitions included. The synthesized sound is rendered
// off-line on the same clock (OfflineAudioContext), sample-accurate with the
// picture. The end fades to black. Needs Playwright and ffmpeg.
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
const VALUED = ['--fps', '--size', '--from', '--to', '--crf', '--out'];
const name = args.find((a, i) => !a.startsWith('--') && !VALUED.includes(args[i - 1]));
const fps = +opt('fps', 30);
const [W, H] = opt('size', '1920x1080').split('x').map(Number);
const from = +opt('from', 1) - 1;
const crf = opt('crf', '20');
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

const browser = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.goto('file://' + built.file + '?headless');
await page.waitForFunction(() => window.__deck && window.__deck.test, null, { timeout: 180000 });
const scenes = await page.evaluate(() => window.__deck.scenes.map((s) => ({ id: s.id, durs: s.durs, holds: s.holds, tdur: s.transitionDur })));

// expected length, for the audio buffer (generous: durations can stretch)
let expect = 0;
for (let i = from; i <= to; i++) {
  expect += scenes[i].durs.reduce((a, d, b) => a + d + scenes[i].holds[b], 0);
  if (i > from) expect += scenes[i].tdur;
}
const audioSecs = expect * 1.25 + 10;

if (from > 0) {
  await page.evaluate((i) => window.__deck.go(i, 0, 'jump'), from);
  await page.evaluate(() => window.__deck.test.frame(1 / 60, 40)); // let the jump's fade finish
  await page.evaluate((i) => window.__deck.go(i, 0, 'jump'), from); // restart the scene's clock
  await page.evaluate(() => window.__deck.test.frame(1 / 60, 30));
}
if (withAudio) {
  // frame k of the video is drawn after k+1 steps: lead the audio clock by one frame
  const ok = await page.evaluate(([s, lead]) => window.__deck.test.recordAudio(s, lead), [audioSecs, 1 / fps]);
  if (!ok) console.warn('sound is off for this deck (meta.sound === false): recording without audio');
}
await page.evaluate(() => window.__deck.test.autoplay(true));

let n = 0;
const shot = () => page.screenshot({ path: path.join(tmp, `f${String(n++).padStart(6, '0')}.jpg`), type: 'jpeg', quality: 94 });
const stepOne = () => page.evaluate((dt) => {
  window.__deck.test.frame(dt);
  const s = window.__deck.state();
  return { index: s.index, beat: s.beat, autoplay: s.autoplay, transition: !!s.transition };
}, 1 / fps);

const t0 = Date.now();
let st, lastKey = '';
for (;;) {
  st = await stepOne();
  if (st.index > to) break; // the next scene's transition has started: cut here
  await shot();
  const key = `${st.index}.${st.beat}`;
  if (key !== lastKey) {
    lastKey = key;
    const el = (Date.now() - t0) / 1000;
    process.stdout.write(`\r${scenes[st.index].id} beat ${st.beat + 1}/${scenes[st.index].durs.length}  ${(n / fps).toFixed(1)} s of video in ${el.toFixed(0)} s   `);
  }
  if (!st.autoplay && !st.transition) break; // autoplay finished on the last beat
  if (n / fps > audioSecs - TAIL - 1) { console.warn('\nstopping: longer than expected'); break; }
}
for (let k = 0; k < Math.round(TAIL * fps); k++) { await stepOne(); await shot(); }
console.log();

let wav = null;
if (withAudio) {
  const size = await page.evaluate(() => window.__deck.test.renderAudio().catch(() => 0));
  if (size) {
    const parts = [];
    for (let o = 0; o < size; o += 4 << 20) parts.push(Buffer.from(await page.evaluate(([a, b]) => window.__deck.test.audioChunk(a, b), [o, 4 << 20]), 'base64'));
    wav = path.join(tmp, 'sound.wav');
    fs.writeFileSync(wav, Buffer.concat(parts));
  }
}
await browser.close();

const secs = n / fps;
const fadeAt = Math.max(0, secs - TAIL).toFixed(3);
const ff = ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(tmp, 'f%06d.jpg')];
if (wav) ff.push('-i', wav);
ff.push('-vf', `fade=t=out:st=${fadeAt}:d=${TAIL}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', crf, '-preset', 'slow');
if (wav) ff.push('-af', `atrim=0:${secs.toFixed(3)},afade=t=out:st=${fadeAt}:d=${TAIL}`, '-c:a', 'aac', '-b:a', '192k');
ff.push('-t', secs.toFixed(3), '-movflags', '+faststart', out);
execFileSync('ffmpeg', ff);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`wrote ${path.relative(process.cwd(), out)} (${(fs.statSync(out).size / 1048576).toFixed(1)} MB, ${secs.toFixed(1)} s${wav ? ', with sound' : ', silent'})`);
