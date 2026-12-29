# EDC Discord Music Night LIVE — site

A self-hosted rebuild of edcdiscordmusicnight.live, off Blogger. Built with
[Eleventy](https://www.11ty.dev/) (11ty), a **static site generator**: there's
no server, no database, and no CMS rendering pages on the fly. Eleventy is a
build tool — you run it once, it reads your source files, and it spits out
plain `.html` files into a `_site/` folder. Those plain HTML files are what
actually get hosted; a static host like GitHub Pages just serves them, the
same way any web host serves hand-written HTML. The difference from a
typical hand-built site is that you never hand-write the HTML pages
themselves — Eleventy generates every one of them from small data files and
a couple of shared templates, every time you build.

That's also the direct answer to "how does this stay online without the
usual index.html-per-page structure": Eleventy *does* produce a real
`index.html` for every episode, it just does it automatically from a
`permalink` field, instead of you creating and maintaining each file by
hand.

## How it's organized

```
edcmnl-site/
├── .eleventy.js          ← build configuration — collections, filters, I/O paths
├── package.json           ← npm scripts (build, serve) + Eleventy as a dependency
├── src/                    ← everything Eleventy reads
│   ├── _data/
│   │   └── site.json        ← site-wide values: nav links, footer links, logo/mascot, description
│   ├── _includes/
│   │   ├── base.njk           ← outer HTML shell every page shares (head, header, footer)
│   │   └── episode.njk         ← the template that turns one episode's data into a page
│   ├── css/
│   │   └── style.css            ← all styling, one file
│   ├── js/
│   │   └── view-toggle.js        ← the homepage List / Grid buttons
│   ├── episodes/
│   │   ├── vol-50.md              ← ONE FILE PER EPISODE — this is what you'll edit
│   │   ├── vol-49.md
│   │   ├── ... (51 total: Vol 1–50 plus Rewind 1)
│   │   ├── rewind-001.md
│   │   └── episodes.11tydata.js     ← data shared by all episodes (detects wide covers, see below)
│   ├── img/
│   │   ├── site/                  ← logo, mascot, favicon, header icons — see "Site-wide and episode images" below
│   │   └── episodes/               ← per-episode cover art, named to match each .md slug
│   ├── index.njk                  ← homepage template (episode list, list/grid toggle)
│   ├── 404.njk                     ← not-found page (see "SEO & crawler files" below)
│   ├── sitemap.njk                  ← generates sitemap.xml at build time
│   ├── robots.txt                    ← crawler rules, points at the sitemap
│   └── CNAME                          ← tells GitHub Pages which custom domain to serve
├── scripts/
│   ├── find-artist.mjs                  ← look up a DJ's profile links from past episodes
│   ├── check-links.mjs                   ← verify every link (incl. MEGA) in episode files
│   ├── check-content.mjs                 ← catch mistakes in episode files
│   ├── check-site.mjs                     ← catch broken links and images in the built site
│   ├── serve-site.mjs, test-live.mjs       ← helpers for the browser tests
│   └── migrate-images.mjs               ← one-off utility, not part of the normal workflow (see below)
├── tests/                                ← automated tests (see "Automated tests" below)
└── .github/workflows/
    ├── deploy.yml                         ← tests, builds + publishes on every push
    └── weekly.yml                          ← weekly check of links, npm packages and the live site
```

## How a single episode file works

Open any file in `src/episodes/`, e.g. `vol-50.md`. It has two parts:

1. **Front matter** — the YAML block between the `---` lines at the top.
   This is structured data: title, date, cover image, the DJ list with
   links. Eleventy reads this as data, not content.
2. **Markdown body**, below the front matter — the free-text intro blurb,
   written in plain Markdown (`**bold**`, `[link](url)`, blank lines
   between paragraphs).

```yaml
---
layout: episode.njk
title: "EDC Discord Music Night LIVE Vol 50"
permalink: /episodes/vol-50/
date: 2026-12-19
coverImage: "/img/episodes/vol-50.jpg"
excerpt: "Our 50th Episode Holiday Special featuring 6 exclusive DJ sets."
nextShow: "Stay tuned for our next episode in late January!"
djs:
  - name: Spectral Redshift
    link: "https://soundcloud.com/..."
    items:
      - label: VOD
        url: "https://mega.nz/..."
---
Your intro paragraph goes here in **markdown**.
```

The `layout: episode.njk` line tells Eleventy "wrap this file's data and
content in the episode template." Eleventy then:

- Takes the front matter fields (`title`, `date`, `djs`, etc.) and makes
  them available as variables inside `episode.njk`
- Converts the Markdown body to HTML and drops it wherever `episode.njk`
  says `{{ content | safe }}`
- Wraps the whole result in `base.njk` (because `episode.njk` itself has
  `layout: base.njk` in its own front matter — layouts can chain)
- Writes the final HTML to `_site/episodes/vol-50/index.html`, using the
  `permalink` field to decide the path

## Front matter field reference

- `title` — the episode title as it should appear. Use the plain volume
  number with no leading zeros ("Vol 7", not "Vol 007"), even though the
  oldest files are named `vol-001.md` through `vol-021.md`
- `permalink` — the URL path, e.g. `/episodes/vol-51/`
- `date` — `YYYY-MM-DD`, controls sort order and the displayed date
- `coverImage` — path to the cover art, e.g. `/img/episodes/vol-51.jpg`
  (see "Site-wide and episode images" below for the naming convention)
- `excerpt` — one sentence shown on the homepage card. Also used as the
  page's meta description and link-preview text (see "SEO & crawler
  files" below)
- `nextShow` — optional callout box (next go-live date, etc). Delete this
  line entirely if you don't want the box. Supports inline Markdown links,
  e.g. `...for [Volume 50](/episodes/vol-50/)!`
- `series` — optional; set to `"Music Night REWIND"` for a Rewind episode.
  Changes the small eyebrow label above the title.
- `djs` — the set order list. Each entry is a name, an optional `link`
  (their socials/music), and an `items` list of extra links (VOD,
  SoundCloud, etc.) — add as many `items` as you want per DJ.
  For a b2b or multi-DJ set, use `artists` instead of `link` so each
  DJ's name links to their own profile:

  ```yaml
  - name: 'Panda Dimension: DJ Panda b2b BlueDimension'
    artists:
      - name: DJ Panda
        link: 'https://soundcloud.com/...'
      - name: BlueDimension
        link: 'https://soundcloud.com/...'
    items:
      - label: VOD
        url: 'https://mega.nz/...'
  ```

  Each artist `name` must appear in the set `name` exactly as written,
  in the same order.
- All external links (DJ profiles, VODs, intro links) open in a new tab
  automatically; there's nothing to add per link.

## The templates (`_includes/`)

- **`base.njk`** — the shell every page shares: `<head>`, fonts, the header
  banner/nav icons, the footer with the mascot and Discord/Twitch/EDC
  links. Edit this for anything site-wide (though most of the actual
  content lives in `site.json` — see below).
- **`episode.njk`** — the shape of one episode page: hero image,
  title/date, intro, the numbered DJ set-order list. Uses Nunjucks
  templating (`{{ variable }}`, `{% for dj in djs %}`) to loop over the
  `djs` array from front matter.
- **`index.njk`** (homepage) — loops over `collections.episodes` (every
  file in `src/episodes/`) and prints a card for each, under an
  "Episodes" heading. A List / Grid toggle switches the layout (grid is
  3 tiles per row on desktop and tablet, 2 on phones; under the hood
  it's 6 tracks, with square tiles spanning 2 and wide banners 3). The
  square thumbnail is the same size in both views: the list thumbnail
  is sized as exactly one grid tile, so toggling never resizes the art.
  Wide Vol 1–14 banners get their own layout (see "Site-wide and
  episode images"). The visitor's choice
  is remembered in their browser (`localStorage`), and the toggle stays
  hidden if JavaScript is off (the list view still works).

External links in the header icons and footer open in a new tab
(`target="_blank" rel="noopener noreferrer"`).

## `.eleventy.js` — the config file

This is the closest thing to "backend logic" here:

- Tells Eleventy where source files live (`src/`) and where to output
  (`_site/`)
- Defines the `episodes` collection: grab every file in
  `src/episodes/*.md`, sort by date descending — this is what makes new
  episodes automatically appear at the top of the homepage, and at the
  top of the sitemap, with zero manual list-editing
- Defines the `readableDate` / `shortDate` / `isoDate` filters used in the
  templates, plus `absoluteUrl` (turns `/img/...` into a full
  `https://www.edcdiscordmusicnight.live/img/...` URL for meta tags) and
  `mdInline` (renders Markdown links in `nextShow`) and `linkArtists`
  (links each DJ's name in a b2b set from its `artists` list)
- Adds `target="_blank" rel="noopener noreferrer"` to every external link
  in the built pages (the `externalLinks` transform)
- Sets up the Eleventy Image plugin (responsive WebP/JPEG covers, see
  "Site-wide and episode images")
- Keeps episode files as plain data (see "Security" below)
- Passes `src/css`, `src/js`, `src/img`, `src/robots.txt`, and `src/CNAME` straight
  through to the output untouched

## Making edits yourself

- **Fix a typo / grammar in one episode** — open that episode's `.md`
  file, edit the Markdown text below the front matter, save.
- **Add a link to the nav or footer** — edit `src/_data/site.json`
  (the `links` array is the footer list; `twitch` / `discord` feed the
  header icons). One place, used everywhere.
- **Add a new episode** — copy the latest `.md` file to `vol-NN.md`,
  drop the cover art in as `src/img/episodes/vol-NN.jpg`, change the front
  matter (title, permalink, date, coverImage, excerpt, nextShow, djs),
  write the intro. No HTML touched. Then update the previous episode's
  `nextShow` to link to the new one, e.g. `[Volume 51](/episodes/vol-51/)`.
  `node scripts/find-artist.mjs "DJ name"` prints the links a DJ has
  used before, and `node scripts/check-links.mjs src/episodes/vol-NN.md`
  checks every link in the file (including MEGA) before you push.
- **Change colors / fonts / spacing** — `src/css/style.css`, plain CSS.
- **Change the structure of every episode page** — edit `episode.njk`.

## Site-wide and episode images

`src/img/site/` holds the header banner, the footer mascot, and the
favicon (`logo.jpg`, `mascot.jpg`, `edcfav.ico` — referenced from
`site.json` and `base.njk`), plus the Twitch and Discord header icons
(`twitch-icon.svg`, `discord-icon.svg`, applied from `style.css`). These
almost never change.

`src/img/episodes/` holds cover art, one file per episode, named to match
that episode's slug — `vol-50.jpg` for `vol-50.md`, and so on. Keep using
that same `<slug>.<ext>` convention for new episodes: drop the file in,
point `coverImage` at `/img/episodes/<slug>.<ext>` in that episode's front
matter, done.

You don't need to resize cover art. At build time the Eleventy Image
plugin (`@11ty/eleventy-img`, set up in `.eleventy.js`) turns every
`<img>` into small WebP + JPEG copies at 400/800/1500px wide, written to
`_site/img/opt/`, and the browser picks the right size. A 6 MB cover
becomes a ~20 KB homepage thumbnail. The originals stay in `src/img/` and
are still used for link previews. The header banner and footer mascot
are already small and are skipped (`eleventy:ignore`).

Covers from Vol 15 on are square flyers and get square homepage tiles.
The Vol 1–14 covers are wide banners, so their homepage cards get a
wide layout instead of a cropped square:

- **List view:** the banner spans the full column at its own shape,
  with the date, title and excerpt below it.
- **Grid view:** two banners per row, each 1.5 tiles wide (16:9 box;
  the extra-wide 2.5:1 banners sit centered over a blurred, darkened
  copy of themselves). The first banner always starts a new row. On
  phones each banner spans the full width.

This is automatic: `src/episodes/episodes.11tydata.js` reads each
cover's size at build time and sets `coverWide` for anything clearly
wider than square, and `index.njk` / `style.css` handle the rest. Square
flyers are still the best fit for new episodes. Episode pages always
show the full cover uncropped.

`scripts/migrate-images.mjs` is the one-time tool that originally pulled
every cover (plus the logo and mascot) off Blogger's CDN and rewrote the
front matter to point at local files — that migration is already done for
every episode that came over from Blogger, so it's not part of the
regular workflow anymore. It's still there if you ever need it again (a
bulk re-fetch, a new batch of old posts to migrate, etc.): `npm run migrate-images -- --dry-run` previews,
`npm run migrate-images` runs it for real, and it always skips anything
whose image path is already local.

## SEO & crawler files

- **`src/robots.txt`** — passed straight through to `_site/robots.txt`.
  Allows all crawlers and points them at the sitemap.
- **`src/sitemap.njk`** — builds `_site/sitemap.xml` at build time by
  looping over the same `collections.episodes` the homepage uses, plus the
  homepage itself. This means the sitemap **updates itself automatically**
  every time you add an episode file and push — there's no separate list
  to maintain by hand, and no way for it to drift out of sync with what's
  actually on the site.
- **`src/404.njk`** — a real 404 page, in the same visual language as the
  homepage (mascot, same type and color system), served whenever GitHub
  Pages can't find a matching path. Output as `_site/404.html`, which is
  the specific filename GitHub Pages looks for.
- **Meta tags (in `base.njk`'s `<head>`)** — every page gets a
  `<title>`, meta description, canonical URL, Open Graph and X/Twitter
  card tags (what Discord, Facebook, etc. use for link previews), and
  JSON-LD structured data for Google. On episode pages these come from
  the front matter automatically: `title`, `excerpt` as the description,
  and `coverImage` as the preview image. Pages without a cover fall back
  to `site.json`'s `description` and the site logo. Nothing to fill in
  by hand.

## Running it locally

```bash
npm install         # once, installs Eleventy
npm run serve        # local dev server, live-reloads on file changes
npm run build         # one-shot build into _site/ — this is what deploy runs
```

## Deploying (GitHub Pages)

`.github/workflows/deploy.yml` is a **GitHub Actions** workflow that builds
and publishes automatically on every push to `main`. No server to
maintain, patch, or pay for — GitHub rebuilds and republishes the whole
site on every push, and "hosting" is just files sitting in a
GitHub-managed static bucket.

```bash
git add .
git commit -m "Add Vol 51"
git push
```

That's it. From there, GitHub Actions automatically:

1. Spins up a temporary Linux runner
2. Checks the episode files, runs `npm run build`, and runs the browser
   tests on the result. **If anything fails, it stops here** and the live
   site stays as it was
3. Uploads the resulting `_site/` folder to GitHub Pages
4. Your live site updates within a few minutes — no manual deploy step,
   ever, and the sitemap in that build always reflects exactly what got
   pushed
5. Runs a quick browser test against the live site

## Automated tests

```bash
npm test                 # everything that runs before a deploy (about 2 minutes)
npm run test:content     # just the episode files (a few seconds)
npm run test:links       # every external link, about a minute
npm run test:live        # quick check of the live site
```

- **Episode files** (`test:content`) — missing or placeholder MEGA links,
  wrong dates, permalinks or volume numbers, missing covers, `nextShow`
  links to pages that don't exist, misspelled b2b artists, and links to
  sites not on the list in `scripts/check-content.mjs` (add new ones
  there). A set with no recording needs an explicit `items: []`.
- **Security** (`test:security`) — builds hostile episode files and
  confirms that no injected code runs.
- **Built site** (`test:site`) — broken internal links and images, meta
  tags, homepage and sitemap completeness, unexpected scripts or embeds.
- **Browser** (`test:browser`) — opens every page in Chrome at desktop and
  phone size and clicks through the cards, List / Grid buttons, header,
  footer and DJ links. Also covers the 404 page and accessibility. Needs
  Google Chrome installed, and `npm run build` first.
- **Weekly** (`weekly.yml`, Mondays) — every external link, known security
  holes in npm packages, and the live site. GitHub emails you if it fails.
  Links marked `???` couldn't be checked (usually rate limiting) and don't
  count as failures.

## Security

The site is static files, so there's no server, login or database to break
into. The remaining ways in are the content, the build and the accounts:

- Episode files are data only: HTML and template code are shown as text,
  JavaScript front matter is refused, and only `https://`, `http://` or
  on-site links are accepted.
- The Content-Security-Policy in `base.njk` makes browsers refuse any
  script that isn't a file in `src/js/`. Inline `<script>` code, embeds or
  a new outside service won't work until it's changed there.
- In GitHub Actions, only the deploy step can publish, and actions are
  pinned to exact commits. `.npmrc` stops npm packages from running install
  scripts.
- Whoever controls the GitHub account or the domain registrar account
  controls the site. Keep two-factor authentication on for both.

## Design notes

Colors, type, and layout are defined in `src/css/style.css`. The palette is
a deep violet-navy base with one magenta accent and one cyan accent (used
only for links). Headlines use "Unbounded," body text uses "Inter," both
loaded from Google Fonts in `base.njk`. The header banner spans the same
`980px` content column as the rest of the site and is centered; the Twitch
and Discord icons below it are recolored via a CSS mask so any SVG dropped
into `src/img/site/` picks up the site's palette automatically, regardless
of what colors are baked into the file itself.
