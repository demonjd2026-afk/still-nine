/** Finds clock times written the way people write them: 8:30, 830, half past eight, saadhe aath baje. */

export interface TimeMention {
  /** Minutes after midnight, as written. */
  minutes: number;
  /** True when am/pm or a 24-hour form fixes which half of the day is meant. */
  exact: boolean;
  start: number;
  end: number;
}

const WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chhah: 6, saat: 7, sat: 7, aath: 8, ath: 8,
  nau: 9, das: 10, gyarah: 11, barah: 12,
};
/** Words that are also ordinary English or Hindi, so they need "baje" or "o'clock" beside them. */
const HOUR = '(\\d{1,2}|' + Object.keys(WORDS).sort((a, b) => b.length - a.length).join('|') + ')';
const MERIDIEM = '(?:\\s*(a\\.?m\\.?|p\\.?m\\.?)(?![a-z]))?';

const hourOf = (s: string) => WORDS[s] ?? Number(s);

function withMeridiem(minutes: number, meridiem: string | undefined): { minutes: number; exact: boolean } {
  if (!meridiem) return { minutes, exact: minutes >= 13 * 60 };
  const h = Math.floor(minutes / 60) % 12;
  return { minutes: (h + (meridiem.startsWith('p') ? 12 : 0)) * 60 + (minutes % 60), exact: true };
}

type Rule = { re: RegExp; read: (m: RegExpExecArray) => { minutes: number; exact: boolean } | null };

const valid = (h: number, m = 0) => h >= 0 && h <= 23 && m >= 0 && m <= 59;

const RULES: Rule[] = [
  {
    re: new RegExp(`(?<![\\d:.])(\\d{1,2})[:.](\\d{2})(?![\\d%])${MERIDIEM}`, 'g'),
    read: (m) => (valid(+m[1]!, +m[2]!) ? withMeridiem(+m[1]! * 60 + +m[2]!, m[3]) : null),
  },
  {
    re: new RegExp(`\\b(half|quarter|ten|twenty|five) (past|to) ${HOUR}\\b${MERIDIEM}`, 'g'),
    read: (m) => {
      const offset = { half: 30, quarter: 15, ten: 10, twenty: 20, five: 5 }[m[1]!]!;
      const h = hourOf(m[3]!);
      return valid(h) ? withMeridiem(h * 60 + (m[2] === 'past' ? offset : -offset), m[4]) : null;
    },
  },
  {
    re: new RegExp(`\\b(half) ${HOUR}\\b${MERIDIEM}`, 'g'),
    read: (m) => (valid(hourOf(m[2]!)) ? withMeridiem(hourOf(m[2]!) * 60 + 30, m[3]) : null),
  },
  {
    re: new RegExp(`\\b(s+a+r?d+h?e|sava|sawa|paune) ${HOUR}\\b(?:\\s*baje)?`, 'g'),
    read: (m) => {
      const offset = m[1]!.startsWith('p') ? -15 : /^sa[vw]a/.test(m[1]!) ? 15 : 30;
      const h = hourOf(m[2]!);
      return valid(h) ? { minutes: h * 60 + offset, exact: false } : null;
    },
  },
  {
    re: new RegExp(`\\b(eight|nine|ten|seven|eleven|twelve|six|five|four|three|two|one) (thirty|fifteen|forty[- ]?five|twenty)\\b${MERIDIEM}`, 'g'),
    read: (m) => {
      const min = m[2]!.startsWith('thirty') ? 30 : m[2]!.startsWith('fif') ? 15 : m[2]!.startsWith('forty') ? 45 : 20;
      return withMeridiem(hourOf(m[1]!) * 60 + min, m[3]);
    },
  },
  {
    re: new RegExp(`\\b${HOUR}\\s*(a\\.?m\\.?(?![a-z])|p\\.?m\\.?(?![a-z])|baje|bje|o'?\\s?clock)`, 'g'),
    read: (m) => {
      const h = hourOf(m[1]!);
      return valid(h) ? withMeridiem(h * 60, /^[ap]/.test(m[2]!) ? m[2] : undefined) : null;
    },
  },
  {
    // 830, 0830, 1015. Minutes must end in 0 or 5, which keeps years and roll numbers out.
    // Neither may a number that is introduced as one.
    re: /(?<![\d:.#-])(?<!\b(?:number|no|no\.|roll|id|pin|code)(?: is)? )(0?[1-9]|1[0-2])([0-5][05])(?![\d%:.]\d|\d|%)(?:\s*(a\.?m\.?|p\.?m\.?)(?![a-z]))?/g,
    read: (m) => withMeridiem(+m[1]! * 60 + +m[2]!, m[3]),
  },
  {
    // A bare hour, with a word in front that makes it a time.
    re: /\b(?:at|by|around|till|until|for|is|its|it's|say|says|sharp|from|before|you|@) ?(1[0-2]|[1-9]|nine|eight|ten|seven|eleven|twelve)\b(?!\s*(?:min|hour|hr|day|people|of|students|seats|th|st|nd|rd|%|\/|-|:|\.\d))/g,
    read: (m) => ({ minutes: hourOf(m[1]!) * 60, exact: false }),
  },
  {
    // The whole reply is just a number: "9", "9?", "9 👍".
    re: /^\W*(1[0-2]|[1-9]|nine|eight|ten|seven)\W*$/g,
    read: (m) => ({ minutes: hourOf(m[1]!) * 60, exact: false }),
  },
];

const DEVANAGARI_DIGITS = /[०-९]/g;

/** Lower-cases and maps look-alike characters. Keeps every index the same length as the input. */
export function fold(text: string): string {
  return text
    .replace(DEVANAGARI_DIGITS, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/[’‘]/g, "'")
    .replace(/\s/g, ' ')
    .toLowerCase();
}

export function findTimes(text: string): TimeMention[] {
  const s = fold(text);
  const found: TimeMention[] = [];
  for (const { re, read } of RULES) {
    re.lastIndex = 0;
    for (let m = re.exec(s); m; m = re.exec(s)) {
      const start = m.index;
      const end = m.index + m[0].length;
      if (found.some((f) => start < f.end && end > f.start)) continue;
      const time = read(m);
      if (time) found.push({ ...time, start, end });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

export function sameTime(a: Pick<TimeMention, 'minutes' | 'exact'>, b: Pick<TimeMention, 'minutes' | 'exact'>): boolean {
  if (a.minutes === b.minutes) return true;
  return !(a.exact && b.exact) && (a.minutes - b.minutes) % 720 === 0;
}

export function formatTime(minutes: number): string {
  const h = Math.floor(((minutes % 720) + 720) % 720 / 60) || 12;
  return `${h}:${String(((minutes % 60) + 60) % 60).padStart(2, '0')}`;
}
