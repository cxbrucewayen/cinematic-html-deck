# cinematic-html-deck

Presentations as single HTML files: every slide is a real-time WebGL scene
(three.js) with per-letter text animation, transitions and synthesized sound.

- Make a deck: the `/deck` skill (`.claude/skills/deck/SKILL.md`). It runs the
  sub-agents in `.claude/agents/`: `deck-director` (storyboard),
  `scene-writer` (one per scene, in parallel), `deck-reviewer`.
- Scene contract: `docs/SCENE_API.md`. Engine internals: `docs/ENGINE.md`.
- Reference deck: `decks/example/` (STORYBOARD.md + 4 scenes).

Commands:
- `npm run new -- <slug> "Title"`: scaffold `decks/<slug>/`
- `npm run check -- <slug> [--only <scene>] [--aspect 4:3]`: headless screenshots + report in `decks/<slug>/check/`
- `npm run dev -- <slug>`: live preview at http://localhost:5173
- `npm run build -- <slug>`: `decks/<slug>/dist/<slug>.html`
- `npm run sounds`: every synthesized sound as WAV in `sounds-preview/`
- `npm run gallery -- example light-years`: rebuild the published decks in `docs/` (GitHub Pages)

Rules: there is no PPTX or image export: the HTML file is the product. Scenes
draw everything procedurally (no images unless the user supplies them). Keep
the engine free of deck-specific code. `dist/` and `check/` are build output
(gitignored).
