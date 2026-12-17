// One place that knows whether we talk to Supabase or run in demo mode.
import type { SupabaseClient } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';

const URL_ = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const BUCKET = (import.meta.env.VITE_BOOKS_BUCKET as string | undefined) || 'books';
export const hasCloud = !!(URL_ && KEY);

let clientP: Promise<SupabaseClient> | null = null;
export function supabase(): Promise<SupabaseClient> | null {
  if (!hasCloud) return null;
  // Loaded only when a backend is configured, so demo builds stay small.
  clientP ??= import('@supabase/supabase-js').then((m) =>
    m.createClient(URL_!, KEY!, { auth: { persistSession: true, detectSessionInUrl: true, flowType: 'pkce' } }));
  return clientP;
}

/**
 * Where to download a book's text from. The 58 bundled books are in storage already; the other
 * books go through the book-file Edge Function, which fetches each from Project Gutenberg once
 * and keeps it in storage.
 */
export async function bookUrl(id: string, bundled: boolean): Promise<string> {
  const c = await supabase();
  if (!c) {
    if (bundled) return `./books/${encodeURIComponent(id)}.txt`;
    throw new Error('This book comes from the online library, which this demo is not connected to.');
  }
  if (bundled) {
    const { data, error } = await c.storage.from(BUCKET).createSignedUrl(`${id}.txt`, 3600);
    if (error || !data) throw new Error('Could not reach the library storage. Check your connection.');
    return data.signedUrl;
  }
  const { data, error } = await c.functions.invoke<{ url?: string; error?: string }>('book-file', { body: { id } });
  if (error || !data?.url) {
    const msg = (await (error as { context?: Response } | null)?.context?.json?.().catch(() => null))?.error;
    throw new Error(msg || data?.error || 'Could not get the book. Check your connection and try again.');
  }
  return data.url;
}

/* ---------------- accounts ---------------- */
export type User = { id: string; name: string; email: string; provider: string };
export type Provider = 'google' | 'apple' | 'facebook';

let user: User | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const setUser = (u: User | null) => { user = u; emit(); };
export const getUser = () => user;
export const useUser = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => user);
export const onUserChange = (f: () => void) => { subs.add(f); return () => subs.delete(f); };

const DEMO_ACCOUNTS = 'how-demo-accounts';
const DEMO_SESSION = 'how-demo-session';
const ls = {
  get<T>(k: string, d: T): T { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
};

async function digest(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function fromSupabase(u: { id: string; email?: string; user_metadata?: Record<string, unknown>; app_metadata?: Record<string, unknown> }): User {
  const m = u.user_metadata || {};
  return {
    id: u.id, email: u.email || '',
    name: String(m.reader_name || m.full_name || m.name || (u.email || 'Reader').split('@')[0]),
    provider: String(u.app_metadata?.provider || 'email'),
  };
}

export async function initAuth() {
  const c = await supabase();
  if (!c) {
    const s = ls.get<User | null>(DEMO_SESSION, null);
    if (s) setUser(s);
    return;
  }
  const { data } = await c.auth.getSession();
  if (data.session) setUser(fromSupabase(data.session.user));
  c.auth.onAuthStateChange((_e, session) => setUser(session ? fromSupabase(session.user) : null));
}

export async function signUp(name: string, email: string, password: string) {
  email = email.trim().toLowerCase();
  if (password.length < 8) throw new Error('Use at least 8 characters for your password.');
  const c = await supabase();
  if (c) {
    const { data, error } = await c.auth.signUp({ email, password, options: { data: { reader_name: name } } });
    if (error) throw new Error(error.message);
    if (!data.session) return 'Check your email to confirm your account, then log in.';
    return null;
  }
  const accounts = ls.get<Record<string, { name: string; hash: string; id: string }>>(DEMO_ACCOUNTS, {});
  if (accounts[email]) throw new Error('An account with this email already exists here. Log in instead.');
  const id = 'demo-' + crypto.randomUUID();
  accounts[email] = { name: name.trim() || email.split('@')[0], id, hash: await digest(id + password) };
  ls.set(DEMO_ACCOUNTS, accounts);
  const u = { id, name: accounts[email].name, email, provider: 'email' };
  ls.set(DEMO_SESSION, u); setUser(u);
  return null;
}

export async function signIn(email: string, password: string) {
  email = email.trim().toLowerCase();
  const c = await supabase();
  if (c) {
    const { error } = await c.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
    return;
  }
  const a = ls.get<Record<string, { name: string; hash: string; id: string }>>(DEMO_ACCOUNTS, {})[email];
  if (!a || a.hash !== (await digest(a.id + password))) throw new Error('That email and password do not match an account on this device.');
  const u = { id: a.id, name: a.name, email, provider: 'email' };
  ls.set(DEMO_SESSION, u); setUser(u);
}

export async function signInWith(p: Provider) {
  const c = await supabase();
  if (!c) throw new Error('Google, Apple and Facebook sign-in switch on once the Supabase backend is connected.');
  const { error } = await c.auth.signInWithOAuth({ provider: p, options: { redirectTo: location.origin + location.pathname } });
  if (error) throw new Error(error.message);
}

export async function resetPassword(email: string) {
  const c = await supabase();
  if (!c) throw new Error('Password reset emails need the Supabase backend.');
  const { error } = await c.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin + location.pathname });
  if (error) throw new Error(error.message);
}

export async function signOut() {
  const c = await supabase();
  if (c) await c.auth.signOut();
  try { localStorage.removeItem(DEMO_SESSION); } catch { /* ignore */ }
  setUser(null);
}
