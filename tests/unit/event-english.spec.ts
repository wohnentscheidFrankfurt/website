import { test, expect } from "@playwright/test";
import { englishIssues, englishProblems, flyerFor, imageFor, englishBody, mailParts, localized, shareFileName } from "../../src/lib/event-english.ts";

const en = { title: "T", imageAlt: "A" };
const base = { en };

test("a minimal event has no problems", () => {
  expect(englishProblems(base)).toEqual([]);
});

test("en.gallery must match gallery in length", () => {
  const gallery = [{}, {}];
  expect(englishProblems({ ...base, gallery, en: { ...en, gallery: [{ alt: "a" }, { alt: "b" }] } })).toEqual([]);
  expect(englishProblems({ ...base, gallery, en: { ...en, gallery: [{ alt: "a" }] } })).toHaveLength(1);
  expect(englishProblems({ ...base, gallery })).toHaveLength(1);
  expect(englishProblems({ ...base, en: { ...en, gallery: [{ alt: "a" }] } })).toHaveLength(1);
});

test("en.callout is required with callout", () => {
  expect(englishProblems({ ...base, callout: "x", en: { ...en, callout: "y" } })).toEqual([]);
  expect(englishProblems({ ...base, callout: "x" })).toHaveLength(1);
});

test("en.review is required with review", () => {
  expect(englishProblems({ ...base, review: "x", en: { ...en, review: "y" } })).toEqual([]);
  expect(englishProblems({ ...base, review: "x" })).toHaveLength(1);
});

test("en.flyerAlt is required with flyer", () => {
  expect(englishProblems({ ...base, flyer: "f", en: { ...en, flyerAlt: "y" } })).toEqual([]);
  expect(englishProblems({ ...base, flyer: "f" })).toHaveLength(1);
});

test("en.flyer needs en.flyerAlt", () => {
  expect(englishProblems({ ...base, flyer: "f", en: { ...en, flyer: "g", flyerAlt: "y" } })).toEqual([]);
  expect(englishProblems({ ...base, flyer: "f", en: { ...en, flyer: "g" } })).toEqual([
    "en.flyerAlt is required when flyer is set",
    "en.flyer needs en.flyerAlt",
  ]);
});

test("en.flyer needs the German flyer", () => {
  expect(englishProblems({ ...base, en: { ...en, flyer: "g", flyerAlt: "y" } })).toEqual(["en.flyer needs flyer"]);
});

test("flyerFor: German uses flyer and flyerAlt", () => {
  const d = { flyer: "de.png", flyerAlt: "de", en: { flyer: "en.png", flyerAlt: "en" } };
  expect(flyerFor(d, "de")).toEqual({ src: "de.png", wide: undefined, alt: "de" });
});

test("flyerFor: English uses en.flyer", () => {
  const d = { flyer: "de.png", flyerAlt: "de", en: { flyer: "en.png", flyerAlt: "en" } };
  expect(flyerFor(d, "en")).toEqual({ src: "en.png", alt: "en" });
});

test("flyerFor: English without en.flyer uses the German image and the English alt", () => {
  const d = { flyer: "de.png", flyerAlt: "de", en: { flyerAlt: "en" } };
  expect(flyerFor(d, "en")).toEqual({ src: "de.png", alt: "en" });
});

test("flyerFor: no flyer gives undefined", () => {
  expect(flyerFor({ en: {} }, "de")).toBeUndefined();
  expect(flyerFor({ en: {} }, "en")).toBeUndefined();
});

test("imageFor: German uses image and imageAlt", () => {
  const d = { image: "de.png", imageAlt: "de", en: { image: "en.png", imageAlt: "en" } };
  expect(imageFor(d, "de")).toEqual({ src: "de.png", alt: "de" });
});

test("imageFor: English uses en.image", () => {
  const d = { image: "de.png", imageAlt: "de", en: { image: "en.png", imageAlt: "en" } };
  expect(imageFor(d, "en")).toEqual({ src: "en.png", alt: "en" });
});

test("imageFor: English without en.image uses the German image and the English alt", () => {
  const d = { image: "de.png", imageAlt: "de", en: { imageAlt: "en" } };
  expect(imageFor(d, "en")).toEqual({ src: "de.png", alt: "en" });
});

test("englishBody splits at blank lines and trims", () => {
  expect(englishBody("a\n\nb\n")).toEqual(["a", "b"]);
  expect(englishBody("a\nb\n\n\n  c  \n")).toEqual(["a\nb", "c"]);
  expect(englishBody("")).toEqual([]);
});

test("mailParts finds the mail addresses of a paragraph", () => {
  expect(mailParts("No address. None.")).toEqual([{ text: "No address. None." }]);
  expect(mailParts("Write to info@example.org and wait.")).toEqual([
    { text: "Write to " }, { text: "info@example.org", mail: true }, { text: " and wait." },
  ]);
  expect(mailParts("a.b@example-site.org.")).toEqual([{ text: "a.b@example-site.org", mail: true }, { text: "." }]);
});

