import { useState, type FormEvent } from 'react';
import { hasCloud, resetPassword, signIn, signInWith, signUp, type Provider } from '../lib/backend';
import { navigate } from '../lib/router';
import { Icon, Page, toast } from '../components/ui';

const GOOGLE = (
  <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.8 6.1C12.3 13.6 17.6 9.5 24 9.5z" /><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 2.9-2.2 5.4-4.7 7.1l7.6 5.9c4.4-4.1 6.9-10.1 6.9-17.5z" /><path fill="#FBBC05" d="M10.4 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6.1C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.8l7.8-6.1z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.4 0-11.7-4.1-13.6-9.8l-7.8 6.1C6.6 42.6 14.6 48 24 48z" /></svg>
);
const APPLE = <svg width="18" height="20" viewBox="0 0 17 20" aria-hidden="true"><path fill="currentColor" d="M14.1 10.6c0-2.4 2-3.6 2.1-3.6-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8C4.2 5.2 2.7 6.2 1.8 7.7c-1.8 3.1-.5 7.7 1.3 10.2.8 1.2 1.8 2.6 3.1 2.5 1.2 0 1.7-.8 3.2-.8s1.9.8 3.2.8c1.3 0 2.2-1.2 3-2.5.9-1.4 1.3-2.7 1.3-2.8 0 0-2.7-1-2.8-4.5zM11.7 3.4c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1 .1 2.1-.6 2.8-1.4z" /></svg>;
const FACEBOOK = <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M24 12a12 12 0 1 0-13.9 11.9v-8.4H7.1V12h3V9.4c0-3 1.8-4.7 4.5-4.7 1.3 0 2.7.2 2.7.2v3h-1.5c-1.5 0-2 .9-2 1.9V12h3.4l-.5 3.5h-2.9v8.4A12 12 0 0 0 24 12z" /></svg>;

function strength(p: string) {
  if (!p) return 0;
  let n = 0;
  if (p.length >= 8) n++;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) n++;
  if (/\d/.test(p)) n++;
  if (/[^A-Za-z0-9]/.test(p) || p.length >= 14) n++;
  return Math.max(1, n);
}

export function Auth({ mode }: { mode: 'login' | 'signup' }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const signup = mode === 'signup';
  const st = strength(pw);

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(''); setInfo('');
    if (signup && !agree) { setErr('Please accept the Terms and Privacy Policy.'); return; }
    setBusy(true);
    try {
      if (signup) {
        const note = await signUp(name, email, pw);
        if (note) { setInfo(note); return; }
        toast(`Welcome, ${name || 'reader'}`);
      } else { await signIn(email, pw); toast('Welcome back'); }
      navigate('hall', true);
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  }
  async function social(p: Provider) {
    setErr('');
    try { await signInWith(p); } catch (x) { setErr((x as Error).message); }
  }
  async function forgot() {
    setErr(''); setInfo('');
    if (!email) { setErr('Type your email first, then tap Forgot password.'); return; }
    try { await resetPassword(email); setInfo('We sent you a link to reset your password.'); } catch (x) { setErr((x as Error).message); }
  }

  const socials = (
    <div className="socials">
      <button type="button" className="btn social" onClick={() => social('google')}>{GOOGLE}Google</button>
      <button type="button" className="btn social apple" onClick={() => social('apple')}>{APPLE}Apple</button>
      <button type="button" className="btn social facebook" onClick={() => social('facebook')}>{FACEBOOK}Facebook</button>
    </div>
  );

  return (
    <Page className="auth">
      <div className="auth-hero" aria-hidden="true">
        <a href="#/" className="icon-btn light" aria-label="Back to the gate"><Icon name="back" /></a>
        <svg viewBox="0 0 200 150" className="auth-arch"><path d="M40 150V84Q40 34 100 14q60 20 60 70v66" fill="none" stroke="#c9a36a" strokeWidth="1.2" /><path d="M56 150V88q0-40 44-58 44 18 44 58v62" fill="rgba(233,196,140,.18)" /></svg>
      </div>
      <form className="auth-body" onSubmit={submit} noValidate>
        <div>
          <h1>{signup ? 'Get your library card' : 'Welcome back'}</h1>
          <p className="muted">{signup ? 'Free. Your installed books, shelves and progress follow you to every device.' : 'Log in to see your shelves and pick up where you left off.'}</p>
        </div>
        {signup && <>{socials}<div className="divider"><span>or sign up with email</span></div></>}
        {signup && (
          <label className="field">Reader name<input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="How we greet you" autoComplete="nickname" /></label>
        )}
        <label className="field">Email<input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required /></label>
        <label className="field">Password
          <span className="pw">
            <input id="password" type={show ? 'text' : 'password'} value={pw} onChange={(e) => setPw(e.target.value)} placeholder={signup ? 'At least 8 characters' : 'Your password'} autoComplete={signup ? 'new-password' : 'current-password'} required />
            <button type="button" className="btn link" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
          </span>
        </label>
        {signup && (
          <div className="strength" aria-label={`Password strength: ${['', 'weak', 'fair', 'good', 'strong'][st]}`}>
            {[0, 1, 2, 3].map((i) => <i key={i} className={i < st ? `on s${st}` : ''} />)}
            <span>{['', 'Weak', 'Fair', 'Good', 'Strong'][st]}</span>
          </div>
        )}
        {signup ? (
          <label className="check"><input id="agree" type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />I agree to the Terms and Privacy Policy</label>
        ) : (
          <div className="row between"><span /><button type="button" className="btn link" onClick={forgot}>Forgot password?</button></div>
        )}
        {err && <p className="error" role="alert">{err}</p>}
        {info && <p className="ok-line" role="status">{info}</p>}
        <button className="btn dark big" disabled={busy}>{busy ? 'One moment…' : signup ? 'Create account' : 'Log in'}</button>
        {!signup && <><div className="divider"><span>or continue with</span></div>{socials}</>}
        {!hasCloud && <p className="muted small center">Demo mode: accounts are kept on this device until the Supabase backend is connected.</p>}
        <p className="center muted">{signup ? 'Already a member? ' : 'New to the House of Wisdom? '}<a href={signup ? '#/login' : '#/signup'} className="strong">{signup ? 'Log in' : 'Create an account'}</a></p>
      </form>
    </Page>
  );
}
