#!/usr/bin/env node
// tools/new-deck.mjs: make an empty deck to start from.
//   npm run new -- <name> ["Title"]
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './build.mjs';

const [name, title = 'Untitled'] = process.argv.slice(2);
if (!name || !/^[a-z0-9][a-z0-9-]*$/.test(name)) {
  console.error('usage: npm run new -- <name-in-kebab-case> ["Title"]');
  process.exit(1);
}
const dir = path.join(ROOT, 'decks', name);
if (fs.existsSync(dir)) {
  console.error(`decks/${name} already exists`);
  process.exit(1);
}
fs.mkdirSync(path.join(dir, 'scenes'), { recursive: true });
fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
fs.writeFileSync(
  path.join(dir, 'deck.json'),
  JSON.stringify({ title, lang: 'en', theme: { mood: 'warm' }, scenes: ['title'] }, null, 2) + '\n',
);
fs.writeFileSync(
  path.join(dir, 'scenes', 'title.js'),
  `// A title scene: drifting light behind the title, letters arrive one by one.
export default {
  id: 'title',
  title: ${JSON.stringify(title)},
  transition: 'fade',
  beats: [
    { dur: 2.2, notes: 'Say the title.' },
    { dur: 1.2, notes: 'The promise of the talk.' },
  ],
  create(ctx) {
    const { view, theme } = ctx;
    const bg = ctx.pass(ctx.GLSL.noise + ctx.GLSL.color + \`
      uniform vec3 uA, uB;
      void main(){
        vec2 q = (vUv - .5) * vec2(uRes.x / uRes.y, 1.);
        float n = fbm(q * 2.2 + warp2(q * 1.5, uTime * .05) * 1.4);
        vec3 c = mix(uA, uB, smoothstep(.35, .9, n) * (1. - length(q) * .9));
        fragColor = vec4(c, 1.);
      }\`, { uA: ctx.color('bg', 'srgb'), uB: ctx.color('accent', 'srgb').multiplyScalar(.45) });
    const layer = ctx.layer();
    const title = ctx.text(${JSON.stringify(title)}, { font: theme.display, size: 150, x: 960, y: 520, align: 'center', anchor: 'middle', maxWidth: 1500 });
    const sub = ctx.text('A cinematic deck', { size: 38, x: 960, y: 660, align: 'center', color: theme.muted });
    layer.add(title.mesh, sub.mesh);
    return {
      update(s) {
        title.show(s.k(0, 0.2, 2.2), { style: 'blur', stagger: 0.55 });
        sub.show(s.k(1, 0, 1.2), { style: 'rise', by: 'word' });
        s.cue('chime', s.k(1, 0, 0.1) > 0);
      },
      render(target) {
        bg.render(target);
        ctx.draw(layer, view.cam, target, { clear: false });
      },
    };
  },
};
`,
);
console.log(`created decks/${name}/ - preview it with:  npm run dev -- ${name}`);
