# x-board

[English](README.md)

把 X/Twitter 信息流沉淀成可按天翻看的极简静态 HTML 看板——零依赖 Agent Skill + X 搜索构造器 + 本地渲染脚本。

![x-board 预览](assets/preview.png)

## 它做什么（以及故意不管什么）

`x-board` 只管「把 X 变成日更看板」这 3 件事，同时把上游收集方式做成**可插拔预设**，不绑死单一工具或单一题材：

1. **关注冷启动与衍生（可选）**：借助开源工具 [XActions](https://github.com/nirholas/XActions) 从种子账号扩圈或沉淀为独立 X List（先出名单由人确认，不盲目自动关注）。
2. **多途径采集预设 + 通用题材模板**：按你手头现有工具任选 1 路——**Grok / AI 搜推**、**XActions**（高级检索 / GraphQL）、**浏览器自动化**（[Ego Browser](https://github.com/citrolabs/ego-lite)、Playwright、Chrome DevTools MCP、Puppeteer 等）或 **官方 X API / RSS**，搭配 4 套通用领域预设（`product` / `research` / `markets` / `community`）或自定义轮次，由 `scripts/build-queries.mjs` 统一编译成标准 X 高级检索式与 URL。
3. **精准抓图与静态看板渲染**：
   - 本语种原帖（如中文原帖）只展示 **单张原帖截图**，绝不重复贴图。
   - 外文原帖展示 **左中文译图 + 右未改动原图**（在原帖页面 DOM 内仅替换正文）。
   - `scripts/render.mjs` 自动拦截「译图与原图相同」的错误，生成内嵌 base64 的单页 HTML，并维护带日期下拉切换的 `index.html`。

**外层编排（用什么模型、如何省额度、定时任务、托管方式）全部交还给用户自己的工作流**，仓库不引入任何宿主锁定或多余依赖。

## 运行要求

- **检索生成、看板渲染与测试**：Node.js 20+（零第三方包，无需 `npm install`）
- **可选流水线工具**（自备并用现有工具）：
  - 第 1 步（可选）：[XActions](https://github.com/nirholas/XActions)（Apache-2.0）
  - 第 2 步（4 选 1）：Grok / AI 搜推、XActions、浏览器工具（[Ego Browser](https://github.com/citrolabs/ego-lite) / Playwright / Chrome DevTools MCP / Puppeteer），或官方 X API v2 / RSS
  - 第 3 步：任意浏览器自动化工具完成原帖截图与原位译图（也支持纯文本 `translation` 字段回退）

## 快速体验（离线工具）

```sh
git clone https://github.com/SeanYuanWSY/x-board.git
cd x-board

# 1. 根据通用主题配置生成 4 轮 X 高级检索式与搜索链接
node scripts/build-queries.mjs examples/topic-config.example.json

# 2. 渲染离线合成示例看板
node scripts/render.mjs examples/demo-day.json --out ./demo-site
```

用浏览器打开 `./demo-site/index.html` 即可查看离线合成示例看板。

## 作为 Agent Skill 使用

把本仓库复制或软链接到你的 Agent Skill 目录（例如 `~/.agents/skills/x-board`），让 Agent 按 [SKILL.md](SKILL.md) 选择你的采集途径、领域预设、主题和目标语言即可。

## 流程文档

- Skill 入口：[SKILL.md](SKILL.md)
- 第 1 步 · 关注衍生：[references/follow-discovery.md](references/follow-discovery.md)
- 第 2a 步 · 采集途径预设（Grok / XActions / 浏览器 / API）：[references/collection-presets.md](references/collection-presets.md)
- 第 2b 步 · 通用领域预设与多轮模板：[references/topic-presets.md](references/topic-presets.md)
- 第 3 步 · 浏览器抓图与原位译图：[references/capture-and-translate.md](references/capture-and-translate.md)
- 工具帮助：`node scripts/build-queries.mjs --help` 与 `node scripts/render.mjs --help`

## 测试

```sh
node --test test/render.test.mjs test/build-queries.test.mjs
```

所有测试完全离线运行，使用 `examples/assets/` 下的合成示例图片与本地配置。

## 兼容与边界

- 依赖 Node.js 20+。
- 外链上游工具（如 Apache-2.0 协议的 [XActions](https://github.com/nirholas/XActions)、[Ego Browser](https://github.com/citrolabs/ego-lite)、Playwright 等）未随仓打包，使用时请遵守各自开源协议及 X 平台条款。
- X 页面 DOM 结构可能随平台更新变化，当前内置 `[data-testid="tweetText"], div[dir="auto"][lang]` 兜底选择器。
- 抓图环节需你的浏览器环境能正常打开 `x.com` 帖子页面。

## 许可证

[MIT](LICENSE)
