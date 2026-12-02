// Checks of the events page. They do not depend on the day the site is built.
import { test, expect } from "@playwright/test";

const GET_TOGETHER = "2026-11-28-get-together";
const KICKOFF = "2026-10-03-auftakt";
const FOLLOW_UP = "2026-12-10-follow-up";
const article = (page, id) => page.locator(`article[data-event="${id}"]`);

test("events page sorts every event by the build day", async ({ page }) => {
  await page.goto("/veranstaltungen/");
  const buildDay = await page.locator("[data-build-day]").getAttribute("data-build-day");
  expect(buildDay).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  for (const day of await page.locator('[data-list="upcoming"] article').evaluateAll((els) => els.map((e) => e.dataset.day))) {
    expect(day >= buildDay).toBe(true);
  }
  for (const day of await page.locator('[data-list="past"] article').evaluateAll((els) => els.map((e) => e.dataset.day))) {
    expect(day < buildDay).toBe(true);
  }
  const ids = await page.locator("article[data-event]").evaluateAll((els) => els.map((e) => e.dataset.event));
  expect(ids).toContain(GET_TOGETHER);
  expect(ids).toContain(KICKOFF);
});

test("the callout shows on the same cards in German and English", async ({ page }) => {
  const withCallout = async (path) => {
    await page.goto(path);
    return page.locator("article[data-event]:has(.callout)").evaluateAll((els) => els.map((e) => e.dataset.event));
  };
  const german = await withCallout("/veranstaltungen/");
  expect(await withCallout("/en/events/")).toEqual(german);
});

test("every event has an anchor below the sticky header", async ({ page }) => {
  await page.goto("/veranstaltungen/");
  const header = (await page.locator("header").boundingBox()).height;
  const anchors = await page.locator("article[data-event]").evaluateAll((els) =>
    els.map((e) => ({ id: e.id, event: e.dataset.event, margin: parseFloat(getComputedStyle(e).scrollMarginTop) })));
  expect(anchors.length).toBeGreaterThan(0);
  for (const a of anchors) {
    expect(a.id).toBe(a.event);
    expect(a.margin).toBeGreaterThanOrEqual(header + 44); // the cut corners hang 44 px below the header
  }
});

test("an empty upcoming list says that new dates follow", async ({ page }) => {
  await page.goto("/veranstaltungen/");
  const empty = (await page.locator('[data-list="upcoming"] article').count()) === 0;
  await expect(page.getByText("Neue Termine folgen bald.")).toHaveCount(empty ? 1 : 0);
});

test("each event shows a date bar, title, time and place", async ({ page }) => {
  await page.goto("/veranstaltungen/");
  const card = article(page, GET_TOGETHER);
  await expect(card.getByText("Sa. 28. November 2026")).toBeVisible();
  await expect(card.getByText("Get Together: Anders Wohnen")).toBeVisible();
  await expect(card.getByText("14:00 – ca. 17:30 Uhr · Einlass 13:30 Uhr")).toBeVisible();
  await expect(card.getByText("Villa Gründergeist").first()).toBeVisible();
});

test("upcoming cards show the invitation, past cards the review", async ({ page }) => {
  await page.goto("/veranstaltungen/");
  const invitation = "Kommt dazu und bringt Eure Leute mit!";
  // The Get Together has a callout. Where it sits depends on the build day.
  const getTogether = article(page, GET_TOGETHER);
  if (await page.locator(`[data-list="upcoming"] article[data-event="${GET_TOGETHER}"]`).count()) {
    await expect(getTogether.getByText(invitation)).toBeVisible();
    await expect(getTogether.locator(".callout")).toHaveText("28. November | 14 Uhr | Villa Gründergeist");
    // Screen readers skip the separators.
    const seps = await getTogether.locator(".callout .sep")
      .evaluateAll((els) => els.map((el) => el.getAttribute("aria-hidden")));
    expect(seps).toEqual(["true", "true"]);
    // Red only in the logo and drawings: the callout is ink and bold.
    const callout = await getTogether.locator(".callout").evaluate((el) => {
      const s = getComputedStyle(el);
      return { color: s.color, weight: Number(s.fontWeight) };
    });
    expect(callout.color).toBe("rgb(17, 17, 17)");
    expect(callout.weight).toBeGreaterThanOrEqual(700);
  } else {
    await expect(getTogether.getByText(invitation)).toHaveCount(0);
    await expect(getTogether.locator(".callout")).toHaveCount(0);
  }
  await expect(page.locator('[data-list="past"] .callout')).toHaveCount(0);
  const past = article(page, KICKOFF);
  await expect(page.locator(`[data-list="past"] article[data-event="${KICKOFF}"]`)).toHaveCount(1);
  await expect(past.getByText("Zum Auftakt kamen viele Menschen")).toBeVisible();
  if (await page.locator(`[data-list="past"] article[data-event="${GET_TOGETHER}"]`).count()) {
    await expect(getTogether.locator(".review")).toHaveText(/^Danke an alle, die am 28\. November beim Get Together waren!/);
  }
});

