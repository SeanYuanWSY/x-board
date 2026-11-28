#!/usr/bin/env node
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, extname, isAbsolute, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const VERSION = "0.1.0";

const MIME_BY_EXT = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}(?:-[A-Za-z0-9]+)?$/;

const LABELS = {
  zh: {
    singleTag: "中文原帖",
    dualTransTag: "中文译图",
    dualOrigTag: "原图",
    notesTitle: "备注",
    modeBtnLight: "暗色",
    modeBtnDark: "亮色",
    openStandalone: "单独打开",
    selectAria: "选择日期",
    prevAria: "前一天",
    nextAria: "后一天",
    boardTitle: "X 每日看板",
  },
  en: {
    singleTag: "Original",
    dualTransTag: "Translated",
    dualOrigTag: "Original",
    notesTitle: "Notes",
    modeBtnLight: "Dark",
    modeBtnDark: "Light",
    openStandalone: "Open standalone",
    selectAria: "Select date",
    prevAria: "Older day",
    nextAria: "Newer day",
    boardTitle: "X Daily Board",
  },
};

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function unescAttr(str) {
  return String(str ?? "")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&");
}

function readImageAsset(imgPath, baseDir, fieldName) {
  if (typeof imgPath !== "string" || !imgPath.trim()) {
    throw new Error(`${fieldName} must be a non-empty file path`);
  }
  const abs = isAbsolute(imgPath) ? imgPath : resolve(baseDir, imgPath);
  const ext = extname(abs).toLowerCase();
  const mime = MIME_BY_EXT[ext];
  if (!mime) {
    throw new Error(
      `${fieldName} must be a png / jpg / jpeg / webp / gif file, got "${ext || abs}"`,
    );
  }
  let st;
  try {
    st = statSync(abs);
  } catch {
    st = null;
  }
  if (!st || !st.isFile()) {
    throw new Error(`${fieldName} file not found: ${abs}`);
  }
  const buf = readFileSync(abs);
  return { buf, dataUri: `data:${mime};base64,${buf.toString("base64")}`, abs };
}

function normalizeText(value, name) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") {
    throw new Error(`${name} must be a string`);
  }
  return value.trim();
}

function validateManifest(manifest, baseDir) {
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    throw new Error("Input manifest must be a JSON object");
  }
  const date = normalizeText(manifest.date, "date");
  if (!DATE_RE.test(date)) {
    throw new Error(
      `Invalid date "${date}" — expected YYYY-MM-DD (optionally YYYY-MM-DD-tag)`,
    );
  }
  const lang = manifest.lang === "en" ? "en" : "zh";
  const label = normalizeText(manifest.label, "label") || date;
  const title =
    normalizeText(manifest.title, "title") ||
    (lang === "en" ? `X Board · ${date}` : `X 每日看板 · ${date}`);
  const subtitle = normalizeText(manifest.subtitle, "subtitle");
  const lead = normalizeText(manifest.lead, "lead");

  if (!Array.isArray(manifest.groups) || manifest.groups.length === 0) {
    throw new Error("groups must be a non-empty array");
  }

  const groups = manifest.groups.map((grp, gi) => {
    if (!grp || typeof grp !== "object" || Array.isArray(grp)) {
      throw new Error(`groups[${gi}] must be an object`);
    }
    const name = normalizeText(grp.name, `groups[${gi}].name`);
    if (!name) throw new Error(`groups[${gi}].name is required`);
    const meta = normalizeText(grp.meta, `groups[${gi}].meta`);
    if (!Array.isArray(grp.posts) || grp.posts.length === 0) {
      throw new Error(`groups[${gi}].posts must be a non-empty array`);
    }
    const posts = grp.posts.map((post, pi) => {
      if (!post || typeof post !== "object" || Array.isArray(post)) {
        throw new Error(`groups[${gi}].posts[${pi}] must be an object`);
      }
      const link = normalizeText(post.link, `groups[${gi}].posts[${pi}].link`);
      if (!/^https?:\/\//i.test(link)) {
        throw new Error(
          `groups[${gi}].posts[${pi}].link must start with http:// or https://`,
        );
      }
      const orig = readImageAsset(
        post.image,
        baseDir,
        `groups[${gi}].posts[${pi}].image`,
      );
      let trans = null;
      if (post.translated_image !== undefined && post.translated_image !== null && String(post.translated_image).trim() !== "") {
        trans = readImageAsset(
          post.translated_image,
          baseDir,
          `groups[${gi}].posts[${pi}].translated_image`,
        );
        if (Buffer.compare(orig.buf, trans.buf) === 0) {
          throw new Error(
            `groups[${gi}].posts[${pi}]: translated_image is identical to image — omit translated_image for native-language posts (single-image mode), or translate the post text in DOM before capturing translated_image`,
          );
        }
      }
      const translation = normalizeText(
        post.translation,
        `groups[${gi}].posts[${pi}].translation`,
      );
      const alt =
        normalizeText(post.alt, `groups[${gi}].posts[${pi}].alt`) ||
        link.replace(/^https?:\/\/(?:www\.)?/, "");

      return { link, orig, trans, translation, alt };
    });
    return { name, meta, posts };
  });

  const notes = Array.isArray(manifest.notes)
    ? manifest.notes.map((n, ni) => normalizeText(n, `notes[${ni}]`)).filter(Boolean)
    : [];

  return { date, label, title, subtitle, lead, lang, groups, notes };
}

