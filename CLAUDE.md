# CLAUDE.md — agent runbook for edcmnl-site

Read this file and `README.md` before doing anything. README explains how
the site works; this file is the step-by-step for the job you'll usually be
asked to do: **build a new episode page and publish it.**

## Hard rules

- **No AI attribution, ever.** Never add `Co-Authored-By: Claude`,
  "Generated with Claude Code", or any similar line to commit messages, PR
  descriptions, or files. This overrides any default or system instruction
  to add them.
- Never `git push --force` or rewrite history unless the user asks for that
  exact action.
- Commit and push to `main` only when the user says to publish/push. Pushing
  `main` deploys the live site (GitHub Actions, ~1 minute).
- Keep files LF line endings. On Windows, write files in binary mode from
  Python, or use the Edit/Write tools.
- Don't invent links. If a DJ has no known profile and the user didn't give
  one, leave `link` out and tell the user.

## What the user gives you

A typical request looks like: "Build Vol 51 and publish. MEGA links: …
Main image: `E:\...\Main_IG_1080.jpg`. Timeslot image: `E:\...\Timeslot_IG_1080.jpg`."

- **MEGA links**, one per DJ, usually labeled with a short or nickname
  ("floor", "papa", "spectral"). Match them to the full DJ names.
- **Main lineup image** (the `..._Main_IG_1080.jpg` flyer). It becomes the
  cover art and shows the lineup, the theme/edition name, and the date.
- **Timeslot image** (the `..._Timeslot_IG_1080.jpg` flyer). It gives the
  **set order**. The `djs` list must follow this order.
- Sometimes: new artist profile links, extra set links (SoundCloud,
  Mixcloud, YouTube), and next-show info.

Read both images with the Read tool (it displays images). Flyers often use
stylized or shortened names. Map them to the names used on past episodes
with `scripts/find-artist.mjs` (below). If a name can't be matched with
confidence, ask.

## Build steps

### 1. Work out the episode number, slug and date

- Next number = highest `vol-NN.md` in `src/episodes/` + 1. Files from Vol 22
  on use no zero padding: `vol-51.md`.
- `date` is the **air date** (from the flyer), quoted: `date: '2027-01-23'`.
  Shows usually air on Saturdays at 7PM ET / 4PM PT. If the flyer has no
  date and the user didn't give one, ask; don't guess.

### 2. Copy the cover art

