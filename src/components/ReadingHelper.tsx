import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { askHelper, quizHelper, HelperError, type HelperRequest, type QuizQuestion } from '../lib/ai';
import { Icon } from './ui';

/** **bold** and paragraphs, rendered as elements (never as HTML). */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/\n{2,}/).map((p, i) => (
        <p key={i}>{p.split(/\*\*(.+?)\*\*/g).map((part, j) => (j % 2 ? <b key={j}>{part}</b> : <Fragment key={j}>{part}</Fragment>))}</p>
      ))}
    </>
  );
}

type Turn = { id: number; label: string; quote?: string; answer?: string; quiz?: QuizQuestion[]; error?: string; login?: boolean; busy?: boolean };
export type HelperAsk = { task: HelperRequest['task']; selection?: string; question?: string; key: number };

function Quiz({ qs }: { qs: QuizQuestion[] }) {
  const [picked, setPicked] = useState<Record<number, number>>({});
  return (
    <div className="quiz">
      {qs.map((q, i) => {
        const p = picked[i];
        return (
          <div key={i} className="quiz-q">
            <p className="quiz-text">{i + 1}. {q.question}</p>
            {q.options.map((o, j) => (
              <button key={j} disabled={p !== undefined} onClick={() => setPicked({ ...picked, [i]: j })}
                className={'quiz-opt' + (p !== undefined && j === q.answer ? ' right' : '') + (p === j && j !== q.answer ? ' wrong' : '')}>{o}</button>
            ))}
            {p !== undefined && <p className="quiz-why">{p === q.answer ? 'Correct. ' : 'Not quite. '}{q.why}</p>}
          </div>
        );
      })}
    </div>
  );
}

/**
 * The reading helper panel. `base` builds the request for the reader's current place;
 * `incoming` is a request started elsewhere (the selection toolbar).
 */
export function ReadingHelper({ base, incoming, onClose }: { base: () => Omit<HelperRequest, 'task'>; incoming: HelperAsk | null; onClose: () => void }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [q, setQ] = useState('');
  const [quote, setQuote] = useState('');
  const ctl = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const seen = useRef(0);
  const n = useRef(0);

  const patch = (id: number, p: Partial<Turn>) => setTurns((t) => t.map((x) => (x.id === id ? { ...x, ...p } : x)));
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight, behavior: 'smooth' }); }, [turns]);
  useEffect(() => () => ctl.current?.abort(), []);

  async function run(task: HelperRequest['task'], label: string, extra: { selection?: string; question?: string } = {}) {
    ctl.current?.abort();
    const c = (ctl.current = new AbortController());
    const id = ++n.current;
    setTurns((t) => [...t, { id, label, quote: extra.selection, busy: true }]);
    const history = turns.filter((t) => t.answer && t.label && !t.quiz).slice(-4).map((t) => ({ q: t.label, a: t.answer! }));
    const req: HelperRequest = { ...base(), task, ...extra, ...(task === 'ask' ? { history } : {}) };
    try {
      if (task === 'quiz') patch(id, { quiz: await quizHelper(req, c.signal), busy: false });
      else { await askHelper(req, (full) => patch(id, { answer: full }), c.signal); patch(id, { busy: false }); }
    } catch (e) {
      if ((e as Error).name === 'AbortError') { patch(id, { busy: false, error: 'Stopped.' }); return; }
      patch(id, { busy: false, error: (e as Error).message, login: e instanceof HelperError && e.needsLogin });
    }
  }

  useEffect(() => {
    if (!incoming || incoming.key === seen.current) return;
    seen.current = incoming.key;
    if (incoming.task === 'ask') { setQuote(incoming.selection || ''); return; }
    run(incoming.task, incoming.task === 'define' ? 'Define' : 'Explain', { selection: incoming.selection });
  }, [incoming]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const text = q.trim(); if (!text) return;
    setQ(''); const sel = quote; setQuote('');
    run('ask', text, { question: text, selection: sel || undefined });
  }

  const chips: [HelperRequest['task'], string][] = [['summary', 'Summarize so far'], ['recap', 'Recap the story'], ['quiz', 'Quiz me']];
  return (
    <motion.section className="helper" role="dialog" aria-label="Reading helper"
      initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} transition={{ type: 'spring', stiffness: 320, damping: 32 }}>
      <header className="helper-head">
        <span className="helper-mark" aria-hidden="true"><Icon name="spark" size={18} /></span>
        <div className="grow"><b>Reading helper</b><span>No spoilers past your place</span></div>
        <button className="icon-btn" onClick={onClose} aria-label="Close helper"><Icon name="close" size={18} /></button>
      </header>
      <div className="helper-chips">{chips.map(([t, l]) => <button key={t} className="chip" onClick={() => run(t, l)}>{l}</button>)}</div>
      <div className="helper-log" ref={log} aria-live="polite">
        {!turns.length && <p className="helper-empty">Select any words in the book to explain or define them, or ask a question below.</p>}
        <AnimatePresence initial={false}>
          {turns.map((t) => (
            <motion.div key={t.id} className="helper-turn" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <div className="helper-q">{t.quote && <q>{t.quote.length > 140 ? t.quote.slice(0, 140) + '…' : t.quote}</q>}{t.label}</div>
              <div className={'helper-a' + (t.error ? ' err' : '')}>
                {t.quiz ? <Quiz qs={t.quiz} /> : t.answer ? <Rich text={t.answer} /> : null}
                {t.busy && !t.answer && <span className="helper-dots" aria-label="Thinking"><i /><i /><i /></span>}
                {t.error && <p>{t.error}{t.login && <> <a href="#/login">Log in</a></>}</p>}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      {quote && <div className="helper-quote"><q>{quote.length > 160 ? quote.slice(0, 160) + '…' : quote}</q><button className="icon-btn" aria-label="Remove quote" onClick={() => setQuote('')}><Icon name="close" size={16} /></button></div>}
      <form className="helper-form" onSubmit={submit}>
        <input id="helper-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={quote ? 'Ask about this passage' : 'Ask about the book so far'} aria-label="Question for the reading helper" autoComplete="off" maxLength={600} />
        <button className="btn dark" disabled={!q.trim()} aria-label="Ask"><Icon name="arrow" size={18} /></button>
      </form>
      <p className="helper-fine">Answers come from Claude and can be wrong.</p>
    </motion.section>
  );
}

export function SelectionBar({ text, onAsk }: { text: string; onAsk: (a: Omit<HelperAsk, 'key'>) => void }): ReactNode {
  const words = text.split(/\s+/).length;
  return (
    <motion.div className="sel-bar" role="toolbar" aria-label="Selected text" initial={{ opacity: 0, y: 12, x: '-50%' }} animate={{ opacity: 1, y: 0, x: '-50%' }} exit={{ opacity: 0, y: 12, x: '-50%' }}
      onPointerDown={(e) => e.preventDefault()}>
      <button className="on" onClick={() => onAsk({ task: 'explain', selection: text })}>Explain</button>
      {words <= 6 && <button onClick={() => onAsk({ task: 'define', selection: text })}>Define</button>}
      <button onClick={() => onAsk({ task: 'ask', selection: text })}>Ask about this</button>
    </motion.div>
  );
}
