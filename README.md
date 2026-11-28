# x-board

[中文说明](README.zh-CN.md)

Turn an X/Twitter feed into a clean, browsable static HTML daily board — built as a zero-dependency Agent Skill + renderer.

![x-board preview](assets/preview.png)

## What it does (and leaves to you)

`x-board` owns only the **X-to-board workflow**:
1. **Optional follow discovery**: curate and expand your account pool using [XActions](https://github.com/nirholas/XActions) (candidate list first, confirm before following).
2. **Multi-round search prompts**: customizable 4-round prompts for Grok (or any X search tool) to gather 12–16 raw posts without editorializing.
3. **Exact capture & static board renderer**:
   - Native-language posts render as a clean **single screenshot** (no duplicate cards).
   - Foreign-language posts render side-by-side (**translated left, untouched original right**).
   - `scripts/render.mjs` rejects identical `image` / `translated_image` files, builds self-contained base64 day pages, and maintains an `index.html` date switcher.

It intentionally leaves **orchestration, model routing, scheduling, and hosting** to you and your existing agent setup.

## Requirements

- **Renderer & tests**: Node.js 20+ (zero `npm install`, standard library only)
- **Optional pipeline tools** (bring your own):
  - Step 1 (optional): [XActions](https://github.com/nirholas/XActions) for follow-graph discovery
  - Step 2: Grok or any X/Twitter search tool
  - Step 3: Any browser automation tool (Playwright, Chrome DevTools MCP, Puppeteer, etc.) for screenshot capture

## Quick start (offline demo)

```sh
git clone https://github.com/SeanYuanWSY/x-board.git
cd x-board
node scripts/render.mjs examples/demo-day.json --out ./demo-site
```

Open `./demo-site/index.html` in any browser to inspect the generated board (synthetic demo posts).

## Use as an Agent Skill

Copy or symlink this repository into your agent's skills directory (for example `~/.agents/skills/x-board`), then ask your agent to follow `SKILL.md` for your topics and target language.

## Workflow references

- Skill instructions: [SKILL.md](SKILL.md)
- Step 1 — Follow discovery: [references/follow-discovery.md](references/follow-discovery.md)
- Step 2 — Multi-round search prompt: [references/grok-search-prompt.md](references/grok-search-prompt.md)
- Step 3 — Browser capture & DOM translation: [references/capture-and-translate.md](references/capture-and-translate.md)
- Renderer CLI: `node scripts/render.mjs --help`

## Development & tests

```sh
node --test test/render.test.mjs
```

All unit tests run offline using synthetic fixture PNGs under `examples/assets/`.

## Compatibility and limitations

- Requires Node.js 20+ (`node:test`, ESM).
- X/Twitter DOM selectors can change; `references/capture-and-translate.md` documents the current `[data-testid="tweetText"], div[dir="auto"][lang]` fallback.
- Browser capture relies on your own browser environment being able to load public `x.com` status URLs without triggering login/rate limits.

## License

[MIT](LICENSE)
