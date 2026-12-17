// Installed books live in IndexedDB on this device, so they open offline.
import { useSyncExternalStore } from 'react';
import { bookById } from './catalog';
import { bookUrl } from './backend';

type Meta = { id: string; bytes: number; at: number };

let dbP: Promise<IDBDatabase | null> | null = null;
function db() {
  dbP ??= new Promise<IDBDatabase | null>((res) => {
    try {
      const r = indexedDB.open('house-of-wisdom', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('text'); r.result.createObjectStore('meta', { keyPath: 'id' }); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
    } catch { res(null); }
  });
  return dbP;
}
const memText = new Map<string, string>();
function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) {
  return db().then((d) => new Promise<T | undefined>((res) => {
    if (!d) return res(undefined);
    try { const q = fn(d.transaction(store, mode).objectStore(store)); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); }
    catch { res(undefined); }
  }));
}

let installed = new Map<string, Meta>();
const subs = new Set<() => void>();
const emit = () => { installed = new Map(installed); subs.forEach((f) => f()); };
export const useInstalled = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => installed);
export const isInstalled = (id: string) => installed.has(id);

export async function initDownloads() {
  const all = (await tx<Meta[]>('meta', 'readonly', (s) => s.getAll() as IDBRequest<Meta[]>)) || [];
  installed = new Map(all.map((m) => [m.id, m]));
  emit();
  try { await navigator.storage?.persist?.(); } catch { /* not supported */ }
}

const active = new Map<string, Promise<void>>();
export function download(id: string, onProgress?: (p: number) => void, signal?: AbortSignal): Promise<void> {
  const running = active.get(id);
  if (running) return running;
  const job = (async () => {
    const book = bookById(id);
    if (book?.uploaded) throw new Error('This upload is no longer on this device.');
    const res = await fetch(await bookUrl(id, !!book?.bundled), { signal });
    if (res.status === 404) throw new Error('This book is not in the library storage yet. Try another title.');
    if (!res.ok || !res.body) throw new Error(`Download failed (${res.status}). Check your connection and try again.`);
    const total = Number(res.headers.get('content-length')) || book?.bytes || 0;
    const reader = res.body.getReader();
    const parts: Uint8Array[] = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value); got += value.length;
      if (total) onProgress?.(Math.min(0.99, got / total));
    }
    const buf = new Uint8Array(got);
    let o = 0;
    for (const p of parts) { buf.set(p, o); o += p.length; }
    const text = new TextDecoder('utf-8').decode(buf);
    memText.set(id, text);
    await tx('text', 'readwrite', (s) => s.put(text, id));
    const meta: Meta = { id, bytes: got, at: Date.now() };
    await tx('meta', 'readwrite', (s) => s.put(meta));
    installed.set(id, meta); emit();
    onProgress?.(1);
  })().finally(() => active.delete(id));
  active.set(id, job);
  return job;
}

/** Stores a text the reader brought themselves (an upload) exactly like a downloaded book. */
export async function saveLocalBook(id: string, text: string) {
  memText.set(id, text);
  await tx('text', 'readwrite', (s) => s.put(text, id));
  const meta: Meta = { id, bytes: new Blob([text]).size, at: Date.now() };
  await tx('meta', 'readwrite', (s) => s.put(meta));
  installed.set(id, meta); emit();
}

export async function readBook(id: string): Promise<string | undefined> {
  return memText.get(id) ?? (await tx<string>('text', 'readonly', (s) => s.get(id) as IDBRequest<string>));
}

export async function removeBook(id: string) {
  memText.delete(id);
  await tx('text', 'readwrite', (s) => s.delete(id));
  await tx('meta', 'readwrite', (s) => s.delete(id));
  installed.delete(id); emit();
}

export const storageUsed = (m: Map<string, Meta>) => [...m.values()].reduce((s, x) => s + x.bytes, 0);
