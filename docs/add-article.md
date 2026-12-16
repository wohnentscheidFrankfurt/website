# Add a blog article

This makes an article from a finished Instagram post. `<id>` is the short name of the article.
You only add files. No code changes:

```
src/content/blog/<id>.md              title, teaser, date, cover
src/articles/<id>/de.astro, en.astro  the texts
src/assets/blog/<id>/                 the pictures
```

A new article needs no test. The tests check the frame of the blog, not the content of an article.
The article `wien` is the model. Keep its files open next to this guide.

## What the post supplies

- The slides in German and English, the caption, the alt texts.
- The list of sources: each number with its source and link. It also says what must not be written.
- The pictures with their rights, and whether the rights cover the website. The charts as big files.
- The day the post goes online.

Look at every slide in both languages. The slides come first, then the caption.
The list of sources decides about numbers and about what must not be written.
If alt texts are missing, write them. The alt text of a chart names its numbers.
If a chart of our map has no list of sources, take source, date and rules from the info text of that chart in the map.
Find and name a source for every other claim.

Open every source before you write. If a link is missing, search for it. The source must show what the list says:

- A number differs from its source: that is a contradiction, so ask. Offer the wording you would take.
- Only a detail differs, such as the day of a report: take what the source shows.
- The caption claims more than its source: narrow the text to the source.
- The claim stands in another source than the list says: name the source that has it.

Check what each photo shows, on the page of the project or of the photographer. If the caption is wrong, write what the
photo shows.

Ask only in two cases: the rights of a picture are unclear, or two sources contradict each other.
A permission that does not name the website is unclear. Ask everything in one message.
Decide everything else with this guide, and name it in the closing message.

## Steps

1. Choose the `<id>`: German, short, only lower case ASCII letters, digits and hyphens (`wem-gehoert-frankfurt`).
   The Markdown file and both folders carry it. It becomes the address: `/blog/<id>/` and `/en/blog/<id>/`.
2. Put the pictures in `src/assets/blog/<id>/` (see Pictures).
3. Write `src/content/blog/<id>.md`. It holds only these fields, no text below:

   ```yaml
   ---
   title: "Wien"
   teaser: "Vor 100 Jahren fing Wien von Unten an. Was Wien baut, bleibt."
   date: "2026-12-14"
   cover: ../../assets/blog/wien/karl-marx-hof.jpg
   coverAlt: "Der Karl-Marx-Hof in Wien, rot getönt: ein langer Gemeindebau mit Türmen und einem Torbogen."
   coverKind: photo
   focus: "50% 45%"
   credit: "Foto: planola, Wikimedia Commons, CC BY 3.0, bearbeitet"
   preview: ../../assets/blog/wien/preview.jpg
   facts:
     - label: "Gemeindebau"
       value: "5,50\u00a0€"
       unit: "je m²"
       note: "Viele bleiben ein Leben lang."
   en:
     title: "Vienna"
     teaser: "100 years ago, Vienna started from the bottom up. What Vienna builds stays."
     coverAlt: "The Karl-Marx-Hof in Vienna, toned red: a long council block with towers and an arch."
     credit: "Photo: planola, Wikimedia Commons, CC BY 3.0, edited"
     preview: ../../assets/blog/wien/preview-en.jpg
     facts:
       - label: "Council housing"
         value: "€5.50"
         unit: "per m²"
         note: "Many stay for life."
   ---
   ```

   - `title`: as short as on the first slide. `teaser`: one or two sentences, also the text of the link preview.
     It has at most 110 characters in each language. A longer one pushes the title up over the picture on phones.
   - `date`: the day the post went online. If the post does not name it, take the planned day.
     Without a planned day take the day of the finished slide file, even if the caption file is newer.
   - `coverKind`: `photo` is cropped and lies behind the title. `chart` stands whole below the title.
     Title and chart fit the window together. So take a chart that is not higher than wide, and leave out `facts`.
   - Optional: `focus` (photos only, see Pictures), `credit` (see Rights), `facts`.
   - `facts`: one or two numbers from the first slide. `unit` and `note` are optional.
   - `recap: true`: optional, for a short look back at an event. Only then the sources block may be missing.
     Link to the gallery of the event instead of showing it again: `/veranstaltungen/#<event id>`,
     in English `/en/events/#<event id>`. The cover may be a photo from `src/assets/events/`. Do not copy it.
   - `en`: `title`, `teaser` and `coverAlt` are required. `en.facts` has as many entries as `facts`.
     Optional: `en.cover` for a cover with text in it, `en.credit` when the credit has German words.
     With an `en.cover`, or an `en.credit` that differs, `en.preview` is required.
