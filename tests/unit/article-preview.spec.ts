// The script for the link preview pictures (scripts/article-preview.mjs). All pictures are made here, in a temporary folder.
import { test, expect } from "@playwright/test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { creditLabel, previewPicture, writePreviews } from "../../scripts/article-preview.mjs";

const RED = "#d40000";
const GREEN = "#00a000";
const BLUE = "#0000d4";
const LONG = "Foto: Martin Gerlach jun., Sammlung Wien Museum, CC BY 3.0, Ausschnitt, getönt und bearbeitet. ";

type Pixel = [number, number, number];
interface Raw { data: Buffer; width: number; height: number; at: (x: number, y: number) => Pixel }

const plain = (width: number, height: number, background: string) =>
  sharp({ create: { width, height, channels: 3, background } });

async function raw(input: Buffer): Promise<Raw> {
  const { data, info } = await sharp(input).flatten().raw().toBuffer({ resolveWithObject: true });
  const at = (x: number, y: number) => [...data.subarray((y * info.width + x) * 3, (y * info.width + x) * 3 + 3)] as Pixel;
  return { data, width: info.width, height: info.height, at };
}

/** The box around all pixels that match. */
function boxOf(picture: Raw, match: (p: Pixel) => boolean) {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let y = 0; y < picture.height; y++) {
    for (let x = 0; x < picture.width; x++) if (match(picture.at(x, y))) { xs.push(x); ys.push(y); }
  }
  const min = (list: number[]) => list.reduce((a, b) => Math.min(a, b), Infinity);
  const max = (list: number[]) => list.reduce((a, b) => Math.max(a, b), -Infinity);
  return { left: min(xs), top: min(ys), right: max(xs), bottom: max(ys), count: xs.length };
}

const isRed = ([r, g, b]: Pixel) => r > 150 && g < 80 && b < 80;
const isBlue = ([r, g, b]: Pixel) => b > 150 && r < 80 && g < 80;
const isGreen = ([r, g, b]: Pixel) => g > 110 && r < 80 && b < 80;
const isWhite = (p: Pixel) => p.every((c) => c > 245);

