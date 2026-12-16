// Checks that hold for every page. Add new pages to PAGES. Blog articles join by themselves (tests/articles.mjs):
// the samples run everything. Every article runs what its own text can break: other origins, sideways scroll,
// one h1, its pair, links and anchors.
import { test, expect } from "@playwright/test";
import { readdirSync, readFileSync } from "node:fs";
import { ARTICLE_PAGES, ARTICLE_PAIRS, SAMPLE_PAGES } from "./articles.mjs";

const samples = (lang) => SAMPLE_PAGES.filter((a) => a.lang === lang).map(({ path }) => path);
const PAGES = ["/", "/veranstaltungen/", "/presse/", "/blog/", "/impressum/", "/datenschutz/", ...samples("de")];
// The English pages.
const PAGES_EN = ["/en/", "/en/events/", "/en/press/", "/en/blog/", "/en/imprint/", "/en/privacy/", ...samples("en")];
const OTHER_ARTICLES = ARTICLE_PAGES.filter((a) => !SAMPLE_PAGES.includes(a)).map(({ path }) => path);
const ORIGIN = "https://wohnentscheid-frankfurt.de";
// Short addresses that only Caddy serves (a redirect, no file in dist/). Read from the matchers `@x path /a /a/`.
const CADDY_ONLY = new Set([...readFileSync("server/Caddyfile", "utf8").matchAll(/^\s*@\w+ path (.+)$/gm)]
  .flatMap(([, paths]) => paths.trim().split(/\s+/)).map((path) => path.replace(/(?<=.)\/$/, "")));
// German page and English page of every pair that exists.
const COUNTERPART = { "/": "/en/", "/veranstaltungen/": "/en/events/", "/en/": "/", "/en/events/": "/veranstaltungen/",
  "/impressum/": "/en/imprint/", "/datenschutz/": "/en/privacy/", "/en/imprint/": "/impressum/",
  "/en/privacy/": "/datenschutz/", "/presse/": "/en/press/", "/en/press/": "/presse/", "/blog/": "/en/blog/", "/en/blog/": "/blog/",
  ...Object.fromEntries(ARTICLE_PAIRS.flatMap(([de, en]) => [[de, en], [en, de]])) };
// Pages with a meta description of their own. The others take the intro of the start page.
const DESCRIPTION = {
  "/blog/": "Unser Blog: Zahlen, Geschichte und Rückblicke. Es geht ums Wohnen, in Frankfurt und anderswo.",
  "/en/blog/": "Our blog: figures, history and look-backs. It is about housing, in Frankfurt and elsewhere.",
};
const NAME = { de: "EN – Show the English version", en: "DE – Deutsche Version anzeigen" };
const GERMAN_ONLY = ["Veranstaltungen", "Mitmachen", "Bleib informiert", " Uhr", "Einlass", "Startseite", "Datenschutz", "Impressum"];
// German names that stay on the two English legal pages: the binding note and the authority.
const LEGAL_EN_ALLOWED = {
  "/en/imprint/": ["Impressum"],
  "/en/privacy/": ["Datenschutz", "Der Hessische Beauftragte für Datenschutz und Informationsfreiheit",
    "datenschutz.hessen.de",
    "Bundesamt für Kartographie und Geodäsie", "Sozialraum Frankfurt"],
};
// Pages after sending the form: no band, not for search engines.
const NOINDEX_PAGES = ["/danke/", "/fehler/", "/bestaetigen/", "/en/thanks/", "/en/error/", "/en/confirm/"];
const WHITE = "rgb(255, 255, 255)";