test("localized: German returns the German fields", () => {
  const d = {
    title: "t", subtitle: "s", address: "a", imageAlt: "i", callout: "c", review: "r",
    gallery: [{ alt: "ga", caption: "gc" }],
    en: { title: "T", subtitle: "S", address: "A", imageAlt: "I", callout: "C", review: "R", gallery: [{ alt: "GA", caption: "GC" }] },
  };
  expect(localized(d, "de")).toEqual({
    title: "t", subtitle: "s", address: "a", imageAlt: "i", callout: "c", review: "r",
    gallery: [{ alt: "ga", caption: "gc" }],
  });
  expect(localized(d, "en")).toEqual({
    title: "T", subtitle: "S", address: "A", imageAlt: "I", callout: "C", review: "R",
    gallery: [{ alt: "GA", caption: "GC" }],
  });
});

test("localized: English address falls back to the German one", () => {
  const d = { title: "t", imageAlt: "i", address: "a", en: { title: "T", imageAlt: "I" } };
  expect(localized(d, "en").address).toBe("a");
});

test("the shared flyer is named after the event", () => {
  expect(shareFileName("2026-11-28-get-together", "de", false)).toBe("wohnentscheid-flyer-2026-11-28-get-together.jpg");
  expect(shareFileName("2026-11-28-get-together", "de", true)).toBe("wohnentscheid-flyer-2026-11-28-get-together.jpg");
});

test("only an English image gets the English name", () => {
  expect(shareFileName("x", "en", true)).toBe("wohnentscheid-flyer-x-en.jpg");
  expect(shareFileName("x", "en", false)).toBe("wohnentscheid-flyer-x.jpg");
});

test("flyerWide needs flyer", () => {
  expect(englishProblems({ ...base, flyer: "f", flyerWide: "w", en: { ...en, flyerAlt: "y" } })).toEqual([]);
  expect(englishProblems({ ...base, flyerWide: "w" })).toEqual(["flyerWide needs flyer"]);
});

test("en.flyerWide needs flyerWide", () => {
  const d = { ...base, flyer: "f", en: { ...en, flyerAlt: "y", flyerWide: "w" } };
  expect(englishProblems(d)).toEqual(["en.flyerWide needs flyerWide"]);
  expect(englishProblems({ ...d, flyerWide: "w" })).toEqual([]);
});

test("en.flyer and flyerWide need en.flyerWide", () => {
  const d = { ...base, flyer: "f", flyerWide: "w", en: { ...en, flyer: "g", flyerAlt: "y" } };
  expect(englishProblems(d)).toEqual(["en.flyer and flyerWide need en.flyerWide"]);
  expect(englishProblems({ ...d, en: { ...d.en, flyerWide: "v" } })).toEqual([]);
});

test("en.wallTitle is required with wallTitle", () => {
  expect(englishProblems({ ...base, wallTitle: "x", en: { ...en, wallTitle: "y" } })).toEqual([]);
  expect(englishProblems({ ...base, wallTitle: "x" })).toEqual(["en.wallTitle is required when wallTitle is set"]);
});

test("at most 6 gallery entries have wall: true", () => {
  const entry = (wall: boolean) => ({ wall });
  const en6 = { ...en, gallery: Array.from({ length: 7 }, () => ({ alt: "a" })) };
  const seven = Array.from({ length: 7 }, () => entry(true));
  expect(englishProblems({ ...base, gallery: seven, en: en6 })).toEqual(["at most 6 gallery entries have wall: true"]);
  expect(englishProblems({ ...base, gallery: [...seven.slice(0, 6), entry(false)], en: en6 })).toEqual([]);
});

test("flyerFor: wide image per language", () => {
  const d = { flyer: "de.png", flyerWide: "de-w.png", flyerAlt: "de", en: { flyer: "en.png", flyerWide: "en-w.png", flyerAlt: "en" } };
  expect(flyerFor(d, "de")).toEqual({ src: "de.png", wide: "de-w.png", alt: "de" });
  expect(flyerFor(d, "en")).toEqual({ src: "en.png", wide: "en-w.png", alt: "en" });
});

test("flyerFor: English without en.flyer uses the German wide image", () => {
  const d = { flyer: "de.png", flyerWide: "de-w.png", flyerAlt: "de", en: { flyerAlt: "en" } };
  expect(flyerFor(d, "en")).toEqual({ src: "de.png", wide: "de-w.png", alt: "en" });
});

test("flyerFor: English with en.flyer but no en.flyerWide has no wide image", () => {
  const d = { flyer: "de.png", flyerWide: "de-w.png", flyerAlt: "de", en: { flyer: "en.png", flyerAlt: "en" } };
  expect(flyerFor(d, "en")).toEqual({ src: "en.png", wide: undefined, alt: "en" });
});

test("rules name the block of the front matter they are about", () => {
  expect(englishIssues({ ...base, flyerWide: "w" }).map((p) => p.path)).toEqual([["flyerWide"]]);
  const seven = Array.from({ length: 7 }, () => ({ wall: true }));
  const en7 = { ...en, gallery: seven.map(() => ({ alt: "a" })) };
  expect(englishIssues({ ...base, gallery: seven, en: en7 }).map((p) => p.path)).toEqual([["gallery"]]);
  expect(englishIssues({ ...base, callout: "x" }).map((p) => p.path)).toEqual([["en"]]);
});
