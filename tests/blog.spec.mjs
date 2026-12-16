// Checks of the blog: the article page, its blocks, then the overview. They check the frame, not the content: they run on
// samples (tests/articles.mjs) and take what they expect from the files of the article. No test names an article.
// The general page checks (language, fonts, spacing, links, link preview) are in site, spacing and preview.spec.mjs.
import { test, expect } from "@playwright/test";
import sharp from "sharp";
import { ARTICLES, ARTICLE_PAGES, HEAD_PAGES, SAMPLE_PAGES, newestWith } from "./articles.mjs";
import { titleLines, titleMeasure, widestWord } from "../src/lib/blog.ts";

const DESKTOP = "desktop-chrome";
// A quote with marked words.
const MARKED = /<Quote\b[^]*?<mark>[^]*?<\/Quote>/;
// Two long words.
const LONG_TITLE = "Zwischennutzung in Büroleerstand";
// Single words with many wide letters. In capitals, "ß" becomes "SS".
const WIDE_WORDS = ["Mammutmaßnahmen", "Wohnraummangel", "Wohnungsbau"];
// A no-break space is no place to break: number and word stay on one line.
const UNBROKEN = "8.700\u00a0Wohnungen";
// Longer than a line on a phone.
const LONG_WORDS = ["Wohnungsgenossenschaften", "Zweckentfremdungsverbot"];
const PHOTO_HEADS = HEAD_PAGES.filter((a) => a.coverKind === "photo");
const CHART_HEADS = HEAD_PAGES.filter((a) => a.coverKind === "chart");
// About what a 13 inch notebook and an iPhone show of a page between the bars of the browser.
const WINDOWS = [{ width: 1440, height: 760 }, { width: 390, height: 664 }];
// The sticky header covers the top of the window.
const HEADER = 64;
// The guide allows this many bars in a chart (docs/add-article.md).
const MOST_BARS = 10;

// The text is drawn, and nothing lies over it: each line answers at its middle.
async function expectReadable(locator) {
  // To the middle, away from the bars at the edges of the window.
  await locator.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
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

const setTitle = (page, title) =>
  page.locator("h1").evaluate((el, t) => {
    el.textContent = t.title;
    el.style.setProperty("--measure", t.measure);
    el.style.setProperty("--widest", t.widest);
    el.closest("[data-head]").style.setProperty("--lines", t.lines);
  }, { title, lines: titleLines(title), measure: titleMeasure(title), widest: widestWord(title) });

// White text on the brightest pictures there are: every picture in `root` turns white. Each text keeps 4.5:1.
async function expectContrastOnWhite(page, root, texts) {
  const areas = await page.evaluate(async ([root, texts]) => {
    const box = document.querySelector(root);
    box.querySelectorAll("source").forEach((el) => el.remove());
    for (const img of box.querySelectorAll("img")) {
      img.removeAttribute("srcset");
      img.loading = "eager";
      img.src = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='9' height='9'%3E%3Cpath fill='%23fff' d='M0 0h9v9H0z'/%3E%3C/svg%3E";
      await img.decode();
    }
    return [...box.querySelectorAll(texts)].map((el) => {
      const style = getComputedStyle(el);
      const colour = style.color;
      el.style.setProperty("color", "transparent", "important");
      const r = el.getBoundingClientRect();
      const [top, right, bottom, left] = ["Top", "Right", "Bottom", "Left"].map((side) => parseFloat(style[`padding${side}`]));
      // Dots of capital umlauts stand a little above the line.
      const dots = /^H\d$/.test(el.tagName) ? parseFloat(style.fontSize) * 0.08 : 0;
      return { colour, x: r.x + left, y: r.y + scrollY + top - dots, width: r.width - left - right, height: r.height - top - bottom + dots };
    });
  }, [root, texts]);
  expect(areas.length).toBeGreaterThan(0);
  for (const { colour, ...clip } of areas) {
    expect(colour).toBe("rgb(255, 255, 255)");
    const { channels } = await sharp(await page.screenshot({ clip, fullPage: true })).removeAlpha().stats();
    // The ground is grey, so the brightest pixel of a channel is the brightest pixel.
    const c = Math.max(...channels.map((ch) => ch.max)) / 255;
    const luminance = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    expect(1.05 / (luminance + 0.05)).toBeGreaterThanOrEqual(4.5);
  }
  await page.evaluate(([root, texts]) => {
    document.querySelector(root).querySelectorAll(texts).forEach((el) => el.style.removeProperty("color"));
  }, [root, texts]);
}

for (const a of HEAD_PAGES) {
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

  test(`${path}: the credit of the cover stands readable in the head`, async ({ page }) => {
    await page.goto(path);
    const credit = page.locator("[data-head] [data-credit]");
    await expect(credit).toHaveText(a.credit ? [a.credit] : []);
    if (a.credit) await expectReadable(credit);
  });
}

for (const { id, path, lang } of SAMPLE_PAGES) {
  test(`${path}: "read more" shows the newest other articles`, async ({ page }) => {
    await page.goto(path);
    const others = ARTICLES.filter((other) => other.id !== id).slice(0, 3)
      .map((other) => ARTICLE_PAGES.find((p) => p.id === other.id && p.lang === lang));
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
    }
    // The credit stands in the article the card leads to.
    await expect(section.locator("[data-credit]")).toHaveCount(0);
  });
}

