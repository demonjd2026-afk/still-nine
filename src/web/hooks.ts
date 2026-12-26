import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoomView } from '../shared/view.ts';
import type { RoomRef } from './api.ts';

export type Link = 'connecting' | 'open' | 'retrying' | 'refused';

/** Live view of a room. Reconnects by itself, and gives up only when the key is wrong. */
export function useRoom(room: RoomRef | null): { view: RoomView | null; link: Link } {
  const [view, setView] = useState<RoomView | null>(null);
  const [link, setLink] = useState<Link>('connecting');
  const id = room?.id;
  const key = room?.key;
  useEffect(() => {
    if (!id || !key) return setLink('refused');
    let ws: WebSocket;
    let timer: ReturnType<typeof setTimeout>;
    let tries = 0;
    let over = false;
    const open = () => {
      ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/rooms/${id}/live`);
      ws.onopen = () => ws.send(key);
      ws.onmessage = (m) => {
        tries = 0;
        setLink('open');
        setView(JSON.parse(m.data as string) as RoomView);
      };
      ws.onclose = (e) => {
        if (over) return;
        if (e.code === 4001 || e.code === 4000) return setLink('refused');
        setLink('retrying');
        timer = setTimeout(open, Math.min(8000, 500 * 2 ** tries++));
      };
    };
    open();
    return () => {
      over = true;
      clearTimeout(timer);
      ws.close();
    };
  }, [id, key]);
  return { view, link };
}

/** Server time, ticking locally between updates. */
export function useNow(serverNow: number | undefined, running: boolean, every = 250): number {
  const skew = useRef(0);
  const [now, setNow] = useState(() => serverNow ?? Date.now());
  useEffect(() => {
    if (serverNow === undefined) return;
    skew.current = serverNow - Date.now();
    setNow(serverNow);
  }, [serverNow]);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now() + skew.current), every);
    return () => clearInterval(t);
  }, [running, every]);
  return now;
}

export type Theme = 'dark' | 'light';
const saved = (): Theme | null => {
  try {
    const t = localStorage.getItem('theme');
    return t === 'dark' || t === 'light' ? t : null;
  } catch {
    return null;
  }
};

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(() => saved() ?? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'));
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#152238' : '#e4ebe6');
  }, [theme]);
  const flip = useCallback(
    () =>
      setTheme((t) => {
        const next = t === 'dark' ? 'light' : 'dark';
        try {
          localStorage.setItem('theme', next);
        } catch {
          /* Private mode. The choice lasts until the tab closes. */
        }
        return next;
      }),
    [],
  );
  return [theme, flip];
}

/** Runs an action once at a time and keeps its error for the page to show. */
export function useAction<A extends unknown[]>(run: (...args: A) => Promise<void>): { go: (...args: A) => void; busy: boolean; error: string | null } {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = (...args: A) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    run(...args)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Something broke. Try again.'))
      .finally(() => setBusy(false));
  };
  return { go, busy, error };
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
