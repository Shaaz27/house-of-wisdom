/** Greedy rows: as many spines as fit the usable width, with a 2px gap between them. */
export function chunkRows<T extends { w: number }>(items: T[], width: number, gap = 2): T[][] {
  const rows: T[][] = [];
  let cur: T[] = [], used = 0;
  for (const it of items) {
    const need = (cur.length ? gap : 0) + it.w;
    if (cur.length && used + need > width) { rows.push(cur); cur = []; used = 0; }
    used += cur.length ? need : it.w;
    cur.push(it);
  }
  if (cur.length) rows.push(cur);
  return rows;
}
