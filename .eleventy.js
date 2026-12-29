const { DateTime } = require("luxon");

// Only allow link targets that can't run code: web links, or paths on this
// site. Anything else ("javascript:", "data:", "//other-site") stops the build.
function safeUrl(url) {
  const s = String(url ?? "").trim();
  if (/^https?:\/\/[^\s]+$/i.test(s) || /^\/(?![\/\\])[^\s]*$/.test(s)) return s;
  throw new Error(`Unsafe or invalid link: "${s}"`);
}

function noCodeFrontMatter() {
  throw new Error("Front matter must be plain YAML (start the file with ---), not code.");
}

module.exports = async function (eleventyConfig) {
  // --- Security: treat episode files as data, never as code ---
  // Front matter can otherwise be written as JavaScript (`---js`), which
  // would run on the build machine.
  eleventyConfig.setFrontMatterParsingOptions({
    engines: {
      js: noCodeFrontMatter,
      javascript: noCodeFrontMatter,
      jsLegacy: noCodeFrontMatter,
      node: noCodeFrontMatter,
    },
  });
  // Raw HTML in an episode's Markdown is shown as text, so a pasted
  // <script> or <iframe> can't reach the live site.
  eleventyConfig.amendLibrary("md", (lib) => lib.set({ html: false }));
  eleventyConfig.addFilter("safeUrl", safeUrl);
  // JSON for <script type="application/ld+json">. Escaping "<" keeps text
  // such as "</script>" from ending the block early.
  eleventyConfig.addFilter("jsonLd", (value) =>
    JSON.stringify(value ?? "").replace(/</g, "\\u003c")
  );

  // Responsive images: every <img> in the built HTML is resized at build
  // time into small WebP + JPEG copies (400/800/1500px wide) with a srcset,
  // so browsers download a ~50-150 KB image instead of the multi-MB
  // original. Originals in src/img stay untouched (and are still used for
  // link-preview meta tags). Add `eleventy:ignore` to an <img> to skip it.
  const { eleventyImageTransformPlugin } = await import("@11ty/eleventy-img");
  eleventyConfig.addPlugin(eleventyImageTransformPlugin, {
    formats: ["webp", "jpeg"],
    widths: [400, 800, 1500],
    urlPath: "/img/opt/",
    outputDir: "_site/img/opt/",
    htmlOptions: {
      imgAttributes: { loading: "lazy", decoding: "async" },
    },
  });

  // Static passthroughs
  eleventyConfig.addPassthroughCopy("src/css");
  eleventyConfig.addPassthroughCopy("src/js");
  eleventyConfig.addPassthroughCopy("src/img");
  eleventyConfig.addPassthroughCopy({ "src/CNAME": "CNAME" });
  eleventyConfig.addPassthroughCopy("src/robots.txt");

  // Inline markdown filter, e.g. for links in an episode's nextShow callout
  const md = require("markdown-it")({ html: false, linkify: false });
  eleventyConfig.addFilter("mdInline", (str) => md.renderInline(String(str || "")));

  // For b2b / multi-DJ sets: prints the set name with each artist's name
  // linked to that artist's profile, e.g. "DJ Panda b2b BlueDimension" with
  // both names clickable. Artists are matched in order, first occurrence.
  const escapeHtml = (s) =>
    String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  eleventyConfig.addFilter("linkArtists", (name, artists) => {
    let out = "";
    let rest = String(name || "");
    for (const artist of artists || []) {
      const i = rest.indexOf(artist.name);
      if (i === -1 || !artist.link) continue;
      out += escapeHtml(rest.slice(0, i)) +
        `<a href="${escapeHtml(safeUrl(artist.link))}">${escapeHtml(artist.name)}</a>`;
      rest = rest.slice(i + artist.name.length);
    }
    return out + escapeHtml(rest);
  });

  // Human readable date filter, e.g. "Saturday, September 12, 2026"
  eleventyConfig.addFilter("readableDate", (dateObj) => {
    return DateTime.fromJSDate(new Date(dateObj), { zone: "utc" }).toFormat(
      "cccc, LLLL d, yyyy"
    );
  });

  // Short date for meta / cards
  eleventyConfig.addFilter("shortDate", (dateObj) => {
    return DateTime.fromJSDate(new Date(dateObj), { zone: "utc" }).toFormat("LLL d, yyyy");
  });

  // Plain YYYY-MM-DD, used for the sitemap's <lastmod>
  eleventyConfig.addFilter("isoDate", (dateObj) => {
    return DateTime.fromJSDate(new Date(dateObj), { zone: "utc" }).toFormat("yyyy-LL-dd");
  });

  // Turns a local path ("/img/episodes/vol-47.jpg") into a full URL for
  // meta tags (og:image, canonical, etc). Leaves an already-absolute URL
  // (http:// or https://) untouched, so it's safe even if a cover image
  // is ever set to a remote link instead of a local file.
  eleventyConfig.addFilter("absoluteUrl", (url, base) => {
    if (!url) return url;
    if (/^https?:\/\//i.test(url)) return url;
    return base.replace(/\/$/, "") + url;
  });

  // Open every external link (http/https, not this site) in a new tab,
  // matching the header/footer links. Runs on all generated HTML, so it
  // covers set-list links, intro Markdown links, and nextShow links alike.
  eleventyConfig.addTransform("externalLinks", function (content) {
    if (!(this.page.outputPath || "").endsWith(".html")) return content;
    return content.replace(/<a\s+([^>]*href="https?:\/\/[^"]+"[^>]*)>/gi, (tag, attrs) => {
      if (/\btarget=/i.test(attrs)) return tag;
      if (/href="https?:\/\/(www\.)?edcdiscordmusicnight\.live[\/"]/i.test(attrs)) return tag;
      return `<a ${attrs} target="_blank" rel="noopener noreferrer">`;
    });
  });

  // Episodes collection: everything in src/episodes, newest first
  eleventyConfig.addCollection("episodes", (collectionApi) => {
    return collectionApi.getFilteredByGlob("src/episodes/*.md").sort((a, b) => {
      return new Date(b.data.date) - new Date(a.data.date);
    });
  });

  return {
    dir: {
      input: "src",
      includes: "_includes",
      data: "_data",
      output: "_site",
    },
    // Episode text is plain Markdown. Running it through a template engine
    // would let {{ ... }} in an episode file execute code during the build.
    markdownTemplateEngine: false,
    htmlTemplateEngine: "njk",
  };
};