const DAY_CSS = `
:root {
  --bg: #f8f8f7;
  --paper: #ffffff;
  --ink: #111827;
  --ink-2: #525866;
  --ink-3: #8a92a1;
  --line: #e4e6eb;
  --line-2: #f0f1f4;
  --accent: #2563eb;
  --tag-bg: #f3f4f6;
  --radius: 10px;
  --sans: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", Roboto, sans-serif;
  --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
html[data-mode="dark"] {
  --bg: #0c0d10;
  --paper: #14161b;
  --ink: #f3f4f6;
  --ink-2: #a1a7b3;
  --ink-3: #6e7585;
  --line: #262933;
  --line-2: #1c1f27;
  --accent: #60a5fa;
  --tag-bg: #1e212a;
}
*, *::before, *::after { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  background: var(--bg);
  color: var(--ink);
  font-family: var(--sans);
  font-size: 14px;
  line-height: 1.55;
  -webkit-font-smoothing: antialiased;
}
.xb-wrap {
  max-width: 1080px;
  margin: 0 auto;
  padding: 28px 20px 56px;
}
.xb-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 20px;
}
.xb-head h1 {
  margin: 0;
  font-size: 22px;
  line-height: 1.25;
  letter-spacing: -0.01em;
}
.xb-sub {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--ink-2);
}
.xb-lead {
  margin: 10px 0 0;
  max-width: 74ch;
  color: var(--ink);
}
.xb-mode-btn {
  flex-shrink: 0;
  font: 12px/1 var(--sans);
  color: var(--ink-2);
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 7px 11px;
  cursor: pointer;
}
.xb-mode-btn:hover { color: var(--ink); border-color: var(--ink-3); }
.xb-mode-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.xb-stack { display: grid; gap: 18px; }
.xb-panel {
  background: var(--paper);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  overflow: hidden;
  min-width: 0;
}
.xb-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--line);
}
.xb-panel-title {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.xb-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 24px;
  padding: 0 7px;
  border-radius: 6px;
  background: var(--ink);
  color: var(--paper);
  font: 600 12px/1 var(--mono);
}
.xb-panel-head h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}
.xb-panel-meta {
  font: 11px/1.3 var(--mono);
  color: var(--ink-3);
  text-align: right;
}
.xb-panel-body { padding: 14px 16px 16px; }
.xb-post { margin: 0; display: grid; gap: 8px; }
.xb-post + .xb-post {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--line-2);
}
.xb-post--single { grid-template-columns: minmax(0, 1fr); }
.xb-post--single .xb-shot { max-width: 540px; }
.xb-post--dual { grid-template-columns: minmax(0, 1fr); }
.xb-post-images {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  align-items: start;
}
.xb-shot { min-width: 0; }
.xb-post--dual .xb-shot { max-width: 460px; }
.xb-tag {
  display: inline-block;
  margin-bottom: 6px;
  padding: 2px 7px;
  border-radius: 5px;
  background: var(--tag-bg);
  font: 11px/1.3 var(--mono);
  color: var(--ink-2);
}
.xb-zoom {
  display: block;
  width: 100%;
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  cursor: zoom-in;
}
.xb-zoom:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.xb-zoom img {
  display: block;
  max-width: 100%;
  height: auto;
  border: 1px solid var(--line);
  border-radius: 8px;
}
.xb-post--text {
  grid-template-columns: minmax(0, 1fr) minmax(0, 360px);
  gap: 16px;
  align-items: start;
}
.xb-post-text { min-width: 0; display: grid; gap: 8px; }
.xb-post-body { font-size: 14px; white-space: pre-wrap; }
.xb-meta { font-size: 12.5px; color: var(--ink-2); overflow-wrap: anywhere; }
.xb-meta a { color: var(--accent); text-decoration: none; }
.xb-meta a:hover { text-decoration: underline; }
.xb-notes { margin: 0; padding-left: 18px; color: var(--ink-2); }
.xb-notes li + li { margin-top: 4px; }
.xb-lightbox {
  padding: 0;
  border: 0;
  background: none;
  width: 100vw;
  height: 100vh;
  max-width: 100vw;
  max-height: 100vh;
  overflow: hidden;
}
.xb-lightbox::backdrop { background: rgba(0, 0, 0, 0.74); }
.xb-lightbox[open] { display: flex; align-items: center; justify-content: center; }
.xb-lightbox img {
  max-width: calc(100vw - 28px);
  max-height: calc(100vh - 28px);
  width: auto;
  height: auto;
  object-fit: contain;
  border-radius: 8px;
}
.xb-lightbox-close {
  position: absolute;
  top: 12px;
  right: 12px;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  border: 1px solid var(--line);
  background: var(--paper);
  color: var(--ink);
  font: 20px/1 var(--sans);
  cursor: pointer;
}
@media (max-width: 760px) {
  .xb-wrap { padding: 18px 12px 40px; }
  .xb-post-images, .xb-post--text { grid-template-columns: minmax(0, 1fr); }
  .xb-post--single .xb-shot, .xb-post--dual .xb-shot { max-width: none; }
}
`;

