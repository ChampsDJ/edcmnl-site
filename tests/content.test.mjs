// Makes sure the episode checker really catches mistakes.
import test from "node:test";
import assert from "node:assert/strict";
import { checkEpisodes } from "../scripts/check-content.mjs";
import { parseEpisode } from "../scripts/lib/episodes.mjs";

const MEGA = "https://mega.nz/file/AbCd1234#0123456789abcdefghijABCDEFGHIJ";
const GOOD = `---
layout: episode.njk
title: EDC Discord Music Night LIVE Vol 51
permalink: /episodes/vol-51/
date: '2027-01-23'
coverImage: /img/episodes/vol-51.jpg
excerpt: 'Sets.'
nextShow: 'See [this one](/episodes/vol-51/)'
djs:
  - name: DJ A b2b DJ B
    artists:
      - name: DJ A
        link: 'https://soundcloud.com/a'
      - name: DJ B
    items:
      - label: VOD
        url: '${MEGA}'
---
Hello [Twitch](https://twitch.tv/edcdiscordmusicnight)
`;

function check(raw, coverExists = () => true) {
  let ep = { file: "vol-51.md", slug: "vol-51", raw, data: {}, content: "" };
  try {
    ep = { ...ep, ...parseEpisode(raw) };
  } catch (e) {
    ep.error = e.message;
  }
  return checkEpisodes([ep], { coverExists }).join("\n");
}

test("a correct episode passes", () => assert.equal(check(GOOD), ""));
test("missing cover file", () => assert.match(check(GOOD, () => false), /cover image file is missing/));

const cases = [
  ["leftover placeholder", MEGA, "MEGA_LINK_PLACEHOLDER", /placeholder/],
  ["MEGA link without key", MEGA, MEGA.split("#")[0], /missing its key/],
  ["impossible date", "2027-01-23", "2027-02-30", /real, quoted/],
  ["wrong permalink", "permalink: /episodes/vol-51/", "permalink: /episodes/vol-50/", /permalink should be/],
  ["wrong volume in title", "LIVE Vol 51", "LIVE Vol 50", /title should end/],
  ["next show page doesn't exist", "(/episodes/vol-51/)", "(/episodes/vol-99/)", /doesn't exist/],
  ["misspelled b2b artist", "- name: DJ B", "- name: DJ Bee", /isn't in the set name/],
  ["no set links", /    items:[\s\S]*?(?=---\nHello)/, "", /no set links/],
  ["javascript: link", "https://soundcloud.com/a", "javascript:alert(1)", /must be https/],
  ["lookalike site", "https://soundcloud.com/a", "https://soundcloud.com.evil.example/a", /unexpected site/],
  ["link that hides its real host", "https://soundcloud.com/a", "https://soundcloud.com@mega.nz/a", /contains a login/],
  ["script in the intro", "Hello", "<script>alert(1)</script>", /HTML tags/],
  ["template code", "Hello", "{{ 7 * 7 }}", /template code/],
  ["invisible characters", "Hello", "Hel\u202elo", /invisible/],
  ["unknown field", "excerpt:", "eleventyComputed: x\nexcerpt:", /unknown field/],
  ["JavaScript front matter", /^---/, "---js", /plain ---/],
];
for (const [name, from, to, expected] of cases) {
  test(`catches: ${name}`, () => {
    const broken = GOOD.replace(from, to);
    assert.notEqual(broken, GOOD);
    assert.match(check(broken), expected);
  });
}
