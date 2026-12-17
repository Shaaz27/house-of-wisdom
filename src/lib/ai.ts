// Client for the AI reading helper.
// With the Supabase backend: the reading-helper Edge Function (Claude runs on the server).
// In a claude.ai preview without a backend: the page's built-in Claude access, same prompts.
import { cleanQuiz, singlePrompt, type HelperRequest, type QuizQuestion } from '../../supabase/functions/_shared/reading-helper';
import { hasCloud, supabase } from './backend';

export type { HelperRequest, QuizQuestion };
export class HelperError extends Error { constructor(msg: string, public needsLogin = false) { super(msg); } }

type SampleOpts = { onText?: (x: { text: string }) => void; signal?: AbortSignal; cache?: boolean };
type Sample = ((input: string, opts?: SampleOpts) => Promise<{ text: string }>) & { json: (input: string, opts?: SampleOpts) => Promise<unknown> };

let previewP: Promise<Sample | null> | null = null;
function preview(): Promise<Sample | null> {
  previewP ??= (async () => {
    const c = (window as unknown as { claude?: { use?: (n: string) => Promise<unknown> } }).claude;
    if (!c?.use) return null;
    try { return ((await c.use('sample')) as Sample | null) ?? null; } catch { return null; }
  })();
  return previewP;
}

/** Which helper this build can use, if any. */
export async function helperMode(): Promise<'cloud' | 'preview' | null> {
  // With a backend the helper needs the ANTHROPIC_API_KEY secret on the server: switch the button on
  // with VITE_READING_HELPER=on once that secret is set (docs/SUPABASE_SETUP.md).
  if (hasCloud) return import.meta.env.VITE_READING_HELPER === 'on' ? 'cloud' : null;
  return (await preview()) ? 'preview' : null;
}

async function callFunction(r: HelperRequest, signal?: AbortSignal) {
  const c = await supabase();
  const token = c ? (await c.auth.getSession()).data.session?.access_token : undefined;
  if (!token) throw new HelperError('Log in to use the reading helper.', true);
  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/reading-helper`, {
    method: 'POST', signal, body: JSON.stringify(r),
    headers: { Authorization: `Bearer ${token}`, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    const msg = await res.json().then((j) => j.error as string).catch(() => '');
    throw new HelperError(msg || `The helper is unavailable (${res.status}).`, res.status === 401);
  }
  return res;
}

function previewError(e: unknown): never {
  const code = (e as { code?: string })?.code;
  if ((e as Error)?.name === 'AbortError') throw e;
  throw new HelperError(code === 'rate_limited' ? 'The helper is busy. Try again in a minute.'
    : code === 'not_granted' ? 'The reading helper is turned off for this page.' : 'The helper could not answer. Try again.');
}

/** Streams an answer; onText receives the whole answer so far each time it grows. */
export async function askHelper(r: HelperRequest, onText: (full: string) => void, signal?: AbortSignal): Promise<string> {
  if (!hasCloud) {
    const s = await preview();
    if (!s) throw new HelperError('The reading helper needs the library backend.');
    try {
      const out = await s(singlePrompt(r), { signal, cache: false, onText: ({ text }) => text && onText(text) });
      onText(out.text);
      return out.text;
    } catch (e) { previewError(e); }
  }
  const res = await callFunction(r, signal);
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = '', full = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let cut;
    while ((cut = buf.indexOf('\n\n')) >= 0) {
      const line = buf.slice(0, cut).trim(); buf = buf.slice(cut + 2);
      if (!line.startsWith('data:')) continue;
      const ev = JSON.parse(line.slice(5)) as { t?: string; error?: string; discard?: boolean; done?: boolean };
      if (ev.t) { full += ev.t; onText(full); }
      if (ev.error) { if (ev.discard) onText(''); throw new HelperError(ev.error); }
    }
  }
  return full;
}

export async function quizHelper(r: HelperRequest, signal?: AbortSignal): Promise<QuizQuestion[]> {
  let qs: QuizQuestion[];
  if (!hasCloud) {
    const s = await preview();
    if (!s) throw new HelperError('The reading helper needs the library backend.');
    try { qs = cleanQuiz(await s.json(singlePrompt(r), { signal, cache: false })); } catch (e) { previewError(e); }
  } else {
    const res = await callFunction(r, signal);
    qs = cleanQuiz(await res.json());
  }
  if (!qs.length) throw new HelperError('No quiz came back. Try again.');
  return qs;
}
