// Checks of the start page. They do not depend on the day the site is built.
import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { ENGLISH_MAP } from "./english-map.mjs";
import { expectedWall } from "./wall.mjs";
import { ARTICLES } from "./articles.mjs";
import { placeStyle, wallPlaces } from "../src/lib/wall.ts";

const DESKTOP = "desktop-chrome";
const hero = (page) => page.locator("[data-hero]");
const titleImage = (page) => hero(page).locator('img[alt^="Zeichnung: "], img[alt^="Drawing: "]');
const intro = (page) => hero(page).locator("[data-intro]");
const next = (page) => page.locator("section[data-next]");
const flyer = (page) => next(page).locator("a[data-flyer]");
const timer = (page) => next(page).locator("[data-countdown]");
const MINUTE = 60_000;
// The countdown holds hidden parts. Compare the text a reader sees.
const SEEN = { useInnerText: true };

// Ids of the upcoming events, read from the events page.
async function upcomingIds(page) {
  await page.goto("/veranstaltungen/");
  return page.locator('[data-list="upcoming"] article').evaluateAll((els) => els.map((e) => e.dataset.event));
}

// Does the start page show a flyer? Only while an upcoming event has one.
async function showsFlyer(page) {
  await page.goto("/");
  return (await flyer(page).count()) > 0;
}

// Upcoming events whose Markdown sets a flyer, in date order.
const withFlyer = (ids) => ids.filter((id) => /^flyer:/m.test(readFileSync(`src/content/events/${id}.md`, "utf8")));

// Does the flyer on the page have a landscape image? Read from the Markdown of its event, like withFlyer.
// The English page shows a landscape image exactly when the German one does (rules in src/lib/event-english.ts).
async function showsWide(page) {
  const id = (await flyer(page).getAttribute("href")).split("#")[1];
  return /^flyerWide:/m.test(readFileSync(`src/content/events/${id}.md`, "utf8"));
}

// From this window width the landscape flyer shows. The sticky header is 64 px high.
const WIDE = 900;
const HEADER = 64;
const MIN_WIDE = 560;

// The flyer image once the browser has picked and loaded a source for the current window.
async function loadedFlyer(page) {
  const img = flyer(page).locator("picture img");
  await expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth > 0)).toBe(true);
  return img.evaluate((el) => ({ ratio: el.naturalWidth / el.naturalHeight, src: el.currentSrc }));
}

// Start and end of the countdown, read from the page.
async function times(page) {
  const { start, end } = await timer(page).evaluate((el) => ({ start: el.dataset.start, end: el.dataset.end }));
  return { start: new Date(start), end: end ? new Date(end) : undefined };
}

// The page at a fixed moment. The clock keeps the timers running.
async function openAt(page, now) {
  await page.clock.setFixedTime(now);
  await page.goto("/");
}

test("hero shows drawing and intro", async ({ page }) => {
  await page.goto("/");
  const img = titleImage(page);
  await expect(img).toBeVisible();
  expect(await img.getAttribute("loading")).not.toBe("lazy");
  // White page, white drawing: no multiply.
  expect(await img.evaluate((el) => getComputedStyle(el).mixBlendMode)).toBe("normal");
  // The red logo is the title. The intro has no heading of its own.
  const title = page.getByRole("heading", { level: 1, name: "Wohnentscheid Frankfurt" });
  await expect(title).toHaveCount(1);
  await expect(title.locator('img[alt="Wohnentscheid Frankfurt"]')).toBeVisible();
  await expect(intro(page).locator("h1, h2, h3")).toHaveCount(0);
  await expect(intro(page)).toContainText("Unsere Utopie: Bezahlbarer Wohnraum für Alle.");
  await expect(page.locator("main .heart")).toHaveCount(0);
});

for (const home of ["/", "/en/"]) test(`desktop shows a big drawing with air below the header on ${home}`, async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== DESKTOP, "1400 × 900 window");
  await page.goto(home);
  const drawing = await titleImage(page).boundingBox();
  const header = await page.locator("header").boundingBox();
  expect(drawing.width).toBeGreaterThanOrEqual(760);
  expect(drawing.y - (header.y + header.height)).toBeGreaterThanOrEqual(40);
});

// The oval island fills the drawing's lower right. So the intro stands beside the drawing, never on it.
// Its bottom sits on the drawing's bottom. Its top stays below the drawing's top.
for (const [width, home] of [900, 1024, 1120, 1400, 1920].flatMap((w) => [[w, "/"], [w, "/en/"]])) {
  test(`desktop puts the intro lower right beside the drawing at ${width} px on ${home}`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== DESKTOP, "desktop layout");
    await page.setViewportSize({ width, height: 900 });
    await page.goto(home);
    await page.evaluate(() => document.fonts.ready);
    const drawing = await titleImage(page).boundingBox();
    const block = await intro(page).boundingBox();
    expect(block.x).toBeGreaterThanOrEqual(drawing.x + drawing.width - 1);
    expect(block.y).toBeGreaterThanOrEqual(drawing.y);
    expect(Math.abs(block.y + block.height - (drawing.y + drawing.height))).toBeLessThanOrEqual(1);
    expect(block.x + block.width).toBeLessThanOrEqual(width);
  });
}

for (const home of ["/", "/en/"]) test(`phones show the drawing first, then the intro on ${home}`, async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === DESKTOP, "phone layout");
  await page.goto(home);
  const drawing = await titleImage(page).boundingBox();
  const block = await intro(page).boundingBox();
  const header = await page.locator("header").boundingBox();
  expect(drawing.y - (header.y + header.height)).toBeGreaterThanOrEqual(16);
  expect(block.y).toBeGreaterThanOrEqual(drawing.y + drawing.height);
});

