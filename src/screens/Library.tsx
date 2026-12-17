import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BOOKS, ERAS, LENGTHS, WINGS, bookById, booksInWing, readTime, sizeLabel, uploadedBooks, wingById, yearLabel, type Book } from '../lib/catalog';
import { useUploads } from '../lib/uploads';
import { useInstalled } from '../lib/downloads';
import { lastRead, useLibrary } from '../lib/store';
import { useUser } from '../lib/backend';
import { navigate } from '../lib/router';
import { Shelf } from '../components/Shelf';
import { Cover, openBook } from '../components/BookSheet';
import { Icon, Mark, Page, TopBar } from '../components/ui';

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export function Hall() {
  const user = useUser();
  const installed = useInstalled();
  const lib = useLibrary((s) => s);
  const [tab, setTab] = useState<'wings' | 'installed'>('wings');
  const last = lastRead(lib);
  const lastBook = last && bookById(last[0]);
  const uploads = useUploads();
  const inst = [...uploads, ...BOOKS].filter((b) => installed.has(b.id));

  return (
    <Page className="hall">
      <header className="hall-top">
        <a href="#/" className="brand"><Mark />House of Wisdom</a>
        <div className="row">
          <a href="#/search" className="icon-btn" aria-label="Search"><Icon name="search" /></a>
          <a href="#/profile" className="avatar" aria-label="Profile">{(user?.name || 'G').charAt(0).toUpperCase()}</a>
        </div>
      </header>
      <div className="pad">
        <p className="muted">{greeting()}{user ? `, ${user.name}` : ''}</p>
        <h1 className="display">The Great Hall</h1>
        <div className="seg" role="tablist" aria-label="Show">
          {(['wings', 'installed'] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
              {tab === t && <motion.span layoutId="seg-pill" className="seg-pill" />}
              <span>{t === 'wings' ? 'Wings' : `On this device · ${inst.length}`}</span>
            </button>
          ))}
          <a href="#/shelves" className="seg-link">My shelves</a>
        </div>
      </div>

      {lastBook && tab === 'wings' && (
        <motion.button className="continue" onClick={() => navigate('read/' + lastBook.id)} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <Cover id={lastBook.id} w={52} />
          <span className="continue-text">
            <span className="eyebrow">Continue reading</span>
            <b>{lastBook.title}</b>
            <span className="bar"><i style={{ width: `${Math.round(last![1].pct * 100)}%` }} /></span>
            <span className="small">{Math.round(last![1].pct * 100)}% · {readTime(lastBook.words * (1 - last![1].pct))} left</span>
          </span>
          <Icon name="arrow" size={18} />
        </motion.button>
      )}

      <AnimatePresence mode="wait">
        {tab === 'wings' ? (
          <motion.div key="w" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {WINGS.map((w) => (
              <section key={w.id} className="wing-section pad">
                <div className="section-head">
                  <div><h2 className="display sm">{w.name}</h2><div className="muted small">{w.note}</div></div>
                  <a href={`#/wing/${w.id}`} className="see-all">See all {booksInWing(w.id).length}<Icon name="arrow" size={14} /></a>
                </div>
                <Shelf books={booksInWing(w.id).slice(0, 14)} style={w.shelf} ctx={`hall-${w.id}`} />
              </section>
            ))}
            <p className="pad muted small hint">Tap any spine. Books on this device open at once; others ask to download first. Texts are public-domain editions from Project Gutenberg.</p>
          </motion.div>
        ) : (
          <motion.div key="i" className="pad wing-section" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Shelf books={inst} style="ledge" finish="oak" ctx="hall-installed" empty="Nothing downloaded yet. Tap a spine in any wing to get a book." />
          </motion.div>
        )}
      </AnimatePresence>
    </Page>
  );
}

export function WingPage({ id }: { id: string }) {
  const w = wingById(id);
  const installed = useInstalled();
  if (!w) return <Page><TopBar title="Not found" /><p className="pad">That wing does not exist.</p></Page>;
  const books = booksInWing(id);
  return (
    <Page className="wing">
      <TopBar />
      <div className="pad">
        <div className="eyebrow">Wing · {books.length} books</div>
        <h1 className="display">{w.name}</h1>
        <p className="muted">{w.note}</p>
      </div>
      <div className="pad wing-section"><Shelf books={books.slice(0, 30)} style={w.shelf} ctx={`wing-${id}`} /></div>
      <div className="pad list-head"><h2 className="display sm">All {books.length} books</h2><span className="muted small">Most read first</span></div>
      <BookList books={books} installed={installed} />
    </Page>
  );
}

/** A long list of books, shown 30 at a time. */
export function BookList({ books, installed, empty }: { books: Book[]; installed: Map<string, unknown>; empty?: string }) {
  const [shown, setShown] = useState(30);
  useEffect(() => setShown(30), [books]);
  return (
    <ul className="book-list pad">
      {books.slice(0, shown).map((b, i) => (
        <motion.li key={b.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i % 30, 12) * 0.02 }}>
          <button className="book-row" onClick={() => openBook(b.id)}>
            <Cover id={b.id} w={44} />
            <span className="grow"><b>{b.title}</b><span className="muted small">{[b.author, yearLabel(b.year)].filter(Boolean).join(' · ')}</span><span className="muted small">{[b.uploaded ? 'Your upload' : wingById(b.wing)?.name, readTime(b.words), sizeLabel(b.bytes)].filter(Boolean).join(' · ')}</span></span>
            {installed.has(b.id) ? <span className="ok-chip"><Icon name="check" size={14} />On device</span> : <span className="dl-chip" aria-label="Download"><Icon name="download" size={18} /></span>}
          </button>
        </motion.li>
      ))}
      {!books.length && <li className="empty">{empty || 'No books here yet.'}</li>}
      {books.length > shown && <li className="more"><button className="btn" onClick={() => setShown(shown + 30)}>Show {Math.min(30, books.length - shown)} more of {books.length - shown}</button></li>}
    </ul>
  );
}

