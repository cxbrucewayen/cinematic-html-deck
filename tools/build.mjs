#!/usr/bin/env node
// tools/build.mjs: bundle a deck into ONE self-contained .html file.
//   npm run build -- <deck>            -> decks/<deck>/dist/<deck>.html
//   npm run build -- <deck> --dev      (not minified, keeps names for stack traces)
// Everything is inlined: engine, three.js, scenes, fonts (base64), assets (data URLs).
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FONT_FILES, FONT_CREDITS } from './fonts.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const MIME = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.svg': 'image/svg+xml', '.avif': 'image/avif', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
  '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain', '.glb': 'model/gltf-binary',
};

/** decks/<name> or a path to a deck folder */
export function deckDir(name) {
  if (!name) throw new Error('Which deck? e.g. npm run build -- example');
  const direct = path.resolve(name);
  if (fs.existsSync(path.join(direct, 'deck.json'))) return direct;
  const d = path.join(ROOT, 'decks', name);
  if (!fs.existsSync(path.join(d, 'deck.json'))) throw new Error(`No deck.json in ${d}`);
  return d;
}

export function readDeck(dir) {
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'deck.json'), 'utf8'));
  if (!Array.isArray(meta.scenes) || !meta.scenes.length) throw new Error('deck.json needs "scenes": ["file-name", ...] (files in scenes/)');
  const files = meta.scenes.map((s) => path.join(dir, 'scenes', s.endsWith('.js') ? s : `${s}.js`));
  return { meta, files };
}

function mustExist(files) {
  for (const f of files) if (!fs.existsSync(f)) throw new Error(`deck.json lists scene "${path.basename(f, '.js')}" but ${path.relative(ROOT, f)} does not exist`);
}

function assetMap(dir) {
  const a = path.join(dir, 'assets');
  const out = {};
  if (!fs.existsSync(a)) return out;
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else {
        const mime = MIME[path.extname(e.name).toLowerCase()] || 'application/octet-stream';
        out[path.relative(a, p).split(path.sep).join('/')] = `data:${mime};base64,${fs.readFileSync(p).toString('base64')}`;
      }
    }
  };
  walk(a);
  return out;
}

function fontCss() {
  return FONT_FILES.map((f) => {
    const b64 = fs.readFileSync(path.join(ROOT, 'fonts', f.file)).toString('base64');
    return `@font-face{font-family:"${f.family}";src:url(data:font/woff2;base64,${b64}) format("woff2");font-weight:${f.weight};font-style:${f.style};font-display:block}`;
  }).join('\n');
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * Build a deck. Returns { html, file, bytes, warnings }.
 * opts: dev (no minify), write (default true), extraScript (dev live reload),
 *       only (a scene file name from deck.json: build a deck of that scene alone),
 *       out (output file path)
 */
export async function buildDeck(name, { dev = false, write = true, extraScript = '', only = null, out: outFile = null } = {}) {
  const dir = deckDir(name);
  let { meta, files } = readDeck(dir);
  if (only) {
    const k = meta.scenes.findIndex((s) => s.replace(/\.js$/, '') === only.replace(/\.js$/, ''));
    if (k < 0) throw new Error(`"${only}" is not in deck.json "scenes" (${meta.scenes.join(', ')})`);
    files = [files[k]];
    meta = { ...meta, gate: false };
  }
  mustExist(files); // with --only, only the scene being built has to exist
  const slug = path.basename(dir);
  const imp = (p) => JSON.stringify(p.split(path.sep).join('/'));
  const entry = [
    `import { startDeck } from ${imp(path.join(ROOT, 'engine/index.js'))};`,
    `import meta from ${imp(path.join(dir, 'deck.json'))};`,
    ...files.map((f, i) => `import s${i} from ${imp(f)};`),
    `const assets = ${JSON.stringify(assetMap(dir))};`,
    `startDeck({ meta, scenes: [${files.map((_, i) => `s${i}`).join(', ')}], assets }).catch((e) => console.error('[deck] boot failed', e));`,
  ].join('\n');
  const r = await esbuild.build({
    stdin: { contents: entry, resolveDir: ROOT, loader: 'js', sourcefile: 'deck-entry.js' },
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2020',
    minify: !dev,
    keepNames: dev,
    write: false,
    logLevel: 'silent',
    nodePaths: [path.join(ROOT, 'node_modules')],
    loader: { '.glsl': 'text', '.vert': 'text', '.frag': 'text' },
    legalComments: 'none',
  });
  const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const theme = meta.theme || {};
  const html = `<!doctype html>
<html lang="${esc(meta.lang || 'en')}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(meta.title || slug)}</title>
<!-- Built with cinematic-html-deck. Includes three.js (MIT, (c) 2010-2025 three.js authors). ${esc(FONT_CREDITS)} -->
<style>
${fontCss()}
html,body{margin:0;height:100%;overflow:hidden;background:${esc(theme.bg || '#0b0b0f')};color:${esc(theme.ink || '#f2efe8')}}
canvas#stage{position:fixed;inset:0;display:block;touch-action:none;cursor:default}
</style>
</head>
<body>
<canvas id="stage"></canvas>
<script>${js}</script>${extraScript}
</body>
</html>
`;
  const out = outFile || path.join(dir, 'dist', `${slug}.html`);
  if (write) {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, html);
  }
  return { html, file: out, bytes: Buffer.byteLength(html), warnings: r.warnings, dir, meta, slug };
}

// CLI
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const name = args.find((a) => !a.startsWith('--'));
  try {
    const t0 = Date.now();
    const r = await buildDeck(name, { dev: args.includes('--dev') });
    for (const w of r.warnings) console.warn('warning:', w.text);
    console.log(`built ${path.relative(process.cwd(), r.file)}  ${(r.bytes / 1024).toFixed(0)} KB  in ${Date.now() - t0} ms`);
  } catch (e) {
    if (e.errors) for (const er of e.errors) console.error(`error: ${er.text}${er.location ? `\n  at ${er.location.file}:${er.location.line}:${er.location.column}\n  ${er.location.lineText}` : ''}`);
    else console.error('error:', e.message);
    process.exit(1);
  }
}
