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
export const FOCUS = /^\d{1,3}(\.\d+)?% \d{1,3}(\.\d+)?%$/;

const TEASER_MAX = 110;
const teaser = z.string().min(1).max(
  TEASER_MAX, `A teaser has at most ${TEASER_MAX} characters, because a longer one pushes the title over the picture on phones.`,
);

/** A number in the article head: "Gemeindebau", "5,50 €", "je m²", "Viele bleiben ein Leben lang." */
const fact = z.object({
  label: z.string().min(1),
  value: z.string().min(1),
  unit: z.string().min(1).optional(),
  note: z.string().min(1).optional(),
});

/** Front matter of src/content/blog/<id>.md. `image` is the image() helper of the collection schema. */
export function articleEntry(image: () => z.ZodType<Picture>) {
  return z
    .object({
      title: z.string().min(1),
      teaser,
      date: z.coerce.date(),
      cover: image(),
      coverAlt: z.string().min(1),
      /** A photo is cropped to the page. A chart is shown whole. */
      coverKind: z.enum(["photo", "chart"]),
      /** CSS position of the cover crop, e.g. "72% 30%". */
      focus: z.string().regex(FOCUS).optional(),
      /** Names the rights holder of the cover. It is printed with every rendering of the cover. */
      credit: z.string().min(1).optional(),
      facts: z.array(fact).max(2).optional(),
      /** Link preview picture, exactly 1200 x 630. */
      preview: image(),
      recap: z.boolean().default(false),
      en: z.object({
        title: z.string().min(1),
        teaser,
        coverAlt: z.string().min(1),
        cover: image().optional(),
        preview: image().optional(),
        credit: z.string().min(1).optional(),
        facts: z.array(fact).max(2).optional(),
      }),
    })
    .superRefine((a, ctx) => {
      for (const message of articleProblems(a)) ctx.addIssue({ code: "custom", message });
    });
}

export interface ArticleFields {
  credit?: string;
  facts?: unknown[];
  en: { cover?: unknown; credit?: string; preview?: unknown; facts?: unknown[] };
}

/** Whether the English page needs a preview picture of its own: the cover and its credit are in the picture. */
export function ownEnglishPreview({ credit, en }: Pick<ArticleFields, "credit" | "en">): boolean {
  return Boolean(en.cover) || (en.credit ?? credit) !== credit;
}

/** One message per broken cross-field rule. */
export function articleProblems(data: ArticleFields): string[] {
  const problems: string[] = [];
  if (ownEnglishPreview(data) && !data.en.preview) {
    problems.push("en.cover, or an en.credit that differs from credit, needs en.preview");
  }
  const factCount = data.facts?.length ?? 0;
  if ((data.en.facts?.length ?? 0) !== factCount) {
    problems.push(`en.facts needs ${factCount} entries, one per fact`);
  }
  return problems;
}

/** One message per preview of the wrong size. Not part of the schema: Astro knows the size of a picture only later. */
export function previewProblems(id: string, data: { preview: Picture; en: { preview?: Picture } }): string[] {
  const { width, height } = PREVIEW_SIZE;
  return Object.entries({ preview: data.preview, "en.preview": data.en.preview })
    .filter(([, picture]) => picture && (picture.width !== width || picture.height !== height))
    .map(([field]) => `Article "${id}": ${field} must be exactly ${width} x ${height}`);
}

