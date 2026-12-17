// Supabase Edge Function: delivers a library book's text.
// POST {"id":"pg1342"} -> {"url": "<signed URL, valid 1 hour>"}
// The first request for a book fetches it from Project Gutenberg once, cleans it and stores it in
// the private "books" bucket; every later request is served from storage.
import { createClient } from '@supabase/supabase-js';
import { cleanGutenberg } from '../_shared/gutenberg.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const url = Deno.env.get('SUPABASE_URL'), key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const admin = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
const BUCKET = 'books';

async function signed(path: string) {
  const { data, error } = await admin!.storage.from(BUCKET).createSignedUrl(path, 3600);
  return error ? null : data.signedUrl;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'Use POST.' });
  if (!admin) return json(500, { error: 'The library is not set up on the server.' });

  let id = '';
  try { id = String((await req.json()).id || ''); } catch { return json(400, { error: 'Request body must be JSON.' }); }
  // Only books in the catalog can be fetched, so this cannot be used to mirror Gutenberg.
  if (!/^[a-z0-9-]{1,60}$/.test(id)) return json(400, { error: 'Unknown book.' });
  const { data: book } = await admin.from('books').select('id, gutenberg_id').eq('id', id).maybeSingle();
  if (!book) return json(404, { error: 'That book is not in the library.' });

  const path = `${id}.txt`;
  const ready = await signed(path);
  if (ready) return json(200, { url: ready });
  if (!book.gutenberg_id) return json(404, { error: 'This book is not in the library storage yet.' });

  const src = `https://www.gutenberg.org/cache/epub/${book.gutenberg_id}/pg${book.gutenberg_id}.txt`;
  const res = await fetch(src, { headers: { 'User-Agent': 'HouseOfWisdom/1.0 (e-reader; one cached copy per book)' } });
  if (!res.ok) return json(502, { error: `Project Gutenberg did not send the book (${res.status}). Try again later.` });
  const text = cleanGutenberg(await res.text());
  if (text.length < 1000) return json(502, { error: 'The book came back empty. Try again later.' });

  const { error } = await admin.storage.from(BUCKET).upload(path, new Blob([text], { type: 'text/plain; charset=utf-8' }), { upsert: true, contentType: 'text/plain; charset=utf-8' });
  if (error) return json(500, { error: 'Could not save the book.' });
  const fresh = await signed(path);
  return fresh ? json(200, { url: fresh }) : json(500, { error: 'Could not prepare the download.' });
});
