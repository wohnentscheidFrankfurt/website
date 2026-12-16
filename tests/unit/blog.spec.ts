import { test, expect } from "@playwright/test";
import { z } from "astro/zod";
import {
  articleEntry, articlePath, articleProblems, cropBox, localizedArticle, longDay,
  missingFiles, related, sortArticles, titleMeasure,
} from "../../src/lib/blog.ts";

// Stand-in for Astro's image(): any object with width and height.
const image = () => z.object({ src: z.string(), width: z.number(), height: z.number() });
const pic = (width = 1600, height = 900) => ({ src: "/x.jpg", width, height });
const preview = pic(1200, 630);

const valid = {
  title: "Wien",
  teaser: "Teaser",
  date: "2026-12-01",
  cover: pic(),
  coverAlt: "Alt",
  coverKind: "photo",
  preview,
  en: { title: "Vienna", teaser: "Teaser", coverAlt: "Alt" },
};

test("a minimal article passes the schema, recap defaults to false", () => {
  const parsed = articleEntry(image).parse(valid);
  expect(parsed.recap).toBe(false);
  expect(parsed.date).toBeInstanceOf(Date);
});

test("the schema rejects at most two facts, a wrong cover kind and a bad focus", () => {
  const schema = articleEntry(image);
  const fact = { value: "1", label: "x" };
  expect(schema.safeParse({ ...valid, facts: [fact, fact], en: { ...valid.en, facts: [fact, fact] } }).success).toBe(true);
  expect(schema.safeParse({ ...valid, facts: [fact, fact, fact], en: { ...valid.en, facts: [fact, fact, fact] } }).success).toBe(false);
  expect(schema.safeParse({ ...valid, coverKind: "video" }).success).toBe(false);
  expect(schema.safeParse({ ...valid, focus: "72% 30%" }).success).toBe(true);
  expect(schema.safeParse({ ...valid, focus: "left top" }).success).toBe(false);
});

test("the schema reports a broken cross-field rule", () => {
  const result = articleEntry(image).safeParse({ ...valid, preview: pic(800, 600) });
  expect(result.success).toBe(false);
  expect(JSON.stringify(result.error?.issues)).toContain("1200");
});

test("the preview is exactly 1200 by 630", () => {
  expect(articleProblems({ ...valid, preview })).toEqual([]);
  expect(articleProblems({ ...valid, preview: pic(1200, 631) })).toHaveLength(1);
  expect(articleProblems({ ...valid, preview, en: { ...valid.en, preview: pic(600, 315) } })).toHaveLength(1);
});

test("en.cover needs en.preview", () => {
  const en = { ...valid.en, cover: pic() };
  expect(articleProblems({ ...valid, preview, en })).toHaveLength(1);
  expect(articleProblems({ ...valid, preview, en: { ...en, preview } })).toEqual([]);
});

test("en.facts has as many entries as facts", () => {
  const fact = { value: "1", label: "x" };
  expect(articleProblems({ ...valid, preview, facts: [fact], en: { ...valid.en, facts: [fact] } })).toEqual([]);
  expect(articleProblems({ ...valid, preview, facts: [fact] })).toHaveLength(1);
  expect(articleProblems({ ...valid, preview, en: { ...valid.en, facts: [fact] } })).toHaveLength(1);
});

test("newest first, the same day by id", () => {
  const list = [
    { id: "b", data: { date: new Date("2026-11-01") } },
    { id: "z", data: { date: new Date("2026-12-01") } },
    { id: "a", data: { date: new Date("2026-12-01") } },
  ];
  expect(sortArticles(list).map((a) => a.id)).toEqual(["a", "z", "b"]);
  expect(list.map((a) => a.id)).toEqual(["b", "z", "a"]);
});

test("related leaves the article out and gives what exists", () => {
  const mk = (id: string, day: number) => ({ id, data: { date: new Date(2026, 11, day) } });
  const two = [mk("a", 1), mk("b", 2)];
  expect(related(two, "a").map((a) => a.id)).toEqual(["b"]);
  const five = [mk("a", 1), mk("b", 2), mk("c", 3), mk("d", 4), mk("e", 5)];
  expect(related(five, "e").map((a) => a.id)).toEqual(["d", "c", "b"]);
  expect(related(five, "e", 2).map((a) => a.id)).toEqual(["d", "c"]);
  expect(related([mk("a", 1)], "a")).toEqual([]);
});

