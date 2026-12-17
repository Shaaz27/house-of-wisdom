import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initAuth } from './lib/backend';
import { initDownloads } from './lib/downloads';
import { initLibrary } from './lib/store';
import { loadCatalog } from './lib/catalog';
import { initUploads } from './lib/uploads';
import './styles.css';

// Returning visitors in the same session skip the gate.
try { if (!location.hash && sessionStorage.getItem('how-entered')) history.replaceState(null, '', '#/hall'); } catch { /* ignore */ }

const root = createRoot(document.getElementById('root')!);
function failed(e: unknown) {
  root.render(
    <main className="boot-fail">
      <h1>The library could not open</h1>
      <p>{(e as Error).message || 'Check your connection and try again.'}</p>
      <button className="btn dark" onClick={() => location.reload()}>Try again</button>
    </main>,
  );
}
// The catalog (1,500 books) loads first; it is cached for offline use by the service worker.
loadCatalog()
  .then(() => initUploads())
  .then(() => {
    Promise.allSettled([initAuth(), initDownloads()]).then(() => initLibrary());
    root.render(<StrictMode><App /></StrictMode>);
  })
  .catch(failed);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => { /* sandboxed or unsupported */ }));
}
