import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import type { Block } from '../lib/text';
import { listVoices, pieces, speakPiece, stopSpeaking, type Voice } from '../lib/speech';
import { setPrefs, useLibrary } from '../lib/store';
import { Icon } from './ui';

const RATES = [0.8, 1, 1.15, 1.3, 1.5, 1.75, 2];
const SLEEP = [['off', 'Off'], ['15', '15 min'], ['30', '30 min'], ['60', '1 hour'], ['chapter', 'End of chapter']] as const;
type Sleep = (typeof SLEEP)[number][0];

/**
 * Reads the current section aloud, paragraph by paragraph.
 * `chapterKey` changes when the section changes; `startAt` is the paragraph to start from.
 * The reader highlights `onParagraph(i)` and moves on when `onChapterEnd()` returns true.
 */
export function ListenBar({ title, author, chapterKey, blocks, startAt, onParagraph, onChapterEnd, onClose }: {
  title: string; author: string; chapterKey: number; blocks: Block[]; startAt: () => number;
  onParagraph: (i: number | null) => void; onChapterEnd: () => boolean; onClose: () => void;
}) {
  const rate = useLibrary((s) => s.prefs.listenRate ?? 1);
  const voiceId = useLibrary((s) => s.prefs.listenVoice ?? '');
  const [voices, setVoices] = useState<Voice[]>([]);
  const [playing, setPlaying] = useState(false);
  const [para, setPara] = useState<number | null>(null);
  const [more, setMore] = useState(false);
  const [sleep, setSleep] = useState<Sleep>('off');
  const sleepAt = useRef(0);
  const run = useRef(0);               // bumps to cancel a running read
  const pos = useRef({ p: 0, k: 0 });  // paragraph and piece to resume from
  const keepGoing = useRef(false);     // continue into the next section after it loads
  const live = useRef({ blocks, rate, voiceId, voices, sleep });
  live.current = { blocks, rate, voiceId, voices, sleep };

  useEffect(() => { listVoices().then(setVoices); }, []);
  useEffect(() => () => { run.current++; stopSpeaking(); onParagraph(null); }, []);

  async function play(from: { p: number; k: number }) {
    const token = ++run.current;
    stopSpeaking();
    setPlaying(true);
    const B = live.current.blocks;
    for (let p = from.p; p < B.length; p++) {
      setPara(p); onParagraph(p);
      const parts = pieces(B[p].t);
      for (let k = p === from.p ? from.k : 0; k < parts.length; k++) {
        pos.current = { p, k };
        if (sleepAt.current && Date.now() > sleepAt.current) { sleepAt.current = 0; setSleep('off'); return pause(); }
        const v = live.current.voices.find((x) => x.id === live.current.voiceId);
        await speakPiece(parts[k], live.current.rate, v);
        if (token !== run.current) return; // paused, skipped or closed
      }
    }
    if (token !== run.current) return;
    pos.current = { p: 0, k: 0 };
    if (live.current.sleep === 'chapter') { setSleep('off'); return pause(); }
    keepGoing.current = true;
    if (!onChapterEnd()) { keepGoing.current = false; setPlaying(false); setPara(null); onParagraph(null); }
  }
  function pause() { run.current++; stopSpeaking(); setPlaying(false); }
  function toggle() { if (playing) pause(); else play(para === null ? { p: startAt(), k: 0 } : pos.current); }
  function skip(d: number) {
    const p = Math.max(0, Math.min(blocks.length - 1, (para ?? startAt()) + d));
    pos.current = { p, k: 0 };
    if (playing) play(pos.current); else { setPara(p); onParagraph(p); }
  }

  // A new section: keep reading if we got here by finishing the last one.
  useEffect(() => {
    if (keepGoing.current) { keepGoing.current = false; play({ p: 0, k: 0 }); }
    else if (para !== null) { pause(); setPara(null); onParagraph(null); }
  }, [chapterKey]);
  // Speed or voice changed mid-sentence: restart the current piece with it.
  useEffect(() => { if (playing) play(pos.current); }, [rate, voiceId]);

  useEffect(() => {
    const ms = navigator.mediaSession;
    if (!ms) return;
    try {
      ms.metadata = new MediaMetadata({ title, artist: author, album: 'House of Wisdom' });
      ms.setActionHandler('play', () => toggle());
      ms.setActionHandler('pause', () => pause());
      ms.setActionHandler('previoustrack', () => skip(-1));
      ms.setActionHandler('nexttrack', () => skip(1));
      ms.playbackState = playing ? 'playing' : 'paused';
    } catch { /* not supported */ }
  });

  function chooseSleep(s: Sleep) {
    setSleep(s);
    sleepAt.current = s === 'off' || s === 'chapter' ? 0 : Date.now() + Number(s) * 60000;
  }
  const nextRate = () => setPrefs({ listenRate: RATES[(RATES.indexOf(rate) + 1) % RATES.length] ?? 1 });

  return (
    <motion.div className="listen" role="region" aria-label="Listen" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}>
      <div className="listen-row">
        <button className="icon-btn" onClick={() => skip(-1)} aria-label="Previous paragraph"><Icon name="rewind" /></button>
        <button className="listen-play" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>
          <Icon name={playing ? 'pause' : 'play'} fill="currentColor" size={22} />
        </button>
        <button className="icon-btn" onClick={() => skip(1)} aria-label="Next paragraph"><Icon name="forward" /></button>
        <button className="listen-rate" onClick={nextRate} aria-label={`Speed ${rate} times, change`}>{rate}×</button>
        <button className={'icon-btn' + (more ? ' marked' : '')} onClick={() => setMore(!more)} aria-label="Voice and sleep timer" aria-expanded={more}><Icon name="sliders" /></button>
        <button className="icon-btn" onClick={() => { pause(); onClose(); }} aria-label="Stop listening"><Icon name="close" /></button>
      </div>
      {sleep !== 'off' && <div className="listen-note">Sleep timer: {sleep === 'chapter' ? 'stops at the end of this section' : `${sleep} min`}</div>}
      {more && (
        <div className="listen-more">
          <label>Voice
            <select id="listen-voice" value={voiceId} onChange={(e) => setPrefs({ listenVoice: e.target.value })}>
              <option value="">System default</option>
              {voices.map((v) => <option key={v.id} value={v.id}>{v.name}{v.lang ? ` (${v.lang})` : ''}</option>)}
            </select>
          </label>
          <label>Sleep timer
            <select id="listen-sleep" value={sleep} onChange={(e) => chooseSleep(e.target.value as Sleep)}>
              {SLEEP.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
        </div>
      )}
    </motion.div>
  );
}
