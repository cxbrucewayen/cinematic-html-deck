# Looking Back: storyboard

- Audience: curious non-scientists at a short talk (5 minutes). No maths, no
  jargon beyond "light year", which the talk defines.
- The one sentence: light takes time to reach us, so every time you look at
  the night sky you are seeing the past.
- Arc: a familiar, beautiful sky (wonder) → light is fast but not instant
  (the surprise: the Moon is 1.3 s old, the Sun 8 min 20 s old) → the farther,
  the older: one ruler where distance becomes time → the extreme: light older
  than our species, visible with the naked eye → resolution: tonight, light
  from many different moments arrives in your eye at once. Look up.
- Visual language: a deep blue-black stage (`bg`). Light is the only actor and
  always behaves like light: it glows (bloom), it travels, it never jumps.
  Colour carries age: `accent` (warm starlight gold) = near and recent,
  `accent2` (cool blue) = far and old; anything in between is a mix of the two.
  Titles in Newsreader (display serif), numbers and labels in Geist Mono with
  wide letter spacing, in `muted` unless they are the point. Recurring motif:
  a single bright "photon" (a small gold point with a short tapering trail)
  that crosses space in scenes 2, 4 and 5. Cameras drift slowly (sway ~.05),
  never still, never fast except the one log-scale pull-back in scene 2.
- Length: 5 scenes, 14 beats, about 30 s of animation; with the speaker,
  about 5 minutes.

Facts used on screen (all well established):
speed of light ≈ 300,000 km/s; Moon ≈ 384,000 km away → 1.3 s; Sun ≈ 150
million km → 8 min 20 s; 1 light year ≈ 9.5 trillion km; Sirius 8.6 ly;
Vega 25 ly; Pleiades about 440 ly; Orion Nebula about 1,300 ly; Andromeda
galaxy about 2.5 million ly (visible to the naked eye on a dark night);
our species (Homo sapiens) is about 300,000 years old. Earth–Moon distance is
about 30 Earth diameters; the Moon's diameter is about 0.27 Earth's.

## 1. title: Looking Back
- Purpose: open with the plain wonder of a night sky, then plant the twist:
  this picture is not "now".
- Transition in: black (deck start).
- Music: dream. Ambience: drone .3, rising to .5 with the sky.
- Visual idea: a real-feeling night sky fills the screen: thousands of stars
  of different brightness (most faint, a few bright with soft cross glints),
  a faint diagonal band of the Milky Way (cool `accent2` dust with a warm
  `accent` glow at its densest part) crossing from lower left to upper right.
  The whole sky turns imperceptibly slowly around a pole off-screen at the
  top left (sidereal drift). Stars fade up in order of brightness, brightest
  first, as if eyes are adjusting to the dark. On beat 2 one bright star just
  right of the title brightens, and a thin gold ring of light leaves it and
  expands softly across the screen: the first "photon" of the talk.
- Technique: one full-screen shader writing HDR into a target, then `post`
  (bloom .7, vignette .45, grain .03). Stars from a hashed cell grid in three
  parallax layers (size and brightness from `hash`, twinkle from `uTime`),
  Milky Way from `fbm` + `warp2` masked by a soft band, rotation by rotating
  the sample coordinates around a point at (-0.6, 1.2) in aspect space. A
  uniform `uReveal` (0..1) gates each star by its brightness rank. The ring on
  beat 2 is an `abs(length(p - star) - r)` falloff added in the same shader.
  Text on a 2-D layer on top.
- On-screen text:
  - "A SHORT TALK ABOUT STARLIGHT" (mono, 24, muted, letter spacing .3, centre, y 400)
  - "Looking Back" (display, 180, ink, centre, y 520)
  - "Every time you look up, you see the past." (display italic, 52, accent, centre, y 650)
- Beats:
  1. (2.8 s) Sky fades up from black, brightest stars first, Milky Way last;
     kicker fades in; title pulls into focus letter by letter (`focus`,
     stagger .5). Notes: "Think of the last time you stood under a really dark
     sky. Thousands of stars, the faint band of the Milky Way. It feels like a
     photograph of right now."
  2. (1.8 s) The star right of the title flares and sends out one expanding
     ring; the subtitle rises word by word. Sound: chime (soft, gain .5).
     Notes: "It isn't. Every point of light up there is a message that left a
     long time ago. Tonight I want to show you how long."

## 2. light-speed: Fast, but not instant
- Purpose: make the speed of light concrete and show that even nearby things
  are seen slightly late: the Moon 1.3 s ago, the Sun 8 min 20 s ago.
