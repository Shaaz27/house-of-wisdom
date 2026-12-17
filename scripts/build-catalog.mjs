// Builds the library catalog the app loads at start-up (public/catalog.json) from:
//   content/catalog.raw.json + content/catalog.source.json   the 58 bundled books (texts in content/books)
//   content/catalog.gutenberg.json                           the rest, picked by scripts/select-books.mjs
// Bundled books download from the storage bucket as <id>.txt; Gutenberg books (id pg<number>) are
// fetched once by the book-file Edge Function and cached in the same bucket.
import fs from 'node:fs';
const raw = JSON.parse(fs.readFileSync('content/catalog.raw.json', 'utf8'));
const src = JSON.parse(fs.readFileSync('content/catalog.source.json', 'utf8'));
const pg = fs.existsSync('content/catalog.gutenberg.json') ? JSON.parse(fs.readFileSync('content/catalog.gutenberg.json', 'utf8')) : [];
const wings = new Set(src.wings.map((w) => w.id));

const bundled = raw.map((b) => {
  const text = fs.readFileSync(`content/books/${b.id}.txt`, 'utf8');
  const fix = src.fixes[b.id] || {};
  return {
    id: b.id, gutenbergId: b.gid, title: fix.title || b.title, author: fix.author || b.author, year: b.year,
    wing: b.genre === 'biography' ? 'nonfiction' : b.genre, blurb: src.books[b.id] || '',
    words: text.split(/\s+/).length, bytes: Buffer.byteLength(text), bundled: true,
    ...(src.rules?.[b.id] ? { rule: src.rules[b.id] } : {}),
  };
});
const books = [...bundled, ...pg.map(({ downloads, ...b }) => b)];
const bad = books.filter((b) => !wings.has(b.wing));
if (bad.length) throw new Error(`Unknown wing for ${bad.map((b) => b.id).join(', ')}`);
if (books.length > 1500) throw new Error(`${books.length} books is over the 1500-book limit`);
const ids = new Set();
for (const b of books) { if (ids.has(b.id)) throw new Error(`Duplicate id ${b.id}`); ids.add(b.id); }

fs.mkdirSync('public', { recursive: true });
fs.writeFileSync('public/catalog.json', JSON.stringify({ version: 2, wings: src.wings, books }));
const per = Object.fromEntries(src.wings.map((w) => [w.id, books.filter((b) => b.wing === w.id).length]));
console.log(`catalog: ${books.length} books in ${src.wings.length} wings`, per);