const DAY_JS = `(() => {
  const root = document.documentElement;
  const btn = document.querySelector('[data-xb="mode"]');
  if (btn) {
    btn.addEventListener('click', () => {
      const next = root.getAttribute('data-mode') === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-mode', next);
      btn.textContent = next === 'dark' ? btn.dataset.darkLabel : btn.dataset.lightLabel;
    });
  }
  const triggers = [...document.querySelectorAll('.xb-zoom')];
  if (!triggers.length || typeof HTMLDialogElement !== 'function') return;
  const dialog = document.createElement('dialog');
  dialog.className = 'xb-lightbox';
  dialog.setAttribute('aria-label', 'Enlarged image');
  const img = document.createElement('img');
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'xb-lightbox-close';
  closeBtn.setAttribute('aria-label', 'Close enlarged image');
  closeBtn.textContent = '×';
  dialog.append(img, closeBtn);
  document.body.append(dialog);
  let invoker = null;
  for (const trigger of triggers) {
    trigger.addEventListener('click', () => {
      const thumb = trigger.querySelector('img');
      if (!thumb) return;
      invoker = trigger;
      img.src = thumb.currentSrc || thumb.src;
      img.alt = thumb.alt;
      dialog.showModal();
      closeBtn.focus();
    });
  }
  closeBtn.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    img.removeAttribute('src');
    invoker?.focus();
    invoker = null;
  });
})();`;

