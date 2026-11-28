import { useEffect, useState } from "react";
import { formatMoney, localizeInr, pppRow } from "./ppp";

// Visitor country for PPP display. Production: /api/geo echoes Vercel's
// x-vercel-ip-country header — the same header /api/create-order uses to
// charge, so the shown price and the charged price always agree.
// Testing: add ?country=FR (or LK, US, JP…) to any URL; it sticks for the tab.
const KEY = "yef_country";
let pending: Promise<string> | null = null;

function readOverride(): string | null {
  try {
    const q = new URLSearchParams(window.location.search).get("country");
    if (q && /^[a-z]{2}$/i.test(q)) {
      sessionStorage.setItem(KEY, q.toUpperCase());
      sessionStorage.setItem(KEY + "_override", "1");
    }
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function isCountryOverridden(): boolean {
  try { return sessionStorage.getItem(KEY + "_override") === "1"; } catch { return false; }
}

function detectCountry(): Promise<string> {
  const cached = readOverride();
  if (cached) return Promise.resolve(cached);
  if (!pending) {
    pending = fetch("/api/geo")
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        const c = typeof d?.country === "string" && /^[A-Z]{2}$/.test(d.country) ? d.country : "IN";
        try { sessionStorage.setItem(KEY, c); } catch { /* private mode */ }
        return c;
      })
      .catch(() => "IN");
  }
  return pending;
}

// Hook: { country, currency, price(inr) → "€4.99" }.
// Until the country is known it renders INR, so India sees no flicker.
export function usePricing() {
  const [country, setCountry] = useState<string>(() => readOverride() || "IN");
  useEffect(() => {
    let alive = true;
    detectCountry().then(c => alive && setCountry(c));
    return () => { alive = false; };
  }, []);
  const row = pppRow(country);
  const price = (inr: number) => {
    if (!inr) return "FREE";
    const l = localizeInr(inr, country);
    return formatMoney(l.amount, l.currency, l.decimals);
  };
  return { country, currency: row.currency, isIndia: row.currency === "INR", price };
}
