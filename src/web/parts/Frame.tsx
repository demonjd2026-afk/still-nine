import type { ReactNode } from 'react';
import { useTheme } from '../hooks.ts';
import { Icon, Mark } from './Icon.tsx';

export const REPO = 'https://github.com/demonjd2026-afk/still-nine';

export function Header({ children, over = false }: { children?: ReactNode; over?: boolean }) {
  const [theme, flip] = useTheme();
  return (
    <header className={`header ${over ? 'header-over' : ''}`}>
      <a className="brand" href="/">
        <Mark /> Still Nine
      </a>
      <nav aria-label="Main">
        {children}
        <a href="/how">How it works</a>
        <a className="wide-only" href={REPO}>
          Code
        </a>
        <button className="icon-button" onClick={flip} aria-label={theme === 'dark' ? 'Use the light theme' : 'Use the dark theme'}>
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
        </button>
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <p>
        <Mark size={22} /> Still Nine. Built by Jayanth Dolai for AI Agent Hackathon 2026.
      </p>
      <p>
        <a href="/new">Use it for your own change</a>
        <a href="/how">How it works</a>
        <a href={REPO}>Code on GitHub</a>
      </p>
    </footer>
  );
}
