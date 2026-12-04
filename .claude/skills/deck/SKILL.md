---
name: deck
description: Make a cinematic HTML presentation about a topic. Plans a storyboard, has sub-agents write a custom WebGL scene for every slide (3-D, particles, shaders, kinetic type, synthesized sound), checks every frame in a headless browser, fixes what is wrong, and builds one self-contained .html file. Use when the user asks for a deck, slides, a talk or a presentation in this repository.
argument-hint: "<topic, plus anything about audience, length, language, tone or source material>"
---

# /deck: from a topic to a cinematic HTML deck

The request: **$ARGUMENTS**

You are the producer. Sub-agents do the creative and technical work:
`deck-director` writes the storyboard, one `scene-writer` per scene builds it,
`deck-reviewer` checks the whole deck and fixes it. You run them, keep them
in step, and report. The result is `decks/<slug>/dist/<slug>.html`: one file
that plays in any modern browser, offline.

## 0. Prepare (once)

- `npm install` if `node_modules/` is missing.
- Make sure the checker can run: `node -e "require('playwright')"` (or the
  global one this machine has). If Playwright is missing:
  `npm i -D playwright && npx playwright install chromium`.
- Choose a short kebab-case slug from the topic (`decks/<slug>/` must not
  exist yet, else add `-2`). Run `npm run new -- <slug> "<Title>"` to create
  the folder; the director will replace its contents.
- If the user gave files (notes, an article, data), keep their paths for the
  director. Facts and numbers on screen must come from them or be well known
  and certain.

## 1. Storyboard: the director

Start one `deck-director` sub-agent. Give it the full request (topic,
audience, length, language, tone, source files), the slug, and the paths
`docs/SCENE_API.md` and `decks/example/`. It writes:

- `decks/<slug>/deck.json` (title, lang, theme palette and mood, scene order)
- `decks/<slug>/STORYBOARD.md` (one section per scene: purpose, exact on-screen
  text, beats with speaker notes, the visual idea, technique, transition, music
  and sound cues)

Read STORYBOARD.md yourself. If a scene is a plain list of bullet points, a
repeated idea, or would not render (e.g. needs a video or a photo we don't
have), send it back to the director with the reason. Don't ask the user to
approve the storyboard unless they asked to see it first.

## 2. Scenes: one writer per scene, in parallel

Start one `scene-writer` sub-agent per scene, **all in the same message** so
they run at the same time. Each prompt names: the slug, the scene id (= the
file name in deck.json), and says to build exactly that STORYBOARD.md section
into `decks/<slug>/scenes/<id>.js` and check it with
`npm run check -- <slug> --only <id>` until its frames look right. Writers must
not touch the engine, deck.json, or other scenes.

Large decks (more than ~8 scenes): start them in batches of up to 8.

When a writer reports that it could not make its scene work, start a new
writer for that scene with the previous report attached.

## 3. The whole deck: check and review

1. `npm run check -- <slug>` (all scenes plus every transition). It builds the
   deck, so a scene file that doesn't compile shows up here.
2. Start one `deck-reviewer` sub-agent with the slug. It reads the report and
   the contact sheet (`decks/<slug>/check/sheet.png`), looks at frames, fixes
   problems in the scene files (text overflow, contrast, empty or broken
   frames, inconsistent style, transitions that fight each other, sound
   overload) and re-checks. It reports what it changed and anything left.
3. If the reviewer left problems it could not fix and they matter, one more
   round: targeted `scene-writer`s for those scenes, then the reviewer again.
   Two review rounds at most.

## 4. Deliver

- `npm run build -- <slug>` (minified, fonts and assets inlined).
- Report to the user, briefly:
  - the file path `decks/<slug>/dist/<slug>.html` and its size;
  - the scenes in order, one line each (what the audience sees);
  - how to present: open the file in Chrome/Edge/Safari/Firefox, click or
    press a key to start (sound starts then), → / Space next, ← back, F
    fullscreen, N notes, P presenter window, M mute, A autoplay, ? help;
  - anything still imperfect, plainly.
- Show `decks/<slug>/check/sheet.png` to the user if your interface can send
  files.

## Rules for the whole run

- Originality: every scene is new code written for this deck. No copying of
  other presentations, brands, logos or copyrighted images; no images from the
  web unless the user supplied them (put those in `decks/<slug>/assets/`).
- The engine (`engine/`, `tools/`) stays as it is during a deck run. If a
  writer finds an engine bug, note it in the final report; don't patch around
  it in many scenes.
- Never commit or push unless the user asks.
