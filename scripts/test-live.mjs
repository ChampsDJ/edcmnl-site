// Quick, read-only browser check of the live site. Usage: npm run test:live
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./lib/episodes.mjs";

const { url } = JSON.parse(fs.readFileSync(path.join(ROOT, "src/_data/site.json"), "utf8"));
const cli = path.join(ROOT, "node_modules/@playwright/test/cli.js");
const r = spawnSync(process.execPath, [cli, "test", "--grep", "@smoke"], {
  cwd: ROOT,
  stdio: "inherit",
  env: { ...process.env, BASE_URL: url },
});
process.exitCode = r.status ?? 1;
