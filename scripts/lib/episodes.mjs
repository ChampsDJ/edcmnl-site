// Shared helper: read every episode file as plain data.
import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

export const ROOT = path.join(import.meta.dirname, "..", "..");

const refuse = () => {
  throw new Error("front matter must be plain YAML");
};

// Never evaluates code: `---js` style front matter is refused.
export function parseEpisode(raw) {
  if (!/^---\r?\n/.test(raw)) throw new Error("file must start with a plain --- line");
  // Passing options also skips gray-matter's cache.
  const { data, content } = matter(raw, { engines: { javascript: refuse, js: refuse } });
  return { data, content };
}

export function loadEpisodes(root = ROOT) {
  const dir = path.join(root, "src", "episodes");
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .map((f) => {
      const raw = fs.readFileSync(path.join(dir, f), "utf8");
      try {
        return { file: f, slug: f.slice(0, -3), raw, ...parseEpisode(raw) };
      } catch (e) {
        return { file: f, slug: f.slice(0, -3), raw, data: {}, content: "", error: e.message };
      }
    });
}
