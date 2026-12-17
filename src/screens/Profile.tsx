import { BOOKS, sizeLabel } from '../lib/catalog';
import { useUploads } from '../lib/uploads';
import { removeBook, storageUsed, useInstalled } from '../lib/downloads';
import { hasCloud, signOut, useUser } from '../lib/backend';
import { useLibrary } from '../lib/store';
import { Cover, openBook } from '../components/BookSheet';
import { Icon, Page, toast } from '../components/ui';

export function Profile() {
  const user = useUser();
  const installed = useInstalled();
  const lib = useLibrary((s) => s);
  const uploads = useUploads();
  const inst = [...uploads, ...BOOKS].filter((b) => installed.has(b.id));
  const finished = lib.shelves.find((s) => s.system === 'done')?.books.length || 0;
  return (
    <Page className="profile">
      <div className="pad page-head">
        <h1 className="display">{user ? user.name : 'Guest reader'}</h1>
        <p className="muted">{user ? `${user.email} · signed in with ${user.provider}` : 'Sign in to keep your shelves and progress on every device.'}</p>
        {!user && <div className="row gap"><a className="btn dark" href="#/login">Log in</a><a className="btn" href="#/signup">Create account</a></div>}
      </div>
      <div className="pad stats">
        <div><b>{inst.length}</b><span>on this device</span></div>
        <div><b>{sizeLabel(storageUsed(installed))}</b><span>storage used</span></div>
        <div><b>{finished}</b><span>finished</span></div>
      </div>
      <section className="pad">
        <h2 className="display sm">Downloads</h2>
        {inst.length ? (
          <ul className="book-list">
            {inst.map((b) => (
              <li key={b.id} className="book-row static">
                <button className="row grow plain" onClick={() => openBook(b.id)}><Cover id={b.id} w={40} /><span className="grow"><b>{b.title}</b><span className="muted small">{sizeLabel(installed.get(b.id)!.bytes)}</span></span></button>
                <button className="icon-btn" aria-label={`Remove ${b.title} from this device`} onClick={() => { removeBook(b.id); toast('Download removed'); }}><Icon name="trash" size={19} /></button>
              </li>
            ))}
          </ul>
        ) : <p className="muted">No books downloaded yet.</p>}
      </section>
      <section className="pad about">
        <p className="muted small">{hasCloud ? 'Connected to the library backend. Your shelves sync when you are signed in.' : 'Demo mode: no backend is connected, so accounts, shelves and downloads stay in this browser.'}</p>
        <p className="muted small">Books are public-domain texts from Project Gutenberg.</p>
        {user && <button className="btn" onClick={() => { signOut(); toast('Signed out'); }}><Icon name="back" size={18} />Sign out</button>}
      </section>
    </Page>
  );
}
