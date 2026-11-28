---
name: x-board
description: >-
  Turn an X/Twitter feed into a clean, browsable static HTML daily board:
  optional follow-graph expansion via XActions, pluggable collection presets
  (Grok, XActions, browser automation such as Ego Browser/Playwright/CDP, or X
  API/RSS) with multi-angle domain presets and an X query builder, exact post
  screenshot capture, and a zero-dependency Node.js renderer.
license: MIT
metadata:
  version: "0.1.0"
---

# x-board

Turn an X/Twitter feed into a static daily HTML board without rewriting posts.

**Boundary**: This skill owns only the 3-step X-to-board workflow. Model choice, orchestration, scheduling, and hosting belong to the user and host environment.

## Workflow

### 1. Follow discovery (optional)
When expanding or auditing who to follow, read [references/follow-discovery.md](references/follow-discovery.md). Reuse [XActions](https://github.com/nirholas/XActions) (or any X reader) to inspect existing follows and find adjacent accounts. Always output a candidate list for user review before running any follow mutation; save curated handles to an X List (`listId`) or seed list.

### 2. Pluggable post collection
Pick **one** retrieval channel from [references/collection-presets.md](references/collection-presets.md) and **one** domain preset (`product`, `research`, `markets`, `community`, or custom rounds) from [references/topic-presets.md](references/topic-presets.md):
- **Grok / AI Search**: run the 4-round prompt skeletons from `references/topic-presets.md`.
- **XActions / Browser Automation** (Ego Browser, Playwright, Chrome DevTools MCP, Puppeteer) / **X API & RSS**: compile structured queries or clickable X search URLs with `node "<skill-dir>/scripts/build-queries.mjs" <config.json>` (or `--preset <name> --topics "..."`), browse/fetch across all 4 angles, and deduplicate by `statusId`.
- Output **12–16** candidate items (`https://x.com/<user>/status/<id>`, author, timestamp, language, group, one-line neutral summary).

### 3. Capture, translate, and render
Read [references/capture-and-translate.md](references/capture-and-translate.md) and capture each post using any available browser tool:
- **Native-language posts** (matching the board's target language, e.g. Chinese for `lang: "zh"`): capture **1** screenshot (`image` only; omit `translated_image`).
- **Foreign-language posts**: capture **2** screenshots of the exact tweet: untouched original (`image`) and DOM-translated (`translated_image`, replacing only tweet text nodes while keeping author, timestamp, media, and counts intact).
- **Exact targeting**: match `<article>` by `statusId` (never fall back to the first article on a reply thread).

Write a day JSON manifest (see `examples/demo-day.json` or `node "<skill-dir>/scripts/render.mjs" --help`, where `<skill-dir>` is the folder containing this `SKILL.md`):

- Required: `date` (`"YYYY-MM-DD"` or `"YYYY-MM-DD-tag"`), non-empty `groups` with `posts[]` (`link`, `image`).
- Optional top-level: `lang` (`"zh"` default or `"en"`), `label`, `title`, `subtitle`, `lead`, `notes`.
- Optional per-post: `translated_image`, `translation` (text fallback when no translated image), `alt`.
- Relative `image` / `translated_image` paths resolve relative to the JSON manifest's directory (or CWD when reading `-` from stdin).

```json
{
  "date": "2026-11-28",
  "label": "Nov 28",
  "title": "X Daily Board · 2026-11-28",
  "lang": "en",
  "groups": [
    {
      "name": "Official",
      "meta": "Releases",
      "posts": [
        { "link": "https://x.com/user/status/1", "image": "en.png", "alt": "Native post" },
        { "link": "https://x.com/user/status/2", "image": "jp.png", "translated_image": "jp-en.png", "alt": "Translated post" }
      ]
    }
  ],
  "notes": ["Native originals show 1 screenshot; foreign posts show translated left and original right."]
}
```

Render into the static site directory (repeat each day to grow the dropdown archive):

```sh
node "<skill-dir>/scripts/render.mjs" <day.json> --out <site-dir>
```

## Non-negotiable rules
- Never rewrite, fabricate, or editorialize original post screenshots.
- Never copy the original screenshot into `translated_image` for a native-language post — `render.mjs` rejects identical image bytes.
- Never run fact-checking unless the user explicitly asks; keep disclaimers in `notes`.

## Verification
1. Inspect the board visually (desktop and ~390px mobile). Note: `index.html` loads `days/<date>.html` inside an `<iframe>` (cross-document DOM checks are blocked under `file://`), so automated image/lightbox checks should open `<site-dir>/days/<date>.html` directly or serve `<site-dir>` over local HTTP.
2. After tool changes, run `node --test test/render.test.mjs test/build-queries.test.mjs`.
