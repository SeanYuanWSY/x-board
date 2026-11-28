import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { buildBoard, renderDayHtml, VERSION } from "../scripts/render.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const RENDER_CLI = join(ROOT, "scripts/render.mjs");
const ASSETS = join(ROOT, "examples/assets");

function withTempDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), "x-board-test-"));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("CLI --help and --version exit 0", () => {
  const ver = execFileSync("node", [RENDER_CLI, "--version"], { encoding: "utf8" });
  assert.match(ver.trim(), new RegExp(`^x-board ${VERSION.replace(".", "\\.")}$`));
  const help = execFileSync("node", [RENDER_CLI, "--help"], { encoding: "utf8" });
  assert.match(help, /--out/);
});

test("single-image native post renders .xb-post--single with 1 embedded image", () => {
  const { html } = renderDayHtml(
    {
      date: "2026-11-28",
      label: "11月28日",
      lang: "zh",
      groups: [
        {
          name: "中文动态",
          posts: [{ link: "https://x.com/demo_dev/status/1", image: "demo-cn.png", alt: "中文原帖" }],
        },
      ],
    },
    ASSETS,
  );
  assert.match(html, /class="xb-post xb-post--single"/);
  assert.match(html, />中文原帖</);
  assert.doesNotMatch(html, /中文译图/);
  const imgs = html.match(/src="data:image\/png;base64,/g) || [];
  assert.equal(imgs.length, 1);
});

test("dual-image foreign post renders .xb-post--dual with 2 distinct embedded images", () => {
  const { html } = renderDayHtml(
    {
      date: "2026-11-28",
      lang: "zh",
      groups: [
        {
          name: "外文动态",
          posts: [
            {
              link: "https://x.com/demo_lab/status/2",
              image: "demo-en-orig.png",
              translated_image: "demo-en-zh.png",
            },
          ],
        },
      ],
    },
    ASSETS,
  );
  assert.match(html, /class="xb-post xb-post--dual"/);
  assert.match(html, />中文译图</);
  assert.match(html, />原图</);
  const matches = [...html.matchAll(/src="(data:image\/png;base64,[^"]+)"/g)].map((m) => m[1]);
  assert.equal(matches.length, 2);
  assert.notEqual(matches[0], matches[1]);
});

test("text-translation fallback renders .xb-post--text and escapes HTML", () => {
  const { html } = renderDayHtml(
    {
      date: "2026-11-28",
      lang: "zh",
      groups: [
        {
          name: "文本兜底",
          posts: [
            {
              link: "https://x.com/demo/status/3",
              image: "demo-en-orig.png",
              translation: "这是<script>测试</script>翻译",
            },
          ],
        },
      ],
    },
    ASSETS,
  );
  assert.match(html, /class="xb-post xb-post--text"/);
  assert.match(html, /&lt;script&gt;测试&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>测试<\/script>/);
});

test("identical image and translated_image is rejected even via different filenames", () => {
  withTempDir((dir) => {
    const a = join(dir, "a.png");
    const b = join(dir, "b-copy.png");
    copyFileSync(join(ASSETS, "demo-cn.png"), a);
    copyFileSync(join(ASSETS, "demo-cn.png"), b);
    const manifestPath = join(dir, "bad.json");
    writeFileSync(
      manifestPath,
      JSON.stringify({
        date: "2026-11-28",
        groups: [
          {
            name: "G1",
            posts: [{ link: "https://x.com/a/status/1", image: a, translated_image: b }],
          },
        ],
      }),
    );

    assert.throws(
      () => execFileSync("node", [RENDER_CLI, manifestPath, "--out", join(dir, "site")], { stdio: "pipe" }),
      (err) => err.status === 1 && /identical to image/.test(err.stderr.toString()),
    );
  });
});

test("rejects path traversal dates, unsafe links, and missing images while escaping metadata", () => {
  assert.throws(
    () =>
      renderDayHtml(
        {
          date: "../evil",
          groups: [{ name: "G", posts: [{ link: "https://x.com/a/status/1", image: "demo-cn.png" }] }],
        },
        ASSETS,
      ),
    /Invalid date/,
  );

  assert.throws(
    () =>
      renderDayHtml(
        {
          date: "2026-11-28",
          groups: [{ name: "G", posts: [{ link: "javascript:alert(1)", image: "demo-cn.png" }] }],
        },
        ASSETS,
      ),
    /must start with http/,
  );

  assert.throws(
    () =>
      renderDayHtml(
        {
          date: "2026-11-28",
          groups: [{ name: "G", posts: [{ link: "https://x.com/a/status/1", image: "missing.png" }] }],
        },
        ASSETS,
      ),
    /file not found/,
  );

  const { html } = renderDayHtml(
    {
      date: "2026-11-28",
      title: "<img src=x onerror=alert(1)>",
      notes: ["note <script>x</script>"],
      groups: [
        {
          name: "G",
          posts: [{ link: "https://x.com/a/status/1", image: "demo-cn.png", alt: "\"quoted\"" }],
        },
      ],
    },
    ASSETS,
  );
  assert.doesNotMatch(html, /<img src=x/);
  assert.doesNotMatch(html, /<script>x<\/script>/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
});

test("multi-day buildBoard maintains newest-first index.html idempotently", () => {
  withTempDir((dir) => {
    const out = join(dir, "site");
    buildBoard({
      manifest: {
        date: "2026-11-26",
        label: "Nov 26",
        groups: [{ name: "G", posts: [{ link: "https://x.com/a/status/1", image: "demo-cn.png" }] }],
      },
      baseDir: ASSETS,
      outDir: out,
    });
    buildBoard({
      manifest: {
        date: "2026-11-27",
        label: "Nov 27",
        groups: [{ name: "G", posts: [{ link: "https://x.com/a/status/2", image: "demo-cn.png" }] }],
      },
      baseDir: ASSETS,
      outDir: out,
    });
    // Re-rendering an earlier day keeps newer days on top
    buildBoard({
      manifest: {
        date: "2026-11-26",
        label: "Nov 26 Updated",
        groups: [{ name: "G", posts: [{ link: "https://x.com/a/status/1", image: "demo-cn.png" }] }],
      },
      baseDir: ASSETS,
      outDir: out,
    });

    const idxHtml = readFileSync(join(out, "index.html"), "utf8");
    const pos27 = idxHtml.indexOf('"id":"2026-11-27"');
    const pos26 = idxHtml.indexOf('"id":"2026-11-26"');
    assert.ok(pos27 !== -1 && pos26 !== -1 && pos27 < pos26, "2026-11-27 must appear before 2026-11-26");
    assert.match(idxHtml, /Nov 26 Updated/);
  });
});

test("English mode uses Original / Translated labels", () => {
  const { html } = renderDayHtml(
    {
      date: "2026-11-28",
      lang: "en",
      groups: [
        {
          name: "Updates",
          posts: [
            { link: "https://x.com/a/status/1", image: "demo-cn.png" },
            {
              link: "https://x.com/a/status/2",
              image: "demo-en-orig.png",
              translated_image: "demo-en-zh.png",
            },
          ],
        },
      ],
    },
    ASSETS,
  );
  assert.match(html, />Original</);
  assert.match(html, />Translated</);
  assert.doesNotMatch(html, /中文原帖/);
});
