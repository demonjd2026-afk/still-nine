import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useTheme } from '../hooks.ts';
import { useDemo } from '../demo.ts';
import { go, Link, useRoute } from '../router.tsx';
import { Icon, Mark } from './Icon.tsx';

export const REPO = 'https://github.com/demonjd2026-afk/still-nine';

const TABS = [
  { href: '/', name: 'Home', icon: 'home' },
  { href: '/room', name: 'Live demo', icon: 'building' },
  { href: '/new', name: 'Your change', icon: 'pen' },
  { href: '/how', name: 'How it works', icon: 'layers' },
] as const;

function Tabs({ where }: { where: 'top' | 'bottom' }) {
  const path = useRoute().split('#')[0]!;
  const demo = useDemo();
  return (
    <nav className={`tabs tabs-${where}`} aria-label="Main">
      {TABS.map((t) => {
        const here = path === t.href || (path === '/run' && t.href === '/new');
        return (
          <a
            key={t.href}
            href={t.href}
            aria-current={here ? 'page' : undefined}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey) return;
              e.preventDefault();
              if (path === t.href && t.href !== '/room') return;
              if (t.href === '/room') demo.go();
              else go(t.href);
            }}
          >
            {here && <motion.span layoutId={`tab-${where}`} className="tab-pill" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
            <Icon name={t.icon} size={where === 'top' ? 18 : 22} />
            <span>{t.name}</span>
          </a>
        );
      })}
    </nav>
  );
}

export function Header() {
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
      <header className="header" data-scrolled={scrolled || undefined}>
        <Link className="brand" href="/">
          <Mark />
          <span>
            <strong>Still Nine</strong>
            <small>“Ok” is not proof</small>
          </span>
        </Link>
        <Tabs where="top" />
        <div className="header-end">
          <a className="icon-button" href={REPO} aria-label="Code on GitHub">
            <Icon name="code" />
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
  const demo = useDemo();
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
        <div className="footer-cols">
          <div>
            <h2>Try it</h2>
            <button type="button" className="link" onClick={() => demo.go()}>
              Watch it work on 30 people
            </button>
            <Link href="/new">Use it for your own change</Link>
          </div>
          <div>
            <h2>Look inside</h2>
            <Link href="/how">How it decides</Link>
            <Link href="/how#test">Test it on 120 replies</Link>
            <a href={REPO}>Read the code</a>
          </div>
          <div>
            <h2>Your data</h2>
            <p>Rooms and replies are deleted after a day. Links open without an account.</p>
          </div>
          <div>
            <h2>Made for</h2>
            <p>AI Agent Hackathon 2026 by Cosmicraft Labs. Built by Jayanth Dolai. MIT licence.</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
