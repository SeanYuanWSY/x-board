#!/usr/bin/env node
import { readFileSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const VERSION = "0.1.0";

const HANDLE_RE = /^[A-Za-z0-9_]{1,15}$/;
const LIST_ID_RE = /^\d+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const LANG_RE = /^[A-Za-z]{2,3}$/;

const INCLUDE_FILTERS = new Set([
  "links",
  "images",
  "videos",
  "media",
  "native_video",
  "quote",
  "verified",
]);

const EXCLUDE_FILTERS = new Set(["retweets", "replies", "links", "media"]);

export const PRESETS = {
  product: {
    name: "Product & Tools",
    description: "Official releases, plan/pricing shifts, hands-on limits, and workflows.",
    rounds: [
      {
        id: "official",
        name: "Official Releases & Announcements",
        tab: "top",
        angleKeywords: ["release", "launch", "announcing"],
        preferAccounts: true,
      },
      {
        id: "pricing",
        name: "Pricing, Plans & Changes",
        tab: "live",
        angleKeywords: ["pricing", "plan", "free", "cost"],
      },
      {
        id: "hands-on",
        name: "Hands-on Tests & Limits",
        tab: "live",
        angleKeywords: ["benchmark", "tested", "limit", "review"],
      },
      {
        id: "workflows",
        name: "Workflows & Community Tips",
        tab: "top",
        angleKeywords: ["workflow", "tip", "guide", "setup"],
      },
    ],
  },
  research: {
    name: "Research & Engineering",
    description: "Papers, open-source releases, engineering breakdowns, and replications.",
    rounds: [
      {
        id: "papers",
        name: "Papers & Benchmarks",
        tab: "top",
        angleKeywords: ["paper", "arxiv", "benchmark"],
        include: ["links"],
      },
      {
        id: "oss",
        name: "Open-Source Releases",
        tab: "top",
        angleKeywords: ["open source", "github", "release"],
        include: ["links"],
      },
      {
        id: "breakdowns",
        name: "Engineering Breakdowns",
        tab: "top",
        angleKeywords: ["architecture", "implementation", "thread"],
      },
      {
        id: "critiques",
        name: "Replications & Critiques",
        tab: "live",
        angleKeywords: ["reproduce", "issue", "limitation", "eval"],
      },
    ],
  },
  markets: {
    name: "Industry & Markets",
    description: "Official announcements, metrics, practitioner takes, and risks/catalysts.",
    rounds: [
      {
        id: "official",
        name: "Official Announcements & Filings",
        tab: "top",
        angleKeywords: ["announces", "earnings", "filing"],
        preferAccounts: true,
      },
      {
        id: "metrics",
        name: "Data & Numbers",
        tab: "top",
        angleKeywords: ["revenue", "growth", "data", "chart"],
      },
      {
        id: "analysis",
        name: "Analyst & Practitioner Takes",
        tab: "top",
        angleKeywords: ["analysis", "thesis", "breakdown"],
      },
      {
        id: "risks",
        name: "Risks & Catalysts",
        tab: "live",
        angleKeywords: ["risk", "regulation", "headwind", "catalyst"],
      },
    ],
  },
  community: {
    name: "Creator & Community Pulse",
    description: "Key voices, high-signal threads, tutorials, and counterpoints.",
    rounds: [
      {
        id: "voices",
        name: "Key Voices",
        tab: "top",
        angleKeywords: [],
        preferAccounts: true,
      },
      {
        id: "threads",
        name: "High-Signal Threads",
        tab: "top",
        angleKeywords: ["thread", "lessons", "breakdown"],
      },
      {
        id: "guides",
        name: "Tutorials & Templates",
        tab: "top",
        angleKeywords: ["tutorial", "template", "how to"],
      },
      {
        id: "debates",
        name: "Debates & Counterpoints",
        tab: "live",
        angleKeywords: ["unpopular opinion", "overrated", "actually"],
      },
    ],
  },
};

function normalizeList(value, fieldName) {
  if (value === undefined || value === null) return [];
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? [trimmed] : [];
  }
  if (Array.isArray(value)) {
    return value.map((item) => {
      if (typeof item !== "string") {
        throw new Error(`${fieldName} items must be strings`);
      }
      return item.trim();
    }).filter(Boolean);
  }
  throw new Error(`${fieldName} must be a string or string array`);
}

