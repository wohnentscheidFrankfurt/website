// The photo wall of the start page, read from the event files, like the flyer checks read theirs.
// "Past" comes from the built events page, so the checks follow the day of the build.
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { wallEvent, wallItems, wallTitle } from "../src/lib/wall.ts";

const EVENTS = { de: "/veranstaltungen/", en: "/en/events/" };

/** What the wall of a language shows: event id, link, title and its prints. Undefined without a past gallery. */
export async function expectedWall(page, lang) {
  await page.goto(EVENTS[lang]);
  const ids = await page.locator('[data-list="past"] article').evaluateAll((els) => els.map((e) => e.dataset.event));
  const events = ids.map((id) => {
    const data = parse(readFileSync(`src/content/events/${id}.md`, "utf8").split(/^---$/m)[1]);
    return { ...data, id, start: new Date(data.start) };
  });
  const event = wallEvent(events);
  if (!event) return undefined;
  const text = lang === "de" ? event.gallery : event.en.gallery;
  return {
    id: event.id,
    href: `${EVENTS[lang]}#${event.id}`,
    title: wallTitle(event, lang),
    items: wallItems(event.gallery).map((i) => ({ alt: text[i].alt, caption: text[i].caption })),
  };
}