// Review focus: a long title on the narrowest phone and on wide screens, with the web fonts and without.
for (const { path } of HEAD_PAGES) {
  for (const fonts of ["web fonts", "fallback fonts"]) {
    test(`${path}: a long title fits, ${fonts}`, async ({ page }, info) => {
      test.skip(info.project.name !== DESKTOP, "sets its own sizes");
      if (fonts === "fallback fonts") await page.route("**/*.woff2", (route) => route.abort());
      await page.goto(path);
      for (const title of [LONG_TITLE, ...WIDE_WORDS, UNBROKEN]) for (const width of [320, 390, 568, 1120, 1920, 2560]) {
        await setTitle(page, title);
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
            left: Math.min(...lines.map((r) => r.left)), count: lines.length,
            over: Math.max(...lines.map((r) => r.right)) - h1.getBoundingClientRect().right,
            top: h1.getBoundingClientRect().top - head.top, bottom: head.bottom - h1.getBoundingClientRect().bottom,
            hyphens: style.hyphens, wrap: style.overflowWrap, scroll: document.documentElement.scrollWidth,
          };
        });
        const where = `${title}, ${width} px`;
        expect(m.left, where).toBeGreaterThanOrEqual(0);
        expect(m.over, where).toBeLessThanOrEqual(0.5);
        expect(m.count, where).toBeLessThanOrEqual(2);
        expect(m.top, where).toBeGreaterThanOrEqual(0);
        expect(m.bottom, where).toBeGreaterThanOrEqual(0);
        expect(m.scroll, where).toBeLessThanOrEqual(width);
        expect([m.hyphens, m.wrap]).toEqual(["manual", "normal"]);
      }
    });
  }

}

for (const { path } of PHOTO_HEADS) {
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
        if (title) await setTitle(page, title);
        await expectContrastOnWhite(page, "[data-head]", "h1, [data-fact] > *, [data-credit]");
      }
    });
  }
}

for (const { path } of CHART_HEADS) {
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

// A picture is read as a whole, so nobody has to scroll inside it.
for (const { path } of CHART_HEADS) {
  for (const size of WINDOWS) {
    test(`${path}: title and chart, then each picture fit the window at ${size.width} × ${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      const head = await page.locator("[data-head]").evaluate((el) => el.getBoundingClientRect().bottom + scrollY);
      expect(head).toBeLessThanOrEqual(size.height);
      for (const picture of await page.locator("[data-text] > figure:has(img)").all()) {
        expect((await picture.boundingBox()).height).toBeLessThanOrEqual(size.height - HEADER);
      }
    });
  }

  test(`${path}: a chart with a long title fits the window too`, async ({ page }, info) => {
    test.skip(info.project.name !== DESKTOP, "sets its own size");
    await page.setViewportSize(WINDOWS[0]);
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    // The title takes a second line.
    await setTitle(page, "Wem gehören die Wohnungen in Frankfurt?");
    const head = await page.locator("[data-head]").evaluate((el) => el.getBoundingClientRect().bottom + scrollY);
    expect(head).toBeLessThanOrEqual(WINDOWS[0].height);
  });

  test(`${path}: the chart stays readable in a low window`, async ({ page }, info) => {
    test.skip(info.project.name !== DESKTOP, "sets its own size");
    await page.setViewportSize({ width: 568, height: 320 });
    await page.goto(path);
    for (const img of await page.locator("[data-head] img, [data-text] > figure img").all()) {
      expect((await img.boundingBox()).width).toBeGreaterThanOrEqual(320);
    }
  });
}

// Headings, punch lines and the closing question in large type. The browser replaces the text, so one article is enough.
for (const { path, lang } of ARTICLE_PAGES.slice(0, 2)) {
  // In every browser: Safari lets a German word overflow when it hyphenates it by the English word list.
  test(`${path}: long words in large type fit the column`, async ({ page }, info) => {
    await page.goto(path);
    for (const width of [320, 390, 1400]) for (const word of ["Erfahrungen", ...LONG_WORDS]) {
      await page.setViewportSize({ width, height: 900 });
      const blocks = await page.evaluate(async (word) => {
        const text = document.querySelector("[data-text]");
        text.innerHTML = `<h2>${word}</h2><p class="punch">${word}</p><p class="call">${word}</p>`;
        await document.fonts.ready;
        return [...text.children].map((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const boxes = [...range.getClientRects()];
          const lines = new Set(boxes.map((r) => Math.round(r.top))).size;
          return { over: Math.max(...boxes.map((r) => r.right)) - el.getBoundingClientRect().right, lines, boxes: boxes.length };
        });
      }, word);
      for (const [i, m] of blocks.entries()) {
        const where = `${["h2", "punch", "call"][i]}, ${word}, ${width} px`;
        expect(m.over, where).toBeLessThanOrEqual(0.5);
        if (word === "Erfahrungen") expect(m.lines, where).toBe(1);
        // German words break with a hyphen. Chrome draws it as a box of its own.
        else if (lang === "de" && info.project.name === DESKTOP) expect(m.boxes, where).toBe(2 * m.lines - 1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${word}, ${width} px`).toBeLessThanOrEqual(width);
    }
  });
}

