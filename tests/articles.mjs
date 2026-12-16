// The blog articles, read from their files. The tests check the frame of the blog, not the content of an article.
// So a new article needs no new test and no changed test.
import { readdirSync, readFileSync } from "node:fs";
import { parse } from "yaml";

const DIR = "src/content/blog";

/** Newest first, articles of the same day by id. `data` is the front matter as written. */
export const ARTICLES = readdirSync(DIR)
  .filter((file) => file.endsWith(".md"))
  .map((file) => ({
    id: file.replace(/\.md$/, ""),
    data: parse(readFileSync(`${DIR}/${file}`, "utf8").split(/^---$/m)[1]),
  }))
  .sort((a, b) => String(b.data.date).localeCompare(String(a.data.date)) || (a.id < b.id ? -1 : 1));

const path = (id, lang) => (lang === "en" ? `/en/blog/${id}/` : `/blog/${id}/`);

/** The fields an article page shows in a language. */
function page({ id, data }, lang) {
  const own = lang === "en" ? data.en : data;
  return {
    id,
    lang,
    path: path(id, lang),
    title: own.title,
    teaser: own.teaser,
    coverAlt: own.coverAlt,
    coverKind: data.coverKind,
    credit: own.credit ?? data.credit,
    facts: own.facts ?? [],
    date: String(data.date),
    /** The text file as written. It only tells which blocks the article uses (newestWith). */
    source: readFileSync(`src/articles/${id}/${lang}.astro`, "utf8"),
  };
}

/** One entry per article and language. */
export const ARTICLE_PAGES = ARTICLES.flatMap((article) => [page(article, "de"), page(article, "en")]);

/**
 * The samples: the newest article with a photo as cover and the newest with a chart, in both languages. Tests of the
 * frame run on them, because the frame is the same for every article. A new article is one of them only when it is
 * the newest of its cover kind, or for the head the newest with numbers (HEAD_PAGES). An older one is not: look at it
 * at 568 x 320 (docs/add-article.md).
 * Extreme cases (long title, white picture, long credit) are set in the browser.
 */
export const SAMPLE_PAGES = ["photo", "chart"].flatMap((kind) => {
  const newest = ARTICLES.find(({ data }) => data.coverKind === kind);
  return ARTICLE_PAGES.filter(({ id }) => id === newest?.id);
});

/** The samples for the head: also the newest article with numbers in it (`facts`), if there is one. */
const numbers = ARTICLES.find(({ data }) => data.facts?.length);
export const HEAD_PAGES = ARTICLE_PAGES.filter((a) => SAMPLE_PAGES.includes(a) || a.id === numbers?.id);

/** The newest page in a language whose text file matches: the sample for a block. */
export const newestWith = (lang, pattern) => ARTICLE_PAGES.find((a) => a.lang === lang && pattern.test(a.source));

/** The German path of every article and its English pair. */
export const ARTICLE_PAIRS = ARTICLES.map(({ id }) => [path(id, "de"), path(id, "en")]);
