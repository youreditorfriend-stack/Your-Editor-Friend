// Custom analytics events (Vercel Web Analytics). Safe no-op when the
// analytics script isn't loaded (dev, ad-blockers).
import { record } from './behaviour';

type Props = Record<string, string | number | boolean | null>;

export function track(name: string, data?: Props) {
  record(name, data ? Object.values(data).join(' ') : '');
  try {
    const w = window as any;
    w.va?.("event", { name, data });
  } catch { /* ignore */ }
}
