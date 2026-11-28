# Multi-Round X Search Prompt Template (Step 2)

Adapt the placeholders below (`<DATE>`, `<TOPICS>`, `<SEED_ACCOUNTS>`, `<EXCLUDE>`) to your domain. Pass this to Grok (or any X search tool) to collect raw candidate posts before browser capture.

## Prompt template (English)

```text
Search X/Twitter for posts from <DATE> (or the past 24 hours) across 4 separate search rounds so results are not biased toward one query:

Round 1 — Official updates: posts from <SEED_ACCOUNTS> and official announcements about <TOPICS>.
Round 2 — Pricing & plans: user reports mentioning exact dollar/local prices, discounts, plan comparisons, or deprecations.
Round 3 — Real usage & limits: hands-on tests, quota/rate-limit measurements, model comparisons, and outage reports.
Round 4 — Workflows & tips: community tricks, tool integrations, and regional channels.

Rules:
- Collect 14 to 18 candidate posts (target 12 to 16 on the final board). Do not stop after 2–3 highlights.
- Include both official posts and unverified user reports. Do not fact-check or rewrite user wording.
- Exclude: <EXCLUDE> (e.g., spam, account sellers, pure promo ads, NSFW).
- Return ONLY structured items containing:
  1. exact URL: https://x.com/<handle>/status/<statusId>
  2. author handle
  3. post time
  4. language code (zh / en / ja / other)
  5. one-line neutral summary
```

## Prompt template (Chinese / 中文模板)

```text
请分 4 轮搜索 <DATE>（或过去 24 小时内）的 X/Twitter 原帖，避免单次搜索漏掉长尾真实反馈：

第 1 轮 — 官方动态：覆盖 <SEED_ACCOUNTS> 及 <TOPICS> 相关官方公告或关键开发者发言。
第 2 轮 — 价格与套餐：用户讨论具体金额、折扣、套餐变更或模型下线。
第 3 轮 — 额度与实测：真实使用体感、限额测试、模型对比、故障或风控反馈。
第 4 轮 — 用法与渠道：社区技巧、工具联动、地区渠道与日常工作流。

要求：
- 给出 14 到 18 条候选原帖（最终看板保留 12 到 16 条），不要只挑 2–3 条精选就停。
- 官方帖和普通用户帖都要；原帖未经核实也照收，不替用户下结论或改写原意。
- 排除：<EXCLUDE>（例如纯广告、卖号/代充、成人内容）。
- 每条严格输出：精确链接（https://x.com/<handle>/status/<statusId>）、作者、时间、语言（zh/en/ja/other）、一句话摘要。
```
