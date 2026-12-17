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
    // Gutenberg's picture placeholders: [Illustration] or [Illustration: caption].
    if (ls.length <= 3 && /^\[Illustration[^\]]*\]$/i.test(ls.join(' ').trim())) continue;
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

const norm = (t: string) => t.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();
type Seg = { title: string; body: string };

/**
 * Most Gutenberg texts open with a contents page whose titles reappear as headings in the body.
 * When that is the case, chapters start exactly at those headings and take their titles from the
 * contents page. Returns null when there is no usable contents page.
 */
export function fromContents(raw: string): Seg[] | null {
  const lines = raw.split('\n');
  let c = -1;
  for (let i = 0; i < Math.min(lines.length, 2500); i++) if (/^\s*(table of )?contents[.:]?\s*$/i.test(lines[i])) { c = i; break; }
  if (c < 0) return null;
  const entries: string[] = [];
  let i = c + 1, blank = 0;
  for (; i < lines.length && i < c + 800; i++) {
    const l = lines[i].trim();
    if (!l) { blank++; if (entries.length >= 3 && blank >= 4) break; continue; }
    blank = 0;
    const e = l.replace(/\s*\.{2,}.*$/, '').replace(/\s+\d+\s*$/, '').replace(/^\[|\]$/g, '').trim();
    if (!e || /^(page|chap\.?)$/i.test(e)) continue;
    if (entries.length >= 3 && norm(e) === norm(entries[0])) break; // the body has begun
    if (e.length > 140) break;
    entries.push(e);
  }
  if (entries.length < 3) return null;
  const headingAt = (k: number) => { const t = lines[k].trim(); return t.length > 0 && t.length < 150 && (k === 0 || !lines[k - 1].trim()); };
  const starts: { line: number; title: string }[] = [];
  let pos = i;
  // "CHAPTER II. THE OPEN ROAD" in the contents is often just "II." over "THE OPEN ROAD" in the text.
  const bare = (t: string) => norm(t).replace(/^(chapter|chap|book|part|canto|letter|stave|section)\s+/, '');
  for (const e of entries) {
    const ne = bare(e);
    if (!ne) continue;
    for (let k = pos; k < lines.length; k++) {
      if (!headingAt(k)) continue;
      const nl = bare(lines[k]);
      if (!nl) continue;
      let next = k + 1;
      while (next < lines.length && next < k + 4 && !lines[next].trim()) next++;
      const joined = next < lines.length && lines[next].trim().length < 90 ? bare(lines[k] + ' ' + lines[next]) : nl;
      const same = (h: string) => ne.length < 7 ? h === ne
        : h.startsWith(ne) || (ne.startsWith(h) && h.length >= Math.min(12, ne.length * 0.6)) || (ne.length >= 12 && h.length < ne.length + 20 && h.includes(' ' + ne));
      if (same(nl) || (joined !== nl && ne.length >= 7 && joined.startsWith(ne))) { starts.push({ line: k, title: e }); pos = k + 1; break; }
    }
  }
  if (starts.length < 3 || starts.length < entries.length * 0.5) return null;
  return build(lines, starts, i);
}

/** Chapters start at every line matching a book-specific rule (see content/catalog.source.json). */
export function fromRule(raw: string, rule: string, merge = true): Seg[] | null {
  const re = new RegExp(rule);
  const lines = raw.split('\n');
  const starts = lines.flatMap((l, k) => (re.test(l.replace(/\s+$/, '')) ? [{ line: k, title: l.trim().replace(/^§\s*/, '') }] : []));
  return starts.length >= (merge ? 2 : 1) ? build(lines, starts, 0, merge) : null;
}

function build(lines: string[], starts: { line: number; title: string }[], from: number, merge = true): Seg[] {
  const segs: Seg[] = [];
  const pre = lines.slice(from, starts[0].line).join('\n');
  if (pre.trim().length > 400) segs.push({ title: 'Opening', body: pre });
  let carry: Seg | null = null;
  starts.forEach((s, n) => {
    const end = n + 1 < starts.length ? starts[n + 1].line : lines.length;
    // The heading line can run longer than the contents entry (a scene's place, say): keep the rest.
    const head = lines[s.line].trim();
    const extra = norm(head).length > norm(s.title).length + 2 ? head : '';
    let seg: Seg = { title: s.title, body: [extra, ...lines.slice(s.line + 1, end)].join('\n') };
    if (carry) { seg = { title: `${carry.title} · ${seg.title}`, body: carry.body + '\n\n' + seg.body }; carry = null; }
    if (merge && seg.body.trim().length < 80 && n + 1 < starts.length) carry = seg; // an act title, a part title: a heading with nothing under it
    else segs.push(seg);
  });
  return segs;
}

/** `exact`: the rule's chapters are the book's own (an uploaded EPUB): never merge them. */
export function parseBook(raw: string, opts: { rule?: string; exact?: boolean; chunkWords?: number } = {}): Chapter[] {
  const chunkWords = opts.chunkWords ?? 3000;
  raw = raw.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '');
  const heads = [...raw.matchAll(HEAD)];
  let segs: Seg[] = (opts.rule && fromRule(raw, opts.rule, !opts.exact)) || fromContents(raw) || [];
  if (!segs.length && heads.length >= 3) {
    const pre = raw.slice(0, heads[0].index);
    if (pre.trim().length > 400) segs.push({ title: 'Opening', body: pre });
    heads.forEach((m, i) => segs.push({
      title: m[0].trim().replace(/^\[|\]$/g, ''),
      body: raw.slice((m.index ?? 0) + m[0].length, i + 1 < heads.length ? heads[i + 1].index : raw.length),
    }));
    // Headings listed in a table of contents (they appear again later) are gathered into one
    // Contents section. Any other heading with almost no text under it (a volume title, a short
    // numbered poem) absorbs the following sections until it holds real text. Nothing is dropped.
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
  // A book's own heading rule (an upload's EPUB chapters, say) is trusted even for 1 or 2 chapters.
  if (segs.length < 3 && !(opts.rule && segs.length)) {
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
  const s = t.replace(/[=_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (s !== s.toUpperCase() || s.length <= 3) {
    // "Chapter I. the river bank" (a heading cased by an earlier pass): capitalise after the number.
    return s.replace(/([.:]\s+)([a-z])/g, (_, p, c) => p + c.toUpperCase());
  }
  // ALL-CAPS headings become sentence case; Roman numerals stay upper case.
  return s.toLowerCase().replace(/\b([ivxlc]+)\b/g, (m) => m.toUpperCase()).replace(/(^|[.:!?]\s+|["“(]\s*)([a-z])/g, (_, p, c) => p + c.toUpperCase());
}