test("without a flyer the next events list is compact and links to the event", async ({ page }) => {
  const ids = await upcomingIds(page);
  test.skip(await showsFlyer(page), "the start page shows a flyer");
  await expect(next(page).getByRole("heading", { name: "Nächste Veranstaltungen" })).toBeVisible();
  const articles = next(page).locator("article");
  await expect(articles).toHaveCount(Math.min(ids.length, 3));
  if (ids.length === 0) {
    await expect(next(page).getByText("Neue Termine folgen bald.")).toBeVisible();
    await expect(next(page).locator(".side p")).toHaveCount(0);
    await expect(next(page).getByRole("link", { name: "Alle Veranstaltungen" })).toBeVisible();
    return;
  }
  await expect(next(page).locator(".side p")).toBeVisible();
  // Cards like b-side: a soft shadow, no multiply on the thumbnail.
  const cardStyle = await next(page).locator("a.card").first().evaluate((el) => ({
    shadow: getComputedStyle(el).boxShadow,
    blend: getComputedStyle(el.querySelector("img")).mixBlendMode,
  }));
  expect(cardStyle.shadow).not.toBe("none");
  expect(cardStyle.blend).toBe("normal");
  // The link name is the title plus the date.
  const card = next(page).locator("a.card").first();
  const title = (await next(page).locator("article h3").first().textContent()).trim();
  const date = (await next(page).locator("article .bar").first().textContent()).trim();
  const name = await card.evaluate((el) => {
    const ids = el.getAttribute("aria-labelledby").split(" ");
    return ids.map((id) => document.getElementById(id).textContent.trim()).join(" ");
  });
  expect(name.startsWith(title)).toBe(true);
  expect(name).toContain(date);
  await expect(page.getByRole("link", { name: new RegExp(`^${title}.*${date}`) }).first()).toBeVisible();
  const hrefs = await next(page).locator("a.card").evaluateAll((els) => els.map((e) => e.getAttribute("href")));
  expect(hrefs).toHaveLength(Math.min(ids.length, 3));
  hrefs.forEach((href, i) => expect(href).toMatch(new RegExp(`/veranstaltungen/#${ids[i]}$`)));
  await next(page).locator("a.card").first().click();
  await expect(page).toHaveURL(new RegExp(`/veranstaltungen/#${ids[0]}$`));
  const target = page.locator(`article[id="${ids[0]}"]`);
  await expect(target).toBeInViewport();
  // The sticky header does not cover the target.
  const header = await page.locator("header").boundingBox();
  expect((await target.boundingBox()).y).toBeGreaterThanOrEqual(header.y + header.height - 1);
});

test("without a flyer the button leads to all events", async ({ page }) => {
  test.skip(await showsFlyer(page), "the start page shows a flyer");
  await page.getByRole("link", { name: "Alle Veranstaltungen" }).click();
  await expect(page).toHaveURL(/\/veranstaltungen\/$/);
});

test("start page shows a flyer exactly when an upcoming event has one", async ({ page }) => {
  const ids = await upcomingIds(page);
  expect(await showsFlyer(page)).toBe(withFlyer(ids).length > 0);
});

