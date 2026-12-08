# Three Minutes of Forever: storyboard

- Audience: anyone, watching the public gallery on a laptop or a big screen,
  usually in autoplay with sound. No speaker: this is a short film. Speaker
  notes are written as the voice-over a presenter could read, but the images
  and the few words on screen must carry it alone.
- The one sentence: the universe has almost unimaginable amounts of time, and
  all of ours fits into a sliver of a second; the universe has forever, you
  have now.
- Arc (the film plays the universe's whole life in three minutes):
  1. silence, a point, then the Big Bang: time starts (shock, awe);
  2. the fog clears, a long darkness, the first stars ignite (beauty, patience);
  3. the whole history pressed into one day on a clock of light: for two
     thirds of the day there is no Sun and no Earth (the scale starts to bite);
  4. a dive into the final two seconds: our species, all of history, and one
     human life, half a millisecond, where time freezes (the emotional low
     point and the turn);
  5. the hinge: an hourglass, and a single grain at its neck: now, you are
     here; above it, a future far taller than the past (the turn to the future);
  6. the Sun swells into a red giant (fire, loss);
  7. the far future on powers of ten: the last stars go out, black holes
     evaporate (cold, vast, almost unbearable);
  8. time runs out of things to count; in the dark, one candle flame: the
     universe has forever, you have now (warm resolution).
  Tension rises from scene 1 to 4 (smaller and smaller human share), turns at
  5, falls into cold and darkness through 7, resolves warmly in 8.
- Visual language:
  - Stage: near-black `bg` (#030308) with a breath of violet. Everything that
    matters emits light; there are no lit "objects in a room", only light in
    the dark. Every scene renders HDR and goes through `ctx.post` with bloom;
    grain .03 to .04 everywhere so the film feels like one stock.
  - Colour has meaning and keeps it in every scene:
    `accent2` aquamarine (#7cf0d6) = TIME itself: the clock hand, readouts,
    counters, the chyron, rings of the time tunnel.
    `accent` ember (#ff8f4a) = things that burn and live: stars, the Sun,
    sand, life, the candle.
    White-hot (ink pushed to HDR intensity 4 to 12) = singular instants: the
    Big Bang, the ring of one human life, the last black hole's flash.
    `muted` for secondary labels only.
  - Type: display is Geist (sans), used light (weight 300) and large; titles
    and short statements in sentence case; kickers and labels in Geist Mono
    caps with wide letter spacing (.2 to .35). Never more than two text lines
    on screen at once besides the chyron. No paragraphs.
  - The recurring motif, THE CHYRON (identical in every scene, built by each
    scene on its 2-D layer exactly as specified here):
    - A small clock glyph: a thin circle, radius 13 design px, stroke 1.5 px,
      `accent2` at 70% alpha, centred at (100, 981); inside it one hand (a
      1.5 px line from the centre to radius 10, `accent2`, full alpha) that
      steps like a quartz second hand: angle = floor(s.t) * 6 degrees, each
      step snapping over 0.12 s with ease out (pure function of `s.t`).
    - Next to it the timestamp text: mono, size 24, letter spacing .2,
      `accent2`, left-aligned at x 128, baseline y 990, `anchor: 'baseline'`.
    - Whenever the timestamp string changes: `text.set()` once (never per
      frame), a 0.25 s fade/rise on the new string, and a soft `tick` cue
      (gain .25) with a distinct id. This tick is the film's heartbeat; keep
      other uses of `tick` to the places this storyboard names.
    - Powers of ten are never written with Unicode superscripts (the fonts
      may lack them): write "10" as one text object and the exponent as a
      second, smaller text object (60% size) raised by 40% of the main size,
      placed right after the "10"'s measured width; then " YEARS" after that.
    - The chyron fades in with the scene (s.enter) and out with s.exit.
  - Camera feel: slow, heavy and continuous. Long dollies, cranes and pushes
    (with `rig.sway(.03)` hand-held breath); a camera keeps drifting on `s.t`
    during holds so a held frame is never frozen, except where the storyboard
    asks for a FROZEN moment (scene 4 beat 3, scene 8 beat 1). One violent
    move only: the shake at the Big Bang.
  - Sound: synthesized. True silence at the very start and at the start of
    the last scene. One strong hit (the Big Bang). The `tick` motif binds
    the film. Music moods move dream → warm → tense → warm → epic → dark →
    none. One clear accent per beat at most, quiet (gain .3 to .6).
- Running length (autoplay = every beat's dur + hold, plus the transitions
  into scenes 2 to 8; the first scene has no entering transition):

  | # | Scene | Beats (dur + hold) | Beats s | Transition in | Total s |
  |---|---|---|---|---|---|
  | 1 | big-bang | (3.6+2.8) + (2.8+2.0) + (3.8+2.4) + (2.4+3.0) | 22.8 | none (deck start) | 22.8 |
  | 2 | first-light | (3.4+2.0) + (2.6+2.4) + (4.0+2.4) + (3.0+1.4) | 21.2 | fade 1.4 | 22.6 |
  | 3 | cosmic-day | (3.2+2.0) + (4.4+2.6) + (4.0+2.6) + (3.2+2.8) | 24.8 | portal 1.8 | 26.6 |
  | 4 | last-second | (3.6+2.4) + (3.4+2.6) + (4.0+3.6) | 19.6 | zoom 1.2 | 20.8 |
  | 5 | hourglass | (3.2+2.8) + (3.0+2.2) + (4.4+2.4) | 18.0 | ripple 1.6 | 19.6 |
  | 6 | red-giant | (2.8+2.2) + (4.4+2.8) + (2.6+2.6) | 17.4 | wipe 1.4 | 18.8 |
  | 7 | long-dark | (3.2+2.2) + (4.4+2.6) + (4.4+2.8) | 19.6 | burn 1.8 | 21.4 |
  | 8 | forever | (3.2+2.8) + (3.8+2.6) + (2.8+3.0) + (2.2+3.6) | 24.0 | black 2.0 | 26.0 |
  |   | **Total** | 28 beats | **167.4** | **11.2** | **178.6 s ≈ 2 min 59 s** |

  Scene writers: every `s.k(i, from, to)` must end within that beat's `dur`
  (a longer `to` stretches the beat and breaks the budget). Set each beat's
  `hold` exactly as written. Ambient motion during holds comes from `s.t`.

Facts used on screen (all well established; arithmetic checked):
- The universe is about 13.8 billion years old.
- About 380,000 years after the Big Bang the universe became transparent
  (the first light that could travel freely).
- The first stars formed about 100 to 200 million years after the Big Bang.
- Sun and Earth formed about 4.6 billion years ago; earliest life at least
  about 3.5 billion years ago; the (non-bird) dinosaurs died out about 66
  million years ago; Homo sapiens about 300,000 years; writing about 5,000.
- One-day scale: 13.8 billion years / 86,400 s = 159,722 years per second
  (≈ 160,000). First stars: 100 to 200 million years → 00:10 to 00:21
  (≈ 00:16 for 150 million). Sun and Earth: 9.2 / 13.8 × 24 h = 16:00.
  Earliest life (3.5 billion years ago): 10.3 / 13.8 × 24 h = 17:55, so "by
  ~18:00". Dinosaurs: 66,000,000 / 159,722 = 413 s = 6 min 53 s → 23:53.
  Homo sapiens: 300,000 / 159,722 = 1.9 s → 23:59:58 ("the last ~2
  seconds"). Writing: 5,000 / 159,722 = 0.031 s ("the last 0.03 seconds").
  An 80-year life: 80 / 159,722 = 0.0005 s = half a millisecond (shorter
  than a blink, which takes about a tenth of a second or more).
- The Sun is about halfway through its life; in about 5 billion years it
  becomes a red giant (13.8 + 5 = 18.8 → "T + ~19 BILLION YEARS").
- The last stars (red dwarfs) fade after about 10^14 years (100 trillion).
- The biggest black holes evaporate after about 10^100 years.

## 1. big-bang: Three Minutes of Forever
- Purpose: open in total silence, then the birth of time as a physical shock;
  name the film and its promise (the whole life of the universe in three
  minutes).
- Transition in: none (deck start; the `transition` field can be `'black'`).
- Music: none (`{ mood: 'none' }`): the silence is the point. Ambience: none
  in beat 1 (true silence); `drone` .5 from the bang, easing to .35 in beat 4.
- Visual idea: absolute black. In the exact centre, one tiny point of white
  light, perfectly still, breathing very slowly (a faint halo swelling and
  shrinking on a 4 s cycle). A mono line types under it. Then the point
  pulls in on itself for half a second (it dims and shrinks: the inhale) and
  EXPLODES: a white-out flash, a spherical blast of 80,000 particles rushing
  out from the centre and past the camera, streaking, with hot god-rays
  radiating from the centre; the camera shakes hard for half a second. The
  particles cool as they fly: white-hot at the core, through gold and
  `accent` ember to deep red at the outer shell (blackbody colours). In beat
  3 the explosion has become a vast, slowly expanding, glowing foam (the
  early universe as a hot fog of light), drifting and churning gently, and
  the camera keeps easing backward through it. The title rises out of the
  glow, huge, in widely tracked light sans caps. Beat 4: the subtitle and
  the chyron appear: the film's clock has started.
- Technique: THREE.Points, 80k, custom shader. Per point (attributes made in
  `create`): a direction on the unit sphere (slightly clumped with noise so
  the shell has filaments, not a perfect ball), a speed factor (gauss, 0.3 to
  1.6), a size, a seed. Radius as a pure function of time since the bang
  `tb = s.lt(1) - 0.5`: R = speed · 60 · (1 − exp(−tb · 2.2)) + slow drift ·
  s.t later; temperature from radius and tb (30,000 K → 2,500 K) through
  `blackbody()` from `GLSL.color`, HDR intensity 30 at tb = 0 falling to ~1.5.
  Additive soft discs, size attenuation. In beat 3 add an fbm-driven
  displacement so the cloud churns (foam). Flash: a full-screen additive
  white quad, intensity peaking at tb = 0 and decaying over 0.6 s. God rays:
  one radial-blur pass (12 taps toward the screen centre) over the HDR target
  during beat 2, strength fading to 0 by the end of beat 2 (gives streaks).
  Camera: perspective, starts at distance 6 looking at the point; `rig.shake`
  amount .6 decaying over 0.6 s from tb = 0; beat 3 dolly back by
  `M.logLerp(6, 26, s.k(2, 0, 3.8, 'out3'))` plus a slow yaw on `s.t`. One
  HDR target (`samples: 0`), post: bloom 1.2, threshold .9, vignette .5,
  grain .04, ca .01 (ca .03 during the flash). The pre-bang point: a single
  additive sprite with HDR intensity 6, halo radius pulsing with
  `sin(s.t · TAU / 4)`; in beat 2 from 0 to 0.5 s it shrinks to 40% (in3)
  before the bang. Text and chyron on a 2-D layer after post. Behind the
  title in beat 3 to 4: a soft radial dark scrim (bg colour, 55% alpha,
  1300 × 420 px ellipse at (960, 520)) so the title reads on the glow.
- On-screen text:
  - "13.8 BILLION YEARS AGO" (mono, 26, muted, letter spacing .35, centre,
    y 640; beat 1, typed; fades out at the bang)
  - "THREE MINUTES OF FOREVER" (display sans, weight 300, 118, ink,
    letter spacing .18, centre, y 540, maxWidth 1700; beat 3)
  - "The whole life of the universe, in three minutes." (display sans,
    weight 300, 40, accent, centre, y 640; beat 4)
  - Chyron (see header): from beat 2: "T + 0 SECONDS" at the bang, then
    "T + 1 SECOND" (beat 2, 1.6 s), "T + 1 MINUTE" (beat 3, 1.0 s),
    "T + 3 MINUTES" (beat 3, 2.6 s), held through beat 4.
- Beats:
  1. (3.6 s, hold 2.8) Black; the point fades up over 1.5 s and breathes; the
     mono line types from 1.4 s. Sound: none at all. Notes: "Before
     anything, there is a single moment. Thirteen point eight billion years
     ago, the clock of the universe starts."
  2. (2.8 s, hold 2.0) 0 to 0.5 s the point inhales; at 0.5 s the flash, the
     blast, the shake, god rays; particles fly out and past the camera; the
     chyron appears with "T + 0 SECONDS", then "T + 1 SECOND". Sound:
     `impact` at 0.5 s (gain .9, dur 3.5), `whoosh` (gain .5, dur 2.2) at
     0.55 s. Notes: "The Big Bang. Space, matter, light and time itself,
     all beginning at once."
  3. (3.8 s, hold 2.4) The blast slows into a glowing, churning foam; the
     camera eases back; the title rises letter by letter (`focus`, by char,
     stagger .6) from 0.8 s; the chyron ticks to "T + 1 MINUTE" and
     "T + 3 MINUTES". Sound: `air` (gain .35, dur 3) at 0. Notes: "In its
     first three minutes the universe makes the hydrogen that is still in
     every glass of water you drink."
  4. (2.4 s, hold 3.0) The subtitle rises word by word; the foam keeps
     drifting. Sound: `bell` (gain .4, degree 0) at 0.4 s. Notes: "This is
     the whole life of the universe, from its first instant to its last,
     in three minutes."

## 2. first-light: The fog clears
- Purpose: let the audience feel slowness and patience: the universe glows,
  goes dark for a long time, and then the first stars switch on one by one.
- Transition in: fade (1.4 s): a dissolve from the glowing foam into the
  glowing fog, which reads as one continuous shot.
- Music: dream. Ambience: `drone` .3; `air` swell (gain .3) as the fog clears.
- Visual idea: we are inside a dense luminous fog the colour of `accent`
  ember and deeper red: the whole frame glows, opaque, featureless, softly
  churning. On beat 1 the fog's glow drains away and it turns transparent
  from the centre outward: depth opens up for the first time in the film,
  and we see that we are inside a vast 3-D web of dark gas filaments
  (a cosmic web: long strands and knots, faintly rim-lit in cold grey with a
  hint of `accent2`), stretching into the distance. Beat 2: the long
  darkness: almost black, the camera glides slowly forward between the
  strands, nothing happens; the chyron's numbers roll. Beat 3: the first
  star ignites in a knot of the web ahead, a hard blue-white point with a
  bloom and a sphere of light spreading into the surrounding gas, lighting
  the filament from inside; then another, then a cascade of about 14 more
  along the strands, near and far, each lighting its own pocket of gas.
  The web now glows in patches of blue-white and ember. Beat 4: the camera
  pushes towards the nearest, brightest star until it fills the centre of
  the frame (the next scene opens from it).
- Technique: full-screen raymarch into an HDR target at `scale: .5`
  (≤ 64 steps), then `post` (bloom 1.0, threshold .8, vignette .45, grain
  .035) to the scene target. Density: 3-D ridged fbm (1 − |2n − 1|, 4
  octaves) sharpened into filaments, domain-warped slowly with `uTime`.
  Uniforms: `uFog` (1 → 0 in beat 1: uniform ember emission and high
  extinction), camera position/basis (from a `ctx.cameraPath` or a simple
  pure function of beat progress and `s.t`: forward glide of ~0.4 units/s),
  and arrays of 16 star positions (picked in `create` on dense spots of the
  web, the brightest one straight ahead of the camera at the end of beat 4)
  with ignition times (`uIgn[16]`, 0..1 each, star 0 at beat 3 0.2 s, the
  rest staggered from 0.9 s to 3.4 s, star 15 the portal star). Each lit
  star adds in-scattered light to the march: emission += density · colour ·
  ign / (1 + 6·d²). Star cores drawn on top as additive sprites in a 3-D
  scene with the same camera (HDR intensity 10, slight cross glint), so they
  stay sharp at half-res. Define `portal(s)` returning a square of
  ~150 × 150 design px centred on the projected position of the portal star
  (`view.project`).
- On-screen text:
  - "The fog clears" (display sans, weight 300, 72, ink, left, x 120, y 190;
    beat 1)
  - "Then, a long darkness." (display sans, weight 300, 52, muted, left,
    x 120, y 190; beat 2, replacing the first line, which fades out)
  - "The first stars" (display sans, weight 300, 72, ink, x 120, y 190;
    beat 3, replacing the previous line)
  - Chyron: "T + 380,000 YEARS" (beat 1); beat 2 rolls through
    "T + 1 MILLION YEARS", "T + 10 MILLION YEARS", "T + 50 MILLION YEARS",
    evenly across the beat; beat 3 at 0.2 s: "T + 100–200 MILLION YEARS".
- Beats:
  1. (3.4 s, hold 2.0) The fog drains and clears from the centre outward
     (0.4 to 3.2 s, io3); the web appears; first line rises. Sound: `air`
     (gain .3, dur 3) at 0.3 s. Notes: "For 380,000 years the universe is a
     glowing fog. Then it cools enough to turn clear, and light can travel
     freely for the first time."
  2. (2.6 s, hold 2.4) Darkness; slow glide between the strands; the
     chyron rolls. Sound: none beyond the drone. Notes: "And then, for
     millions of years, nothing shines. The dark ages."
  3. (4.0 s, hold 2.4) The first star ignites (0.2 s), then the cascade;
     the title line rises at 0.4 s. Sound: `ping` per ignition for the
     first 6 stars only (distinct ids, degrees 0, 2, 4, 5, 7, 9, gain .3,
     pan by screen x). Notes: "About a hundred to two hundred million years
     in, gravity pulls the gas together tightly enough to light the first
     stars."
  4. (3.0 s, hold 1.4) The camera pushes toward the portal star (io3); text
     fades out. Sound: `riser` (gain .3, dur 2.6) at 0.3 s. Notes: "Hard to
     picture. So let's squeeze all of it into something we know."

## 3. cosmic-day: One day
- Purpose: make the scale felt: the whole 13.8-billion-year history as one
  24-hour day. For two thirds of the day there is no Sun and no Earth; the
  dinosaurs vanish at 23:53; we are not even on the dial yet.
- Transition in: portal (1.8 s): out of the first star straight into the
  clock (the star becomes the Big Bang flare at midnight).
- Music: warm, `pluck: false` (the ticks replace the plucks). Ambience:
  `hum` .2.
- Visual idea: a colossal clock dial made only of light, lying almost flat
  in the dark like a frozen lake, seen from a low oblique angle: the camera
  is a few units above the plane, outside the rim at the 18:00 side looking
  across, so the dial recedes in perspective like a stadium. 24 hours around
  the circle, midnight at the far point (top of the dial), clockwise. The
  rim: 1,440 thin minute ticks (faint `accent2`), 24 taller hour ticks
  (bright), and the four labels 00, 06, 12, 18 lying on the plane in mono.
  At the centre a pivot, and one long tapered hand of `accent2` light that
  sweeps around; behind it the elapsed arc of the dial fills with a soft
  aquamarine glow (a wake), so the audience sees how much of the day is
  gone. As the hand passes an event, a vertical pillar of light rises from
  the rim there (colour-coded, 2 to 3 units tall, its top marked with a
  bright bead) and its label rises next to the bead: the Big Bang at 00:00
  (white), the first stars at about 00:16 (blue-white, very close to
  midnight: the audience sees how early that is), then a LONG, empty sweep
  through the night and the afternoon, then Sun and Earth at 16:00 (gold
  `accent`), life by about 18:00 (`accent`, softer), and the dinosaurs at
  23:53 (deep red, almost touching midnight). Last beat: the hand slows
  like a stopwatch running out and stops a hair before midnight, at
  23:59:58, and the camera cranes up and pushes in to the tiny gap between
  the hand and the midnight tick: everything human is in that gap.
- Technique: 3-D scene, MSAA HDR target (`samples: 4`, edges matter), post
  bloom .9, threshold .85, vignette .5, grain .035. Dial radius 10 units in
  the XZ plane. Ticks: one InstancedMesh (1,464 thin boxes, unlit
  MeshBasicMaterial with per-instance colour, HDR intensity in colour:
  minutes .6, hours 3). The tick reveal in beat 1: instance i becomes
  visible when `s.k(0, 0, 2.6)` passes i/1464 (scale from 0), sweeping
  clockwise from midnight. Wake: a ring-sector mesh (radius 0 to 9.6) with
  a small shader: alpha = smooth falloff behind the hand angle, uniform
  `uAngle`. Hand: a flat tapered quad from the centre to r 9.4, HDR
  intensity 6, plus a glow sprite at its tip. Clock angle = 2π · hours/24,
  clockwise from midnight (top of the dial = the far side from the
  camera). Pillars: 5 additive vertical quads with a vertical falloff
  shader, height animated 0 → full in 0.5 s (outBack) as the hand passes.
  Labels on the 2-D layer, positioned from the projected bead positions
  (`view.project`), kept inside x 100 to 1820. A sparse background of ~600
  faint static stars (Points) far beneath and around so space isn't empty.
  Camera: `rig.orbit` around the dial centre, radius 17, pitch .22, yaw so
  that the camera sits over the 18:00 side, small yaw drift with `s.t`;
  beat 4 crane and push: target moves to the midnight point on the rim,
  radius `M.logLerp(17, 2.6, s.k(3, .4, 3.2))`, pitch .22 → .55.
  Hand angle as a pure function: beat 2: 00:00 → 16:00 (io2), beat 3: 16:00
  → 23:53 (io2), beat 4: 23:53 → 23:59:58 with `outExpo` over 3.0 s. The
  readout shows the time corresponding to the hand angle.
- On-screen text:
  - "If the universe's history were one day" (display sans, weight 300, 56,
    ink, left, x 120, y 160; beat 1)
  - "1 SECOND ≈ 160,000 YEARS" (mono, 22, muted, letter spacing .2, x 120,
    y 210; beat 1, typed)
  - Clock readout "00:00:00" → "23:59:58" (mono, 72, accent2, right-aligned
    at x 1800, y 170; from beat 1; updates whenever the second changes;
    since it changes every frame during sweeps, draw it with 8 fixed
    glyph slots: prebuild the digits 0-9 and ":" once as separate text
    objects or use one 8-char text and `t.set` only when the displayed
    string changes, max once per frame)
  - Event labels, a time (mono, 20, accent2) above a name (mono, 22, ink,
    letter spacing .15), next to each bead:
    - "00:00" / "BIG BANG"
    - "~00:16" / "FIRST STARS"
    - "16:00" / "SUN AND EARTH"
    - "BY ~18:00" / "LIFE"
    - "23:53" / "DINOSAURS GONE"
  - "Two thirds of the day: no Sun, no Earth." (display sans, weight 300,
    40, accent, left, x 120, y 900, above the chyron; beat 2 at 3.6 s,
    fades out at the start of beat 3)
  - "And us?" (display sans, weight 300, 64, ink, centre, x 960, y 900;
    beat 4 at 2.6 s)
  - Chyron: "13.8 BILLION YEARS = 1 DAY".
- Beats:
  1. (3.2 s, hold 2.0) The dial calibrates: ticks light up clockwise from
     midnight; labels 00/06/12/18 fade on; the Big Bang pillar rises at
     midnight; heading rises, the scale line types. Sound: `tick` (gain .2)
     at each of the 4 quarter labels (distinct ids). Notes: "Let's squeeze
     the whole 13.8 billion years into a single day. Midnight is the Big
     Bang. Each second on this clock is about 160,000 years."
  2. (4.4 s, hold 2.6) The hand sweeps from 00:00 to 16:00; first stars
     at ~00:16 almost immediately; a long empty sweep; Sun and Earth at
     16:00. Sound: `tick` (gain .15) at each hour the hand passes (distinct
     ids, 16 ticks), `chime` (gain .45) at 16:00. Notes: "The first stars
     arrive a quarter of an hour after midnight. And then... a whole night,
     a whole morning, most of the afternoon. Our Sun and our Earth only form
     at four in the afternoon."
  3. (4.0 s, hold 2.6) The hand sweeps from 16:00 to 23:53; life by ~18:00;
     dinosaurs at 23:53. Sound: hour ticks continue (gain .15, distinct
     ids), `pluck` (degree 4, gain .35) at life, `drop` (gain .4, dur 1.2) at
     23:53. Notes: "Life appears by about six in the evening. The dinosaurs
     die out at seven minutes to midnight."
  4. (3.2 s, hold 2.8) The hand slows and stops at 23:59:58; the camera
     cranes up and pushes into the gap before midnight; "And us?" appears.
     Sound: three `tick`s slowing (at 0.4, 1.1, 2.1 s, gain .3), then
     nothing. Notes: "And us? We're not on this dial yet. We have to look
     much, much closer."

## 4. last-second: The last two seconds
- Purpose: the emotional core: dive into the final two seconds of the
  cosmic day, find our species, all of written history, and one human life,
  half a millisecond, shorter than a blink; time freezes there.
- Transition in: zoom (1.2 s): we rush into the gap before midnight.
- Music: tense. Ambience: `speed` .5 during the dive (beats 1 and 2),
  falling to 0 as time freezes in beat 3.
- Visual idea: a tunnel of time. The camera flies down an endless corridor
  of thin aquamarine rings of light, each ring a moment, the corridor
  stretching to a vanishing point. The rings sit on a logarithmic scale of
  "time before midnight": 2 s, 1 s, 0.5 s, 0.2 s, 0.1 s, 0.05 s, 0.03 s,
  0.02 s, 0.01 s ... down to 0.0005 s, with nine faint minor rings between
  each pair so the walls feel like a ribbed tunnel, so every power of ten
  takes the same flying time (the camera is zooming into time). Fine
  luminous dust streams past the camera (motion streaks), selling the
  speed. Three rings are special and much brighter: the first, an ember
  ring (Homo sapiens, the last ~2 seconds), igniting as we pass through it;
  a gold ring (all of written history, the last 0.03 s); and far ahead the
  last ring, a single thin white-hot ring (one human life). In beat 3 the
  camera decelerates and stops just in front of the white ring: the dust
  freezes in mid-air, every particle hanging still, the tunnel's glow
  holding its breath. A large clock readout counts the time of day with
  four decimals, slowing down to a stop. Silence, one heartbeat.
- Technique: 3-D. Rings: one InstancedMesh of ~150 flat torus-like quads
  with a ring-SDF fragment shader (width ~1.5% of radius, soft edge), radius
  4 units, axis along −z; ring depth d = 40 · log10(2 / t) world units for
  time-before-midnight t (2 s → 0; 1 s → 12.0; 0.1 s → 52.0; 0.03 s → 73.0;
  0.01 s → 92.0; 0.001 s → 132.0; 0.0005 s → 144.1). Major rings (1, 2, 5 ×
  10^n) intensity 1.5, minor rings .35, special rings HDR 6 to 12 with
  their colours (ember `accent`, a gold mix of `accent` and ink, white-hot
  ink). Dust: 6k Points in a cylinder around the axis, positions as pure
  functions of camera depth (wrap modulo 60 units ahead), point stretch by
  camera speed (render as short line-oriented sprites or simply bigger
  elongated soft points via a velocity-aligned quad in the shader); at
  freeze, speed → 0 so streaks shrink to round motes. Camera depth z(s):
  beat 1: −8 → 2 (we pass through the sapiens ring at d 0 around 2.2 s),
  beat 2: 2 → 78 (pass the writing ring at 73), beat 3: 78 → 141 with
  `outExpo` (stops 3 units in front of the life ring at 144.1). Readout time
  = 86,400 − 2 / 10^(depth/40) seconds, formatted "23:59:58.0000" →
  "23:59:59.9995" (`t.set` only when the string changes). HDR target
  `samples: 4`, post bloom 1.1, threshold .8, vignette .55, grain .035,
  ca .02 during the dive, 0 at the freeze. Labels on the 2-D layer: the
  special rings' labels appear as each ring approaches (anchored to the
  projected top of the ring, clamped into the design box).
- On-screen text:
  - Readout (mono, 64, accent2, centre, x 960, y 150): "23:59:58.0000" →
    "23:59:59.9995"
  - "HOMO SAPIENS" (mono, 24, accent, letter spacing .25) over
    "the last ~2 seconds" (display sans, weight 300, 48, ink); left block at
    x 120, y 840 / 900; beat 1 from 1.4 s, out at beat 2 start
  - "ALL OF WRITTEN HISTORY" (mono, 24, accent) over "the last 0.03 seconds"
    (display sans, weight 300, 48, ink); same place; beat 2 from 2.0 s, out
    at beat 3 start
  - "ONE HUMAN LIFE" (mono, 26, ink, letter spacing .3, centre, y 790) over
    "half a millisecond" (display sans, weight 300, 64, ink, centre, y 870);
    beat 3 from 2.6 s
  - "Shorter than a blink." (display sans, weight 300, 40, accent, centre,
    y 935; beat 3 at 3.4 s)
  - Chyron: "1 SECOND ≈ 160,000 YEARS".
- Beats:
  1. (3.6 s, hold 2.4) The dive starts; the readout runs from
     23:59:58.0000; we fly through the ember ring as it ignites; its label
     rises. Sound: `whoosh` (gain .45, dur 2) at 0.2 s, `pluck` (degree 0,
     gain .35) at the ring. Notes: "Here are the last two seconds before
     midnight. Our species, Homo sapiens, has been around for about 300,000
     years: just the last two seconds of the day."
  2. (3.4 s, hold 2.6) Faster; the minor rings blur by; the gold ring
     approaches and we pass through it; its label rises. Sound: `whoosh`
     (gain .4, dur 2) at 0, `pluck` (degree 4, gain .35) at the ring.
     Notes: "All of written history, every empire, every book, every name we
     remember: the last three hundredths of a second."
  3. (4.0 s, hold 3.6) The camera brakes (outExpo) and stops before the
     white ring; the dust freezes mid-air; the readout stops at
     23:59:59.9995; labels rise; `speed` ambience falls to 0. Sound: one
     `thud` (gain .5, a heartbeat) at 2.6 s, then silence. Notes: "And one
     human life, eighty years? Half a millisecond. Shorter than a blink."

## 5. hourglass: You are here
- Purpose: the hinge of the film: from the past into the future. Now is a
  single grain at the narrow neck of time; below it the whole past, above it
  a future that is vastly larger.
- Transition in: ripple (1.6 s, x .5, y .5, sound `thud`): a heartbeat
  ripple from the centre, where the grain will be.
- Music: warm. Ambience: `hum` .15; a heartbeat `thud` (gain .25) every
  1.2 s during beat 1 only (cue id = floor(s.lt(0) / 1.2)).
- Visual idea: a macro shot of a giant hourglass made of glass, standing in
  darkness, seen only by the light of its own glowing sand. First we see
  only the narrow neck in close-up, filling the centre of the frame: two
  glass funnels meeting, their curved edges outlined by thin rim
  highlights. Ember-coloured luminous sand falls through the neck in a thin
  slow-motion stream. In the very middle of the neck one grain hangs,
  brighter and whiter than the rest: now, you. With each heartbeat the
  glass flickers with a faint pulse of light. Beat 2: the camera cranes
  DOWN: the lower bulb holds a huge, glowing dune of sand (the past), its
  surface catching the falling stream, grains sparkling. Beat 3: the camera
  cranes UP past the neck into the upper bulb, and keeps rising: the upper
  bulb is impossibly tall, a towering cliff of glowing sand behind the
  glass that keeps going up out of frame and fades into darkness and haze,
  never ending. The future.
- Technique: 3-D. Glass: `THREE.LatheGeometry` from an hourglass profile
  (neck radius .12 at y 0, bulbs radius 3; lower bulb height 6; upper bulb
  extending to y 60 with the radius staying ~3 after it widens, so it is a
  tall column), custom shader: fresnel rim (additive, cool white with a
  hint of `accent2`, HDR 1.5 at grazing angles), almost invisible face-on,
  plus a moving faint highlight band; double-sided, depthWrite false,
  rendered after the sand. Sand: one THREE.Points (~60k): lower dune (a cone
  heap y = 1.6 − r · .5 roughly, filling the lower bulb), the upper column
  (grains packed inside r < 2.8 from y 1.2 to y 60, sloping into the funnel
  at the neck), and a falling stream of ~400 grains through the neck whose
  positions are pure functions of `s.t` (fract-based fall with slow gravity,
  slightly slowed when near the neck). Colours: `accent` with random
  brightness, a few white sparkles twinkling on `s.t`; HDR intensity 1.5 to
  3. The "now" grain: a single bright sprite at the neck (HDR 10, white
  with an `accent` halo) with a heartbeat pulse in sync with the `thud`s.
  Fog: depth fade to bg, strongest high in the upper column. Camera:
  `ctx.cameraPath` keyed on beat progress: beat 1 close on the neck
  (distance 3, slight orbit on `s.t`); beat 2 down to look at the dune
  (y −3, distance 9); beat 3 up past the neck to y 22 looking up (pitch up
  to ~.6), distance 7. HDR target `samples: 4`, post bloom 1.0, threshold
  .85, halation .3, vignette .55, grain .035.
- On-screen text:
  - "Now." (display sans, weight 300, 120, ink, left, x 140, y 470; beat 1)
  - "You are here." (display sans, weight 300, 48, accent, left, x 145,
    y 545; beat 1 at 1.6 s)
  - "THE PAST · 13.8 BILLION YEARS" (mono, 24, muted, letter spacing .25,
    left, x 140, y 860; beat 2)
  - "THE FUTURE" (mono, 24, accent2, letter spacing .35, left, x 140,
    y 300; beat 3) and "is far, far longer." (display sans, weight 300, 64,
    ink, left, x 140, y 380; beat 3 at 1.6 s)
  - Chyron: "T + 13.8 BILLION YEARS · NOW".
  - Texts from earlier beats fade out as the next beat starts.
- Beats:
  1. (3.2 s, hold 2.8) Close on the neck; the stream falls; the bright grain
     hangs; heartbeats; "Now." then "You are here." rise. Sound: the
     heartbeat thuds. Notes: "So here we are. Right now. A single grain
     passing through the neck of time."
  2. (3.0 s, hold 2.2) Crane down to the dune of the past; label fades in.
     Sound: `swish` (gain .25) at 0.2 s. Notes: "Below us, everything that
     has already happened: 13.8 billion years."
  3. (4.4 s, hold 2.4) Crane up through the neck into the endless upper
     bulb; "THE FUTURE" and the line rise. Sound: `riser` (gain .3, dur
     4) at 0. Notes: "And above us, everything still to come. It is far,
     far longer than the past."

## 6. red-giant: The Sun swells
- Purpose: the first loss: our own star grows old.
- Transition in: wipe (1.4 s, angle 90, glow; the edge should travel
  upward, continuing the crane: flip the angle to 270 if it travels down).
- Music: epic. Ambience: `tension` rising from .1 to .6 through beat 2,
  then `drone` .4 in beat 3.
- Visual idea: from the night side of the Earth. The lower right of the
  frame is filled by the edge of a huge dark Earth (we are just behind it),
  only its curved limb visible, rimmed by a thin bright line of atmosphere
  where the sunlight grazes it. Far away in the upper left, the Sun as it is
  today: a small, blinding white-gold disc with fine boiling granulation
  and a soft corona. Beat 2: time accelerates, the chyron rolls, and the
  Sun swells: its disc grows and grows (log growth, ever faster), its
  colour cools from white-gold through orange to deep `accent` ember red,
  its convection cells grow huge and slow, its limb passes the frame edges
  until the whole sky is a wall of boiling red fire, with the Earth's dark
  limb, now rimmed in red, still in the foreground. Beat 3: we hold on the
  wall of fire, the surface slowly churning, giant cells rising and
  sinking; the camera drifts very slightly.
- Technique: one full-screen shader into an HDR target, then post (bloom
  1.0, threshold .9, halation .5, vignette .5, grain .04). Sun: ray-sphere
  in screen space: centre at design (640, 380) at radius `uR` design px
  (`M.logLerp(70, 2600, s.k(1, .3, 4.4, 'in2'))`, so in beat 2 it fills
  the frame), granulation from `worley` + fbm on the sphere's surface
  coordinates (cell scale growing with uR), animated with `uTime`, limb
  darkening, colour = `blackbody(uTemp)` with `uTemp` 5,800 K → 3,200 K
  (beat 2), HDR intensity high for the small Sun (20), easing to 3 as it
  fills the screen (so the red giant reads as a surface, not a white-out).
  Corona: radial glow outside the limb with noise streamers. Earth: a black
  disc (bg colour, slightly lighter) of radius 900 design px centred at
  (1720, 1520), so only its upper-left limb shows in the lower right; a
  thin atmospheric rim (2 to 6 px, brightest on the side facing the Sun),
  coloured by the sun's current colour. Faint stars in the sky only while
  the Sun is small (fade out as uR grows). The text area (top left) needs a
  soft dark scrim when the surface fills the screen (ellipse behind the
  text block, bg colour at 60% alpha, beat 2 onward).
- On-screen text:
  - "Our Sun is about halfway through its life." (display sans, weight 300,
    48, ink, left, x 120, y 170, maxWidth 1100; beat 1)
  - "In about 5 billion years" (mono, 26, accent2, letter spacing .2, left,
    x 120, y 160; beat 2 at 0.4 s, replacing the beat 1 line)
  - "it swells into a red giant." (display sans, weight 300, 64, ink, left,
    x 120, y 240; beat 2 at 2.8 s)
  - Chyron: "T + 13.8 BILLION YEARS" (beat 1), rolling in beat 2 through
    "T + 15 BILLION YEARS", "T + 17 BILLION YEARS" to "T + ~19 BILLION
    YEARS" (at 3.8 s).
- Beats:
  1. (2.8 s, hold 2.2) The small white Sun, the dark Earth's limb; the line
     rises. Sound: `hum` swell via ambience only. Notes: "Our Sun is middle
     aged: about halfway through its life."
  2. (4.4 s, hold 2.8) The Sun swells and reddens until it fills the sky;
     the chyron rolls; the two lines land. Sound: `riser` (gain .4, dur 4)
     at 0.2 s into `impact` (gain .5, dur 2.5) at 4.2 s. Notes: "In about
     five billion years it runs low on hydrogen in its core and swells into
     a red giant, hundreds of times wider than today."
  3. (2.6 s, hold 2.6) Hold on the boiling red wall; slow drift; text stays.
     Sound: `burn` (gain .25, dur 2.4) at 0.2 s. Notes: "Long before that,
     Earth will have lost its oceans to the heat. Everything that burns,
     eventually burns out."

## 7. long-dark: The long dark
- Purpose: the far future, where a linear scale cannot hold time any more:
  powers of ten. The last stars go out; then even black holes evaporate.
- Transition in: burn (1.8 s, color [1, .45, .2]): the red giant burns away
  into the dark.
- Music: dark. Ambience: `drone` .25; `wind` .15 (emptiness).
- Visual idea: deep space, a wide 3-D field of ~40,000 stars, almost all
  of them small orange and red dwarfs (`accent` to deep red), a few yellow,
  scattered through depth; the camera drifts forward very slowly. THE
  CHYRON TAKES THE STAGE: in beat 1 the chyron (glyph and text) slides from
  its corner to the bottom centre and grows 2.6× (the glyph too), because
  time itself is now the subject; it reads "T + 10^11 YEARS" with the
  exponent as a raised number. Beat 2: the exponent ticks up slowly and
  heavily, 11, 12, 13, 14, each tick a ×10; with every tick the stars go
  out by type: the yellow ones first, then the orange, then the red dwarfs
  dim and wink out, a few at a time, until one last red point remains in
  the centre, flickers and goes out at 10^14. Total darkness. Beat 3: in
  the darkness, six black holes become visible where nothing seemed to be:
  each a perfectly black disc outlined by a thin, faint ring of light (a
  photon ring, `accent2`-tinted white), slowly turning; the exponent now
  races (accelerating): 20, 30, 40 ... and the black holes shrink one by
  one and vanish, each with a tiny bright pop of light; the biggest one
  last: at 10^100 it flares white and is gone. Nothing remains. The counter
  stops at 10^100.
- Technique: 3-D. Stars: THREE.Points 40k with a custom shader; per-star
  attributes: colour class, brightness, and a death exponent eD (yellow
  10.9 to 11.8, orange 11.8 to 13, red dwarfs 12.8 to 13.98, one chosen red
  star in the centre of view at 14.0); brightness × smoothstep(eD + .08, eD
  − .08, uE) with a short flicker before death. Uniform `uE` = current
  exponent: beat 1 holds 11; beat 2: 11 → 14 in steps (each step eased over
  0.5 s, 4 ticks at 0.2, 1.4, 2.6, 3.8 s); beat 3: 14 → 100 with `in3`
  accelerating over 4.2 s. Black holes: 6 quads in the 3-D scene (always
  facing the camera) with a shader: black core disc (writes bg colour, so it
  occludes nothing visible) plus a thin ring at 1.5× radius with a faint
  asymmetric brightening (Doppler-like), HDR 2; each has an evaporation
  exponent (67, 76, 84, 90, 96, 100) and a radius that shrinks as uE
  approaches it, then a pop flash (additive sprite, HDR 15, 0.3 s decay).
  They fade in at the start of beat 3 (0 → 1 over 1 s). Camera: slow dolly
  on `s.t` (0.3 units/s) with sway. HDR target, post bloom 1.0, threshold
  .8, vignette .55, grain .04. Counter: "T + 10" text, the exponent text
  (`t.set` when the integer changes) and " YEARS" text, laid out per the
  chyron rule, scaled 2.6× and centred at (960, 930) after the beat 1 move
  (ease io3 over 1.4 s from its corner position).
- On-screen text:
  - "Each tick: ten times longer." (display sans, weight 300, 44, muted,
    centre, y 180; beat 1 at 1.2 s; fades out at beat 2 start)
  - "The last stars go out." (display sans, weight 300, 64, ink, centre,
    y 180; beat 2 at 3.9 s) with "~100 TRILLION YEARS" (mono, 24, accent,
    letter spacing .25, centre, y 240)
  - "Even black holes evaporate." (display sans, weight 300, 64, ink,
    centre, y 180; beat 3 at 0.6 s, replacing the beat 2 lines)
  - Chyron, enlarged: "T + 10^11 YEARS" → 12 → 13 → 14 → ... → "T + 10^100
    YEARS".
- Beats:
  1. (3.2 s, hold 2.2) The field of dim red stars, slow drift; the chyron
     moves to the centre and grows; "Each tick..." appears. Sound: one
     `tick` (gain .3) when the chyron lands. Notes: "From here on, an
     ordinary scale is useless. Every tick of this clock is ten times
     longer than all the time before it."
  2. (4.4 s, hold 2.6) Exponent 11 → 14, one heavy tick per step; the
     stars go out by type; the last red star flickers and dies at 10^14;
     the lines rise. Sound: `tick` per step (gain .4, rate .8, distinct
     ids), `drop` (gain .35, dur 1.5) when the last star dies. Notes: "The
     biggest stars die first, then stars like the Sun, then the small red
     dwarfs, which can burn for trillions of years. After about a hundred
     trillion years, the last of them goes out."
  3. (4.4 s, hold 2.8) Black holes appear; the exponent races to 100; they
     shrink and pop one by one; the last flash at 10^100; darkness. Sound:
     `tick` at each multiple of 10 (20 ... 100, gain .25, distinct ids),
     `pop` (gain .3) at each evaporation, `ping` (high, degree 7, gain .4)
     at the last one. Notes: "Only black holes are left. Even they slowly
     leak away. The biggest ones last about ten to the power of one hundred
     years. Then they are gone too."

## 8. forever: You have now
- Purpose: time runs out of things to count; land the message with warmth:
  the universe has forever, you have now. Bring it back to the viewer's own
  present moment, and thank them for these three minutes.
- Transition in: black (2.0 s): a long, true silence.
- Music: none (`{ mood: 'none' }`). Ambience: nothing in beat 1; `hum` .15
  from beat 2 (the warmth of the flame).
- Visual idea: complete darkness. Only the chyron, back in its corner at
  normal size: "T + 10^100 YEARS", its little hand still stepping; then the
  hand stops: one last tick, and it stays still. A faint line appears in the
  dark and fades. Silence. Then a heartbeat, and in the centre a tiny warm
  spark catches: a candle flame blooms, filmed in macro: a tall soft
  teardrop of `accent` fire, white-gold in its heart, blue (`accent2`
  deepened) at the base around a dark wick, gently flickering and
  breathing, heat shimmer rising above it, the top of a cream wax candle
  catching its light below, a few out-of-focus warm motes drifting in the
  dark around it. The lines land above it. At the very end the chyron comes
  back with a new value: "NOW".
- Technique: one full-screen shader into an HDR target, then post (bloom
  1.1, threshold .75, halation .6, vignette .6, grain .04). Flame: a
  teardrop SDF (circle at the base smoothly unioned with an upward taper)
  in aspect-correct coordinates, centred at design (960, 610), height ~330
  px (tip near y 440), its upper part displaced sideways by a vertically
  scrolling fbm (flicker) and a slow sway (sin of `uTime`); colour from
  `blackbody` along the height (1,900 K at the tip → 1,200 K at the edges),
  a white-gold core, a blue base glow (accent2 darkened toward blue) around
  the wick (a dark thin vertical line from y 660 to 700). Candle: a soft
  cream cylinder top edge at y 700 (a wide ellipse lit from above, falling
  off quickly into darkness below). Shimmer: offset the background lookup
  above the flame with noise. Motes: ~40 hashed soft discs, defocused,
  warm, drifting slowly on `uTime`. `uIgnite` (0 → 1 in beat 2) grows the
  flame from a spark (scale .05 → 1 with a small overshoot, `outBack`) and
  brings up the candle and motes. Beat 1 is pure bg colour plus the chyron
  and the line. Text on the 2-D layer.
- On-screen text:
  - Chyron: "T + 10^100 YEARS" (beat 1; from 1.6 s its hand stops stepping
    and stays at the angle it had then; the chyron fades out from 2.4 s); then "NOW" (beat 3 at 2.0 s,
    fading in, same position, the hand stepping again).
  - "Nothing left to change. Nothing left to count." (display sans, weight
    300, 40, muted, centre, y 540; beat 1, fades in 0.8 → 1.6 s, fades out
    over beat 2's first 0.6 s)
  - "The universe has forever." (display sans, weight 300, 76, ink, centre,
    y 210; beat 2 from 2.0 s)
  - "You have now." (display sans, weight 300, 110, accent, centre, y 330;
    beat 3 from 0.3 s)
  - "THANK YOU FOR THESE THREE MINUTES" (mono, 24, muted, letter spacing
    .35, centre, y 960; beat 4)
- Beats:
  1. (3.2 s, hold 2.8) Black; the chyron's hand stops with a last tick; the
     line fades in. Sound: one `tick` (gain .35) when the hand stops, then
     absolute silence. Notes: "And then there is nothing left to happen.
     When nothing changes any more, time has nothing left to measure."
  2. (3.8 s, hold 2.6) A heartbeat at 0.4 s; the spark catches at 0.7 s and
     the flame blooms; "The universe has forever." rises at 2.0 s (`rise`,
     by word, stagger .5). Sound: `thud` (gain .45) at 0.4 s, `air` (gain
     .2, dur 2) at 0.7 s. Notes: "The universe has all the time there is.
     Trillions upon trillions of years."
  3. (2.8 s, hold 3.0) "You have now." focuses in (`focus`, by char,
     stagger .4); the chyron returns: "NOW". Sound: `chime` (gain .45,
     degree 0) at 0.4 s. Notes: "You have something rarer. You have now: a
     few heartbeats in the very last instant of a very long day."
  4. (2.2 s, hold 3.6) The thank-you line fades in; the flame keeps
     breathing. Sound: `bell` (gain .4, degree 0) at 0.3 s. Notes: "Thank
     you for spending these three minutes of it here."