4. Write `de.astro` and `en.astro` (see Text and Blocks).
5. Run `npm run article:preview -- <id>`. It writes `preview.jpg`, the picture that apps show for a shared link.
   With an `en.cover`, or an `en.credit` that differs, it also writes `preview-en.jpg`.
   It prints the `preview` lines that the front matter still lacks. Add them.
   Run it again after each change of `cover`, `focus` or `credit`.
6. Run `npm run build && npm test`. The build stops when a file, a field or the sources block is missing, and names it.
   It also stops when the `<id>` has other characters.
   For a first run on a machine see Commands in `README.md`.
   The build also stops when the sources block holds no link (only `recap: true` may go without).
   When a test fails, the article or the frame is broken. Fix that. Do not add an exception to the test.
7. Do the self-check below. Then commit on a branch.
8. Send the closing message. Push and deploy only after the go.

## Text

- No new claims and no new numbers. Short sentences, one statement per sentence.
- Keep words that limit a claim: "in der Regel", "vor allem", "viele", "rund".
- Headings come from the slide titles. With a single slide take the words of the caption, or leave headings out.
- Say a thing once, even when slide and caption both say it.
- Leave out what only works on Instagram: hashtags, "Link in Bio", "Slide 3", "Kommentare".
  An account name (`@name`) becomes the plain name with a link to the website of the group.
- A question to the comments stays, but the answer goes by mail:
  `<a href="mailto:info@wohnentscheid-frankfurt.de">Schreib uns</a>`, in English "Write to us".
- A number or a political matter that changes names its date, in the text or in the sources block:
  "Stand: 15. Dezember 2026". Take the date from the sources.
  If the text names a past day or month for a number, use the past tense.
- German words for people or groups can have a capital as a form of respect: "Du", "Alle", "von Unten". Keep it.
- English: British spelling, the wording of the English slides. Without a slide follow the tone rules in
  `docs/architecture.md`, Languages. German and English say the same, paragraph by paragraph.
- Numbers: `5,50 €`, `2,1 %`, `65.000` in German, `€5.50`, `2.1%`, `65,000` in English.
- A no-break space stands between number and unit, and after `§`. In plain HTML write `&nbsp;`.
  In the strings of a block and in the front matter write the escape `\u00a0` (a backslash, then u00a0).
  `&nbsp;` would show as text there. On a block the string then needs braces: `caption={"2,1\u00a0%"}`.
  In the front matter it needs double quotes: `value: "5,50\u00a0€"`.
- German names and titles in English text carry `lang="de"`: `<span lang="de">Römerberg</span>`.
  The markup works only in plain HTML. In the strings of a block and in the front matter it would show as text.
  There the name stands without markup.
- Internal notes never enter the repo, not even as a comment: drafts, decisions, names of team members, file paths.

## Blocks

A text file imports its blocks and pictures at the top, between two `---` lines. Below stand plain `<p>`, `<h2>` and
`<ul>`, and the blocks. Add no styles and no wrappers: the page sets all spacing. The title comes from the front matter.
Import only pictures you show. Otherwise their originals go online, and a test fails.

```astro
---
import Figure from "../../components/article/Figure.astro";
import Sources from "../../components/article/Sources.astro";
import hof from "../../assets/blog/wien/metzleinstaler-hof.jpg";
---
<p class="lede">The first paragraph, in larger type.</p>
<h2>A slide title</h2>
<p>Text.</p>
<p class="punch">A sentence to remember.</p>
<p class="call">Und Frankfurt?</p>
```

