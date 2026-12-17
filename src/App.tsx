import { Component, useEffect, type ReactNode } from 'react';
import { LayoutGroup, MotionConfig } from 'motion/react';
import { useRoute } from './lib/router';
import { BookSheet } from './components/BookSheet';
import { NavBar, Toast } from './components/ui';
import { Gate } from './screens/Gate';
import { Auth } from './screens/Auth';
import { Hall, Search, WingPage } from './screens/Library';
import { ShelfEditor, ShelfPage, Shelves } from './screens/Shelves';
import { Reader } from './screens/Reader';
import { Profile } from './screens/Profile';

class Boundary extends Component<{ children: ReactNode; k: string }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  componentDidUpdate(p: { k: string }) { if (p.k !== this.props.k && this.state.err) this.setState({ err: null }); }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <main className="page pad" style={{ paddingTop: 80 }}>
        <h1 className="display sm">Something went wrong on this page</h1>
        <p className="muted" style={{ margin: '12px 0 20px' }}>{this.state.err.message}</p>
        <a className="btn dark" href="#/hall">Back to the Great Hall</a>
      </main>
    );
  }
}

export function App() {
  const route = useRoute();
  const [head, a, b] = route.split('/');
  useEffect(() => { if (head !== 'read') window.scrollTo(0, 0); }, [route]);

  let screen;
  switch (head) {
    case '': screen = <Gate />; break;
    case 'login': screen = <Auth mode="login" key="l" />; break;
    case 'signup': screen = <Auth mode="signup" key="s" />; break;
    case 'hall': screen = <Hall />; break;
    case 'wing': screen = <WingPage id={a} key={a} />; break;
    case 'search': screen = <Search />; break;
    case 'shelves': screen = a === 'new' ? <ShelfEditor key="new" /> : a === 'edit' ? <ShelfEditor id={b} key={b} /> : <Shelves />; break;
    case 'shelf': screen = <ShelfPage id={a} key={a} />; break;
    case 'read': screen = <Reader id={a} key={a} />; break;
    case 'profile': screen = <Profile />; break;
    default: screen = <Hall />;
  }
  const chrome = !['', 'login', 'signup', 'read'].includes(head);
  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup>
        <div className={'app' + (chrome ? ' with-nav' : '')}>
          <Boundary k={route}>{screen}</Boundary>
          {chrome && <NavBar />}
          <BookSheet />
          <Toast />
        </div>
      </LayoutGroup>
    </MotionConfig>
  );
}