- Transition in: zoom (1.0 s): we rush out of the sky towards the Moon.
- Music: bright. Ambience: hum .25; `speed` .5 during the beat-3 pull-back.
- Visual idea: the Earth and the Moon side by side at TRUE scale, which
  surprises people: the Moon is a small grey ball (0.27 Earth diameters)
  about 30 Earth diameters away. Earth on the left third, blue with green-brown
  noise continents and a thin atmosphere rim in `accent2`; lit from the far
  left (the Sun's direction) so both have a lit side and a dark side. A gold
  photon leaves the Moon and travels to the Earth in exactly 1.3 seconds, real
  time, with a mono stopwatch counting. Then the camera pulls back on a log
  scale, Earth and Moon shrink to one point (marked by a thin ring and label),
  and the Sun appears far to the left, a small white-gold disc drawn at true
  scale with a big bloom. A second photon leaves the Sun and crosses the
  whole width to the Earth while the stopwatch runs (sped up) to 8:20.
- Technique: 3-D scene. Earth = sphere with a small noise-based fragment shader
  (continents, oceans, terminator, fresnel rim); Moon = sphere with
  MeshStandardMaterial (grey, rough, noise bump); one DirectionalLight from the
  Sun side. Units: 1 = Earth diameter; Moon at x = 30, radius .135; Sun at
  x = -11,740 (150 M km / 12,742 km), radius 54.6. Photon = additive sprite
  with a trail (a short stretched quad behind it), HDR intensity ~20 so it
  blooms. Camera: side view, `rig` with sway .04; beat 3 distance by
  `M.logLerp` from ~45 to ~25,000, target sliding from the Earth–Moon midpoint
  to the Earth–Sun midpoint. MSAA HDR target, post with bloom .9. Labels on a
  2-D layer placed with `view.project`. Background: a few hundred very faint
  static stars (Points) so space doesn't look empty.
- On-screen text:
  - "Light is fast. Not instant." (display, 64, ink, top left, x 120, y 150)
  - "300,000 km every second" (mono, 26, muted, under the heading, y 205)
  - Stopwatch: "0.0 s" → "1.3 s", later "0:00" → "8:20" (mono, 56, accent, top right, right-aligned at x 1800, y 160)
  - "MOON · 1.3 SECONDS" (mono, 24, ink, letter spacing .2, under the Moon, projected)
  - "SUN · 8 MINUTES 20 SECONDS" (mono, 24, accent, under the Sun, projected)
  - "EARTH" (mono, 20, muted, under the Earth; on beat 3 it follows the shrinking dot)
  - "sped up" (mono, 18, muted, under the stopwatch, beat 3 only)
- Beats:
  1. (1.8 s) Earth and Moon fade up at true scale; heading and speed line
     rise. Notes: "Light is the fastest thing there is: about 300,000
     kilometres every second. Here are the Earth and the Moon, drawn to
     scale. The Moon is about 30 Earths away."
  2. (1.3 s) Photon leaves the Moon, reaches the Earth in exactly 1.3 s; the
     stopwatch counts 0.0 → 1.3 s; the Moon label types on arrival. Sound:
     ping on arrival. Notes: "Light from the Moon takes about 1.3 seconds to
     reach us. So the Moon you see is the Moon of 1.3 seconds ago."
  3. (3.6 s) Log pull-back: Earth and Moon become a dot, the Sun blooms into
     view at the far left; a photon leaves it and crosses to the Earth; the
     stopwatch (now "0:00" format, "sped up") runs to "8:20"; Sun label
     appears. Sound: whoosh at the start of the pull-back, bell on arrival.
     Notes: "The Sun is 150 million kilometres away. Its light takes about
     8 minutes and 20 seconds. If the Sun switched off right now, we would
     not know for more than eight minutes."

## 3. time-ruler: The farther, the older
- Purpose: turn distance into time. One ruler shows that "how far" and "how
  long ago" are the same question, and introduces the light year.
- Transition in: wipe (1.1 s, angle 180, glow): a glowing edge sweeps
  right to left, the direction of the ruler (from now into the past).
- Music: warm. Ambience: none.
- Visual idea: a clean, glowing timeline drawn across the dark: one
  horizontal line of light at y 600, from "NOW · YOU" at the right edge to the
  deep past at the left. The scale is logarithmic (each tick is a much bigger
  jump), with tick marks and small mono labels underneath: 1 second, 1 minute,
  1 hour, 1 day, 1 year, 100 years, 10,000 years, 1 million years. Objects
  hang on the line as glowing beads at their light-travel time, each on a thin
  vertical stem with a name and a time: Moon and Sun first (gold, carried over
  from scene 2), then the stars, coloured from `accent` (near) to `accent2`
  (far) by their position. The ruler draws from right to left, so the eye
  travels into the past. Last, far to the left, alone, a blue bead:
  Andromeda.
- Technique: flat 2-D layer only (no 3-D): the line and ticks are thin plane
  meshes, beads are small additive discs with a soft glow (a quad with a
  radial-falloff shader or a shared glow texture made in `create`), stems
  are 1.5 px planes. Render the layer into an HDR target and `post` (bloom
  .6, threshold .8) so beads glow, then draw text on top. Background: the bg
  colour with a very faint fbm haze (cheap pass) so it isn't flat black.
  Positions: x(seconds) = 1680 − 108 · log10(seconds); "NOW" marker at
  x 1800 with a small "//" break between 1720 and 1760 (now is not on a log
  scale). Computed x: Moon 1668, Sun 1389, 1 min 1488, 1 hour 1296, 1 day
  1147, 1 year 870, Sirius 769, Vega 719, 100 years 654, Pleiades 584, Orion
  Nebula 532, 10,000 years 438, 1 million years 222, Andromeda 179. Close
  pairs (Moon/Sun are fine; Sirius/Vega, Pleiades/Orion Nebula) alternate
  labels above (stem up 90–160 px) and below the line (stem down, under the
  tick labels), so nothing overlaps; keep every label within x 100..1820
  (left-align the Andromeda label at its bead).
- On-screen text:
  - "The farther away, the older the light" (display, 64, ink, top left, x 120, y 170)
  - "1 light year = the distance light travels in a year ≈ 9.5 trillion km" (mono, 22, muted, x 120, y 230; beat 2)
  - Tick labels: "1 SECOND", "1 MINUTE", "1 HOUR", "1 DAY", "1 YEAR", "100 YEARS", "10,000 YEARS", "1 MILLION YEARS" (mono, 16, muted, letter spacing .15, under each tick)
  - "NOW · YOU" (mono, 20, ink, right end)
  - Bead labels, name (sans, 24, ink) over time (mono, 18, accent or accent2):
    - "Moon" / "1.3 seconds"
    - "Sun" / "8 min 20 s"
    - "Sirius" / "8.6 years"
    - "Vega" / "25 years"
    - "Pleiades" / "about 440 years"
    - "Orion Nebula" / "about 1,300 years"
    - "Andromeda galaxy" / "2.5 million years" (accent2)
- Beats:
  1. (2.2 s) The line draws from right to left, ticks and tick labels pop in
     along it; heading rises; Moon and Sun beads drop onto their places.
     Sound: soft tick per tick label (gain .3, distinct ids). Notes: "Let's put
     everything on one line. On the right is now, you. The farther left, the
     longer the light has been travelling. Each tick is a much bigger jump than
     the last."
  2. (2.6 s) Four stars drop in one after another (Sirius, Vega, Pleiades,
     Orion Nebula), stems growing, labels fading up; the light-year line types
     in. Sound: pluck per bead, rising degrees 0, 2, 4, 5. Notes: "Astronomers
     measure these distances in light years: how far light goes in a year,
     about nine and a half trillion kilometres. Sirius, the brightest star in
     the sky: you see it as it was 8.6 years ago. Vega: 25 years. The Pleiades:
     about 440 years, light that left around the time of Shakespeare. The
     Orion Nebula: about 1,300 years."
  3. (1.8 s) The line keeps drawing far to the left; a lone blue bead lights up
     at Andromeda and pulses slowly; its label rises. Sound: drop (low, gain
     .5). Notes: "And way out here: the Andromeda galaxy. Two and a half
     million years."
- Portal: define `portal(s)` returning a small square (about 90 × 90 px)
  centred on the Andromeda bead, so the next scene opens out of it.

## 4. andromeda: Light older than us
- Purpose: the emotional peak: something you can see with your own eyes sent
  its light before our species existed.
- Transition in: portal (1.8 s): out of the Andromeda bead on the ruler
  straight into the galaxy.
- Music: epic. Ambience: drone .5.
- Visual idea: a whole spiral galaxy in 3-D, seen steeply tilted (nearly
  edge-on, like Andromeda appears from Earth), slowly rotating: a dense warm
  `accent` core, two long arms of blue-white stars (`accent2`) wound around
  it, darker dust lanes between them, a sparse halo of faint stars. The
  camera starts close inside it (continuing the portal) and pulls back until
  the whole galaxy floats in the frame. Then a single gold photon leaves the
  galaxy's edge and comes towards the camera, its trail stretching, while a
  year counter on screen runs from 0 to 2,500,000. As the photon reaches the
  camera, the text lands.
- Technique: THREE.Points, ~80k stars generated in `create`: a bulge
  (gaussian, warm), two logarithmic spiral arms (angle = a · ln r, gaussian
  scatter, blue-white), dust lanes as a lower-density gap and a sprinkling of
  dim reddish points, a thin halo. Custom shader: soft round additive discs,
  size attenuation, per-point colour and brightness, rotation in the vertex
  shader (angular speed falling with radius) driven by `s.t`. Galaxy tilted
  ~75° about x and ~35° about z. HDR target + post (bloom 1.0, vignette .5,
  grain .03). Camera via `rig.orbit` with `M.logLerp` radius. Photon = additive
  sprite with a stretched trail, same look as scene 2. Counter on the 2-D
  layer, formatted with thousands separators.
- On-screen text:
  - "ANDROMEDA GALAXY" (mono, 24, muted, letter spacing .3, top left, x 120, y 140)
  - "2.5 million light years away" (display, 60, ink, x 120, y 210)
  - Year counter "0" → "2,500,000 years" (mono, 44, accent, bottom right, right-aligned x 1800, y 960)
  - "You can see it with your own eyes on a dark night." (sans, 26, muted, x 120, y 265; beat 1)
  - "This light left before our species existed." (display italic, 56, accent, bottom centre, y 900; beat 3; the counter moves up or fades to make room)
- Beats:
  1. (3.0 s) Pull back from inside the galaxy to the whole spiral; kicker,
     title and the naked-eye line rise. Sound: riser into a soft impact.
     Notes: "This is the Andromeda galaxy, our nearest big neighbour. On a
     dark night, away from city lights, you can see it with your bare eyes
     as a faint smudge. It is the farthest thing most of us will ever see with our own eyes."
  2. (3.2 s) A photon leaves the near edge and flies to the camera; the counter
     runs to 2,500,000 years (ease out, slowing at the end). Sound: whoosh,
     long (dur 3), quiet. Notes: "The light hitting your eye from it set out
     two and a half million years ago."
  3. (1.8 s) The photon arrives (brief white bloom flash, then settles); the
     final line rises word by word. Sound: bell. Notes: "Our species, Homo
     sapiens, is only about 300,000 years old. When this light left, there
     was nobody here to see it. We arrived just in time to catch it."

## 5. look-up: All at once
- Purpose: land the message: tonight, light from many different moments
  arrives in your eye at the same instant. Look up.
- Transition in: ripple (1.6 s, x .5, y .5): wavefronts on water, matching the
  rings in this scene.
- Music: warm. Ambience: wind .2 (a quiet night outside).
- Visual idea: a real model of what the talk means. A dark sky over a low,
  soft hill silhouette (near-black, a hair lighter than `bg`) at the bottom
  of the screen; on the hilltop at the bottom centre, a tiny glowing point:
  you. Above, about 40 stars scattered across the sky. From each star a thin
  circle of light (its wavefront) expands, and every circle's radius is
  timed so that ALL of them touch the "you" point at the same moment: one
  flash where they meet. Each ring's colour shows how long it has travelled
  (`accent` for near stars, blending to `accent2` for far ones), and far stars'
  rings start earlier, so the audience sees them set out at different times
  but arrive together. After the meeting the rings keep expanding and fade,
  and the stars settle into a quiet twinkling sky.
- Technique: 2-D geometry, not a shader field: one InstancedMesh of 40 thin
  ring quads (a quad per ring with a small ring-SDF fragment shader: width
  ~2 px, soft edge, alpha by age) in a design-px layer, additive blending;
  star points as additive discs; the hill as a single shape mesh (a curve
  from `M.fbm1`). For each star i at position P_i: D_i = distance(P_i, YOU);
  ring radius r_i(t) = D_i − (T − t) · c, visible only when r_i ≥ 0, where T
  is the meeting time on beat 1 and c a fixed speed (so far stars start
  first). Render into an HDR target, `post` (bloom .8, vignette .4), text on top.
  YOU at (960, 900).
- On-screen text:
  - "Look up tonight." (display, 96, ink, centre, y 430)
  - "Every star is a different moment in the past, arriving at once." (display italic, 40, accent, centre, y 520, maxWidth 1400)
  - "THANK YOU" (mono, 26, muted, letter spacing .4, centre, y 640)
- Beats:
  1. (3.0 s) Stars appear; rings set out from the farthest stars first, then
     nearer ones; all meet at the point "you" at 2.6 s: a gentle flash on the
     hilltop. Sound: chime exactly at the meeting. Notes: "So here is what
     really happens when you look up. Light from all those stars arrives in
     your eye in the same instant. But it set out at very different times:
     years, centuries, millions of years apart."
  2. (1.8 s) Rings expand past and fade; the sky calms; "Look up tonight."
     focuses in. Notes: "The night sky is not one picture. It is thousands of
     different moments of the past, all reaching you at once."
  3. (1.6 s) The italic line rises, then "THANK YOU" fades in; the "you" point
     pulses softly once. Sound: bell (gain .5). Notes: "So tonight, if it is
     clear, step outside and look up. You will be looking back in time. Thank
     you."
