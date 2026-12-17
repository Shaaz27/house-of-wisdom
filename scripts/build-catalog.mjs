// Builds src/data/catalog.json from content/catalog.raw.json + content/catalog.source.json.
// Run after adding or changing books in content/books.
import fs from 'node:fs';
const raw = JSON.parse(fs.readFileSync('content/catalog.raw.json', 'utf8'));
const src = JSON.parse(fs.readFileSync('content/catalog.source.json', 'utf8'));
const books = raw.map((b) => {
  const file = `content/books/${b.id}.txt`;
  const text = fs.readFileSync(file, 'utf8');
  const fix = src.fixes[b.id] || {};
  return {
    id: b.id,
    gutenbergId: b.gid,
    title: fix.title || b.title,
    author: fix.author || b.author,
    year: b.year,
    wing: b.genre,
    blurb: src.books[b.id] || '',
    words: text.split(/\s+/).length,
    bytes: Buffer.byteLength(text),
    ...(src.rules?.[b.id] ? { rule: src.rules[b.id] } : {}),
  };
});
const missing = books.filter((b) => !b.blurb).map((b) => b.id);
if (missing.length) console.warn('No blurb for', missing.join(', '));
fs.writeFileSync('src/data/catalog.json', JSON.stringify({ wings: src.wings, books }, null, 1));
console.log(`catalog: ${books.length} books in ${src.wings.length} wings`);