function luminance(pixel: Pixel) {
  const [r, g, b] = pixel.map((v) => v / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** A wide picture: red on the left, green in the middle, blue on the right. */
async function stripes(file: string) {
  const part = (background: string) => plain(1200, 630, background).png().toBuffer();
  await plain(3600, 630, "#fff").composite([
    { input: await part(RED), left: 0, top: 0 },
    { input: await part(GREEN), left: 1200, top: 0 },
    { input: await part(BLUE), left: 2400, top: 0 },
  ]).png().toFile(file);
  return file;
}

test("a photo is cropped around its focus, without one around the middle", async ({}, info) => {
  const file = await stripes(info.outputPath("stripes.png"));
  for (const [focus, match] of [["0% 50%", isRed], [undefined, isGreen], ["100% 50%", isBlue]] as const) {
    const picture = await raw(await previewPicture({ file, kind: "photo", focus }));
    expect([picture.width, picture.height]).toEqual([1200, 630]);
    for (const [x, y] of [[10, 10], [600, 315], [1190, 620]]) expect(match(picture.at(x, y)), `${focus} ${x},${y}`).toBe(true);
  }
});

test("small pictures are enlarged", async ({}, info) => {
  const file = info.outputPath("small.png");
  await plain(300, 200, RED).png().toFile(file);
  const photo = await raw(await previewPicture({ file, kind: "photo" }));
  expect(boxOf(photo, isRed).count).toBe(1200 * 630);
  const chart = boxOf(await raw(await previewPicture({ file, kind: "chart" })), isRed);
  expect(chart.bottom - chart.top).toBeGreaterThan(500);
});

test("the credit stands on the picture, readable on any ground", async ({}, info) => {
  for (const ground of ["#ffffff", "#000000", RED]) {
    const file = info.outputPath(`ground-${ground.slice(1)}.png`);
    await plain(1600, 900, ground).png().toFile(file);
    const without = await raw(await previewPicture({ file, kind: "photo" }));
    const withCredit = await raw(await previewPicture({ file, kind: "photo", credit: "© Erika Muster" }));
    // The corner holds white letters. Every pixel of the ground behind them keeps 4.5:1.
    const label = await raw(await creditLabel("© Erika Muster", "photo"));
    const text: Pixel[] = [];
    const back: Pixel[] = [];
    for (let y = 630 - label.height + 4; y < 626; y++) {
      for (let x = 1200 - label.width + 4; x < 1196; x++) text.push(withCredit.at(x, y));
      back.push(withCredit.at(1200 - label.width + 4, y));
    }
    expect(text.filter(isWhite).length, ground).toBeGreaterThan(500);
    const brightest = Math.max(...back.map(luminance));
    expect(1.05 / (brightest + 0.05), ground).toBeGreaterThanOrEqual(4.5);
    // The rest of the picture is untouched.
    expect(withCredit.at(100, 100)).toEqual(without.at(100, 100));
  }
});

test("the credit is big enough for a preview of 500 px", async () => {
  // Capitals of at least 8 px at 500 px width are 19 px here.
  const ink = boxOf(await raw(await creditLabel("H", "photo")), isWhite);
  expect(ink.bottom - ink.top + 1).toBeGreaterThanOrEqual(19);
});

test("a long credit wraps and loses nothing", async ({}, info) => {
  const ink = async (credit: string) => boxOf(await raw(await creditLabel(credit, "photo")), isWhite);
  const one = await ink(LONG);
  const four = await ink(LONG.repeat(4));
  expect(four.count / one.count).toBeGreaterThan(3.9);
  expect(four.count / one.count).toBeLessThan(4.1);
  // A word without a space, such as an address, breaks too.
  for (const credit of [LONG.repeat(4), `https://example.org/${"a".repeat(200)}`]) {
    const label = await raw(await creditLabel(credit, "photo"));
    const box = boxOf(label, isWhite);
    expect(label.width).toBeLessThanOrEqual(1200);
    expect(box.left).toBeGreaterThanOrEqual(8);
    expect(box.right).toBeLessThanOrEqual(label.width - 9);
    expect(box.top).toBeGreaterThanOrEqual(4);
    expect(box.bottom).toBeLessThanOrEqual(label.height - 5);
  }
  const file = info.outputPath("white.png");
  await plain(1200, 630, "#fff").png().toFile(file);
  await expect(previewPicture({ file, kind: "photo", credit: LONG.repeat(12) })).rejects.toThrow(/credit is too long/);
});

test("special characters of a credit are drawn as they are", async () => {
  const width = async (credit: string) => (await raw(await creditLabel(credit, "photo"))).width;
  const base = await width("ac");
  for (const part of ["&", "<", "<b>", "&amp;", "©", "ü", "*", '"']) {
    expect(await width(`a${part}c`), part).toBeGreaterThan(base);
  }
  expect(await width("a&amp;c")).toBeGreaterThan(await width("a&c"));
});

for (const [name, width, height] of [["wide", 1600, 500], ["tall", 800, 1600]] as const) {
  test(`a ${name} chart stands whole and centred on white, clear of the credit`, async ({}, info) => {
    const file = info.outputPath("chart.png");
    await plain(width, height, RED).png().toFile(file);
    const alone = await raw(await previewPicture({ file, kind: "chart", focus: "0% 0%" }));
    const box = boxOf(alone, isRed);
    expect((box.right - box.left + 1) / (box.bottom - box.top + 1)).toBeCloseTo(width / height, 1);
    expect(Math.abs(box.left - (1199 - box.right))).toBeLessThanOrEqual(2);
    expect(Math.abs(box.top - (629 - box.bottom))).toBeLessThanOrEqual(2);
    expect(Math.min(box.left, box.top)).toBeGreaterThanOrEqual(20);
    for (const [x, y] of [[0, 0], [1199, 0], [0, 629], [1199, 629]]) expect(isWhite(alone.at(x, y))).toBe(true);

    const credited = await raw(await previewPicture({ file, kind: "chart", credit: LONG.repeat(2) }));
    const chart = boxOf(credited, isRed);
    const credit = boxOf(credited, (p) => p.every((c) => c < 60));
    expect((chart.right - chart.left + 1) / (chart.bottom - chart.top + 1)).toBeCloseTo(width / height, 1);
    expect(credit.count).toBeGreaterThan(500);
    expect(credit.top).toBeGreaterThan(chart.bottom + 4);
  });
}

test("a transparent chart gets a white ground", async ({}, info) => {
  const file = info.outputPath("transparent.png");
  await sharp({ create: { width: 800, height: 400, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toFile(file);
  const picture = await raw(await previewPicture({ file, kind: "chart" }));
  expect(isWhite(picture.at(600, 315))).toBe(true);
});

test("the picture is a small sRGB JPEG without metadata", async ({}, info) => {
  // Noise is the worst case for JPEG.
  const file = info.outputPath("noise.jpg");
  await sharp({ create: { width: 1600, height: 900, channels: 3, background: "#888", noise: { type: "gaussian", mean: 128, sigma: 40 } } })
    .withExif({ IFD0: { Copyright: "x" } }).withIccProfile("p3").jpeg().toFile(file);
  expect((await sharp(file).metadata()).exif).toBeDefined();
  const jpeg = await previewPicture({ file, kind: "photo", credit: "© x" });
  expect(jpeg.length).toBeLessThan(300 * 1024);
  const m = await sharp(jpeg).metadata();
  expect([m.format, m.space, m.width, m.height]).toEqual(["jpeg", "srgb", 1200, 630]);
  expect([m.exif, m.xmp, m.iptc, m.icc]).toEqual([undefined, undefined, undefined, undefined]);
});

// writePreviews reads the front matter and writes next to the cover.
const LINE = "../../assets/blog/graz/";
async function article(root: string, front: string[], pictures = ["cover.png"]) {
  const folder = path.join(root, "src/assets/blog/graz");
  const entry = path.join(root, "src/content/blog/graz.md");
  fs.mkdirSync(folder, { recursive: true });
  fs.mkdirSync(path.dirname(entry), { recursive: true });
  for (const name of pictures) await plain(1600, 900, name.includes("en") ? BLUE : RED).png().toFile(path.join(folder, name));
  fs.writeFileSync(entry, `---\n${front.join("\n")}\n---\n`);
  return { root, folder, entry };
}
const COVER = [`cover: ${LINE}cover.png`, "coverKind: photo"];
const PREVIEW = `preview: ${LINE}preview.jpg`;

test("writes one picture, and names the line the front matter lacks", async ({}, info) => {
  const { root, folder, entry } = await article(info.outputPath(), [...COVER, 'credit: "© x"', "en:", '  title: "Graz"']);
  const before = fs.readFileSync(entry, "utf8");
  expect(await writePreviews("graz", root)).toEqual({ written: ["src/assets/blog/graz/preview.jpg"], missing: [{ field: "preview", line: PREVIEW }] });
  expect(fs.readdirSync(folder).sort()).toEqual(["cover.png", "preview.jpg"]);
  expect(fs.readFileSync(entry, "utf8")).toBe(before);

  await article(root, [...COVER, PREVIEW, "en:", '  title: "Graz"']);
  expect((await writePreviews("graz", root)).missing).toEqual([]);
});

test("an English cover gets its own picture", async ({}, info) => {
  const { root, folder } = await article(info.outputPath(),
    [...COVER, PREVIEW, "en:", `  cover: ${LINE}cover-en.png`], ["cover.png", "cover-en.png"]);
  const { written, missing } = await writePreviews("graz", root);
  expect(written).toEqual(["src/assets/blog/graz/preview.jpg", "src/assets/blog/graz/preview-en.jpg"]);
  expect(missing).toEqual([{ field: "en.preview", line: `  preview: ${LINE}preview-en.jpg` }]);
  expect(isRed((await raw(fs.readFileSync(path.join(folder, "preview.jpg")))).at(600, 300))).toBe(true);
  expect(isBlue((await raw(fs.readFileSync(path.join(folder, "preview-en.jpg")))).at(600, 300))).toBe(true);
});

test("an English credit of its own gets its own picture, the same credit does not", async ({}, info) => {
  const en = ["en:", `  preview: ${LINE}preview-en.jpg`];
  const { root, folder } = await article(info.outputPath(), [...COVER, PREVIEW, 'credit: "Foto: x"', ...en, '  credit: "Photo: x, edited"']);
  expect(await writePreviews("graz", root)).toMatchObject({ written: [expect.any(String), "src/assets/blog/graz/preview-en.jpg"], missing: [] });
  const [de, english] = ["preview.jpg", "preview-en.jpg"].map((name) => fs.readFileSync(path.join(folder, name)));
  expect(de.equals(english)).toBe(false);
  expect(english.equals(await previewPicture({ file: path.join(folder, "cover.png"), kind: "photo", credit: "Photo: x, edited" }))).toBe(true);

  await article(root, [...COVER, PREVIEW, 'credit: "© x"', "en:", '  credit: "© x"']);
  expect((await writePreviews("graz", root)).written).toHaveLength(1);
});

test("errors name the article and the file or field", async ({}, info) => {
  const root = info.outputPath();
  await article(root, [...COVER, "en: {}"], []);
  await expect(writePreviews("linz", root)).rejects.toThrow('Article "linz": missing src/content/blog/linz.md');
  await expect(writePreviews("graz", root)).rejects.toThrow('Article "graz": missing src/assets/blog/graz/cover.png');
  await article(root, ["coverKind: photo", "en: {}"]);
  await expect(writePreviews("graz", root)).rejects.toThrow('Article "graz": src/content/blog/graz.md has no cover');
  await article(root, [COVER[0], "coverKind: video", "en: {}"]);
  await expect(writePreviews("graz", root)).rejects.toThrow('Article "graz": coverKind must be photo or chart');
  await article(root, [...COVER, 'focus: "left top"', "en: {}"]);
  await expect(writePreviews("graz", root)).rejects.toThrow('Article "graz": focus must look like "50% 30%"');
  await article(root, [...COVER, "en: {}"]);
  fs.writeFileSync(path.join(root, "src/assets/blog/graz/cover.png"), "no picture");
  await expect(writePreviews("graz", root)).rejects.toThrow(/Article "graz": src\/assets\/blog\/graz\/cover\.png: /);
});

test("the command fails with a clear line", () => {
  const run = (...args: string[]) => spawnSync("node", ["scripts/article-preview.mjs", ...args], { encoding: "utf8" });
  const bare = run();
  expect(bare.status).toBe(1);
  expect(bare.stderr.trim()).toBe("Usage: npm run article:preview -- <id>");
  const unknown = run("no-such-article");
  expect(unknown.status).toBe(1);
  expect(unknown.stderr.trim()).toBe('Article "no-such-article": missing src/content/blog/no-such-article.md');
});
