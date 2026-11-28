// Purchasing-power pricing (PPP).
// Prices are set in INR (the Indian base price). A visitor from another
// country sees the price that "feels" the same there: the INR base price is
// turned into international dollars with India's PPP factor, then into the
// visitor's currency with their country's PPP factor.
//
//   local = basePriceINR / PPP[IN] * PPP[country]      (then rounded nicely)
//
// e.g. ₹149 → France €4.99, USA $6.99, Japan ¥670, Sri Lanka LKR 710.
//
// The block between the PPP-SHARED markers is copied VERBATIM into
// api/create-order.ts (Vercel functions can't import from src/ at runtime).
// `npm run test:ppp` fails if the two copies drift — edit here, then paste.

// PPP-SHARED-START
// ppp = World Bank PPP conversion factor (local currency per international $,
//       approx. 2023-24). fx = market rate (local currency per 1 USD, approx.
//       late 2025) — used only when a gateway can't charge the local currency
//       and for converting foreign payments back to INR in the admin stats.
// Edit freely: raise a country's ppp to charge it more, lower it to charge less.
export type PppRow = { currency: string; ppp: number; fx: number; decimals: 0 | 2 };
export const PPP_TABLE: Record<string, PppRow> = {
  IN: { currency: "INR", ppp: 21, fx: 88, decimals: 0 },
  US: { currency: "USD", ppp: 1, fx: 1, decimals: 2 },
  GB: { currency: "GBP", ppp: 0.67, fx: 0.75, decimals: 2 },
  FR: { currency: "EUR", ppp: 0.71, fx: 0.86, decimals: 2 },
  DE: { currency: "EUR", ppp: 0.73, fx: 0.86, decimals: 2 },
  IT: { currency: "EUR", ppp: 0.6, fx: 0.86, decimals: 2 },
  ES: { currency: "EUR", ppp: 0.57, fx: 0.86, decimals: 2 },
  NL: { currency: "EUR", ppp: 0.77, fx: 0.86, decimals: 2 },
  BE: { currency: "EUR", ppp: 0.73, fx: 0.86, decimals: 2 },
  IE: { currency: "EUR", ppp: 0.76, fx: 0.86, decimals: 2 },
  PT: { currency: "EUR", ppp: 0.55, fx: 0.86, decimals: 2 },
  AT: { currency: "EUR", ppp: 0.74, fx: 0.86, decimals: 2 },
  FI: { currency: "EUR", ppp: 0.8, fx: 0.86, decimals: 2 },
  GR: { currency: "EUR", ppp: 0.5, fx: 0.86, decimals: 2 },
  CH: { currency: "CHF", ppp: 1.05, fx: 0.8, decimals: 2 },
  SE: { currency: "SEK", ppp: 8.5, fx: 9.5, decimals: 2 },
  NO: { currency: "NOK", ppp: 9.6, fx: 10.1, decimals: 2 },
  DK: { currency: "DKK", ppp: 6.3, fx: 6.4, decimals: 2 },
  PL: { currency: "PLN", ppp: 1.9, fx: 3.65, decimals: 2 },
  CA: { currency: "CAD", ppp: 1.2, fx: 1.39, decimals: 2 },
  AU: { currency: "AUD", ppp: 1.45, fx: 1.52, decimals: 2 },
  NZ: { currency: "NZD", ppp: 1.45, fx: 1.72, decimals: 2 },
  JP: { currency: "JPY", ppp: 94, fx: 150, decimals: 0 },
  KR: { currency: "KRW", ppp: 830, fx: 1400, decimals: 0 },
  SG: { currency: "SGD", ppp: 0.81, fx: 1.3, decimals: 2 },
  MY: { currency: "MYR", ppp: 1.6, fx: 4.2, decimals: 2 },
  LK: { currency: "LKR", ppp: 100, fx: 300, decimals: 0 },
  HK: { currency: "HKD", ppp: 5.6, fx: 7.8, decimals: 2 },
  TH: { currency: "THB", ppp: 12, fx: 32.5, decimals: 2 },
  PH: { currency: "PHP", ppp: 20, fx: 58, decimals: 2 },
  ID: { currency: "IDR", ppp: 4900, fx: 16500, decimals: 0 },
  VN: { currency: "VND", ppp: 7500, fx: 26000, decimals: 0 },
  BD: { currency: "BDT", ppp: 32, fx: 122, decimals: 0 },
  NP: { currency: "NPR", ppp: 40, fx: 141, decimals: 0 },
  PK: { currency: "PKR", ppp: 55, fx: 282, decimals: 0 },
  AE: { currency: "AED", ppp: 2.4, fx: 3.67, decimals: 2 },
  SA: { currency: "SAR", ppp: 1.7, fx: 3.75, decimals: 2 },
  QA: { currency: "QAR", ppp: 2.4, fx: 3.64, decimals: 2 },
  // 3-decimal Gulf currencies are awkward for gateways → priced in USD.
  KW: { currency: "USD", ppp: 0.55, fx: 1, decimals: 2 },
  BH: { currency: "USD", ppp: 0.5, fx: 1, decimals: 2 },
  OM: { currency: "USD", ppp: 0.45, fx: 1, decimals: 2 },
  ZA: { currency: "ZAR", ppp: 7.3, fx: 17.5, decimals: 2 },
  BR: { currency: "BRL", ppp: 2.5, fx: 5.4, decimals: 2 },
  MX: { currency: "MXN", ppp: 10, fx: 18.5, decimals: 2 },
};
// Any country not listed: USD at roughly half the US price level.
export const PPP_DEFAULT: PppRow = { currency: "USD", ppp: 0.5, fx: 1, decimals: 2 };

