// Every WhatsApp message that starts on the site ends with a code such as "Code: SG-7K2QX".
// SG is the country the server saw. The same code is saved by /api/geo, so in the admin panel
// (WhatsApp clients) the owner sees the real country even if the visitor edits the message.
import { WHATSAPP_NUMBER, getWhatsAppLink } from './site';
import { visitorCountry } from './prices';
import { record } from './behaviour';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I, O, 0, 1: easy to mix up
const KEY = 'yef-lead';

function visitCode(): string {
  try { const old = sessionStorage.getItem(KEY); if (old) return old; } catch { /* private mode */ }
  const code = [...crypto.getRandomValues(new Uint8Array(5))].map(n => LETTERS[n % 32]).join('');
  try { sessionStorage.setItem(KEY, code); } catch { /* private mode */ }
  return code;
}

let country = '';

export function withCode(text: string, from: string, code: string): string {
  return /\nCode: ([A-Z]{2}-)?[A-Z2-9]{5}$/.test(text) ? text : `${text}\n\nCode: ${from ? `${from}-` : ''}${code}`;
}

function report(text: string, code: string) {
  record('whatsapp', code);
  const body = JSON.stringify({ code, text, page: window.location.pathname + window.location.search });
  // sendBeacon still arrives when the phone leaves the page to open WhatsApp.
  if (!navigator.sendBeacon?.('/api/geo', new Blob([body], { type: 'application/json' }))) {
    fetch('/api/geo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
  }
}

// For buttons that open WhatsApp from code instead of a link.
export function openWhatsApp(message: string) {
  const code = visitCode();
  const text = withCode(message, country, code);
  report(text, code);
  window.open(getWhatsAppLink(text), '_blank', 'noopener');
}

// One listener covers every WhatsApp link to the owner, on every page.
export function trackWhatsAppLinks() {
  visitorCountry().then(c => { country = c; });
  const onClick = (e: MouseEvent) => {
    const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href*="wa.me/"]');
    if (!a || !a.href.includes(`wa.me/${WHATSAPP_NUMBER}`) || window.location.pathname.startsWith('/admin')) return;
    const url = new URL(a.href);
    const code = visitCode();
    const text = withCode(url.searchParams.get('text') || 'Hi Janish!', country, code);
    a.href = `${url.origin}${url.pathname}?text=${encodeURIComponent(text)}`;
    report(text, code);
  };
  document.addEventListener('click', onClick, true);
  document.addEventListener('auxclick', onClick, true);
}
