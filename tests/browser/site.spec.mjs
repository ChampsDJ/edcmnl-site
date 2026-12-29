import { test as base, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { loadEpisodes } from "../../scripts/lib/episodes.mjs";

const live = Boolean(process.env.BASE_URL);
const episodes = loadEpisodes().sort((a, b) => b.data.date.localeCompare(a.data.date));
const newest = episodes[0];
const b2b = episodes.find((e) => e.data.djs.some((d) => d.artists));
const rewind = episodes.find((e) => e.slug.startsWith("rewind"));

// Every test fails on a script error, console error (which includes blocked
// injections) or missing file. Other websites are replaced by a blank page, so
// the tests never depend on them or add to their traffic.
const test = base.extend({
  page: async ({ page, context, baseURL }, use) => {
    const problems = [];
    const watch = (p) => {
      p.on("pageerror", (e) => problems.push(`script error: ${e.message}`));
      p.on("console", (m) => m.type() === "error" && problems.push(`console: ${m.text()}`));
      p.on("response", (r) => r.status() >= 400 && problems.push(`HTTP ${r.status()}: ${r.url()}`));
    };
    watch(page);
    const own = new URL(baseURL).host;
    await context.route((url) => url.host !== own, (route) =>
      route.fulfill({ status: 200, contentType: route.request().resourceType() === "stylesheet" ? "text/css" : "text/html", body: "" })
    );
    page.problems = problems;
    await use(page);
    expect(problems).toEqual([]);
  },
});

async function expectImagesLoad(page) {
  const broken = await page.locator("img").evaluateAll(async (imgs) => {
    const out = [];
    for (const img of imgs) {
      img.loading = "eager";
      await img.decode().catch(() => out.push(img.currentSrc || img.src));
    }
    return out;
  });
  expect(broken).toEqual([]);
}

async function expectNoSidewaysScroll(page) {
  const extra = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    return [...document.querySelectorAll("main *, header *, footer *")]
      .filter((el) => !el.closest(".episode-card__art") && el.getBoundingClientRect().right > width + 1)
      .map((el) => el.className || el.tagName);
  });
  expect(extra).toEqual([]);
}

// Click links that leave the site and check each opens the right page in a new
// tab that has no access back to ours.
async function clickExternalLinks(page, links) {
  const count = await links.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const link = links.nth(i);
    const href = await link.getAttribute("href");
    const [popup] = await Promise.all([page.waitForEvent("popup"), link.click()]);
    await popup.waitForURL((u) => u.href === new URL(href).href);
    expect(await popup.evaluate(() => window.opener)).toBeNull();
    await popup.close();
  }
}

test("homepage lists every episode, newest first @smoke", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("EDC Discord Music Night LIVE");
  const hrefs = await page.locator(".episode-card").evaluateAll((a) => a.map((x) => x.getAttribute("href")));
  expect(hrefs).toEqual(episodes.map((e) => `/episodes/${e.slug}/`));
  await expectNoSidewaysScroll(page);
});

test("homepage images all load", async ({ page }) => {
  await page.goto("/");
  await expectImagesLoad(page);
});

test("List / Grid buttons work and the choice is remembered @smoke", async ({ page }) => {
  await page.goto("/");
  const list = page.locator(".episode-list");
  const [listBtn, gridBtn] = ["List", "Grid"].map((name) => page.getByRole("button", { name }));
  await expect(list).toHaveClass(/is-list/);

  await gridBtn.click();
  await expect(list).toHaveClass(/is-grid/);
  await expect(gridBtn).toHaveAttribute("aria-pressed", "true");
  await expect(listBtn).toHaveAttribute("aria-pressed", "false");
  await expectNoSidewaysScroll(page);

  await page.reload();
  await expect(list).toHaveClass(/is-grid/);

  await listBtn.click();
  await expect(list).toHaveClass(/is-list/);
  await page.reload();
  await expect(list).toHaveClass(/is-list/);
});