function renderPostHtml(post, t) {
  const linkLabel = post.link.replace(/^https?:\/\/(?:www\.)?/, "");
  const linkTag = `<a href="${esc(post.link)}" rel="noopener noreferrer" target="_blank">${esc(linkLabel)}</a>`;
  const zoom = (uri, alt) =>
    `<button type="button" class="xb-zoom" aria-haspopup="dialog" aria-label="Enlarge image: ${esc(alt)}"><img src="${uri}" alt="${esc(alt)}" loading="lazy"></button>`;

  if (post.trans) {
    const meta = post.translation ? `${linkTag} · ${esc(post.translation)}` : linkTag;
    return `<figure class="xb-post xb-post--dual"><div class="xb-post-images"><div class="xb-shot"><span class="xb-tag">${esc(t.dualTransTag)}</span>${zoom(post.trans.dataUri, post.alt)}</div><div class="xb-shot"><span class="xb-tag">${esc(t.dualOrigTag)}</span>${zoom(post.orig.dataUri, post.alt)}</div></div><div class="xb-meta">${meta}</div></figure>`;
  }
  if (post.translation) {
    return `<figure class="xb-post xb-post--text"><div class="xb-post-text"><div class="xb-meta">${linkTag}</div><div class="xb-post-body">${esc(post.translation)}</div></div><div class="xb-shot">${zoom(post.orig.dataUri, post.alt)}</div></figure>`;
  }
  return `<figure class="xb-post xb-post--single"><div class="xb-shot"><span class="xb-tag">${esc(t.singleTag)}</span>${zoom(post.orig.dataUri, post.alt)}</div><div class="xb-meta">${linkTag}</div></figure>`;
}

export function renderDayHtml(manifest, baseDir = process.cwd()) {
  const doc = validateManifest(manifest, baseDir);
  const t = LABELS[doc.lang];
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

  const panelsHtml = doc.groups
    .map((grp, idx) => {
      const badge = letters[idx] || String(idx + 1);
      const metaHtml = grp.meta ? `<span class="xb-panel-meta">${esc(grp.meta)}</span>` : "";
      const postsHtml = grp.posts.map((p) => renderPostHtml(p, t)).join("\n");
      return `<section class="xb-panel"><header class="xb-panel-head"><div class="xb-panel-title"><span class="xb-badge">${esc(badge)}</span><h2>${esc(grp.name)}</h2></div>${metaHtml}</header><div class="xb-panel-body">${postsHtml}</div></section>`;
    })
    .join("\n");

  const notesHtml = doc.notes.length
    ? `<section class="xb-panel"><header class="xb-panel-head"><div class="xb-panel-title"><span class="xb-badge">N</span><h2>${esc(t.notesTitle)}</h2></div></header><div class="xb-panel-body"><ul class="xb-notes">${doc.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul></div></section>`
    : "";

  const html = `<!doctype html>
<html lang="${doc.lang === "en" ? "en" : "zh-CN"}" data-mode="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="x-board ${VERSION}">
<meta name="x-board-date" content="${esc(doc.date)}">
<meta name="x-board-label" content="${esc(doc.label)}">
<title>${esc(doc.title)}</title>
<style>${DAY_CSS}</style>
</head>
<body>
<main class="xb-wrap">
  <header class="xb-head">
    <div>
      <h1>${esc(doc.title)}</h1>
      ${doc.subtitle ? `<p class="xb-sub">${esc(doc.subtitle)}</p>` : ""}
      ${doc.lead ? `<p class="xb-lead">${esc(doc.lead)}</p>` : ""}
    </div>
    <button type="button" class="xb-mode-btn" data-xb="mode" data-light-label="${esc(t.modeBtnLight)}" data-dark-label="${esc(t.modeBtnDark)}">${esc(t.modeBtnLight)}</button>
  </header>
  <div class="xb-stack">
    ${panelsHtml}
    ${notesHtml}
  </div>
</main>
<script>${DAY_JS}</script>
</body>
</html>
`;

  return { html, doc };
}

