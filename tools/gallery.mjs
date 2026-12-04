#!/usr/bin/env node
// tools/gallery.mjs: publish decks to docs/ for GitHub Pages.
//   npm run gallery -- example light-years
// Builds each deck into docs/decks/<deck>.html, makes a poster image from a
// checked frame (deck.json "poster": "<frame name in check/>", run
// `npm run check -- <deck>` first) and writes docs/index.html linking them all.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { buildDeck, ROOT } from './build.mjs';

const names = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!names.length) {
  console.error('usage: npm run gallery -- <deck> [<deck> ...]');
  process.exit(1);
}
const out = path.join(ROOT, 'docs');
fs.mkdirSync(path.join(out, 'decks'), { recursive: true });
fs.mkdirSync(path.join(out, 'media'), { recursive: true });
fs.writeFileSync(path.join(out, '.nojekyll'), '');

let chromium = null;
try {
  const req = createRequire(import.meta.url);
  for (const p of [process.cwd(), '/opt/node-tools/node_modules']) {
    try { ({ chromium } = req(req.resolve('playwright', { paths: [p] }))); break; } catch {}
  }
} catch {}
const browser = chromium ? await chromium.launch() : null;

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const cards = [];
for (const name of names) {
  const r = await buildDeck(name);
  fs.copyFileSync(r.file, path.join(out, 'decks', `${r.slug}.html`));
  let poster = null;
  const frame = r.meta.poster && path.join(r.dir, 'check', `${r.meta.poster}.png`);
  if (frame && fs.existsSync(frame) && browser) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto('file://' + frame);
    poster = `media/${r.slug}.jpg`;
    await page.screenshot({ path: path.join(out, poster), type: 'jpeg', quality: 84 });
    await page.close();
  } else if (fs.existsSync(path.join(out, 'media', `${r.slug}.jpg`))) poster = `media/${r.slug}.jpg`;
  else console.warn(`${name}: no poster (set "poster" in deck.json and run npm run check first)`);
  cards.push({ slug: r.slug, title: r.meta.title, blurb: r.meta.blurb || '', scenes: r.meta.scenes.length, kb: Math.round(r.bytes / 1024), poster, theme: r.meta.theme || {} });
  console.log(`${name}: docs/decks/${r.slug}.html (${Math.round(r.bytes / 1024)} KB)${poster ? ', ' + poster : ''}`);
}
if (browser) await browser.close();

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>cinematic-html-deck: examples</title>
<meta name="description" content="Presentations where every slide is a real-time WebGL scene with synthesized sound, in one HTML file.">
<style>
:root{--bg:#0b0b0f;--ink:#f2efe8;--muted:#8d897f;--line:rgba(255,255,255,.09)}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1120px;margin:0 auto;padding:72px 28px 96px}
h1{font:400 clamp(38px,6vw,64px)/1.05 "Newsreader",Georgia,"Times New Roman",serif;letter-spacing:-.01em;margin:0 0 18px}
.lede{max-width:680px;color:#cfcac0;font-size:18px;margin:0 0 12px}
.kicker{font:500 12px ui-monospace,"SF Mono",Menlo,monospace;letter-spacing:.2em;text-transform:uppercase;color:var(--muted);margin-bottom:22px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:28px;margin-top:48px}
a.card{display:block;color:inherit;text-decoration:none;border:1px solid var(--line);border-radius:16px;overflow:hidden;background:#111118;transition:transform .25s,border-color .25s}
a.card:hover{transform:translateY(-3px);border-color:rgba(255,255,255,.22)}
.poster{aspect-ratio:16/9;background:#000 center/cover no-repeat;position:relative}
.play{position:absolute;inset:auto auto 16px 16px;font:500 12px ui-monospace,Menlo,monospace;letter-spacing:.14em;text-transform:uppercase;padding:8px 13px;border-radius:99px;background:rgba(0,0,0,.55);backdrop-filter:blur(8px)}
.body{padding:20px 22px 24px}
.body h2{font:400 28px/1.2 "Newsreader",Georgia,serif;margin:0 0 8px}
.body p{margin:0 0 12px;color:#bdb8ae;font-size:15px}
.meta{font:12px ui-monospace,Menlo,monospace;color:var(--muted);letter-spacing:.06em}
.keys{margin-top:56px;padding-top:28px;border-top:1px solid var(--line);color:var(--muted);font-size:14px}
.keys code,.keys kbd{font:12px ui-monospace,Menlo,monospace;color:var(--ink)}
a{color:var(--ink)}
</style>
</head>
<body>
<main>
<div class="kicker">cinematic-html-deck</div>
<h1>Every slide, a small film.</h1>
<p class="lede">Each scene is a real-time WebGL picture with letter-by-letter type, a moving camera and sound synthesized in the browser. Each deck is one HTML file, written with Claude Code.</p>
<p class="lede" style="font-size:15px;color:var(--muted)">Open a deck, then click or press a key to start (sound starts then). <kbd>→</kbd> next, <kbd>←</kbd> back, <kbd>F</kbd> fullscreen, <kbd>?</kbd> all keys. Best on a laptop or desktop.</p>
<div class="grid">
${cards
  .map(
    (c) => `<a class="card" href="decks/${c.slug}.html">
  <div class="poster" style="background-image:url(${c.poster || ''});background-color:${esc(c.theme.bg || '#000')}"><span class="play">▶ Play</span></div>
  <div class="body"><h2>${esc(c.title)}</h2><p>${esc(c.blurb)}</p><div class="meta">${c.scenes} scenes · ${c.kb} KB · one file</div></div>
</a>`,
  )
  .join('\n')}
</div>
<div class="keys">Source, the scene API and the <code>/deck</code> skill: <a href="https://github.com/cxbrucewayen/cinematic-html-deck">github.com/cxbrucewayen/cinematic-html-deck</a></div>
</main>
</body>
</html>
`;
fs.writeFileSync(path.join(out, 'index.html'), html);
console.log(`wrote docs/index.html (${cards.length} decks)`);
