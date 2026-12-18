# Wohnentscheid Website – notes for Claude

Website for wohnentscheid-frankfurt.de. It replaces the IONOS Web-Builder. The structure follows https://b-side.ms/
(events, about us, news, support, contact, imprint, privacy, English version); design and brand are our own.
The team does not edit texts. It sends wishes; we build them in a session and deploy.

## Rules

- **Never paste passwords into the chat, and never ask the user for one.** Keys and passphrases stay in the macOS
  keychain.
- The repo is public on GitHub: `wohnentscheidFrankfurt/website`. Never commit secrets, personal data or internal
  matters of the initiative. Push only after asking the user. Commits end with the Co-Authored-By line.
- Language: texts of the site (`src/pages/`, `src/views/`, `src/content/`, `src/articles/`, `src/i18n/`) are German and English.
  English follows `docs/architecture.md`, Languages. Everything else in the repo (code, comments,
  `docs/`, file names) is English. Always short sentences, one statement per sentence.
- Privacy: no tracking, no external fonts, scripts or CDNs. The site loads nothing from other origins. Tests check
  this.
- Architecture, server and deploy are in `docs/architecture.md`. Read it before a change there. A decision made in
  chat updates the matching file in `docs/` in the same commit. No dated protocol files.
- Docs follow [Diátaxis](https://diataxis.fr/): how-to, reference and explanation stay apart. As simple and short
  as possible, but still good. A new file only when there is content for it.

## Commands

```bash
npm run dev       # dev server on http://localhost:4321
npm run build     # static site to dist/
# `npm test` and `npm run dev:api` need `cd api && npm ci` once (a fresh clone cannot resolve nodemailer otherwise)
npm test          # API tests, then Playwright checks against dist/ (build first; needs Mailpit and Caddy: brew install mailpit caddy)
npm run article:preview -- <id>   # link preview pictures of a blog article (docs/add-article.md)
npm run dev:api   # sign-up API on :8787 (start Mailpit for the mails: mailpit)
./deploy.sh       # clean tree, npm ci, build, test, rsync to the server, Git tag deploy-<date>
```

Rollback: first check out the map commit named in the tag message in `../sozialraum-frankfurt` and rebuild the map.
Then `git checkout <deploy tag> && ./deploy.sh`. Then `git switch main` in both repos. Tags from before 16.11.2026
live only in the archive clone `../website-archiv` (`docs/architecture.md`, Deploy).

## Layout

- `src/pages/`: one file per page (start, events, Presse, Blog, Impressum, Datenschutz, `/danke/`, `/fehler/`, `/bestaetigen/`),
  English twins in `src/pages/en/`. `src/views/`: bodies of the start, events, press, blog, article and after-form pages, shared by both languages.
  `src/pages/blog/` and `src/pages/en/blog/` hold the overview and the route of the articles.
  `src/i18n/`: route table (`routes.ts`) and dictionary (`ui.ts`).
  `src/layouts/Base.astro`: frame of every page (language, meta tags, base styles).
- `integrations/`: Astro integrations. `map.mjs` checks the map repo `../sozialraum-frankfurt` and copies its HTML
  to `dist/sozialraum-frankfurt/`, the English map to `dist/en/sozialraum-frankfurt/` once the map repo puts it
  online (the map pages, not in `src/pages/`). Pages read that state from `virtual:map`.
- `src/components/`: header, menu, heart, footer (three columns), event card, flyer with countdown and share sticker,
  "Mitmachen" (`Join`), language switch (`LangSwitch`), band "Bleib informiert" above the footer (`StayInformed`),
  map teaser on the start page (`MapTeaser`; English only while the English map is online), the Instagram mark of footer and phone menu (`InstagramIcon`),
  the event gallery with its PhotoSwipe lightbox (`Gallery`), the photo wall of the last meeting on the start page (`PhotoWall`), the three newest articles on the start page (`BlogTeaser`), the press clipping (`PressClip`),
  the blog card (`BlogCard`), the blocks of an article (`article/`: `Figure`, `Collage`, `Years`, `Bars`, `Quote`, `Sources`).
- `src/content/events/`: one Markdown file per event. `src/lib/events.ts`: date logic.
- `src/content/press.yaml`: one entry per report about us. `src/lib/press.ts`: its schema, order and date line.
- `src/content/blog/`: front matter of one article per file. `src/articles/<id>/`: its texts, `de.astro` and `en.astro`.
  `src/assets/blog/<id>/`: its pictures. `src/lib/blog.ts`: schema, order, build checks and measures. `src/lib/wall.ts`: the choices of the photo wall (event, prints, places).
  `scripts/article-preview.mjs`: makes the link preview pictures of an article.
- `src/lib/nav.ts`: menu items. The desktop bar and the phone menu both read them. `src/lib/social.ts`: our
  Instagram and GitHub addresses. `src/lib/glide.ts`: the glide on links to the current page (curve and duration
  at the top).
- `src/assets/`: brand, drawings, event photos and share pictures, the map teaser images (`map/`). Raster originals are re-encoded at build and never reach `dist/` (except the Signal QR codes). SVGs are copied as they are; a check scans them.
- `api/`: Node service for the newsletter sign-up (`api/src/`, own `package.json`). `server/`: Caddyfile, systemd
  units and `set-secrets.sh`, the source of the live files.
- `tests/`: Playwright checks (desktop Chrome, Chrome at 390 px with touch, iPhone in WebKit). `tests/api/`: `node:test` checks of the API.
  `tests/articles.mjs` reads the articles for the checks of the blog: a new article needs no new test.
  `tests/wall.mjs` reads the photo wall for the checks of the start page.
- `docs/`: the living docs. They describe the project as it is now; Git keeps the past. `architecture.md`
  (reference and explanation: build, checks, server, deploy), `add-event.md`, `add-press.md`, `add-article.md` and `newsletter-qr.md` (how-to).
- `dist/`, `node_modules/`, `test-results/`: not in Git.

## Way of working (confirmed by the user)

1. Spec and plan of a branch are temporary files outside the repo, in
   `~/Library/Application Support/JetBrains/IntelliJIdea2026.3/scratches/`. Implementation with TDD on a branch,
   a final review by a fresh reviewer, then merge to `main`. What stays valid moves into `docs/` before the merge.
2. Short status messages during long runs, otherwise no questions. Ask real decisions one at a time, with a
   recommendation.
3. If the spec changes, add an addendum and tell the user.

## Memory

The project memory lies in `~/.claude/projects/-Users-sven-nagel-IdeaProjects-we-website/memory/`.