export function renderIndexHtml(days, lang = "zh") {
  const t = LABELS[lang === "en" ? "en" : "zh"];
  const daysJson = JSON.stringify(days);
  return `<!doctype html>
<html lang="${lang === "en" ? "en" : "zh-CN"}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(t.boardTitle)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif; background: #f8f8f7; color: #111827; }
    header { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; padding: 10px 16px; border-bottom: 1px solid #e4e6eb; background: #ffffff; }
    h1 { font-size: 16px; font-weight: 600; margin: 0; margin-right: 4px; }
    select, button { border: 1px solid #d1d5db; background: #ffffff; color: #111827; border-radius: 8px; padding: 5px 10px; font: 13px/1.3 inherit; cursor: pointer; }
    button:disabled { opacity: 0.45; cursor: default; }
    .spacer { flex: 1; }
    .open-link { font-size: 12.5px; color: #2563eb; text-decoration: none; }
    .open-link:hover { text-decoration: underline; }
    iframe { display: block; width: 100%; height: calc(100vh - 49px); border: 0; background: #ffffff; }
  </style>
</head>
<body>
  <header>
    <h1>${esc(t.boardTitle)}</h1>
    <button id="newer" type="button" aria-label="${esc(t.nextAria)}">←</button>
    <select id="days" aria-label="${esc(t.selectAria)}"></select>
    <button id="older" type="button" aria-label="${esc(t.prevAria)}">→</button>
    <span class="spacer"></span>
    <a id="standalone" class="open-link" href="#" target="_blank" rel="noopener">${esc(t.openStandalone)}</a>
  </header>
  <iframe id="view" title="${esc(t.boardTitle)}"></iframe>
  <script>
    const days = ${daysJson};
    const select = document.getElementById("days");
    const view = document.getElementById("view");
    const newerBtn = document.getElementById("newer");
    const olderBtn = document.getElementById("older");
    const standalone = document.getElementById("standalone");
    for (const day of days) {
      const option = document.createElement("option");
      option.value = day.id;
      option.textContent = day.label;
      select.appendChild(option);
    }
    function show(id) {
      if (!days.length) return;
      const target = days.some((d) => d.id === id) ? id : days[0].id;
      const idx = days.findIndex((d) => d.id === target);
      select.value = target;
      const src = "days/" + target + ".html";
      view.src = src;
      standalone.href = src;
      newerBtn.disabled = idx <= 0;
      olderBtn.disabled = idx >= days.length - 1;
      if (location.hash.slice(1) !== target) {
        history.replaceState(null, "", "#" + target);
      }
    }
    select.addEventListener("change", () => show(select.value));
    newerBtn.addEventListener("click", () => {
      const idx = days.findIndex((d) => d.id === select.value);
      if (idx > 0) show(days[idx - 1].id);
    });
    olderBtn.addEventListener("click", () => {
      const idx = days.findIndex((d) => d.id === select.value);
      if (idx >= 0 && idx < days.length - 1) show(days[idx + 1].id);
    });
    window.addEventListener("hashchange", () => show(location.hash.slice(1)));
    show(location.hash.slice(1));
  </script>
</body>
</html>
`;
}

function scanDaysDir(daysDir) {
  if (!existsSync(daysDir)) return [];
  const entries = readdirSync(daysDir)
    .filter((f) => f.endsWith(".html"))
    .sort((a, b) => b.localeCompare(a));

  return entries.map((file) => {
    const id = file.slice(0, -5);
    const content = readFileSync(join(daysDir, file), "utf8");
    const m = content.match(/<meta\s+name="x-board-label"\s+content="([^"]*)"/i);
    const label = m ? unescAttr(m[1]) : id;
    return { id, label };
  });
}

