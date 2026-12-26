import { useEffect, useRef } from 'react';
import { reducedMotion } from '../hooks.ts';

interface Drop {
  x: number;
  y: number;
  r: number;
  v: number;
}

/**
 * Condensation you can wipe with a finger or a mouse. The old time is written in the fog;
 * what is behind the glass is ordinary page content, so it is readable without any of this.
 */
export function FogGlass({ writing, onWiped }: { writing: string; onWiped: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const calm = reducedMotion();
    let w = 0;
    let h = 0;
    let frame = 0;
    let wiped = 0;
    let last: { x: number; y: number } | null = null;
    let drops: Drop[] = [];
    let running = true;

    const rub = (x: number, y: number, r: number, strength = 1) => {
      ctx.globalCompositeOperation = 'destination-out';
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(0.65, `rgba(0,0,0,${strength * 0.85})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };

    const paint = () => {
      const ratio = Math.min(2, devicePixelRatio);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * ratio;
      canvas.height = h * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      const fog = ctx.createLinearGradient(0, 0, 0, h);
      fog.addColorStop(0, 'rgb(150,170,186)');
      fog.addColorStop(0.55, 'rgb(176,190,200)');
      fog.addColorStop(1, 'rgb(206,211,210)');
      ctx.fillStyle = fog;
      ctx.fillRect(0, 0, w, h);
      // Fine beads of water.
      for (let i = 0; i < (w * h) / 260; i++) {
        const r = Math.random() ** 3 * 2.4 + 0.3;
        ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.2)' : 'rgba(60,84,108,.13)';
        ctx.beginPath();
        ctx.arc(Math.random() * w, Math.random() * h, r, 0, 7);
        ctx.fill();
      }
      // Written with a fingertip: wet glass is darker than fogged glass, but still not clear.
      const size = Math.min(w * 0.36, h * 0.5);
      ctx.font = `500 ${size}px "Bricolage Grotesque Variable", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(64,92,120,.8)';
      ctx.shadowBlur = 7;
      ctx.fillStyle = 'rgba(66,94,122,.78)';
      ctx.fillText(writing, w / 2, h * 0.36);
      ctx.shadowBlur = 0;
      const width = ctx.measureText(writing).width;
      drops = Array.from({ length: 5 }, (_, i) => ({ x: w / 2 - width / 2 + (width * (i + 0.5)) / 5, y: h * 0.36 + size * 0.33, r: 2 + (i % 3), v: 0.12 + (i % 4) * 0.05 }));
    };

    const step = () => {
      frame = requestAnimationFrame(step);
      if (!running) return;
      for (const d of drops) {
        if (d.y > h) continue;
        d.y += d.v * (0.4 + Math.random());
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = 'rgba(66,94,122,.3)';
        ctx.beginPath();
        ctx.arc(d.x + Math.sin(d.y / 18), d.y, d.r, 0, 7);
        ctx.fill();
      }
    };

    const move = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      const x = e.clientX - box.left;
      const y = e.clientY - box.top;
      const from = last ?? { x, y };
      const n = Math.max(1, Math.ceil(Math.hypot(x - from.x, y - from.y) / 14));
      const r = Math.max(34, w * 0.05);
      for (let i = 1; i <= n; i++) rub(from.x + ((x - from.x) * i) / n, from.y + ((y - from.y) * i) / n, r, 0.75);
      wiped += Math.hypot(x - from.x, y - from.y);
      if (wiped > w * 0.6) onWiped();
      if (last && Math.random() < 0.06 && drops.length < 24) drops.push({ x, y: y + r * 0.7, r: 2 + Math.random() * 2, v: 0.4 });
      last = { x, y };
    };
    const leave = () => (last = null);

    let ready = false;
    document.fonts.load('500 100px "Bricolage Grotesque Variable"').finally(() => {
      ready = true;
      paint();
      if (!calm) step();
    });
    const size = new ResizeObserver(() => ready && Math.abs(canvas.clientWidth - w) > 1 && paint());
    size.observe(canvas);
    const seen = new IntersectionObserver(([e]) => (running = e!.isIntersecting));
    seen.observe(canvas);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerleave', leave);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      seen.disconnect();
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerleave', leave);
    };
  }, [writing, onWiped]);
  return <canvas ref={ref} className="fog-canvas" aria-hidden="true" />;
}