test("flyer links to its event and has the full text as alt", async ({ page }) => {
  const ids = await upcomingIds(page);
  test.skip(!(await showsFlyer(page)), "no upcoming event with a flyer");
  await expect(next(page).getByRole("heading", { name: "Nächste Veranstaltung", exact: true })).toHaveCount(1);
  // The flyer is the only link besides the share button below it (tests/share.spec.mjs).
  await expect(next(page).locator("a:not([data-share])")).toHaveCount(1);
  const href = await flyer(page).getAttribute("href");
  const id = href.match(/^\/veranstaltungen\/#(.+)$/)[1];
  expect(ids).toContain(id);
  // The first upcoming event with a flyer.
  expect(id).toBe(withFlyer(ids)[0]);
  const alt = readFileSync(`src/content/events/${id}.md`, "utf8").match(/^flyerAlt: "(.*)"$/m)[1];
  const img = flyer(page).locator("picture img");
  await expect(img).toHaveAttribute("alt", alt);
  await expect(img).toBeVisible();
  expect(await img.getAttribute("loading")).not.toBe("lazy");
  const types = await flyer(page).locator("picture source").evaluateAll((els) => els.map((e) => e.type));
  // A landscape flyer adds its own two sources in front, for wide windows.
  const pair = ["image/avif", "image/webp"];
  expect(types).toEqual((await showsWide(page)) ? [...pair, ...pair] : pair);
  expect(await img.getAttribute("src")).toMatch(/\.webp$/);
  // No side text and no button while a flyer shows.
  await expect(next(page).locator(".side")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Alle Veranstaltungen" })).toHaveCount(0);
  await flyer(page).click();
  await expect(page).toHaveURL(new RegExp(`/veranstaltungen/#${id}$`));
  await expect(page.locator(`article[id="${id}"]`)).toBeInViewport();
});

test("flyer link has a short name: title and date", async ({ page }) => {
  await page.goto("/veranstaltungen/");
  const events = await page.locator('[data-list="upcoming"] article').evaluateAll((els) => els.map((e) => ({
    id: e.dataset.event, title: e.querySelector("h3").textContent.trim(), bar: e.querySelector(".bar").textContent.trim(),
  })));
  test.skip(!(await showsFlyer(page)), "no upcoming event with a flyer");
  const id = (await flyer(page).getAttribute("href")).split("#")[1];
  const event = events.find((e) => e.id === id);
  // "Get Together: Anders Wohnen – Sa. 28. November 2026", not the long alt text.
  await expect(flyer(page)).toHaveAccessibleName(`${event.title} – ${event.bar}`);
});

test("countdown counts days, hours and minutes and updates", async ({ page }) => {
  test.skip(!(await showsFlyer(page)), "no upcoming event with a flyer");
  const { start } = await times(page);
  const left = (16 * 24 * 60 + 20 * 60 + 12) * MINUTE;
  // 30 s more than 16 d 20 h 12 min: minutes round down.
  await page.clock.install({ time: new Date(+start - left - 30_000) });
  await page.goto("/");
  const el = timer(page);
  await expect(el).toHaveAttribute("role", "timer");
  await expect(el).not.toHaveAttribute("aria-live", /.*/);
  await expect(el).toBeVisible();
  await expect(el).toContainText("noch", SEEN);
  await expect(el).toContainText("16 Tage", SEEN);
  await expect(el).toContainText("20 Stunden", SEEN);
  await expect(el).toContainText("12 Minuten", SEEN);
  // The date line is gone once the script runs.
  await expect(el.locator("[data-date]")).toBeHidden();
  await page.clock.runFor(MINUTE);
  await expect(el).toContainText("11 Minuten", SEEN);
  // The numbers are big, black and condensed.
  const style = await el.locator("[data-days]").evaluate((n) => {
    const s = getComputedStyle(n);
    return { family: s.fontFamily, size: parseFloat(s.fontSize), weight: s.fontWeight, stretch: parseFloat(s.fontStretch) };
  });
  expect(style.family).toContain("Archivo");
  expect(style.size).toBeGreaterThanOrEqual(40);
  expect(style.weight).toBe("900");
  expect(style.stretch).toBeLessThanOrEqual(75);
});

test("countdown catches up when the tab becomes visible again", async ({ page }) => {
  test.skip(!(await showsFlyer(page)), "no upcoming event with a flyer");
  const { start } = await times(page);
  await page.clock.install({ time: new Date(+start - (2 * 60 + 30) * MINUTE - 30_000) });
  await page.goto("/");
  await expect(timer(page)).toContainText("30 Minuten", SEEN);
  // A background tab: time passes, but no timer fires.
  await page.clock.setSystemTime(new Date(+start - (2 * 60 + 20) * MINUTE - 30_000));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(timer(page)).toContainText("20 Minuten", SEEN);
});

// Without a layout shift: before the script runs, the countdown is as high as the clock it fills.
test("countdown does not push the flyer down when the script runs", async ({ page }) => {
  test.skip(!(await showsFlyer(page)), "no upcoming event with a flyer");
  const { start } = await times(page);
  // Same font in both measurements.
  await page.route(/\.woff2?$/, (route) => route.abort());
  const flyerTop = () => page.evaluate(async () => {
    await document.fonts.ready;
    return document.querySelector("a[data-flyer]").getBoundingClientRect().top;
  });
  await openAt(page, new Date(+start - 24 * 60 * MINUTE));
  await expect(timer(page)).toContainText("Tag", SEEN);
  const after = await flyerTop();
  // The same page as it is before the countdown script runs: the page without that script.
  await page.route("/", async (route) => {
    const html = await (await route.fetch()).text();
    const body = html.replace(/<script type="module">(?:(?!<\/script>)[\s\S])*data-countdown[\s\S]*?<\/script>/, "");
    expect(body).not.toBe(html);
    await route.fulfill({ body, contentType: "text/html" });
  });
  await page.goto("/");
  expect(Math.abs((await flyerTop()) - after)).toBeLessThanOrEqual(1);
});

test("countdown uses the singular", async ({ page }) => {
  test.skip(!(await showsFlyer(page)), "no upcoming event with a flyer");
  const { start } = await times(page);
  await openAt(page, new Date(+start - (24 * 60 + 60 + 1) * MINUTE));
  await expect(timer(page)).toContainText("1 Tag", SEEN);
  await expect(timer(page)).toContainText("1 Stunde", SEEN);
  await expect(timer(page)).toContainText("1 Minute", SEEN);
  await expect(timer(page)).not.toContainText(/Tage|Stunden|Minuten/, SEEN);
});

test("countdown says it runs during the event and hides after", async ({ page }) => {
  test.skip(!(await showsFlyer(page)), "no upcoming event with a flyer");
  const { start, end } = await times(page);
  if (end) {
    await openAt(page, new Date(+start + MINUTE));
    // innerText follows text-transform, so compare without case.
    await expect(timer(page)).toHaveText("Läuft gerade", { ...SEEN, ignoreCase: true });
    await expect(timer(page)).toBeVisible();
    // A big display line: condensed capitals.
    const style = await timer(page).locator("[data-running]").evaluate((el) => {
      const s = getComputedStyle(el);
      return { case: s.textTransform, weight: s.fontWeight, stretch: parseFloat(s.fontStretch) };
    });
    expect(style.case).toBe("uppercase");
    expect(style.weight).toBe("800");
    expect(style.stretch).toBeLessThanOrEqual(75);
  }
  await openAt(page, new Date(+(end ?? start) + MINUTE));
  await expect(timer(page)).toBeHidden();
  // The flyer stays until the next build.
  await expect(flyer(page)).toBeVisible();
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("countdown shows the date line", async ({ page }) => {
    await page.goto("/veranstaltungen/");
    const days = await page.locator('[data-list="upcoming"] article').evaluateAll((els) => els.map((e) => ({
      id: e.dataset.event,
      bar: e.querySelector(".bar").textContent.trim(),
      when: e.querySelector(".when").textContent.trim(),
    })));
    test.skip(!(await showsFlyer(page)), "no upcoming event with a flyer");
    const id = (await flyer(page).getAttribute("href")).split("#")[1];
    const event = days.find((d) => d.id === id);
    // "Sa. 28. November 2026 · 14:00 Uhr"
    await expect(timer(page)).toHaveText(`${event.bar} · ${event.when.split(" ")[0]} Uhr`, SEEN);
    await expect(timer(page)).toBeVisible();
    // Normal case at the wide width, like the countdown labels.
    const style = await timer(page).locator("[data-date]").evaluate((el) => {
      const s = getComputedStyle(el);
      return { weight: s.fontWeight, stretch: parseFloat(s.fontStretch) };
    });
    expect(style.weight).toBe("700");
    expect(style.stretch).toBeGreaterThanOrEqual(80);
  });
});

test("flyer has rounded corners and grows on hover", async ({ page }, testInfo) => {
  test.skip(!(await showsFlyer(page)), "no upcoming event with a flyer");
  const link = flyer(page);
  const style = await link.evaluate((el) => ({
    radius: getComputedStyle(el).borderTopLeftRadius,
    imgRadius: getComputedStyle(el.querySelector("img")).borderTopLeftRadius,
    property: getComputedStyle(el).transitionProperty,
    duration: getComputedStyle(el).transitionDuration,
    timing: getComputedStyle(el).transitionTimingFunction,
  }));
  expect(style.radius).toBe("8px");
  expect(style.imgRadius).toBe("8px");
  expect(style.property).toContain("transform");
  expect(style.duration).toContain("0.3s");
  expect(style.timing).toContain("ease-in-out");
  if (testInfo.project.name !== DESKTOP) return;
  await link.hover();
  await expect.poll(() => link.evaluate((el) => getComputedStyle(el).transform)).not.toBe("none");
  await expect.poll(() => link.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe("none");
  // A visible focus ring in ink, not red.
  await page.mouse.move(0, 0);
  await page.keyboard.press("Tab");
  await link.focus();
  const ring = await link.evaluate((el) => ({
    visible: el.matches(":focus-visible"), style: getComputedStyle(el).outlineStyle,
    color: getComputedStyle(el).outlineColor,
  }));
  expect(ring).toEqual({ visible: true, style: "solid", color: "rgb(17, 17, 17)" });
});

test("flyer does not grow under reduced motion", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== DESKTOP, "hover with a mouse");
  await page.emulateMedia({ reducedMotion: "reduce" });
  test.skip(!(await showsFlyer(page)), "no upcoming event with a flyer");
  await flyer(page).hover();
  await page.waitForTimeout(400);
  expect(await flyer(page).evaluate((el) => getComputedStyle(el).transform)).toBe("none");
});

// Upright: at most 440 px wide. Landscape (from 900 px): at most as wide as the column, at least 560 px.
test("flyer is centred and as wide as its shape allows", async ({ page }, testInfo) => {
  test.skip(!(await showsFlyer(page)), "no upcoming event with a flyer");
  const wide = (await showsWide(page)) && page.viewportSize().width >= WIDE;
  const box = await flyer(page).boundingBox();
  const main = await page.locator("main").evaluate((el) => {
    const r = el.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(el).paddingLeft);
    return { left: r.left + pad, width: r.width - 2 * pad };
  });
  if (wide) {
    expect(box.width).toBeLessThanOrEqual(main.width + 1);
    expect(box.width).toBeGreaterThanOrEqual(MIN_WIDE);
  } else {
    expect(box.width).toBeLessThanOrEqual(441);
  }
  expect(Math.abs(box.x + box.width / 2 - (main.left + main.width / 2))).toBeLessThanOrEqual(1);
  // On phones the flyer fills the content column.
  if (testInfo.project.name !== DESKTOP) expect(box.width).toBeGreaterThanOrEqual(Math.min(main.width, 440) - 1);
});

