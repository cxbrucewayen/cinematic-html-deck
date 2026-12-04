#!/usr/bin/env node
// tools/record.mjs: render a deck playing, beat by beat, to a video file.
//   npm run record -- <deck> [--fps 30] [--size 1280x720] [--from 1] [--to 5] [--pad .8] [--out file.mp4]
// Frames are rendered off-line with a fixed time step, so the video is smooth
// whatever the machine. Each beat plays for its duration plus --pad seconds,
// then the deck advances (transitions included). Silent: sound is live-only.
// Needs Playwright and ffmpeg.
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
const name = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const fps = +opt('fps', 30);
const [W, H] = opt('size', '1280x720').split('x').map(Number);
const from = +opt('from', 1) - 1;
const pad = +opt('pad', 0.8);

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
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-rec-'));

const browser = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.goto('file://' + built.file + '?headless');
await page.waitForFunction(() => window.__deck && window.__deck.test, null, { timeout: 180000 });
const scenes = await page.evaluate(() => window.__deck.scenes.map((s) => ({ id: s.id, durs: s.durs })));

let n = 0;
const shot = async () => {
  await page.screenshot({ path: path.join(tmp, `f${String(n++).padStart(6, '0')}.jpg`), type: 'jpeg', quality: 92 });
};
const step = async (sec) => {
  const k = Math.max(1, Math.round(sec * fps));
  for (let i = 0; i < k; i++) {
    await page.evaluate((dt) => window.__deck.test.frame(dt), 1 / fps);
    await shot();
  }
};
const state = () => page.evaluate(() => window.__deck.state());

if (from > 0) await page.evaluate((i) => window.__deck.go(i, 0, 'jump'), from);
await step(0.6); // let a jump settle
for (let i = from; i <= to; i++) {
  for (let b = 0; b < scenes[i].durs.length; b++) {
    await step(scenes[i].durs[b] + pad);
    process.stdout.write(`\r${scenes[i].id} beat ${b + 1}/${scenes[i].durs.length}  (${n} frames)   `);
    if (i === to && b === scenes[i].durs.length - 1) break;
    await page.evaluate(() => window.__deck.next());
    while ((await state()).transition) await step(1 / fps);
  }
}
await step(0.8);
await browser.close();
console.log();
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(tmp, 'f%06d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'slow', '-movflags', '+faststart', out]);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`wrote ${path.relative(process.cwd(), out)} (${(fs.statSync(out).size / 1048576).toFixed(1)} MB, ${(n / fps).toFixed(1)} s)`);