function validateDate(value, fieldName) {
  if (typeof value !== "string" || !DATE_RE.test(value.trim())) {
    throw new Error(`Invalid ${fieldName} date: "${value}" (expected YYYY-MM-DD)`);
  }
  const s = value.trim();
  const parsed = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== s) {
    throw new Error(`Invalid calendar date for ${fieldName}: "${s}"`);
  }
  return s;
}

function validatePositiveInt(value, fieldName) {
  if (value === undefined || value === null || value === "") return null;
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new Error(`${fieldName} must be a positive integer, got ${value}`);
  }
  return num;
}

function hasExplicitOperators(term) {
  if (
    (term.startsWith('"') && term.endsWith('"')) ||
    (term.startsWith("(") && term.endsWith(")"))
  ) {
    return true;
  }
  return /\bOR\b/i.test(term) || /(?:^|\s)-\S/.test(term) || /[A-Za-z_]+:\S/.test(term);
}

function formatSingleTerm(term) {
  if (hasExplicitOperators(term)) {
    return term;
  }
  if (/\s/.test(term)) {
    return `"${term}"`;
  }
  return term;
}

function formatTermGroup(value, fieldName) {
  const items = normalizeList(value, fieldName);
  if (items.length === 0) return "";
  if (items.length === 1) {
    return formatSingleTerm(items[0]);
  }
  const formatted = items.map((item) => {
    const token = formatSingleTerm(item);
    return /\bOR\b/i.test(token) && !token.startsWith("(") ? `(${token})` : token;
  });
  return `(${formatted.join(" OR ")})`;
}

function formatHandle(raw) {
  const clean = raw.replace(/^@+/, "");
  if (!HANDLE_RE.test(clean)) {
    throw new Error(`Invalid X handle in from/accounts: "${raw}"`);
  }
  return clean;
}

function dedupe(items) {
  return [...new Set(items)];
}

export function buildAdvancedQuery(options = {}) {
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw new Error("buildAdvancedQuery options must be an object");
  }

  const parts = [];
  let hasAnchor = false;

  const keywordsGroup = formatTermGroup(options.keywords, "keywords");
  if (keywordsGroup) {
    parts.push(keywordsGroup);
    hasAnchor = true;
  }

  const angleGroup = formatTermGroup(options.angleKeywords, "angleKeywords");
  if (angleGroup) {
    parts.push(angleGroup);
    hasAnchor = true;
  }

  const handles = dedupe(normalizeList(options.from, "from").map(formatHandle));
  if (handles.length === 1) {
    parts.push(`from:${handles[0]}`);
    hasAnchor = true;
  } else if (handles.length > 1) {
    parts.push(`(${handles.map((h) => `from:${h}`).join(" OR ")})`);
    hasAnchor = true;
  }

  if (options.listId !== undefined && options.listId !== null && String(options.listId).trim() !== "") {
    const id = String(options.listId).trim();
    if (!LIST_ID_RE.test(id)) {
      throw new Error(`Invalid listId: "${options.listId}" (expected numeric ID)`);
    }
    parts.push(`list:${id}`);
    hasAnchor = true;
  }

  if (!hasAnchor) {
    throw new Error("Query requires at least one of keywords, angleKeywords, from, or listId");
  }

  const since = options.since !== undefined && options.since !== null && String(options.since).trim() !== ""
    ? validateDate(options.since, "since")
    : null;
  const until = options.until !== undefined && options.until !== null && String(options.until).trim() !== ""
    ? validateDate(options.until, "until")
    : null;
  if (since && until && since > until) {
    throw new Error(`since (${since}) cannot be after until (${until})`);
  }
  if (since) parts.push(`since:${since}`);
  if (until) parts.push(`until:${until}`);

  const minLikes = validatePositiveInt(options.minLikes, "minLikes");
  const minRetweets = validatePositiveInt(options.minRetweets, "minRetweets");
  const minReplies = validatePositiveInt(options.minReplies, "minReplies");
  if (minLikes) parts.push(`min_faves:${minLikes}`);
  if (minRetweets) parts.push(`min_retweets:${minRetweets}`);
  if (minReplies) parts.push(`min_replies:${minReplies}`);

  if (options.lang !== undefined && options.lang !== null && String(options.lang).trim() !== "") {
    const lang = String(options.lang).trim();
    if (!LANG_RE.test(lang)) {
      throw new Error(`Invalid lang code: "${options.lang}" (expected 2-3 letter ISO code)`);
    }
    parts.push(`lang:${lang.toLowerCase()}`);
  }

  const include = dedupe(normalizeList(options.include, "include").map((f) => f.toLowerCase()));
  for (const f of include) {
    if (!INCLUDE_FILTERS.has(f)) {
      throw new Error(`Unsupported include filter: "${f}"`);
    }
    parts.push(`filter:${f}`);
  }

  const exclude = dedupe(normalizeList(options.exclude, "exclude").map((f) => f.toLowerCase()));
  for (const f of exclude) {
    if (!EXCLUDE_FILTERS.has(f)) {
      throw new Error(`Unsupported exclude filter: "${f}"`);
    }
    parts.push(`-filter:${f}`);
  }

  const excludeTerms = dedupe(normalizeList(options.excludeTerms, "excludeTerms"));
  for (const raw of excludeTerms) {
    const clean = raw.replace(/^-+/, "").trim();
    if (!clean) continue;
    if (clean.startsWith('"') && clean.endsWith('"')) {
      parts.push(`-${clean}`);
    } else if (/\s/.test(clean)) {
      parts.push(`-"${clean}"`);
    } else {
      parts.push(`-${clean}`);
    }
  }

  return parts.join(" ");
}

