# How the engine works

For people changing the engine. Scene authors only need
[SCENE_API.md](SCENE_API.md).

```
engine/
  index.js        public entry: startDeck()
  deck.js         runtime: scenes, beat clock, navigation, transitions, loop, input, test API
  gfx.js          three.js renderer, render targets, full-screen passes, post (bloom + tone map), present
  view.js         1920x1080 design space that grows to fit any screen shape
  text.js         per-glyph GPU text (canvas atlas + instanced quads)
  camera.js       16:9-stable cameras, rig, keyframed paths, off-axis frames
  transitions.js  transition shaders and the portal homography
  hud.js          DOM layer: loader, gate, page number, help, notes, presenter window
  math.js         easing, damping, noise, keyframe tracks, monotone curves
  glsl.js         GLSL snippets (hash, noise, SDFs, colour)
  audio/
    dsp.js        filters, oscillators, PADsynth, reverb impulse, just intonation
    sounds.js     recipes for every sound effect
    index.js      buses, effects cache, ambience, music beds
tools/
  build.mjs       esbuild -> one HTML file with fonts and assets inlined
  dev.mjs         live-reload preview server
  check.mjs       headless screenshots of every beat + report
  new-deck.mjs    scaffold a deck
  sounds.mjs      render every sound to WAV
```

## Frame

Each frame (`deck.js`, `frame()`):

1. Advance the clock. If a transition runs, advance its progress `p`.
2. For each scene on screen (one, or two during a transition):
   advance its beat clocks, fill `s`, call `update(s)`, then
   `render(scene.target, s)`. Each scene owns one half-float target holding a
   display-ready image.
3. If a transition runs, its shader mixes the two targets into `final`.
4. `present` copies to the screen with a triangular dither (no banding) and
   the blackout fade.
5. `audio.tick()` (ambience dead-man switch), HUD/presenter update, adaptive
   quality.

## Beat clocks

Each beat has its own clock `lt[i]` in seconds. Every frame:

- beats before the current one run toward their duration at 3× speed;
- the current beat runs at 1×, from `-delay`;
- later beats are clamped to their duration and run *backwards* at 2.4×.

So pressing → starts the next beat's animations while finishing earlier ones
quickly, and pressing ← plays the current beat's animation in reverse. Scenes
read clocks through `s.k(i, from, to, ease)`, which also records the largest
`to` requested per beat: a beat is never shorter than what its scene animates.

`settle(rt, b)` sets every clock instantly (used for jumps, deep links,
warm-up and the checker); calling `update` twice lets the recorded durations
take effect.

## Transitions

A transition is `{ a, b, p, back }`: `a` is always the earlier scene, `b` the
later one. Forward, `p` goes 0→1; back, the same transition runs 1→0 at 55% of
the time. `b.enter = p` and `a.exit = p` every frame, so linked animations work
in both directions without special cases.

Shaders blend in linear light (`toLin` / `toSrgb` around the mix). The portal
transition builds the homography from the unit square to the window quad
(from the outgoing scene's `portal()`), inverts it, and samples a mipmapped
copy of the incoming image so a small window doesn't shimmer. Coverage at the
edge comes from `fwidth` of the warped coordinates (antialiased, any angle).

## Render targets and ownership

`gfx.target()` records `gfx.owner`, which the deck sets to the scene id while
that scene's code runs. When a scene leaves the screen its targets shrink to
2×2 (`park`) and come back at the right size when it returns. Targets follow
`gfx.resize` (screen size × device pixel ratio × quality).

## Post

`post(src, dst, opts)`: a 6-level bloom chain (13-tap downsample with a soft
threshold on the first level and a luma-weighted firefly clamp; 9-tap tent
upsample adding back up), then composite: chromatic aberration, bloom,
exposure, tone map (AgX by default, or ACES), sRGB encode, contrast,
saturation, lift/gain, vignette, fade, grain.

## Text

Each text object measures its string with canvas 2-D (`measureText` of
prefixes, so kerning is kept), breaks lines (spaces; between CJK characters),
rasterises each distinct glyph once into an atlas at the current device scale,
and draws one instanced quad per glyph. Per-glyph attributes: transform (dx, dy,
scale, rotation), effects (alpha, blur, z) and tint. Blur is a 12-tap golden-
angle disc clamped to the glyph's own cell. After a resize, texts whose atlas
resolution is off by more than 20%/40% re-rasterise.

## Audio

Nothing is pre-recorded. Effects are rendered once per (name, duration
bucket, pitch) into `AudioBuffer`s and cached; common ones are pre-rendered in
idle time after the first gesture. The bus graph is
`sfx/music/ambience → master → compressor → tanh soft clip`, with a send into a
convolution reverb whose impulse is generated noise with darkening decay.

Music beds are PADsynth loops: each chord's harmonics are spread into Gaussian
bands with random phases and turned into a seamless loop by one inverse FFT.
Chords are just-intonation ratios over the deck's key; each beat crossfades to
the next chord and, going forward, plucks a chord tone. Ambience layers are
looped noise or pads whose gain follows `param()` and falls to zero when a
scene stops refreshing it (300 ms).

## Errors

`create`, `update`, `render` and the optional hooks run in `try/catch`. A
scene that throws is marked failed: it renders an error card (scene, phase,
message, stack) instead of its picture, the HUD shows a badge, and the error
is in `__deck.errors`. Shader compile errors are turned into exceptions by
`renderer.debug.onShaderError`, with the offending source lines.

## Test API

`window.__deck.test` (used by `tools/check.mjs`, page opened with `?headless`):

- `seek(i, beat, { t })`: scene `i` at `beat`, settled, `s.t = t`, drawn.
- `trans(i, p)`: the transition into scene `i` at progress `p`, drawn.
- `frame(dt, n)`: run `n` live frames.

`?headless` also disables sound, the gate, adaptive quality and the HUD, and
turns on `preserveDrawingBuffer` so screenshots see the canvas.
