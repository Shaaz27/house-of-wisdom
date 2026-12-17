# House of Wisdom (Shelf)

A lightweight e-library for web, Android and iOS. Readers walk through the doors of the House of
Wisdom into the Great Hall, where every genre is a walnut shelf of real, readable spines. Tap a
spine: if the book is on the device it opens; if not, the app asks to download it first. Installed
books read fully offline. Readers can build their own shelves (style, wood finish, books).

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
| `content/books/` | 58 public-domain texts from Project Gutenberg (via the GITenberg mirror), 15 wings |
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

1. Create a project at supabase.com.
2. Apply the schema and catalog (SQL editor, or the Supabase CLI):
   `supabase/migrations/20261217000000_init.sql`, then `supabase/seed.sql`.
3. Copy `.env.example` to `.env` and fill `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and, for the
   upload step only, `SUPABASE_SERVICE_ROLE_KEY`.
4. Upload the books to storage: `npm run upload-books`.
5. Authentication → Providers: enable **Email**, **Google**, **Apple** and **Facebook** (each needs a
   client ID/secret from that provider's developer console). Add your site URL and
   `app.houseofwisdom.shelf://` (mobile) to the redirect allow-list.
6. `npm run build`. With Supabase configured, books are no longer copied into `dist/`, so the app
   download stays small; books come from the storage bucket through short-lived signed URLs.

### Switch on the AI reading helper

The helper runs Claude on the server, so the API key never reaches the app.

```bash
supabase secrets set ANTHROPIC_API_KEY=<your key from console.anthropic.com>
supabase secrets set HELPER_DAILY_LIMIT=60     # optional; requests per reader per day
supabase functions deploy reading-helper
```

The migration `20261218000000_reading_helper.sql` adds the per-reader daily counter. Only signed-in
readers can use the helper. Each request carries the book's title, the reader's place and the text of
the current section up to what is on screen, so answers never spoil what comes later. It uses
`claude-opus-5-5`, low effort for quick lookups, prompt caching on the book text, and Anthropic's
recommended fallback model if a request is declined. Without a backend the helper button is hidden
(except in a claude.ai preview, which uses the page's built-in Claude access).

## Mobile apps

```bash
npx cap add android   # needs Android Studio
npx cap add ios       # needs Xcode on a Mac
npm run cap:sync
```

## Adding books

Put `<id>.txt` in `content/books/`, add an entry to `content/catalog.raw.json` and a one-line blurb
in `content/catalog.source.json`, then `npm run catalog` (rebuilds `src/data/catalog.json` and
`supabase/seed.sql`) and `npm run upload-books`.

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
