// Supabase Edge Function: the AI reading helper.
// POST a HelperRequest (see ../_shared/reading-helper.ts) with the reader's Supabase session token.
// Text tasks stream back as Server-Sent Events: `data: {"t":"…"}` chunks, then `data: {"done":true}`.
// The quiz returns JSON: {"questions":[…]}.
//
// Secrets (supabase secrets set …): ANTHROPIC_API_KEY. Optional: HELPER_DAILY_LIMIT (default 60).
import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';
import { HELPER_MODEL, QUIZ_SCHEMA, SYSTEM, bookBlock, cleanQuiz, invalid, taskText, type HelperRequest } from '../_shared/reading-helper.ts';

const anthropic = new Anthropic(); // reads ANTHROPIC_API_KEY
const DAILY_LIMIT = Number(Deno.env.get('HELPER_DAILY_LIMIT') || 60);
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

function params(r: HelperRequest): Anthropic.Beta.Messages.MessageCreateParamsNonStreaming {
  return {
    model: HELPER_MODEL,
    max_tokens: r.task === 'quiz' ? 4000 : 2000,
    // Opus 5.5 always thinks adaptively; effort sets how much. Quick lookups stay fast.
    output_config: { effort: r.task === 'define' || r.task === 'explain' ? 'low' : 'medium' },
    system: [{ type: 'text', text: SYSTEM }],
    messages: [{
      role: 'user',
      content: [
        // The book text is the large, repeated part: cache it. The task follows the breakpoint.
        { type: 'text', text: bookBlock(r), cache_control: { type: 'ephemeral' } },
        { type: 'text', text: taskText(r) },
      ],
    }],
    // If a safety classifier declines, re-run on Anthropic's recommended fallback model.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
  };
}

function apiError(e: unknown) {
  if (e instanceof Anthropic.RateLimitError) return json(429, { error: 'The helper is busy. Try again in a minute.' });
  if (e instanceof Anthropic.BadRequestError) return json(400, { error: 'The helper could not read that request.' });
  if (e instanceof Anthropic.AuthenticationError) return json(500, { error: 'The helper is not set up on the server.' });
  if (e instanceof Anthropic.APIError) return json(502, { error: `The helper is unavailable (${e.status ?? 'network'}).` });
  return json(500, { error: 'Something went wrong.' });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'Use POST.' });

  // Signed-in readers only: the helper costs money per request.
  const url = Deno.env.get('SUPABASE_URL'), anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!url || !anonKey) return json(500, { error: 'The helper is not set up on the server.' });
  const supa = createClient(url, anonKey, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: { user } } = await supa.auth.getUser();
  if (!user) return json(401, { error: 'Log in to use the reading helper.' });

  let body: unknown;
  try { body = await req.json(); } catch { return json(400, { error: 'Request body must be JSON.' }); }
  const bad = invalid(body);
  if (bad) return json(400, { error: bad });
  const r = body as HelperRequest;

  const { data: used, error: limitError } = await supa.rpc('use_reading_helper', { daily_limit: DAILY_LIMIT });
  if (limitError) return json(500, { error: 'Could not check your daily limit.' });
  if (used === false) return json(429, { error: `You have used the helper ${DAILY_LIMIT} times today. It resets at midnight UTC.` });

  if (r.task === 'quiz') {
    try {
      const msg = await anthropic.beta.messages.create({
        ...params(r),
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: QUIZ_SCHEMA } },
      });
      if (msg.stop_reason === 'refusal') return json(422, { error: 'The helper declined to write a quiz for this passage.' });
      const text = msg.content.find((b) => b.type === 'text');
      if (!text || text.type !== 'text') return json(502, { error: 'No quiz came back.' });
      const questions = cleanQuiz(JSON.parse(text.text));
      return questions.length ? json(200, { questions }) : json(502, { error: 'No usable questions came back.' });
    } catch (e) { return apiError(e); }
  }

  const enc = new TextEncoder();
  const send = (c: ReadableStreamDefaultController, v: unknown) => c.enqueue(enc.encode(`data: ${JSON.stringify(v)}\n\n`));
  let stream: ReturnType<typeof anthropic.beta.messages.stream>;
  try { stream = anthropic.beta.messages.stream(params(r)); } catch (e) { return apiError(e); }

  const body$ = new ReadableStream({
    async start(c) {
      try {
        for await (const ev of stream) {
          if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') send(c, { t: ev.delta.text });
        }
        const final = await stream.finalMessage();
        // A refusal can arrive after some text: tell the app to discard what it showed.
        if (final.stop_reason === 'refusal') send(c, { error: 'The helper declined to answer this one.', discard: true });
        send(c, { done: true });
      } catch (e) {
        const msg = e instanceof Anthropic.RateLimitError ? 'The helper is busy. Try again in a minute.' : 'The answer was cut off. Try again.';
        send(c, { error: msg });
      } finally { c.close(); }
    },
    cancel() { stream.abort(); },
  });
  return new Response(body$, { headers: { ...CORS, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' } });
});
