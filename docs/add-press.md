# Add a report to the press page

1. Open the article. Take the headline from the page itself (its `h1`), not from the address or a teaser.
   For audio, take the point in the show notes, and note where the part about us starts.
2. Add an entry to `src/content/press.yaml`. Same-day reports show in the order of the file.

   ```yaml
   - id: 2026-11-29-fr
     date: 2026-11-29
     outlet: Frankfurter Rundschau
     title: "13.000 leere Wohnungen: Initiative arbeitet an Frankfurter Wohnentscheid"
     url: https://www.fr.de/frankfurt/…
     kind: article
   ```

   - `id`: unique, the date plus a short name.
   - `date`: the day the report first came out.
   - `title`: verbatim. Quote it when it holds a colon.
   - `url`: `https://` only.
   - `kind`: `article`, `interview`, `background`, `podcast`, `radio` or `tv`.
   - Optional: `lang: en` for a report in English, `paywall: FAZ+` for a paywall, `from: "3:17"` for audio,
     `quote`.
3. A `quote` is only a sentence of a person of the initiative, as printed in the report. Never sentences of others.
4. Leave out calendar listings and entries we made ourselves. Leave out day roundups that only repeat a report.
5. Open the link once more. Then `npm run build`, `npm test`, deploy.
