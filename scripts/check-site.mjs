// Check the built site in _site/. Run `npm run build` first.
// Usage: node scripts/check-site.mjs
// Finds broken internal links and images, missing meta tags, pages missing
// from the homepage or sitemap, and anything that could run foreign code.
import fs from "node:fs";
import path from "node:path";
import { loadEpisodes, ROOT } from "./lib/episodes.mjs";

const OUT = path.join(ROOT, "_site");
const SITE = JSON.parse(fs.readFileSync(path.join(ROOT, "src/_data/site.json"), "utf8")).url;
const problems = [];

const files = new Set(
  fs.readdirSync(OUT, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => "/" + path.relative(OUT, path.join(e.parentPath, e.name)).replaceAll("\\", "/"))
);
const exists = (p) => {
  const clean = decodeURI(p.split(/[?#]/)[0]);
  return files.has(clean.endsWith("/") ? clean + "index.html" : clean);
};
const unescape = (s) =>
  s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const attrsOf = (tag) => {
  const out = {};
  for (const m of tag.matchAll(/\s([^\s=>"'/]+)(?:="([^"]*)")?/g)) out[m[1].toLowerCase()] = unescape(m[2] ?? "");
  return out;
};

const pages = [...files].filter((f) => f.endsWith(".html"));
for (const page of pages) {
  const html = fs.readFileSync(path.join(OUT, page), "utf8");
  const bad = (msg) => problems.push(`${page}: ${msg}`);
  const tags = [...html.matchAll(/<([a-z][a-z0-9-]*)((?:\s+[^\s=>"']+(?:="[^"]*")?)*)\s*\/?>/gi)]
    .map((m) => ({ name: m[1].toLowerCase(), attrs: attrsOf(m[2]) }));
  const meta = (key) => tags.find((t) => t.name === "meta" && (t.attrs.name === key || t.attrs.property === key || t.attrs["http-equiv"] === key))?.attrs.content;

  for (const { name, attrs } of tags) {
    if (["iframe", "object", "embed", "base", "form"].includes(name)) bad(`unexpected <${name}>`);
    for (const a of Object.keys(attrs)) if (/^on/.test(a)) bad(`inline event handler ${a} on <${name}>`);
    if (name === "script" && attrs.type !== "application/ld+json" && !/^\/js\/[\w-]+\.js$/.test(attrs.src || "")) {
      bad(`script that isn't one of this site's own files: ${attrs.src || "(inline)"}`);
    }
    if (name === "meta" && attrs["http-equiv"] === "refresh") bad("page redirect (meta refresh)");
    if (name === "img" && attrs.alt === undefined) bad(`image without alt: ${attrs.src}`);
    if (name === "a" && attrs.href === undefined) bad("link without href");
    if (name === "a" && /^https?:/.test(attrs.href || "") && !/noopener/.test(attrs.rel || "")) bad(`external link without rel=noopener: ${attrs.href}`);

    const urls = [attrs.href, attrs.src, ...(attrs.srcset || "").split(",").map((s) => s.trim().split(/\s+/)[0])].filter(Boolean);
    for (const url of urls) {
      if (/^https:\/\//.test(url)) continue;
      if (/^\/(?!\/)/.test(url)) {
        if (!exists(url)) bad(`broken internal link: ${url}`);
      } else if (!url.startsWith("#")) bad(`unsafe or insecure link: ${url}`);
    }
  }

  const csp = meta("Content-Security-Policy") || "";
  if (!/script-src 'self';/.test(csp)) bad("Content-Security-Policy is missing or allows outside scripts");
  for (const key of ["description", "og:title", "og:description", "og:image", "og:url", "twitter:card"]) {
    if (!meta(key)) bad(`missing meta tag ${key}`);
  }
  if (!/<title>[^<]+<\/title>/.test(html)) bad("missing <title>");
  if ((html.match(/<h1[\s>]/g) || []).length !== 1) bad("should have exactly one <h1>");
  const ogImage = meta("og:image") || "";
  if (!ogImage.startsWith(SITE) || !exists(ogImage.slice(SITE.length))) bad(`link-preview image not found: ${ogImage}`);
  for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      JSON.parse(json);
    } catch (e) {
      bad(`invalid structured data: ${e.message}`);
    }
  }
}

const episodes = loadEpisodes();
const home = fs.readFileSync(path.join(OUT, "index.html"), "utf8");
const sitemap = fs.readFileSync(path.join(OUT, "sitemap.xml"), "utf8");
for (const { slug } of episodes) {
  const url = `/episodes/${slug}/`;
  if (!exists(url)) problems.push(`${url}: page wasn't built`);
  if (!home.includes(`href="${url}"`)) problems.push(`${url}: not on the homepage`);
  if (!sitemap.includes(`<loc>${SITE}${url}</loc>`)) problems.push(`${url}: not in the sitemap`);
}
for (const f of ["/404.html", "/robots.txt", "/CNAME", "/css/style.css"]) if (!files.has(f)) problems.push(`${f} is missing`);
const cname = fs.readFileSync(path.join(OUT, "CNAME"), "utf8").trim();
if (cname !== new URL(SITE).hostname) problems.push(`CNAME says "${cname}" but site.json says ${SITE}`);
for (const [, url] of fs.readFileSync(path.join(OUT, "css/style.css"), "utf8").matchAll(/url\(['"]?([^'")]+)/g)) {
  if (!exists(url)) problems.push(`/css/style.css: missing file ${url}`);
}

for (const p of problems) console.log(`BAD  ${p}`);
console.log(problems.length ? `\n${problems.length} problem(s)` : `${pages.length} pages OK`);
process.exitCode = problems.length ? 1 : 0;
