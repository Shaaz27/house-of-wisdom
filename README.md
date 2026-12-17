# House of Wisdom (Shelf)

**Try it:** https://shaaz27.github.io/house-of-wisdom/ · **Android:** APK on the [latest release](https://github.com/Shaaz27/house-of-wisdom/releases/latest)

A lightweight e-library for web, Android and iOS. Readers walk through the doors of the House of
Wisdom into the Great Hall, where every genre is a walnut shelf of real, readable spines. Tap a
spine: if the book is on the device it opens; if not, the app asks to download it first. Installed
books read fully offline, and any book can be **listened to** (read aloud). Readers can build their
own shelves (style, wood finish, books) and **upload their own EPUB or TXT books**.

The library holds **1,500 public-domain books: 100 in each of 15 wings** (Literature, History,
Fantasy & Magic, Poetry, Philosophy, Religion, Romance, War, Fiction, Mythology, Mystery, Adventure,
Science, Non-fiction, Children), each wing's most-read books on Project Gutenberg.

## What is in this repository

| Path | What it is |
|---|---|
| `src/` | The app: React 19 + TypeScript + Vite, animations with Motion |
| `src/screens/` | Gate (entry animation), Log in / Sign up, Great Hall, Wing, Search, My shelves (+ editor), Reader, Profile |
| `src/components/Shelf.tsx` | The shelf renderer: four shelf styles (curve, stagger, floating, cubby) × four finishes |
| `src/lib/downloads.ts` | Download manager: fetch with progress → IndexedDB, works offline |
| `src/lib/backend.ts` | Supabase client (loaded only when configured), auth (email, Google, Apple, Facebook) |
| `src/lib/store.ts` | Shelves, progress, bookmarks, reading prefs; per account, synced to Supabase |
| `src/lib/text.ts` | Splits plain-text books into chapters: from each book's contents page, a per-book heading rule, or headings it recognises |
| `src/lib/ai.ts`, `src/components/ReadingHelper.tsx` | The AI reading helper in the reader: explain, define, summarize, recap, quiz, ask |
| `supabase/functions/reading-helper/` | Edge Function that calls Claude for the helper (streams answers; quizzes as checked JSON) |
| `supabase/functions/_shared/reading-helper.ts` | The helper's prompts, limits and request checks, shared by the server and the app |
| `content/books/` | The 58 bundled public-domain texts (already in storage) |
| `content/catalog.gutenberg.json`, `public/catalog.json` | The other 1,442 books, and the full catalog the app loads at start-up |
| `scripts/parse-gutenberg-rdf.py`, `scripts/select-books.mjs` | Pick each wing's 100 most-read books from Gutenberg's official catalog (max 1,500 in all) |
| `supabase/functions/book-file/` | Fetches a book from Gutenberg the first time anyone opens it, cleans it and keeps it in storage |
| `src/lib/speech.ts`, `src/components/ListenBar.tsx` | Listening: read-aloud with speed, voice, sleep timer |
| `src/lib/uploads.ts` | The reader's own EPUB/TXT uploads, kept on the device |
| `supabase/` | Database migration (tables, row-level security, storage bucket) and generated seed |
| `scripts/` | Catalog/seed generator and the book uploader |
| `capacitor.config.ts` | Native Android/iOS wrapper config |
| `public/sw.js` | Service worker: caches the app shell so the library opens offline |

## Run it

```bash
npm install
npm run dev
```

Without a `.env` the app runs in **demo mode**: accounts, shelves and downloads live in the browser
and books are served from `content/books`. Everything works except Google/Apple/Facebook sign-in
and cross-device sync.

```bash
npm test          # parser + layout tests (checks every bundled book)
npm run build     # production build in dist/
```

## Connect the backend (Supabase)

Follow **[docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md)**: create a Supabase project, add three
settings to the repository's Actions secrets, and run the **Deploy backend** workflow. It applies
the schema and catalog, deploys the reading helper and uploads the books, then prints the two
values for the app's `.env`. With Supabase configured, books are no longer copied into `dist/`, so
the app stays small; books come from the storage bucket through short-lived signed URLs.

To do it by hand instead: run `supabase/migrations/*.sql` then `supabase/seed.sql` in the SQL
editor, `npm run upload-books` with `VITE_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` set, and
deploy the function as below.

### Switch on the AI reading helper

The helper runs Claude on the server, so the API key never reaches the app.

```bash
supabase secrets set ANTHROPIC_API_KEY=<your key from console.anthropic.com>
supabase secrets set HELPER_DAILY_LIMIT=60     # optional; requests per reader per day
supabase functions deploy reading-helper --use-api --import-map supabase/functions/deno.json
```

The migration `20261218000000_reading_helper.sql` adds the per-reader daily counter. Only signed-in
readers can use the helper. Each request carries the book's title, the reader's place and the text of
the current section up to what is on screen, so answers never spoil what comes later. It uses
`claude-opus-5-5`, low effort for quick lookups, prompt caching on the book text, and Anthropic's
recommended fallback model if a request is declined. Without a backend the helper button is hidden
(except in a claude.ai preview, which uses the page's built-in Claude access).

## Releases

The web app publishes to GitHub Pages and the Android APK builds on every push to `main`; tag `v*` to
make a GitHub Release with the APK. See **[docs/RELEASE.md](docs/RELEASE.md)**.

## Mobile apps

```bash
npx cap add android   # needs Android Studio
npx cap add ios       # needs Xcode on a Mac
npm run cap:sync
```

## Changing the library

```bash
curl -O https://www.gutenberg.org/cache/epub/feeds/rdf-files.tar.bz2
python3 scripts/parse-gutenberg-rdf.py rdf-files.tar.bz2 > catalog-all.json
npm run select-books -- catalog-all.json   # each wing's 100 most-read books, max 1,500 in all
npm run catalog                            # public/catalog.json and supabase/seed.sql
```

Then apply `supabase/seed.sql` (the Deploy backend workflow does). Gutenberg books need no upload:
the `book-file` function fetches each one the first time a reader opens it and caches it in storage.

## Decisions (Phase 3)

- **Plain text, structured at read time.** Chapters come from each book's contents page where its
  titles reappear as headings, else from a heading rule in `content/catalog.source.json`, else from
  recognised headings. A few books (Herodotus, Marco Polo, Gibbon, Bulfinch) still have rough
  contents lists; giving them rules, or moving to EPUB, is the fix.
- **Library state as one JSON document per reader** (`library_state`), last write wins. Simple and
  offline-friendly; can be normalised later if we need analytics on shelves.
- **Budget:** under 250 KB of gzipped JavaScript (currently ~137 KB); CI fails above that.
- **Entry animation** is built with Motion in code; the storyboard calls for a Rive file, which can
  replace it later without changing the screen.
