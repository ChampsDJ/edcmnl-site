// Check every external link in one or more episode files.
// Usage: node scripts/check-links.mjs src/episodes/vol-51.md [src/episodes/vol-50.md ...]
// MEGA links are checked with MEGA's public API (the page itself always loads).
// SoundCloud answers 200 even for deleted tracks, so it is judged by page title.
// Exits 1 if anything looks broken.
import fs from "node:fs";

const files = process.argv.slice(2);
if (!files.length) {
  console.error("Usage: node scripts/check-links.mjs <episode.md> [...]");
  process.exit(1);
}

const UA = { "User-Agent": "Mozilla/5.0 (link checker)" };

async function checkMega(url) {
  const m = url.match(/mega\.nz\/(file|folder)\/([^#]+)/);
  if (!m) return "unrecognized MEGA URL";
  if (m[1] === "folder") return "ok (folder, not verified)";
  const r = await fetch("https://g.api.mega.co.nz/cs", {
    method: "POST",
    body: JSON.stringify([{ a: "g", p: m[2] }]),
  });
  const j = await r.json();
  return typeof j[0] === "object" ? "ok" : `missing (MEGA error ${JSON.stringify(j)})`;
}

async function checkPage(url) {
  const r = await fetch(url, { headers: UA, redirect: "follow" });
  if (r.status >= 400) return `HTTP ${r.status}`;
  if (/soundcloud\.com/.test(url)) {
    const title = ((await r.text()).match(/<title>([^<]*)/) || [])[1] || "";
    if (/Hear the world/.test(title)) return "missing (SoundCloud 404 page)";
  }
  return "ok";
}

let bad = 0;
for (const file of files) {
  const text = fs.readFileSync(file, "utf8");
  const urls = [...new Set(text.match(/https?:\/\/[^\s'")\]]+/g) || [])];
  console.log(`\n== ${file} (${urls.length} links) ==`);
  for (const url of urls) {
    let result;
    try {
      result = /mega\.nz/.test(url) ? await checkMega(url) : await checkPage(url);
    } catch (e) {
      result = `error: ${e.message}`;
    }
    if (!result.startsWith("ok")) bad++;
    console.log(`  ${result.startsWith("ok") ? "OK " : "BAD"}  ${url}  ${result === "ok" ? "" : result}`);
  }
}
console.log(bad ? `\n${bad} problem link(s)` : "\nAll links OK");
process.exit(bad ? 1 : 0);
