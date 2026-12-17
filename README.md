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
| `src/lib/text.ts` | Splits plain-text books into chapters, verse-aware |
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

- **Plain text first, EPUB next.** Gutenberg plain text keeps the pipeline simple; plays and poetry
  collections get imperfect chapter lists. Moving to EPUB (foliate-js) is the planned fix.
- **Library state as one JSON document per reader** (`library_state`), last write wins. Simple and
  offline-friendly; can be normalised later if we need analytics on shelves.
- **Budget:** under 250 KB of gzipped JavaScript (currently ~137 KB); CI fails above that.
- **Entry animation** is built with Motion in code; the storyboard calls for a Rive file, which can
  replace it later without changing the screen.