`call` is one short question or call at the end, in very large type.

**Figure**: one picture, always whole. It shrinks so that it fits the window. Optional: `caption`, `credit`, `narrow` (as wide as the text).

```astro
<Figure src={hof} alt="Ein großer Eckbau mit vielen Fenstern." caption="Metzleinstaler Hof, um 1925."
  credit="Foto: Carl Zapletal, Sammlung Wien Museum, CC0" />
```

**Collage**: exactly three photos as prints. The second one lies in front.

```astro
<Collage pictures={[
  { src: reumannhof, alt: "…", caption: "Reumannhof, um 1930", credit: "Foto: …" },
  { src: siedlerinnen, alt: "…", caption: "…", credit: "Foto: …" },
  { src: heubergsiedlung, alt: "…", caption: "…", credit: "Foto: …" },
]} />
```

**Years**: a timeline. The year starts the sentence.

```astro
<Years items={[{ year: "Seit 1984", text: "kauft die Stadt Boden auf Vorrat." }]} />
```

**Bars**: a bar chart with one scale. `value` sets the length, `text` is the number people read.
Label, bar and number stand on one line. So a chart fits the window, also on a phone.
Take at most ten bars. Keep `label` short: in a chart with many bars at most two lines at 390 px.
A long word gets a soft hyphen where it may break: `Wohnungs\u00adunternehmen`.
Keep `text` short too, at most about ten characters. A long one leaves no room for the bars on a phone.
Negative bars run left. `note` is optional small print. Colours: `#d40000` for the main bar, `#b9b5ae` for the others.
Where a colour stands for a group on the slides, keep the colours of the slides in all charts of the article.

```astro
<Bars title="Wohnbauförderung der Stadt Wien, 2025" note="Optional." bars={[
  { label: "für Bau und Sanierung", value: 492, text: "492\u00a0Mio.\u00a0€", color: "#d40000" },
  { label: "für Wohnbeihilfe", value: 72, text: "72\u00a0Mio.\u00a0€", color: "#b9b5ae" },
]} />
```

With `part: { value: 620, text: "~62\u00a0%" }` a bar becomes a frame, and only the part is filled: the rent as a part
of the wage. In such a chart number and label stand below the bar, so take at most three bars. `part.value` has the unit of `value`. The text in it is white, so take a dark colour.

**Quote**: a quote with its origin below: `who` said it, `when`, and the `work` it stands in. Keep the exact wording and
spelling of the source. Mark a gap with `[…]`. In English say once, in the sources block, that the translation is ours.

```astro
<Quote who="Frankfurter CDU" when="September 1945" work="Politische Leitsätze">„Der Wiederaufbau der zerstörten Städte,
insbesondere der Wohnungsbau, darf aber <mark>nicht allein der privaten Initiative</mark> und den ‚guten Beziehungen‘
überlassen bleiben.“</Quote>
```

The text has both quotation marks: `„…“` in German, `“…”` in English. The block draws the first one large.
Without it the build stops.
`<mark>` is a text marker on the few words that matter. It is optional. Take the marked words of the slides.
Mark the same passage in both languages, as far as the grammar allows.
The marked words alone must not say more than the whole sentence.
With a no-break space a string needs braces, like every string of a block: `work={"§\u00a01 Absatz 2"}`.

**Sources**: the last block. First a list, each entry with claim, source and link. Then the picture credits.

```astro
<Sources>
  <ul>
    <li>Boden auf Vorrat seit 1984: <a href="https://www.wohnfonds.wien.at/3237">wohnfonds_wien</a></li>
  </ul>
  <p>Titelbild: …</p>
</Sources>
```

The heading comes by itself, in the language of the page.
In English `<p>The sources are in German.</p>` comes first if that is so.
A link to a German page carries `hreflang="de"`. Its text carries `lang="de"` when it is a German title or name.