// The landscape flyer: from 900 px window width instead of the upright one. Phones keep the upright one.
for (const home of ["/", "/en/"]) {
  test(`the flyer is landscape from 900 px and upright below on ${home}`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== DESKTOP, "the window is resized");
    await page.goto(home);
    test.skip((await flyer(page).count()) === 0, "no upcoming event with a flyer");
    test.skip(!(await showsWide(page)), "the flyer has no landscape image");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(home);
    expect((await loadedFlyer(page)).ratio).toBeCloseTo(1.6, 2);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(home);
    // Upright: taller than wide.
    expect((await loadedFlyer(page)).ratio).toBeLessThan(1);
  });

  // Countdown and flyer fill one screen below the sticky header. The flyer stays at least 560 px wide.
  for (const [width, height] of [[1440, 900], [1280, 720], [1024, 768]]) {
    test(`countdown and landscape flyer fit one screen at ${width} x ${height} on ${home}`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== DESKTOP, "the window is resized");
      await page.setViewportSize({ width, height });
      await page.goto(home);
      test.skip((await flyer(page).count()) === 0, "no upcoming event with a flyer");
      test.skip(!(await showsWide(page)), "the flyer has no landscape image");
      await loadedFlyer(page);
      // Scroll the countdown to just below the header.
      await page.evaluate((header) => {
        const top = document.querySelector("[data-countdown]").getBoundingClientRect().top;
        window.scrollBy(0, top - header);
      }, HEADER);
      const fit = await page.evaluate(() => ({
        countdown: document.querySelector("[data-countdown]").getBoundingClientRect(),
        flyer: document.querySelector("a[data-flyer]").getBoundingClientRect(),
        inner: window.innerHeight,
      }));
      expect(fit.flyer.bottom - fit.countdown.top).toBeLessThanOrEqual(fit.inner - HEADER);
      expect(fit.flyer.bottom).toBeLessThanOrEqual(fit.inner);
      expect(fit.flyer.width).toBeGreaterThanOrEqual(MIN_WIDE);
    });
  }

  // At 900 to 1000 px the landscape flyer is as wide as the column. Hover and sticker must not reach past the window.
  for (const width of [900, 1000]) {
    test(`the landscape flyer causes no sideways scroll at ${width} px on ${home}`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== DESKTOP, "the window is resized and hovered");
      await page.setViewportSize({ width, height: 800 });
      await page.goto(home);
      test.skip((await flyer(page).count()) === 0, "no upcoming event with a flyer");
      test.skip(!(await showsWide(page)), "the flyer has no landscape image");
      const scroll = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(await scroll()).toBeLessThanOrEqual(0);
      await flyer(page).hover({ position: { x: 40, y: 200 } });
      await page.waitForTimeout(400);
      expect(await flyer(page).evaluate((el) => getComputedStyle(el).transform)).not.toBe("none");
      expect(await scroll()).toBeLessThanOrEqual(0);
      await page.locator("main a[data-share]").hover();
      await page.waitForTimeout(300);
      expect(await scroll()).toBeLessThanOrEqual(0);
    });
  }
}

// The landscape flyer grows less on hover than the upright one: 2 %, so it stays inside the gutter.
test("the landscape flyer grows by 2 % on hover", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== DESKTOP, "hover with a mouse");
  test.skip(!(await showsFlyer(page)), "no upcoming event with a flyer");
  test.skip(!(await showsWide(page)), "the flyer has no landscape image");
  await flyer(page).hover({ position: { x: 40, y: 200 } });
  await expect.poll(() => flyer(page).evaluate((el) => getComputedStyle(el).transform)).toBe("matrix(1.02, 0, 0, 1.02, 0, 0)");
});

