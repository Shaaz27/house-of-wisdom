import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { parseBook, paragraphs } from './text';
const data = JSON.parse(fs.readFileSync('public/catalog.json', 'utf8')) as { books: { id: string; words: number; bundled?: boolean; rule?: string }[] };

describe('paragraphs', () => {
  it('joins hard-wrapped prose and keeps verse line breaks', () => {
    const b = paragraphs('It was the best of times, it was the worst of times, it was the age of\nwisdom, it was the age of foolishness.\n\n  Awake! for Morning\n  Has flung the Stone\n  And Lo!\n');
    expect(b[0]).toEqual({ k: 'p', t: 'It was the best of times, it was the worst of times, it was the age of wisdom, it was the age of foolishness.' });
    expect(b[1].k).toBe('v');
    expect(b[1].t.split('\n')).toHaveLength(3);
  });
  it('marks short all-caps lines as headings', () => {
    expect(paragraphs('THE END')[0].k).toBe('h');
  });
});

describe('parseBook', () => {
  it('splits on chapter headings and never loses text', () => {
    const raw = ['CHAPTER I', 'a '.repeat(300), 'CHAPTER II', 'b '.repeat(300), 'CHAPTER III', 'c '.repeat(300)].join('\n\n');
    const ch = parseBook(raw);
    expect(ch.map((c) => c.title)).toEqual(['Chapter I', 'Chapter II', 'Chapter III']);
    expect(ch.reduce((s, c) => s + c.words, 0)).toBe(900);
  });
  it('merges headings with no text under them forward', () => {
    const raw = ['I.', 'short one', 'II.', 'short two', 'III.', 'x '.repeat(500), 'IV.', 'y '.repeat(500)].join('\n\n');
    const text = parseBook(raw).flatMap((c) => c.blocks.map((b) => b.t)).join(' ');
    expect(text).toContain('short one');
    expect(text).toContain('short two');
  });
  it('parses every bundled book into readable chapters without dropping words', () => {
    for (const b of data.books.filter((x) => x.bundled)) {
      const raw = fs.readFileSync(`content/books/${b.id}.txt`, 'utf8');
      const ch = parseBook(raw, { rule: (b as { rule?: string }).rule });
      expect(ch.length, b.id).toBeGreaterThan(0);
      const words = ch.reduce((s, c) => s + c.words, 0);
      // Headings and contents pages are not part of the reading text, so allow a small difference.
      expect(words / b.words, b.id).toBeGreaterThan(0.9);
      expect(Math.max(...ch.map((c) => c.words)), b.id).toBeLessThan(14000);
    }
  });
});

describe('uploads', () => {
  it('uses an EPUB upload\'s own chapters, even when there are only two', () => {
    const t = '§ The First Light\n\nThe lantern keeper climbed the tower.\n\n§ A Ship in the Fog\n\nShe rang the bell all night.\n';
    expect(parseBook(t, { rule: '^§ .+$', exact: true }).map((c) => c.title)).toEqual(['The First Light', 'A Ship in the Fog']);
  });
});