// The building blocks, each on the newest article that uses it.
for (const lang of ["de", "en"]) {
  const openNewestWith = async (page, pattern, block) => {
    const article = newestWith(lang, pattern);
    test.skip(!article, `no article uses ${block}`);
    await page.goto(article.path);
  };

  test(`${lang}: the bars of a chart share one scale and one zero`, async ({ page }) => {
    await openNewestWith(page, /<Bars\b/, "Bars");
    const charts = await page.locator("[data-bars]").evaluateAll((els) => els.map((el) => {
      const { left, right } = el.querySelector("[data-plot]").getBoundingClientRect();
      const bars = [...el.querySelectorAll("[data-bar]")].map((bar) => {
        const box = bar.getBoundingClientRect();
        return { value: Number(bar.dataset.bar), left: box.left - left, right: box.right - left, width: box.width };
      });
      return { line: right - left, bars };
    }));
    expect(charts.length).toBeGreaterThan(0);
    for (const { line, bars } of charts) {
      const values = bars.map((bar) => bar.value);
      const low = Math.min(0, ...values);
      const scale = line / (Math.max(0, ...values) - low);
      for (const { value, left, right, width } of bars) {
        expect(width, `${value}`).toBeCloseTo(Math.abs(value) * scale, 0);
        expect(value < 0 ? right : left, `${value} begins at zero`).toBeCloseTo(-low * scale, 0);
      }
    }
  });

  for (const size of [...WINDOWS, { width: 320, height: 568 }]) {
    test(`${lang}: a chart with ${MOST_BARS} bars fits the window at ${size.width} × ${size.height}`, async ({ page }) => {
      // A chart with a filled part has another layout and few bars.
      await openNewestWith(page, /<Bars\b(?:(?!\bpart:|\/>)[^])*\/>/, "Bars without part");
      await page.setViewportSize(size);
      const chart = page.locator("[data-bars]:has([data-label])").first();
      // Every label takes two lines on a phone, the most the guide allows.
      await chart.evaluate((el, count) => {
        const list = el.querySelector("ul");
        while (list.children.length < count) list.append(list.lastElementChild.cloneNode(true));
        for (const label of list.querySelectorAll("[data-label]")) label.textContent = "Organisationen ohne Erwerbszweck";
        // As wide as four characters get.
        for (const number of list.querySelectorAll("b")) number.textContent = "+37%";
        list.style.setProperty("--digits", 4);
      }, MOST_BARS);
      await page.evaluate(() => document.fonts.ready);
      const m = await chart.evaluate((el) => {
        const box = (part) => part.getBoundingClientRect();
        return {
          height: box(el).height, right: box(el).right, scroll: document.documentElement.scrollWidth,
          rows: [...el.querySelectorAll("li")].map((li) => {
            const number = document.createRange();
            number.selectNodeContents(li.querySelector("b"));
            return {
              label: box(li.querySelector("[data-label]")).right, plot: box(li.querySelector("[data-plot]")).left,
              bar: box(li.querySelector("[data-bar]")).right, from: box(number).left, to: box(number).right,
            };
          }),
        };
      });
      // At 320 px the window is too low for ten bars. There only the width counts.
      if (size.width > 320) expect(m.height).toBeLessThanOrEqual(size.height - HEADER);
      expect(m.scroll).toBeLessThanOrEqual(size.width);
      // Label, bar and number stand side by side. None covers the next, and the number stays inside the chart.
      for (const row of m.rows) {
        expect(row.label).toBeLessThanOrEqual(row.plot);
        expect(row.from).toBeGreaterThanOrEqual(row.bar);
        expect(row.to).toBeLessThanOrEqual(m.right + 0.5);
      }
    });
  }

  test(`${lang}: three prints, the second in front in the middle`, async ({ page }, info) => {
    await openNewestWith(page, /<Collage\b/, "Collage");
    const prints = page.locator("[data-collage]").first().locator("figure");
    await expect(prints).toHaveCount(3);
    const [left, middle, right] = await prints.evaluateAll((els) => els.map((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    }));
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

  // What stands below a picture or a quote is printed and readable.
  for (const [block, pattern, line] of [
    ["the credit of a Figure", /<Figure\b[^>]*\scredit=/, "[data-text] > figure [data-credit]"],
    ["the credit of a Collage", /<Collage\b[^>]*\bcredit:/, "[data-collage] [data-credit]"],
    ["the origin of a Quote", /<Quote\b/, "[data-quote] figcaption"],
  ]) {
    test(`${lang}: ${block} stands readable below it`, async ({ page }) => {
      await openNewestWith(page, pattern, block);
      const lines = await page.locator(line).all();
      expect(lines.length).toBeGreaterThan(0);
      for (const text of lines) {
        await expect(text).toHaveText(/\S/);
        await expectReadable(text);
      }
    });
  }

  test(`${lang}: a quote is set in the serif, its first quotation mark large beside it`, async ({ page }) => {
    await openNewestWith(page, /<Quote\b/, "Quote");
    const quotes = await page.locator("[data-quote]").evaluateAll((els) => els.map((el) => {
      const quote = el.querySelector("blockquote");
      const mark = quote.querySelector("[data-open]");
      const line = document.createRange();
      line.selectNodeContents(quote);
      line.setStartAfter(mark);
      return {
        family: getComputedStyle(quote).fontFamily,
        text: quote.textContent,
        mark: mark.textContent,
        times: parseFloat(getComputedStyle(mark).fontSize) / parseFloat(getComputedStyle(quote).fontSize),
        gap: Math.min(...[...line.getClientRects()].map((r) => r.left)) - mark.getBoundingClientRect().right,
      };
    }));
    expect(quotes.length).toBeGreaterThan(0);
    for (const { family, text, mark, times, gap } of quotes) {
      expect(family).toMatch(/^Georgia,.*serif$/);
      // The large mark is part of the text, once, so a copied quote is complete.
      expect(mark).toBe(lang === "de" ? "„" : "“");
      expect(text.startsWith(mark)).toBe(true);
      expect(text[1]).not.toBe(mark);
      expect(times).toBeGreaterThan(3);
      expect(gap).toBeGreaterThanOrEqual(0);
    }
  });

  // Windows high contrast drops gradients. Without a ground of its own the marked text would have no contrast.
  test(`${lang}: marked words keep a ground in forced colours`, async ({ page }, info) => {
    test.skip(info.project.name !== DESKTOP, "only Chrome on the desktop can force colours here");
    await page.emulateMedia({ forcedColors: "active", colorScheme: "dark" });
    await openNewestWith(page, MARKED, "mark");
    const { ground, text } = await page.locator("[data-quote] mark").first().evaluate((el) => {
      const s = getComputedStyle(el);
      return { ground: s.backgroundColor, text: s.color };
    });
    expect(ground).not.toBe("rgba(0, 0, 0, 0)");
    expect(ground).not.toBe(text);
  });

  test(`${lang}: the sources have a heading`, async ({ page }) => {
    await openNewestWith(page, /<Sources\b/, "Sources");
    const sources = page.locator("[data-sources]");
    await expect(sources.getByRole("heading", { level: 2 })).toHaveText(lang === "de" ? "Quellen" : "Sources");
  });
}

// The overview: the newest article as the lead, two rows, then tiles.
const OVERVIEWS = [{ path: "/blog/", lang: "de" }, { path: "/en/blog/", lang: "en" }];
const PHOTO_LEAD = '[data-card="lead"][data-kind="photo"]';

// The lead as a photo or a chart. Its style hangs on this attribute alone, so the checks hold for any newest article.
const setLeadKind = (page, kind) => page.locator('[data-card="lead"]').evaluate((el, k) => { el.dataset.kind = k; }, kind);

const setLeadTitle = (page, title) =>
  page.locator('[data-card="lead"] h2').evaluate((el, t) => {
    el.textContent = t.title;
    el.style.setProperty("--widest", t.widest);
  }, { title, widest: widestWord(title) });

// One card of each size that is there. The effect is the same for all cards of a size.
const oneOfEachSize = async (page) => {
  const cards = ["lead", "row", "tile"].map((size) => page.locator(`[data-card="${size}"]`).first());
  const there = await Promise.all(cards.map((card) => card.count()));
  return cards.filter((_, i) => there[i]);
};

// Removes cards from the end, or repeats the last tile, until `count` cards are left.
const setCount = (page, count) =>
  page.locator("[data-blog]").evaluate((grid, n) => {
    while (grid.children.length > n) grid.lastElementChild.remove();
    while (grid.children.length < n) grid.append(grid.lastElementChild.cloneNode(true));
  }, count);

// With sizes, naturalWidth is the width the browser was told. It matches the width the picture is drawn with in its frame.
// A cropped photo is drawn wider than the frame.
async function expectFittingPicture(img) {
  await img.scrollIntoViewIfNeeded();
  await img.evaluate((el) => el.decode());
  const { told, drawn } = await img.evaluate((el) => {
    const frame = el.closest("a > *");
    const widths = [frame.clientWidth, frame.clientHeight * (el.naturalWidth / el.naturalHeight)];
    const photo = getComputedStyle(el).objectFit === "cover";
    return { told: el.naturalWidth, drawn: photo ? Math.max(...widths) : Math.min(...widths) };
  });
  expect(told / drawn).toBeGreaterThan(0.85);
  expect(told / drawn).toBeLessThan(1.15);
}

// How many cards stand on each line. From 640 px three tiles, from 900 px two rows. The last line fills up too.
function linesOf(count, width) {
  if (width < 640) return Array(count).fill(1);
  const rows = Math.min(count - 1, 2);
  const lines = width < 900 ? [1, ...Array(rows).fill(1)] : [1, rows];
  for (let left = count - 3; left > 0; left -= 3) lines.push(Math.min(left, 3));
  return lines.filter(Boolean);
}

for (const { path, lang } of OVERVIEWS) {
  const list = ARTICLE_PAGES.filter((a) => a.lang === lang);

  test(`${path}: newest first, each card is one link named by its title`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("h1")).toHaveText("Blog");
    const cards = page.locator("[data-card]");
    await expect(cards).toHaveCount(list.length);
    for (const [i, a] of list.entries()) {
      const card = cards.nth(i);
      await expect(card).toHaveAttribute("data-card", i === 0 ? "lead" : i < 3 ? "row" : "tile");
      await expect(card).toHaveAttribute("data-kind", a.coverKind);
      const link = card.locator("a");
      await expect(link).toHaveCount(1);
      await expect(link).toHaveAttribute("href", a.path);
      await expect(link).toHaveAccessibleName(a.title);
      await expect(card.getByRole("heading", { level: 2 })).toHaveText(a.title);
      await expect(card.locator("time")).toHaveAttribute("datetime", a.date);
      await expect(card.locator("img")).toHaveAttribute("alt", a.coverAlt);
      await expect(card.locator("img")).toHaveAttribute("loading", i === 0 ? "eager" : "lazy");
      // The tiles have no teaser.
      await expect(card.locator("p")).toHaveText(i < 3 ? [a.teaser] : []);
      for (const text of await card.locator("h2, p, time").all()) await expectReadable(text);
    }
    // The credits stand in the articles.
    await expect(page.locator("[data-blog] [data-credit]")).toHaveCount(0);
  });

  for (const width of [390, 640, 900, 1400]) {
    test(`${path}: the lines are full at ${width} px with any number of articles`, async ({ page }, info) => {
      test.skip(info.project.name !== DESKTOP, "sets its own sizes");
      await page.setViewportSize({ width, height: 900 });
      for (const count of [list.length, 9, 8, 7, 6, 5, 4, 3, 2, 1]) {
        await page.goto(path);
        await setCount(page, count);
        const { grid, cards } = await page.evaluate(() => {
          const box = (el) => {
            const { left, right, top, bottom, width, height } = el.getBoundingClientRect();
            return { left, right, top, bottom, width, height };
          };
          const grid = document.querySelector("[data-blog]");
          return {
            grid: box(grid),
            // The first child of the link is the frame of the picture.
            cards: [...grid.children].map((el) => ({
              ...box(el), size: el.dataset.card, pic: box(el.querySelector("a > :first-child")), title: box(el.querySelector("h2")),
            })),
          };
        });
        const lines = Object.values(Object.groupBy(cards, (card) => Math.round(card.top)));
        expect(lines.map((line) => line.length), `${count} cards`).toEqual(linesOf(count, width));
        for (const line of lines) {
          expect(line[0].left).toBeCloseTo(grid.left, 0);
          expect(line.at(-1).right).toBeCloseTo(grid.right, 0);
          for (const { size, pic, title, width: cardWidth } of line) {
            expect(cardWidth).toBeCloseTo(line[0].width, 0);
            if (size === "lead") continue;
            expect(pic.width / pic.height).toBeCloseTo(3 / 2, 1);
            expect(pic.top, "pictures of a line stand at one height").toBeCloseTo(line[0].pic.top, 0);
            // A row has its picture on the left. A tile alone on its line does too.
            if (width >= 640 && (size === "row" || line.length === 1)) expect(title.left).toBeGreaterThan(pic.right);
            else expect(title.top).toBeGreaterThan(pic.bottom);
          }
        }
      }
    });
  }

  test(`${path}: the lead is 25:12, 4:5 below 640 px, 2:3 below 480 px, and grows with its text`, async ({ page }, info) => {
    test.skip(info.project.name !== DESKTOP, "sets its own sizes");
    await page.goto(path);
    await setLeadKind(page, "photo");
    const sizes = () => page.locator(PHOTO_LEAD).evaluate((el) => {
      const pic = el.querySelector("img").getBoundingClientRect();
      const card = el.getBoundingClientRect();
      return { width: pic.width, height: pic.height, card: card.height, inside: el.querySelector("h2").getBoundingClientRect().top - pic.top };
    });
    const teaser = page.locator(`${PHOTO_LEAD} p`);
    await setLeadTitle(page, "Kurz");
    await teaser.evaluate((el) => { el.textContent = "Ein kurzer Satz."; });
    for (const [width, ratio] of [[320, 2 / 3], [479, 2 / 3], [480, 4 / 5], [639, 4 / 5], [640, 25 / 12], [1400, 25 / 12]]) {
      await page.setViewportSize({ width, height: 900 });
      const m = await sizes();
      expect(m.width / m.height, `${width}`).toBeCloseTo(ratio, 2);
    }
    await teaser.evaluate((el) => { el.textContent = "Ein kurzer Satz. ".repeat(30); });
    for (const width of [320, 640]) {
      await page.setViewportSize({ width, height: 900 });
      const m = await sizes();
      expect(m.height, `${width}`).toBeCloseTo(m.card, 0);
      expect(m.inside, `${width}`).toBeGreaterThan(80);
    }
    // A chart as the lead is not cropped, so it needs no tall box.
    await setLeadKind(page, "chart");
    const frame = await page.locator('[data-card="lead"] a > :first-child').boundingBox();
    await page.setViewportSize({ width: 320, height: 900 });
    const phone = await page.locator('[data-card="lead"] a > :first-child').boundingBox();
    expect(frame.width / frame.height).toBeCloseTo(25 / 12, 2);
    expect(phone.width / phone.height).toBeCloseTo(3 / 2, 2);
  });

  test(`${path}: the browser gets pictures in the size it draws`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("[data-card] img")).toHaveCount(list.length);
    for (const img of await page.locator("[data-card] img").all()) await expectFittingPicture(img);
  });

  test(`${path}: the photo of the lead fits every width`, async ({ page }, info) => {
    test.skip(info.project.name !== DESKTOP, "sets its own sizes");
    test.skip(list[0].coverKind !== "photo", "the newest article has a chart");
    for (const width of [320, 479, 480, 639, 640, 1400]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expectFittingPicture(page.locator(`${PHOTO_LEAD} img`));
    }
  });

  // The photo is wider than the tall lead on phones, so its height decides how many pixels it needs.
  test(`${path}: the photo of the lead is sharp`, async ({ page }) => {
    await page.goto(path);
    const img = page.locator(`${PHOTO_LEAD} img`);
    test.skip((await img.count()) === 0, "the newest article has a chart");
    await img.evaluate((el) => el.decode());
    const { loaded, largest, needed } = await img.evaluate((el) => {
      const sets = [el, ...el.parentElement.querySelectorAll("source")].map((s) => s.srcset).join(", ");
      const files = [...sets.matchAll(/(\S+) (\d+)w/g)].map(([, url, w]) => ({ url: new URL(url, location.href).href, w: Number(w) }));
      const drawn = Math.max(el.clientWidth, el.clientHeight * (el.naturalWidth / el.naturalHeight));
      return {
        loaded: files.find(({ url }) => url === el.currentSrc).w,
        largest: Math.max(...files.map(({ w }) => w)), needed: drawn * devicePixelRatio,
      };
    });
    expect(loaded).toBeGreaterThanOrEqual(Math.min(needed, largest) * 0.95);
  });

  test(`${path}: a card grows with a shadow, only with a real pointer`, async ({ page }, info) => {
    await page.goto(path);
    const state = (card) => card.evaluate((el) => {
      const styles = [el.querySelector("a"), ...el.querySelectorAll("a > *")].map((part) => getComputedStyle(part));
      return {
        width: el.querySelector("img").getBoundingClientRect().width,
        moved: styles.some((s) => s.transform !== "none"),
        shadow: styles.map((s) => s.boxShadow).filter((s) => s !== "none"),
        durations: styles.filter((s) => s.transitionProperty.includes("transform")).map((s) => s.transitionDuration),
        scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    const widths = info.project.name === DESKTOP ? [640, 900, 1400] : [page.viewportSize().width];
    for (const kind of ["photo", "chart"]) {
      await setLeadKind(page, kind);
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        for (const [i, card] of (await oneOfEachSize(page)).entries()) {
          await page.mouse.move(0, 0);
          await expect.poll(async () => (await state(card)).moved).toBe(false);
          const rest = await state(card);
          expect(rest.shadow).toEqual([]);
          await card.locator("img").hover();
          if (info.project.name !== DESKTOP) {
            const touched = await state(card);
            expect([touched.moved, touched.shadow]).toEqual([false, []]);
            continue;
          }
          const scale = i === 0 ? 1.02 : 1.05;
          await expect.poll(async () => (await state(card)).width / rest.width).toBeCloseTo(scale, 3);
          const grown = await state(card);
          expect(grown.shadow).toEqual(["rgba(0, 0, 0, 0.25) 0px 12px 32px 0px"]);
          expect(new Set(grown.durations)).toEqual(new Set(["0.3s, 0.3s"]));
          expect(grown.scroll, `${width}`).toBeLessThanOrEqual(0);
        }
      }
    }
  });

  test(`${path}: no card grows with reduced motion`, async ({ page }, info) => {
    test.skip(info.project.name !== DESKTOP, "touch never grows");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path);
    for (const kind of ["photo", "chart"]) {
      await setLeadKind(page, kind);
      for (const card of await oneOfEachSize(page)) {
        await card.locator("img").hover();
        const transforms = await card.locator("a, a > *").evaluateAll((els) => els.map((el) => getComputedStyle(el).transform));
        expect(new Set(transforms)).toEqual(new Set(["none"]));
      }
    }
  });

  test(`${path}: the focus frame of a card is black and 3 px wide`, async ({ page }, info) => {
    test.skip(info.project.name !== DESKTOP, "keyboard");
    await page.goto(path);
    await expect(page.locator("[data-card] a")).toHaveCount(list.length);
    for (const link of await page.locator("[data-card] a").all()) {
      await link.evaluate((el) => el.focus({ focusVisible: true }));
      await expect(link).toHaveCSS("outline", "3px solid rgb(17, 17, 17)");
    }
  });

  // Review focus: a long title on the narrowest phone, with the web fonts and without.
  for (const fonts of ["web fonts", "fallback fonts"]) {
    test(`${path}: a long title fits every card, ${fonts}`, async ({ page }, info) => {
      test.skip(info.project.name !== DESKTOP, "sets its own sizes");
      if (fonts === "fallback fonts") await page.route("**/*.woff2", (route) => route.abort());
      await page.goto(path);
      for (const kind of ["photo", "chart"]) for (const title of [LONG_TITLE, ...WIDE_WORDS, UNBROKEN]) {
        await setLeadKind(page, kind);
        await setLeadTitle(page, title);
        await page.locator("[data-card]:not([data-card=lead]) h2").evaluateAll((els, t) => els.forEach((el) => { el.textContent = t; }), title);
        for (const width of [320, 390, 568, 640, 900, 1400, 2560]) {
          await page.setViewportSize({ width, height: 900 });
          await page.evaluate(() => document.fonts.ready);
          const titles = await page.locator("[data-card] h2").evaluateAll((els) => els.map((el) => {
            // One rect per line, and one per hyphen. A word broken inside would add a line.
            const range = document.createRange();
            range.selectNodeContents(el);
            const lines = [...range.getClientRects()];
            const box = el.getBoundingClientRect();
            const card = el.closest("[data-card]").getBoundingClientRect();
            return {
              lines: new Set(lines.map((r) => Math.round(r.top))).size, over: Math.max(...lines.map((r) => r.right)) - box.right,
              top: box.top - card.top, bottom: card.bottom - box.bottom, hyphens: getComputedStyle(el).hyphens,
            };
          }));
          for (const [i, m] of titles.entries()) {
            const where = `${title}, ${kind}, ${width} px, card ${i + 1}`;
            expect(m.lines, where).toBeLessThanOrEqual(fonts === "web fonts" || i === 0 ? 2 : 3);
            expect(m.over, where).toBeLessThanOrEqual(0.5);
            expect(m.top, where).toBeGreaterThanOrEqual(0);
            expect(m.bottom, where).toBeGreaterThanOrEqual(0);
            // The lead breaks only between words. Long words in German rows and tiles break with a hyphen.
            expect(m.hyphens, where).toBe(i > 0 && lang === "de" ? "auto" : "manual");
          }
          expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}`).toBeLessThanOrEqual(width);
        }
      }
    });
  }

  test(`${path}: a long word fits a row and a tile, in German with a hyphen`, async ({ page }, info) => {
    await page.goto(path);
    const titles = page.locator("[data-card]:not([data-card=lead]) h2");
    let broken = 0;
    for (const word of LONG_WORDS) for (const width of [320, 640, 900, 1400]) {
      await page.setViewportSize({ width, height: 900 });
      const cards = await titles.evaluateAll(async (els, word) => {
        for (const el of els) el.textContent = word;
        await document.fonts.ready;
        return els.map((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const boxes = [...range.getClientRects()];
          const over = Math.max(...boxes.map((r) => r.right)) - el.getBoundingClientRect().right;
          return { over, lines: new Set(boxes.map((r) => Math.round(r.top))).size, boxes: boxes.length };
        });
      }, word);
      for (const { over, lines, boxes } of cards) {
        expect(over, `${word}, ${width} px`).toBeLessThanOrEqual(0.5);
        // Chrome draws a hyphen as a box of its own.
        if (lang === "de" && info.project.name === DESKTOP) expect(boxes, `${word}, ${width} px`).toBe(2 * lines - 1);
        if (lines > 1) broken += 1;
      }
    }
    expect(broken).toBeGreaterThan(0);
  });

  // Review focus: white text on the brightest picture there is.
  for (const width of [1400, 640, 320]) {
    test(`${path}: the lead keeps 4.5:1 on a white picture at ${width} px`, async ({ page }, info) => {
      test.skip(info.project.name !== DESKTOP, "sets its own size");
      // Tall, so the bar at the bottom of small windows covers no card.
      await page.setViewportSize({ width, height: 3000 });
      await page.goto(path);
      await setLeadKind(page, "photo");
      await page.evaluate(() => document.fonts.ready);
      for (const title of [null, LONG_TITLE]) {
        if (title) await setLeadTitle(page, title);
        await expectContrastOnWhite(page, PHOTO_LEAD, "h2, p, time");
      }
    });
  }

  test(`${path}: a chart as the lead stands whole on light grey, the text in black below`, async ({ page }) => {
    await page.goto(path);
    await setLeadKind(page, "chart");
    const lead = page.locator('[data-card="lead"]');
    const img = lead.locator("img");
    await img.evaluate((el) => el.decode());
    await expect(img).toHaveCSS("object-fit", "contain");
    await expect(img).toHaveCSS("object-position", "50% 50%");
    for (const text of await lead.locator("h2, p, time").all()) {
      await expect(text).toHaveCSS("color", "rgb(17, 17, 17)");
      await expectReadable(text);
      const box = await img.boundingBox();
      expect((await text.boundingBox()).y).toBeGreaterThanOrEqual(box.y + box.height);
    }
    // The margin left of the chart, at half height.
    await img.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    const at = await img.boundingBox();
    const clip = { x: at.x + 4, y: at.y + at.height / 2, width: 4, height: 4 };
    const { channels } = await sharp(await page.screenshot({ clip })).removeAlpha().stats();
    for (const [i, value] of [0xef, 0xee, 0xec].entries()) expect(Math.abs(channels[i].mean - value)).toBeLessThanOrEqual(1.5);
  });
}
