// Reads `supabase projects api-keys --reveal --output json` on stdin and prints one key.
//   node scripts/supabase-key.mjs secret   -> the server-side key (service_role / sb_secret_…)
//   node scripts/supabase-key.mjs public   -> the key the app ships with (anon / sb_publishable_…)
// Used by .github/workflows/deploy-backend.yml. Prints nothing else, so it can be masked.
let raw = '';
for await (const c of process.stdin) raw += c;
const data = JSON.parse(raw);
const list = Array.isArray(data) ? data : data.keys || data.api_keys || [];
const want = process.argv[2];
const pick = (test) => list.find((k) => test(String(k.name || '').toLowerCase(), String(k.type || '').toLowerCase(), String(k.api_key || k.key || '')));
const k = want === 'secret'
  ? pick((n, t, v) => t === 'secret' || v.startsWith('sb_secret_')) || pick((n) => n === 'service_role')
  : pick((n, t, v) => t === 'publishable' || v.startsWith('sb_publishable_')) || pick((n) => n === 'anon');
const value = k && (k.api_key || k.key);
if (!value) { console.error(`No ${want} key found in the project's API keys.`); process.exit(1); }
process.stdout.write(value);
