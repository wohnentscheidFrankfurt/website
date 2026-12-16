// The files behind the link preview and the icons: served, right format and size.
// The tags themselves are checked on every page in site.spec.mjs.
import { test, expect } from "@playwright/test";
import sharp from "sharp";
import { SAMPLE_PAGES } from "./articles.mjs";

const ORIGIN = "https://wohnentscheid-frankfurt.de";

test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop-chrome", "files, not layout: one browser is enough"));

async function fetchFrom(page, url) {
  const response = await page.request.get(url.replace(ORIGIN, ""));
  expect(response.status(), url).toBe(200);
  return { type: response.headers()["content-type"], body: await response.body() };
}

for (const path of ["/", "/en/", ...SAMPLE_PAGES.map(({ path }) => path)]) {
  test(`${path}: the preview picture is a small JPEG of 1200×630 without metadata`, async ({ page }) => {
    await page.goto(path);
    const url = await page.locator('meta[property="og:image"]').getAttribute("content");
    const { type, body } = await fetchFrom(page, url);
    expect(type).toBe("image/jpeg");
    // WhatsApp drops pictures over about 600 KB.
    expect(body.length).toBeLessThan(300 * 1024);
    const m = await sharp(body).metadata();
    expect([m.format, m.width, m.height]).toEqual(["jpeg", 1200, 630]);
    expect(m.exif).toBeUndefined();
  });
}

for (const path of ["/", "/en/"]) {
  test(`${path}: the icons are the heart and the logo on white`, async ({ page }) => {
    await page.goto(path);
    const icon = await page.locator('link[rel="icon"]').getAttribute("href");
    expect(icon).toMatch(/^\/_astro\/heart\.[\w-]+\.svg$/);
    expect(await page.locator('link[rel="icon"]').getAttribute("type")).toBe("image/svg+xml");
    expect((await fetchFrom(page, icon)).type).toContain("image/svg+xml");
    const touch = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
    const { type, body } = await fetchFrom(page, touch);
    expect(type).toBe("image/png");
    const m = await sharp(body).metadata();
    expect([m.width, m.height]).toEqual([180, 180]);
    // iOS paints transparency black, so the icon is opaque.
    expect((await sharp(body).stats()).isOpaque).toBe(true);
  });
}