// Like b-side: the red logo stands in the drawing's upper left, half on it, half above it. It stays on the screen.
// Its width: 28 % of the hero on desktop, 45 % of the hero on phones, at most 280 px.
// The house is small, the lettering big, so the logo is wider than high.
// 800 px: the 280 px cap. 1216 px: the logo starts to stick out left of the drawing.
for (const [width, home] of [390, 800, 900, 1024, 1216, 1400, 1920].flatMap((w) => [[w, "/"], [w, "/en/"]])) {
  test(`red logo stands half on the drawing at ${width} px on ${home}`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== DESKTOP && width !== 390, "one phone width");
    // The desktop window tests the wider widths, also 800 px with the phone layout.
    test.skip(testInfo.project.name === DESKTOP && width === 390, "phones test this");
    if (testInfo.project.name === DESKTOP) await page.setViewportSize({ width, height: 900 });
    await page.goto(home);
    const logo = await page.locator("h1 img").boundingBox();
    const drawing = await titleImage(page).boundingBox();
    const header = await page.locator("header").boundingBox();
    expect(logo.y).toBeGreaterThanOrEqual(header.y + header.height);
    expect(logo.y).toBeLessThan(drawing.y);
    expect(logo.y + logo.height).toBeGreaterThan(drawing.y + 0.1 * drawing.height);
    expect(logo.y + logo.height).toBeLessThan(drawing.y + 0.6 * drawing.height);
    expect(logo.x).toBeGreaterThanOrEqual(0);
    expect(logo.x).toBeLessThan(drawing.x + 0.1 * drawing.width);
    const hero = await page.locator("[data-hero]").evaluate((el) => el.clientWidth);
    const vw = page.viewportSize().width;
    const expected = vw >= 900 ? 0.28 * hero : Math.min(0.45 * hero, 280);
    expect(Math.abs(logo.width - expected)).toBeLessThanOrEqual(2);
    expect(logo.x + logo.width).toBeLessThanOrEqual(vw);
    expect(logo.height).toBeLessThan(0.75 * logo.width);
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(page.viewportSize().width);
  });
}

test("red logo is red", async ({ page }) => {
  await page.goto("/");
  // The logo is red ink on white. drawImage takes the source the browser chose (currentSrc), so this samples the
  // AVIF or WebP the page really shows.
  const logo = page.locator("h1 img");
  // Under load WebKit can report the image as decoded and still draw a blank first frame. So wait for the load,
  // then sample until the logo shows red. A logo that is really not red still fails, after the bound.
  await logo.evaluate((img) => (img.complete && img.naturalWidth > 0
    ? undefined
    : new Promise((resolve, reject) => {
      img.addEventListener("load", resolve, { once: true });
      img.addEventListener("error", reject, { once: true });
    })));
  await logo.evaluate((img) => img.decode());
  const sample = () => logo.evaluate((img) => {
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let red = 0;
    let dark = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      if (d[i] > 180 && d[i + 1] < 90 && d[i + 2] < 90) red++;
      else if (d[i] < 90 && d[i + 1] < 90 && d[i + 2] < 90) dark++;
    }
    return { red, dark };
  });
  await expect.poll(async () => (await sample()).red, { timeout: 5000 }).toBeGreaterThan(1000);
  const share = await sample();
  expect(share.red).toBeGreaterThan(1000);
  expect(share.dark).toBeLessThan(share.red / 50);
});

// The English start page. The German checks above run on "/".
const DRAWING_ALT_EN =
  "Drawing: Three apartment buildings on an oval island: an old building with a tower, a long block and a building with eight sides. Solar panels and raised beds on the roofs. Between them a round garden with trees. People play chess, skip rope and ride bikes.";

test.describe("English start page", () => {
  async function openEn(page, now) {
    if (now) await page.clock.setFixedTime(now);
    await page.goto("/en/");
  }

  test("hero has the English drawing text and intro", async ({ page }) => {
    await page.goto("/en/");
    await expect(titleImage(page)).toHaveAttribute("alt", DRAWING_ALT_EN);
    await expect(intro(page)).toContainText("Our dream: good homes that everyone can pay for.");
    await expect(page.getByRole("heading", { level: 1, name: "Wohnentscheid Frankfurt" })).toHaveCount(1);
  });

  test("the flyer is the English one and links to the English event", async ({ page }) => {
    test.skip(!(await showsFlyer(page)), "no upcoming event with a flyer");
    const id = (await flyer(page).getAttribute("href")).split("#")[1];
    await page.goto("/en/events/");
    const card = page.locator(`article[data-event="${id}"]`);
    const name = `${(await card.locator("h3").textContent()).trim()} – ${(await card.locator(".bar").textContent()).trim()}`;
    const alt = readFileSync(`src/content/events/${id}.md`, "utf8").match(/^ {2}flyerAlt: "(.*)"$/m)[1];
    await page.goto("/en/");
    await expect(next(page).getByRole("heading", { name: "Next event", exact: true })).toHaveCount(1);
    await expect(flyer(page)).toHaveAttribute("href", `/en/events/#${id}`);
    await expect(flyer(page).locator("picture img")).toHaveAttribute("alt", alt);
    await expect(flyer(page)).toHaveAccessibleName(name);
    // The English flyer file, not the German one.
    expect(await flyer(page).locator("picture img").getAttribute("src")).toContain("flyer-en");
  });

  // An English landscape image (en.flyerWide) shows on the English page, never the German one.
  test("the English page shows the English landscape flyer", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== DESKTOP, "landscape needs a wide window");
    test.skip(!(await showsFlyer(page)), "no upcoming event with a flyer");
    const id = (await flyer(page).getAttribute("href")).split("#")[1];
    test.skip(!/^ {2}flyerWide:/m.test(readFileSync(`src/content/events/${id}.md`, "utf8")), "no English landscape image");
    const german = await loadedFlyer(page);
    await page.goto("/en/");
    const english = await loadedFlyer(page);
    expect(english.ratio).toBeCloseTo(1.6, 2);
    expect(english.src).not.toBe(german.src);
    // Not the same image at another size either: the file names differ before the hash.
    const stem = (src) => new URL(src).pathname.split("/").pop().split(".")[0];
    expect(stem(english.src)).not.toBe(stem(german.src));
  });

  test("countdown reads in English", async ({ page }) => {
    test.skip(!(await showsFlyer(page)), "no upcoming event with a flyer");
    await page.goto("/en/");
    const { start, end } = await times(page);
    await openEn(page, new Date(+start - (3 * 24 * 60 + 5 * 60 + 1) * MINUTE - 30_000));
    await expect(timer(page).locator(".noch")).toHaveText("in", SEEN);
    await expect(timer(page)).toContainText("3 days", SEEN);
    await expect(timer(page)).toContainText("5 hours", SEEN);
    await expect(timer(page)).toContainText("1 minute", SEEN);
    await expect(timer(page)).not.toContainText(/minutes/, SEEN);
    await openEn(page, new Date(+start - (24 * 60 + 60 + 2) * MINUTE));
    await expect(timer(page)).toContainText("1 day", SEEN);
    await expect(timer(page)).toContainText("1 hour", SEEN);
    // Without an end the event counts as over at its start, as in the German check.
    if (end) {
      await openEn(page, new Date(+start + MINUTE));
      await expect(timer(page)).toHaveText("Happening now", { ...SEEN, ignoreCase: true });
    }
  });

  test.describe("without JavaScript", () => {
    test.use({ javaScriptEnabled: false });

    test("the date line shows the 12 h start time", async ({ page }) => {
      test.skip(!(await showsFlyer(page)), "no upcoming event with a flyer");
      const id = (await flyer(page).getAttribute("href")).split("#")[1];
      await page.goto("/en/events/");
      const bar = (await page.locator(`article[data-event="${id}"] .bar`).textContent()).trim();
      await page.goto("/en/");
      // "Thu 10 December 2026 · 7 pm"
      await expect(timer(page)).toHaveText(new RegExp(`^${bar} · \\d{1,2}(:\\d{2})? [ap]m$`), SEEN);
    });
  });
});

