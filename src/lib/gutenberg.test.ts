import { describe, expect, it } from 'vitest';
import { cleanGutenberg } from '../../supabase/functions/_shared/gutenberg';

describe('cleanGutenberg', () => {
  it('keeps only the book between the START and END markers', () => {
    const raw = 'The Project Gutenberg eBook of X\r\nlicence...\r\n*** START OF THE PROJECT GUTENBERG EBOOK X ***\r\n\r\nProduced by Someone\r\nand helpers\r\n\r\nCHAPTER I\r\nIt was a dark night.\r\nWrite to me at a@b.org\r\n*** END OF THE PROJECT GUTENBERG EBOOK X ***\r\nmore licence';
    const t = cleanGutenberg(raw);
    expect(t).toBe('CHAPTER I\nIt was a dark night.\n');
  });
  it('leaves text without markers alone', () => {
    expect(cleanGutenberg('Just a book.')).toBe('Just a book.\n');
  });
});
