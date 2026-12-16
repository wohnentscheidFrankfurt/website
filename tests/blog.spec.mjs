// Checks of the article pages. They run for every article in both languages (tests/articles.mjs).
// The general page checks (language, fonts, spacing, link preview) are in site, spacing and preview.spec.mjs.
import { test, expect } from "@playwright/test";
import sharp from "sharp";
import { ARTICLES, ARTICLE_PAGES } from "./articles.mjs";

const DESKTOP = "desktop-chrome";
// The longest title of the first articles, and its measure (titleMeasure in src/lib/blog.ts).
const LONG_TITLE = "Zwischennutzung in Büroleerstand";
const LONG_MEASURE = 16;
const PHOTO_PAGES = ARTICLE_PAGES.filter((a) => a.coverKind === "photo");
const CHART_PAGES = ARTICLE_PAGES.filter((a) => a.coverKind === "chart");

// The text is drawn, and nothing lies over it: each line answers at its middle.
async function expectReadable(locator) {
  await locator.scrollIntoViewIfNeeded();
  await expect(locator).toBeVisible();
  const covered = await locator.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return [...range.getClientRects()].filter((r) => {
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return hit !== el && !el.contains(hit);
    }).length;
  });
  expect(covered).toBe(0);
}

// Credits written in the text file, in the order of the page: credit="…" on a Figure, credit: "…" in a Collage.
// Any other way to write one (braces, single quotes, a variable) is an error, so no credit is left unchecked.
function creditsIn(source) {
  const written = source.match(/\scredit\s*=|(?:^|[{,])\s*credit\s*[:}]/gm) ?? [];
  const read = [...source.matchAll(/\bcredit(?:=|:\s*)"([^"]+)"/g)].map((m) => m[1]);
  expect(read, 'write every credit as a plain string in double quotes: credit="…" or credit: "…"').toHaveLength(written.length);
  return read;
}

const setTitle = (page, title, measure) =>
  page.locator("h1").evaluate((el, t) => {
    el.textContent = t.title;
    el.style.setProperty("--measure", t.measure);
  }, { title, measure });

