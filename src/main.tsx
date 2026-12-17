import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initAuth } from './lib/backend';
import { initDownloads } from './lib/downloads';
import { initLibrary } from './lib/store';
import './styles.css';

// Returning visitors in the same session skip the gate.
try { if (!location.hash && sessionStorage.getItem('how-entered')) history.replaceState(null, '', '#/hall'); } catch { /* ignore */ }

Promise.allSettled([initAuth(), initDownloads()]).then(() => initLibrary());
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => { /* sandboxed or unsupported */ }));
}
