import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { dateLine, idsInFile, pressEntry, sortPress } from "../../src/lib/press.ts";

// WCAG relative luminance of "#rrggbb".
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// color-mix(in srgb, hex share, #000): every channel times share.
function mix(hex: string, share: number): string {
  return "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * share).toString(16).padStart(2, "0")).join("");
}

test("the date line names date, kind and extras", () => {
  const d = new Date("2026-10-02");
  expect(dateLine({ date: d, kind: "podcast", from: "3:17" }, "de")).toBe("2. Oktober 2026 ·\u00a0Podcast, ab\u00a03:17");
  expect(dateLine({ date: d, kind: "podcast", from: "3:17" }, "en")).toBe("2 October 2026 ·\u00a0Podcast, from\u00a03:17");
  expect(dateLine({ date: new Date("2026-10-01"), kind: "article", paywall: "FAZ+" }, "de")).toBe("1. Oktober 2026 ·\u00a0Artikel ·\u00a0FAZ+");
  expect(dateLine({ date: new Date("2026-09-24"), kind: "background" }, "en")).toBe("24 September 2026 ·\u00a0Background");
});

test("newest first, same day keeps the file order", () => {
  // The collection may hand the entries over in any order.
  const entries = [
    { id: "d", date: new Date("2026-09-24") },
    { id: "c", date: new Date("2026-11-12") },
    { id: "a", date: new Date("2026-09-24") },
    { id: "b", date: new Date("2026-11-12") },
  ];
  expect(sortPress(entries, ["a", "b", "c", "d"]).map((e) => e.id)).toEqual(["b", "c", "a", "d"]);
});

test("the ids in the file, in their order", () => {
  const source = "# comment\n\n- id: 2026-11-12-fr\n  date: 2026-11-12\n\n- id: \"2026-11-12-fr-2\"\n  title: \"- id: no\"\n- id: '2026-09-24-x'\n";
  expect(idsInFile(source)).toEqual(["2026-11-12-fr", "2026-11-12-fr-2", "2026-09-24-x"]);
});

test("the schema refuses a wrong kind, http and a bad start", () => {
  const ok = { id: "x", date: "2026-11-29", outlet: "FR", title: "T", url: "https://www.fr.de/a", kind: "article" };
  expect(pressEntry.safeParse(ok).success).toBe(true);
  expect(pressEntry.safeParse({ ...ok, kind: "blog" }).success).toBe(false);
  expect(pressEntry.safeParse({ ...ok, url: "http://www.fr.de/a" }).success).toBe(false);
  expect(pressEntry.safeParse({ ...ok, from: "3 min" }).success).toBe(false);
  expect(pressEntry.parse(ok).lang).toBe("de");
});

test("text on every paper colour reaches 7:1 at the darkest point", () => {
  for (const paper of ["#ccffcc", "#ccffff", "#ccccff", "#ffcccc", "#ffffcc"]) {
    expect(contrast("#1d1b17", mix(paper, 0.93))).toBeGreaterThanOrEqual(7);
  }
});

// Holds for any list: adding a report must not break the tests (docs/add-press.md).
test("ids in the YAML file are unique and start with a date", () => {
  const ids = idsInFile(readFileSync("src/content/press.yaml", "utf8"));
  expect(ids.length).toBeGreaterThan(0);
  expect(new Set(ids).size).toBe(ids.length);
  for (const id of ids) expect(id).toMatch(/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/);
});
