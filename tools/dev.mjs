#!/usr/bin/env node
// tools/dev.mjs: live preview while you write scenes.
//   npm run dev -- <deck> [--port 5173]
// Rebuilds on every change in the deck folder or engine/ and reloads the page
// (keeping your place via the #scene.beat link). Build errors show in the page.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { buildDeck, deckDir, ROOT } from './build.mjs';

const args = process.argv.slice(2);
const name = args.find((a) => !a.startsWith('--') && !/^\d+$/.test(a));
const pi = args.indexOf('--port');
const port = pi >= 0 ? +args[pi + 1] : 5173;
const dir = deckDir(name);
const clients = new Set();
let html = '<p>building…</p>';
let version = 0;

const RELOAD = `<script>(()=>{const es=new EventSource('/__events');es.onmessage=()=>location.reload();})()</script>`;

async function rebuild() {
  const t0 = Date.now();
  try {
    const r = await buildDeck(name, { dev: true, write: false, extraScript: RELOAD });
    html = r.html;
    console.log(`rebuilt in ${Date.now() - t0} ms (${(r.bytes / 1024).toFixed(0)} KB)`);
  } catch (e) {
    const msg = e.errors ? e.errors.map((er) => `${er.text}\n  ${er.location ? `${er.location.file}:${er.location.line}:${er.location.column}\n  ${er.location.lineText}` : ''}`).join('\n\n') : e.stack || e.message;
    console.error('build failed:\n' + msg);
    html = `<!doctype html><body style="background:#160a0a;color:#ffd6d6;font:15px/1.5 ui-monospace,monospace;padding:40px;white-space:pre-wrap">Build failed\n\n${msg.replace(/</g, '&lt;')}</body>${RELOAD}`;
  }
  version++;
  for (const c of clients) c.write(`data: ${version}\n\n`);
}

let timer = 0;
const onChange = (f) => {
  if (f && /(^|[\\/])(dist|check)([\\/]|$)/.test(f)) return;
  clearTimeout(timer);
  timer = setTimeout(rebuild, 80);
};
fs.watch(dir, { recursive: true }, (_, f) => onChange(f));
fs.watch(path.join(ROOT, 'engine'), { recursive: true }, () => onChange());

http
  .createServer((req, res) => {
    if (req.url.startsWith('/__events')) {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
      res.write(': hi\n\n');
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    const url = req.url.split('?')[0];
    if (url.startsWith('/assets/')) {
      const f = path.join(dir, decodeURIComponent(url));
      if (f.startsWith(path.join(dir, 'assets')) && fs.existsSync(f)) return fs.createReadStream(f).pipe(res);
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(html);
  })
  .listen(port, () => console.log(`dev server: http://localhost:${port}/  (deck: ${path.relative(ROOT, dir)})`));

await rebuild();
