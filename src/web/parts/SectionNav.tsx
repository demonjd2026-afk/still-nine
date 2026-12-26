import { useEffect, useState } from 'react';

/** Links to the parts of a long page. The part you are reading is marked. */
export function SectionNav({ parts }: { parts: readonly { id: string; name: string }[] }) {
  const [here, setHere] = useState(parts[0]!.id);
  useEffect(() => {
    const find = () => {
      const line = innerHeight * 0.4;
      const passed = parts.filter((p) => (document.getElementById(p.id)?.getBoundingClientRect().top ?? Infinity) <= line);
      const bottom = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
      setHere((bottom ? parts.at(-1) : passed.at(-1) ?? parts[0])!.id);
    };
    find();
    addEventListener('scroll', find, { passive: true });
    return () => removeEventListener('scroll', find);
  }, [parts]);
  return (
    <nav className="parts-nav" aria-label="On this page">
      {parts.map((p) => (
        <a
          key={p.id}
          href={`#${p.id}`}
          aria-current={here === p.id ? 'location' : undefined}
          onClick={(e) => {
            e.preventDefault();
            document.getElementById(p.id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
          }}
        >
          {p.name}
        </a>
      ))}
    </nav>
  );
}
