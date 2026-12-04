#!/usr/bin/env node
// tools/check.mjs: build a deck, open it in headless Chromium and photograph
// every beat of every scene (and the middle of every transition).
//   npm run check -- <deck>                     all scenes
//   npm run check -- <deck> --only <scene>      one scene alone (file name from deck.json);
//                                               safe to run for several scenes at once
//   options: --size 1280x720  --no-trans  --t 3 (scene seconds)  --aspect 4:3 (extra pass)
//            --mid (also photograph every beat half-way through its animation)
// Output: decks/<deck>/check/*.png (with --only: check/<scene>/), sheet.png
//         (all frames on one image), report.md and report.json (errors, blank
//         frames, timings).
// Exit code 1 when a scene throws or the page logs errors.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { buildDeck } from './build.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : d;
};
const name = args.find((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1].startsWith("--") && !["--no-trans", "--dev", "--mid"].includes(args[i - 1])));
const only = opt('only', null);
const [W, H] = opt('size', '1280x720').split('x').map(Number);
const sceneT = +opt('t', 3);
const doMid = args.includes('--mid');
const doTrans = !args.includes('--no-trans') && !only;
const aspect = opt('aspect', null);

async function loadPlaywright() {
  try { return (await import('playwright')).default ?? (await import('playwright')); } catch {}
  const req = createRequire(import.meta.url);
  for (const p of [process.cwd(), '/opt/node-tools/node_modules', path.join(process.env.HOME || '', '.npm-global/lib/node_modules')]) {
    try { return req(req.resolve('playwright', { paths: [p] })); } catch {}
  }
  console.error('Playwright is not installed. Run:\n  npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}

const t0 = Date.now();
let built, outDir;
try {
  const { deckDir } = await import('./build.mjs');
  const dir = deckDir(name);
  outDir = only ? path.join(dir, 'check', only) : path.join(dir, 'check');
  built = await buildDeck(name, { dev: true, only, out: only ? path.join(outDir, 'preview.html') : null });
} catch (e) {
  const msg = e.errors ? e.errors.map((er) => `${er.text}${er.location ? ` (${er.location.file}:${er.location.line}:${er.location.column})\n    ${er.location.lineText}` : ''}`).join('\n') : e.message;
  console.error('BUILD FAILED\n' + msg);
  process.exit(1);
}
// keep other scenes' folders when checking the whole deck; replace only our own files
if (only) fs.rmSync(outDir, { recursive: true, force: true });
else for (const f of fs.existsSync(outDir) ? fs.readdirSync(outDir) : []) if (/\.(png|json|md|html)$/.test(f)) fs.rmSync(path.join(outDir, f));
fs.mkdirSync(outDir, { recursive: true });
if (only) fs.writeFileSync(path.join(outDir, 'preview.html'), built.html);

const { chromium } = await loadPlaywright();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const report = { deck: built.slug, file: built.file, bytes: built.bytes, size: `${W}x${H}`, scenes: [], errors: [], console: [], warnings: [], shots: [] };

async function run(w, h, tag) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  page.on('console', (m) => {
    if (/GPU stall due to ReadPixels|GL Driver Message/.test(m.text())) return;
    if (m.type() === 'error' || m.type() === 'warning') report.console.push({ type: m.type(), text: m.text().slice(0, 2000) });
  });
  page.on('pageerror', (e) => report.errors.push({ scene: null, phase: 'page', message: e.message, stack: e.stack }));
  await page.goto('file://' + built.file + '?headless');
  try {
    await page.waitForFunction(() => window.__deck && window.__deck.test, null, { timeout: 120000 });
  } catch {
    report.errors.push({ scene: null, phase: 'boot', message: 'Deck did not start within 120 s (see console messages)' });
    await page.close();
    return;
  }
  const scenes = await page.evaluate(() => window.__deck.scenes);
  if (tag === '') report.scenes = scenes.map((s) => ({ ...s, frames: [] }));
  const stats = async () =>
    page.evaluate(() => {
      const c = document.querySelector('canvas#stage');
      const s = document.createElement('canvas');
      s.width = 96; s.height = 54;
      const g = s.getContext('2d');
      g.drawImage(c, 0, 0, 96, 54);
      const d = g.getImageData(0, 0, 96, 54).data;
      let sum = 0, sq = 0;
      const n = d.length / 4;
      for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; sum += l; sq += l * l; }
      const mean = sum / n;
      return { mean: +mean.toFixed(1), std: +Math.sqrt(Math.max(0, sq / n - mean * mean)).toFixed(1) };
    });
  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i];
    const num = String((only ? built.meta.scenes.findIndex((x) => x.replace(/\.js$/, '') === only) : i) + 1).padStart(2, '0');
    if (doTrans && i > 0 && !tag) {
      const ts = Date.now();
      const r = await page.evaluate(([i, t]) => window.__deck.test.trans(i, 0.5, { t }).then((r) => ({ error: r.error ? (r.error.message || String(r.error)) : null })), [i, sceneT]);
      const file = `${num}-${sc.id}-enter${tag}.png`;
      await page.screenshot({ path: path.join(outDir, file) });
      report.shots.push({ file, scene: sc.id, label: `${num} enter (${typeof sc.transition === 'string' ? sc.transition : sc.transition?.type || 'fade'})`, ms: Date.now() - ts, ...(await stats()) });
    }
    for (let b = 0; b < sc.beats; b++) {
      if (doMid && !tag) {
        const ts = Date.now();
        await page.evaluate(([i, b, t]) => window.__deck.test.seek(i, b, { t, p: 0.5 }), [i, b, sceneT]);
        const file = `${num}-${sc.id}-b${b + 1}-mid.png`;
        await page.screenshot({ path: path.join(outDir, file) });
        report.shots.push({ file, scene: sc.id, label: `${num} ${sc.id} beat ${b + 1}/${sc.beats} (mid)`, ms: Date.now() - ts, ...(await stats()) });
      }
      const ts = Date.now();
      const r = await page.evaluate(([i, b, t]) => window.__deck.test.seek(i, b, { t }).then((r) => ({ error: r.error || null })), [i, b, sceneT]);
      const file = `${num}-${sc.id}-b${b + 1}${tag}.png`;
      await page.screenshot({ path: path.join(outDir, file) });
      const st = await stats();
      const shot = { file, scene: sc.id, label: `${num} ${sc.id} beat ${b + 1}/${sc.beats}${tag}`, ms: Date.now() - ts, ...st };
      if (st.std < 1.5) report.warnings.push(`${file}: frame is almost flat (mean ${st.mean}, std ${st.std}): nothing visible?`);
      report.shots.push(shot);
    }
    // a few live frames to catch errors that only happen while animating
    await page.evaluate(() => window.__deck.test.frame(1 / 30, 8));
  }
  const errs = await page.evaluate(() => window.__deck.errors);
  for (const e of errs) if (!report.errors.some((x) => x.scene === e.scene && x.phase === e.phase)) report.errors.push(e);
  await page.close();
}