// Currencies PayPal lets an Indian business account receive. Anything else
// (LKR, MYR, AED…) is shown in the local currency but charged in USD.
export const PAYPAL_CURRENCIES = [
  "USD", "EUR", "GBP", "AUD", "CAD", "CHF", "CZK", "DKK", "HKD", "HUF", "JPY",
  "NOK", "NZD", "PHP", "PLN", "SEK", "SGD", "THB", "MXN",
];

export function pppRow(country: string | null | undefined): PppRow {
  const c = (country || "").toUpperCase();
  return PPP_TABLE[c] || PPP_DEFAULT;
}

// Friendly price points: 7.10 → 6.99, 643 → 640, 6,770 → 6,800.
function prettyRound(x: number, decimals: 0 | 2): number {
  if (decimals === 2 && x < 100) return Math.max(0.99, Math.round(x) - 0.01);
  const step = Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.max(x, 1))) - 1));
  return Math.round(x / step) * step;
}

// INR base price → price in the visitor's currency (India is unchanged).
// Never below ~1 USD so tiny items stay above gateway minimums.
export function localizeInr(inr: number, country: string | null | undefined): { amount: number; currency: string; decimals: 0 | 2 } {
  const row = pppRow(country);
  if (row.currency === "INR") return { amount: Math.round(inr), currency: "INR", decimals: 0 };
  if (!(inr > 0)) return { amount: 0, currency: row.currency, decimals: row.decimals };
  const raw = Math.max((inr / PPP_TABLE.IN.ppp) * row.ppp, row.fx);
  return { amount: prettyRound(raw, row.decimals), currency: row.currency, decimals: row.decimals };
}

// What a non-INR gateway actually charges: the local amount when the gateway
// supports that currency, otherwise its USD equivalent at the market rate.
export function chargeFor(inr: number, country: string | null | undefined, supported: string[]): { amount: number; currency: string } {
  const loc = localizeInr(inr, country);
  if (supported.includes(loc.currency)) return { amount: loc.amount, currency: loc.currency };
  const usd = Math.ceil((loc.amount / pppRow(country).fx) * 100) / 100;
  return { amount: Math.max(1, usd), currency: "USD" };
}
// PPP-SHARED-END

// Display helper, e.g. "€4.99", "¥650", "LKR 750", "₹149".
export function formatMoney(amount: number, currency: string, decimals: 0 | 2 = 2): string {
  if (currency === "INR") return `₹${amount.toLocaleString("en-IN")}`;
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      currencyDisplay: "symbol",
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(decimals)}`;
  }
}
