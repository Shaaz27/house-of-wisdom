import { useRef, useState, type DragEvent } from 'react';
import { motion } from 'motion/react';
import { BOOKS, FINISHES, SHELF_STYLES, bookById, sizeLabel, spineLook, uploadedBooks, type Finish, type ShelfStyle } from '../lib/catalog';
import { addUpload, removeUpload, useUploads } from '../lib/uploads';
import { Cover, openBook } from '../components/BookSheet';
import { createShelf, deleteShelf, updateShelf, useLibrary, type Shelf as ShelfT } from '../lib/store';
import { navigate } from '../lib/router';
import { Shelf } from '../components/Shelf';
import { Icon, Page, TopBar, toast } from '../components/ui';

function Mini({ s }: { s: ShelfT }) {
  const f = FINISHES[s.finish];
  return (
    <div className="mini" aria-hidden="true">
      <div className="mini-books">
        {s.books.slice(0, 9).map((id) => { const b = bookById(id); if (!b) return null; const l = spineLook(b); return <span key={id} style={{ background: l.cloth, height: 26 + (l.h - 112) * 0.5, width: Math.max(6, l.w * 0.32) }} />; })}
      </div>
      <div className="mini-board" style={{ background: f.grad }} />
    </div>
  );
}

export function Shelves() {
  const shelves = useLibrary((s) => s.shelves);
  return (
    <Page className="shelves">
      <div className="pad page-head">
        <h1 className="display">My shelves</h1>
        <p className="muted">Build your own shelves and fill them with the books you love.</p>
      </div>
      <div className="pad shelf-cards">
        {shelves.map((s, i) => (
          <motion.a key={s.id} href={`#/shelf/${s.id}`} className="shelf-card" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
            <Mini s={s} />
            <span className="grow"><b>{s.name}</b><span className="muted small">{s.books.length} {s.books.length === 1 ? 'book' : 'books'} · {FINISHES[s.finish].name} {SHELF_STYLES.find((x) => x.id === s.style)!.name.toLowerCase()}</span></span>
            <Icon name="arrow" size={16} />
          </motion.a>
        ))}
        <a href="#/shelves/new" className="shelf-card new"><span className="plus"><Icon name="plus" /></span><b>New shelf</b></a>
      </div>
      <Uploads />
    </Page>
  );
}

