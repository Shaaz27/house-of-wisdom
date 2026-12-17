import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { navigate } from '../lib/router';
import { Icon } from '../components/ui';

export function Gate() {
  const [open, setOpen] = useState(false);
  const still = useReducedMotion();
  function enter() {
    if (open) { navigate('hall'); return; } // a second tap skips
    try { sessionStorage.setItem('how-entered', '1'); } catch { /* ignore */ }
    if (still) { navigate('hall'); return; }
    setOpen(true);
    setTimeout(() => navigate('hall'), 2500);
  }
  const ease = [0.65, 0, 0.25, 1] as const;
  return (
    <main className="gate" onClick={open ? enter : undefined}>
      <div className="gate-pattern" aria-hidden="true" />
      <motion.div className="gate-world" animate={open ? { scale: 3.8 } : { scale: 1 }} transition={{ duration: 1.7, ease: [0.55, 0, 0.45, 1], delay: 0.55 }}>
        <motion.div className="gate-glow" animate={{ opacity: [0.55, 0.9, 0.55] }} transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }} />
        <svg className="gate-arch" viewBox="0 0 390 844" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
          <path d="M80 692 V470 Q80 380 195 340 Q310 380 310 470 V692" fill="none" stroke="#c9a36a" strokeWidth="1.2" />
          <path d="M92 692 V474 Q92 392 195 354 Q298 392 298 474 V692" fill="none" stroke="#c9a36a" strokeWidth=".6" opacity=".6" />
          <line x1="20" y1="692" x2="370" y2="692" stroke="#3a332b" />
        </svg>
        <div className="gate-door">
          <motion.div className="leaf left" animate={{ rotateY: open ? -100 : 0 }} transition={{ duration: 1.3, ease }}><i /></motion.div>
          <motion.div className="leaf right" animate={{ rotateY: open ? 100 : 0 }} transition={{ duration: 1.3, ease }}><i /></motion.div>
        </div>
      </motion.div>

      <motion.div className="gate-title" animate={{ opacity: open ? 0 : 1, y: open ? -10 : 0 }} transition={{ duration: 0.4 }}>
        <div className="ar" lang="ar">بيت الحكمة</div>
        <h1>House of<br /><i>Wisdom</i></h1>
        <p>A quiet library of free books, open day and night.</p>
      </motion.div>

      <motion.div className="gate-actions" animate={{ opacity: open ? 0 : 1 }} transition={{ duration: 0.4 }}>
        <button className="btn light big" onClick={enter}>Enter the library<Icon name="arrow" size={18} /></button>
        <div className="gate-links"><a href="#/login">Log in</a><a href="#/signup">Create account</a></div>
      </motion.div>
      <motion.div className="gate-flood" initial={false} animate={{ opacity: open ? 1 : 0 }} transition={{ duration: 0.6, delay: open ? 1.85 : 0 }} />
    </main>
  );
}
