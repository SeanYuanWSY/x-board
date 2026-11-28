import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildAdvancedQuery,
  buildSearchUrl,
  compileTopicConfig,
  PRESETS,
  VERSION,
} from "../scripts/build-queries.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const CLI = join(ROOT, "scripts/build-queries.mjs");
const EXAMPLE_CONFIG = join(ROOT, "examples/topic-config.example.json");

test("CLI --help, --version, and --list-presets exit 0", () => {
  const ver = execFileSync("node", [CLI, "--version"], { encoding: "utf8" });
  assert.match(ver.trim(), new RegExp(`^x-board ${VERSION.replace(".", "\\.")}$`));

  const help = execFileSync("node", [CLI, "--help"], { encoding: "utf8" });
  assert.match(help, /--preset/);
  assert.match(help, /--format/);

  const presetsOut = execFileSync("node", [CLI, "--list-presets"], { encoding: "utf8" });
  for (const key of ["product", "research", "markets", "community"]) {
    assert.ok(presetsOut.includes(key), `missing preset ${key} in --list-presets`);
  }
});

test("buildAdvancedQuery composes multi-word phrases, OR terms, handles, listId, dates, and filters", () => {
  const q = buildAdvancedQuery({
    keywords: ["distributed systems", "raft"],
    angleKeywords: ["open source", "github"],
    from: ["@demo_org", "demo_dev"],
    listId: "1234567890",
    since: "2026-11-27",
    until: "2026-11-28",
    minLikes: 25,
    minRetweets: 5,
    minReplies: 2,
    lang: "EN",
    include: ["links", "images"],
    exclude: ["retweets", "replies"],
    excludeTerms: ["giveaway", "account seller"],
  });

  assert.equal(
    q,
    '("distributed systems" OR raft) ("open source" OR github) (from:demo_org OR from:demo_dev) list:1234567890 since:2026-11-27 until:2026-11-28 min_faves:25 min_retweets:5 min_replies:2 lang:en filter:links filter:images -filter:retweets -filter:replies -giveaway -"account seller"',
  );

  const rawExpr = buildAdvancedQuery({
    keywords: "(postgres OR sqlite) performance",
    from: "db_team",
  });
  assert.equal(rawExpr, "(postgres OR sqlite) performance from:db_team");
});

test("buildSearchUrl safely encodes query and appends f=live only for live tab", () => {
  const topUrl = buildSearchUrl('("a b" OR c) since:2026-11-27', "top");
  assert.equal(
    topUrl,
    "https://x.com/search?q=(%22a%20b%22%20OR%20c)%20since%3A2026-11-27&src=typed_query",
  );
  assert.ok(!topUrl.includes("f=live"));

  const liveUrl = buildSearchUrl("rust lang:en", "live");
  assert.equal(liveUrl, "https://x.com/search?q=rust%20lang%3Aen&src=typed_query&f=live");
});

test("compileTopicConfig generates 4 distinct rounds for presets and avoids over-constraining seed accounts", () => {
  const prod = compileTopicConfig({
    preset: "product",
    topics: ["editor", "cli"],
    accounts: ["@acme_hq", "acme_dev"],
    since: "2026-11-27",
    until: "2026-11-28",
  });

  assert.equal(prod.preset, "product");
  assert.equal(prod.rounds.length, 4);
  const official = prod.rounds.find((r) => r.id === "official");
  assert.ok(official.query.includes("(from:acme_hq OR from:acme_dev)"));
  assert.ok(!official.query.includes("editor"), "official round should not over-filter seed accounts");

  const pricing = prod.rounds.find((r) => r.id === "pricing");
  assert.equal(pricing.tab, "live");
  assert.ok(pricing.query.includes("(editor OR cli)"));
  assert.ok(pricing.query.includes("-filter:retweets"));
  assert.ok(pricing.url.includes("&f=live"));

  const res = compileTopicConfig({
    preset: "research",
    topics: ["consensus"],
    exclude: [],
  });
  assert.equal(res.rounds.length, PRESETS.research.rounds.length);
  assert.ok(res.rounds[0].query.includes("filter:links"));
  assert.ok(!res.rounds[0].query.includes("-filter:retweets"), "explicit exclude: [] must opt out of default retweet filter");
});

test("compileTopicConfig supports custom domain rounds without any preset", () => {
  const custom = compileTopicConfig({
    since: "2026-11-27",
    until: "2026-11-28",
    minLikes: 15,
    rounds: [
      { id: "teams", name: "Race Teams", tab: "top", from: ["team_alpha", "@team_beta"] },
      { id: "telemetry", name: "Telemetry", tab: "top", keywords: ["wind tunnel", "downforce"], include: ["images"] },
      { id: "paddock", name: "Trackside", tab: "live", keywords: "paddock update" },
    ],
  });

  assert.equal(custom.preset, null);
  assert.equal(custom.rounds.length, 3);
  assert.match(custom.rounds[0].query, /\(from:team_alpha OR from:team_beta\) since:2026-11-27/);
  assert.match(custom.rounds[1].query, /\("wind tunnel" OR downforce\).*filter:images/);
  assert.match(custom.rounds[2].url, /&f=live$/);
});

