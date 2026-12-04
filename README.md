# cinematic-html-deck

Presentations where every slide is a small film. Each scene is a real-time
WebGL picture (3-D, particles, shaders, light that blooms), its words animate
letter by letter, the camera moves with your clicks, and the sound is
synthesized live. The finished deck is **one HTML file**: open it in a browser
and present. No PowerPoint, no server, works offline.

Claude Code makes the decks: type `/deck <topic>` and a team of sub-agents
writes a storyboard, builds a custom scene for every slide, checks every frame
in a headless browser, fixes what's wrong, and hands you the file.

![The example deck, every beat](docs/example-sheet.jpg)

**Watch the examples in your browser:**
https://cxbrucewayen.github.io/cinematic-html-deck/

- [One Percent](https://cxbrucewayen.github.io/cinematic-html-deck/decks/example.html):
  the reference deck (`decks/example/`), written by hand.
- [Looking Back](https://cxbrucewayen.github.io/cinematic-html-deck/decks/light-years.html):
  made end to end by `/deck` and its sub-agents (`decks/light-years/`, with
  the storyboard they wrote).

## Make a deck

In Claude Code, in this repository:

```
/deck A 10-minute talk for new engineers on how the internet routes a packet
```

Say who the audience is, how long, which language, and give any notes or data
files to use. What happens:

1. **Director** (`.claude/agents/deck-director.md`) writes
   `decks/<slug>/deck.json` (palette, fonts, music key and mood, scene order)
   and `STORYBOARD.md`: for each scene the exact words on screen, the beats and
   speaker notes, and a concrete visual idea.
2. **Scene writers** (`scene-writer.md`), one per scene, all at once. Each
   writes `scenes/<id>.js`, then runs `npm run check -- <slug> --only <id>`,
   looks at the screenshots of every beat and fixes its scene until it's right.
3. **Reviewer** (`deck-reviewer.md`) checks the whole deck: every frame, every
   transition, text, contrast, consistency, sound. It fixes the scene files
   and re-checks.
4. `npm run build -- <slug>` produces `decks/<slug>/dist/<slug>.html`.

Mistakes along the way are expected: the check-and-fix loops are there to
catch them.

## Present

Open the `.html` file (Chrome, Edge, Safari, Firefox; a laptop GPU is enough).
Click or press a key to start: the sound starts then.

| Key | |
|---|---|
| → Space PageDown, click | next beat / scene |
| ← PageUp, right-click | back (animations play in reverse) |
| Home / End, `3` Enter | jump |
| F | fullscreen |
| N / P | speaker notes / presenter window with timer |
| M | sound on / off |
| A | autoplay |
| B | black screen |
| ? | help |

Links like `deck.html#3.2` open scene 3 at beat 2. On a slow machine the deck
lowers its resolution by itself to keep the motion smooth.

## Write or change scenes yourself

```bash
npm install
```

```bash
npm run new -- my-talk "My Talk"
```

```bash
npm run dev -- my-talk
```

Edit `decks/my-talk/scenes/*.js`; the preview at http://localhost:5173 reloads
on save. A scene looks like this:

```js
export default {
  id: 'hello',
  transition: 'burn',
  music: { mood: 'dream' },
  beats: [{ dur: 1.5, notes: 'What I say here.' }, { dur: 2 }],
  create(ctx) {
    const layer = ctx.layer();
    const title = ctx.text('Hello', { font: 'serif', size: 160, x: 960, y: 540, align: 'center', anchor: 'middle' });
    layer.add(title.mesh);
    const sky = ctx.pass(ctx.GLSL.noise + `void main(){ fragColor = vec4(vec3(fbm(vUv * 4. + uTime * .1)) * .2, 1.); }`);
    return {
      update(s) { title.show(s.k(0, 0, 1.5), { style: 'spiral' }); s.cue('chime', s.k(1) > 0); },
      render(target) { sky.render(target); ctx.draw(layer, ctx.view.cam, target, { clear: false }); },
    };
  },
};
```

Everything a scene can use is in [docs/SCENE_API.md](docs/SCENE_API.md); how
the engine works is in [docs/ENGINE.md](docs/ENGINE.md). `decks/example/` is a
complete four-scene deck with its storyboard.

| Command | |
|---|---|
| `npm run build -- <deck>` | one self-contained HTML file in `decks/<deck>/dist/` |
| `npm run check -- <deck>` | headless screenshots of every beat and transition, contact sheet, error report (needs Playwright: `npm i -D playwright && npx playwright install chromium`) |
| `npm run dev -- <deck>` | live preview |
| `npm run sounds` | every synthesized sound as a WAV file |
| `npm run gallery -- <deck> ...` | publish decks to `docs/` (GitHub Pages) with a gallery page |

## What the engine does

- **Design space** of 1920 × 1080 that never letterboxes: other screen shapes
  show more of the scene.
- **Beats** with their own clocks: going back rewinds animations; jumping
  lands on a settled frame; durations stretch to what a scene animates.
- **Text** drawn per glyph on the GPU: rise, blur, focus, spiral, scatter,
  type, flip... or any custom per-letter motion. Embedded Geist, Geist Mono and
  Newsreader; other scripts use system fonts.
- **Rendering**: half-float targets, bloom, AgX/ACES tone mapping, grain,
  vignette, chromatic aberration, dithered output; adaptive resolution.
- **Cameras** that keep 16:9 framing, orbit rigs, hand-held sway, keyframed
  paths, log-scale dollies, off-axis "window" projection.
- **Transitions**: fade, black, wipe, zoom, shatter, burn, glitch, ripple,
  pixel, slide, portal (the next scene opens inside a window of this one),
  cut. Both scenes keep animating during them.
- **Sound**, all synthesized: about twenty effects, ambience layers (wind,
  water, hum, drone...), PADsynth music beds in just intonation that move with
  the beats, reverb.
- **Robustness**: shaders compiled during loading; a scene that throws shows
  its error instead of taking the deck down.

## Licence

MIT (see `LICENSE`). Bundled fonts: SIL Open Font License 1.1 (`fonts/`).
three.js: MIT.