// The photo wall of the last meeting, right after "Mitmachen". Expected values come from the
// event files (tests/wall.mjs). Without a past event with a gallery there is no wall.
const wall = (page) => page.locator("section[data-wall]");
const ALL_PHOTOS = { de: "Alle Fotos", en: "All photos" };
const ANCHOR = { de: "mitmachen", en: "get-involved" };

for (const [home, lang] of [["/", "de"], ["/en/", "en"]]) {
  test(`the wall on ${home} shows the chosen photos of the last meeting`, async ({ page }) => {
    const spec = await expectedWall(page, lang);
    await page.goto(home);
    if (!spec) {
      await expect(wall(page)).toHaveCount(0);
      return;
    }
    await expect(wall(page).getByRole("heading", { level: 2 })).toHaveText(spec.title);
    // The prints are no links. Only "Alle Fotos" leads on.
    const more = wall(page).getByRole("link");
    await expect(more).toHaveCount(1);
    await expect(more).toHaveText(ALL_PHOTOS[lang]);
    await expect(more).toHaveAttribute("href", spec.href);
    const shown = await wall(page).locator("figure").evaluateAll((els) => els.map((f) => ({
      alt: f.querySelector("img").getAttribute("alt"),
      caption: f.querySelector("figcaption")?.textContent.trim(),
      loading: f.querySelector("img").getAttribute("loading"),
    })));
    // A print without caption has no caption bar.
    expect(shown).toEqual(spec.items.map(({ alt, caption }) => ({ alt, caption, loading: "lazy" })));
    // Order: the wall comes right after "Mitmachen".
    expect(await wall(page).evaluate((el) => el.previousElementSibling?.id)).toBe(ANCHOR[lang]);
    await more.click();
    await expect(page).toHaveURL(new RegExp(`${spec.href}$`));
    await expect(page.locator(`article[id="${spec.id}"]`)).toBeInViewport();
  });
}

test("phones show at most four prints, two per row", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === DESKTOP, "phone layout");
  const spec = await expectedWall(page, "de");
  test.skip(!spec, "no past event with a gallery");
  await page.goto("/");
  // offset* ignores the tilt: the boxes as laid out.
  const boxes = await wall(page).locator("figure").evaluateAll((els) => els
    .filter((el) => el.getClientRects().length > 0)
    .map((el) => ({ left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth })));
  expect(boxes).toHaveLength(Math.min(4, spec.items.length));
  boxes.forEach((box, i) => {
    if (i % 2 === 1) {
      expect(box.top).toBe(boxes[i - 1].top);
      expect(box.left).toBeGreaterThan(boxes[i - 1].left + boxes[i - 1].width);
    }
    if (i >= 2) {
      expect(box.left).toBe(boxes[i - 2].left);
      expect(box.top).toBeGreaterThan(boxes[i - 2].top);
    }
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

// The desktop collage as drawn: the prints, the column, sideways scroll, covered captions, needless insets.
// No print covers a caption: probes at the start, middle and end of each caption line hit that caption's print.
// A caption inset (padding-right beyond 4 px) is needed only where another print covers the caption's right strip.
async function collage(page) {
  await wall(page).scrollIntoViewIfNeeded();
  return page.evaluate(() => {
    const main = document.querySelector("main");
    const r = main.getBoundingClientRect();
    const s = getComputedStyle(main);
    const figures = [...document.querySelectorAll("section[data-wall] figure")].filter((el) => el.getClientRects().length > 0);
    const boxes = figures.map((el) => el.getBoundingClientRect().toJSON());
    const covered = [];
    const needless = [];
    for (const [i, figure] of figures.entries()) {
      const caption = figure.querySelector("figcaption");
      if (!caption) continue;
      const range = document.createRange();
      range.selectNodeContents(caption);
      for (const line of range.getClientRects()) {
        const y = line.top + line.height / 2;
        for (const x of [line.left + 4, (line.left + line.right) / 2, line.right - 4]) {
          if (!figure.contains(document.elementFromPoint(x, y))) covered.push(i + 1);
        }
      }
      const inset = parseFloat(getComputedStyle(caption).paddingRight);
      const c = caption.getBoundingClientRect();
      const strip = { left: c.right - inset, right: c.right, top: c.top, bottom: c.bottom };
      const hits = (b) => b.left < strip.right && strip.left < b.right && b.top < strip.bottom && strip.top < b.bottom;
      if (inset > 4.5 && !boxes.some((b, j) => j !== i && hits(b))) needless.push(i + 1);
    }
    return {
      prints: boxes,
      column: { left: r.left + parseFloat(s.paddingLeft), right: r.right - parseFloat(s.paddingRight) },
      // Layout boxes, without the tilt: how far each print reaches below the wall's bottom.
      below: figures.map((el) => {
        const box = el.parentElement;
        return el.offsetTop + el.offsetHeight - (box.offsetTop + box.offsetHeight);
      }),
      scroll: document.documentElement.scrollWidth - window.innerWidth,
      covered,
      needless,
    };
  });
}

const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

function expectInside({ prints, column, scroll, covered, needless, below }) {
  for (const box of prints) {
    expect(box.left).toBeGreaterThanOrEqual(column.left);
    expect(box.right).toBeLessThanOrEqual(column.right);
  }
  // The wall holds its prints, so the next block keeps its distance. offset* round to whole pixels.
  for (const reach of below) expect(reach).toBeLessThanOrEqual(1);
  if (prints.length > 1) expect(prints.some((a, i) => prints.slice(i + 1).some((b) => overlap(a, b)))).toBe(true);
  expect(covered).toEqual([]);
  expect(needless).toEqual([]);
  expect(scroll).toBeLessThanOrEqual(0);
}

// From 900 px a collage: the prints overlap, tilted, but no print reaches past the column, and six fill it.
for (const width of [900, 1000, 1440]) {
  test(`the wall is a collage inside the column at ${width} px`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== DESKTOP, "the window is resized");
    const spec = await expectedWall(page, "de");
    test.skip(!spec, "no past event with a gallery");
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const drawn = await collage(page);
    expect(drawn.prints).toHaveLength(spec.items.length);
    expectInside(drawn);
    if (drawn.prints.length === 6) {
      const { prints, column } = drawn;
      const span = column.right - column.left;
      expect(Math.min(...prints.map((b) => b.left)) - column.left).toBeLessThan(0.03 * span);
      expect(column.right - Math.max(...prints.map((b) => b.right))).toBeLessThan(0.03 * span);
    }
  });
}

