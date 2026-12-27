// Turns the saved visits (api/geo.ts) into the numbers the owner reads in the admin panel.
export interface SavedVisit {
  id: string; who: string; country: string; start?: string; last: string; parts: string[];
  from?: string; again?: boolean; screen?: string; lang?: string; device?: string; net?: string;
}
export type Step = [seconds: number, what: string, detail: string];
export interface Visit extends Omit<SavedVisit, 'parts'> { steps: Step[]; seconds: number }

export function openVisit(v: SavedVisit): Visit {
  const { parts, ...rest } = v;
  const steps = (parts || []).map(p => JSON.parse(p) as [number, Step[]]).sort((a, b) => a[0] - b[0]).flatMap(p => p[1]);
  // Only time with the page on screen counts, not a tab left open.
  const seconds = steps.reduce((n, [, what, d]) => n + (what === 'read' ? Number(d.match(/\| (\d+)s/)?.[1]) || 0 : 0), 0);
  return { ...rest, steps, seconds };
}

const count = (list: string[]) => {
  const m = new Map<string, number>();
  for (const x of list) if (x) m.set(x, (m.get(x) || 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]);
};
const once = (visits: Visit[], what: string) => count(visits.flatMap(v => [...new Set(v.steps.filter(s => s[1] === what).map(s => s[2]))]));

export function report(saved: SavedVisit[]) {
  const visits = saved.map(openVisit);
  const did = (test: (s: Step) => boolean) => visits.filter(v => v.steps.some(test)).length;
  const paid = (s: Step) => /_(paid|success|verified)$/.test(s[1]);
  return {
    visits,
    people: new Set(visits.map(v => v.who)).size,
    again: visits.filter(v => v.again).length,
    seconds: visits.length ? Math.round(visits.reduce((n, v) => n + v.seconds, 0) / visits.length) : 0,
    steps: [
      ['Opened the site', visits.length],
      ['Looked at something to buy', did(s => (s[1] === 'page' && /^\/(products\/|titlecard)/.test(s[2])) || (s[1] === 'see' && /^(offer|shop|films)$/.test(s[2])))],
      ['Pressed buy', did(s => /^buy_/.test(s[1]) || /checkout_started$/.test(s[1]))],
      ['Paid', did(paid)],
    ] as [string, number][],
    hire: [
      ['Opened the hire page', did(s => s[1] === 'page' && /^\/hire/.test(s[2]))],
      ['Opened a video', did(s => s[1] === 'work_open')],
      ['Asked for one', did(s => s[1] === 'work_ask')],
      ['Pressed WhatsApp', did(s => s[1] === 'whatsapp')],
    ] as [string, number][],
    from: count(visits.map(v => v.from || 'unknown')),
    countries: count(visits.map(v => v.country)),
    devices: count(visits.map(v => v.device || '')),
    pages: once(visits, 'page'),
    presses: once(visits, 'press'),
    needs: once(visits, 'need'),
    errors: once(visits, 'error'),
  };
}
