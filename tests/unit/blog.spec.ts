import { test, expect } from "@playwright/test";
import { z } from "astro/zod";
import {
  articleEntry, articlePath, articleProblems, barBoxes, cropBox, idProblems, localizedArticle, longDay,
  missingFiles, openingMark, previewProblems, related, sourcesProblems, sortArticles, titleLines, titleMeasure, widestWord,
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

test("a teaser has at most 110 characters, in both languages", () => {
  const schema = articleEntry(image);
  const german = (teaser: string) => schema.safeParse({ ...valid, teaser });
  const english = (teaser: string) => schema.safeParse({ ...valid, en: { ...valid.en, teaser } });
  for (const [parse, path] of [[german, ["teaser"]], [english, ["en", "teaser"]]] as const) {
    expect(parse("x".repeat(110)).success).toBe(true);
    expect(parse("").success).toBe(false);
    const issues = parse("x".repeat(111)).error?.issues ?? [];
    expect(issues.map((issue) => issue.path)).toEqual([path]);
    expect(issues[0].message).toBe("A teaser has at most 110 characters, because a longer one pushes the title over the picture on phones.");
  }
});

test("a fact can carry a unit and a note", () => {
  const schema = articleEntry(image);
  const fact = { value: "5,50 €", label: "Gemeindebau", unit: "je m²", note: "Viele bleiben ein Leben lang." };
  const parsed = schema.parse({ ...valid, facts: [fact], en: { ...valid.en, facts: [{ value: "€5.50", label: "Council housing" }] } });
  expect(parsed.facts).toEqual([fact]);
  expect(parsed.en.facts).toEqual([{ value: "€5.50", label: "Council housing" }]);
  expect(schema.safeParse({ ...valid, facts: [{ ...fact, unit: "" }], en: { ...valid.en, facts: [fact] } }).success).toBe(false);
});

test("the schema reports a broken cross-field rule", () => {
  const result = articleEntry(image).safeParse({ ...valid, en: { ...valid.en, cover: pic() } });
  expect(result.success).toBe(false);
  expect(JSON.stringify(result.error?.issues)).toContain("en.preview");
});

// Astro resolves image() after the schema has run. Until then a picture is a marked path without width and height.
test("the schema passes pictures that Astro has not resolved yet", () => {
  const path = () => z.string() as unknown as ReturnType<typeof image>;
  const data = { ...valid, cover: "__ASTRO_IMAGE_a.jpg", preview: "__ASTRO_IMAGE_b.jpg" };
  expect(articleEntry(path).safeParse(data).success).toBe(true);
});

test("the preview is exactly 1200 by 630", () => {
  expect(previewProblems("wien", { preview, en: {} })).toEqual([]);
  expect(previewProblems("wien", { preview: pic(1200, 631), en: {} })).toEqual(['Article "wien": preview must be exactly 1200 x 630']);
  expect(previewProblems("wien", { preview, en: { preview: pic(600, 315) } })).toEqual(['Article "wien": en.preview must be exactly 1200 x 630']);
});

test("en.cover needs en.preview", () => {
  const en = { ...valid.en, cover: pic() };
  expect(articleProblems({ ...valid, preview, en })).toHaveLength(1);
  expect(articleProblems({ ...valid, preview, en: { ...en, preview } })).toEqual([]);
});

test("an en.credit that differs needs en.preview, the same credit does not", () => {
  const article = (credit: string | undefined, en: object) => articleProblems({ ...valid, credit, en: { ...valid.en, ...en } });
  expect(article("Foto: A", { credit: "Photo: A" })).toEqual([expect.stringContaining("en.preview")]);
  expect(article(undefined, { credit: "Photo: A" })).toHaveLength(1);
  expect(article("Foto: A", { credit: "Photo: A", preview })).toEqual([]);
  expect(article("© A", { credit: "© A" })).toEqual([]);
  expect(article("© A", {})).toEqual([]);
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

test("the order of a day does not depend on the locale", () => {
  const day = { date: new Date("2026-12-01") };
  // Every locale sorts "ä" before "z".
  expect(sortArticles([{ id: "ä", data: day }, { id: "z", data: day }]).map((a) => a.id)).toEqual(["z", "ä"]);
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

test("localizedArticle falls back to the German credit, and takes an English one", () => {
  const data = { ...valid, credit: "Foto: A, bearbeitet" };
  expect(localizedArticle(data, "de").credit).toBe("Foto: A, bearbeitet");
  expect(localizedArticle(data, "en").credit).toBe("Foto: A, bearbeitet");
  expect(localizedArticle({ ...data, en: { ...valid.en, credit: "Photo: A, edited" } }, "en").credit).toBe("Photo: A, edited");
  expect(localizedArticle(valid, "en").credit).toBeUndefined();
});

test("titleLines counts the lines of a chart title at full size", () => {
  expect(titleLines("Wem gehört Frankfurt?")).toBe(1);
  // As many characters, but wider ones.
  expect(titleLines("Woher kommt Wohnraum?")).toBe(2);
  expect(titleLines("Wem gehören die Wohnungen in Frankfurt?")).toBe(2);
});

test("barBoxes draws all bars to one scale", () => {
  expect(barBoxes([492, 123])).toEqual([{ left: 0, width: 100 }, { left: 0, width: 25 }]);
  expect(barBoxes([0, 0])).toEqual([{ left: 0, width: 0 }, { left: 0, width: 0 }]);
});

test("barBoxes puts negative values left of a common zero", () => {
  expect(barBoxes([300, -100])).toEqual([{ left: 25, width: 75 }, { left: 0, width: 25 }]);
  expect(barBoxes([-50, -100])).toEqual([{ left: 50, width: 50 }, { left: 0, width: 100 }]);
});

test("longDay writes the day in full", () => {
  expect(longDay(new Date("2026-10-02"), "de")).toBe("2. Oktober 2026");
  expect(longDay(new Date("2026-10-02"), "en")).toBe("2 October 2026");
});

test("widestWord adds up the widths of the capitals of the widest word", () => {
  expect(widestWord("Nacht")).toBeCloseTo(5 * 0.61);
  // M and W are wide, I is narrow.
  expect(widestWord("Wien")).toBeCloseTo(0.81 + 0.3 + 2 * 0.61);
  expect(widestWord("MMMM Nacht")).toBeCloseTo(4 * 0.81);
  // The widest word, not the one with the most letters.
  expect(widestWord("Illinois Mammut")).toBeCloseTo(3 * 0.81 + 3 * 0.61);
  // In capitals, "ß" becomes "SS".
  expect(widestWord("Maß")).toBeCloseTo(0.81 + 3 * 0.61);
  expect(widestWord("Zwischennutzung in Büroleerstand")).toBeCloseTo(0.81 + 0.3 + 0.66 + 12 * 0.61);
});

test("a no-break space in a title is no place to break", () => {
  expect(widestWord("8.700\u00a0Wohnungen")).toBeCloseTo(4 * 0.61 + 0.3 + 0.3 + 0.81 + 2 * 0.66 + 6 * 0.61);
  expect(titleMeasure("Rund 8.700\u00a0Wohnungen leer")).toBe(15);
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

test("an id holds only lower case ASCII letters, digits and hyphens", () => {
  expect(idProblems(["src/content/blog/haus-2.md", "/src/articles/haus-2/de.astro", "/src/articles/haus-2/en.astro"])).toEqual([]);
  for (const id of ["Wien", "münchen", "zwei worte", "a_b", "a.b"]) {
    const message = `Article "${id}": the id may hold only lower case ASCII letters, digits and hyphens`;
    expect(idProblems([`src/content/blog/${id}.md`])).toEqual([message]);
    // The folder of the texts counts too, and each id is named once.
    expect(idProblems([`/src/articles/${id}/de.astro`, `/src/articles/${id}/en.astro`])).toEqual([message]);
  }
});

test("an article needs its sources, only a look back may go without", () => {
  const text = '<p>Text</p>\n<Sources><a href="https://example.org">Quelle</a>';
  expect(sourcesProblems("wien", "de", false, text)).toEqual([]);
  expect(sourcesProblems("wien", "de", true, "<p>Text</p>")).toEqual([]);
  expect(sourcesProblems("wien", "en", false, '---\nimport Sources from "x";\n---\n<p>Text</p>'))
    .toEqual(['Article "wien": src/articles/wien/en.astro has no <Sources> block. Only an article with recap: true may go without']);
});

test("a sources block without a link is a problem, a look back may go without", () => {
  const empty = '<Sources>\n  <p>Titelbild: Foto</p>\n</Sources>';
  const linked = '<Sources>\n  <ul><li>Zahl: <a href="https://example.org/x">Quelle</a></li></ul>\n</Sources>';
  expect(sourcesProblems("wien", "de", false, linked)).toEqual([]);
  expect(sourcesProblems("wien", "de", true, empty)).toEqual([]);
  expect(sourcesProblems("wien", "de", false, empty))
    .toEqual(['Article "wien": src/articles/wien/de.astro has a <Sources> block without a link. Only an article with recap: true may go without']);
  // A link before the block does not count.
  expect(sourcesProblems("wien", "de", false, '<a href="/x">x</a>\n' + empty)).toHaveLength(1);
});

test("articlePath gives the page of an article", () => {
  expect(articlePath("de", "wien")).toBe("/blog/wien/");
  expect(articlePath("en", "wien")).toBe("/en/blog/wien/");
});

test("openingMark splits the first quotation mark of the language from a quote", () => {
  expect(openingMark("„Der <mark>Boden</mark> …“", "de")).toEqual({ mark: "„", rest: "Der <mark>Boden</mark> …“" });
  expect(openingMark("\n  “The ‘land’ …”\n", "en")).toEqual({ mark: "“", rest: "The ‘land’ …”" });
  expect(openingMark("Der Boden …“", "de")).toBeNull();
  expect(openingMark('"Der Boden …"', "de")).toBeNull();
  // The marks of the other language.
  expect(openingMark("“The land …”", "de")).toBeNull();
  expect(openingMark("„Der Boden …“", "en")).toBeNull();
});