export function buildSearchUrl(query, tab = "top") {
  if (typeof query !== "string" || !query.trim()) {
    throw new Error("query must be a non-empty string");
  }
  if (tab !== "top" && tab !== "live") {
    throw new Error(`tab must be "top" or "live", got "${tab}"`);
  }
  const base = `https://x.com/search?q=${encodeURIComponent(query.trim())}&src=typed_query`;
  return tab === "live" ? `${base}&f=live` : base;
}

export function compileTopicConfig(config) {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    throw new Error("Topic config must be a JSON object");
  }

  const presetKey = config.preset ? String(config.preset).trim() : null;
  if (presetKey && !PRESETS[presetKey]) {
    throw new Error(
      `Unknown preset "${presetKey}". Available presets: ${Object.keys(PRESETS).join(", ")}`,
    );
  }

  if (config.rounds !== undefined && !Array.isArray(config.rounds)) {
    throw new Error("config.rounds must be an array when provided");
  }
  const hasExplicitRounds = Array.isArray(config.rounds) && config.rounds.length > 0;
  if (!presetKey && !hasExplicitRounds) {
    throw new Error('Topic config must specify either "preset" or non-empty "rounds"');
  }

  const topics = normalizeList(config.topics, "topics");
  const accounts = normalizeList(config.accounts, "accounts").map(formatHandle);
  const defaultListId = config.listId !== undefined && config.listId !== null && String(config.listId).trim() !== ""
    ? String(config.listId).trim()
    : undefined;
  const defaultExclude = config.exclude === undefined
    ? ["retweets"]
    : normalizeList(config.exclude, "exclude");
  const defaultInclude = normalizeList(config.include, "include");
  const defaultExcludeTerms = normalizeList(config.excludeTerms, "excludeTerms");
  const defaultTab = config.tab;

  if (defaultTab !== undefined && defaultTab !== "top" && defaultTab !== "live") {
    throw new Error(`tab must be "top" or "live", got "${defaultTab}"`);
  }

  let roundsOut;
  if (hasExplicitRounds) {
    roundsOut = config.rounds.map((r, idx) => {
      if (!r || typeof r !== "object" || Array.isArray(r)) {
        throw new Error(`rounds[${idx}] must be an object`);
      }
      const name = (r.name || r.id || "").trim();
      if (!name) {
        throw new Error(`rounds[${idx}] requires "name" or "id"`);
      }
      const id = (r.id || `round-${idx + 1}`).trim();
      const tab = r.tab ?? defaultTab ?? "top";
      const hasOwnAnchor = r.keywords !== undefined || r.from !== undefined || r.listId !== undefined;
      const keywords = r.keywords !== undefined ? r.keywords : (hasOwnAnchor ? undefined : (topics.length ? topics : undefined));
      const from = r.from !== undefined ? r.from : (r.preferAccounts && accounts.length ? accounts : undefined);
      const listId = r.listId !== undefined ? r.listId : (r.from || r.keywords ? undefined : defaultListId);
      const query = buildAdvancedQuery({
        keywords,
        angleKeywords: r.angleKeywords,
        from,
        listId,
        since: r.since ?? config.since,
        until: r.until ?? config.until,
        lang: r.lang ?? config.lang,
        minLikes: r.minLikes ?? config.minLikes,
        minRetweets: r.minRetweets ?? config.minRetweets,
        minReplies: r.minReplies ?? config.minReplies,
        include: dedupe([...defaultInclude, ...normalizeList(r.include, `rounds[${idx}].include`)]),
        exclude: r.exclude === undefined ? defaultExclude : r.exclude,
        excludeTerms: dedupe([
          ...defaultExcludeTerms,
          ...normalizeList(r.excludeTerms, `rounds[${idx}].excludeTerms`),
        ]),
      });
      return { id, name, tab, query, url: buildSearchUrl(query, tab) };
    });
  } else {
    if (topics.length === 0 && accounts.length === 0 && !defaultListId) {
      throw new Error(
        `Preset "${presetKey}" requires at least one of "topics", "accounts", or "listId"`,
      );
    }
    const preset = PRESETS[presetKey];
    roundsOut = preset.rounds.map((r) => {
      const tab = defaultTab ?? r.tab ?? "top";
      let keywords;
      let angleKeywords;
      let from;
      let listId = defaultListId;

      if (r.preferAccounts && accounts.length > 0) {
        // Keep seed/official account feeds unfiltered by topic/angle terms so launches aren't missed.
        from = accounts;
        listId = undefined;
      } else if (topics.length > 0) {
        keywords = topics;
        angleKeywords = r.angleKeywords;
      } else if (defaultListId) {
        angleKeywords = r.angleKeywords;
      } else {
        from = accounts;
        angleKeywords = r.angleKeywords;
      }

      const query = buildAdvancedQuery({
        keywords,
        angleKeywords,
        from,
        listId,
        since: config.since,
        until: config.until,
        lang: config.lang,
        minLikes: config.minLikes,
        minRetweets: config.minRetweets,
        minReplies: config.minReplies,
        include: dedupe([...defaultInclude, ...(r.include || [])]),
        exclude: defaultExclude,
        excludeTerms: defaultExcludeTerms,
      });
      return { id: r.id, name: r.name, tab, query, url: buildSearchUrl(query, tab) };
    });
  }

  return {
    version: VERSION,
    preset: hasExplicitRounds ? null : presetKey,
    since: config.since ? validateDate(config.since, "since") : null,
    until: config.until ? validateDate(config.until, "until") : null,
    rounds: roundsOut,
  };
}

