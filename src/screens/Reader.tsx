import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { bookById } from '../lib/catalog';
import { readBook, useInstalled } from '../lib/downloads';
import { parseBook, type Chapter } from '../lib/text';
import { addMark, getState, removeMark, setPrefs, setProgress, useLibrary } from '../lib/store';
import { navigate } from '../lib/router';
import { openBook } from '../components/BookSheet';
import { Icon, toast } from '../components/ui';
import { ReadingHelper, SelectionBar, type HelperAsk } from '../components/ReadingHelper';
import { helperMode } from '../lib/ai';
import { ListenBar } from '../components/ListenBar';
import { canSpeak } from '../lib/speech';

const NO_MARKS: never[] = [];

export function Reader({ id }: { id: string }) {
  const book = bookById(id);
  const installed = useInstalled();
  const prefs = useLibrary((s) => s.prefs);
  const savedMarks = useLibrary((s) => s.marks[id]);
  const marks = savedMarks || NO_MARKS;
  const [chapters, setChapters] = useState<Chapter[] | null>(null);
  const [ch, setCh] = useState(0);
  const [panel, setPanel] = useState<'' | 'toc' | 'type'>('');
  const [calm, setCalm] = useState(false);
  const [frac, setFrac] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const lastY = useRef(0);
  const restore = useRef<number | null>(null);
  const [aiMode, setAiMode] = useState<'cloud' | 'preview' | null>(null);
  const [helper, setHelper] = useState(false);
  const [sel, setSel] = useState('');
  const [incoming, setIncoming] = useState<HelperAsk | null>(null);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState<number | null>(null);

  // Highlight the paragraph being read aloud and keep it in view.
  useEffect(() => {
    const el = scroller.current; if (!el) return;
    el.querySelectorAll('.speaking').forEach((x) => x.classList.remove('speaking'));
    if (speaking === null) return;
    const p = el.querySelectorAll<HTMLElement>('.prose > p, .prose > h3')[speaking];
    if (!p) return;
    p.classList.add('speaking');
    const r = p.getBoundingClientRect(), box = el.getBoundingClientRect();
    if (r.top < box.top + 40 || r.bottom > box.bottom - 120) p.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [speaking, ch]);

  useEffect(() => { let live = true; helperMode().then((m) => live && setAiMode(m)); return () => { live = false; }; }, []);
  useEffect(() => {
    if (!aiMode) return;
    const onSel = () => {
      const s = getSelection();
      const text = s && s.rangeCount ? String(s).replace(/\s+/g, ' ').trim() : '';
      const inBook = !!text && !!scroller.current?.contains(s!.getRangeAt(0).commonAncestorContainer);
      setSel(inBook && text.length <= 1500 ? text : '');
    };
    let t = 0;
    const h = () => { clearTimeout(t); t = window.setTimeout(onSel, 200); };
    document.addEventListener('selectionchange', h);
    return () => { document.removeEventListener('selectionchange', h); clearTimeout(t); };
  }, [aiMode]);

  useEffect(() => {
    let live = true;
    if (!installed.has(id)) return;
    readBook(id).then((t) => {
      if (!live || !t) return;
      const c = parseBook(t, { rule: book?.rule, exact: book?.uploaded });
      const p = getState().progress[id];
      setChapters(c);
      setCh(Math.min(p?.ch || 0, c.length - 1));
      restore.current = p?.fr || 0;
    });
    return () => { live = false; };
  }, [id, installed.has(id)]);

  const total = useMemo(() => chapters?.reduce((s, c) => s + c.words, 0) || 1, [chapters]);
  const before = useMemo(() => chapters?.slice(0, ch).reduce((s, c) => s + c.words, 0) || 0, [chapters, ch]);
  const pct = chapters ? (before + frac * chapters[ch].words) / total : 0;

  useEffect(() => {
    const el = scroller.current; if (!el || !chapters) return;
    requestAnimationFrame(() => {
      const fr = restore.current ?? 0; restore.current = null;
      el.scrollTop = fr * (el.scrollHeight - el.clientHeight);
      onScroll();
    });
  }, [ch, chapters]);

  function onScroll() {
    const el = scroller.current; if (!el || !chapters) return;
    const max = el.scrollHeight - el.clientHeight;
    const f = max > 0 ? Math.min(1, el.scrollTop / max) : 1;
    setFrac(f);
    const y = el.scrollTop;
    if (Math.abs(y - lastY.current) > 30) { setCalm(y > lastY.current && y > 80 && !panel); lastY.current = y; }
    const p = (before + f * chapters[ch].words) / total;
    setProgress(id, { ch, fr: f, pct: ch === chapters.length - 1 && f > 0.98 ? 1 : p });
  }
  function go(n: number) { if (!chapters) return; setCh(Math.max(0, Math.min(chapters.length - 1, n))); restore.current = 0; setPanel(''); setCalm(false); }
  function bookmark() {
    const el = scroller.current; if (!el || !chapters) return;
    const here = marks.find((m) => m.ch === ch && Math.abs(m.fr - frac) < 0.03);
    if (here) { removeMark(id, here.at); toast('Bookmark removed'); return; }
    const top = [...el.querySelectorAll('.prose p')].find((p) => (p as HTMLElement).offsetTop + (p as HTMLElement).offsetHeight > el.scrollTop + 20);
    const label = (top?.textContent || chapters[ch].title).slice(0, 70);
    addMark(id, { ch, fr: frac, label }); toast('Bookmarked');
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches('input,select,textarea')) return;
      if (e.key === 'ArrowRight') go(ch + 1); else if (e.key === 'ArrowLeft') go(ch - 1); else if (e.key === 'Escape') { if (helper) setHelper(false); else if (panel) setPanel(''); else navigate('hall'); }
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });

  /** What the helper may know: the book, the reader's place, and the section's text up to what is on screen. */
  function helperBase() {
    const el = scroller.current, cur = chapters![ch];
    const bottom = el ? el.scrollTop + el.clientHeight : Infinity;
    const shown = el ? [...el.querySelectorAll<HTMLElement>('.prose > p, .prose > h3')].filter((p) => p.offsetTop < bottom).length : cur.blocks.length;
    return {
      book: { title: book!.title, author: book!.author },
      place: { section: ch + 1, sections: chapters!.length, sectionTitle: cur.title, percent: pct * 100 },
      context: cur.blocks.slice(0, Math.max(1, shown)).map((b) => b.t).join('\n\n'),
      titlesSoFar: chapters!.slice(0, ch + 1).map((x) => x.title),
    };
  }
  /** The first paragraph at the top of the screen: where listening starts. */
  function topParagraph() {
    const el = scroller.current; if (!el) return 0;
    const ps = [...el.querySelectorAll<HTMLElement>('.prose > p, .prose > h3')];
    const i = ps.findIndex((p) => p.offsetTop + p.offsetHeight > el.scrollTop + 20);
    return Math.max(0, i);
  }
  function askFromSelection(a: Omit<HelperAsk, 'key'>) {
    setIncoming({ ...a, key: Date.now() }); setHelper(true); setPanel(''); setSel('');
    getSelection()?.removeAllRanges();
  }

  if (!book) return <main className="reader"><p className="pad">Book not found. <a href="#/hall">Back to the hall</a></p></main>;
  if (!installed.has(id)) {
    return (
      <main className="reader locked" data-theme={prefs.theme}>
        <div className="locked-box">
          <h1 className="display sm">{book.title}</h1>
          <p className="muted">This book needs to be downloaded before you can read it.</p>
          <button className="btn dark big" onClick={() => openBook(id)}>Download first</button>
          <a href="#/hall" className="btn link">Back to the hall</a>
        </div>
      </main>
    );
  }
  const here = marks.some((m) => m.ch === ch && Math.abs(m.fr - frac) < 0.03);
  const c = chapters?.[ch];
  const showTitle = c && !/^Part \d+$/.test(c.title);
  return (
    <main className={'reader' + (calm ? ' calm' : '')} data-theme={prefs.theme} style={{ ['--rfs' as string]: prefs.size + 'px' }}>
      <header className="reader-bar">
        <button className="icon-btn" onClick={() => navigate('hall')} aria-label="Close book"><Icon name="back" /></button>
        <div className="reader-title"><b>{book.title}</b><span>{c ? `${c.title} · ${ch + 1} of ${chapters!.length}` : 'Opening…'}</span></div>
        {canSpeak && <button className={'icon-btn' + (listening ? ' marked' : '')} onClick={() => setListening(!listening)} aria-label="Listen" aria-pressed={listening}><Icon name="headphones" /></button>}
        {aiMode && <button className={'icon-btn' + (helper ? ' marked' : '')} onClick={() => { setHelper(!helper); setPanel(''); }} aria-label="Reading helper" aria-expanded={helper}><Icon name="spark" /></button>}
        <button className="icon-btn" onClick={() => setPanel(panel === 'toc' ? '' : 'toc')} aria-label="Contents and bookmarks" aria-expanded={panel === 'toc'}><Icon name="list" /></button>
        <button className="icon-btn" onClick={() => setPanel(panel === 'type' ? '' : 'type')} aria-label="Text settings" aria-expanded={panel === 'type'}><Icon name="type" /></button>
        <button className={'icon-btn' + (here ? ' marked' : '')} onClick={bookmark} aria-label="Bookmark this place" aria-pressed={here}><Icon name="mark" fill={here ? 'currentColor' : 'none'} /></button>
      </header>
      <div className="reader-scroll" ref={scroller} onScroll={onScroll} onClick={(e) => { if (!(e.target as HTMLElement).closest('button,a')) { setPanel(''); setCalm((x) => !x); } }}>
        <AnimatePresence mode="wait">
          {c && (
            <motion.article key={ch} className={'prose ' + prefs.font + ' ' + prefs.width} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.28 }}>
              {showTitle && <h2>{c.title}</h2>}
              {c.blocks.map((b, i) => b.k === 'h' ? <h3 key={i}>{b.t}</h3> : <p key={i} className={b.k === 'v' ? 'verse' : ''}>{b.t}</p>)}
              <nav className="chapter-nav">
                {ch > 0 && <button className="btn" onClick={() => go(ch - 1)}>Previous</button>}
                {ch < chapters!.length - 1 ? <button className="btn dark grow" onClick={() => go(ch + 1)}>Next · {chapters![ch + 1].title.slice(0, 32)}</button> : <button className="btn dark grow" onClick={() => { setProgress(id, { ch, fr: 1, pct: 1 }); toast('Finished. It is on your Finished shelf.'); navigate('shelf/done'); }}>Finish book</button>}
              </nav>
            </motion.article>
          )}
        </AnimatePresence>
      </div>
      <AnimatePresence>{sel && !helper && <SelectionBar key="sel" text={sel} onAsk={askFromSelection} />}</AnimatePresence>
      <AnimatePresence>{listening && c && (
        <ListenBar key="listen" title={book.title} author={book.author} chapterKey={ch} blocks={c.blocks} startAt={topParagraph}
          onParagraph={setSpeaking}
          onChapterEnd={() => { if (!chapters || ch >= chapters.length - 1) return false; go(ch + 1); return true; }}
          onClose={() => { setListening(false); setSpeaking(null); }} />
      )}</AnimatePresence>
      <AnimatePresence>{helper && chapters && <ReadingHelper key="helper" base={helperBase} incoming={incoming} onClose={() => setHelper(false)} />}</AnimatePresence>
      <footer className="reader-foot"><span>{Math.round(pct * 100)}%</span><div className="bar"><i style={{ width: `${pct * 100}%` }} /></div><span>{c ? `${Math.max(0, Math.round((c.words * (1 - frac)) / 240))} min left in section` : ''}</span></footer>

      <AnimatePresence>
        {panel && (
          <motion.div className="reader-panel" role="dialog" aria-label={panel === 'toc' ? 'Contents' : 'Text settings'} initial={{ opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.98 }}>
            {panel === 'type' ? (
              <>
                <div className="eyebrow">Page</div>
                <div className="themes">{(['paper', 'sepia', 'night'] as const).map((t) => <button key={t} className={'theme-' + t + (prefs.theme === t ? ' on' : '')} onClick={() => setPrefs({ theme: t })}>{t[0].toUpperCase() + t.slice(1)}</button>)}</div>
                <div className="eyebrow">Text size</div>
                <div className="stepper"><button onClick={() => setPrefs({ size: Math.max(14, prefs.size - 1) })} aria-label="Smaller text">A−</button><output>{prefs.size}</output><button onClick={() => setPrefs({ size: Math.min(30, prefs.size + 1) })} aria-label="Larger text">A+</button></div>
                <div className="eyebrow">Font</div>
                <div className="seg plain">{(['serif', 'sans'] as const).map((f) => <button key={f} className={prefs.font === f ? 'on' : ''} onClick={() => setPrefs({ font: f })}>{f === 'serif' ? 'Literata' : 'Inter'}</button>)}</div>
                <div className="eyebrow">Width</div>
                <div className="seg plain">{(['narrow', 'wide'] as const).map((f) => <button key={f} className={prefs.width === f ? 'on' : ''} onClick={() => setPrefs({ width: f })}>{f === 'narrow' ? 'Narrow' : 'Wide'}</button>)}</div>
              </>
            ) : (
              <>
                {marks.length > 0 && <><div className="eyebrow">Bookmarks</div>{marks.map((m) => (
                  <div key={m.at} className="toc-row"><button onClick={() => { restore.current = m.fr; setCh(m.ch); setPanel(''); if (m.ch === ch) { const el = scroller.current!; el.scrollTop = m.fr * (el.scrollHeight - el.clientHeight); } }}><span>{m.ch + 1}</span>{m.label}</button><button aria-label="Delete bookmark" onClick={() => removeMark(id, m.at)}><Icon name="close" size={16} /></button></div>
                ))}</>}
                <div className="eyebrow">Contents</div>
                {chapters?.map((x, i) => <div key={i} className="toc-row"><button className={i === ch ? 'cur' : ''} onClick={() => go(i)}><span>{i + 1}</span>{x.title}</button></div>)}
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