// The review of the Get Together: four photos across the full width, four pictures with tape in the row between.
test("Get Together gallery shows photos and the dot-voted flip charts", async ({ page, request }) => {
  await page.goto("/veranstaltungen/");
  const gallery = article(page, GET_TOGETHER).locator(".gallery");
  const links = await gallery.locator("li a").evaluateAll((els) => els.map((e) => ({
    kind: e.closest("li").className, href: e.getAttribute("href"),
  })));
  expect(links.map((l) => l.kind)).toEqual(
    ["photo", "photo", "photo", "flipchart", "flipchart", "flipchart", "flipchart", "flipchart", "flipchart", "photo"]);
  for (const link of links) expect((await request.get(link.href)).status()).toBe(200);
  await expect(gallery.locator("figcaption")).toHaveText([
    "Musik von Mistelfink zum Eingrooven",
    "An den AG-Inseln",
    "Boden, öffentlicher Wohnungsbau & Genossenschaften",
    "Mieten & Klima",
    "Wohnen für Alle?",
    "Junges Wohnen",
    "Leerstand, Umnutzung & Aufstockung",
    "Punkte kleben für das Stimmungsbild",
    "Abschlussrunde",
  ]);
});

// Every picture links to its large image, at the size of the original. PhotoSwipe needs width and height.
test("kick-off gallery links every picture to its large image", async ({ page, request }) => {
  await page.goto("/veranstaltungen/");
  const gallery = article(page, KICKOFF).locator(".gallery");
  await expect(gallery.locator("li.photo img")).toHaveCount(1);
  await expect(gallery.locator("li.flipchart img")).toHaveCount(4);
  const links = await gallery.locator("li a").evaluateAll((els) => els.map((e) => ({
    kind: e.closest("li").className, href: e.getAttribute("href"),
    width: e.dataset.pswpWidth, height: e.dataset.pswpHeight,
  })));
  expect(links.map((l) => l.kind)).toEqual(["photo", "flipchart", "flipchart", "flipchart", "flipchart"]);
  for (const link of links) {
    expect(link.href).toMatch(/^\/_astro\/.*\.webp$/);
    expect((await request.get(link.href)).status()).toBe(200);
    expect([link.width, link.height]).toEqual(link.kind === "photo" ? ["2048", "1536"] : ["1536", "2048"]);
  }
});

test("the photo is sepia and the flipcharts are not", async ({ page }) => {
  await page.goto("/veranstaltungen/");
  const gallery = article(page, KICKOFF).locator(".gallery");
  const filters = (sel) => gallery.locator(sel).evaluateAll((els) => els.map((e) => getComputedStyle(e).filter));
  const photo = await filters("li.photo img");
  expect(photo).toHaveLength(1);
  expect(photo[0]).toContain("sepia");
  for (const f of await filters("li.flipchart img")) expect(f).toBe("none");
});

test("all event images have German alt texts", async ({ page }) => {
  await page.goto("/veranstaltungen/");
  const alts = await page.locator("main img:not(.heart)").evaluateAll((els) => els.map((e) => e.getAttribute("alt")));
  expect(alts.length).toBeGreaterThan(0);
  for (const alt of alts) expect(alt?.trim().length).toBeGreaterThan(0);
});

