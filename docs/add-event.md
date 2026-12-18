# Add an event

1. Copy an event file in `src/content/events/`. Name it `YYYY-MM-DD-slug.md`.
2. Set the fields: `title`, `start`, `place`, `imageAlt` (repeats the full text of the picture).
   Optional: `subtitle`, `end`, `doors`, `address`, `callout`.
   `callout` is one line. It shows on the events page while the event is upcoming.
   `start`, `end` and `doors` need the offset: `+01:00` in winter, `+02:00` in summer. Without it the time is read as UTC.
3. Put the share picture in `src/assets/events/<file-name>/sharepic.jpg`. Point `image` to it.
   The picture is square, 2160 × 2160 px (at least 1440), sRGB, no transparency, no SVG.
   Save it as JPEG, quality about 90: a PNG of this size weighs 4 MB in Git. The tests check square and size.
   Title and date must still read at 120 px, the size of the start page thumbnail: one big motif, few big words.
   Keep about 5 % free of text at the edges. No white print margin.
   Text in the picture comes in German and English (step 7). The English one uses British dates and times:
   "Sat 3 October", "28 NOV", "4 pm".
4. Write the German text below the fields.
5. After the event, add the optional fields `review` (text) and `gallery` (`kind: photo` or `flipchart`, `src`, `alt`,
   `caption`). Photos go in `src/assets/events/<file-name>/`.
   Strip the metadata (EXIF, GPS) and keep the long edge at about 2000 px. Pictures in one row share one aspect ratio.
   The start page shows a photo wall of the last past event with a gallery. Mark up to six entries with
   `wall: true` (German `gallery` only). The build fails with more. Without marks the wall takes the first six.
   Phones show the first four. The wall crops each picture to 4:3 and shows its caption, if it has one.
   Optional `wallTitle` and `en.wallTitle` name the wall, both or none ("Unser Get Together").
   Without them it reads "Unser Treffen am 28. November" / "Our meeting on 28 November".
   Remove the flyer then: the fields `flyer`, `flyerAlt`, `flyerWide`, `en.flyer`, `en.flyerAlt`, `en.flyerWide`
   and the files.
   A past event renders no flyer, and an image that is imported but not rendered reaches `dist/` as its original.
   A test catches that.
6. Optional flyer: set `flyer` and `flyerAlt`, both or none. The build fails if only one is set.
   Put the file in `src/assets/events/<file-name>/flyer.png`. Cut off the white print margin first.
   `flyer` points to it. `flyerAlt` repeats the full text of the flyer.
   Keep text off the bottom 6 % of the flyer and off the right 5 % of its upper half: the share sticker covers a bit
   there (phones and wide screens).
   The sticker on the flyer shares or saves this image. Nothing to do for it.
   Optional landscape flyer: `flyerWide`, the file `flyer-wide.png`. It needs `flyer`.
   The start page shows it from 900 px window width, the upright one below. Sharing keeps the upright one.
   Size 1600 × 1000, saved at 3200 × 2000. A test checks the ratio of 1.6.
   Keep its top right corner free, a square of about 10 % of the width: the share sticker sits there.
   It has no own alt text: `flyerAlt` serves both shapes. So the alt text names no positions ("darunter", "daneben").
7. Add the `en:` block. It is required.
   `title` and `imageAlt` are always needed.
   `en.image` is optional: the English picture, `sharepic-en.jpg`. Without it the English page shows the German one.
   `subtitle`, `address` and `callout` are optional. Without `en.address` the English page shows `address`.
   `en.callout` is needed when `callout` is set. `en.review` is needed when `review` is set.
   `en.gallery` has one entry (`alt`, optional `caption`) per `gallery` entry, in the same order.
   `en.body` holds the English text as plain paragraphs. Separate them with a blank line. Mail addresses become
   links, as in the German text. No other Markdown works there. `en.body` is needed when the
   Markdown body is not empty. The build fails when it is missing.
   With a flyer, `en.flyerAlt` is needed. `en.flyer` is optional: an English image, cropped like the German one.
   Without it the English page shows the German flyer.
   `en.flyerWide` is the English landscape flyer, `flyer-wide-en.png`. It needs `flyerWide`.
   With `en.flyer` and `flyerWide` it is required: the English page never shows a German landscape flyer.
   The English text follows the tone rules in `docs/architecture.md`, section Languages.
8. Run `npm run build && npm test`, then `./deploy.sh`.

The start page shows the flyer of the first upcoming event that has one. A countdown sits above it. The flyer links
to the event. Without such a flyer the start page lists the next three upcoming events in short rows: date, picture,
title, subtitle, time, place. Without upcoming events it says "Neue Termine folgen bald."
The event moves to the review only with the first deploy after its day.
