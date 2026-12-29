// Portfolio page data and quote maths.
// Everything comes from Firestore portfolio/data, which the admin panel edits:
// add a video there and it shows up here, in its category. Prices are in prices.ts.
import { KINDS, kindPrice, Market, money, quote, rupeePrice, VIDEO_INR, VIDEO_KIND } from './prices';
import { RECENT } from './recentWorks';

export interface Work {
  id: string; // YouTube id, also used in shared links: /hire?v=<id>
  title: string;
  category: string;
  wide: boolean;
  loop?: string; // path of a short loop on this site, without the extension
  yt?: string; // YouTube id of the full video; the same as id for works from the admin panel
}

export interface WorkPrice {
  kind?: string; // key in KINDS
  inr?: number; // rupee price typed for this video in the admin panel; wins over the kind
  own?: number; // the owner's rupee price for this film, used in India and Sri Lanka only
  exact: boolean; // false: lowest price of this category, shown as "from"
}

export interface PortfolioData {
  recent: Work[]; // recentWorks.ts, in that order
  works: Work[]; // from the admin panel, newest first
  categories: string[];
  prices: Record<string, WorkPrice>;
}

export function youtubeId(url: string): string | null {
  const m = String(url || '').match(/(?:shorts\/|youtu\.be\/|[?&]v=|embed\/)([\w-]{6,20})/);
  return m ? m[1] : null;
}

// Categories are typed in capitals in the admin panel. "MOGRAPH (HORIZONTAL)"
// and "MOGRAPH (VERTICLE)" are one kind of work to a client, so they merge.
const LABELS: Record<string, string> = {
  mograph: 'Motion graphics',
  saas: 'SaaS',
  'ai ads': 'AI ads',
  'unique ai projects': 'AI films',
  'buisness reel': 'Business reels',
};
export function categoryLabel(raw: string): string {
  const key = String(raw || '').replace(/\(.*?\)/g, '').trim().toLowerCase();
  return LABELS[key] || key.charAt(0).toUpperCase() + key.slice(1);
}

// Owner's rule: every Ueir Organic video is AI + 3D. "AI ads" is only for ads made completely with AI.
const CATEGORY_OF: Record<string, string> = {
  MXTPffxQ48A: 'AI + 3D ads', mTo5yya3ago: 'AI + 3D ads', NgUHikVfDNs: 'AI + 3D ads',
  hLh0h6Vj6w8: 'AI films',
};

export function tidyTitle(raw: string): string {
  const t = String(raw || '').trim()
    .replace(/verticle/gi, 'vertical')
    .replace(/real\s?estate/gi, 'real estate')
    .replace(/\bai\b/gi, 'AI');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// The lowest-priced kind of work in each category, for videos whose exact kind is not listed in prices.ts.
const CATEGORY_KIND: Record<string, string> = {
  'AI ads': 'ai_offer',
  'AI films': 'ai_story',
  'Motion graphics': 'store_ad',
  'Real estate': 'speed',
  'Personal branding': 'talking',
  'Business reels': 'simple',
  SaaS: 'saas',
};

export function parsePortfolio(d: any): PortfolioData {
  const recent: Work[] = RECENT.map(r => ({ id: r.id, title: r.title, category: r.category, wide: !!r.wide, loop: `/works/${r.id}`, yt: r.yt }));
  const prices: Record<string, WorkPrice> = Object.fromEntries(RECENT.map(r => [r.id, { kind: r.kind, own: VIDEO_INR[r.id], exact: false }]));
  const works: Work[] = [];
  const added = new Map<string, number>();
  for (const c of d?.portfolio || []) {
    if (c.enabled === false) continue;
    const category = categoryLabel(c.label);
    const projects = [...(c.projects || [])].sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0));
    for (const p of projects) {
      const id = p.youtubeId || youtubeId(p.url || p.link);
      if (p.enabled === false || !id || works.some(w => w.id === id) || RECENT.some(r => r.yt === id)) continue;
      works.push({ id, yt: id, title: tidyTitle(p.title), category: CATEGORY_OF[id] || category, wide: p.orientation === 'horizontal' });
      added.set(id, Number(p.id) || 0); // the admin panel uses the time of adding as the id

      const known = VIDEO_KIND[id];
      const kind = known || CATEGORY_KIND[category];
      if (Number(p.price) > 0) prices[id] = { inr: Number(p.price), kind: known, exact: true };
      else if (kind) prices[id] = { kind, own: VIDEO_INR[id], exact: !!known };
    }
  }

  works.sort((a, b) => added.get(b.id)! - added.get(a.id)!);
  return { recent, works, categories: [...new Set([...recent, ...works].map(w => w.category))], prices };
}

export const eachPrice = (p: WorkPrice, m: Market) => {
  const inr = p.inr || (m.zone === 'IN' && p.own);
  return inr ? rupeePrice(inr, m) : kindPrice(p.kind!, m);
};

export const workLink = (id: string) => `https://www.youreditorfriend.in/hire?v=${id}`;

export function whatsappText(w: Work, count: number, price: WorkPrice | undefined, m: Market, payFull: boolean): string {
  const lines = [
    `Hi Janish, I want ${count === 1 ? 'a video' : `${count} videos`} like this:`,
    `${w.title} (${w.category})`,
    workLink(w.id),
    '',
    `Videos: ${count}`,
  ];
  if (price) {
    const q = quote(eachPrice(price, m), count, payFull, price.kind);
    if (price.kind) lines.push(`Kind: ${KINDS[price.kind].name}`);
    lines.push(`Price shown on the website: ${price.exact ? '' : 'from '}${money(q.total, m.currency)}${q.percent ? ` (${q.percent}% off included)` : ''}`);
    lines.push(payFull ? 'I will pay the full amount now.' : 'I will pay half now, half on delivery.');
  } else {
    lines.push('Please send me the price.');
  }
  return lines.join('\n');
}

// Admin panel, "Add many videos": one video per line, title | YouTube link | price (price may be left out).
export function parseVideoLines(text: string) {
  const good: { title: string; link: string; price: number; orientation: string }[] = [];
  const bad: string[] = [];
  for (const line of text.split('\n').map(l => l.trim()).filter(Boolean)) {
    const [title = '', link = '', price = ''] = line.split('|').map(x => x.trim());
    if (!title || !youtubeId(link)) { bad.push(line); continue; }
    good.push({ title, link, price: Number(price.replace(/[^\d]/g, '')) || 0, orientation: /\/shorts\//.test(link) ? 'vertical' : 'horizontal' });
  }
  return { good, bad };
}
