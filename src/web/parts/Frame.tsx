import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useTheme } from '../hooks.ts';
import { go, Link, useRoute } from '../router.tsx';
import { Icon, Mark } from './Icon.tsx';

export const REPO = 'https://github.com/demonjd2026-afk/still-nine';

const TABS = [
  { href: '/', name: 'Home', icon: 'home' },
  { href: '/demo', name: 'Live demo', icon: 'building' },
  { href: '/new', name: 'Your change', icon: 'pen' },
  { href: '/how', name: 'How it works', icon: 'layers' },
] as const;

function Tabs({ where }: { where: 'top' | 'bottom' }) {
  const path = useRoute().split('#')[0]!;
  return (
    <nav className={`tabs tabs-${where}`} aria-label="Main">
      {TABS.map((t) => {
        const here = path === t.href || (path === '/run' && t.href === '/new') || (path === '/room' && t.href === '/demo');
        return (
          <a
            key={t.href}
            href={t.href}
            aria-current={here ? 'page' : undefined}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey) return;
              e.preventDefault();
              if (path !== t.href) go(t.href);
            }}
          >
            {here && <motion.span layoutId={`tab-${where}`} className="tab-pill" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
            <Icon name={t.icon} size={where === 'top' ? 18 : 22} />
            <span>{t.name}</span>
            {t.href === '/demo' && <i className="live-dot" aria-hidden="true" />}
          </a>
        );
      })}
    </nav>
  );
}

export function Header({ over = false }: { over?: boolean }) {
  const [theme, flip] = useTheme();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(scrollY > 8);
    on();
    addEventListener('scroll', on, { passive: true });
    return () => removeEventListener('scroll', on);
  }, []);
  return (
    <>
      <header className="header" data-over={over || undefined} data-scrolled={scrolled || undefined}>
        <Link className="brand" href="/">
          <Mark />
          <span>
            <strong>Still Nine</strong>
            <small>“Ok” is not proof</small>
          </span>
        </Link>
        <Tabs where="top" />
        <div className="header-end">
          <a className="header-code" href={REPO}>
            <Icon name="code" size={18} /> <span>Code</span>
          </a>
          <button className="icon-button" onClick={flip} aria-label={theme === 'dark' ? 'Use the light theme' : 'Use the dark theme'}>
            <motion.span key={theme} initial={{ rotate: -60, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} style={{ display: 'grid' }}>
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
            </motion.span>
          </button>
        </div>
      </header>
      <Tabs where="bottom" />
    </>
  );
}

const NAMES = 'Asha Bela Chirag Divya Esha Farhan Gita Hari Isha Jai Kiran Leela Mohan Nita Om Pia Ravi Sana Tariq Uma Varun Yusuf Zara Amit Bina'.split(' ');

export function Footer() {
  return (
    <footer className="footer">
      <div className="footer-street" aria-hidden="true">
        {NAMES.map((n, i) => (
          <span key={n} data-late={i === 16 || undefined} style={{ animationDelay: `${(i % 9) * 0.06}s` }}>
            {i === 16 ? '9:00' : ''}
          </span>
        ))}
      </div>
      <div className="footer-main">
        <p className="footer-name">Still Nine</p>
        <nav className="footer-links" aria-label="Footer">
          {TABS.map((t) => (
            <Link key={t.href} href={t.href}>
              <Icon name={t.icon} size={18} /> {t.name}
            </Link>
          ))}
          <a href={REPO}>
            <Icon name="code" size={18} /> Code
          </a>
        </nav>
      </div>
      <div className="footer-end">
        <span>Rooms and replies are deleted after a day</span>
        <span>AI Agent Hackathon 2026, Cosmicraft Labs</span>
        <span>Built by Jayanth Dolai, MIT licence</span>
      </div>
    </footer>
  );
}
