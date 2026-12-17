// Uploads content/books/*.txt to the Supabase "books" bucket.
// Needs VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the environment (or .env).
// The service-role key bypasses security rules: run this only on your own machine or CI.
import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';

if (fs.existsSync('.env')) for (const l of fs.readFileSync('.env', 'utf8').split('\n')) {
  const m = l.match(/^([A-Z_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
}
const url = process.env.VITE_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const bucket = process.env.VITE_BOOKS_BUCKET || 'books';
if (!url || !key) { console.error('Set VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.'); process.exit(1); }
const sb = createClient(url, key, { auth: { persistSession: false } });
const files = fs.readdirSync('content/books').filter((f) => f.endsWith('.txt'));
let ok = 0;
for (const f of files) {
  const { error } = await sb.storage.from(bucket).upload(f, fs.readFileSync(`content/books/${f}`), { contentType: 'text/plain; charset=utf-8', upsert: true });
  if (error) console.error(`✗ ${f}: ${error.message}`); else { ok++; process.stdout.write(`✓ ${f}\n`); }
}
console.log(`${ok}/${files.length} books uploaded to "${bucket}"`);