// A wall of one to five prints, whatever the content holds: the page's wall is cut down or filled up with copies of
// its first print, placed by wallPlaces as PhotoWall places them. Every print gets a two-line caption, the worst case.
// One to three prints make one row, four and five two. Each row stands in the middle of the column.
const LONG_CAPTION = "Eine Bildunterschrift, lang genug für zwei Zeilen";
for (const count of [1, 2, 3, 4, 5]) {
  for (const width of [900, 1440]) {
    test(`a wall of ${count} prints is balanced at ${width} px`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== DESKTOP, "the window is resized");
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      test.skip((await wall(page).count()) === 0, "no wall");
      await page.evaluate(({ count, styles, text }) => {
        const box = document.querySelector("section[data-wall] .wall");
        while (box.children.length > count) box.lastElementChild.remove();
        while (box.children.length < count) box.append(box.firstElementChild.cloneNode(true));
        [...box.children].forEach((print, i) => {
          print.setAttribute("style", styles[i]);
          print.classList.remove("bare");
          const caption = print.querySelector("figcaption") ?? print.appendChild(document.createElement("figcaption"));
          // Copy the scoped style attribute of the print, so the new caption gets the component's rules.
          for (const a of print.attributes) if (a.name.startsWith("data-astro-cid")) caption.setAttribute(a.name, "");
          caption.textContent = text;
        });
      }, { count, styles: wallPlaces(count).map(placeStyle), text: LONG_CAPTION });
      const drawn = await collage(page);
      expect(drawn.prints).toHaveLength(count);
      expectInside(drawn);
      const span = drawn.column.right - drawn.column.left;
      const rows = [];
      for (const box of [...drawn.prints].sort((a, b) => a.top - b.top)) {
        const row = rows.find((r) => box.top - r[0].top < 0.15 * span);
        if (row) row.push(box);
        else rows.push([box]);
      }
      expect(rows).toHaveLength(count <= 3 ? 1 : 2);
      for (const row of rows) {
        const left = Math.min(...row.map((b) => b.left)) - drawn.column.left;
        const right = drawn.column.right - Math.max(...row.map((b) => b.right));
        expect(Math.abs(left - right)).toBeLessThan(0.05 * span);
      }
    });
  }
}

// The start page promotes the map "Sozialraum Frankfurt". The English start page does so only while the
// English map is online (ENGLISH_MAP). The German start page always does.
const TEASERS = {
  "/": {
    map: "/sozialraum-frankfurt/",
    text: "Wir haben eine Karte gebaut, um die Gebiete Frankfurts für eine andere Wohn- und Klimapolitik "
      + "aufzuschlüsseln. Schaut gerne rein, und gewinnt neue Perspektiven!",
    button: "Zur Karte",
    credit: "Hintergrund: © basemap.de / BKG, CC BY 4.0",
    alt: "Karte von Frankfurt: Anteil der Wohnungen von ABG und Nassauischer Heimstätte je Stadtteil, in Rottönen",
    join: "mitmachen",
    band: "#bleib-informiert",
  },
  "/en/": {
    map: "/en/sozialraum-frankfurt/",
    text: "We've built a map to break down Frankfurt's districts for a different housing and climate policy. "
      + "Feel free to take a look and gain some new perspectives!",
    button: "Open the map",
    credit: "Background: © basemap.de / BKG, CC BY 4.0",
    alt: "Map of Frankfurt: share of the dwellings of ABG and Nassauische Heimstätte per district, in shades of red",
    join: "get-involved",
    band: "#stay-informed",
  },
};
// "Neu im Blog": the three newest articles after the photo wall (or after "Mitmachen" without a wall).
// Expected cards come from the article files (tests/articles.mjs). No articles, no block.
const newBlog = (page) => page.locator("section[data-new-blog]");
const BLOG = {
  de: { home: "/", title: "Neu im Blog", all: "Alle Artikel", overview: "/blog/" },
  en: { home: "/en/", title: "New on the blog", all: "All articles", overview: "/en/blog/" },
};

