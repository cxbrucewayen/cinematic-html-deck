---
name: deck
description: Create or revise a cinematic HTML slide deck in this repository. Use for presentation requests that turn a topic, notes, or data into a storyboard and interactive WebGL scenes with motion and sound, delivered as one offline HTML file.
---

# Cinematic HTML deck

Work from the repository root. Use the Markdown bodies of the three role
briefs in `.claude/agents/` below. Ignore their Claude-specific frontmatter
and use Codex's own file, shell and image tools. No Claude installation is
needed. Perform the roles yourself unless delegation is requested and
available. Treat role-specific replies as internal handoffs, not the final
answer. Continue through delivery unless the user requested a partial task.

## Prepare

- Use the user's topic, language, audience, duration, tone and sources.
  Ask for the topic if missing. Preserve any requested review stops.
- If project dependencies are missing, run `npm ci`. For browser
  checks, install missing Playwright with `npm install --no-save playwright`
  and its Chromium with `npx playwright install chromium`. If unavailable,
  still build when possible and report which checks could not run.
- For a new talk, choose an unused kebab-case slug and run
  `npm run new -- <slug> "Title"`. For revisions, open the existing deck,
  skip scaffolding and limit changes to the requested scope, including
  during review.

## Storyboard

Follow `.claude/agents/deck-director.md`. Read `docs/SCENE_API.md`, the
reference deck in `decks/example/` and any supplied materials. Write or
update `decks/<slug>/deck.json` and `decks/<slug>/STORYBOARD.md`. Check the
scene order, exact text, notes, timing and feasibility before writing code.
Use original procedural visuals and only user-supplied external assets.

## Scenes

Follow `.claude/agents/scene-writer.md` for each new or changed scene.
For new decks, replace the scaffold title with original work. Match the scene ID in
`deck.json`, `scenes/<id>.js` and the module export. Keep deck-specific
code out of `engine/` and `tools/`.

For parallel work, give each writer one ID, the slug, the brief and the
storyboard path. Writers own separate scene files and run only isolated
checks. Wait for all writers before the full check.

Run `npm run check -- <slug> --only <id> --mid --aspect 4:3`. Inspect
the report in `decks/<slug>/check/<id>/report.md` and view its sibling `sheet.png`.
Fix broken motion, clipping, contrast or blank frames and recheck.

## Review and deliver

1. Run `npm run check -- <slug> --mid`. Follow
   `.claude/agents/deck-reviewer.md` to inspect the full `check/report.md`,
   `check/sheet.png` and individual frames, including transitions. Recheck
   after fixes. Report any unresolved issues.
2. Run `npm run build -- <slug>` **after** the last check: a full check
   writes a development build to the same output path.
3. Link `decks/<slug>/dist/<slug>.html` and the contact sheet if generated.
   Give the file size, a short scene summary, actual check results and
   playback basics (click to start, arrows to navigate, A for autoplay).
   Do not publish, commit or push unless requested.
