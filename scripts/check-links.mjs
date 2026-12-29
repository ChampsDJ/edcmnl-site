// Check that external links still work.
// Usage: node scripts/check-links.mjs                        (every episode + site links)
//        node scripts/check-links.mjs src/episodes/vol-51.md [...]
// MEGA links are checked with MEGA's public API (the page itself always loads),
// YouTube with its embed API, and SoundCloud by page title, because those sites
// answer "200 OK" even for deleted items.
//   OK   works        BAD  gone, needs fixing
//   ???  couldn't tell (rate limit, bot blocking, outage): not counted as broken
// Exits 1 if anything is BAD.
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./lib/episodes.mjs";

const args = process.argv.slice(2);
const dir = path.join(ROOT, "src/episodes");
const files = args.length
  ? args
  : [
      path.join(ROOT, "src/_data/site.json"),
      path.join(ROOT, "src/_includes/base.njk"),
      ...fs.readdirSync(dir).filter((f) => f.endsWith(".md")).map((f) => path.join(dir, f)),
    ];

const UA = { "User-Agent": "Mozilla/5.0 (link checker)" };
const ok = (note = "") => ({ status: "OK", note });
const bad = (note) => ({ status: "BAD", note });
const unsure = (note) => ({ status: "???", note });
const get = (url, opts = {}) => fetch(url, { headers: UA, redirect: "follow", signal: AbortSignal.timeout(15000), ...opts });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function checkMega(url) {
  const m = url.match(/mega\.nz\/(file|folder)\/([^#]+)/);
  if (!m) return bad("unrecognized MEGA link");
  if (m[1] === "folder") return ok("(folder, not verified)");
  const r = await get("https://g.api.mega.co.nz/cs", { method: "POST", body: JSON.stringify([{ a: "g", p: m[2] }]) });
  if (!r.ok) return unsure(`HTTP ${r.status}`);
  const j = await r.json();
  const code = Array.isArray(j) ? j[0] : j;
  if (typeof code === "object") return ok();
  // -3, -4, -6, -18: busy or rate limited. Everything else means the file is gone.
  return [-3, -4, -6, -18].includes(code) ? unsure(`MEGA busy (${code})`) : bad(`missing (MEGA error ${code})`);
}

async function checkPage(url) {
  const youtube = /^https:\/\/(www\.)?(youtu\.be\/|youtube\.com\/(watch|live|shorts))/.test(url);
  const r = await get(youtube ? `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}` : url);
  if (r.status === 404 || r.status === 410 || (youtube && r.status === 400)) return bad(`missing (HTTP ${r.status})`);
  if (youtube && r.status === 403) return bad("private video");
  if (!r.ok) return unsure(`HTTP ${r.status}`);
  if (/\/\/soundcloud\.com/.test(url)) {
    const title = (await r.text()).match(/<title>([^<]*)/)?.[1] || "";
    if (/Hear the world/.test(title)) return bad("missing (SoundCloud 404 page)");
  } else await r.body?.cancel();
  return ok();
}

async function check(url) {
  let result;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await sleep(2000 * attempt);
    try {
      result = await (/\/\/mega\.nz/.test(url) ? checkMega(url) : checkPage(url));
    } catch (e) {
      // A domain that no longer exists is broken; a timeout may not be.
      result = e.cause?.code === "ENOTFOUND" ? bad("site doesn't exist") : unsure(e.cause?.code || e.message);
    }
    if (result.status === "OK") break;
  }
  return result;
}

// Collect each distinct link once, remembering which files use it.
const links = new Map();
for (const file of files) {
  const text = fs.readFileSync(file, "utf8");
  for (const url of text.match(/https?:\/\/[^\s'"<>)\]{}]+/g) || []) {
    // Preconnect hints, the font host and JSON-LD vocabulary aren't pages.
    if (/fonts\.(googleapis|gstatic)\.com|schema\.org/.test(url)) continue;
    if (!links.has(url)) links.set(url, new Set());
    links.get(url).add(path.basename(file));
  }
}

// Different sites run at the same time; each site only gets a few requests at once.
const LIMITS = { "mega.nz": 6, "soundcloud.com": 5, "mixcloud.com": 1 };
const byHost = Map.groupBy(links.keys(), (u) => new URL(u).hostname.replace(/^www\./, ""));
const results = new Map();
await Promise.all(
  [...byHost].flatMap(([host, urls]) => {
    const queue = [...urls];
    return Array.from({ length: LIMITS[host] ?? 2 }, async () => {
      for (let url; (url = queue.shift()); ) {
        results.set(url, await check(url));
        if (host === "mixcloud.com") await sleep(1000);
      }
    });
  })
);

const count = { OK: 0, BAD: 0, "???": 0 };
for (const [url, { status, note }] of results) {
  count[status]++;
  if (status === "OK" && !args.length) continue; // full runs only list problems
  console.log(`${status.padEnd(4)} ${url}  ${note}${status === "OK" ? "" : `  [${[...links.get(url)].join(", ")}]`}`);
}
console.log(`\n${count.OK} OK, ${count.BAD} broken, ${count["???"]} couldn't be checked`);
process.exitCode = count.BAD ? 1 : 0;
