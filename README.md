<div align="center">

**English** · [简体中文](README.zh-CN.md)

# cinematic-html-deck

### Slides that play like film. Made with Codex or Claude Code. Shipped as one HTML file.

Type `$deck <your topic>` in Codex or `/deck <your topic>` in Claude Code.<br>
Your assistant writes the storyboard, builds a real-time WebGL scene for every slide,<br>
composes the sound, checks the frames in a headless browser and fixes what's wrong.

[![MIT](https://img.shields.io/badge/license-MIT-f5c26b?style=flat-square)](LICENSE)
[![three.js](https://img.shields.io/badge/three.js-r187-white?style=flat-square&logo=threedotjs&logoColor=black)](https://threejs.org)
[![one file](https://img.shields.io/badge/output-one%20.html%20file-6fa8ff?style=flat-square)](#what-you-get)
[![Codex](https://img.shields.io/badge/skill-Codex-16866b?style=flat-square)](.agents/skills/deck/SKILL.md)
[![Claude Code](https://img.shields.io/badge/skill-Claude%20Code-d97757?style=flat-square)](.claude/skills/deck/SKILL.md)
[![no PowerPoint](https://img.shields.io/badge/PowerPoint-not%20needed-333?style=flat-square)](#faq)

<a href="https://cxbrucewayen.github.io/cinematic-html-deck/"><img src="docs/media/hero.webp" alt="Moments from Three Minutes of Forever, a deck made with cinematic-html-deck: the Big Bang, the first stars, a cosmic clock, a dive into the last second, a red giant, a candle" width="760"></a>

**[▶ Watch the live decks](https://cxbrucewayen.github.io/cinematic-html-deck/)** — they run in your browser, sound included (click to start)

</div>

---

## Why

A slide deck is a sequence of frames shown to a room. Most tools give you
boxes of text on a white rectangle. This one gives every slide its own
**camera, light, particles, shaders and score**, and still opens with a
double-click:

- 🎬 **Every slide is a scene.** Real-time 3-D and shader work at 60 fps, not
  video: it reacts to your clicks, rewinds when you go back, and fills any
  screen shape without letterboxing.
- ✍️ **Every letter moves.** Text is drawn glyph by glyph on the GPU: rise,
  blur, focus, spiral, scatter, type, flip, or any motion you write.
- 🎧 **Every sound is synthesized.** About twenty effects, ambience and music
  beds in just intonation, generated live in the browser. No audio files.
- 📦 **Everything is one file.** Engine, scenes, fonts, sound: about 1.3 MB of
  HTML. Email it, put it on a USB stick, present offline.
- 🤖 **Choose Codex or Claude Code.** Describe the talk and let your assistant
  plan, write, test and polish it. You can still edit any scene by hand.

## The examples

<a href="https://cxbrucewayen.github.io/cinematic-html-deck/decks/deep-time.html"><img src="docs/media/deep-time.jpg" alt="Three Minutes of Forever"></a>

**[Three Minutes of Forever](https://cxbrucewayen.github.io/cinematic-html-deck/decks/deep-time.html)**: the whole life of the universe in three
minutes, a short film more than a talk. Silence, then a Big Bang of 80,000
particles; the first stars lighting a cosmic web; all of history on one
24-hour clock of light; a dive down a tunnel of time into the last two
seconds, where one human life is half a millisecond; an hourglass ("you are
here"); the Sun swelling into a red giant; the last stars going out on powers
of ten; a candle at the end of time. Made **end to end by `/deck`**: a director
agent wrote [the storyboard](decks/deep-time/STORYBOARD.md), eight scene
writers built the eight scenes in parallel, a reviewer polished it. Press
<kbd>A</kbd> for autoplay; it runs 3:00 with its synthesized score.

<table>
<tr>
<td width="50%"><a href="https://cxbrucewayen.github.io/cinematic-html-deck/decks/light-years.html"><img src="docs/media/light-years.jpg" alt="Looking Back"></a></td>
<td width="50%"><a href="https://cxbrucewayen.github.io/cinematic-html-deck/decks/example.html"><img src="docs/media/example.jpg" alt="One Percent"></a></td>
</tr>
<tr>
<td><b><a href="https://cxbrucewayen.github.io/cinematic-html-deck/decks/light-years.html">Looking Back</a></b><br>
Five scenes about light and time: a flight at light speed, a ruler where
farther means older, the Andromeda galaxy. Made <b>end to end by <code>/deck</code></b> from a short
prompt; the storyboard the director wrote is in
<a href="decks/light-years/STORYBOARD.md"><code>decks/light-years/</code></a>.</td>
<td><b><a href="https://cxbrucewayen.github.io/cinematic-html-deck/decks/example.html">One Percent</a></b><br>
Four scenes about compounding: why 1% better a day is 37× better in a year. The reference
deck (<a href="decks/example/"><code>decks/example/</code></a>) that shows the
scene API.</td>
</tr>
</table>

## How it works

```
 $deck (Codex) or /deck (Claude Code) + your topic
   │
   ├─ 🎬 director ........ deck.json + STORYBOARD.md
   │                        palette, fonts, key and mood, every word on screen,
   │                        the beats, speaker notes, one visual idea per scene
   │
   ├─ ✍️ scene writing ... one module per scene
   │   ├─ scenes/01-title.js      write → screenshot every beat → look → fix
   │   ├─ scenes/02-packets.js    write → screenshot every beat → look → fix
   │   └─ ...
   │
   ├─ 🔍 reviewer ........ every frame and transition of the whole deck:
   │                        text, contrast, pacing, consistency, sound → fixes
   │
   └─ 📦 build ........... decks/<slug>/dist/<slug>.html
```

The [Codex skill](.agents/skills/deck/SKILL.md) and the
[Claude Code skill](.claude/skills/deck/SKILL.md) share the same
[role briefs](.claude/agents/) and engine. Claude Code delegates to its
agents. Codex can perform all three roles itself, or you can ask it to use
subagents to write scenes in parallel when available.

The writers and reviewer **see their own output**. `npm run check` captures
settled beats and transitions; `--mid` adds mid-animation frames.

## Quick start

Use [Node.js](https://nodejs.org) 20+ for the browser checks and either
[Codex](https://developers.openai.com/codex/) or
[Claude Code](https://claude.com/claude-code).

```bash
git clone https://github.com/cxbrucewayen/cinematic-html-deck
cd cinematic-html-deck
npm ci
npm install --no-save playwright
npx playwright install chromium
```

Open the cloned repository in your assistant. Both skills are project-local;
there is no global skill to install. Enter the prompt in the chat, not the shell.

**Codex**: start a new session at the repository root and type `$` to find
**Cinematic HTML Deck**, or enter:

```text
$deck A 10-minute talk for new engineers on how the internet routes a packet
```

**Claude Code**:

```text
/deck A 10-minute talk for new engineers on how the internet routes a packet
```

Say who the audience is, how long it runs, which language (Chinese, Japanese
and other scripts work), and point it at any notes or data to use. A few
minutes later you have `decks/<slug>/dist/<slug>.html`.

## What you get

Open the `.html` file in Chrome, Edge, Safari or Firefox (a laptop GPU is
enough). Click or press a key to start; the sound starts then.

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
lowers its own resolution to keep the motion smooth.

Want a video for social media or a conference that wants an MP4?

```bash
npm run record -- my-talk --fps 30 --size 1920x1080
```

## Write scenes yourself

Every scene is a plain ES module. This is a whole slide:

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

```bash
npm run new -- my-talk "My Talk"
```

```bash
npm run dev -- my-talk
```

Edit `decks/my-talk/scenes/*.js`; the preview at http://localhost:5173 reloads
on save. Everything a scene can use is in
[docs/SCENE_API.md](docs/SCENE_API.md); how the engine works is in
[docs/ENGINE.md](docs/ENGINE.md).

| Command | |
|---|---|
| `npm run build -- <deck>` | one self-contained HTML file in `decks/<deck>/dist/` |
| `npm run dev -- <deck>` | live preview with reload |
| `npm run check -- <deck>` | headless screenshots of every beat and transition, contact sheet, error report |
| `npm run record -- <deck>` | render the deck to an MP4 with its sound, paced like autoplay (needs ffmpeg) |
| `npm run sounds` | every synthesized sound as a WAV file |
| `npm run gallery -- <deck> ...` | publish decks to `docs/` (GitHub Pages) with a gallery page |

## Under the hood

<details>
<summary><b>The engine, in one screen</b> (three.js r187, about 3,500 lines, no other runtime dependencies)</summary>

- **Design space** of 1920 × 1080 that never letterboxes: wider or taller
  screens show more of the scene.
- **Beats** with their own clocks: going back rewinds animations, jumping
  lands on a settled frame, durations stretch to what a scene animates.
- **Text** drawn per glyph on the GPU with mip-mapped blur. Embedded Geist,
  Geist Mono and Newsreader; other scripts fall back to system fonts.
- **Rendering**: half-float targets, six-level bloom, AgX / ACES tone mapping,
  grain, vignette, chromatic aberration, dithered output, adaptive resolution.
- **Cameras** that keep 16:9 framing: orbit rigs, hand-held sway, keyframed
  paths, log-scale dollies, off-axis "window" projection.
- **12 transitions**: fade, black, wipe, zoom, shatter, burn, glitch, ripple,
  pixel, slide, portal (the next scene opens inside a window of this one),
  cut. Both scenes keep animating during them.
- **Sound**: state-variable filters, PADsynth pads built by inverse FFT,
  convolution reverb, six moods, ambience layers (wind, water, speed, hum,
  drone, tension) and music that moves with the beats.
- **Robustness**: shaders compile while loading; a scene that throws shows its
  error on its own slide instead of taking the deck down.

</details>

## FAQ

**Can I export to PowerPoint or PDF?**
No, on purpose. The HTML file is the product: a PowerPoint slide can't hold a
live shader or a synthesized score. If you need a file for a video wall or a
platform that only takes video, use `npm run record`.

**Do I need Claude Code?**
No. Codex can generate decks independently using `$deck`. Both tools edit
the same files under `decks/`, so you can switch between them. You only need
Node and the project dependencies to build, and a browser to present.

**Does it work offline / on my company laptop?**
Yes. The built file loads nothing from the network: fonts, code and sound are
all inside it.

**What about languages other than English?**
Write the talk in any language. The embedded fonts cover Latin scripts;
Chinese, Japanese, Korean and others use the system's fonts, and the per-letter
animations work the same.

**How heavy is it for the audience's machine?**
A recent laptop's integrated GPU is enough. The deck measures its own frame
rate and drops resolution before it drops frames.

## Contributing

New transitions, new sounds, new example decks, fixes: pull requests are
welcome. Keep the engine free of deck-specific code, and run
`npm run check -- example` before you send one.

If this made you want to give a talk, **a ⭐ helps other people find it.**

## Licence

MIT (see [`LICENSE`](LICENSE)). Bundled fonts: SIL Open Font License 1.1
([`fonts/`](fonts/)). three.js: MIT.
