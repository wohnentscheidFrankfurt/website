// English block of an event: rules and accessors. Pure, no Astro imports.
import type { Lang } from "../i18n/routes.ts";

export interface EnglishFields {
  title: string;
  subtitle?: string;
  address?: string;
  image?: unknown;
  imageAlt: string;
  callout?: string;
  review?: string;
  body?: string;
  gallery?: { alt: string; caption?: string }[];
  flyer?: unknown;
  flyerAlt?: string;
  flyerWide?: unknown;
  wallTitle?: string;
}

export interface EventFields {
  callout?: string;
  review?: string;
  gallery?: { wall?: boolean }[];
  flyer?: unknown;
  flyerWide?: unknown;
  wallTitle?: string;
  en: EnglishFields;
}

export interface Problem {
  message: string;
  /** Block of the front matter the rule is about, for the build error. */
  path: string[];
}

/** One message per broken rule. Empty when the English block is complete. */
export function englishProblems(data: EventFields): string[] {
  return englishIssues(data).map((p) => p.message);
}

/** The broken rules with the front matter path each one belongs to. */
export function englishIssues(data: EventFields): Problem[] {
  const { en } = data;
  const problems: Problem[] = [];
  const add = (message: string, path = ["en"]) => problems.push({ message, path });
  const galleryLength = data.gallery?.length ?? 0;
  if ((en.gallery?.length ?? 0) !== galleryLength) {
    add(`en.gallery needs ${galleryLength} entries, one per gallery entry`);
  }
  if (data.callout && !en.callout) add("en.callout is required when callout is set");
  if (data.review && !en.review) add("en.review is required when review is set");
  if (data.flyer && !en.flyerAlt) add("en.flyerAlt is required when flyer is set");
  if (en.flyer && !en.flyerAlt) add("en.flyer needs en.flyerAlt");
  if (en.flyer && !data.flyer) add("en.flyer needs flyer");
  if (data.flyerWide && !data.flyer) add("flyerWide needs flyer", ["flyerWide"]);
  if (en.flyerWide && !data.flyerWide) add("en.flyerWide needs flyerWide");
  if (en.flyer && data.flyerWide && !en.flyerWide) add("en.flyer and flyerWide need en.flyerWide");
  if (data.wallTitle && !en.wallTitle) add("en.wallTitle is required when wallTitle is set");
  if ((data.gallery ?? []).filter((g) => g.wall).length > 6) add("at most 6 gallery entries have wall: true", ["gallery"]);
  return problems;
}

/** Flyer images and alt text for a language. `wide` is the landscape image. English falls back to the German images. */
export function flyerFor<I>(
  data: { flyer?: I; flyerWide?: I; flyerAlt?: string; en: { flyer?: I; flyerWide?: I; flyerAlt?: string } },
  lang: Lang,
): { src: I; wide?: I; alt: string } | undefined {
  if (data.flyer === undefined) return undefined;
  if (lang === "de") return { src: data.flyer, wide: data.flyerWide, alt: data.flyerAlt ?? "" };
  // The German wide image only stands in when there is no English portrait flyer.
  const wide = data.en.flyer === undefined ? (data.en.flyerWide ?? data.flyerWide) : data.en.flyerWide;
  return { src: data.en.flyer ?? data.flyer, wide, alt: data.en.flyerAlt ?? "" };
}

/** Main image and alt text for a language. English falls back to the German image. */
export function imageFor<I>(
  data: { image: I; imageAlt: string; en: { image?: I; imageAlt: string } },
  lang: Lang,
): { src: I; alt: string } {
  if (lang === "de") return { src: data.image, alt: data.imageAlt };
  return { src: data.en.image ?? data.image, alt: data.en.imageAlt };
}

/** Name of the shared and saved flyer file. "-en" only when the English page shows its own English image. */
export function shareFileName(id: string, lang: Lang, englishImage: boolean): string {
  return `wohnentscheid-flyer-${id}${lang === "en" && englishImage ? "-en" : ""}.jpg`;
}

/** Plain paragraphs of `en.body`, split at blank lines. */
export function englishBody(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p !== "");
}

/** A paragraph cut at its mail addresses, so the page can link them. Markdown does that for the German body. */
export function mailParts(paragraph: string): { text: string; mail?: true }[] {
  return paragraph
    .split(/([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/)
    .map((text, i) => (i % 2 === 1 ? { text, mail: true as const } : { text }))
    .filter((part) => part.text !== "");
}

export interface LocalizedEvent {
  title: string;
  subtitle?: string;
  address?: string;
  imageAlt: string;
  callout?: string;
  review?: string;
  gallery: { alt: string; caption?: string }[];
}

/** The text fields of an event in one language. The English address falls back to the German one. */
export function localized(
  data: {
    title: string;
    subtitle?: string;
    address?: string;
    imageAlt: string;
    callout?: string;
    review?: string;
    gallery?: { alt: string; caption?: string }[];
    en: EnglishFields;
  },
  lang: Lang,
): LocalizedEvent {
  if (lang === "de") {
    const { title, subtitle, address, imageAlt, callout, review } = data;
    return {
      title, subtitle, address, imageAlt, callout, review,
      gallery: (data.gallery ?? []).map(({ alt, caption }) => ({ alt, caption })),
    };
  }
  const { en } = data;
  return {
    title: en.title,
    subtitle: en.subtitle,
    address: en.address ?? data.address,
    imageAlt: en.imageAlt,
    callout: en.callout,
    review: en.review,
    gallery: en.gallery ?? [],
  };
}
