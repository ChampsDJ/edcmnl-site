// Attacks the real build with hostile episode files and confirms each attempt
// is neutralised. Runs the site's own config and templates in a temp folder.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { ROOT } from "../scripts/lib/episodes.mjs";

const temps = [];
after(() => temps.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

function build(episode) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mnl-test-"));
  temps.push(dir);
  for (const f of [".eleventy.js", "package.json"]) fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
  fs.cpSync(path.join(ROOT, "src"), path.join(dir, "src"), {
    recursive: true,
    filter: (f) => !/[\\/]episodes[\\/].+\.(md|jpe?g|png)$/.test(f),
  });
  fs.symlinkSync(path.join(ROOT, "node_modules"), path.join(dir, "node_modules"), "junction");
  // Any small real image will do as the cover.
  fs.copyFileSync(path.join(ROOT, "src/img/site/logo.jpg"), path.join(dir, "src/img/episodes/x.jpg"));
  fs.writeFileSync(path.join(dir, "src/episodes/vol-99.md"), episode);
  return new Promise((resolve) => {
    execFile(process.execPath, [path.join(ROOT, "node_modules/@11ty/eleventy/cmd.cjs")], { cwd: dir }, (err, out, stderr) => {
      const file = path.join(dir, "_site/episodes/vol-99/index.html");
      resolve({
        failed: Boolean(err),
        output: out + stderr,
        html: fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "",
        ranCode: fs.existsSync(path.join(dir, "PWNED")),
      });
    });
  });
}

const episode = ({ fence = "---", extra = "", link = "https://soundcloud.com/a", title = "Vol 99", body = "Hi" }) => `${fence}
layout: episode.njk
title: ${JSON.stringify(title)}
permalink: /episodes/vol-99/
date: '2027-01-23'
coverImage: /img/episodes/x.jpg
excerpt: 'Sets.'
${extra}
djs:
  - name: DJ A
    link: ${JSON.stringify(link)}
    items: []
---
${body}
`;

test("build security", { concurrency: 4 }, async (t) => {
  await Promise.all([
    t.test("HTML in text fields and Markdown is shown as text, not run", async () => {
      const evil = "</script><script>alert(1)</script><img src=x onerror=alert(1)>";
      const r = await build(episode({
        title: evil,
        extra: `nextShow: ${JSON.stringify(evil)}\nclosingNote: ${JSON.stringify(evil)}`,
        body: `${evil}\n\n[click](javascript:alert(1))`,
      }));
      assert.equal(r.failed, false, r.output);
      assert.ok(r.html.includes("&lt;script&gt;"));
      assert.doesNotMatch(r.html, /href="javascript:/i);
      // Blank out quoted attribute values, where the escaped text is harmless.
      assert.doesNotMatch(r.html.replace(/"[^"]*"/g, '""'), /<script>|<img[^>]*onerror/i);
    }),
    t.test("template code in an episode is printed, not run", async () => {
      const r = await build(episode({ body: "{{ 1234 * 2 }} {{ site.title }}" }));
      assert.equal(r.failed, false, r.output);
      assert.ok(r.html.includes("{{ 1234 * 2 }}"));
      assert.ok(!r.html.includes("2468"));
    }),
    ...["javascript:alert(1)", "data:text/html,x", "//evil.example/x"].map((link) =>
      t.test(`unsafe DJ link stops the build: ${link}`, async () => {
        const r = await build(episode({ link }));
        assert.equal(r.failed, true);
        assert.match(r.output, /Unsafe or invalid link/);
      })
    ),
    ...["js", "javascript"].map((lang) =>
      t.test(`JavaScript front matter is refused: ---${lang}`, async () => {
        const r = await build(
          `---${lang}\n{ layout: "episode.njk", title: (process.getBuiltinModule("fs").writeFileSync("PWNED", "1"), "x"), permalink: "/episodes/vol-99/" }\n---\nHi\n`
        );
        assert.equal(r.ranCode, false, "episode file executed code during the build");
        assert.equal(r.failed, true);
        assert.match(r.output, /plain YAML/);
      })
    ),
  ]);
});