/** The reader's own books: EPUB or TXT files, read and kept on this device only. */
function Uploads() {
  const uploads = useUploads();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState('');
  const [over, setOver] = useState(false);
  const [sure, setSure] = useState('');
  async function take(picked: FileList | File[]) {
    const files = Array.from(picked); // the input is cleared right after, which empties its FileList
    let last = '';
    for (const f of files) {
      setBusy(`Adding “${f.name}”…`);
      try { last = (await addUpload(f)).id; toast(`Added “${bookById(last)?.title}”`); }
      catch (e) { toast((e as Error).message); }
    }
    setBusy('');
    if (last && files.length === 1) openBook(last);
  }
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) take(e.dataTransfer.files); };
  return (
    <section className="pad uploads">
      <h2 className="display sm">Your own books</h2>
      <div className={'drop' + (over ? ' over' : '')} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
        <Icon name="upload" size={30} />
        <p><b>Upload a book</b>EPUB or TXT. It stays on this device and reads offline, with listening and bookmarks. Copy-protected (DRM) books cannot be opened.</p>
        <button className="btn dark" onClick={() => input.current?.click()} disabled={!!busy}>{busy || 'Choose files'}</button>
        <input ref={input} type="file" accept=".epub,.txt,application/epub+zip,text/plain" multiple hidden onChange={(e) => { if (e.target.files) take(e.target.files); e.target.value = ''; }} />
      </div>
      {uploads.length > 0 && (
        <ul className="book-list">
          {uploads.map((b) => (
            <li key={b.id} className="book-row static">
              <button className="row grow plain" onClick={() => openBook(b.id)}><Cover id={b.id} w={40} /><span className="grow"><b>{b.title}</b><span className="muted small">{b.author} · {sizeLabel(b.bytes)}</span></span></button>
              <button className="icon-btn" aria-label={sure === b.id ? `Tap again to delete ${b.title}` : `Delete ${b.title}`} onClick={() => { if (sure !== b.id) { setSure(b.id); toast('Tap the bin again to delete'); return; } removeUpload(b.id); setSure(''); toast('Upload deleted'); }}>
                <Icon name="trash" size={19} style={sure === b.id ? { color: 'var(--danger)' } : undefined} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ShelfEditor({ id }: { id?: string }) {
  const existing = useLibrary((s) => s.shelves.find((x) => x.id === id));
  const [name, setName] = useState(existing?.name || '');
  const [style, setStyle] = useState<ShelfStyle>(existing?.style || 'curve');
  const [finish, setFinish] = useState<Finish>(existing?.finish || 'walnut');
  const [picked, setPicked] = useState<string[]>(existing?.books || []);
  const [q, setQ] = useState('');
  // The library has 1,500 books: show picked books first, then up to 40 matches.
  const pool = [...uploadedBooks(), ...BOOKS];
  const matches = [...picked.map((p) => bookById(p)!).filter(Boolean), ...pool.filter((b) => !picked.includes(b.id) && (!q || (b.title + ' ' + b.author).toLowerCase().includes(q.toLowerCase()))).slice(0, 40)];

  function save() {
    const n = name.trim() || 'Untitled shelf';
    if (existing) { updateShelf(existing.id, { name: n, style, finish, books: picked }); toast('Shelf saved'); navigate('shelf/' + existing.id, true); }
    else { const nid = createShelf({ name: n, style, finish, books: picked }); toast(`“${n}” is up on the wall`); navigate('shelf/' + nid, true); }
  }
  return (
    <Page className="editor">
      <TopBar title={existing ? 'Edit shelf' : 'New shelf'} />
      <div className="pad editor-preview">
        <Shelf books={picked.map((p) => bookById(p)!).filter(Boolean)} style={style} finish={finish} ctx="editor" empty="Add books below" scale={0.85} />
      </div>
      <div className="pad editor-form">
        <label className="field">Shelf name<input id="shelf-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Weekend reads" disabled={!!existing?.system} /></label>
        <div>
          <div className="eyebrow">Shelf style</div>
          <div className="style-grid">
            {SHELF_STYLES.map((s) => (
              <button key={s.id} className={'style-btn' + (style === s.id ? ' on' : '')} aria-pressed={style === s.id} onClick={() => setStyle(s.id)}>
                <svg width="34" height="22" viewBox="0 0 30 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d={{ ledge: 'M2 15h26M5 14V4M9 14V6M13 14V3', curve: 'M12 2H8a7 7 0 0 0 0 14h20M12 2h16', stagger: 'M2 2h17v8H2zM11 10h17v8H11z', cubby: 'M2 2h26v16H2zM15 2v16' }[s.id]} /></svg>
                {s.name}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="eyebrow">Finish · {FINISHES[finish].name}</div>
          <div className="row gap">
            {(Object.keys(FINISHES) as Finish[]).map((k) => (
              <button key={k} className={'swatch' + (finish === k ? ' on' : '')} style={{ background: FINISHES[k].grad }} aria-label={FINISHES[k].name} aria-pressed={finish === k} onClick={() => setFinish(k)} />
            ))}
          </div>
        </div>
        <div>
          <div className="eyebrow">Books · {picked.length} chosen</div>
          <label className="search-input small"><Icon name="search" size={18} /><input id="shelf-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a book" aria-label="Find a book to add" /></label>
          <div className="chips wrap pick-list">
            {matches.map((b) => {
              const on = picked.includes(b.id);
              return <button key={b.id} className={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => setPicked(on ? picked.filter((x) => x !== b.id) : [...picked, b.id])}>{b.title}</button>;
            })}
          </div>
        </div>
        <button className="btn dark big" onClick={save}>{existing ? 'Save shelf' : 'Create shelf'}</button>
      </div>
    </Page>
  );
}

export function ShelfPage({ id }: { id: string }) {
  const s = useLibrary((st) => st.shelves.find((x) => x.id === id));
  const [sure, setSure] = useState(false);
  if (!s) return <Page><TopBar title="Shelf" /><p className="pad">This shelf no longer exists. <a href="#/shelves">Back to My shelves</a></p></Page>;
  const books = s.books.map((b) => bookById(b)!).filter(Boolean);
  return (
    <Page className="shelf-page">
      <TopBar right={<a className="icon-btn" href={`#/shelves/edit/${s.id}`} aria-label="Edit shelf"><Icon name="edit" /></a>} />
      <div className="pad">
        <div className="eyebrow">{FINISHES[s.finish].name} · {SHELF_STYLES.find((x) => x.id === s.style)!.name}</div>
        <h1 className="display">{s.name}</h1>
        <p className="muted">{books.length} {books.length === 1 ? 'book' : 'books'}</p>
      </div>
      <div className="pad wing-section"><Shelf books={books} style={s.style} finish={s.finish} ctx={`shelf-${s.id}`} empty="Empty for now. Tap a spine anywhere, then use the shelf button to add it here." /></div>
      {!s.system && (
        <div className="pad">
          <button className="btn link danger" onClick={() => { if (!sure) { setSure(true); return; } deleteShelf(s.id); toast('Shelf removed'); navigate('shelves', true); }}>
            <Icon name="trash" size={18} />{sure ? 'Tap again to delete this shelf' : 'Delete shelf'}
          </button>
        </div>
      )}
    </Page>
  );
}
