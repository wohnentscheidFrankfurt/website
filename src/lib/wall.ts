// Choices for the photo wall on the start page. Pure, no Astro imports.
import type { Lang } from "../i18n/routes.ts";

const TZ = "Europe/Berlin";
const WALL_SIZE = 6;

/** The latest past event that has a gallery. */
export function wallEvent<T extends { start: Date; gallery?: unknown[] }>(past: T[]): T | undefined {
  return past
    .filter((e) => (e.gallery?.length ?? 0) > 0)
    .sort((a, b) => +b.start - +a.start)[0];
}

/** Indices of the gallery entries on the wall: the marked ones, else the first six. */
export function wallItems<G extends { wall?: boolean }>(gallery: G[]): number[] {
  const marked = gallery.flatMap((g, i) => (g.wall ? [i] : []));
  if (marked.length > 0) return marked;
  return Array.from({ length: Math.min(WALL_SIZE, gallery.length) }, (_, i) => i);
}

/** Title above the wall. The field wins. Else "Unser Treffen am 28. November". */
export function wallTitle(
  data: { start: Date; wallTitle?: string; en: { wallTitle?: string } },
  lang: Lang,
): string {
  const own = lang === "de" ? data.wallTitle : data.en.wallTitle;
  if (own) return own;
  const day = new Intl.DateTimeFormat(lang === "de" ? "de-DE" : "en-GB", {
    day: "numeric", month: "long", timeZone: TZ,
  }).format(data.start);
  return lang === "de" ? `Unser Treffen am ${day}` : `Our meeting on ${day}`;
}

/** A print's place in the desktop collage. left, width and top in % of the wall's width; z is the stacking order.
 *  inset (in % of the print) keeps the caption out of the strip that the next print covers. */
export interface Place {
  left: number;
  width: number;
  top: number;
  z: number;
  inset?: number;
}

// One layout per number of prints. The upper row lies on the lower one, each print on its left neighbour,
// so no print covers a caption. Below six each row stands in the middle. Six is mockup B.
const PLACES: Place[][] = [
  [],
  [{ left: 28, width: 44, top: 0, z: 1 }],
  [
    { left: 9, width: 42, top: 2.7, z: 1, inset: 12 },
    { left: 48, width: 43, top: 0, z: 2 },
  ],
  [
    { left: 1, width: 34, top: 2.7, z: 1, inset: 13 },
    { left: 32, width: 35, top: 0, z: 2, inset: 13 },
    { left: 64, width: 35, top: 4.5, z: 3 },
  ],
  [
    { left: 14, width: 35, top: 2.7, z: 3, inset: 13 },
    { left: 46, width: 38, top: 0, z: 4 },
    { left: 7, width: 37, top: 36, z: 1 },
    { left: 54, width: 38, top: 34.5, z: 2 },
  ],
  [
    { left: 1, width: 34, top: 2.7, z: 3, inset: 13 },
    { left: 32, width: 35, top: 0, z: 4, inset: 13 },
    { left: 64, width: 35, top: 4.5, z: 5 },
    { left: 15, width: 35, top: 36, z: 1, inset: 13 },
    { left: 47, width: 37, top: 34.5, z: 2 },
  ],
  [
    { left: 1, width: 35, top: 2.7, z: 4, inset: 16 },
    { left: 31, width: 30, top: 0, z: 5, inset: 18 },
    { left: 57, width: 27, top: 4.5, z: 6 },
    { left: 14, width: 28, top: 33, z: 1 },
    { left: 47, width: 34, top: 30, z: 2 },
    { left: 78, width: 21, top: 26, z: 3 },
  ],
];

/** The places of a wall of `count` prints (at most six). */
export function wallPlaces(count: number): Place[] {
  return PLACES[Math.min(count, WALL_SIZE)];
}

/** A place as custom properties for the print's style attribute. The CSS uses them from 900 px. */
export function placeStyle(p: Place): string {
  return `--left: ${p.left}%; --width: ${p.width}%; --top: ${p.top}%; --z: ${p.z}; --inset: ${p.inset ?? 0}%`;
}