export function Search() {
  const [q, setQ] = useState('');
  const [wings, setWings] = useState<string[]>([]);
  const [era, setEra] = useState('');
  const [len, setLen] = useState('');
  const [onlyInst, setOnlyInst] = useState(false);
  const [sort, setSort] = useState<'relevance' | 'title' | 'year' | 'short'>('relevance');
  const [open, setOpen] = useState(false);
  const installed = useInstalled();
  const uploads = useUploads();
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [open]);
  const active = wings.length + (era ? 1 : 0) + (len ? 1 : 0) + (onlyInst ? 1 : 0);

  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    const score = (s: string) => (t ? (s.toLowerCase().startsWith(t) ? 3 : s.toLowerCase().includes(t) ? 2 : 0) : 1);
    let r = [...uploadedBooks(), ...BOOKS].map((b) => ({ b, s: Math.max(score(b.title) * 2, score(b.author) * 1.5, t && b.blurb.toLowerCase().includes(t) ? 1 : 0, t && (wingById(b.wing)?.name ?? '').toLowerCase().includes(t) ? 1 : 0) }))
      .filter((x) => x.s > 0)
      .filter((x) => !wings.length || wings.includes(x.b.wing))
      .filter((x) => !era || (x.b.year != null && ERAS.find((e) => e.id === era)!.test(x.b.year)))
      .filter((x) => !len || LENGTHS.find((e) => e.id === len)!.test(x.b.words))
      .filter((x) => !onlyInst || installed.has(x.b.id));
    r = r.sort((a, b) => sort === 'title' ? a.b.title.localeCompare(b.b.title) : sort === 'year' ? (a.b.year ?? 9999) - (b.b.year ?? 9999) : sort === 'short' ? a.b.words - b.b.words : b.s - a.s || a.b.title.localeCompare(b.b.title));
    return r.map((x) => x.b);
  }, [q, wings, era, len, onlyInst, sort, installed, uploads]);

  const chip = (on: boolean, label: string, fn: () => void, key?: string) => (
    <button key={key || label} className={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={fn}>{label}</button>
  );
  return (
    <Page className="search">
      <div className="search-bar pad">
        <label className="search-input">
          <Icon name="search" size={20} />
          <input id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title, author or subject" aria-label="Search books" autoFocus />
        </label>
      </div>
      <div className="chips pad">
        <button className={'chip dark'} onClick={() => setOpen(true)}><Icon name="filter" size={16} />Filters{active ? ` · ${active}` : ''}</button>
        {chip(onlyInst, 'On this device', () => setOnlyInst(!onlyInst))}
        {WINGS.slice(0, 6).map((w) => chip(wings.includes(w.id), w.name, () => setWings(wings.includes(w.id) ? wings.filter((x) => x !== w.id) : [...wings, w.id]), w.id))}
      </div>
      <div className="pad row between result-head">
        <span><b>{results.length} {results.length === 1 ? 'book' : 'books'}</b>{q ? ` for “${q}”` : ''}</span>
        <label className="sort">Sort
          <select id="sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="relevance">Best match</option><option value="title">Title A–Z</option><option value="year">Oldest first</option><option value="short">Shortest first</option>
          </select>
        </label>
      </div>
      <BookList books={results} installed={installed} empty="No books match. Try fewer filters or another word." />

      <AnimatePresence>
        {open && (
          <div className="sheet-layer">
            <motion.button className="scrim" aria-label="Close filters" onClick={() => setOpen(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            <motion.section className="sheet" role="dialog" aria-label="Filters" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 320, damping: 34 }}>
              <div className="sheet-handle" />
              <div className="row between"><h2 className="display sm">Filters</h2><button className="btn link" onClick={() => { setWings([]); setEra(''); setLen(''); setOnlyInst(false); }}>Reset</button></div>
              <div className="eyebrow">Wing</div>
              <div className="chips wrap">{WINGS.map((w) => chip(wings.includes(w.id), w.name, () => setWings(wings.includes(w.id) ? wings.filter((x) => x !== w.id) : [...wings, w.id]), w.id))}</div>
              <div className="eyebrow">Written</div>
              <div className="chips wrap">{ERAS.map((e) => chip(era === e.id, e.name, () => setEra(era === e.id ? '' : e.id), e.id))}</div>
              <div className="eyebrow">Length</div>
              <div className="chips wrap">{LENGTHS.map((e) => chip(len === e.id, e.name, () => setLen(len === e.id ? '' : e.id), e.id))}</div>
              <label className="check between"><span>Only books on this device</span><input id="inst" type="checkbox" checked={onlyInst} onChange={(e) => setOnlyInst(e.target.checked)} /></label>
              <button className="btn dark big" onClick={() => setOpen(false)}>Show {results.length} books</button>
            </motion.section>
          </div>
        )}
      </AnimatePresence>
    </Page>
  );
}