await run(W, H, '');
if (aspect) {
  const [a, b] = aspect.split(':').map(Number);
  await run(Math.round((H * a) / b), H, `-${a}x${b}`);
}

// contact sheet: every frame on one image, for a quick look
if (report.shots.length) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
  const cells = report.shots.map((s) => `<figure><img src="${s.file}"><figcaption>${s.label}</figcaption></figure>`).join('');
  const sheetHtml = path.join(outDir, 'sheet.html');
  fs.writeFileSync(sheetHtml, `<style>body{margin:0;background:#111;color:#bbb;font:12px monospace;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:8px}
    figure{margin:0}img{width:100%;display:block;border:1px solid #333}figcaption{padding:3px 0}</style>${cells}`);
  await page.goto('file://' + sheetHtml);
  await page.waitForLoadState('load');
  await page.screenshot({ path: path.join(outDir, 'sheet.png'), fullPage: true });
  await page.close();
}
await browser.close();

report.seconds = Math.round((Date.now() - t0) / 100) / 10;
fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
const md = [
  `# Check: ${report.deck}`,
  '',
  `Built \`${path.relative(process.cwd(), report.file)}\` (${(report.bytes / 1024).toFixed(0)} KB). ${report.shots.length} frames at ${report.size} in ${report.seconds} s.`,
  '',
  `## Errors (${report.errors.length})`,
  ...(report.errors.length ? report.errors.map((e) => `- **${e.scene ?? 'page'}** (${e.phase}): ${e.message}\n\n  \`\`\`\n  ${(e.stack || '').split('\n').slice(0, 6).join('\n  ')}\n  \`\`\``) : ['None.']),
  '',
  `## Console (${report.console.length})`,
  ...(report.console.length ? report.console.slice(0, 40).map((c) => `- ${c.type}: ${c.text.split('\n')[0].slice(0, 300)}`) : ['Clean.']),
  '',
  `## Warnings (${report.warnings.length})`,
  ...(report.warnings.length ? report.warnings.map((w) => `- ${w}`) : ['None.']),
  '',
  '## Frames',
  '',
  'Look at `sheet.png` for all of them at once.',
  '',
  ...report.shots.map((s) => `- \`${s.file}\`: ${s.label}, mean ${s.mean}, std ${s.std}, ${s.ms} ms`),
  '',
].join('\n');
fs.writeFileSync(path.join(outDir, 'report.md'), md);

const consoleErrors = report.console.filter((c) => c.type === 'error');
console.log(`${report.shots.length} frames -> ${path.relative(process.cwd(), outDir)}/ (sheet.png, report.md)`);
console.log(`errors: ${report.errors.length}, console errors: ${consoleErrors.length}, warnings: ${report.warnings.length}`);
for (const e of report.errors) console.log(`  ERROR ${e.scene ?? 'page'} (${e.phase}): ${e.message}`);
for (const c of consoleErrors.slice(0, 10)) console.log(`  console: ${c.text.split('\n')[0].slice(0, 200)}`);
for (const w of report.warnings.slice(0, 10)) console.log(`  warn: ${w}`);
process.exit(report.errors.length || consoleErrors.length ? 1 : 0);