test("validation rejects invalid dates, handles, listIds, presets, filters, minLikes, and empty queries", () => {
  assert.throws(() => buildAdvancedQuery({}), /at least one/);
  assert.throws(() => buildAdvancedQuery({ keywords: "x", since: "2026-02-30" }), /Invalid calendar date/);
  assert.throws(() => buildAdvancedQuery({ keywords: "x", since: "2026-11-29", until: "2026-11-28" }), /cannot be after/);
  assert.throws(() => buildAdvancedQuery({ from: "bad handle!" }), /Invalid X handle/);
  assert.throws(() => buildAdvancedQuery({ listId: "abc123" }), /Invalid listId/);
  assert.throws(() => buildAdvancedQuery({ keywords: "x", minLikes: -5 }), /positive integer/);
  assert.throws(() => buildAdvancedQuery({ keywords: "x", include: ["bogus"] }), /Unsupported include filter/);
  assert.throws(() => buildAdvancedQuery({ keywords: "x", exclude: ["bogus"] }), /Unsupported exclude filter/);
  assert.throws(() => compileTopicConfig({ preset: "nope", topics: ["a"] }), /Unknown preset/);
  assert.throws(() => compileTopicConfig({ preset: "research" }), /requires at least one/);
});

test("CLI reads config file and stdin with date overrides and text/json/urls formats", () => {
  const jsonOut = execFileSync(
    "node",
    [CLI, EXAMPLE_CONFIG, "--since", "2026-12-01", "--until", "2026-12-02", "--format", "json"],
    { encoding: "utf8" },
  );
  const parsed = JSON.parse(jsonOut);
  assert.equal(parsed.preset, "research");
  assert.equal(parsed.since, "2026-12-01");
  assert.equal(parsed.rounds.length, 4);
  assert.ok(parsed.rounds[0].query.includes("since:2026-12-01 until:2026-12-02"));

  const urlsOut = execFileSync("node", [CLI, EXAMPLE_CONFIG, "--format", "urls"], { encoding: "utf8" });
  const lines = urlsOut.trim().split("\n");
  assert.equal(lines.length, 4);
  for (const line of lines) {
    assert.match(line, /^https:\/\/x\.com\/search\?q=/);
  }

  const stdinOut = execFileSync("node", [CLI, "-", "--format", "text"], {
    input: JSON.stringify({ preset: "community", listId: "987654321", lang: "ja" }),
    encoding: "utf8",
  });
  assert.match(stdinOut, /\[voices\]/);
  assert.match(stdinOut, /list:987654321/);
  assert.match(stdinOut, /lang:ja/);
});

test("CLI inline flag mode compiles markets preset into 4 valid search URLs", () => {
  const out = execFileSync(
    "node",
    [
      CLI,
      "--preset",
      "markets",
      "--topics",
      "semiconductors,foundry yield",
      "--min-likes",
      "25",
      "--exclude-terms",
      "giveaway,airdrop",
      "--format",
      "json",
    ],
    { encoding: "utf8" },
  );
  const parsed = JSON.parse(out);
  assert.equal(parsed.preset, "markets");
  assert.equal(parsed.rounds.length, 4);
  for (const r of parsed.rounds) {
    assert.match(r.url, /^https:\/\/x\.com\/search\?q=/);
    assert.ok(r.query.includes("min_faves:25"));
    assert.ok(r.query.includes("-giveaway -airdrop"));
  }
});

test("preset angle keywords localize for zh and omit English terms for other non-en languages", () => {
  const zhRes = compileTopicConfig({
    preset: "research",
    topics: ["Rust", "SQLite"],
    lang: "zh",
  });
  assert.ok(zhRes.rounds[0].query.includes("论文") && !zhRes.rounds[0].query.includes("paper"));
  assert.ok(zhRes.rounds[1].query.includes("开源"));
  assert.ok(zhRes.rounds[2].query.includes("架构") && !zhRes.rounds[2].query.includes("architecture"));
  assert.ok(zhRes.rounds[3].query.includes("复现") && !zhRes.rounds[3].query.includes("reproduce"));

  const jaComm = compileTopicConfig({
    preset: "community",
    listId: "987654321",
    lang: "ja",
  });
  for (const r of jaComm.rounds) {
    assert.ok(r.query.includes("lang:ja"));
    assert.doesNotMatch(r.query, /\b(lessons|tutorial|unpopular opinion)\b/);
  }
});