function splitCsvFlag(value, existing = []) {
  return [
    ...existing,
    ...String(value)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  ];
}

function printPresets() {
  for (const [id, p] of Object.entries(PRESETS)) {
    console.log(`${id} — ${p.name}`);
    console.log(`  ${p.description}`);
    console.log(`  rounds: ${p.rounds.map((r) => r.id).join(", ")}`);
  }
}

function printHelp() {
  console.log(`x-board ${VERSION} — build X/Twitter advanced search queries and URLs

Usage:
  node scripts/build-queries.mjs <config.json | -> [options]
  node scripts/build-queries.mjs --preset <name> --topics "a,b" [options]
  node scripts/build-queries.mjs --list-presets

Options:
  --preset <name>         Domain preset: ${Object.keys(PRESETS).join(" | ")}
  --topics <csv>          Comma-separated topic keywords (repeatable)
  --accounts <csv>        Comma-separated seed @handles (repeatable)
  --list <id>             Numeric X List ID
  --since YYYY-MM-DD      Start date (inclusive)
  --until YYYY-MM-DD      End date (inclusive)
  --lang <code>           2-3 letter ISO language code (e.g. en, zh, ja)
  --min-likes <n>         Minimum likes (min_faves:<n>)
  --min-retweets <n>      Minimum retweets (min_retweets:<n>)
  --min-replies <n>       Minimum replies (min_replies:<n>)
  --exclude-terms <csv>   Terms to exclude (repeatable)
  --tab <top|live>        Override search tab ("top" or "live")
  --format <fmt>          Output format: text (default) | json | urls
  --list-presets          List built-in domain presets and exit
  -h, --help              Show this help message
  -v, --version           Print version

Minimal config JSON:
  {
    "preset": "research",
    "topics": ["distributed systems", "database internals"],
    "since": "2026-11-27",
    "until": "2026-11-28",
    "minLikes": 20,
    "exclude": ["retweets"]
  }`);
}

