import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { FINISHES, spineLook, type Book, type Finish, type ShelfStyle } from '../lib/catalog';
import { useInstalled } from '../lib/downloads';
import { openBook } from './BookSheet';
import { chunkRows } from '../lib/layout';

type Look = Book & ReturnType<typeof spineLook>;

export function Spine({ b, i, ctx, installed, scale = 1 }: { b: Look; i: number; ctx: string; installed: boolean; scale?: number }) {
  return (
    <motion.button
      className="spine"
      style={{ width: b.w * scale, height: b.h * scale, background: b.bg, color: b.ink }}
      initial={{ y: 26, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 280, damping: 26, delay: Math.min(i, 24) * 0.035 }}
      whileHover={{ y: -10 }}
      whileTap={{ y: -14, scale: 0.98 }}
      onClick={() => openBook(b.id, `${ctx}-${b.id}`)}
      aria-label={`${b.title} by ${b.author}. ${installed ? 'On this device.' : 'Not downloaded yet.'}`}
      title={`${b.title} · ${b.author}`}
    >
      <span className="spine-title" style={{ fontSize: scale < 1 ? 9.5 : 10.5 }}>{b.title}</span>
      {installed && <i className="spine-dot" aria-hidden="true" />}
    </motion.button>
  );
}

function Vase() { return <div className="vase" aria-hidden="true" />; }
function Stack({ seed }: { seed: string }) {
  const c = spineLook({ id: seed } as Book);
  return (
    <div className="stack" aria-hidden="true">
      <span style={{ width: 66, background: c.cloth }} /><span style={{ width: 76, background: '#24535a' }} /><span style={{ width: 60, background: '#a88462' }} />
    </div>
  );
}

export function Shelf({ books, style, finish = 'walnut', ctx, empty = 'This shelf is empty', scale = 1 }: {
  books: Book[]; style: ShelfStyle; finish?: Finish; ctx: string; empty?: string; scale?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(350);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const installed = useInstalled();
  const f = FINISHES[finish];
  const looks: Look[] = books.map((b) => ({ ...b, ...spineLook(b), w: Math.round(spineLook(b).w * scale) }));
  const n = { i: 0 };
  const spines = (row: Look[]) => row.map((b) => <Spine key={b.id} b={b} i={n.i++} ctx={ctx} installed={installed.has(b.id)} scale={scale} />);
  const wood = { background: f.grad };
  const rowH = Math.round(178 * scale);

  let body;
  if (!looks.length) {
    body = (
      <div className="shelf-row ledge">
        <div className="shelf-books empty-note">{empty}</div>
        <div className="ledge-bar" style={wood} />
      </div>
    );
  } else if (style === 'curve') {
    const rows = chunkRows(looks, W - 108);
    body = rows.map((row, r) => {
      const left = r % 2 === 0;
      const used = row.reduce((s, b) => s + b.w + 2, 0);
      return (
        <div key={r} className="curve-row" style={{ height: rowH, marginLeft: left ? 0 : 30, marginRight: left ? 30 : 0 }}>
          <div className="curve-cap" style={{ [left ? 'left' : 'right']: 0, borderColor: f.solid, borderRadius: left ? '90px 0 0 90px' : '0 90px 90px 0', [left ? 'borderRightWidth' : 'borderLeftWidth']: 0 }} />
          <div className="curve-board top" style={{ ...wood, left: 44, right: 44 }} />
          <div className="curve-board bottom" style={{ ...wood, left: 44, right: 44 }} />
          <div className="shelf-books" style={{ left: left ? 46 : 44, right: left ? 44 : 46, justifyContent: left ? 'flex-start' : 'flex-end' }}>
            {!left && W - 108 - used > 70 && <Vase />}
            {spines(row)}
            {left && W - 108 - used > 70 && <Vase />}
          </div>
        </div>
      );
    });
  } else if (style === 'stagger') {
    const inner = Math.round(W * 0.72) - 36;
    const rows = chunkRows(looks, inner);
    body = rows.map((row, r) => {
      const left = r % 2 === 0;
      const used = row.reduce((s, b) => s + b.w + 2, 0);
      return (
        <div key={r} className="stagger-box" style={{ height: rowH, width: '72%', marginLeft: left ? 0 : '28%', marginTop: r ? -12 : 0, borderColor: f.solid }}>
          <div className="shelf-books" style={{ left: 12, right: 12, justifyContent: left ? 'flex-start' : 'flex-end' }}>
            {!left && inner - used > 90 && <Stack seed={row[0].id} />}
            {spines(row)}
            {left && inner - used > 90 && <Stack seed={row[0].id} />}
          </div>
          <div className="stagger-divider" style={{ background: f.edge, [left ? 'right' : 'left']: '-12px' }} />
        </div>
      );
    });
  } else if (style === 'cubby') {
    const cellW = Math.floor((W - 30) / 2) - 24;
    const cells = chunkRows(looks, cellW);
    if (cells.length % 2) cells.push([]);
    body = (
      <div className="cubby" style={{ background: f.solid, borderColor: f.solid }}>
        {cells.map((row, r) => (
          <div key={r} className="cubby-cell" style={{ height: rowH - 10 }}>
            <div className="shelf-books" style={{ left: 12, right: 12, justifyContent: r % 2 ? 'flex-end' : 'flex-start' }}>
              {row.length ? spines(row) : <Vase />}
            </div>
          </div>
        ))}
      </div>
    );
  } else {
    const inner = Math.round(W * 0.8) - 20;
    const rows = chunkRows(looks, inner);
    body = rows.map((row, r) => {
      const left = r % 2 === 0;
      return (
        <div key={r} className="shelf-row ledge" style={{ marginLeft: left ? 0 : '20%', marginRight: left ? '20%' : 0 }}>
          <div className="shelf-books static" style={{ justifyContent: left ? 'flex-start' : 'flex-end', height: rowH - 20 }}>{spines(row)}</div>
          <div className="ledge-bar" style={wood} />
        </div>
      );
    });
  }
  return <div ref={ref} className={`shelf shelf-${style}`}>{body}</div>;
}
