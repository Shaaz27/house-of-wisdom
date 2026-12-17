// Picks the library's books from Project Gutenberg's catalog.
//
//   1. Download https://www.gutenberg.org/cache/epub/feeds/rdf-files.tar.bz2
//   2. python3 scripts/parse-gutenberg-rdf.py rdf-files.tar.bz2 > catalog-all.json
//   3. node scripts/select-books.mjs catalog-all.json   -> content/catalog.gutenberg.json
//
// Each wing takes its most-downloaded English, public-domain books from the Gutenberg
// categories and subjects below. Wings with fewer candidates choose first, so a popular book
// is not used up by a broad wing. Every book appears in exactly one wing.
import fs from 'node:fs';

const PER_WING = Number(process.env.PER_WING || 100);
const MAX_BOOKS = 1500; // the whole library, the 58 bundled books included
const all = JSON.parse(fs.readFileSync(process.argv[2] || 'catalog-all.json', 'utf8'));

const cat = (b, ...names) => b.shelves.some((s) => names.some((n) => s === `Category: ${n}` || s.startsWith(`Category: ${n}`)));
const subj = (b, re) => b.subjects.some((s) => re.test(s));
const FANTASY = /fantasy fiction|fairies|fairy tales|magic|magicians|wizards|witches|dragons|imaginary places|enchantment|oz \(imaginary|elves|giants/i;
const NOT_FANTASY = /horror|science fiction|dinosaurs|interplanetary|cthulhu/i;
const OCCULT = /demonology|occultism|magic\b|grimoires|witchcraft|spiritualism|astrology/i;

// Order matters: earlier wings choose first.
const WINGS = [
  ['fantasy', (b) => (cat(b, 'Science-Fiction & Fantasy') || cat(b, 'Children & Young Adult') || cat(b, 'Mythology, Legends & Folklore')) && subj(b, FANTASY) && !subj(b, NOT_FANTASY)],
  ['mystery', (b) => cat(b, 'Crime, Thrillers and Mystery') || subj(b, /detective and mystery|mystery fiction|detectives/i)],
  ['mythology', (b) => cat(b, 'Mythology, Legends & Folklore')],
  ['poetry', (b) => cat(b, 'Poetry')],
  ['war', (b) => cat(b, 'History - Warfare') || subj(b, /^(world war|.*-- (wars|history, military|campaigns))/i)],
  ['religion', (b) => cat(b, 'Religion/Spirituality', 'History - Religious') && !subj(b, OCCULT)],
  ['philosophy', (b) => cat(b, 'Philosophy & Ethics', 'Politics')],
  ['science', (b) => cat(b, 'Science - ', 'Mathematics', 'Nature/Gardening/Animals', 'Engineering & Technology', 'Environmental Issues')],
  ['romance', (b) => cat(b, 'Romance') || subj(b, /love stories|man-woman relationships/i)],
  ['children', (b) => cat(b, 'Children & Young Adult Reading')],
  ['history', (b) => cat(b, 'History - ', 'Archaeology & Anthropology')],
  ['adventure', (b) => cat(b, 'Adventure', 'Travel Writing') || subj(b, /adventure stories|sea stories/i)],
  ['nonfiction', (b) => cat(b, 'Biographies', 'Journals', 'Essays, Letters & Speeches', 'How To', 'Teaching & Education', 'Art', 'Architecture', 'Health & Medicine', 'Psychiatry/Psychology', 'Sociology', 'Economics', 'Cooking & Drinking', 'Music', 'Language & Communication', 'Journalism/Media/Writing', 'Law & Criminology')],
  ['literature', (b) => cat(b, 'Classics of Literature', 'Plays/Films/Dramas', 'Short Stories', 'British Literature', 'American Literature', 'French Literature', 'Russian Literature', 'German Literature', 'Literature - Other')],
  ['fiction', (b) => cat(b, 'Novels', 'Historical Novels', 'Humour', 'Science-Fiction & Fantasy')],
];

// Not books to read: indexes, catalogues, collected "complete works" bundles, audio and data.
const junk = (b) => /^(the )?project gutenberg|index of|complete (project gutenberg )?works of|^the complete works|^widger|^works of .* \(complete\)|^(the )?\w+ (bible|dictionary|encyclopedia)\b|^(a )?concordance/i.test(b.title)
  || b.subjects.some((s) => /^indexes$|catalogs$|^dictionaries|^encyclopedias/i.test(s));

const ok = all.filter((b) => b.lang.includes('en') && b.type.includes('Text') && b.txt && b.bytes > 4000 && b.bytes < 4_500_000
  && /public domain/i.test(b.rights) && !junk(b));
ok.sort((a, b) => b.downloads - a.downloads);

// The 58 books already in storage keep their wings (biographies now live in Non-fiction);
// they count towards each wing's 100.
const bundled = JSON.parse(fs.readFileSync('content/catalog.raw.json', 'utf8')).map((b) => ({ ...b, genre: b.genre === 'biography' ? 'nonfiction' : b.genre }));
const taken = new Set(bundled.map((b) => b.gid));
const count = Object.fromEntries(WINGS.map(([w]) => [w, bundled.filter((b) => b.genre === w).length]));

// One title per work: the most-downloaded edition wins (Gutenberg often has several).
const STOP = new Set(['the', 'a', 'an', 'of', 'on', 'and', 'or', 'in', 'to', 'by', 'for', 'complete', 'works', 'volume', 'vol', 'part', 'book', 'first', 'second']);
const workKey = (b) => {
  const head = b.title.toLowerCase().split(/[:;(\[—–,]|\r?\n|\$| or, /)[0].replace(/['’]/g, '');
  const words = head.split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w)).slice(0, 2).join(' ');
  return words + '|' + (b.authors[0]?.name || '').split(',')[0].toLowerCase();
};
const seenWork = new Set(all.filter((b) => taken.has(b.id)).map(workKey));

const picked = [];
for (const [wing, test] of WINGS) {
  for (const b of ok) {
    if (count[wing] >= PER_WING) break;
    if (taken.has(b.id) || seenWork.has(workKey(b)) || !test(b)) continue;
    taken.add(b.id); seenWork.add(workKey(b)); count[wing]++;
    picked.push({ b, wing });
  }
}

const name = (a) => {
  if (!a) return 'Anonymous';
  const [last, first] = a.name.split(/,\s*/);
  return (first ? `${first.replace(/\s*\(.*?\)/, '')} ${last}` : last).trim();
};
const year = (b) => {
  const a = b.authors[0];
  if (a?.death && a.death < 2030) return a.birth && a.death - a.birth > 25 ? Math.round(a.birth + (a.death - a.birth) * 0.6) : a.death;
  return null;
};
const blurb = (s) => {
  const clean = (s || '').replace(/\s*\(This is an automatically generated summary\.?\)\s*/i, '').replace(/\s+/g, ' ').trim();
  if (clean.length <= 230) return clean;
  const cut = clean.slice(0, 230);
  return cut.slice(0, Math.max(cut.lastIndexOf('. '), 140)).replace(/[,;:]?$/, '') + (cut.lastIndexOf('. ') > 140 ? '.' : '…');
};

const books = picked.map(({ b, wing }) => ({
  id: `pg${b.id}`,
  gutenbergId: b.id,
  title: b.title.replace(/\s*:?\s*\$[a-z]\s*/g, ': ').replace(/\r?\n/g, ': ').replace(/\s+/g, ' ').replace(/(: )+/g, ': ').replace(/\s+:/g, ':').trim(),
  author: b.authors.length > 2 ? `${name(b.authors[0])} and others` : b.authors.map(name).join(' and ') || 'Anonymous',
  year: year(b),
  wing,
  blurb: blurb(b.summary),
  words: Math.round(b.bytes / 5.9),
  bytes: b.bytes,
  downloads: b.downloads,
}));
const total = books.length + bundled.length;
if (total > MAX_BOOKS) throw new Error(`${total} books is over the ${MAX_BOOKS}-book limit`);
const short = WINGS.filter(([w]) => count[w] < PER_WING).map(([w]) => w);
if (short.length) console.warn(`Fewer than ${PER_WING} books in: ${short.join(', ')}`);
fs.writeFileSync('content/catalog.gutenberg.json', JSON.stringify(books));
console.log(`library: ${total} books (${bundled.length} bundled + ${books.length} from Gutenberg)`);
console.log(`${books.length} books picked`);
for (const [w] of WINGS) console.log(`  ${w.padEnd(11)} ${count[w]}`);
