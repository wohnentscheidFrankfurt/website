import { test, expect } from "@playwright/test";
import { placeStyle, wallEvent, wallItems, wallPlaces, wallTitle } from "../../src/lib/wall.ts";

test("wallEvent picks the latest event with a gallery", () => {
  const a = { id: "a", start: new Date("2026-01-01T10:00:00Z"), gallery: [1] };
  const b = { id: "b", start: new Date("2026-03-01T10:00:00Z"), gallery: [1] };
  const c = { id: "c", start: new Date("2026-05-01T10:00:00Z"), gallery: [] };
  const d = { id: "d", start: new Date("2026-06-01T10:00:00Z") };
  expect(wallEvent([a, b, c, d])?.id).toBe("b");
  expect(wallEvent([c, d])).toBeUndefined();
  expect(wallEvent([])).toBeUndefined();
});

test("wallItems: marked entries in gallery order", () => {
  expect(wallItems([{}, { wall: true }, { wall: false }, { wall: true }])).toEqual([1, 3]);
});

test("wallItems: without marks the first six", () => {
  expect(wallItems(Array.from({ length: 9 }, () => ({})))).toEqual([0, 1, 2, 3, 4, 5]);
  expect(wallItems([{}, {}, {}])).toEqual([0, 1, 2]);
  expect(wallItems([])).toEqual([]);
});

test("wallTitle: field wins, else date fallback in Berlin time", () => {
  const start = new Date("2026-11-28T14:00:00+01:00");
  expect(wallTitle({ start, wallTitle: "Eigen", en: { wallTitle: "Own" } }, "de")).toBe("Eigen");
  expect(wallTitle({ start, wallTitle: "Eigen", en: { wallTitle: "Own" } }, "en")).toBe("Own");
  expect(wallTitle({ start, en: {} }, "de")).toBe("Unser Treffen am 28. November");
  expect(wallTitle({ start, en: {} }, "en")).toBe("Our meeting on 28 November");
  expect(wallTitle({ start: new Date("2026-11-28T23:30:00Z"), en: {} }, "de")).toBe("Unser Treffen am 29. November");
});

test("wallPlaces: one place per print, inside the wall, rows centred below six", () => {
  expect(wallPlaces(0)).toEqual([]);
  for (let count = 1; count <= 6; count++) {
    const places = wallPlaces(count);
    expect(places).toHaveLength(count);
    for (const p of places) {
      expect(p.left).toBeGreaterThanOrEqual(1);
      expect(p.left + p.width).toBeLessThanOrEqual(99);
    }
    if (count === 6) continue;
    // Rows: the upper one starts at the top, the lower one a third down. Each row stands in the middle.
    for (const row of [places.filter((p) => p.top < 15), places.filter((p) => p.top >= 15)]) {
      if (row.length === 0) continue;
      const left = Math.min(...row.map((p) => p.left));
      const right = 100 - Math.max(...row.map((p) => p.left + p.width));
      expect(Math.abs(left - right)).toBeLessThanOrEqual(2);
    }
  }
});

test("placeStyle: the custom properties of a place", () => {
  expect(placeStyle({ left: 1, width: 35, top: 2.7, z: 4, inset: 16 }))
    .toBe("--left: 1%; --width: 35%; --top: 2.7%; --z: 4; --inset: 16%");
  expect(placeStyle({ left: 28, width: 44, top: 0, z: 1 })).toBe("--left: 28%; --width: 44%; --top: 0%; --z: 1; --inset: 0%");
});
