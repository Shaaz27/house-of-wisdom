// Read-aloud: the browser's speech voices on the web, Android/iOS system voices in the app.
import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

export type Voice = { id: string; name: string; lang: string; native?: number };

const native = Capacitor.isNativePlatform();
const web = typeof window !== 'undefined' && 'speechSynthesis' in window;
export const canSpeak = native || web;

let webVoices: SpeechSynthesisVoice[] = [];
function loadWebVoices(): Promise<SpeechSynthesisVoice[]> {
  return new Promise((res) => {
    const now = speechSynthesis.getVoices();
    if (now.length) { webVoices = now; return res(now); }
    const t = setTimeout(() => res(webVoices = speechSynthesis.getVoices()), 1500);
    speechSynthesis.addEventListener('voiceschanged', () => { clearTimeout(t); res(webVoices = speechSynthesis.getVoices()); }, { once: true });
  });
}

/** English voices first, then the rest; the system default first among equals. */
export async function listVoices(): Promise<Voice[]> {
  let all: Voice[] = [];
  if (native) {
    try {
      const { voices } = await TextToSpeech.getSupportedVoices();
      all = voices.map((v, i) => ({ id: v.voiceURI || `${v.name}-${i}`, name: v.name, lang: v.lang, native: i }));
    } catch { all = []; }
  } else if (web) {
    all = (await loadWebVoices()).map((v) => ({ id: v.voiceURI, name: v.name, lang: v.lang }));
  }
  const en = (v: Voice) => (v.lang || '').toLowerCase().startsWith('en');
  return [...all.filter(en), ...all.filter((v) => !en(v))];
}

/** Speaks one piece of text. Resolves when it has been spoken, or when stop() cut it short. */
export function speakPiece(text: string, rate: number, voice?: Voice): Promise<void> {
  if (native) {
    return TextToSpeech.speak({ text, rate, lang: voice?.lang || 'en-US', voice: voice?.native, category: 'playback' }).catch(() => undefined);
  }
  return new Promise((res) => {
    const u = new SpeechSynthesisUtterance(text);
    u.rate = rate;
    const v = voice && webVoices.find((x) => x.voiceURI === voice.id);
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US';
    u.onend = () => res();
    u.onerror = () => res();
    speechSynthesis.speak(u);
  });
}

export function stopSpeaking() {
  if (native) TextToSpeech.stop().catch(() => undefined);
  else if (web) speechSynthesis.cancel();
}

/**
 * Splits a paragraph into pieces of at most ~220 characters at sentence (then clause) ends.
 * Browsers stop long utterances part-way, and short pieces let pause and resume land exactly.
 */
export function pieces(text: string, max = 220): string[] {
  const clean = text.replace(/\s+/g, ' ').replace(/[_*]/g, '').trim();
  if (!clean) return [];
  const sentences = clean.match(/[^.!?;:]+[.!?;:]+["'’”)\]]*\s*|[^.!?;:]+$/g) || [clean];
  const out: string[] = [];
  let cur = '';
  const push = (s: string) => {
    if ((cur + s).length <= max) { cur += s; return; }
    if (cur.trim()) out.push(cur.trim());
    cur = '';
    if (s.length <= max) { cur = s; return; }
    // A very long sentence: break at commas, then at spaces.
    for (const part of s.split(/(?<=,)\s+/)) {
      if ((cur + ' ' + part).length <= max) { cur = cur ? `${cur} ${part}` : part; continue; }
      if (cur.trim()) out.push(cur.trim());
      cur = '';
      let rest = part;
      while (rest.length > max) {
        const cut = rest.lastIndexOf(' ', max);
        out.push(rest.slice(0, cut > 40 ? cut : max).trim());
        rest = rest.slice(cut > 40 ? cut : max);
      }
      cur = rest;
    }
  };
  sentences.forEach(push);
  if (cur.trim()) out.push(cur.trim());
  return out;
}
