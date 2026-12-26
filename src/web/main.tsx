import '@fontsource-variable/bricolage-grotesque/standard.css';
import '@fontsource-variable/atkinson-hyperlegible-next/wght.css';
import './styles.css';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HowPage } from './pages/HowPage.tsx';
import { Landing } from './pages/Landing.tsx';
import { NewPage } from './pages/NewPage.tsx';
import { ReplyPage } from './pages/ReplyPage.tsx';
import { RoomPage } from './pages/RoomPage.tsx';
import { Header } from './parts/Frame.tsx';

const PAGES: Record<string, { page: () => React.ReactNode; title: string }> = {
  '/': { page: Landing, title: 'Still Nine: who still believes the old plan?' },
  '/room': { page: RoomPage, title: 'The building | Still Nine' },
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

function App() {
  // Room links differ only after the #, so a change there has to rebuild the page.
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  const route = PAGES[location.pathname.replace(/\/$/, '') || '/'];
  const Page = route?.page ?? Missing;
  useEffect(() => {
    document.title = route?.title ?? 'Not found | Still Nine';
  }, [route]);
  return <Page key={hash} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
