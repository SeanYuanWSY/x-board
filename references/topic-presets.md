# Topic & Domain Presets (Step 2 — Angles & Query Config)

Searching with 1 broad query misses grassroots bug reports, benchmarks, and critiques. Splitting collection into **4 distinct angles** keeps official news from drowning out real-world signal across any subject.

## Built-in domain presets

`scripts/build-queries.mjs` ships 4 general-purpose presets. Each maps your `topics`, `accounts`, or `listId` into 4 tailored search rounds:

| Preset ID | Domain fit | 4 built-in rounds |
| --- | --- | --- |
| `product` | Software tools, AI models, apps, hardware | `official` (top) · `pricing` (live) · `hands-on` (live) · `workflows` (top) |
| `research` | Papers, ML/systems engineering, open-source labs | `papers` (top, links) · `oss` (top, links) · `breakdowns` (top) · `critiques` (live) |
| `markets` | Industry news, public companies, macro/sector trends | `official` (top) · `metrics` (top) · `analysis` (top) · `risks` (live) |
| `community` | Creators, design, indie builders, hobby communities | `voices` (top) · `threads` (top) · `guides` (top) · `debates` (live) |

Run any preset without writing JSON (`--lang` localizes built-in angle terms for `en`/`zh`, and omits English preset terms for other languages — define custom `rounds` below if you want localized angle terms in another language):

```sh
node "<skill-dir>/scripts/build-queries.mjs" \
  --preset research \
  --topics "distributed systems,database internals" \
  --since 2026-11-27 --until 2026-11-28 --min-likes 20
```

## Custom rounds for any domain (JSON config)

When none of the 4 presets fits (e.g., motorsports, architecture, biotech, local policy), pass explicit `rounds` in JSON:

```json
{
  "since": "2026-11-27",
  "until": "2026-11-28",
  "minLikes": 15,
  "exclude": ["retweets"],
  "rounds": [
    { "id": "teams", "name": "Official Teams", "tab": "top", "from": ["demo_org_a", "demo_org_b"] },
    { "id": "telemetry", "name": "Telemetry & Data", "tab": "top", "keywords": ["wind tunnel", "lap time"], "include": ["images"] },
    { "id": "paddock", "name": "Trackside Reports", "tab": "live", "keywords": "paddock update" }
  ]
}
```

See [../examples/topic-config.example.json](../examples/topic-config.example.json) and `node "<skill-dir>/scripts/build-queries.mjs" --help` for all supported operators (`from:`, `list:`, `since:`, `until:`, `min_faves:`, `lang:`, `filter:`, `-filter:`).

---

## Multi-round prompt skeletons (for Grok / AI search)

Replace `<DATE>`, `<TOPICS>`, `<SEED_ACCOUNTS>`, `<ROUND_1..4>`, and `<EXCLUDE>` according to your chosen preset above:

### English template

```text
Search X/Twitter for posts from <DATE> (or the past 24 hours) across 4 separate search rounds so results are not biased toward one angle:

Round 1 — <ROUND_1> (e.g. Official releases from <SEED_ACCOUNTS> on <TOPICS>)
Round 2 — <ROUND_2> (e.g. Quantitative updates, data, or plan/price changes on <TOPICS>)
Round 3 — <ROUND_3> (e.g. Hands-on usage, measurements, or engineering breakdowns on <TOPICS>)
Round 4 — <ROUND_4> (e.g. Workflows, critiques, or community debates on <TOPICS>)

Rules:
- Collect 14 to 18 candidate posts total (target 12 to 16 on the final board). Do not stop after 2–3 highlights.
- Keep both official announcements and unverified practitioner reports. Do not fact-check or rewrite user wording.
- Exclude: <EXCLUDE> (e.g. spam, engagement bait, account sellers, NSFW).
- Return ONLY structured items with:
  1. exact URL: https://x.com/<handle>/status/<statusId>
  2. author handle
  3. post time
  4. language code (zh / en / ja / other)
  5. assigned round name
  6. one-line neutral summary
```

### 中文模板

```text
请分 4 轮搜索 <DATE>（或过去 24 小时内）的 X/Twitter 原帖，避免单次搜索漏掉长尾真实信息：

第 1 轮 — <ROUND_1>（如 <SEED_ACCOUNTS> 或核心机构围绕 <TOPICS> 的官方动态）
第 2 轮 — <ROUND_2>（如 <TOPICS> 相关数据指标、价格方案或重要变更）
第 3 轮 — <ROUND_3>（如 <TOPICS> 一手实测、论文开源或工程拆解）
第 4 轮 — <ROUND_4>（如 <TOPICS> 实用工作流、社区讨论或争议反馈）

要求：
- 合计给出 14 到 18 条候选原帖（最终看板保留 12 到 16 条），不要只挑 2–3 条热门就停。
- 官方帖和普通用户实测都要；未经核实的一手反馈照收，不替用户下结论或改写原意。
- 排除：<EXCLUDE>（例如纯广告、刷屏引流、卖号、成人内容）。
- 每条严格输出：精确链接（https://x.com/<handle>/status/<statusId>）、作者、时间、语言（zh/en/ja/other）、所属分组、一句话客观摘要。
```