for (const path of [...PAGES, ...PAGES_EN, ...NOINDEX_PAGES]) {
  const lang = path.startsWith("/en/") ? "en" : "de";
  test(`${path} has the right language, one h1 and the right robots meta`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(page.locator("h1")).toHaveCount(1);
    if (NOINDEX_PAGES.includes(path)) {
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
    } else {
      // Search engines may index every other page.
      await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    }
  });

  test(`${path} background is white`, async ({ page }) => {
    await page.goto(path);
    const colors = await page.evaluate(() =>
      [document.documentElement, document.body].map((el) => getComputedStyle(el).backgroundColor));
    expect(colors).toEqual([WHITE, WHITE]);
  });

  test(`${path} uses the brand fonts`, async ({ page }) => {
    await page.goto(path);
    const style = await page.evaluate(() => {
      const of = (el) => {
        const s = getComputedStyle(el);
        return { family: s.fontFamily, case: s.textTransform, stretch: parseFloat(s.fontStretch) };
      };
      // Skip visually hidden headings: the start page hides its h2 while the flyer shows.
      const seen = (el) => el.getBoundingClientRect().width > 1;
      const h2 = [...document.querySelectorAll("main h2")].find(seen);
      const bar = document.querySelector(".bar");
      return {
        h1: of(document.querySelector("h1")),
        h2: h2 && of(h2),
        bar: bar && of(bar),
        item: of(document.querySelector(".desktop-nav a")),
        body: getComputedStyle(document.body).fontFamily,
      };
    });
    // The events page has date bars and a visible h2. The start page has them only without a flyer.
    if (path === "/veranstaltungen/" || path === "/en/events/") {
      expect(style.bar).toBeTruthy();
      expect(style.h2).toBeTruthy();
    }
    // Headings and date bars: condensed capitals like the flyer.
    for (const el of [style.h1, style.h2, style.bar].filter(Boolean)) {
      expect(el.family).toContain("Archivo");
      expect(el.case).toBe("uppercase");
      expect(el.stretch).toBeLessThanOrEqual(75);
    }
    // Menu items: normal case and wider, so they do not look cramped.
    expect(style.item.family).toContain("Archivo");
    expect(style.item.case).toBe("none");
    expect(style.item.stretch).toBeGreaterThanOrEqual(80);
    expect(style.body).toContain("Mulish");
    // document.fonts.check() is true for undeclared families, so look at the loaded faces.
    const loaded = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replaceAll('"', ""));
    });
    expect(loaded).toContain("Archivo");
    expect(loaded).toContain("Mulish");
  });

  if (lang === "en") continue;
  test(`${path} has a footer with three columns and no link bar`, async ({ page }) => {
    await page.goto(path);
    const footer = page.locator("footer");
    await expect(footer).toBeVisible();
    await expect(footer.locator("nav")).toHaveCount(0);
    expect(await footer.evaluate((el) => el.firstElementChild?.className)).toContain("footer-columns");
    for (const name of ["Wohnentscheid Frankfurt", "Mitmachen", "Andere Plattformen"]) {
      await expect(footer.getByRole("heading", { name })).toBeVisible();
    }
    const first = footer.locator(".footer-columns section").first();
    await expect(first.getByRole("heading")).toHaveText("Wohnentscheid Frankfurt");
    await expect(first.locator("a")).toHaveText(["Startseite", "Veranstaltungen", "Blog", "Presse", "Impressum", "Datenschutz"]);
    await expect(first.getByRole("link", { name: "Blog" })).toHaveAttribute("href", "/blog/");
    await expect(first.getByRole("link", { name: "Presse" })).toHaveAttribute("href", "/presse/");
    await expect(first.getByRole("link", { name: "Impressum" })).toHaveAttribute("href", "/impressum/");
    await expect(first.getByRole("link", { name: "Datenschutz" })).toHaveAttribute("href", "/datenschutz/");
    await expectPlatforms(footer);
    const targets = await footer.locator('a[target="_blank"]')
      .evaluateAll((els) => els.map((el) => el.getAttribute("rel") ?? ""));
    for (const rel of targets) expect(rel).toContain("noopener");
    const image = await footer.evaluate((el) => getComputedStyle(el).backgroundImage);
    expect(image).toBe("none");
  });
}

