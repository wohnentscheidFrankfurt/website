// Pure logic of the press page: the schema of an entry, the order and the date line.
// No Astro runtime imports, so unit tests can load it.
import { z } from "astro/zod";
import type { Lang } from "../i18n/routes";
import { ui } from "../i18n/ui";

export const PRESS_KINDS = ["article", "interview", "background", "podcast", "radio", "tv"] as const;
export type PressKind = (typeof PRESS_KINDS)[number];

/** One report in src/content/press.yaml. How to add one: docs/add-press.md. */
export const pressEntry = z.object({
  id: z.string().min(1),
  /** Day of first publication. */
  date: z.coerce.date(),
  /** The medium, as it names itself. */
  outlet: z.string().min(1),
  /** The headline, verbatim. */
  title: z.string().min(1),
  url: z.string().url().startsWith("https://"),
  kind: z.enum(PRESS_KINDS),
  /** Language of the report. The clipping carries it when it differs from the page. */
  lang: z.enum(["de", "en"]).default("de"),
  /** Label for a paywall, e.g. "FAZ+". */
  paywall: z.string().min(1).optional(),
  /** Start of the part about us in audio, e.g. "3:17". */
  from: z.string().regex(/^\d+:\d{2}$/).optional(),
  /** Only sentences of people of the initiative, as printed. */
  quote: z.string().min(1).optional(),
});

/** The ids of press.yaml in file order. getCollection does not keep that order. */
export function idsInFile(source: string): string[] {
  return [...source.matchAll(/^-\s+id:\s*["']?([^"'\s]+)["']?\s*$/gm)].map((m) => m[1]);
}

/** Newest first. Reports of the same day keep their order in the file (`order`: ids in file order). */
export function sortPress<T extends { id: string; date: Date }>(entries: T[], order: string[]): T[] {
  return [...entries].sort((a, b) => +b.date - +a.date || order.indexOf(a.id) - order.indexOf(b.id));
}

/** "2. Oktober 2026 · Podcast, ab 3:17" or "1 October 2026 · Article · FAZ+".
 *  Non-breaking spaces after "·" and in "ab 3:17": in a narrow column the dot starts the next line
 *  and "ab" never ends a line. */
export function dateLine(e: { date: Date; kind: PressKind; paywall?: string; from?: string }, lang: Lang): string {
  const t = ui[lang].press;
  const day = new Intl.DateTimeFormat(lang === "de" ? "de-DE" : "en-GB", {
    day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Berlin",
  }).format(e.date);
  const kind = e.from ? `${t.kinds[e.kind]}, ${t.from}\u00a0${e.from}` : t.kinds[e.kind];
  return [day, kind, e.paywall].filter(Boolean).join(" ·\u00a0");
}