for (const a of ARTICLE_PAGES) {
  const { path, lang } = a;

  test(`${path}: head with title, cover, numbers and day`, async ({ page }) => {
    await page.goto(path);
    const head = page.locator("[data-head]");
    await expect(head).toHaveAttribute("data-cover", a.coverKind);
    await expect(head.locator("h1")).toHaveText(a.title);
    await expect(head.locator("img")).toHaveAttribute("alt", a.coverAlt);
    await expect(head.locator("[data-fact]")).toHaveCount(a.facts.length);
    for (const [i, fact] of a.facts.entries()) {
      for (const text of [fact.label, fact.value, fact.unit, fact.note].filter(Boolean)) {
        await expect(head.locator("[data-fact]").nth(i)).toContainText(text);
      }
    }
    const day = page.locator("main time").first();
    await expect(day).toHaveAttribute("datetime", a.date);
    const [year, month, date] = a.date.split("-").map(Number);
    const name = new Intl.DateTimeFormat(lang === "de" ? "de-DE" : "en-GB", { month: "long" }).format(new Date(year, month - 1, 15));
    await expect(day).toHaveText(lang === "de" ? `${date}. ${name} ${year}` : `${date} ${name} ${year}`);
  });

  test(`${path}: sources with links`, async ({ page }) => {
    await page.goto(path);
    const sources = page.locator("[data-sources]");
    if (a.recap && (await sources.count()) === 0) return;
    await expect(sources).toHaveCount(1);
    await expect(sources.getByRole("heading", { level: 2 })).toHaveText(lang === "de" ? "Quellen" : "Sources");
    const hrefs = await sources.locator("a").evaluateAll((els) => els.map((el) => el.getAttribute("href")));
    expect(hrefs.length).toBeGreaterThan(0);
  });

  test(`${path}: every credit stands readable at its picture`, async ({ page }) => {
    await page.goto(path);
    if (a.credit) {
      const credit = page.locator("[data-head] [data-credit]");
      await expect(credit).toHaveText(a.credit);
      await expectReadable(credit);
    }
    const credits = page.locator("[data-text] [data-credit]");
    expect(await credits.allTextContents()).toEqual(creditsIn(a.source));
    for (const credit of await credits.all()) await expectReadable(credit);
  });

  test(`${path}: every quote names its origin`, async ({ page }) => {
    await page.goto(path);
    const written = [...a.source.matchAll(/<Quote source="([^"]+)"/g)].map((m) => m[1]);
    const quotes = page.locator("[data-quote]");
    await expect(quotes).toHaveCount(a.source.match(/<Quote\b/g)?.length ?? 0);
    expect((await quotes.locator("figcaption").allTextContents()).map((text) => text.trim())).toEqual(written);
    for (const origin of await quotes.locator("figcaption").all()) await expectReadable(origin);
  });

  test(`${path}: "read more" shows the newest other articles`, async ({ page }) => {
    await page.goto(path);
    const others = ARTICLES.filter((other) => other.id !== a.id).slice(0, 3)
      .map(({ id }) => ARTICLE_PAGES.find((p) => p.id === id && p.lang === lang));
    const section = page.locator("[data-related]");
    await expect(section).toHaveCount(others.length ? 1 : 0);
    if (!others.length) return;
    await expect(section.getByRole("heading", { level: 2 })).toHaveText(lang === "de" ? "Weiterlesen" : "Read more");
    const cards = section.locator("[data-card]");
    await expect(cards).toHaveCount(others.length);
    for (const [i, other] of others.entries()) {
      const link = cards.nth(i).locator("a");
      await expect(link).toHaveCount(1);
      await expect(link).toHaveAttribute("href", other.path);
      await expect(link).toHaveAccessibleName(other.title);
      await expect(cards.nth(i).locator("[data-credit]")).toHaveCount(other.credit ? 1 : 0);
      if (other.credit) {
        await expect(cards.nth(i).locator("[data-credit]")).toHaveText(other.credit);
        await expectReadable(cards.nth(i).locator("[data-credit]"));
      }
    }
  });

  test(`${path}: no leftovers of the Instagram post`, async ({ page }) => {
    await page.goto(path);
    const text = await page.locator("main").evaluate((el) => el.textContent);
    for (const word of [/Kommentare/i, /comments/i, /Slide/i, /Link in Bio/i, /#\p{L}/u]) expect(text).not.toMatch(word);
  });
}

// Review focus: a long title on the narrowest phone and on wide screens, with the web fonts and without.
for (const { path } of PHOTO_PAGES) {
  for (const fonts of ["web fonts", "fallback fonts"]) {
    test(`${path}: a long title fits, ${fonts}`, async ({ page }, info) => {
      test.skip(info.project.name !== DESKTOP, "sets its own sizes");
      if (fonts === "fallback fonts") await page.route("**/*.woff2", (route) => route.abort());
      await page.goto(path);
      await setTitle(page, LONG_TITLE, LONG_MEASURE);
      for (const width of [320, 568, 1120, 1920, 2560]) {
        await page.setViewportSize({ width, height: 900 });
        await page.evaluate(() => document.fonts.ready);
        const m = await page.evaluate(() => {
          const h1 = document.querySelector("h1");
          const range = document.createRange();
          range.selectNodeContents(h1);
          // One rect per line. A word broken inside would add a line.
          const lines = [...range.getClientRects()];
          const head = document.querySelector("[data-head]").getBoundingClientRect();
          const style = getComputedStyle(h1);
          return {
            left: Math.min(...lines.map((r) => r.left)), right: Math.max(...lines.map((r) => r.right)), count: lines.length,
            top: h1.getBoundingClientRect().top - head.top, bottom: head.bottom - h1.getBoundingClientRect().bottom,
            hyphens: style.hyphens, wrap: style.overflowWrap, scroll: document.documentElement.scrollWidth,
          };
        });
        expect(m.left, `${width}`).toBeGreaterThanOrEqual(0);
        expect(m.right, `${width}`).toBeLessThanOrEqual(width - 16 + 1);
        expect(m.count, `${width}`).toBeLessThanOrEqual(2);
        expect(m.top, `${width}`).toBeGreaterThanOrEqual(0);
        expect(m.bottom, `${width}`).toBeGreaterThanOrEqual(0);
        expect(m.scroll, `${width}`).toBeLessThanOrEqual(width);
        expect([m.hyphens, m.wrap]).toEqual(["manual", "normal"]);
      }
    });
  }

  // Review focus: a phone held sideways. The head grows with its text.
  test(`${path}: title and numbers stand inside the head at 568 × 320`, async ({ page }, info) => {
    test.skip(info.project.name !== DESKTOP, "sets its own size");
    await page.setViewportSize({ width: 568, height: 320 });
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    const boxes = await page.evaluate(() => {
      const box = (el) => {
        const r = el.getBoundingClientRect();
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      };
      const head = document.querySelector("[data-head]");
      return { head: box(head), parts: [...head.querySelectorAll("h1, [data-fact] > *, [data-credit]")].map(box) };
    });
    for (const part of boxes.parts) {
      expect(part.top).toBeGreaterThanOrEqual(boxes.head.top);
      expect(part.bottom).toBeLessThanOrEqual(boxes.head.bottom);
      expect(part.left).toBeGreaterThanOrEqual(0);
      expect(part.right).toBeLessThanOrEqual(568);
    }
  });

  // Review focus: white text on the brightest picture there is. The ground belongs to the text box.
  for (const size of [{ width: 1400, height: 900 }, { width: 320, height: 640 }]) {
    test(`${path}: the text keeps 4.5:1 on a white picture at ${size.width} px`, async ({ page }, info) => {
      test.skip(info.project.name !== DESKTOP, "sets its own size");
      await page.setViewportSize(size);
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      for (const title of [null, LONG_TITLE]) {
        if (title) await setTitle(page, title, LONG_MEASURE);
        const areas = await page.evaluate(async () => {
          const head = document.querySelector("[data-head]");
          head.querySelectorAll("source").forEach((el) => el.remove());
          const img = head.querySelector("img");
          img.removeAttribute("srcset");
          img.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='9' height='9'%3E%3Cpath fill='%23fff' d='M0 0h9v9H0z'/%3E%3C/svg%3E";
          await img.decode();
          const texts = [...head.querySelectorAll("h1, [data-fact] > *, [data-credit]")];
          const colours = texts.map((el) => getComputedStyle(el).color);
          head.style.setProperty("color", "transparent", "important");
          // Dots of capital umlauts stand a little above the line.
          return texts.map((el, i) => {
            const r = el.getBoundingClientRect();
            const dots = el.tagName === "H1" ? parseFloat(getComputedStyle(el).fontSize) * 0.08 : 0;
            return { colour: colours[i], x: r.x, y: r.y + scrollY - dots, width: r.width, height: r.height + dots };
          });
        });
        for (const { colour, ...clip } of areas) {
          expect(colour).toBe("rgb(255, 255, 255)");
          const { channels } = await sharp(await page.screenshot({ clip, fullPage: true })).removeAlpha().stats();
          // The ground is grey, so the brightest pixel of a channel is the brightest pixel.
          const c = Math.max(...channels.map((ch) => ch.max)) / 255;
          const luminance = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
          expect(1.05 / (luminance + 0.05)).toBeGreaterThanOrEqual(4.5);
        }
        await page.evaluate(() => document.querySelector("[data-head]").style.removeProperty("color"));
      }
    });
  }
}

for (const { path } of CHART_PAGES) {
  test(`${path}: the title, then the whole chart on white`, async ({ page }) => {
    await page.goto(path);
    const img = page.locator("[data-head] img");
    await img.evaluate((el) => el.decode());
    const m = await page.evaluate(() => {
      const el = document.querySelector("[data-head] img");
      const box = el.getBoundingClientRect();
      const grounds = [];
      for (let up = el; up; up = up.parentElement) grounds.push(getComputedStyle(up).backgroundColor);
      return {
        ratio: box.width / box.height, natural: el.naturalWidth / el.naturalHeight, left: box.left, right: box.right,
        top: box.top, title: document.querySelector("h1").getBoundingClientRect().bottom, grounds,
      };
    });
    // Nothing is cut off: the box has the ratio of the picture.
    expect(m.ratio).toBeCloseTo(m.natural, 1);
    expect(m.left).toBeGreaterThanOrEqual(0);
    expect(m.right).toBeLessThanOrEqual(page.viewportSize().width);
    expect(m.top).toBeGreaterThanOrEqual(m.title);
    for (const ground of m.grounds) expect(["rgba(0, 0, 0, 0)", "rgb(255, 255, 255)"]).toContain(ground);
  });
}

// The building blocks, on the first article.
for (const path of ["/blog/wien/", "/en/blog/wien/"]) {
  test(`${path}: the bars share one scale`, async ({ page }) => {
    await page.goto(path);
    const widths = await page.locator("[data-bars] [data-bar]").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().width));
    expect(widths).toHaveLength(2);
    expect(widths[1] / widths[0]).toBeCloseTo(72 / 492, 2);
  });

  test(`${path}: three prints, the settlers in front in the middle`, async ({ page }, info) => {
    await page.goto(path);
    const prints = page.locator("[data-collage] figure");
    await expect(prints).toHaveCount(3);
    const [left, middle, right] = await prints.evaluateAll((els) => els.map((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    }));
    await expect(prints.nth(1)).toContainText("Josef Derbolav");
    if (info.project.name === DESKTOP) {
      expect(middle.left).toBeLessThan(left.right);
      expect(middle.right).toBeGreaterThan(right.left);
      expect(await prints.nth(1).evaluate((el) => Number(getComputedStyle(el).zIndex))).toBeGreaterThan(0);
    } else {
      // Phones: one below the other, none over the next.
      expect(middle.top).toBeGreaterThan(left.bottom - 16);
      expect(right.top).toBeGreaterThan(middle.bottom - 16);
    }
  });
}
