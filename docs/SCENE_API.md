# Scene API

A deck is a folder. Every scene is one JavaScript module that builds its own
picture with WebGL (three.js plus the engine's helpers). The engine handles
everything around the scenes: the beat clock, navigation, transitions, sound,
the HUD, resizing, quality and errors.

```
decks/<name>/
  deck.json          title, language, theme, scene order
  scenes/<id>.js     one file per scene
  assets/            optional images/data, embedded into the build
  dist/<name>.html   the result: one self-contained file (npm run build)
  check/             screenshots and report (npm run check)
```

## deck.json

```json
{
  "title": "One Percent",
  "lang": "en",
  "theme": {
    "bg": "#0a0a0e", "ink": "#f3efe6", "muted": "#8d897f",
    "accent": "#ffb347", "accent2": "#5b8cff",
    "display": "serif", "body": "sans",
    "key": "D3", "mood": "warm"
  },
  "scenes": ["title", "compound", "votes", "tomorrow"],
  "sound": true,
  "gate": true
}
```

| Field | Meaning |
|---|---|
| `scenes` | File names in `scenes/` (without `.js`), in order |
| `theme.bg` `ink` `muted` `accent` `accent2` | The palette. Scenes read it from `ctx.theme` and `ctx.color()` |
| `theme.display`, `theme.body` | Font for titles and for body text: `serif` (Newsreader), `sans` (Geist), `mono` (Geist Mono) |
| `theme.key` | Musical key of the deck (`D3`, `F#3`...). Music and tonal effects stay in it |
| `theme.mood` | Default music bed: `warm` `bright` `dark` `tense` `dream` `epic` `none` |
| `sound` | `false` for a silent deck |
| `gate` | `false` to start without "Press any key to begin" (sound then waits for the first click) |
| `beatSound` | `false` to silence the soft tick the deck plays on every new beat (a scene can also set `beatSound: false`); for decks that make their own beat sounds |

## The scene module

```js
export default {
  id: 'compound',                 // unique, kebab-case; used in links (#compound) and reports
  title: 'Compounding',           // for the presenter window
  transition: 'zoom',             // how this scene is ENTERED; string or { type, dur, ...options }
  music: { mood: 'bright' },      // music bed while this scene is on; { mood: 'none' } for silence
  hud: true,                      // false hides the page number and progress bar
  beats: [                        // one entry per press of →; beat 0 plays when the scene arrives
    { dur: 2.0, notes: 'What to say during this beat.' },
    { dur: 3.2, notes: '...' },
  ],
  create(ctx) {
    // build everything once: geometry, materials, text, render targets, shaders
    return {
      update(s) { /* every frame: animate from s */ },
      render(target, s) { /* every frame: draw into target */ },
      // optional:
      resize(view) {}, enter(s, dir) {}, exit(s, dir) {},
      pointer(e, s) {},   // e = { type: 'move' | 'click', x, y } in design px; return true to swallow a click
      portal(s) {},       // see "portal" below
    };
  },
};
```

`beats` may also be a number (`beats: 3`, each 1.2 s). A beat's fields:

| Field | Default | Meaning |
|---|---|---|
| `dur` | 1.2 | Seconds the beat's animation takes (see `s.k`) |
| `delay` | 0 | Seconds before the beat's clock starts |
| `hold` | 1.6 | Autoplay waits this long after `dur` before the next beat |

Beat 0's clock starts when the scene's entering transition starts: the
transition plays over beat 0, it does not come before it. So in autoplay a
scene lasts the sum of its beats' `dur + hold`, and the transitions add no
time. Give beat 0 a `delay` (about the transition's length) when its first
animation should start only once the scene is fully on screen.
| `notes` | '' | Speaker notes (N key, presenter window) |

`create` runs once, during loading, for every scene. It may be `async`.
Everything heavy (geometry, textures, text, targets, shader compilation) belongs
there, never in `update`/`render`.

## Time: beats and `s`

`update(s)` and `render(target, s)` get the same state object `s`:

| | |
|---|---|
| `s.k(i, from, to, ease = 'io3')` | **The main tool.** Progress 0..1 of beat `i` between `from` and `to` seconds of that beat's clock, eased. Beats already passed read 1, beats not yet reached read 0. Going back rewinds the beat (its animation plays in reverse, faster). |
| `s.p(i)` | Linear 0..1 over beat `i`'s `dur` |
| `s.lt(i)` | Seconds on beat `i`'s clock |
| `s.on(i)` | Has beat `i` started? |
| `s.beat`, `s.beats` | Current beat index, number of beats |
| `s.t` | Seconds since the scene was entered (for loops: rotation, drift, noise) |
| `s.dt`, `s.time` | Frame delta, global clock |
| `s.enter` | 0..1 progress of the transition INTO this scene (1 when settled) |
| `s.exit` | 0..1 progress of the transition OUT of it (0 while on screen) |
| `s.dir` | 1 if we arrived going forward, -1 going back |
| `s.active` | Is this the current scene |
| `s.seeking` | True while the deck jumps (no sounds should fire) |
| `s.pointer` | `{ x, y, nx, ny, down }` in design px (`nx`, `ny` are -1..1) |
| `s.view`, `s.theme` | Same as `ctx.view`, `ctx.theme` |
| `s.cue(name, cond, opts)` | Play sound `name` once when `cond` turns true (see Sound) |
| `s.amb(name, level)` | Keep an ambience layer at `level` 0..1 (call every frame) |

Write `update` as a **pure function of `s`**: compute every value from
`s.k(...)` and `s.t`; don't accumulate (`x += ...`). That is what makes going
back, jumping to a beat (`#3.2`) and the checker's screenshots all correct.

If `s.k(i, a, b)` asks for a `b` longer than the beat's `dur`, the beat
stretches to `b` automatically.

Easing names (`ctx.ease` / `M.ease`): `lin`, `in2 out2 io2`, `in3 out3 io3`,
`in4 out4 io4`, `in5 out5 io5`, `inExpo outExpo ioExpo`, `inSine outSine ioSine`,
`outBack(x, s)`, `inBack`, `spring(x, freq, damping)` (overshoots),
`smooth smoother smoothest`.

## Space: the design box

Everything 2-D is laid out in a **1920 × 1080 design space**, y pointing down.
That box is always fully visible and centred. On screens of another shape the
deck shows *more* space instead of black bars: on 4:3, `view.y0 < 0` and
`view.y1 > 1080`; on 21:9, `view.x0 < 0` and `view.x1 > 1920`.

- Keep text and key content inside 0..1920 × 0..1080 (with ~80 px margin).
- Backgrounds must cover the whole visible area `view.x0..x1 × view.y0..y1`.
  Full-screen passes and 3-D scenes do this by themselves.
- `view.scale` is CSS px per design px; `view.aspect` the screen's w/h.
- 3-D cameras made with `ctx.camera` keep the 16:9 framing: wider screens see
  more at the sides, narrower ones more above and below.

## Colour: the one rule

`render(target, s)` must leave a **display-ready (sRGB) image** in `target`.
The transition and output passes assume that.

- **3-D / HDR**: render into your own target in linear light, then
  `ctx.post(hdr, target, {...})` (tone mapping, bloom, grain...). Lights and
  material colours are linear: use `ctx.color('accent')` (linear) for them.
- **2-D overlays** (text, flat shapes, UI) are drawn after `post`, straight into
  `target`, with sRGB colours: text does this by default, for meshes use
  `ctx.color('accent', 'srgb')`.
- **A full-screen shader** can write sRGB directly into `target`, or write
  linear HDR into a target and `post()` it.

The usual frame:

```js
render(target, s) {
  ctx.draw(scene, cam, hdr);                                  // 3-D -> HDR target
  ctx.post(hdr, target, { bloom: .8, vignette: .4, grain: .03 });
  ctx.draw(ui, ctx.view.cam, target, { clear: false });       // 2-D on top
}
```

## `ctx`: what a scene gets

| | |
|---|---|
| `THREE` | three.js (r187). You may also `import * as THREE from 'three'` |
| `M` (= `math`) | Math helpers, below |
| `ease`, `rng(seed)` | Easings; seeded random (`r()`, `r.range(a,b)`, `r.int(a,b)`, `r.pick(arr)`, `r.gauss()`) |
| `GLSL` | Shader snippets: `GLSL.hash`, `GLSL.noise`, `GLSL.sdf`, `GLSL.color`, `GLSL.all` |
| `theme`, `deck`, `id`, `index` | Palette and fonts, deck.json, this scene's id and position |
| `view` | The design space (above): `x0 y0 x1 y1 w h scale aspect cam`, `project(vec3, camera) -> [x, y, depth]`, `rectOf(points, camera)`, `toClip`, `fromClip`, `toUv` |
| `gfx` | The renderer layer: `gfx.renderer`, `gfx.width/height` (drawing buffer px), `gfx.time` |
| `text(str, opts)` | Animated GPU text (below) |
| `layer()` | A new `THREE.Scene` for 2-D work: positions in design px, draw it with `view.cam`. `view.cam` flips y, so your own meshes there need `side: THREE.DoubleSide` (text already has it) |
| `camera(opts)`, `rig(cam)`, `cameraPath(keys)`, `cams` | Camera kit (below) |
| `target(opts)` | A render target that follows the screen size |
| `pass(frag, uniforms)` | A full-screen shader pass |
| `post(src, dst, opts)` | HDR -> display: tone map, bloom, grade |
| `draw(scene, camera, target, { clear = true, color, alpha })` | Render a three.js scene into a target |
| `clear(target, color)`, `copy(src, dst)`, `blur(src, dst, radius)` | Utilities |
| `color(name or css, space = 'linear')` | A theme colour (`'accent'`) or any CSS colour as `THREE.Color`; `'srgb'` for 2-D layers |
| `audio` | `play(name, opts)`, `param(name, level)`, `degree(n, octave)`, `chordTone(voice, octave)`, `snap(hz)` |
| `asset(name)`, `texture(name)` | URL / `THREE.Texture` of a file in `assets/` (embedded at build) |
| `raySphere(origin, dir, center, r)` | Ray hit distance or `Infinity` |

### Render targets

`ctx.target({ scale = 1, type = 'half', depth = true, samples = 0, filter = 'linear', wrap = 'clamp', mips = false })`
or fixed `{ w, h }`. Half-float by default (HDR). `samples: 4` gives MSAA for
3-D geometry. Targets follow the screen size and quality level, and shrink to
nothing while their scene is off screen. Make them in `create`.

### Full-screen shaders

```js
const fx = ctx.pass(ctx.GLSL.noise + ctx.GLSL.color + `
  uniform vec3 uTint; uniform float uK;
  void main(){
    vec2 q = (vUv - .5) * vec2(uRes.x / uRes.y, 1.);   // aspect-correct, centred
    float n = fbm(q * 3. + uTime * .1);
    fragColor = vec4(uTint * n * uK, 1.);
  }`, { uTint: ctx.color('accent', 'srgb'), uK: 0 });

update(s) { fx.set({ uK: s.k(0) }); }
render(target) { fx.render(target); }
```

GLSL ES 3.00. Given: `vUv` (0..1, y up), `uRes` (target size px), `uTime`,
output `fragColor`. Plain JS values become uniforms (numbers, `Vector2/3/4`,
`Color`, `Matrix3/4`, textures, render targets). `fx.u.uK.value` also works.
`fx.render(target, clear = true)`; options `{ blending: 'add' | 'normal' | 'multiply' }`.

**Float literals need a dot**: `1.`, `.5`, `vec3(1., 0., 0.)`. `1` is an int and
`hue2rgb(0)` will not compile. A shader that fails to compile makes the scene
fail with the compiler's message and line, shown on screen and in the report.

Snippets (prepend the strings you need):

- `GLSL.hash`: `hash11 hash12 hash13 hash21 hash22 hash33` (0..1)
- `GLSL.noise` (includes hash): `vnoise(vec2|vec3)`, `fbm(vec2|vec3)` (0..1),
  `warp2(p, t)` (domain-warp offset), `worley(p)` -> `(d1, d2)`
- `GLSL.sdf`: `sdCircle sdBox sdRoundBox sdSegment` (2-D), `sdSphere sdBox
  sdRoundBox sdTorus sdCapsule` (3-D), `smin(a, b, k)`, `rot2(a)`
- `GLSL.color`: `toLin toSrgb luma hue2rgb(h) blackbody(kelvin) palette(t, a, b, c, d)`
- `GLSL.all`: all of the above

### post(src, dst, opts)

`exposure` (1), `bloom` (0..2), `threshold` (1), `knee` (.5), `radius` (.85),
`tone` (`'agx'` | `'aces'` | `'none'`), `contrast` (1), `saturation` (1),
`vignette` (0..1), `grain` (0..0.08), `ca` (chromatic aberration 0..0.05),
`halation` (0..1, warm bloom), `lift`, `gain`, `tint` (number or `[r,g,b]`),
`fade` (0..1) with `fadeColor`.

### Text

```js
const t = ctx.text('Small steps', { font: 'serif', size: 140, x: 960, y: 540, align: 'center', anchor: 'middle' });
layer.add(t.mesh);
update(s) { t.show(s.k(0, 0, 1.4), { style: 'rise', by: 'word', stagger: .5 }); }
```

Options: `font` (`'serif'` `'sans'` `'mono'`, default `theme.body`), `weight`,
`italic`, `size` (design px), `color` (CSS, default `theme.ink`), `x`, `y`,
`align` (`left` `center` `right`), `anchor` (`baseline` (default) `top`
`middle` `bottom`), `maxWidth` (wraps; CJK breaks between characters),
`lineHeight` (1.15), `letterSpacing` (em), `opacity`, `intensity` (HDR
multiplier), `linear` (colour in linear light, for text inside 3-D/HDR),
`world` (world units per design px: the text becomes a flat object in a 3-D
scene, facing +z, y up; with `x: 0, y: 0, align: 'center', anchor: 'middle'` it
is centred on `t.mesh`'s position, which you then move, rotate and add to the
3-D scene), `depthTest`, `renderOrder`.

`t.show(p, { style, by, stagger, order, amount, ease })` animates in (p 0→1)
and out (1→0). Styles: `rise fade blur focus spiral scatter pop drop type wave
slide flip`. `by`: `char` `word` `line` `all`. `order`: `forward` `reverse`
`center` `random`. For anything else, write each glyph yourself:

```js
t.each((g, i, n) => { g.dy = Math.sin(s.t * 3 + i * .4) * 8; g.alpha = s.k(0); });
```

Glyph fields: `dx dy scale rot alpha blur z tint[r,g,b]`, read-only `ch i word
line x y w cx cy`. Object fields: `t.x`, `t.y`, `t.opacity`, `t.intensity`,
`t.width`, `t.height`, `t.lines`, `t.rect()`, `t.setColor(c)`,
`t.set(newString)` (re-rasterises: fine on a change, not every frame).

Latin text uses the bundled fonts; Chinese, Japanese, Korean, Arabic and emoji
fall back to the viewer's system fonts.

### Cameras

```js
const cam = ctx.camera({ fov: 40, position: [0, 2, 10], target: [0, 0, 0] });
const rig = ctx.rig(cam).sway(.2);
update(s) {
  rig.orbit({ target: [0, 1, 0], radius: M.logLerp(30, 6, s.k(1)), yaw: s.t * .1, pitch: .2 }).apply(s.t);
}
```

- `ctx.camera({ fov, near, far, position, target })`: a `PerspectiveCamera`
  whose `fov` is the vertical fov at 16:9 and that adapts to the screen shape.
- `rig(cam)`: `.at([x,y,z])`, `.look([x,y,z])`, `.aim(yaw, pitch, roll)`,
  `.orbit({ target, radius, yaw, pitch })`, `.distance(d)`, `.roll(a)`,
  `.sway(amount, speed)` (hand-held drift), `.shake(amount)`, `.fov(f)`, then
  `.apply(s.t)`.
- `cameraPath([{ t, pos, target, fov, roll, stop }])`: keyframes with smooth
  tangents (`stop: true` comes to rest); `path.apply(cam, seconds)`.
- `cams.fitDistance(cam, w, h, 'contain' | 'cover')`, `cams.viewHeight(cam, d)`,
  `cams.toScreen(cam, p)`, `cams.ray(cam, x, y)`, `cams.frame(cam, { center,
  right, up, halfW, halfH })` (off-axis "window" projection), `cams.setFov`.
- Zoom over big ranges with `M.logLerp(a, b, t)`: equal ratios feel like equal
  speed.

### Math (`ctx.M`)

`TAU DEG clamp lerp invLerp remap smooth smoother smoothest ease damp approach
logLerp smoothMax0 softClamp wrapAngle lerpAngle pingpong window4(x, a, b, c,
d)` (rise a→b, fall c→d), `rng hash1 noise1 fbm1 hermite track(keys)`
(keyframes, channels ending in `Log` interpolate in log space) `monotone(points)`
`arcLength(f)` `stagger(p, i, n, amount)` `hex srgbToLinear hexLinear`.

## Transitions

Set on the scene being entered. Going back plays the same transition in
reverse at 55% of its duration. During a transition both scenes run: animate
with `s.enter` (incoming) and `s.exit` (outgoing) for linked moves, e.g. a
camera that is still flying in as the picture arrives.

| Type | Default s | Options | Feel |
|---|---|---|---|
| `fade` | 0.9 | | calm |
| `black` | 1.2 | | chapter break |
| `wipe` | 1.1 | `angle` (deg), `soft`, `glow` | noisy glowing edge |
| `zoom` | 1.0 | `strength` | rush forward |
| `shatter` | 1.5 | `cells` | glass breaking away |
| `burn` | 1.6 | `scale`, `color` [r,g,b] | paper burning through |
| `glitch` | 0.7 | `amount` | digital |
| `ripple` | 1.4 | `x`, `y` (0..1), `amount` | water |
| `pixel` | 1.0 | `size` | retro |
| `slide` | 0.9 | `angle` | push |
| `portal` | 1.6 | `rect` {x,y,w,h}, `feather` (soft edge, 0..2) | the next scene opens inside a window of this one, then fills the screen |
| `cut` | 0 | | instant |

All take `dur` and `sound` (a sound name, or `null` for none).

**Portal**: the scene being *left* can define `portal(s)` returning the four
corners `[[x,y], [x,y], [x,y], [x,y]]` (top-left, top-right, bottom-right,
bottom-left, design px) of a window, typically a projected 3-D screen or frame
(`view.project`). The next scene appears inside it and grows to full screen.
Without `portal()` it opens from `rect` or a centred rectangle.

## Sound

All sound is synthesized in the browser. Music follows the deck's key.

- `s.cue('chime', s.k(1, .5, .55) > 0)` plays once when the condition turns
  true, going forward only. Give cues in a loop distinct ids:
  `s.cue('type', cond, { id: i })`.
- `ctx.audio.play(name, { gain, pan, rate, delay, dur, freq, degree, octave })`
  for one-offs (only sounds while the scene is active).
- `s.amb(name, level)` every frame for a continuous layer: `wind`, `water`,
  `speed`, `hum`, `drone`, `tension`. It fades out by itself when you stop
  calling it.
- `music: { mood }` per scene; the chord moves on every beat and a soft pluck
  marks each forward beat (`{ mood: 'warm', pluck: false }` to skip it).

Effects: `tick pluck bell chime ping pop type thud impact whoosh swish air riser
shatter burn glitch drop bits portal sparkle pulse`. Tonal ones (`pluck bell
chime ping drop bits portal`) take `freq` (snapped to the key) or `degree`
(scale step, 0 = root). Stretchable ones (`impact whoosh swish air riser
shatter burn glitch drop bits portal sparkle`) take `dur`.

Use sound like a film editor: one clear accent per beat at most, quieter than
you think (`gain: .4`-`.7`).

## Performance budget

The deck should hold 60 fps on a laptop. The engine lowers the resolution
when it can't, but stay within:

- One or two HDR targets per scene, `samples: 4` only where edges matter.
- Instancing (`InstancedMesh`, `Points`) for anything over ~200 objects;
  up to ~100k points or ~20k instances is fine.
- No allocations in `update`/`render` (no `new THREE.Vector3()` per frame in
  loops: make scratch objects in `create`).
- Raymarching: keep loops ≤ 96 steps, render at `target({ scale: .5 })` and
  upscale when heavy.
- `text.set()` only when the string changes.

## Checking your work

```bash
npm run check -- <deck> --only <scene-id>
```

Builds, opens the deck headless, and saves a screenshot of every beat (settled,
as if `s.t = 3`) and of the middle of the transition into the scene, plus
`check/sheet.png` with all of them and `check/report.md`. Add `--mid` to also
photograph every beat half-way through its animation (things in motion: rings,
particles in flight, a camera mid-move), and `--aspect 4:3` for a narrow screen.
With `--only`, the scene is built alone (other scenes may be missing or broken)
into `check/<scene>/`, so several scenes can be checked at the same time. Errors (exceptions,
shader compile errors with the line) and near-blank frames are listed. Look at
the pictures: that is what the audience will see.

`npm run dev -- <deck>` serves a live preview that reloads on save. Links like
`#3.2` open scene 3 at beat 2.

## Common mistakes

- Integer literals in GLSL (`1` instead of `1.`).
- Drawing a layer over a pass without `{ clear: false }` (wipes the pass).
- Forgetting `ctx.post` after rendering 3-D into a half-float target: the
  image comes out linear (too dark, washed colours) and unclamped.
- sRGB colours on lit 3-D materials (use `ctx.color(name)`, linear) or linear
  colours on 2-D overlays (use `ctx.color(name, 'srgb')`).
- State that accumulates in `update` (breaks going back and jumping).
- Content placed relative to the canvas edges instead of the design box,
  or text that runs past 1920 px: set `maxWidth`.
- Text under a bright area with no contrast: dim the background behind it
  or move the text.
