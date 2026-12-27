// Remembers what a visitor does on the site: pages, sections reached, buttons pressed, steps of a payment, errors.
// It goes to /api/geo and stays in Firestore (visits/<id>), where only the server can write and nobody can delete.
// Not recorded: typed text, names, emails, phone numbers, IP address. Browsers that ask not to be tracked are left alone.
import { learn } from './interest';

type Event = [seconds: number, what: string, detail: string];

const SEND_EVERY = 20, MAX_PARTS = 60;
const random = () => [...crypto.getRandomValues(new Uint8Array(8))].map(n => n.toString(16).padStart(2, '0')).join('');
const stored = (box: () => Storage, key: string, fresh: () => string) => {
  try { const old = box().getItem(key); if (old) return old; const v = fresh(); box().setItem(key, v); return v; } catch { return fresh(); }
};

/** Hides emails and long numbers, in case a button shows one. The server does the same again. */
export const clean = (s: string) => s.replace(/\S+@\S+/g, '(email)').replace(/(^|[^\w-])\+?\d[\d\s-]{7,}\d/g, '$1(number)').replace(/\s+/g, ' ').trim().slice(0, 100);

let on = false, tracked = true, begin = 0, queue: Event[] = [];

export function record(what: string, detail: string | number = '') {
  if (tracked) learn(what, String(detail)); // stays in this browser: arranges the pages for this visitor
  if (on && queue.length < 80) queue.push([Math.round((Date.now() - begin) / 1000), what, clean(String(detail))]);
}

/** The owner's own visits would spoil the numbers, so opening the admin panel stops the recording in this browser. */
export function ownerBrowser() {
  on = false; queue = [];
  try { localStorage.setItem('yef-owner', '1'); } catch { /* private mode */ }
}

function cameFrom() {
  const q = new URLSearchParams(location.search), tag = q.get('utm_source') || q.get('ref');
  if (tag) return clean([tag, q.get('utm_campaign')].filter(Boolean).join(' / '));
  if (q.has('fbclid')) return 'Facebook ad or link';
  if (q.has('gclid')) return 'Google ad';
  try { const h = new URL(document.referrer).hostname.replace(/^(www|l|lm|m|out)\./, ''); return h === location.hostname.replace(/^www\./, '') ? 'same site' : h; } catch { /* no referrer */ }
  return /Instagram/.test(navigator.userAgent) ? 'instagram.com' : /FBA[NV]/.test(navigator.userAgent) ? 'facebook.com' : 'direct';
}

export function startBehaviour() {
  const nav = navigator as any;
  tracked = !(nav.globalPrivacyControl || nav.doNotTrack === '1');
  let owner = false; try { owner = !!localStorage.getItem('yef-owner'); } catch { /* private mode */ }
  if (owner || !tracked || nav.webdriver || /bot|crawl|spider|preview/i.test(nav.userAgent) || location.pathname.startsWith('/admin')) return;
  on = true; begin = Date.now();
  let known = true;
  const who = stored(() => localStorage, 'yef-who', () => { known = false; return random(); });
  const visit = random(); // one per page load; pages opened inside the site belong to the same visit
  const meta = {
    from: cameFrom(), again: known, screen: `${innerWidth}x${innerHeight}`, lang: nav.language || '',
    device: /iPhone|iPad/.test(nav.userAgent) ? 'iPhone' : /Android/.test(nav.userAgent) ? 'Android' : /Mobi/.test(nav.userAgent) ? 'Phone' : 'Computer',
    net: nav.connection?.effectiveType || '',
  };

  let page = '', seconds = 0, depth = 0, seen = new Set<string>(), part = 0, quiet = 0;
  const endPage = () => { if (seconds) record('read', `${page} | ${seconds}s | ${depth}%`); seconds = 0; };
  const send = () => {
    if (!on || !queue.length || part >= MAX_PARTS) return;
    const body = JSON.stringify({ visit, who, part, events: queue, ...(part === 0 ? { meta } : {}) });
    part++; queue = []; quiet = 0;
    // sendBeacon still arrives when the visitor closes the page or opens WhatsApp.
    if (!navigator.sendBeacon?.('/api/geo', new Blob([body], { type: 'application/json' }))) {
      fetch('/api/geo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
    }
  };
  const look = () => {
    if (!on || document.hidden) return;
    if (location.pathname !== page) {
      endPage(); page = location.pathname; depth = 0; seen = new Set();
      if (page.startsWith('/admin')) { send(); on = false; return; }
      record('page', page);
    }
    seconds++; quiet++;
    const tall = document.documentElement.scrollHeight;
    depth = Math.max(depth, Math.min(100, Math.round((scrollY + innerHeight) / tall * 100)));
    document.querySelectorAll<HTMLElement>('section[id]').forEach(s => {
      const r = s.getBoundingClientRect();
      if (!seen.has(s.id) && r.top < innerHeight * 0.6 && r.bottom > innerHeight * 0.3) { seen.add(s.id); record('see', s.id); }
    });
    if (quiet >= SEND_EVERY || queue.length > 50) send();
  };
  look();
  setInterval(look, 1000);
  document.addEventListener('click', e => {
    const b = (e.target as Element | null)?.closest?.<HTMLElement>('a,button,[role=button],summary');
    if (b) record('press', b.getAttribute('aria-label') || b.innerText || (b as HTMLAnchorElement).pathname || 'button');
  }, true);
  addEventListener('error', e => record('error', e.message || 'unknown'));
  addEventListener('unhandledrejection', e => record('error', String((e.reason && e.reason.message) || e.reason)));
  document.addEventListener('visibilitychange', () => { if (document.hidden) { endPage(); record('left'); send(); } else record('back'); });
  addEventListener('pagehide', () => { endPage(); send(); });
}
