// Pure logic of the blog: the schema of an article, order, related articles, measures and file checks.
// No Astro runtime imports, so unit tests can load it.
import { z } from "astro/zod";
import { route, type Lang } from "../i18n/routes.ts";

/** What the schema needs of an image: Astro's ImageMetadata has width and height. */
interface Picture {
  width: number;
  height: number;
}

export const PREVIEW_SIZE = { width: 1200, height: 630 } as const;

/** A CSS position such as "72% 30%". */
const FOCUS = /^\d{1,3}(\.\d+)?% \d{1,3}(\.\d+)?%$/;

const fact = z.object({ value: z.string().min(1), label: z.string().min(1) });

/** Front matter of src/content/blog/<id>.md. `image` is the image() helper of the collection schema. */
export function articleEntry(image: () => z.ZodType<Picture>) {
  return z
    .object({
      title: z.string().min(1),
      teaser: z.string().min(1),
      date: z.coerce.date(),
      cover: image(),
      coverAlt: z.string().min(1),
      /** A photo is cropped to the page. A chart is shown whole. */
      coverKind: z.enum(["photo", "chart"]),
      /** CSS position of the cover crop, e.g. "72% 30%". */
      focus: z.string().regex(FOCUS).optional(),
      credit: z.string().min(1).optional(),
      facts: z.array(fact).max(2).optional(),
      /** Link preview picture, exactly 1200 x 630. */
      preview: image(),
      recap: z.boolean().default(false),
      en: z.object({
        title: z.string().min(1),
        teaser: z.string().min(1),
        coverAlt: z.string().min(1),
        cover: image().optional(),
        preview: image().optional(),
        facts: z.array(fact).max(2).optional(),
      }),
    })
    .superRefine((a, ctx) => {
      for (const message of articleProblems(a)) ctx.addIssue({ code: "custom", message });
    });
}

export interface ArticleFields {
  preview: Picture;
  facts?: unknown[];
  en: { cover?: unknown; preview?: Picture; facts?: unknown[] };
}

/** One message per broken cross-field rule. */
export function articleProblems(data: ArticleFields): string[] {
  const problems: string[] = [];
  const size = `${PREVIEW_SIZE.width} x ${PREVIEW_SIZE.height}`;
  const isPreviewSize = (p: Picture) => p.width === PREVIEW_SIZE.width && p.height === PREVIEW_SIZE.height;
  if (!isPreviewSize(data.preview)) problems.push(`preview must be exactly ${size}`);
  if (data.en.preview && !isPreviewSize(data.en.preview)) problems.push(`en.preview must be exactly ${size}`);
  if (data.en.cover && !data.en.preview) problems.push("en.cover needs en.preview");
  const factCount = data.facts?.length ?? 0;
  if ((data.en.facts?.length ?? 0) !== factCount) {
    problems.push(`en.facts needs ${factCount} entries, one per fact`);
  }
  return problems;
}

/** The article folders and files that are missing. `ids`: entries of src/content/blog, `paths`: keys of import.meta.glob. */
export function missingFiles(ids: string[], paths: string[]): string[] {
  const texts = new Set<string>();
  const folders = new Set<string>();
  for (const path of paths) {
    const m = path.match(/src\/articles\/([^/]+)\/(de|en)\.astro$/);
    if (!m) continue;
    texts.add(`${m[1]}/${m[2]}`);
    folders.add(m[1]);
  }
  const problems: string[] = [];
  for (const id of ids) {
    for (const lang of ["de", "en"] as const) {
      if (!texts.has(`${id}/${lang}`)) problems.push(`Article "${id}": missing src/articles/${id}/${lang}.astro`);
    }
  }
  for (const id of [...folders].filter((f) => !ids.includes(f))) {
    problems.push(`Article "${id}": missing src/content/blog/${id}.md`);
  }
  return problems;
}

interface Dated {
  id: string;
  data: { date: Date };
}

/** Newest first, articles of the same day by id. */
export function sortArticles<T extends Dated>(list: T[]): T[] {
  return [...list].sort((a, b) => +b.data.date - +a.data.date || a.id.localeCompare(b.id));
}

/** The `n` newest articles other than `id`. Fewer when fewer exist. */
export function related<T extends Dated>(list: T[], id: string, n = 3): T[] {
  return sortArticles(list.filter((a) => a.id !== id)).slice(0, n);
}

export interface ArticleData extends ArticleFields {
  title: string;
  teaser: string;
  cover: unknown;
  coverAlt: string;
  en: { title: string; teaser: string; coverAlt: string; cover?: unknown; preview?: Picture; facts?: unknown[] };
}

/** The fields of one language. English falls back to the German cover, preview and facts. Other fields pass unchanged. */
export function localizedArticle<D extends ArticleData>(data: D, lang: Lang) {
  const { en, ...rest } = data;
  if (lang === "de") return rest;
  return {
    ...rest,
    title: en.title,
    teaser: en.teaser,
    coverAlt: en.coverAlt,
    cover: en.cover ?? data.cover,
    preview: en.preview ?? data.preview,
    facts: en.facts ?? data.facts,
  };
}

/** "2. Oktober 2026" or "2 October 2026". */
export function longDay(date: Date, lang: Lang): string {
  return new Intl.DateTimeFormat(lang === "de" ? "de-DE" : "en-GB", {
    day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Berlin",
  }).format(date);
}

/** Width of a title in characters: the longest word or half the title, whichever is larger. */
export function titleMeasure(title: string): number {
  const longest = Math.max(...title.split(/\s+/).map((w) => w.length));
  return Math.max(longest, Math.ceil(title.length / 2));
}

/** The largest box of `ratio` (width / height) inside the picture, placed like CSS object-fit: cover with object-position `focus`. */
export function cropBox(width: number, height: number, focus: string, ratio: number) {
  const [x, y] = focus.split(" ").map((p) => parseFloat(p) / 100);
  const boxWidth = Math.min(width, Math.floor(height * ratio));
  const boxHeight = Math.min(height, Math.floor(width / ratio));
  const [w, h] = width / height > ratio ? [boxWidth, height] : [width, boxHeight];
  return {
    left: Math.round((width - w) * x),
    top: Math.round((height - h) * y),
    width: w,
    height: h,
  };
}

/** The page of an article, e.g. "/blog/wien/". */
export function articlePath(lang: Lang, id: string): string {
  return `${route(lang, "blog")}${id}/`;
}