test("localizedArticle falls back to the German cover, preview and facts", () => {
  const fact = { value: "1", label: "x" };
  const data = { ...valid, focus: "10% 20%", facts: [fact], recap: true };
  const de = localizedArticle(data, "de");
  expect(de).toMatchObject({ title: "Wien", cover: data.cover, preview, facts: [fact], focus: "10% 20%", recap: true });
  const en = localizedArticle(data, "en");
  expect(en).toMatchObject({ title: "Vienna", coverAlt: "Alt", cover: data.cover, preview, facts: [fact], focus: "10% 20%", recap: true });
  const enOwn = localizedArticle(
    { ...data, en: { ...valid.en, cover: pic(10, 10), preview: pic(1200, 630), facts: [{ value: "2", label: "y" }] } },
    "en",
  );
  expect(enOwn.cover).toEqual(pic(10, 10));
  expect(enOwn.facts).toEqual([{ value: "2", label: "y" }]);
});

test("longDay writes the day in full", () => {
  expect(longDay(new Date("2026-10-02"), "de")).toBe("2. Oktober 2026");
  expect(longDay(new Date("2026-10-02"), "en")).toBe("2 October 2026");
});

test("titleMeasure is the longer of the longest word and half the title", () => {
  expect(titleMeasure("Wien")).toBe(4);
  expect(titleMeasure("Zwischennutzung in Büroleerstand")).toBe(16);
  expect(titleMeasure("Ein sehr langer Titel mit vielen kurzen Wörtern")).toBe(24);
  expect(titleMeasure("Verwaltungsvorschriftenkunde")).toBe(28);
});

test("cropBox places the largest box like object-position", () => {
  // 1600 x 900 into 1:1: a 900 square, free space 700 horizontally.
  expect(cropBox(1600, 900, "50% 50%", 1)).toEqual({ left: 350, top: 0, width: 900, height: 900 });
  expect(cropBox(1600, 900, "0% 0%", 1)).toEqual({ left: 0, top: 0, width: 900, height: 900 });
  expect(cropBox(1600, 900, "100% 0%", 1)).toEqual({ left: 700, top: 0, width: 900, height: 900 });
  // 1000 x 1000 into 2:1: a 1000 x 500 strip, free space 500 vertically.
  expect(cropBox(1000, 1000, "50% 30%", 2)).toEqual({ left: 0, top: 150, width: 1000, height: 500 });
  // The same ratio keeps the whole picture.
  expect(cropBox(1200, 630, "50% 50%", 1200 / 630)).toEqual({ left: 0, top: 0, width: 1200, height: 630 });
});

test("cropBox stays inside the picture with integers", () => {
  const box = cropBox(1001, 777, "72% 30%", 1200 / 630);
  for (const v of Object.values(box)) expect(Number.isInteger(v)).toBe(true);
  expect(box.left).toBeGreaterThanOrEqual(0);
  expect(box.top).toBeGreaterThanOrEqual(0);
  expect(box.left + box.width).toBeLessThanOrEqual(1001);
  expect(box.top + box.height).toBeLessThanOrEqual(777);
});

test("missingFiles names the article and the file", () => {
  const ok = ["/src/articles/wien/de.astro", "/src/articles/wien/en.astro"];
  expect(missingFiles(["wien"], ok)).toEqual([]);
  const noEn = missingFiles(["wien"], ["../src/articles/wien/de.astro"]);
  expect(noEn).toHaveLength(1);
  expect(noEn[0]).toContain("src/articles/wien/en.astro");
  expect(noEn[0]).toContain("wien");
  expect(missingFiles(["wien"], [])).toHaveLength(2);
});

test("missingFiles reports a text folder without front matter", () => {
  const problems = missingFiles([], ["/src/articles/graz/de.astro", "/src/articles/graz/en.astro"]);
  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain("src/content/blog/graz.md");
});

test("articlePath gives the page of an article", () => {
  expect(articlePath("de", "wien")).toBe("/blog/wien/");
  expect(articlePath("en", "wien")).toBe("/en/blog/wien/");
});
