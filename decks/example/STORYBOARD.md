# One Percent: storyboard

- Audience: a general audience at a short evening talk (5 minutes).
- The one sentence: small improvements, repeated, become enormous.
- Arc: quiet promise → the surprise of compounding → what it means for who you
  are → a personal question to take home.
- Visual language: a dark, warm stage (`bg` near-black, `accent` amber light,
  `accent2` cool blue for the opposite direction). Titles in Newsreader
  (display), labels in Geist Mono with wide letter spacing. Light behaves like
  light: it blooms, it is low and warm. Cameras drift slightly, never still.
- Length: 4 scenes, 10 beats, about 25 s of animation.

## 1. title: One percent
- Purpose: set the tone; promise a simple idea.
- Transition in: black (deck start).
- Music: warm. Ambience: drone, rising with the light.
- Visual idea: darkness with drifting haze; a soft diagonal beam of amber light
  opens across it. The title pulls into focus out of a blur, letter by letter.
  A thin line draws under it, then the italic subtitle rises.
- Technique: one full-screen shader (fbm haze + beam), text with `focus` and
  `rise` styles, a plane mesh for the line.
- On-screen text:
  - "A TALK ABOUT SMALL THINGS" (mono, 24, muted, above the title)
  - "One percent" (display, 210, centre)
  - "better, every single day" (display italic, 64, accent, below the line)
- Beats:
  1. (2.6 s) Beam opens, kicker fades in, title focuses. Notes: "This talk is about the smallest unit of progress there is."
  2. (1.6 s) Line draws, subtitle rises. Sound: chime. Notes: "One percent better, every day. That is the whole idea."

## 2. compound: Compounding, one day at a time
- Purpose: make compounding felt, not explained.
- Transition in: zoom (1.1 s): we rush into the data.
- Music: bright. Ambience: wind, peaking mid-dolly.
- Visual idea: a year as 365 thin bars on a dark floor, height 1.01^day. We
  start close on the first month: a flat wall, nothing happening. Then the
  camera pulls back on a log scale while the year fills in and the curve
  explodes upward, brightest at the end. Finally a second, blue row in front
  shows 0.99^day sinking to almost nothing.
- Technique: two InstancedMesh rows (365 boxes each), lit (hemisphere + key +
  rim), MSAA HDR target, post with bloom. Camera rig orbit with `logLerp`
  distance. Labels projected from the bar tips with `view.project`.
- On-screen text:
  - "Compounding, one day at a time" (display, 58, top left)
  - "DAY" / counter, "TIMES BETTER" / multiplier (mono, top left under heading)
  - "1.01^365 ≈ 37.8" (display, accent, at the top of the last bar)
  - "0.99^365 ≈ 0.03" (display, accent2, at the end of the blue row)
- Beats:
  1. (2.0 s) First 30 bars grow; counter to 30, 1.35×. Notes: "Day one to day thirty. Improving by one percent a day looks like nothing at all."
  2. (3.2 s) Log dolly out, the year fills in, counter runs to 365, 37.8×. Sound: riser, then impact at the top. Notes: "Keep going for a year and it is 37 times better."
  3. (1.8 s) Blue row sinks; camera swings to see both. Sound: drop. Notes: "And one percent worse a day? You end the year at 3 percent."

## 3. votes: Every action is a vote
- Purpose: move from numbers to identity.
- Transition in: burn (1.7 s): the chart burns away.
- Music: dream. Ambience: drone.
- Visual idea: 40,000 points of dust drift in a wide cloud. On the beat they
  fly, one by one in a cascade, along arcs into a single shape: a glowing
  sphere with a tilted ring, like a small planet: a self. Last beat: a few
  blue points (the minority votes) drift outside; the shape holds anyway.
- Technique: THREE.Points with a custom shader (per-point delay, arc path,
  soft additive discs), HDR + bloom, slow orbit.
- On-screen text:
  - "Every action is a vote" (display, 76, bottom centre)
  - "for the person you are becoming." (display italic, 50, accent, under it)
  - "Not unanimous. Just a majority." (mono, 24, muted, top centre, typed)
- Beats:
  1. (1.6 s) Dust drifts; first line appears. Notes: "Every single thing you do is a small, almost meaningless action on its own."
  2. (3.4 s) The cascade; the shape forms; second line rises. Sound: sparkle, bell. Notes: "But each one is a vote for who you are becoming."
  3. (1.4 s) Minority drifts out; mono line types. Sound: typing. Notes: "You do not need a unanimous vote. You need a majority."

## 4. tomorrow: The question
- Purpose: hand the idea to each person.
- Transition in: ripple (1.6 s): calm water.
- Music: warm. Ambience: water.
- Visual idea: a sea at first light, drawn in one shader. The sun rises with
  the beats; its glitter path runs toward us. The question types itself out
  with a blinking caret. At the end, "THANK YOU" under it.
- Technique: full-screen HDR shader (sky gradient, sun, fbm ripples, glints),
  post with bloom; text `type` style; caret as a quad following the last glyph.
- On-screen text:
  - "What will you do" (display, 96)
  - "one percent better tomorrow?" (display italic, 96)
  - "THANK YOU" (mono, 26, wide spacing)
- Beats:
  1. (2.4 s) Dawn; first line types. Notes: "So here is my question for you."
  2. (2.0 s) Sun clears the horizon; second line types. Notes: "Pick one thing. Make it one percent better. Tomorrow."
  3. (1.5 s) Caret fades, "THANK YOU". Sound: bell. Notes: "Thank you."
