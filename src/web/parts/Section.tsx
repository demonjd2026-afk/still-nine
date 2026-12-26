import { useState, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon.tsx';

/** A titled part of a side tab. The title stays in view while its own rows scroll. */
export function Section({ title, icon, count, tone, children }: { title: string; icon?: IconName; count?: number; tone?: 'call' | 'warn'; children: ReactNode }) {
  return (
    <section className="part" data-tone={tone}>
      <h3 className="part-head">
        {icon && <Icon name={icon} size={18} />}
        <span>{title}</span>
        {count !== undefined && <em>{count}</em>}
      </h3>
      <div className="part-body">{children}</div>
    </section>
  );
}

/** The newest few rows, with the rest one press away. */
export function Newest({ rows, show = 5, className }: { rows: ReactNode[]; show?: number; className?: string }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <ol className={className}>{all ? rows : rows.slice(0, show)}</ol>
      {rows.length > show && (
        <button type="button" className="more" onClick={() => setAll(!all)} aria-expanded={all}>
          {all ? 'Show fewer' : `Show all ${rows.length}`}
        </button>
      )}
    </>
  );
}
