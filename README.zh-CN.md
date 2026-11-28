# x-board

[English](README.md)

把 X/Twitter 信息流沉淀成可按天翻看的极简静态 HTML 看板——零依赖 Agent Skill + 本地渲染脚本。

![x-board 预览](assets/preview.png)

## 它做什么（以及故意不管什么）

`x-board` 只管「把 X 变成日更看板」这 3 件事：
1. **关注冷启动与衍生（可选）**：借助开源工具 [XActions](https://github.com/nirholas/XActions) 从种子账号顺藤摸瓜扩圈（先出名单由人确认，不盲目自动关注）。
2. **多轮搜推提示词模板**：给 Grok（或任意 X 搜索入口）的分维度 4 轮搜索提示词，收齐 12–16 条原帖且不篡改原意。
3. **精准抓图与静态看板渲染**：
   - 本语种原帖（如中文原帖）只展示 **单张原帖截图**，绝不重复贴图。
   - 外文原帖展示 **左中文译图 + 右未改动原图**（在原帖页面 DOM 内仅替换正文）。
   - `scripts/render.mjs` 自动拦截「译图与原图相同」的错误，生成内嵌 base64 的单页 HTML，并维护带日期下拉切换的 `index.html`。

**外层编排（用什么模型、如何省额度、定时任务、托管方式）全部交还给用户自己的工作流**，仓库不引入任何宿主锁定或多余依赖。

## 运行要求

- **渲染与测试**：Node.js 20+（零第三方包，无需 `npm install`）
- **可选流水线工具**（复用你手头现有的）：
  - 第 1 步（可选）：[XActions](https://github.com/nirholas/XActions)
  - 第 2 步：Grok 或任意支持搜 X 的入口
  - 第 3 步：任意浏览器自动化工具（Playwright、Chrome DevTools MCP、Puppeteer 等）

## 快速体验（离线示例）

```sh
git clone https://github.com/SeanYuanWSY/x-board.git
cd x-board
node scripts/render.mjs examples/demo-day.json --out ./demo-site
```

用浏览器打开 `./demo-site/index.html` 即可查看离线合成示例看板。

## 作为 Agent Skill 使用

把本仓库复制或软链接到你的 Agent Skill 目录（例如 `~/.agents/skills/x-board`），让 Agent 按 [SKILL.md](SKILL.md) 执行即可。

## 流程文档

- Skill 入口：[SKILL.md](SKILL.md)
- 第 1 步 · 关注衍生：[references/follow-discovery.md](references/follow-discovery.md)
- 第 2 步 · 多轮搜推模板：[references/grok-search-prompt.md](references/grok-search-prompt.md)
- 第 3 步 · 浏览器抓图与译图：[references/capture-and-translate.md](references/capture-and-translate.md)
- 渲染命令帮助：`node scripts/render.mjs --help`

## 测试

```sh
node --test test/render.test.mjs
```

所有测试完全离线运行，使用 `examples/assets/` 下的合成示例图片。

## 兼容与边界

- 依赖 Node.js 20+。
- X 页面 DOM 结构可能随平台更新变化，当前内置 `[data-testid="tweetText"], div[dir="auto"][lang]` 兜底选择器。
- 抓图环节需你的浏览器环境能正常打开公开 `x.com` 帖子页面。

## 许可证

[MIT](LICENSE)
