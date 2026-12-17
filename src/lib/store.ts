// The reader's own library: shelves, progress, bookmarks and reading preferences.
// Kept per account in localStorage; synced to Supabase (one JSON document per user) when signed in.
import { useSyncExternalStore } from 'react';
import type { Finish, ShelfStyle } from './catalog';
import { getUser, onUserChange, supabase } from './backend';

export type Shelf = { id: string; name: string; style: ShelfStyle; finish: Finish; books: string[]; system?: 'fav' | 'want' | 'done'; created: number };
export type Progress = { ch: number; fr: number; pct: number; at: number };
export type Mark = { ch: number; fr: number; label: string; at: number };
export type Prefs = { theme: 'paper' | 'sepia' | 'night'; size: number; font: 'serif' | 'sans'; width: 'narrow' | 'wide'; listenRate?: number; listenVoice?: string };
export type State = { v: 1; shelves: Shelf[]; progress: Record<string, Progress>; marks: Record<string, Mark[]>; prefs: Prefs; updated: number };

const fresh = (): State => ({
  v: 1,
  shelves: [
    { id: 'fav', system: 'fav', name: 'Favourites', style: 'curve', finish: 'walnut', books: [], created: 1 },
    { id: 'want', system: 'want', name: 'Want to read', style: 'ledge', finish: 'oak', books: [], created: 2 },
    { id: 'done', system: 'done', name: 'Finished', style: 'cubby', finish: 'ebony', books: [], created: 3 },
  ],
  progress: {}, marks: {},
  prefs: { theme: 'paper', size: 19, font: 'serif', width: 'narrow' },
  updated: 0,
});

const key = () => 'how-library:' + (getUser()?.id || 'guest');
function load(): State {
  try { const s = JSON.parse(localStorage.getItem(key()) || 'null'); if (s && s.v === 1) return { ...fresh(), ...s, prefs: { ...fresh().prefs, ...s.prefs } }; } catch { /* ignore */ }
  return fresh();
}

let state = load();
const subs = new Set<() => void>();
let pushTimer = 0;
function commit(next: State, sync = true) {
  state = { ...next, updated: Date.now() };
  try { localStorage.setItem(key(), JSON.stringify(state)); } catch { /* full */ }
  subs.forEach((f) => f());
  if (sync) { clearTimeout(pushTimer); pushTimer = window.setTimeout(push, 1500); }
}
export const getState = () => state;
export function useLibrary<T>(sel: (s: State) => T): T {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => sel(state));
}

/* ---- cloud sync (last write wins) ---- */
async function push() {
  const u = getUser(); const c = await supabase();
  if (!u || !c) return;
  await c.from('library_state').upsert({ user_id: u.id, state, updated_at: new Date(state.updated).toISOString() });
}
async function pull() {
  const u = getUser(); const c = await supabase();
  if (!u || !c) return;
  const { data } = await c.from('library_state').select('state').eq('user_id', u.id).maybeSingle();
  const remote = data?.state as State | undefined;
  if (remote && remote.v === 1 && remote.updated > state.updated) commit(remote, false);
  else if (state.updated) push();
}
onUserChange(() => { state = load(); subs.forEach((f) => f()); pull(); });
export const initLibrary = () => pull();

/* ---- actions ---- */
const shelvesWith = (fn: (s: Shelf[]) => Shelf[]) => commit({ ...state, shelves: fn(state.shelves) });

export function toggleOnShelf(shelfId: string, bookId: string) {
  shelvesWith((all) => all.map((s) => s.id !== shelfId ? s : { ...s, books: s.books.includes(bookId) ? s.books.filter((b) => b !== bookId) : [...s.books, bookId] }));
}
export const isOnShelf = (s: State, shelfId: string, bookId: string) => !!s.shelves.find((x) => x.id === shelfId)?.books.includes(bookId);

export function createShelf(p: Omit<Shelf, 'id' | 'created'>) {
  const s: Shelf = { ...p, id: 's' + Date.now().toString(36), created: Date.now() };
  shelvesWith((all) => [...all, s]);
  return s.id;
}
export const updateShelf = (id: string, p: Partial<Shelf>) => shelvesWith((all) => all.map((s) => (s.id === id ? { ...s, ...p } : s)));
export const deleteShelf = (id: string) => shelvesWith((all) => all.filter((s) => s.id !== id || !!s.system));

export function setProgress(bookId: string, p: Omit<Progress, 'at'>) {
  const was = state.progress[bookId];
  if (was && was.ch === p.ch && Math.abs(was.fr - p.fr) < 0.01) return;
  let shelves = state.shelves;
  if (p.pct >= 0.995) shelves = shelves.map((s) => (s.system === 'done' && !s.books.includes(bookId) ? { ...s, books: [...s.books, bookId] } : s.system === 'want' ? { ...s, books: s.books.filter((b) => b !== bookId) } : s));
  commit({ ...state, shelves, progress: { ...state.progress, [bookId]: { ...p, at: Date.now() } } });
}
export function lastRead(s: State) {
  return Object.entries(s.progress).filter(([, p]) => p.pct < 0.995).sort((a, b) => b[1].at - a[1].at)[0];
}

export function addMark(bookId: string, m: Omit<Mark, 'at'>) {
  const list = [...(state.marks[bookId] || []), { ...m, at: Date.now() }].sort((a, b) => a.ch - b.ch || a.fr - b.fr);
  commit({ ...state, marks: { ...state.marks, [bookId]: list } });
}
export function removeMark(bookId: string, at: number) {
  commit({ ...state, marks: { ...state.marks, [bookId]: (state.marks[bookId] || []).filter((m) => m.at !== at) } });
}
export const setPrefs = (p: Partial<Prefs>) => commit({ ...state, prefs: { ...state.prefs, ...p } });
