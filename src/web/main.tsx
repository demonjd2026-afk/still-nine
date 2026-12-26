import '@fontsource-variable/bricolage-grotesque/standard.css';
import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import './styles/base.css';
import './styles/frame.css';
import './styles/landing.css';
import './styles/side.css';
import './styles/player.css';
import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { DemoPage } from './pages/DemoPage.tsx';
import { HowPage } from './pages/HowPage.tsx';
import { Landing } from './pages/Landing.tsx';
import { NewPage } from './pages/NewPage.tsx';
import { ReplyPage } from './pages/ReplyPage.tsx';
import { RoomPage } from './pages/RoomPage.tsx';
import { Header } from './parts/Frame.tsx';
import { useRoute } from './router.tsx';

const PAGES: Record<string, { page: () => React.ReactNode; title: string }> = {
  '/': { page: Landing, title: 'Still Nine: who still believes the old plan?' },
  '/demo': { page: DemoPage, title: 'Live demo | Still Nine' },
  '/room': { page: RoomPage, title: 'The building | Still Nine' },
  '/run': { page: RoomPage, title: 'Your change | Still Nine' },
  '/new': { page: NewPage, title: 'What changed? | Still Nine' },
  '/how': { page: HowPage, title: 'How it works | Still Nine' },
  '/reply': { page: ReplyPage, title: 'A message for you | Still Nine' },
};

function Missing() {
  return (
    <>
      <Header />
      <main className="message">
        <h1>There is no page here.</h1>
        <a className="button" href="/">
          Go to the start
        </a>
      </main>
    </>
  );
}

/** Panes catch a little light on the edge nearest the pointer. */
function useEdgeLight() {
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      document.querySelectorAll<HTMLElement>('.pane').forEach((p) => {
        const r = p.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) return;
        p.style.setProperty('--mx', `${e.clientX - r.left}px`);
        p.style.setProperty('--my', `${e.clientY - r.top}px`);
      });
    };
    addEventListener('pointermove', move, { passive: true });
    return () => removeEventListener('pointermove', move);
  }, []);
}

function App() {
  useEdgeLight();
  const at = useRoute();
  const path = at.split('#')[0]!.replace(/\/$/, '') || '/';
  const route = PAGES[path];
  const Page = route?.page ?? Missing;
  useEffect(() => {
    document.title = route?.title ?? 'Not found | Still Nine';
  }, [route]);
  // A room or reply link is identified by its hash, so a new one starts the page afresh.
  return <Page key={path === '/room' || path === '/run' || path === '/reply' ? at : path} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
