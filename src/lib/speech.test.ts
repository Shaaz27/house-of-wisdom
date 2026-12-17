import { describe, expect, it } from 'vitest';
import { pieces } from './speech';

describe('pieces', () => {
  it('keeps short sentences together and splits at sentence ends', () => {
    const t = 'Call me Ishmael. Some years ago, never mind how long precisely, having little money in my purse, I thought I would sail about a little. It is a way I have of driving off the spleen.';
    const p = pieces(t, 120);
    expect(p.length).toBeGreaterThan(1);
    expect(p.every((x) => x.length <= 120)).toBe(true);
    expect(p.join(' ').replace(/\s+/g, ' ')).toBe(t);
  });
  it('breaks a very long sentence at commas and spaces without losing words', () => {
    const t = Array.from({ length: 60 }, (_, i) => `clause number ${i}`).join(', ') + '.';
    const p = pieces(t, 100);
    expect(p.every((x) => x.length <= 100)).toBe(true);
    expect(p.join(' ').split(/\s+/).length).toBe(t.split(/\s+/).length);
  });
  it('ignores empty text and strips emphasis marks', () => {
    expect(pieces('   ')).toEqual([]);
    expect(pieces('_Moby-Dick_ is *long*.')).toEqual(['Moby-Dick is long.']);
  });
});