## Pictures

- File names: short, lower case, ASCII, hyphens. JPEG for photos, PNG for charts.
- The cover is the photo of the first slide, without text and effects. If its original is under 1600 px on the long
  edge, take another photo of the same place or project from the post folder. The same rights must cover it.
- Size: the cover about 2400 px on the long edge, other pictures up to 1600 px. Never enlarge, no metadata.
  For a cover put 2400 for both 1600:

  ```bash
  node -e 'require("sharp")(process.argv[1]).autoOrient().resize(1600,1600,{fit:"inside",withoutEnlargement:true}).toFile(process.argv[2]).then(console.log)' "<original>" src/assets/blog/<id>/<name>.jpg
  ```

- Charts: cut the chart out of the biggest slide file. If there is only a JPG of 1080 px, export the slide again
  at double size, and compare it with the JPG. Leave out slide title, arrow, logo and page number.
  Each language gets its own crop: `<name>.png` and `<name>-en.png`. Measure the box in pixels first:

  ```bash
  node -e 'require("sharp")(process.argv[1]).extract({left:120,top:480,width:1900,height:1400}).resize(1600,1600,{fit:"inside",withoutEnlargement:true}).toFile(process.argv[2]).then(console.log)' "<slide>" src/assets/blog/<id>/<name>.png
  ```

- Numbers in a chart that are too small to read at 390 px also stand in the text.
  Numbers that fit a simple bar chart become `Bars`, not a picture.
- A picture less than about 800 px wide takes `narrow`.
- `focus` is the point of the cover photo that stays in view: `"50% 30%"` is the middle, 30 % from the top.
  Title and dark ground cover the lower part of the head. A face must stay above them.
  Look at 1400, 768, 390 and 320 px. The preview picture uses the same `focus`.
  A wide window enlarges the photo, so a large face needs the room: then leave out `facts` and put the numbers in the
  text.

## Rights

- Every picture by other people has a `credit`. The article prints it on or below the picture, the script in the preview.
  The cards of the overview show no credit.
- Write `credit="© Name"` on a Figure, `credit: "© Name"` in a Collage or in the front matter.
- The sources block names the licence, with links to the original and to the licence.
  Without a licence, but with a permission, write "mit Erlaubnis", in English "with permission".
  Then link the photographer.
- If we only conclude that a picture is in the public domain, the `credit` does not say it. The sources block says it,
  as our conclusion.
- CC BY also asks to name changes. A crop or a tone is a change: "bearbeitet", in English "edited".
- Data can have a licence too. Name it in the sources block, with a link. A chart from such data also gets a short
  `credit`: "Daten: Zensus 2022, dl-de/by-2-0".

## Self-check

- Compare every number on both pages with the list of sources and with the source itself.
- Open every link. It must show what the text says.
- Read German and English side by side. They say the same, nothing more and nothing less.
- Check the list of what must not be written.
- Nothing is left that works only on Instagram.
- Every picture by other people shows its credit. Every quote shows its origin, and it is the right one.
- An article that is not the newest of its cover kind runs few frame tests. Look at it at 568 x 320 too:
  title and credit stand inside the head, nothing scrolls sideways.
- Look at both preview pictures. The credit is readable, the subject is in view.
- Look at both pages at 1400 and 390 px. Run `npm run preview` (http://localhost:4321) and use a browser, or take
  screenshots. Save them outside the repo. The tall window loads all pictures:

  ```bash
  npx playwright screenshot --channel chrome --wait-for-timeout 1000 --viewport-size 390,8000 http://localhost:4321/blog/<id>/ <file>.png
  ```

  For the cover take real window sizes: `1400,900`, `768,1024`, `390,844`, `320,640`.

## Closing message

Name everything to confirm in one go:

- the date, and where it comes from,
- English sentences that have no model in the post (without English slides: the whole English text),
- what is wrong in the post itself, so that the team can correct it there,
- what you decided or left out, and links that did not open.
