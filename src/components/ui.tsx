import { useSyncExternalStore, type ReactNode, type SVGProps } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { navigate, useRoute } from '../lib/router';

/* ---------- toast ---------- */
let msg: { text: string; at: number } | null = null;
const subs = new Set<() => void>();
let timer = 0;
export function toast(text: string) {
  msg = { text, at: Date.now() }; subs.forEach((f) => f());
  clearTimeout(timer); timer = window.setTimeout(() => { msg = null; subs.forEach((f) => f()); }, 2600);
}
export function Toast() {
  const m = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => msg);
  return (
    <div className="toast-wrap" role="status" aria-live="polite">
      <AnimatePresence>{m && <motion.div key={m.at} className="toast" initial={{ y: -16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -10, opacity: 0 }}>{m.text}</motion.div>}</AnimatePresence>
    </div>
  );
}

/* ---------- icons (stroke, 24 grid) ---------- */
const P: Record<string, string> = {
  hall: 'M4 21V11a8 8 0 0 1 16 0v10M4 21h16M10 21v-5a2 2 0 0 1 4 0v5',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.5-3.5',
  shelves: 'M4 4h4v16H4zM10 4h4v16h-4zM16.5 4.5l3.8 1-3.9 14.6-3.8-1z',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c1-4 4-6 8-6s7 2 8 6',
  back: 'M15 18l-6-6 6-6', arrow: 'M5 12h14M13 6l6 6-6 6', close: 'M6 6l12 12M18 6L6 18',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14', check: 'M5 12l5 5 9-10', plus: 'M12 5v14M5 12h14',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01', type: 'M3 19 8 5l5 14M4.8 14h6.4M14 19l3.5-9 3.5 9M15.2 16h4.6',
  mark: 'M6 3h12v18l-6-4-6 4z', trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3', filter: 'M4 6h16M7 12h10M10 18h4',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  headphones: 'M4 18v-5a8 8 0 0 1 16 0v5M4 15h3v5H4zM17 15h3v5h-3z',
  play: 'M7 4.5v15l12-7.5z', pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z',
  rewind: 'M11 7l-6 5 6 5zM19 7l-6 5 6 5z', forward: 'M13 7l6 5-6 5zM5 7l6 5-6 5z',
  sliders: 'M4 7h10M18 7h2M4 17h4M12 17h8M14 4v6M8 14v6',
  upload: 'M12 16V4M7 9l5-5 5 5M5 20h14',
  spark: 'M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z', shelfAdd: 'M4 19h16M6 15V7M10 15V5M14 9v6M18 9v6M12 9h8',
};
export function Icon({ name, size = 22, fill, ...p }: { name: keyof typeof P | string; size?: number; fill?: string } & SVGProps<SVGSVGElement>) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill || 'none'} stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
      <path d={P[name]} />
    </svg>
  );
}

export function Mark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size * 0.75} height={size} viewBox="0 0 18 24" aria-hidden="true">
      <path d="M1 23V10Q1 3 9 1q8 2 8 9v13" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M5 23v-9q0-4 4-5.5 4 1.5 4 5.5v9" fill="none" stroke="var(--brass)" strokeWidth="1.4" />
    </svg>
  );
}

/* ---------- navigation ---------- */
const TABS = [['hall', 'Hall', 'hall'], ['search', 'Search', 'search'], ['shelves', 'My shelves', 'shelves'], ['profile', 'Profile', 'user']] as const;
export function NavBar() {
  const r = useRoute().split('/')[0];
  const cur = r === 'wing' ? 'hall' : r === 'shelf' ? 'shelves' : r;
  return (
    <nav className="nav" aria-label="Main">
      {TABS.map(([id, label, icon]) => (
        <a key={id} href={`#/${id}`} aria-current={cur === id ? 'page' : undefined} className={cur === id ? 'on' : ''}>
          {cur === id && <motion.span layoutId="nav-pill" className="nav-pill" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
          <Icon name={icon} size={21} /><span>{label}</span>
        </a>
      ))}
    </nav>
  );
}

export function TopBar({ title, right, onBack }: { title?: ReactNode; right?: ReactNode; onBack?: () => void }) {
  return (
    <header className="topbar">
      <button className="icon-btn" onClick={onBack || (() => (history.length > 1 ? history.back() : navigate('hall')))} aria-label="Back"><Icon name="back" /></button>
      <div className="topbar-title">{title}</div>
      <div className="topbar-right">{right}</div>
    </header>
  );
}

export function Page({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <motion.main className={'page ' + className} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.2, 0.7, 0.2, 1] }}>
      {children}
    </motion.main>
  );
}