export function runCli(argv) {
  let inputArg = null;
  let format = "text";
  const cliConfig = {};

  const takeValue = (idx, flag) => {
    const val = argv[idx + 1];
    if (val === undefined) throw new Error(`${flag} requires a value`);
    return val;
  };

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
    if (arg === "--list-presets") {
      printPresets();
      return 0;
    }
    if (arg === "--preset") {
      cliConfig.preset = takeValue(i++, arg);
    } else if (arg === "--topics") {
      cliConfig.topics = splitCsvFlag(takeValue(i++, arg), cliConfig.topics);
    } else if (arg === "--accounts") {
      cliConfig.accounts = splitCsvFlag(takeValue(i++, arg), cliConfig.accounts);
    } else if (arg === "--list" || arg === "--list-id") {
      cliConfig.listId = takeValue(i++, arg);
    } else if (arg === "--since") {
      cliConfig.since = takeValue(i++, arg);
    } else if (arg === "--until") {
      cliConfig.until = takeValue(i++, arg);
    } else if (arg === "--lang") {
      cliConfig.lang = takeValue(i++, arg);
    } else if (arg === "--min-likes") {
      cliConfig.minLikes = Number(takeValue(i++, arg));
    } else if (arg === "--min-retweets") {
      cliConfig.minRetweets = Number(takeValue(i++, arg));
    } else if (arg === "--min-replies") {
      cliConfig.minReplies = Number(takeValue(i++, arg));
    } else if (arg === "--exclude-terms") {
      cliConfig.excludeTerms = splitCsvFlag(takeValue(i++, arg), cliConfig.excludeTerms);
    } else if (arg === "--tab") {
      cliConfig.tab = takeValue(i++, arg);
    } else if (arg === "--format") {
      format = takeValue(i++, arg);
    } else if (arg.startsWith("-") && arg !== "-") {
      throw new Error(`Unknown option: ${arg}`);
    } else if (inputArg !== null) {
      throw new Error(`Unexpected extra argument: ${arg}`);
    } else {
      inputArg = arg;
    }
  }

  if (format !== "text" && format !== "json" && format !== "urls") {
    throw new Error(`Unknown format "${format}" (expected text | json | urls)`);
  }

  let baseConfig = {};
  if (inputArg !== null) {
    const raw = inputArg === "-" ? readFileSync(0, "utf8") : readFileSync(resolve(inputArg), "utf8");
    baseConfig = JSON.parse(raw);
  } else if (!cliConfig.preset) {
    printHelp();
    return 1;
  }

  const merged = { ...baseConfig, ...cliConfig };
  const result = compileTopicConfig(merged);

  if (format === "json") {
    console.log(JSON.stringify(result, null, 2));
  } else if (format === "urls") {
    for (const r of result.rounds) {
      console.log(r.url);
    }
  } else {
    for (const r of result.rounds) {
      console.log(`[${r.id}] ${r.name} (${r.tab})`);
      console.log(`  query: ${r.query}`);
      console.log(`  url:   ${r.url}`);
    }
  }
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
