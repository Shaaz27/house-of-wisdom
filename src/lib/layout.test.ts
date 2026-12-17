import { describe, expect, it } from 'vitest';
import { chunkRows } from './layout';

describe('chunkRows', () => {
  it('fills rows up to the width with 2px gaps', () => {
    const items = [30, 30, 30, 30].map((w) => ({ w }));
    expect(chunkRows(items, 94).map((r) => r.length)).toEqual([3, 1]);
    expect(chunkRows(items, 93).map((r) => r.length)).toEqual([2, 2]);
  });
  it('always places an item even if wider than the row', () => {
    expect(chunkRows([{ w: 200 }], 100)).toHaveLength(1);
  });
});