for (const [lang, spec] of Object.entries(BLOG)) {
  test(`the start page ${spec.home} shows the newest articles in "${spec.title}"`, async ({ page }) => {
    await page.goto(spec.home);
    const expected = ARTICLES.slice(0, 3);
    if (expected.length === 0) {
      await expect(newBlog(page)).toHaveCount(0);
      return;
    }
    await expect(newBlog(page).getByRole("heading", { level: 2 })).toHaveText(spec.title);
    const all = newBlog(page).getByRole("link", { name: spec.all, exact: true });
    await expect(all).toHaveAttribute("href", spec.overview);
    const cards = newBlog(page).locator("article.card");
    const hrefs = await cards.evaluateAll((els) => els.map((el) => el.querySelector("a").getAttribute("href")));
    const path = (id) => (lang === "en" ? `/en/blog/${id}/` : `/blog/${id}/`);
    expect(hrefs).toEqual(expected.map(({ id }) => path(id)));
    // Titles are h3 below the h2. The pictures load lazily.
    await expect(newBlog(page).locator("article h3")).toHaveCount(expected.length);
    const loading = await cards.locator("img").evaluateAll((els) => els.map((el) => el.getAttribute("loading")));
    expect(loading).toEqual(expected.map(() => "lazy"));
    // The block follows the photo wall, without a wall "Mitmachen".
    const before = (await expectedWall(page, lang)) ? "[data-wall]" : `#${ANCHOR[lang]}`;
    await page.goto(spec.home);
    expect(await newBlog(page).evaluate((el, sel) => Boolean(el.previousElementSibling?.matches(sel)), before)).toBe(true);
  });

  // At 900 px the columns are narrowest. Long titles and teasers in the right cards make them taller than their pictures.
  for (const width of [900, 1400]) {
    test(`"${spec.title}" on ${spec.home} puts the newest left, the others stacked right at ${width} px`, async ({ page }, testInfo) => {
      test.skip(ARTICLES.length < 3, "needs three articles");
      const desktop = testInfo.project.name === DESKTOP;
      test.skip(!desktop && width !== 1400, "one window width on phones");
      if (desktop) await page.setViewportSize({ width, height: 900 });
      await page.goto(spec.home);
      // Content must not decide: make the text of the right cards long.
      await newBlog(page).locator(".rows article.card").evaluateAll((els) => els.forEach((el) => {
        el.querySelector(".title").textContent = "Ein sehr langer Titel, der über mehrere Zeilen läuft, damit der Text höher wird als das Bild";
        el.querySelectorAll("p").forEach((p) => { p.textContent = "Ein langer Teaser. ".repeat(20); });
      }));
      const boxes = await newBlog(page).locator("article.card").evaluateAll((els) => els.map((el) => {
        const r = el.getBoundingClientRect();
        const pic = el.querySelector(".pic").getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height, pic: pic.y };
      }));
      const [first, second, third] = boxes;
      if (desktop) {
        expect(second.x).toBeGreaterThan(first.x + first.w - 1);
        expect(third.x).toBeCloseTo(second.x, 0);
        expect(third.y).toBeGreaterThanOrEqual(second.y + second.h - 1);
        expect(first.y).toBeCloseTo(second.y, 0);
        // The first right picture stands level with the newest picture, and the right cards stand 40 px apart.
        expect(second.pic).toBeCloseTo(first.pic, 0);
        expect(third.y - (second.y + second.h)).toBeCloseTo(40, 0);
      } else {
        // One column, one below the other.
        expect(second.x).toBeCloseTo(first.x, 0);
        expect(third.x).toBeCloseTo(first.x, 0);
        expect(second.y).toBeGreaterThanOrEqual(first.y + first.h - 1);
        expect(third.y).toBeGreaterThanOrEqual(second.y + second.h - 1);
      }
    });
  }
}

const promoted = (home) => home === "/" || ENGLISH_MAP;

for (const [home, spec] of Object.entries(TEASERS)) {
  test(`the start page ${home} ${promoted(home) ? "promotes" : "does not promote"} the map`, async ({ page }) => {
    await page.goto(home);
    const teaser = page.locator("section.map-teaser");
    if (!promoted(home)) {
      await expect(teaser).toHaveCount(0);
      await expect(page.locator('a[href*="sozialraum-frankfurt"]')).toHaveCount(0);
      return;
    }
    await expect(teaser).toBeVisible();
    await expect(teaser.getByRole("heading", { level: 2 })).toHaveText("Sozialraum Frankfurt");
    await expect(teaser.getByText(spec.text, { exact: true })).toBeVisible();
    const button = teaser.getByRole("link", { name: spec.button, exact: true });
    await expect(button).toHaveAttribute("href", spec.map);
    await expect(teaser.locator(`a[href="${spec.map}"] img`)).toBeVisible();
    await expect(teaser.locator("img")).toHaveAttribute("alt", spec.alt);
    await expect(teaser.getByText(spec.credit, { exact: true })).toBeVisible();
    await expect(teaser.getByRole("link", { name: "basemap.de" })).toHaveAttribute("href", "https://basemap.de");
    // Order: the blog block (if there are articles), then the teaser as the last block of the stack,
    // the last block of main.
    const before = ARTICLES.length > 0 ? "[data-new-blog]"
      : (await expectedWall(page, home === "/" ? "de" : "en")) ? "[data-wall]" : `#${spec.join}`;
    await page.goto(home);
    const order = await page.evaluate((before) => {
      const teaser = document.querySelector("section.map-teaser");
      return {
        after: Boolean(teaser.previousElementSibling?.matches(before)),
        last: !teaser.nextElementSibling && teaser.parentElement === document.querySelector("main").lastElementChild,
      };
    }, before);
    expect(order).toEqual({ after: true, last: true });
  });
}

// The hero and the blocks of the start page stand --space-l apart: clamp(96px, 12vw, 160px).
// It also holds before the band. The flyer or the next events get no closer to the hero.
for (const [home, spec] of Object.entries(TEASERS)) {
  test(`the blocks of ${home} stand --space-l apart`, async ({ page }) => {
    const photos = (await expectedWall(page, home === "/" ? "de" : "en")) ? ["[data-wall]"] : [];
    const blog = ARTICLES.length > 0 ? ["[data-new-blog]"] : [];
    const blocks = ["[data-hero]", "[data-next]", `#${spec.join}`, ...photos, ...blog,
      ...(promoted(home) ? ["section.map-teaser"] : []), spec.band];
    await page.goto(home);
    const { width, gaps } = await page.evaluate((sels) => {
      const boxes = sels.map((sel) => document.querySelector(sel).getBoundingClientRect());
      return { width: window.innerWidth, gaps: boxes.slice(1).map((box, i) => box.top - boxes[i].bottom) };
    }, blocks);
    const space = Math.min(160, Math.max(96, 0.12 * width));
    for (const gap of gaps) expect(gap).toBeCloseTo(space, 0);
  });
}
