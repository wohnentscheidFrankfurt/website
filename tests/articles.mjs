// The blog articles, read from their front matter in src/content/blog/. The page checks run for every article in both
// languages. So a new article needs no change in the tests.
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
    recap: data.recap ?? false,
    /** The text file as written. */
    source: readFileSync(`src/articles/${id}/${lang}.astro`, "utf8"),
  };
}

/** One entry per article and language. */
export const ARTICLE_PAGES = ARTICLES.flatMap((article) => [page(article, "de"), page(article, "en")]);

/** The German path of every article and its English pair. */
export const ARTICLE_PAIRS = ARTICLES.map(({ id }) => [path(id, "de"), path(id, "en")]);
