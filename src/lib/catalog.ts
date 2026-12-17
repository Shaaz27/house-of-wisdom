export type ShelfStyle = 'curve' | 'stagger' | 'ledge' | 'cubby';
export type Finish = 'walnut' | 'oak' | 'ebony' | 'chalk';

export interface Wing { id: string; name: string; note: string; shelf: ShelfStyle }
export interface Book {
  id: string; gutenbergId?: number; title: string; author: string; year: number | null;
  wing: string; blurb: string; words: number; bytes: number;
  /** One of the 58 books whose text ships with the repository (content/books). */
  bundled?: boolean;
  /** A book the reader uploaded: it lives only on this device. */
  uploaded?: boolean;
  /** Optional regular expression for chapter headings, for books whose contents page cannot be matched. */
  rule?: string;
}

// The catalog is a file the app loads at start-up (public/catalog.json, built by
// scripts/build-catalog.mjs), so 1,500 books do not weigh down the app's code.
// These are live bindings: they are filled by loadCatalog() before the app renders.
export let WINGS: Wing[] = [];
export let BOOKS: Book[] = [];
let byId = new Map<string, Book>();
let uploads: Book[] = [];

export async function loadCatalog(url = './catalog.json') {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load the library (${res.status}).`);
  const d = (await res.json()) as { wings: Wing[]; books: Book[] };
  WINGS = d.wings;
  BOOKS = d.books;
  index();
}
/** For tests and tools that already hold the catalog. */
export function setCatalog(d: { wings: Wing[]; books: Book[] }) { WINGS = d.wings; BOOKS = d.books; index(); }
function index() { byId = new Map([...BOOKS, ...uploads].map((b) => [b.id, b])); }

/** Books the reader uploaded (kept by src/lib/uploads.ts). */
export function setUploads(list: Book[]) { uploads = list; index(); }
export const uploadedBooks = () => uploads;

export const bookById = (id: string) => byId.get(id);
export const wingById = (id: string) => WINGS.find((w) => w.id === id);
export const booksInWing = (id: string) => BOOKS.filter((b) => b.wing === id);

export const FINISHES: Record<Finish, { name: string; solid: string; grad: string; edge: string }> = {
  walnut: { name: 'Walnut', solid: '#6b4329', grad: 'linear-gradient(180deg,#8d5d3a 0%,#6b4329 45%,#4d2f1b 100%)', edge: '#4d2f1b' },
  oak: { name: 'Oak', solid: '#c9a77c', grad: 'linear-gradient(180deg,#dcc09a 0%,#c9a77c 45%,#a8875e 100%)', edge: '#a8875e' },
  ebony: { name: 'Ebony', solid: '#1d1a17', grad: 'linear-gradient(180deg,#3a3530 0%,#1d1a17 100%)', edge: '#0f0d0b' },
  chalk: { name: 'Chalk white', solid: '#ebe6dc', grad: 'linear-gradient(180deg,#ffffff 0%,#e9e3d8 100%)', edge: '#d2cabd' },
};
export const SHELF_STYLES: { id: ShelfStyle; name: string }[] = [
  { id: 'ledge', name: 'Floating' }, { id: 'curve', name: 'Curve' }, { id: 'stagger', name: 'Stagger' }, { id: 'cubby', name: 'Cubby' },
];

// Book-cloth colours: [cloth, ink]. Muted, like real hardbacks.
const CLOTH: [string, string][] = [
  ['#6e2430', '#efe3cc'], ['#1f2d4d', '#e9dfc9'], ['#2f4a3a', '#e9dfc9'], ['#b5853a', '#201a12'], ['#4a525a', '#efe9df'],
  ['#e3d9c4', '#2a241d'], ['#1d1b19', '#d9c49a'], ['#24535a', '#e9dfc9'], ['#4b2f45', '#efe3cc'], ['#8a5a2b', '#f3e8d2'],
  ['#9a4a32', '#f6e9d4'], ['#6b6a3a', '#f1ead8'], ['#a88462', '#1f1810'], ['#3b3f63', '#ece4d2'],
];

export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function spineLook(b: Book) {
  const h = hash(b.id);
  const [cloth, ink] = CLOTH[h % CLOTH.length];
  // Thicker spines for longer books, on a log scale.
  const w = Math.round(Math.min(40, Math.max(19, 7 + Math.log2(Math.max(b.words, 2000)) * 1.9)));
  const height = 112 + (h >> 5) % 44;
  const band = 'rgba(201,163,106,.55)';
  const bg =
    `linear-gradient(90deg,rgba(0,0,0,.30),rgba(255,255,255,.14) 16%,rgba(255,255,255,0) 40%,rgba(0,0,0,.08) 80%,rgba(0,0,0,.32)),` +
    `linear-gradient(180deg,transparent 9px,${band} 9px,${band} 11px,transparent 11px,transparent calc(100% - 11px),${band} calc(100% - 11px),${band} calc(100% - 9px),transparent calc(100% - 9px)),${cloth}`;
  return { cloth, ink, w, h: height, bg };
}

export const sizeLabel = (bytes: number) => (bytes < 1e6 ? `${Math.max(0.1, bytes / 1e6).toFixed(1)} MB` : `${(bytes / 1e6).toFixed(1)} MB`);
export function readTime(words: number) {
  const m = Math.round(words / 240);
  return m < 60 ? `${m} min` : `${Math.round(m / 60)} h`;
}
export const yearLabel = (y: number | null) => (y == null ? '' : y < 0 ? `${-y} BC` : y < 1000 ? `AD ${y}` : `${y}`);

export const ERAS = [
  { id: 'ancient', name: 'Ancient', test: (y: number) => y < 500 },
  { id: 'medieval', name: 'Medieval', test: (y: number) => y >= 500 && y < 1500 },
  { id: 'early', name: '1500–1800', test: (y: number) => y >= 1500 && y < 1800 },
  { id: 'c19', name: '1800s', test: (y: number) => y >= 1800 && y < 1900 },
  { id: 'modern', name: '1900+', test: (y: number) => y >= 1900 },
];
export const LENGTHS = [
  { id: 'short', name: 'Short', test: (w: number) => w < 40000 },
  { id: 'medium', name: 'Medium', test: (w: number) => w >= 40000 && w < 120000 },
  { id: 'long', name: 'Long', test: (w: number) => w >= 120000 },
];
