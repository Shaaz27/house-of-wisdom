import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { bookById, readTime, sizeLabel, spineLook, wingById, yearLabel } from '../lib/catalog';
import { download, removeBook, useInstalled } from '../lib/downloads';
import { removeUpload } from '../lib/uploads';
import { isOnShelf, toggleOnShelf, useLibrary } from '../lib/store';
import { navigate } from '../lib/router';
import { Icon, toast } from './ui';

let sel: { id: string; key: string } | null = null;
const subs = new Set<() => void>();
export function openBook(id: string, key = `x-${id}`) { sel = { id, key }; subs.forEach((f) => f()); }
export function closeBook() { sel = null; subs.forEach((f) => f()); }
const useSel = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => sel);

export function Cover({ id, w = 104, pull = false }: { id: string; w?: number; pull?: boolean }) {
  const b = bookById(id)!; const l = spineLook(b);
  return (
    <motion.div className="cover" style={{ width: w, height: w * 1.5, padding: `${w * 0.12}px ${w * 0.1}px ${w * 0.09}px ${w * 0.15}px`, background: l.cloth, color: l.ink, transformPerspective: 700, originX: 0 }}
      initial={pull ? { rotateY: -75, x: -30, opacity: 0 } : false} animate={{ rotateY: 0, x: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 180, damping: 20, delay: 0.12 }}>
      <span className="cover-frame" />
      <span className="cover-title" style={{ fontSize: w * 0.17 }}>{b.title}</span>
      {w >= 60 && <span className="cover-author">{b.author}</span>}
    </motion.div>
  );
}

export function BookSheet() {
  const s = useSel();
  const book = s ? bookById(s.id) : undefined;
  const installed = useInstalled();
  const lib = useLibrary((x) => x);
  const [pct, setPct] = useState<number | null>(null);
  const [err, setErr] = useState('');
  const [picker, setPicker] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const primary = useRef<HTMLButtonElement>(null);

  useEffect(() => { setPct(null); setErr(''); setPicker(false); }, [s?.id]);
  useEffect(() => {
    if (!s) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', k);
    const t = setTimeout(() => primary.current?.focus(), 350);
    return () => { removeEventListener('keydown', k); clearTimeout(t); };
  }, [s?.id]);

  function close() { abort.current?.abort(); closeBook(); }
  async function get() {
    if (!book) return;
    setErr(''); setPct(0.01);
    abort.current = new AbortController();
    try {
      await download(book.id, setPct, abort.current.signal);
      toast(`“${book.title}” is on your device`);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setErr((e as Error).message || 'Download failed. Check your connection and try again.');
    } finally { setPct(null); }
  }
  const isIn = book ? installed.has(book.id) : false;
  const prog = book ? lib.progress[book.id] : undefined;
  const fav = book ? isOnShelf(lib, 'fav', book.id) : false;

  return (
    <AnimatePresence>
      {book && s && (
        <div className="sheet-layer" key="layer">
          <motion.button className="scrim" aria-label="Close" onClick={close} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.section
            className="sheet" role="dialog" aria-modal="true" aria-label={book.title}
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 34 }}
            drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.4 }}
            onDragEnd={(_, i) => { if (i.offset.y > 110 || i.velocity.y > 600) close(); }}
          >
            <div className="sheet-handle" />
            <div className="sheet-head">
              <Cover id={book.id} pull />
              <div className="sheet-meta">
                <div className="eyebrow">{[book.uploaded ? 'Your upload' : wingById(book.wing)?.name, yearLabel(book.year)].filter(Boolean).join(' · ')}</div>
                <h2>{book.title}</h2>
                <div className="muted">{book.author}</div>
                <div className="muted small">{readTime(book.words)} read · {sizeLabel(book.bytes)}</div>
              </div>
            </div>
            {book.blurb && <p className="blurb">{book.blurb}</p>}

            {isIn ? (
              <>
                <div className="ok-line"><Icon name="check" size={16} />On this device · reads offline{prog ? ` · ${Math.round(prog.pct * 100)}% read` : ''}</div>
                <div className="row">
                  <button ref={primary} className="btn dark grow" onClick={() => { closeBook(); navigate('read/' + book.id); }}>{prog && prog.pct > 0.005 ? 'Continue reading' : 'Open book'}</button>
                  <button className={'btn round' + (fav ? ' fav' : '')} aria-pressed={fav} aria-label={fav ? 'Remove from favourites' : 'Add to favourites'} onClick={() => { toggleOnShelf('fav', book.id); toast(fav ? 'Removed from Favourites' : 'Added to Favourites'); }}>
                    <Icon name="heart" fill={fav ? 'currentColor' : 'none'} />
                  </button>
                  <button className="btn round" aria-expanded={picker} aria-label="Add to a shelf" onClick={() => setPicker((p) => !p)}><Icon name="shelfAdd" /></button>
                </div>
              </>
            ) : pct !== null ? (
              <>
                <p className="note">Downloading to this device…</p>
                <div className="progress" role="progressbar" aria-valuenow={Math.round(pct * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Download progress">
                  <motion.i animate={{ width: `${Math.round(pct * 100)}%` }} transition={{ ease: 'linear', duration: 0.15 }} />
                  <span>{Math.round(pct * 100)}%</span>
                </div>
                <button className="btn link" onClick={() => abort.current?.abort()}>Cancel</button>
              </>
            ) : (
              <>
                <p className="note">This book isn't on your device yet. Download it once and it opens any time, even offline.</p>
                {err && <p className="error" role="alert">{err}</p>}
                <div className="row">
                  <button ref={primary} className="btn dark grow" onClick={get}><Icon name="download" size={19} />Download · {sizeLabel(book.bytes)}</button>
                  <button className="btn round" aria-expanded={picker} aria-label="Add to a shelf" onClick={() => setPicker((p) => !p)}><Icon name="shelfAdd" /></button>
                </div>
                <button className="btn link" onClick={close}>Not now</button>
              </>
            )}

            <AnimatePresence initial={false}>
              {picker && (
                <motion.div className="picker" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
                  <div className="eyebrow">Put on a shelf</div>
                  {lib.shelves.map((sh) => {
                    const on = sh.books.includes(book.id);
                    return (
                      <button key={sh.id} className="picker-row" aria-pressed={on} onClick={() => toggleOnShelf(sh.id, book.id)}>
                        <span>{sh.name}</span><span className="muted small">{sh.books.length} books</span>
                        <span className={'tick' + (on ? ' on' : '')}><Icon name="check" size={15} /></span>
                      </button>
                    );
                  })}
                  <a className="picker-row new" href="#/shelves/new" onClick={() => closeBook()}><Icon name="plus" size={18} />New shelf</a>
                </motion.div>
              )}
            </AnimatePresence>
            {isIn && <button className="btn link danger" onClick={() => { if (book.uploaded) { closeBook(); removeUpload(book.id); toast('Upload deleted'); } else { removeBook(book.id); toast('Download removed'); } }}>{book.uploaded ? 'Delete upload' : 'Remove download'}</button>}
          </motion.section>
        </div>
      )}
    </AnimatePresence>
  );
}