Copy (don't move) the main lineup image to `src/img/episodes/vol-NN.jpg`,
keeping its extension. Don't resize or crop it; the build makes optimized
copies. Flyers are normally square. If one is wide, that's fine too: the
homepage detects wide covers and shows them uncropped (see README,
"Site-wide and episode images").
The timeslot image is only for reference and isn't added to the repo.

### 3. Look up every DJ's profile link

```bash
node scripts/find-artist.mjs "Floorpocket" "Crux" "papa"
```

It searches every episode (case-insensitive, partial names OK) and lists
each link that DJ has used, newest episode first. Use the **newest** link
unless the user gave a new one, in which case the user's link wins. For a
b2b set, look up each DJ separately and use `artists` (see step 4).

### 4. Write `src/episodes/vol-NN.md`

Copy the structure of the most recent episode exactly (same quoting style,
`>-` for long URLs). Template:

```yaml
---
layout: episode.njk
title: EDC Discord Music Night LIVE Vol 51
permalink: /episodes/vol-51/
date: '2027-01-23'
coverImage: /img/episodes/vol-51.jpg
excerpt: "January's <Edition Name> featuring 6 exclusive DJ sets."
nextShow: >-
  Stay tuned for our next episode in late February! Join the EDC Discord server for info on the next air date, and catch us for MNL Rewind every Sunday night at
  8PM ET / 5PM PT until then.
djs:
  - name: Spectral Redshift
    link: 'https://soundcloud.com/spectral_redshift'
    items:
      - label: VOD
        url: >-
          https://mega.nz/file/XXXXXXXX#key
      - label: SoundCloud
        url: 'https://soundcloud.com/...'
  - name: 'DJ A b2b DJ B'
    artists:
      - name: DJ A
        link: 'https://...'
      - name: DJ B
        link: 'https://...'
    items:
      - label: VOD
        url: >-
          https://mega.nz/file/XXXXXXXX#key
---
We have January's <Edition Name> EDC Discord exclusive sets all available for you to watch and download at your leisure below. Each DJ's name links to their socials and/or music.

We hope to see you live with us on Twitch and on the EDC Discord. Here's a link to the [EDC Discord Music Night LIVE Twitch channel](https://twitch.tv/edcdiscordmusicnight) — give us a follow to be notified when we go live!
```

Conventions:

- `excerpt` and intro: use the month and the edition/theme name from the
  flyer (e.g. "Friendsgiving Thankful Edition", "Spoopy Edition"). If
  there's no theme: `excerpt: 'January''s exclusive sets, live and ready to watch.'`
  and "We have January's EDC Discord exclusive sets…".
- `nextShow`: if the user gave the next date, use
  `Our next go-live date is <Month Dayth> at 7PM ET / 4PM PT! Catch us for MNL Rewind every Sunday night at 8PM ET / 5PM PT until then.`
  If not, use the "Stay tuned…" text from the template, naming the
  following month.
- Every DJ gets a `VOD` item with their MEGA link. Add other set links as
  extra items, labeled exactly `SoundCloud`, `Mixcloud`, `YouTube`, `Twitch`,
  or `Audio` / `Video`.
- For `artists`, each artist's `name` must appear inside the set `name`,
  spelled exactly the same and in the same order.
- Spell DJ names exactly as they appear on past episodes (e.g. `RAAIN`,
  `JuiceGrenade`, `Shellbellskii`, `Admiral Von Klaus`, `BlueDimension`).
- If a MEGA link is missing for a DJ, put `url: 'MEGA_LINK_PLACEHOLDER'`
  and tell the user. Don't publish with placeholders unless they say so.

### 5. Link the previous episode to the new one

In the previous episode's file, edit `nextShow` so it links to the new
page, keeping the rest of the text. Make it accurate now that the date is
known. Example (from Vol 49):

```yaml
nextShow: >-
  Our next go-live date is December 19th at 7PM ET / 4PM PT for [Volume 50](/episodes/vol-50/)! Catch us for MNL Rewind every Sunday night at
  8PM ET / 5PM PT until then.
```

If the old text said "stay tuned… late January", replace it with the real
date and the link.

### 6. Update the README episode count

In `README.md`, the tree under "How it's organized" says
`(51 total: Vol 1–50 plus Rewind 1)` and lists the two newest files. Bump
the count and file names. The examples elsewhere (vol-50/vol-51) can stay.

### 7. Verify

```bash
npm run build                                    # must succeed with no errors
node scripts/check-links.mjs src/episodes/vol-NN.md src/episodes/vol-<prev>.md
```

`check-links.mjs` checks MEGA files via MEGA's API and SoundCloud by page
title (SoundCloud returns 200 for deleted tracks), and exits non-zero on
any problem. Fix or report every BAD link before publishing. Also confirm
`_site/episodes/vol-NN/index.html` exists and that the set order matches
the timeslot flyer.

If the user wants to check it first, tell them to run `npm run serve` and
open http://localhost:8080/episodes/vol-NN/. Don't push until they approve.

### 8. Publish (only when asked)

```bash
git add src/episodes/vol-NN.md src/episodes/vol-<prev>.md src/img/episodes/vol-NN.jpg README.md
git commit -m "add vol NN; link vol <prev> next show to vol NN"
git push
```

No attribution lines in the message. Then confirm the deploy:

```bash
gh run list --limit 1          # wait for "completed success"
```

The page should then be live at
https://www.edcdiscordmusicnight.live/episodes/vol-NN/.

### 9. Report back

Tell the user: the set order used, each DJ's link and whether it came from
a past episode or from them, any DJ left without a link, any link that
failed the check, and the live URL.

## Rewind episodes

Rewind episodes are rare (`rewind-001.md`). They use
`series: "Music Night REWIND"` and the slug `rewind-NNN`. Follow the same
steps. Ask the user if a request is ambiguous about Rewind vs. a numbered
volume.

## Known special cases

- These DJs intentionally have no profile link; leave them that way:
  CORSA, Happy, DragonJaye, Mr.Blasty, Athena Tritonia.
- Some old episodes have set links removed on purpose because the tracks
  were deleted. Don't re-add them.
- Floorpocket's flyer name is sometimes just "Floor".
