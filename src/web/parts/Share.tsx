import qr from 'qrcode-generator';
import { useMemo, useState } from 'react';
import { Icon } from './Icon.tsx';

export function Qr({ text }: { text: string }) {
  const { path, size } = useMemo(() => {
    const code = qr(0, 'M');
    code.addData(text);
    code.make();
    const n = code.getModuleCount();
    let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (code.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return { path: d, size: n };
  }, [text]);
  return (
    <svg className="qr" viewBox={`-3 -3 ${size + 6} ${size + 6}`} role="img" aria-label="QR code for this link" shapeRendering="crispEdges">
      <rect x="-3" y="-3" width={size + 6} height={size + 6} fill="#fff" />
      <path d={path} fill="#101c2e" />
    </svg>
  );
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle');
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => setState('done'),
      () => setState('failed'),
    ).then(() => setTimeout(() => setState('idle'), 1800));
  return (
    <button type="button" className="button button-quiet" onClick={() => void copy()}>
      <Icon name={state === 'done' ? 'check' : 'copy'} size={18} />
      {state === 'done' ? 'Copied' : state === 'failed' ? "Couldn't copy" : label}
    </button>
  );
}

/** Opens WhatsApp with the text ready. The organiser picks the chat and presses send. */
export const whatsApp = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
