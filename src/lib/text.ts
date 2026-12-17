// Splits a plain-text (Project Gutenberg style) book into chapters of paragraphs.
export type Block = { k: 'p' | 'v' | 'h'; t: string };
export type Chapter = { title: string; blocks: Block[]; words: number };

const HEAD =
  /^[ \t]*(?:\[?(?:CHAPTER|Chapter|BOOK|Book|PART|Part|VOLUME|Volume|ACT|Act|SCENE|Scene|STAVE|SURA|Sura|CANTO|Canto|LETTER|Letter|ADVENTURE|Adventure)\b[^\n]{0,80}|[IVXLC]{1,7}\.[ \t]+[A-Z][^\n]{2,60}|[IVXLC]{1,7}\.?)[ \t]*$/gm;

const wc = (b: Block[]) => b.reduce((s, x) => s + x.t.split(/\s+/).length, 0);

export function paragraphs(body: string): Block[] {
  const out: Block[] = [];
  for (const p of body.split(/\n[ \t]*\n/)) {
    const ls = p.replace(/\s+$/, '').split('\n').filter((l) => l.trim());
    if (!ls.length) continue;
    const first = ls[0].trim();
    if (ls.length === 1 && first.length < 60 && first === first.toUpperCase() && /[A-Z]/.test(first)) { out.push({ k: 'h', t: first }); continue; }
    const avg = ls.reduce((s, l) => s + l.trim().length, 0) / ls.length;
    const indented = ls.filter((l) => /^\s{2,}/.test(l)).length;
    if (ls.length > 1 && (avg < 48 || indented > ls.length / 2)) {
      const min = Math.min(...ls.map((l) => (l.match(/^\s*/) || [''])[0].length));
      out.push({ k: 'v', t: ls.map((l) => l.slice(min).replace(/\s+$/, '')).join('\n') });
    } else out.push({ k: 'p', t: ls.map((l) => l.trim()).join(' ').replace(/\s{2,}/g, ' ') });
  }
  return out;
}

export function parseBook(raw: string, chunkWords = 3000): Chapter[] {
  raw = raw.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '');
  const heads = [...raw.matchAll(HEAD)];
  let segs: { title: string; body: string }[] = [];
  if (heads.length >= 3) {
    const pre = raw.slice(0, heads[0].index);
    if (pre.trim().length > 400) segs.push({ title: 'Opening', body: pre });
    heads.forEach((m, i) => segs.push({
      title: m[0].trim().replace(/^\[|\]$/g, ''),
      body: raw.slice((m.index ?? 0) + m[0].length, i + 1 < heads.length ? heads[i + 1].index : raw.length),
    }));
    // Headings listed in a table of contents (they appear again later) are gathered into one
    // Contents section. Any other heading with almost no text under it (a volume title, a short
    // numbered poem) absorbs the following sections until it holds real text. Nothing is dropped.
    const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const seenLater = new Map<string, number>();
    segs.forEach((s, i) => seenLater.set(norm(s.title), i));
    const contents: string[] = [];
    const merged: typeof segs = [];
    // Contents lines all come before the second appearance of the first repeated heading.
    const firstDup = segs.findIndex((s, i) => (seenLater.get(norm(s.title)) ?? i) > i);
    const tocEnd = firstDup < 0 ? -1 : seenLater.get(norm(segs[firstDup].title))!;
    segs.forEach((s, i) => {
      const last = merged[merged.length - 1];
      if (i < tocEnd && (seenLater.get(norm(s.title)) ?? i) > i) {
        contents.push(s.title);
        if (s.body.trim().length >= 200) merged.push({ title: 'Opening', body: s.body });
        else if (s.body.trim()) contents.push(s.body.trim());
        return;
      }
      if (last && last.body.trim().length < 400) last.body += `\n\n${s.title}\n\n${s.body}`;
      else merged.push({ ...s });
    });
    segs = merged;
    if (contents.length) segs.unshift({ title: 'Contents', body: contents.join('\n\n') });
  }
  let chapters: Chapter[];
  if (segs.length < 3) {
    const all = paragraphs(raw);
    const parts: Block[][] = [];
    let cur: Block[] = [], w = 0;
    for (const b of all) {
      cur.push(b); w += b.t.split(/\s+/).length;
      if (w > chunkWords) { parts.push(cur); cur = []; w = 0; }
    }
    if (cur.length) parts.push(cur);
    chapters = parts.map((b, i) => ({ title: `Part ${i + 1}`, blocks: b, words: wc(b) }));
  } else {
    chapters = segs.map((s) => { const b = paragraphs(s.body); return { title: tidy(s.title), blocks: b, words: wc(b) }; });
  }
  // Very long chapters are split so a page never holds a whole novel.
  return chapters.flatMap((c) => {
    if (c.words <= chunkWords * 4) return [c];
    const out: Chapter[] = [];
    let cur: Block[] = [], w = 0, n = 1;
    for (const b of c.blocks) {
      cur.push(b); w += b.t.split(/\s+/).length;
      if (w > chunkWords * 2) { out.push({ title: `${c.title} (${n++})`, blocks: cur, words: w }); cur = []; w = 0; }
    }
    if (cur.length) out.push({ title: n > 1 ? `${c.title} (${n})` : c.title, blocks: cur, words: w });
    return out;
  });
}

function tidy(t: string) {
  const s = t.replace(/\s+/g, ' ').trim();
  return s === s.toUpperCase() && s.length > 3 ? s.charAt(0) + s.slice(1).toLowerCase().replace(/\b([ivxlc]+)\b/g, (m) => m.toUpperCase()) : s;
}