for (const path of [...PAGES, ...PAGES_EN, ...NOINDEX_PAGES, ...OTHER_ARTICLES]) {
  test(`${path} loads nothing from other origins`, async ({ page, baseURL }) => {
    const foreign = [];
    page.on("request", (request) => {
      if (new URL(request.url()).origin !== new URL(baseURL).origin) foreign.push(request.url());
    });
    await page.goto(path, { waitUntil: "networkidle" });
    expect(foreign).toEqual([]);
  });

  test(`${path} has no horizontal scroll`, async ({ page }) => {
    await page.goto(path);
    // Measure with the web fonts. The fallback font is wider and overflows for a moment.
    await page.evaluate(() => document.fonts.ready);
    // The size of the project, then the narrowest phone.
    for (const size of [page.viewportSize(), { width: 320, height: 640 }]) {
      await page.setViewportSize(size);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${size.width} px`).toBeLessThanOrEqual(size.width);
    }
  });
}

test("every page has one h1, and its links lead to pages and anchors that exist", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop-chrome", "files, not layout: one browser is enough");
  // The map pages come from their own repo. They are only a target here.
  const isMap = (path) => path.includes("/sozialraum-frankfurt/");
  const files = new Set(readdirSync("dist", { recursive: true }).map((file) => `/${file}`));
  const html = [...files].filter((file) => file.endsWith("/index.html"));
  await page.goto("/");
  const pages = await page.evaluate((list) => list.map(({ path, source }) => {
    const doc = new DOMParser().parseFromString(source, "text/html");
    return {
      path, lang: doc.documentElement.lang, h1: doc.querySelectorAll("h1").length,
      ids: [...doc.querySelectorAll("[id]")].map((el) => el.id),
      // The pair of a page is a link too.
      links: [...doc.querySelectorAll('a[href], link[rel="alternate"]')].map((el) => el.getAttribute("href")),
      alternates: Object.fromEntries([...doc.querySelectorAll('link[rel="alternate"][hreflang]')]
        .map((el) => [el.getAttribute("hreflang"), el.getAttribute("href")])),
    };
  }), html.map((file) => ({ path: file.replace(/index\.html$/, ""), source: readFileSync(`dist${file}`, "utf8") })));
  const ids = new Map(pages.map((p) => [p.path, p.ids]));
  for (const { path } of ARTICLE_PAGES) expect([...ids.keys()]).toContain(path);
  for (const { path, lang, h1, links, alternates } of pages.filter((p) => !isMap(p.path))) {
    expect.soft([lang, h1], path).toEqual([path.startsWith("/en/") ? "en" : "de", 1]);
    // The language pair, for every page that has one (the pages after the form have none).
    if (COUNTERPART[path]) {
      const [de, en] = lang === "de" ? [path, COUNTERPART[path]] : [COUNTERPART[path], path];
      expect.soft(alternates, `${path} alternate links`).toEqual({ de: ORIGIN + de, en: ORIGIN + en, "x-default": ORIGIN + de });
    }
    for (const href of links) {
      const url = new URL(href, ORIGIN + path);
      if (url.origin !== ORIGIN) continue;
      const target = decodeURIComponent(url.pathname);
      const served = ids.has(target) || files.has(target) || CADDY_ONLY.has(target.replace(/(?<=.)\/$/, ""));
      expect.soft(served, `${path} links ${href}`).toBe(true);
      const anchor = decodeURIComponent(url.hash.slice(1));
      if (anchor && !isMap(target)) expect.soft(ids.get(target) ?? [], `${path} links ${href}`).toContain(anchor);
    }
  }
});

// Third column, like b-side: Instagram and GitHub, each with its icon in front of the name.
async function expectPlatforms(footer) {
  const third = footer.locator(".footer-columns section").nth(2);
  await expect(third.locator("a")).toHaveText(["Instagram", "GitHub"]);
  await expect(third.getByRole("link", { name: "Instagram" }))
    .toHaveAttribute("href", "https://www.instagram.com/wohnentscheidfrankfurt/");
  await expect(third.getByRole("link", { name: "GitHub" })).toHaveAttribute("href", "https://github.com/wohnentscheidFrankfurt");
  const first = await third.locator("a").evaluateAll((els) => els.map((el) => el.firstElementChild?.tagName));
  expect(first).toEqual(["svg", "svg"]);
}

for (const path of [...PAGES_EN, "/en/thanks/", "/en/error/", "/en/confirm/"]) {
  test(`${path} has an English footer with three columns and no link bar`, async ({ page }) => {
    await page.goto(path);
    const footer = page.locator("footer");
    await expect(footer).toBeVisible();
    await expect(footer.locator("nav")).toHaveCount(0);
    await expect(page.locator("nav.desktop-nav")).toHaveAttribute("aria-label", "Main menu");
    await expect(page.locator("#menu-close")).toHaveAttribute("aria-label", "Close menu");
    for (const name of ["Wohnentscheid Frankfurt", "Get involved", "Other platforms"]) {
      await expect(footer.getByRole("heading", { name })).toBeVisible();
    }
    const first = footer.locator(".footer-columns section").first();
    await expect(first.locator("a")).toHaveText(["Home", "Events", "Blog", "Press", "Imprint", "Privacy"]);
    await expect(first.getByRole("link", { name: "Blog" })).toHaveAttribute("href", "/en/blog/");
    await expect(first.getByRole("link", { name: "Press" })).toHaveAttribute("href", "/en/press/");
    await expect(first.getByRole("link", { name: "Imprint" })).toHaveAttribute("href", "/en/imprint/");
    await expect(first.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/en/privacy/");
    await expect(footer.getByRole("link", { name: "Write to us" })).toHaveAttribute("href", "/en/#get-involved");
    await expectPlatforms(footer);
    const targets = await footer.locator('a[target="_blank"]')
      .evaluateAll((els) => els.map((el) => el.getAttribute("rel") ?? ""));
    for (const rel of targets) expect(rel).toContain("noopener");
  });
}

for (const path of [...PAGES, ...PAGES_EN]) {
  const lang = path.startsWith("/en/") ? "en" : "de";
  test(`${path} links its pair with hreflang and has a switch`, async ({ page }) => {
    await page.goto(path);
    const german = lang === "de" ? path : COUNTERPART[path];
    const english = lang === "en" ? path : COUNTERPART[path];
    const links = await page.locator('head link[rel="alternate"][hreflang]')
      .evaluateAll((els) => Object.fromEntries(els.map((el) => [el.hreflang, el.getAttribute("href")])));
    expect(links).toEqual({ de: ORIGIN + german, en: ORIGIN + english, "x-default": ORIGIN + german });
    const link = page.locator("header [data-lang-switch]");
    await expect(link).toHaveAttribute("href", COUNTERPART[path]);
    await expect(link).toHaveAttribute("hreflang", lang === "de" ? "en" : "de");
    await expect(link).toHaveAttribute("lang", lang === "de" ? "en" : "de");
    await expect(link).toHaveAccessibleName(NAME[lang]);
  });
}

for (const path of NOINDEX_PAGES) {
  test(`${path} has no hreflang links`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('link[rel="alternate"]')).toHaveCount(0);
  });
}

for (const path of [...PAGES_EN, "/en/thanks/", "/en/error/", "/en/confirm/"]) {
  test(`${path} shows no German words and links English pages`, async ({ page }) => {
    await page.goto(path);
    // Title, text and credits of an article are content. German names may stand in them.
    await page.evaluate(() => document.querySelectorAll("[data-head], [data-text], [data-card]").forEach((el) => el.remove()));
    let text = await page.locator("body").evaluate((el) => el.innerText);
    // Text marked German stays German on purpose, e.g. the headlines on the press page.
    for (const german of await page.locator('body [lang="de"]').allInnerTexts()) text = text.replaceAll(german, "");
    for (const allowed of LEGAL_EN_ALLOWED[path] ?? []) text = text.replaceAll(allowed, "");
    for (const word of GERMAN_ONLY) expect(text).not.toContain(word);
    const footer = page.locator("footer");
    const hrefs = await footer.locator(".footer-columns a")
      .evaluateAll((els) => els.map((el) => el.getAttribute("href")));
    for (const href of ["/en/events/", "/en/imprint/", "/en/privacy/", "/en/#get-involved"]) {
      expect(hrefs).toContain(href);
    }
    for (const href of hrefs.filter((h) => h.startsWith("/"))) expect(href.startsWith("/en/")).toBe(true);
  });
}

// Link preview (Open Graph): every page built by Astro, both languages, noindex pages too.
async function previewTags(page) {
  return page.evaluate(() => {
    const all = {};
    for (const el of document.head.querySelectorAll("meta[property], meta[name]")) {
      const key = el.getAttribute("property") ?? el.getAttribute("name");
      all[key] = el.getAttribute("content");
    }
    return all;
  });
}

// What every page has in common.
async function expectPreviewFrame(page, meta, path, lang) {
  expect(meta["og:site_name"]).toBe("Wohnentscheid Frankfurt");
  expect(meta["og:title"]).toBe(await page.title());
  expect(meta["og:url"]).toBe(ORIGIN + path);
  expect(meta["og:locale"]).toBe(lang === "de" ? "de_DE" : "en_GB");
  expect(meta["og:locale:alternate"]).toBe(lang === "de" ? "en_GB" : "de_DE");
  expect(meta["og:description"]).toBe(meta["description"]);
  // Absolute and https on our origin: apps ignore relative picture URLs.
  expect(meta["og:image"].startsWith(`${ORIGIN}/_astro/`)).toBe(true);
  expect(meta["og:image"]).toMatch(/\.jpe?g$/);
  expect(meta["og:image:type"]).toBe("image/jpeg");
  expect(meta["og:image:width"]).toBe("1200");
  expect(meta["og:image:height"]).toBe("630");
  expect(meta["twitter:card"]).toBe("summary_large_image");
}

// Standard pages: picture and texts (but for DESCRIPTION) come from the start page of the same language: its drawing, its red logo and its intro.
const isArticle = (path) => ARTICLE_PAIRS.flat().includes(path);
for (const path of [...PAGES, ...PAGES_EN, ...NOINDEX_PAGES].filter((p) => !isArticle(p))) {
  const lang = path.startsWith("/en/") ? "en" : "de";
  test(`${path} has the link preview of the start page`, async ({ page }) => {
    await page.goto(lang === "en" ? "/en/" : "/");
    const intro = (await page.locator("[data-intro] p").innerText()).trim();
    const logoAlt = await page.locator("h1 img").getAttribute("alt");
    const drawingAlt = await page.locator("[data-hero] .stage img").getAttribute("alt");
    // One picture for every page and both languages.
    const startImage = await page.locator('meta[property="og:image"]').getAttribute("content");
    await page.goto(path);
    const meta = await previewTags(page);
    await expectPreviewFrame(page, meta, path, lang);
    expect(meta["og:type"]).toBe("website");
    expect(meta["description"]).toBe(DESCRIPTION[path] ?? intro);
    expect(meta["og:image"].startsWith(`${ORIGIN}/_astro/preview.`)).toBe(true);
    expect(meta["og:image"]).toBe(startImage);
    expect(meta["og:image:alt"]).toBe(`${logoAlt}. ${drawingAlt}`);
  });
}

// Articles: their own title, teaser and picture.
for (const { path, lang, title, teaser, coverAlt } of SAMPLE_PAGES) {
  test(`${path} has its own link preview`, async ({ page }) => {
    await page.goto(lang === "en" ? "/en/" : "/");
    const startImage = await page.locator('meta[property="og:image"]').getAttribute("content");
    await page.goto(path);
    const meta = await previewTags(page);
    await expectPreviewFrame(page, meta, path, lang);
    expect(meta["og:type"]).toBe("article");
    expect(meta["og:title"]).toBe(`${title} – Wohnentscheid Frankfurt`);
    expect(meta["description"]).toBe(teaser);
    expect(meta["og:image"]).not.toBe(startImage);
    expect(meta["og:image:alt"]).toBe(coverAlt);
  });
}

test("every article has its own preview picture", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop-chrome", "files, not layout: one browser is enough");
  const owner = new Map();
  for (const { path, id } of ARTICLE_PAGES) {
    await page.goto(path);
    const url = await page.locator('meta[property="og:image"]').getAttribute("content");
    const picture = (await (await page.request.get(url.replace(ORIGIN, ""))).body()).toString("base64");
    // The German and the English page of an article may share one picture.
    expect(owner.get(picture) ?? id, `${path} shows the picture of another article`).toBe(id);
    owner.set(picture, id);
  }
});
