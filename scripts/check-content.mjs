// Check every episode file for mistakes before it can be published.
// Usage: node scripts/check-content.mjs     (needs no network, takes a second)
// Exits 1 if anything is wrong. Runs before every deploy.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { loadEpisodes, ROOT } from "./lib/episodes.mjs";

const KNOWN_FIELDS = new Set([
  "layout", "title", "permalink", "date", "coverImage", "excerpt",
  "series", "nextShow", "closingNote", "djs",
]);
const REQUIRED = ["layout", "title", "permalink", "date", "coverImage", "excerpt", "djs"];
// Hosts episode links may point to. A new one is fine: add it here on purpose.
const ALLOWED_HOSTS = new Set([
  "mega.nz", "soundcloud.com", "mixcloud.com", "twitch.tv", "youtube.com", "youtu.be",
  "instagram.com", "drive.google.com", "discord.gg", "vimeo.com", "champsdj.com",
]);

function realDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(+d) && d.toISOString().startsWith(s);
}

export function checkEpisodes(episodes, { coverExists }) {
  const problems = [];
  const pages = new Set(episodes.map((e) => `/episodes/${e.slug}/`));
  const dates = new Map();

  for (const ep of episodes) {
    const bad = (msg) => problems.push(`${ep.file}: ${msg}`);
    if (ep.error) {
      bad(ep.error);
      continue;
    }
    const d = ep.data;

    const checkUrl = (url, where) => {
      if (typeof url !== "string" || !url) return bad(`${where}: missing link`);
      if (/PLACEHOLDER/i.test(url)) return bad(`${where}: placeholder link still in place`);
      let u;
      try {
        u = new URL(url);
      } catch {
        return bad(`${where}: not a valid link: ${url}`);
      }
      if (u.protocol !== "https:") return bad(`${where}: link must be https: ${url}`);
      if (u.username || u.password) return bad(`${where}: link contains a login: ${url}`);
      const host = u.hostname.replace(/^www\./, "");
      if (!ALLOWED_HOSTS.has(host)) {
        return bad(`${where}: unexpected site "${host}" (add it to ALLOWED_HOSTS in scripts/check-content.mjs if it's right)`);
      }
      if (host === "mega.nz" && !/^\/(file|folder)\/[\w-]{8}$/.test(u.pathname)) {
        return bad(`${where}: malformed MEGA link: ${url}`);
      }
      if (host === "mega.nz" && !/^#[\w-]{20,}/.test(u.hash)) {
        return bad(`${where}: MEGA link is missing its key (the part after #): ${url}`);
      }
    };

    for (const f of REQUIRED) if (d[f] === undefined || d[f] === "") bad(`missing "${f}"`);
    for (const f of Object.keys(d)) if (!KNOWN_FIELDS.has(f)) bad(`unknown field "${f}"`);

    if (!/^(vol-\d{2,3}|rewind-\d{3})$/.test(ep.slug)) bad("file name should look like vol-51.md or rewind-002.md");
    if (d.layout !== "episode.njk") bad(`layout should be episode.njk, not "${d.layout}"`);
    if (d.permalink !== `/episodes/${ep.slug}/`) bad(`permalink should be /episodes/${ep.slug}/, not "${d.permalink}"`);
    const number = Number(ep.slug.match(/\d+$/)?.[0]);
    if (Number(String(d.title).match(/Vol (\d+)$/)?.[1]) !== number) bad(`title should end in "Vol ${number}": "${d.title}"`);

    if (typeof d.date !== "string" || !realDate(d.date)) bad(`date must be a real, quoted 'YYYY-MM-DD' date, got ${JSON.stringify(d.date)}`);
    else if (dates.has(d.date)) bad(`same date as ${dates.get(d.date)}`);
    else dates.set(d.date, ep.file);

    if (!new RegExp(`^/img/episodes/${ep.slug}\\.(jpe?g|png|webp)$`).test(d.coverImage || "")) {
      bad(`coverImage should be /img/episodes/${ep.slug}.jpg (or .png), not "${d.coverImage}"`);
    } else if (!coverExists(d.coverImage)) bad(`cover image file is missing (names are case-sensitive): src${d.coverImage}`);

    // Text that has no business in an episode file.
    if (/\{\{|\{%|\{#/.test(ep.raw)) bad("contains template code ({{ }} or {% %})");
    if (/<\/?[a-z!][^>\n]*>/i.test(ep.raw)) bad("contains HTML tags");
    if (/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/.test(ep.raw)) bad("contains invisible control characters");

    // Markdown links in the text fields
    for (const [field, text] of [["intro", ep.content], ["nextShow", d.nextShow], ["closingNote", d.closingNote]]) {
      for (const [, target] of String(text || "").matchAll(/\]\(\s*([^)\s]+)[^)]*\)/g)) {
        if (!target.startsWith("/") || target.startsWith("//")) checkUrl(target, field);
        else if (target !== "/" && !pages.has(target)) bad(`${field}: links to ${target}, which doesn't exist`);
      }
    }

    if (!Array.isArray(d.djs) || !d.djs.length) {
      bad("djs list is empty");
      continue;
    }
    d.djs.forEach((dj, i) => {
      const where = `DJ ${i + 1} (${dj?.name || "no name"})`;
      if (!dj?.name) return bad(`${where}: missing name`);
      if (dj.link !== undefined) checkUrl(dj.link, where);
      if (dj.artists !== undefined) {
        if (dj.link !== undefined) bad(`${where}: use either link or artists, not both`);
        let rest = String(dj.name);
        for (const a of dj.artists || []) {
          const at = a?.name ? rest.indexOf(a.name) : -1;
          if (at === -1) bad(`${where}: artist "${a?.name}" isn't in the set name (same spelling, same order)`);
          else rest = rest.slice(at + a.name.length);
          if (a?.link !== undefined) checkUrl(a.link, `${where}, ${a.name}`);
        }
      }
      // A set with no recording must say so explicitly with `items: []`.
      if (!Array.isArray(dj.items)) return bad(`${where}: no set links`);
      for (const item of dj.items) {
        if (!item?.label) bad(`${where}: a set link has no label`);
        checkUrl(item?.url, `${where}, ${item?.label}`);
      }
    });
  }
  return problems;
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const episodes = loadEpisodes();
  // Compare against the real directory listing: Windows ignores case, GitHub doesn't.
  const covers = new Set(fs.readdirSync(path.join(ROOT, "src/img/episodes")));
  const problems = checkEpisodes(episodes, { coverExists: (p) => covers.has(path.posix.basename(p)) });
  for (const p of problems) console.log(`BAD  ${p}`);
  console.log(problems.length ? `\n${problems.length} problem(s)` : `${episodes.length} episodes OK`);
  process.exitCode = problems.length ? 1 : 0;
}
