// Tiny hash router: #/hall, #/wing/history, #/read/moby-dick …
import { useSyncExternalStore } from 'react';

const read = () => location.hash.replace(/^#\/?/, '') || '';
let path = read();
const subs = new Set<() => void>();
addEventListener('hashchange', () => { path = read(); subs.forEach((f) => f()); });

export const useRoute = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => path);
export function navigate(to: string, replace = false) {
  const h = '#/' + to.replace(/^\/+/, '');
  if (replace) history.replaceState(null, '', h); else location.hash = h;
  if (replace) { path = read(); subs.forEach((f) => f()); }
}
export const back = (fallback = 'hall') => (history.length > 1 ? history.back() : navigate(fallback));
