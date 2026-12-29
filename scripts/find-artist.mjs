// Look up the profile links a DJ has used on past episodes.
// Usage: node scripts/find-artist.mjs "Floorpocket" ["Crux" ...]
// Matches case-insensitively on the set name, so partial names ("floor") work.
// Results are newest episode first; the first link listed is the one to use.
import { loadEpisodes } from "./lib/episodes.mjs";

const queries = process.argv.slice(2).map((q) => q.toLowerCase());
if (!queries.length) {
  console.error('Usage: node scripts/find-artist.mjs "DJ name" ["another" ...]');
  process.exit(1);
}

const episodes = loadEpisodes()
  .sort((a, b) => String(b.data.date).localeCompare(String(a.data.date)));

for (const q of queries) {
  const hits = [];
  for (const { file, data } of episodes) {
    for (const dj of data.djs || []) {
      const people = dj.artists ? dj.artists : [{ name: dj.name, link: dj.link }];
      for (const p of people) {
        if (String(p.name).toLowerCase().includes(q) || String(dj.name).toLowerCase().includes(q)) {
          hits.push({ file, set: dj.name, name: p.name, link: p.link || "(no link)" });
        }
      }
    }
  }
  console.log(`\n== ${q} ==`);
  if (!hits.length) console.log("  not found in any episode");
  const seen = new Set();
  for (const h of hits) {
    const key = `${h.name}|${h.link}`;
    if (seen.has(key)) continue;
    seen.add(key);
    console.log(`  ${h.name} -> ${h.link}   (latest: ${h.file}, set "${h.set}")`);
  }
}
