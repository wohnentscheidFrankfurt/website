// Checks of the press page in both languages (docs/architecture.md, Content: press).
import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";

const PATHS = { de: "/presse/", en: "/en/press/" };
const DESKTOP = "desktop-chrome";
const INK = "rgb(17, 17, 17)";
const TEXT = "rgb(29, 27, 23)";
// The colours of the table on b-side.ms/quartier, in its order.
const COLOURS = ["#ccffcc", "#ccffff", "#ccccff", "#ffcccc", "#ffffcc"];
const SOURCE = readFileSync("src/content/press.yaml", "utf8");
const IDS = [...SOURCE.matchAll(/^- id: (\S+)$/gm)].map((m) => m[1]);
// Language of each report: its `lang`, German when the entry has none.
const LANGS = Object.fromEntries(SOURCE.split(/^(?=- id: )/m).slice(1).map((block) =>
  [block.match(/^- id: (\S+)$/m)[1], block.match(/^\s+lang: (\w+)$/m)?.[1] ?? "de"]));
const CONTACT = {
  de: {
    title: "Presseanfragen",
    text: "Ihr wollt über uns berichten? Schreibt uns. Wir antworten schnell.",
    button: "Schreibt uns",
    href: "mailto:info@wohnentscheid-frankfurt.de?subject=Presseanfrage",
  },
  en: {
    title: "Press enquiries",
    text: "Want to report on us? Write to us. We answer quickly.",
    button: "Write to us",
    href: "mailto:info@wohnentscheid-frankfurt.de?subject=Press%20enquiry",
  },
};
const clips = (page) => page.locator("ul[data-press] > li");