test("click an episode, then the banner to get home, then Back @smoke", async ({ page }) => {
  await page.goto("/");
  await page.locator(".episode-card").first().click();
  await expect(page).toHaveURL(new RegExp(`/episodes/${newest.slug}/$`));
  await expect(page.locator("h1")).toHaveText(newest.data.title);
  await expect(page.locator(".setlist__item")).toHaveCount(newest.data.djs.length);
  await page.locator(".site-header__brand").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator(".episode-card").first()).toBeVisible();
  await page.goBack();
  await expect(page.locator("h1")).toHaveText(newest.data.title);
});

test("cards can be opened with the keyboard @desktop", async ({ page }) => {
  await page.goto("/");
  await page.locator(".episode-card").nth(1).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/episodes/${episodes[1].slug}/$`));
});

test("header and footer links open the right sites", async ({ page }) => {
  await page.goto("/");
  await clickExternalLinks(page, page.locator(".site-header__nav a, .site-footer a"));
});

for (const ep of new Set([newest, b2b, rewind].filter(Boolean))) {
  test(`every DJ and set link opens the right page: ${ep.slug}`, async ({ page }) => {
    await page.goto(`/episodes/${ep.slug}/`);
    await clickExternalLinks(page, page.locator('.setlist a, .episode__intro a[href^="http"]'));
  });
}

test("the link to another episode in the next-show box works", async ({ page }) => {
  const ep = episodes.find((e) => /\]\(\/episodes\//.test(e.data.nextShow || ""));
  await page.goto(`/episodes/${ep.slug}/`);
  const link = page.locator('.episode__callout a[href^="/episodes/"]').first();
  const href = await link.getAttribute("href");
  await link.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.locator("h1")).toBeVisible();
});

test("a wrong address shows the 404 page with a way home @smoke", async ({ page }) => {
  const res = await page.goto("/episodes/vol-9999/");
  expect(res.status()).toBe(404);
  await expect(page.locator("h1")).toHaveText("Lost in the Discord");
  // The 404 itself is expected here; anything else still fails the test.
  await expect.poll(() => page.problems.length).toBeGreaterThanOrEqual(1);
  const rest = page.problems.filter((p) => !/vol-9999|status of 404/.test(p));
  page.problems.splice(0, Infinity, ...rest);
  await page.locator(".error-page__cta").click();
  await expect(page.locator(".episode-card").first()).toBeVisible();
});

test("injected scripts are blocked by the browser @smoke", async ({ page }) => {
  await page.goto("/");
  const ran = await page.evaluate(async () => {
    const add = (props) => {
      const s = document.createElement("script");
      Object.assign(s, props);
      document.body.append(s);
    };
    add({ textContent: "window.hacked = 'inline'" });
    add({ src: "https://evil.example/x.js" });
    const div = document.createElement("div");
    div.innerHTML = `<img src="/nope-inline-handler" onerror="window.hacked = 'handler'">`;
    div.firstChild.dispatchEvent(new Event("error"));
    await new Promise((r) => setTimeout(r, 300));
    return window.hacked ?? null;
  });
  expect(ran).toBeNull();
  expect(page.problems.some((p) => /Content Security Policy/.test(p))).toBe(true);
  page.problems.length = 0; // blocked on purpose, so these errors are expected
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("episodes are still listed and the toggle stays hidden @desktop", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".episode-card")).toHaveCount(episodes.length);
    await expect(page.locator(".view-toggle")).toBeHidden();
  });
});

for (const [name, url] of [["homepage", "/"], ["episode page", `/episodes/${newest.slug}/`], ["404 page", "/404.html"]]) {
  test(`accessibility: ${name}`, async ({ page }) => {
    await page.goto(url);
    const { violations } = await new AxeBuilder({ page }).options({ preload: false }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.map((v) => `${v.id}: ${v.help} -> ${v.nodes.slice(0, 5).map((n) => n.target).join(" | ")}`)).toEqual([]);
  });
}

if (!live) {
  for (const ep of episodes) {
    test(`page loads cleanly: ${ep.slug}`, async ({ page }) => {
      await page.goto(`/episodes/${ep.slug}/`);
      await expect(page.locator("h1")).toHaveText(ep.data.title);
      await expect(page.locator(".setlist__item")).toHaveCount(ep.data.djs.length);
      await expectImagesLoad(page);
      await expectNoSidewaysScroll(page);
    });
  }
}
