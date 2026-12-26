import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { reducedMotion } from './hooks.ts';

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
addEventListener('popstate', emit);
addEventListener('hashchange', emit);

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Current path and hash. Room links differ only after the #, so both count as the route. */
export const useRoute = () => useSyncExternalStore(subscribe, () => location.pathname + location.hash);

/** Moves to another page without reloading, cross-fading where the browser can. */
export function go(href: string) {
  const change = () => {
    history.pushState(null, '', href);
    flushSync(emit);
    scrollTo({ top: 0, behavior: 'instant' });
  };
  if ('startViewTransition' in document && !reducedMotion()) document.startViewTransition(change);
  else change();
}

export function Link({ href, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const click = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    go(href);
  };
  return <a href={href} onClick={click} {...rest} />;
}
