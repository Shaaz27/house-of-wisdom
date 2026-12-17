// Books the reader uploads (EPUB or plain text). They are read and stored on this device only:
// the text goes into the same IndexedDB store as downloaded books, the details into localStorage.
import { useSyncExternalStore } from 'react';
import { setUploads, uploadedBooks, type Book } from './catalog';
import { removeBook, saveLocalBook } from './downloads';

const KEY = 'how-uploads';
const MAX_BYTES = 60 * 1024 * 1024;
/** Chapter lines written into an upload's text, found again by the reader with this rule. */
export const UPLOAD_RULE = '^§ .+$';

const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
export const useUploads = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, uploadedBooks);

function save(list: Book[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* storage full or blocked */ }
  setUploads(list); emit();
}
export function initUploads() {
  try { setUploads(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch { setUploads([]); }
}

type Parsed = { title: string; author: string; text: string };

async function parseEpub(file: File): Promise<Parsed> {
  const { default: JSZip } = await import('jszip');
  let zip;
  try { zip = await JSZip.loadAsync(file); } catch { throw new Error('This file is not a readable EPUB.'); }
  const dp = new DOMParser();
  const container = await zip.file('META-INF/container.xml')?.async('text');
  if (!container) throw new Error('This EPUB is missing its table of contents.');
  if (zip.file('META-INF/encryption.xml') && /EncryptedData/.test(await zip.file('META-INF/encryption.xml')!.async('text'))) {
    throw new Error('This EPUB is copy-protected (DRM), so it cannot be opened here.');
  }
  const opfPath = dp.parseFromString(container, 'application/xml').getElementsByTagName('rootfile')[0]?.getAttribute('full-path') || '';
  const opfText = await zip.file(opfPath)?.async('text');
  if (!opfText) throw new Error('This EPUB is missing its package file.');
  const opf = dp.parseFromString(opfText, 'application/xml');
  const meta = (n: string) => opf.getElementsByTagNameNS('*', n)[0]?.textContent?.trim() || '';
  const base = opfPath.includes('/') ? opfPath.replace(/[^/]*$/, '') : '';
  const norm = (p: string) => { const o: string[] = []; for (const x of p.split('/')) { if (x === '..') o.pop(); else if (x && x !== '.') o.push(x); } return o.join('/'); };
  const manifest = new Map([...opf.getElementsByTagNameNS('*', 'item')].map((i) => [i.getAttribute('id'), i.getAttribute('href') || '']));
  const out: string[] = [];
  let n = 0;
  for (const ref of opf.getElementsByTagNameNS('*', 'itemref')) {
    const href = manifest.get(ref.getAttribute('idref'));
    const f = href && zip.file(norm(base + decodeURIComponent(href.split('#')[0])));
    if (!f) continue;
    const doc = dp.parseFromString(await f.async('text'), 'text/html');
    const blocks: string[] = [];
    let title = '';
    for (const el of doc.body ? doc.body.querySelectorAll('h1,h2,h3,h4,p,li,blockquote,pre,div') : []) {
      if (el.querySelector('p,li,blockquote,h1,h2,h3,h4,div,pre')) continue; // only innermost blocks
      const t = (el.tagName === 'PRE' ? el.textContent || '' : (el.textContent || '').replace(/\s+/g, ' ')).trim();
      if (!t) continue;
      if (/^H[1-4]$/.test(el.tagName) && !title && !blocks.length) { title = t; continue; }
      blocks.push(t.replace(/^§/, '§\u200b'));
    }
    if (!blocks.length) continue;
    n++;
    out.push(`§ ${(title || doc.title || `Section ${n}`).replace(/\s+/g, ' ').slice(0, 120)}`, '', blocks.join('\n\n'), '');
  }
  if (!out.length) throw new Error('No readable text was found in this EPUB.');
  return { title: meta('title') || file.name.replace(/\.epub$/i, ''), author: meta('creator') || 'Unknown author', text: out.join('\n') };
}

async function parseTxt(file: File): Promise<Parsed> {
  const buf = new Uint8Array(await file.arrayBuffer());
  let text: string;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { text = new TextDecoder('windows-1252').decode(buf); }
  const head = text.slice(0, 3000);
  const t = head.match(/^\s*Title:\s*(.+)$/m)?.[1];
  const a = head.match(/^\s*Author:\s*(.+)$/m)?.[1];
  return { title: (t || file.name.replace(/\.txt$/i, '').replace(/[-_]+/g, ' ')).trim().slice(0, 160), author: (a || 'Unknown author').trim().slice(0, 120), text };
}

/** Reads one file and adds it to the reader's uploads. Returns the new book. */
export async function addUpload(file: File): Promise<Book> {
  if (file.size > MAX_BYTES) throw new Error('That file is too large (over 60 MB).');
  const epub = /\.epub$/i.test(file.name) || file.type === 'application/epub+zip';
  const txt = /\.txt$/i.test(file.name) || file.type.startsWith('text/');
  if (!epub && !txt) throw new Error('Only EPUB and TXT files can be added.');
  const p = epub ? await parseEpub(file) : await parseTxt(file);
  const id = 'up-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  await saveLocalBook(id, p.text);
  const book: Book = {
    id, title: p.title, author: p.author, year: null, wing: 'uploads', blurb: `Uploaded from ${file.name}.`,
    words: p.text.split(/\s+/).length, bytes: new Blob([p.text]).size, uploaded: true, ...(epub ? { rule: UPLOAD_RULE } : {}),
  };
  save([book, ...uploadedBooks()]);
  return book;
}

export async function removeUpload(id: string) {
  await removeBook(id);
  save(uploadedBooks().filter((b) => b.id !== id));
}