/** One message per id that is no plain address. `paths`: the files of src/content/blog and src/articles, as written on the disk. */
export function idProblems(paths: string[]): string[] {
  const ids = paths.map((path) => path.replace(/^.*src\/(content\/blog|articles)\//, "").replace(/\.md$|\/.*$/, ""));
  return [...new Set(ids)].filter((id) => !/^[a-z0-9-]+$/.test(id))
    .map((id) => `Article "${id}": the id may hold only lower case ASCII letters, digits and hyphens`);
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

/** Messages when a text has no sources block, or a block without a link. `text` is the text file as written. */
export function sourcesProblems(id: string, lang: Lang, recap: boolean, text: string): string[] {
  if (recap) return [];
  const file = `src/articles/${id}/${lang}.astro`;
  const start = text.search(/<Sources\b/);
  if (start < 0) return [`Article "${id}": ${file} has no <Sources> block. Only an article with recap: true may go without`];
  if (!/<a\b[^>]*\bhref=/.test(text.slice(start))) {
    return [`Article "${id}": ${file} has a <Sources> block without a link. Only an article with recap: true may go without`];
  }
  return [];
}

/** How a quote begins in each language of the site. */
export const OPENING_MARK: Record<Lang, string> = { de: "„", en: "“" };

/** Splits the opening quotation mark of the language from a quote. null when the quote begins without it. */
export function openingMark(quote: string, lang: Lang): { mark: string; rest: string } | null {
  const text = quote.trim();
  const mark = OPENING_MARK[lang];
  return text.startsWith(mark) ? { mark, rest: text.slice(mark.length) } : null;
}

interface Dated {
  id: string;
  data: { date: Date };
}

/** Newest first, articles of the same day by id, in the order of the characters and not of a locale. */
export function sortArticles<T extends Dated>(list: T[]): T[] {
  return [...list].sort((a, b) => +b.data.date - +a.data.date || (a.id < b.id ? -1 : 1));
}

/** The `n` newest articles other than `id`. Fewer when fewer exist. */
export function related<T extends Dated>(list: T[], id: string, n = 3): T[] {
  return sortArticles(list.filter((a) => a.id !== id)).slice(0, n);
}

export interface ArticleData extends ArticleFields {
  preview: Picture;
  title: string;
  teaser: string;
  cover: unknown;
  coverAlt: string;
  credit?: string;
  en: {
    title: string;
    teaser: string;
    coverAlt: string;
    cover?: unknown;
    preview?: Picture;
    credit?: string;
    facts?: unknown[];
  };
}

/** The fields of one language. English falls back to the German cover, preview, credit and facts. Other fields pass unchanged. */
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
    credit: en.credit ?? data.credit,
    facts: en.facts ?? data.facts,
  };
}

/** "2. Oktober 2026" or "2 October 2026". */
export function longDay(date: Date, lang: Lang): string {
  return new Intl.DateTimeFormat(lang === "de" ? "de-DE" : "en-GB", {
    day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Berlin",
  }).format(date);
}

/** The parts of a title that stay on one line. A no-break space is no place to break. */
const unbroken = (title: string): string[] => title.split(/[^\S\u00a0\u202f]+/);

/** Width of a capital in em, rounded up: the heading font at --tight and its fallbacks. */
function capitalWidth(letter: string): number {
  if ("MW%".includes(letter)) return 0.81;
  if ("GOQÖ&".includes(letter)) return 0.66;
  if ("I.,:;!-\u00a0\u202f".includes(letter)) return 0.3;
  return 0.61;
}

/** Width in em of the widest word of a title in capitals. The text line divided by it is the largest font size that fits. */
export function widestWord(title: string): number {
  return Number(Math.max(...unbroken(title).map(capitalsWidth)).toFixed(2));
}

/** Width of a title in characters: the longest word or half the title, whichever is larger. */
export function titleMeasure(title: string): number {
  const longest = Math.max(...unbroken(title).map((w) => w.length));
  return Math.max(longest, Math.ceil(title.length / 2));
}

/** Width of a text in capitals in em, rounded up. */
const capitalsWidth = (text: string): number => [...text.toUpperCase()].reduce((sum, c) => sum + capitalWidth(c), 0);

/**
 * Lines of a chart title at full size (6rem) on a page of full width (1088 px, so 11.33 em). Measured titles are about
 * an eighth narrower than the sum of their rounded widths, so a sum up to 12.7 em fits one line.
 */
export function titleLines(title: string): number {
  return capitalsWidth(title.replaceAll(" ", "\u00a0")) > 12.7 ? 2 : 1;
}

/** Bars on one scale with a common zero: place and width of each bar in percent. Negative bars run left from zero. */
export function barBoxes(values: number[]): { left: number; width: number }[] {
  const low = Math.min(0, ...values);
  const span = Math.max(0, ...values) - low;
  const percent = (x: number) => (span === 0 ? 0 : (x / span) * 100);
  return values.map((value) => ({ left: percent(Math.min(0, value) - low), width: percent(Math.abs(value)) }));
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
