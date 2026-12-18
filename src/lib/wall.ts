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
