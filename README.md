# x-board

[中文说明](README.zh-CN.md)

Turn an X/Twitter feed into a clean, browsable static HTML daily board — built as a zero-dependency Agent Skill + query builder + static renderer.

![x-board preview](assets/preview-en.png)

## What it does (and leaves to you)

`x-board` owns only the **X-to-board workflow**, with pluggable methods instead of locking you into one tool or niche:

1. **Optional follow discovery**: curate seed accounts or an X List using [XActions](https://github.com/nirholas/XActions) (candidate list first, confirm before following).
2. **Pluggable collection & domain presets**: pick whichever retrieval method fits your setup — **Grok / AI search**, **XActions** (`from:` / `list:` / `SearchTimeline`), **Browser automation** ([Ego Browser](https://github.com/citrolabs/ego-lite), Playwright, Chrome DevTools MCP, Puppeteer), or **Official X API / RSS** — paired with 4 general domain presets (`product`, `research`, `markets`, `community`) or custom rounds compiled by `scripts/build-queries.mjs`.
3. **Exact capture & static board renderer**:
   - Native-language posts render as a clean **single screenshot** (no duplicate cards).
   - Foreign-language posts render side-by-side (**translated left, untouched original right**).
   - `scripts/render.mjs` rejects identical `image` / `translated_image` files, builds self-contained base64 day pages, and maintains an `index.html` date switcher.

It intentionally leaves **orchestration, model routing, scheduling, and hosting** to you and your existing agent setup.

## Requirements

- **Query builder, renderer & tests**: Node.js 20+ (zero `npm install`, standard library only)
- **Optional pipeline tools** (bring your own):
  - Step 1 (optional): [XActions](https://github.com/nirholas/XActions) (Apache-2.0) for follow-graph discovery
  - Step 2 (pick 1): Grok / AI search, XActions, a browser tool ([Ego Browser](https://github.com/citrolabs/ego-lite), Playwright, Chrome DevTools MCP, Puppeteer), or X API v2 / RSS
  - Step 3: Any browser automation tool for screenshot capture & in-place translation (or `translation` text fallback)

## Quick start (offline tools)

```sh
git clone https://github.com/SeanYuanWSY/x-board.git
cd x-board

# 1. Generate 4-angle X advanced search queries & URLs from a generic research config
node scripts/build-queries.mjs examples/topic-config.example.json

# 2. Render the offline synthetic demo board
node scripts/render.mjs examples/demo-day.json --out ./demo-site
```

Open `./demo-site/index.html` in any browser to inspect the generated board (synthetic demo posts).

## Use as an Agent Skill

**Option 1 — One-line install (Skills CLI)**

```sh
npx skills add SeanYuanWSY/x-board
```

**Option 2 — Git clone**

```sh
git clone https://github.com/SeanYuanWSY/x-board.git ~/.agents/skills/x-board
```

### Starter prompts (copy & send to your Agent)

- **Browser mode (`research` preset):** `"Use x-board in browser mode with the research preset on Rust and SQLite to build today's board."`
- **XActions mode (`product` preset):** `"Use x-board with XActions and the product preset to collect today's updates on AI coding editors and render ./site."`
- **Grok / custom angles:** `"Use x-board with Grok across 4 custom rounds for semiconductor packaging and build an English daily board."`

## Optional upstream tools (bring your own, copy-paste setup)

`x-board` stays zero-dependency on purpose and does not bundle scraping/browser packages. Install only the lane you choose:

- **Follow discovery & operator search ([XActions](https://github.com/nirholas/XActions), Apache-2.0)**:
  ```sh
  npx xactions profile <handle>          # zero-install quick check
  npx xactions login                     # unlock search & follower inspection
  npx xactions search "<query>" --limit 50
  ```
- **Browser capture with existing logins ([Ego Browser](https://github.com/citrolabs/ego-lite), MIT)**:
  ```sh
  npx skills add citrolabs/ego-lite      # or download the app at https://lite.ego.app/
  ```
- **Headless / Playwright MCP**:
  ```sh
  npx @playwright/mcp@latest
  ```

## Workflow references

- Skill entry point: [SKILL.md](SKILL.md)
- Step 1 — Follow discovery: [references/follow-discovery.md](references/follow-discovery.md)
- Step 2a — Collection presets (Grok / XActions / Browser / API): [references/collection-presets.md](references/collection-presets.md)
- Step 2b — Domain presets & prompt skeletons: [references/topic-presets.md](references/topic-presets.md)
- Step 3 — Browser capture & DOM translation: [references/capture-and-translate.md](references/capture-and-translate.md)
- Tool help: `node scripts/build-queries.mjs --help` and `node scripts/render.mjs --help`

## Development & tests

```sh
node --test test/render.test.mjs test/build-queries.test.mjs
```

All unit tests run completely offline using synthetic fixture PNGs under `examples/assets/`.

## Compatibility and limitations

- Requires Node.js 20+ (`node:test`, ESM).
- External tools ([XActions](https://github.com/nirholas/XActions) Apache-2.0, [Ego Browser](https://github.com/citrolabs/ego-lite), Playwright, Grok, X API) are not bundled — follow each project's own license and X platform terms when running them.
- X/Twitter DOM selectors can change; [references/capture-and-translate.md](references/capture-and-translate.md) documents the current `[data-testid="tweetText"], div[dir="auto"][lang]` fallback.
- Browser capture relies on your own browser environment being able to load `x.com` URLs without triggering login/rate limits.

## License

[MIT](LICENSE)
