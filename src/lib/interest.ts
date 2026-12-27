// What this visitor seems to want, kept only in their own browser. Pages read it once when they open, so nothing
// moves under the finger; the next page or the next visit is arranged by what was learned.
import type { Work } from './portfolio';

const KEY = 'yef-interest';
type Scores = Record<string, number>;
const load = (): Scores => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } };

export function addInterest(key: string, points: number) {
  const s = load();
  s[key] = (s[key] || 0) + points;
  // Old interest fades, so somebody who changes their mind sees the page change too.
  if (Object.values(s).reduce((a, b) => a + b, 0) > 60) for (const k in s) s[k] = Math.round(s[k] * 5) / 10;
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ }
}

/** The strongest interest of one group ("want:" or "cat:"), or '' while it is not clear yet. */
export function topInterest(group: string): string {
  const list = Object.entries(load()).filter(([k]) => k.startsWith(group)).sort((a, b) => b[1] - a[1]);
  return list.length && list[0][1] >= 3 && list[0][1] > (list[1]?.[1] || 0) * 1.3 ? list[0][0].slice(group.length) : '';
}

/** Reads the steps the recorder sees (behaviour.ts). */
export function learn(what: string, detail: string) {
  if (what === 'page') {
    if (/^\/(hire|prices|services)/.test(detail)) addInterest('want:hire', 1);
    else if (/^\/titlecard/.test(detail)) addInterest('want:edit', 2);
    else if (/^\/products\//.test(detail)) addInterest('want:shop', 1);
  } else if (what === 'work_open') addInterest('want:hire', 1);
  else if (what === 'work_ask') addInterest('want:hire', 5);
  else if (what === 'edit_sheet_open' || what === 'edit_whatsapp_open' || what === 'edit_checkout_started') addInterest('want:edit', 4);
  else if (what === 'buy_started') addInterest('want:shop', 4);
}

/** Learned from everybody (api/geo.ts): o = opened, s = seconds watched, a = asked for one like it. */
export type Learned = Record<string, { o?: number; s?: number; a?: number }>;
const MIN_OPENS = 30;

/** Best watched and most asked for first. Until there are enough visits the owner's own order stays. */
export function rankWorks(works: Work[], learned: Learned): Work[] {
  if (Object.values(learned).reduce((n, x) => n + (x.o || 0), 0) < MIN_OPENS) return works;
  // Every work starts with 10 imagined visits of 8 seconds: one lucky visit cannot win, a new work is not buried.
  const score = (w: Work) => { const x = learned[w.id] || {}; return ((x.s || 0) + 25 * (x.a || 0) + 80) / ((x.o || 0) + 10); };
  return works.map((w, i) => ({ w, i, n: score(w) })).sort((a, b) => b.n - a.n || a.i - b.i).map(x => x.w);
}

/** The kind of video this visitor watches most comes first. */
export const favouriteFirst = (works: Work[], category: string) =>
  category ? [...works.filter(w => w.category === category), ...works.filter(w => w.category !== category)] : works;