for (const [lang, path] of Object.entries(PATHS)) {
  test(`${path}: h1, title, no h2 before the clippings`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("h1")).toHaveText(lang === "de" ? "Presse" : "Press");
    await expect(page).toHaveTitle(lang === "de" ? "Presse – Wohnentscheid Frankfurt" : "Press – Wohnentscheid Frankfurt");
    await expect(page.locator("main h2")).toHaveCount(1);
    await expect(page.locator("[data-press-contact] h2")).toHaveCount(1);
  });

  test(`${path}: one clipping per report, newest first`, async ({ page }) => {
    await page.goto(path);
    await expect(clips(page)).toHaveCount(IDS.length);
    const days = await clips(page).evaluateAll((els) => els.map((el) => el.dataset.day));
    expect(days).toEqual([...days].sort().reverse());
    const ids = await clips(page).evaluateAll((els) => els.map((el) => el.dataset.pressEntry));
    expect([...ids].sort()).toEqual([...IDS].sort());
  });

  test(`${path}: reports of the same day keep the order of the file`, async ({ page }) => {
    await page.goto(path);
    const ids = await clips(page).evaluateAll((els) => els.map((el) => el.dataset.pressEntry));
    const day = (id) => id.slice(0, 10);
    for (const [a, b] of [["2026-11-12-fr", "2026-11-12-entwicklungsstadt"], ["2026-09-24-fr-interview", "2026-09-24-fr-hintergrund"]]) {
      expect(day(a)).toBe(day(b));
      expect(IDS.indexOf(a)).toBeLessThan(IDS.indexOf(b));
      expect(ids.indexOf(a)).toBeLessThan(ids.indexOf(b));
    }
  });

  test(`${path}: paper colours follow the b-side table`, async ({ page }) => {
    await page.goto(path);
    // The build may shorten "#ccffcc" to "#cfc": compare the colours as the browser resolves them.
    const resolve = (values) => page.evaluate((list) => list.map((value) => {
      const probe = document.createElement("i");
      probe.style.color = value;
      document.body.append(probe);
      const rgb = getComputedStyle(probe).color;
      probe.remove();
      return rgb;
    }), values);
    const colours = await clips(page).evaluateAll((els) =>
      els.map((el) => getComputedStyle(el).getPropertyValue("--clip").trim()));
    expect(await resolve(colours)).toEqual(await resolve(IDS.map((_, i) => COLOURS[i % 5])));
  });

  test(`${path}: each clipping links its article in the same tab`, async ({ page }) => {
    await page.goto(path);
    const links = clips(page).locator("a");
    await expect(links).toHaveCount(IDS.length);
    for (const link of await links.all()) {
      expect(await link.getAttribute("href")).toMatch(/^https:\/\//);
      expect(await link.getAttribute("target")).toBeNull();
      await expect(link.locator(".arrow")).toHaveAttribute("aria-hidden", "true");
    }
  });

  test(`${path}: date lines`, async ({ page }) => {
    await page.goto(path);
    const line = (id) => page.locator(`li[data-press-entry="${id}"] .date`);
    if (lang === "de") {
      await expect(line("2026-10-02-faz-podcast")).toContainText("2. Oktober 2026 · Podcast, ab 3:17");
      await expect(line("2026-10-01-faz")).toContainText("1. Oktober 2026 · Artikel · FAZ+");
    } else {
      await expect(line("2026-10-02-faz-podcast")).toContainText("2 October 2026 · Podcast, from 3:17");
      await expect(line("2026-09-24-fr-hintergrund")).toContainText("24 September 2026 · Background");
    }
  });

  test(`${path}: outlet and headline carry lang where the report's language differs from the page`, async ({ page }) => {
    await page.goto(path);
    for (const part of [".outlet", ".hl"]) {
      const found = await clips(page).evaluateAll((els, sel) =>
        els.map((el) => [el.dataset.pressEntry, el.querySelector(sel).getAttribute("lang")]), part);
      expect(found).toEqual(found.map(([id]) => [id, LANGS[id] === lang ? null : LANGS[id]]));
    }
    await expect(clips(page).locator(".date[lang]")).toHaveCount(0);
  });

  test(`${path}: all clipping text is #1d1b17`, async ({ page }) => {
    await page.goto(path);
    const colours = await clips(page).locator(".outlet, .hl, .date").evaluateAll((els) =>
      [...new Set(els.map((el) => getComputedStyle(el).color))]);
    expect(colours).toEqual([TEXT]);
  });

  test(`${path}: three columns from 720 px, one below`, async ({ page }) => {
    const lefts = () => clips(page).evaluateAll((els) => els.map((el) => el.offsetLeft));
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.goto(path);
    expect(new Set((await lefts()).slice(0, 3)).size).toBe(3);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(new Set(await lefts()).size).toBe(1);
  });

  test(`${path}: no word breaks and nothing is cut off, from 320 to 1400 px`, async ({ page }) => {
    await page.goto(path);
    for (const width of [320, 390, 720, 768, 820, 900, 1024, 1400]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => document.fonts.ready);
      const problems = await clips(page).locator(".outlet, .hl").evaluateAll((els) => els.flatMap((el) => {
        const found = [];
        if (el.scrollWidth > el.clientWidth) found.push(`too wide: ${el.textContent}`);
        const node = el.firstChild;
        // Every word stands on one line: a word that wraps has two client rects.
        // A break after a hyphen ("Rhein-|Main") is fine, so the parts between hyphens count as words.
        for (const match of node.textContent.matchAll(/[^\s-]+/g)) {
          const range = document.createRange();
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          if (range.getClientRects().length > 1) found.push(`split: ${match[0]}`);
        }
        return found;
      }));
      expect(problems, `at ${width} px`).toEqual([]);
    }
  });

  test(`${path}: date lines wrap cleanly in narrow columns`, async ({ page }) => {
    await page.goto(path);
    // The tilt moves the words of one line up or down. It does not change where lines break.
    await page.addStyleTag({ content: "li[data-press-entry] { rotate: none !important; }" });
    for (const width of [320, 390, 720, 768, 820, 900, 1024, 1400]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => document.fonts.ready);
      const lines = await clips(page).locator(".date").evaluateAll((els) => els.flatMap((el) => {
        // The words of the line with their vertical position, split at every kind of space.
        const words = [];
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          for (const match of node.textContent.matchAll(/[^\s]+/g)) {
            const range = document.createRange();
            range.setStart(node, match.index);
            range.setEnd(node, match.index + match[0].length);
            words.push({ word: match[0], top: range.getClientRects()[0].top });
          }
        }
        const rows = [];
        for (const { word, top } of words) {
          const row = rows.at(-1);
          if (row && Math.abs(row.top - top) < 2) row.words.push(word);
          else rows.push({ top, words: [word] });
        }
        return rows.map((row) => row.words);
      }));
      for (const words of lines) {
        expect(words, `at ${width} px: the arrow stands alone`).not.toEqual(["↗"]);
        expect(["·", "ab", "from"], `at ${width} px: ${words.join(" ")}`).not.toContain(words.at(-1));
      }
    }
  });

  test(`${path}: no horizontal scroll at 320 px`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });

  test(`${path}: the focus ring of a clipping is not cut off`, async ({ page }) => {
    await page.goto(path);
    const link = clips(page).first().locator("a");
    await link.focus();
    const style = await link.evaluate((el) => {
      const s = getComputedStyle(el);
      return { outline: `${s.outlineStyle} ${s.outlineWidth}`, clip: s.clipPath };
    });
    expect(style).toEqual({ outline: "solid 2px", clip: "none" });
  });

  test(`${path}: contact block`, async ({ page }) => {
    await page.goto(path);
    const block = page.locator("[data-press-contact]");
    await expect(block.locator("h2")).toHaveText(CONTACT[lang].title);
    await expect(block).toContainText(CONTACT[lang].text);
    const mail = block.locator("a.press-mail");
    await expect(mail).toHaveText(CONTACT[lang].button);
    await expect(mail).toHaveAttribute("href", CONTACT[lang].href);
    await expect(mail.locator("svg")).toHaveAttribute("aria-hidden", "true");
    await expect(block).toContainText("info@wohnentscheid-frankfurt.de");
  });

  test(`${path}: the button looks like the map's tab`, async ({ page }) => {
    await page.goto(path);
    const mail = page.locator("a.press-mail");
    const style = await mail.evaluate((el) => {
      const s = getComputedStyle(el);
      return { shadow: s.boxShadow, background: s.backgroundColor, radius: s.borderTopLeftRadius };
    });
    expect(style.shadow).toContain(`${INK} 0px 0px 0px 2px inset`);
    expect(style.shadow).toContain(`${INK} 4px 4px 0px 0px`);
    expect(style.background).toBe("rgb(255, 255, 255)");
    expect(style.radius).toBe("0px");
    const width = (await mail.boundingBox()).width;
    const main = (await page.locator("main").boundingBox()).width;
    expect(width).toBeLessThan(main / 2);
  });

  test(`${path}: reduced motion keeps the button still`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== DESKTOP, "hover needs a mouse");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path);
    const mail = page.locator("a.press-mail");
    await mail.hover();
    const style = await mail.evaluate((el) => {
      const s = getComputedStyle(el);
      return { translate: s.translate, duration: s.transitionDuration };
    });
    expect(style).toEqual({ translate: "none", duration: "0s" });
  });
}