export function buildBoard({ manifest, baseDir = process.cwd(), outDir = resolve("site") }) {
  const { html, doc } = renderDayHtml(manifest, baseDir);
  const absOut = resolve(outDir);
  const daysDir = join(absOut, "days");
  mkdirSync(daysDir, { recursive: true });

  const dayFile = join(daysDir, `${doc.date}.html`);
  writeFileSync(dayFile, html, "utf8");

  const days = scanDaysDir(daysDir);
  const indexFile = join(absOut, "index.html");
  writeFileSync(indexFile, renderIndexHtml(days, doc.lang), "utf8");

  const postCount = doc.groups.reduce((n, g) => n + g.posts.length, 0);
  return { dayFile, indexFile, date: doc.date, days, postCount };
}

function printHelp() {
  console.log(`x-board ${VERSION} — render an X/Twitter daily JSON manifest into a static HTML board

Usage:
  node scripts/render.mjs <input.json | -> [--out <site-dir>]
  node scripts/render.mjs --help
  node scripts/render.mjs --version

Options:
  --out <dir>   Output site directory (default: ./site)
  -h, --help    Show this help message
  -v, --version Print version

Manifest fields:
  date          Required. "YYYY-MM-DD" or "YYYY-MM-DD-tag" (sorted newest first)
  label         Optional day label in switcher (default: formatted date)
  title         Optional page/header title
  lang          Optional UI language: "zh" (default) | "en"
  subtitle      Optional subtitle under header title
  lead          Optional short intro paragraph above groups
  notes         Optional string[] rendered in the Notes section
  groups        Required. Non-empty [{ name, meta?, posts: [...] }]
  posts[]       Required: link, image. Optional: translated_image, translation (text fallback), alt

Image paths:
  Relative image and translated_image paths resolve relative to <input.json>'s directory
  (or the current working directory when reading JSON from stdin "-").

Minimal input JSON:
  {
    "date": "2026-11-28",
    "label": "Nov 28",
    "title": "X Daily Board · 2026-11-28",
    "lang": "en",
    "groups": [
      {
        "name": "Official",
        "posts": [
          { "link": "https://x.com/user/status/1", "image": "en.png" },
          { "link": "https://x.com/user/status/2", "image": "jp.png", "translated_image": "jp-en.png" }
        ]
      }
    ]
  }`);
}

function runCli(argv) {
  let inputArg = null;
  let outDir = "site";
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      printHelp();
      return 0;
    }
    if (arg === "-v" || arg === "--version") {
      console.log(`x-board ${VERSION}`);
      return 0;
    }
    if (arg === "--out" || arg === "-o") {
      const next = argv[++i];
      if (!next) throw new Error(`${arg} requires a directory path`);
      outDir = next;
      continue;
    }
    if (arg.startsWith("-") && arg !== "-") {
      throw new Error(`Unknown option: ${arg}`);
    }
    if (inputArg !== null) {
      throw new Error(`Unexpected extra argument: ${arg}`);
    }
    inputArg = arg;
  }

  if (!inputArg) {
    printHelp();
    return 1;
  }

  const raw = inputArg === "-" ? readFileSync(0, "utf8") : readFileSync(resolve(inputArg), "utf8");
  const baseDir = inputArg === "-" ? process.cwd() : dirname(resolve(inputArg));
  const manifest = JSON.parse(raw);
  const res = buildBoard({ manifest, baseDir, outDir });
  console.log(`OK ${res.dayFile} (${res.postCount} posts; ${res.days.length} day(s) in ${res.indexFile})`);
  return 0;
}

const isEntry =
  process.argv[1] &&
  import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;

if (isEntry) {
  try {
    process.exitCode = runCli(process.argv.slice(2));
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exitCode = 1;
  }
}