// The main image of each card is a square share picture, at least 1440 px wide.
// Astro does not upscale: a smaller original has no 1440w entry.
for (const path of ["/veranstaltungen/", "/en/events/"]) test(`card pictures are square and large enough on ${path}`, async ({ page }) => {
  await page.goto(path);
  const pictures = await page.locator("article.event .picture img").evaluateAll((els) =>
    els.map((e) => ({ w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height, srcset: e.srcset })));
  expect(pictures.length).toBeGreaterThan(1);
  for (const p of pictures) {
    expect(p.w).toBeGreaterThan(0);
    expect(Math.abs(p.w - p.h)).toBeLessThanOrEqual(1);
    expect(p.srcset).toContain(" 1440w");
  }
});

// Every event has an English picture (en.image). The English page shows it, not the German one.
test("the English page shows the English pictures", async ({ page }) => {
  const sources = async (path) => {
    await page.goto(path);
    return Promise.all([FOLLOW_UP, GET_TOGETHER, KICKOFF].map((id) => article(page, id).locator(".picture img").getAttribute("src")));
  };
  const german = await sources("/veranstaltungen/");
  const english = await sources("/en/events/");
  for (const [i, src] of english.entries()) {
    expect(src).toMatch(/sharepic-en\./);
    expect(german[i]).toMatch(/sharepic\./);
  }
});

test.describe("English events page", () => {
  test("has English headings and the Follow-Up card", async ({ page }) => {
    await page.goto("/en/events/");
    const upcoming = page.locator(`[data-list="upcoming"] article[data-event="${FOLLOW_UP}"]`);
    test.skip((await upcoming.count()) === 0, "the Follow-Up is over");
    await expect(page.getByRole("heading", { level: 1, name: "Events" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Coming up" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: "Past events" })).toBeVisible();
    const card = article(page, FOLLOW_UP);
    await expect(card.getByText("Thu 10 December 2026")).toBeVisible();
    await expect(card.getByRole("heading", { name: "Follow-Up" })).toBeVisible();
    await expect(card.getByText("7 pm", { exact: true })).toBeVisible();
    await expect(card.getByText("near Alte Oper")).toBeVisible();
    await expect(card.locator(".body p")).toHaveCount(2);
    await expect(card.locator(".body p").nth(1)).toHaveText("Shape it with us and tell everyone!");
    await expect(card.locator(".callout")).toHaveText("10 December | 7 pm | Villa Gründergeist");
  });

  test("the Get Together card shows the English review and captions", async ({ page }) => {
    await page.goto("/en/events/");
    const past = article(page, GET_TOGETHER);
    await expect(past.locator(".review")).toHaveText(/^Thank you to everyone who came to the Get Together on 28 November!/);
    await expect(past.locator("figcaption")).toHaveText([
      "Music by Mistelfink to warm up",
      "At the working group tables",
      "Land, public housing & cooperatives",
      "Rents & climate",
      "Housing for all?",
      "Housing for young people",
      "Empty buildings, new use & extra floors",
      "Putting dots on the posters",
      "Closing round",
    ]);
    await expect(past.locator(".gallery img")).toHaveCount(10);
    for (const alt of await past.locator(".gallery img").evaluateAll((els) => els.map((e) => e.alt))) {
      expect(alt.length).toBeGreaterThan(0);
    }
  });

  test("the past card shows the English review and captions", async ({ page }) => {
    await page.goto("/en/events/");
    const past = article(page, KICKOFF);
    await expect(past.locator(".review")).toContainText("Many people came to the Dondorf Druckerei");
    await expect(past.locator("figcaption")).toHaveText([
      "Land, public housing & cooperatives",
      "Empty buildings, new use & extra floors",
      "Rents & climate",
      "Housing for all?",
    ]);
    // The large images are still reachable.
    await expect(past.locator(".gallery li.flipchart a")).toHaveCount(4);
    await expect(past.locator(".gallery li.photo img")).toHaveAttribute("alt", /.+/);
  });

  test("every image has an alt text and no German text shows", async ({ page }) => {
    await page.goto("/en/events/");
    const alts = await page.locator("main img").evaluateAll((els) => els.map((e) => e.getAttribute("alt")));
    expect(alts.length).toBeGreaterThan(0);
    for (const alt of alts) expect(alt?.trim().length).toBeGreaterThan(0);
    await expect(page.locator("main")).not.toContainText("Uhr");
  });
});
