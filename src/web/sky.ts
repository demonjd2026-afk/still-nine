type Rgb = [number, number, number];
const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;

/** Top, middle and horizon of the sky through one night, from dusk to morning. */
const STOPS: { at: number; sky: [Rgb, Rgb, Rgb]; wall: number }[] = [
  { at: 0, sky: [hex('#263a7c'), hex('#8260a4'), hex('#f0997c')], wall: 0.86 },
  { at: 0.16, sky: [hex('#141f4e'), hex('#3b3d85'), hex('#9a5f95')], wall: 0.76 },
  { at: 0.4, sky: [hex('#0a1130'), hex('#161f52'), hex('#2f357a')], wall: 0.68 },
  { at: 0.72, sky: [hex('#1a2a66'), hex('#4a5aa6'), hex('#a08fc0')], wall: 0.74 },
  { at: 0.88, sky: [hex('#4d7fb3'), hex('#a9c3cf'), hex('#f3cfa4')], wall: 0.92 },
  { at: 1, sky: [hex('#6ea6cf'), hex('#b5d5df'), hex('#eee6cf')], wall: 1.06 },
];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function skyAt(p: number): { background: string; wall: number; stars: number } {
  const x = Math.min(1, Math.max(0, p));
  const i = Math.max(1, STOPS.findIndex((s) => s.at >= x));
  const a = STOPS[i - 1]!;
  const b = STOPS[i]!;
  const t = (x - a.at) / (b.at - a.at);
  const css = a.sky.map((c, k) => `rgb(${c.map((v, j) => Math.round(mix(v, b.sky[k]![j]!, t))).join(' ')})`);
  const wall = mix(a.wall, b.wall, t);
  return { background: `linear-gradient(${css[0]}, ${css[1]} 55%, ${css[2]})`, wall, stars: Math.max(0, Math.min(1, (0.82 - wall) * 8)) };
}

/** The demo squeezes the evening before an exam into a few minutes: 7:30 PM to 8:00 AM. */
export function demoClock(p: number): string {
  const minutes = 19.5 * 60 + Math.min(1, Math.max(0, p)) * 12.5 * 60;
  const h = Math.floor(minutes / 60) % 24;
  return `${h % 12 || 12}:${String(Math.floor((minutes % 60) / 10) * 10).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
