// Service prices: one list for the portfolio page, the price page and the payment server.
// The block between the PRICE-SHARED markers is copied into api/book.ts (Vercel functions
// can't import from src/ at runtime). Edit it here, then run: npm run sync:prices

// PRICE-SHARED-START
// Price of ONE video. IN = rupees. WEST = US dollars, converted for UK, Canada, Europe, Australia.
// GULF = UAE dirhams. SG = Singapore dollars. MY = ringgit. Sri Lanka pays the Indian price in LKR.
// Abroad = about 25% under the local market price. Reasons and sources: website-agent/PRICES.md
export type Zone = "IN" | "WEST" | "GULF" | "SG" | "MY";
export type Kind = { name: string; what: string; group: "Edit" | "Edit + AI" | "Design"; noPack?: boolean } & Record<Zone, number>;
export const KINDS: Record<string, Kind> = {
  simple:      { group: "Edit", name: "Simple reel", what: "Your footage, clean cuts, captions and music. Up to 60 seconds.", IN: 1000, WEST: 45, GULF: 225, SG: 150, MY: 225 },
  talking:     { group: "Edit", name: "Talking head reel", what: "B-roll, designed captions and sound effects. Up to 60 seconds.", IN: 1800, WEST: 90, GULF: 340, SG: 250, MY: 375 },
  speed:       { group: "Edit", name: "Speed ramp property reel", what: "Smooth ramps from room to room, colour and music. Up to 45 seconds.", IN: 3000, WEST: 110, GULF: 425, SG: 275, MY: 400 },
  sales:       { group: "Edit", name: "Property sales reel", what: "Price, map and feature callouts on your footage. Up to 60 seconds.", IN: 2500, WEST: 140, GULF: 525, SG: 325, MY: 475 },
  motion:      { group: "Edit", name: "Motion graphics reel", what: "Custom animation that explains your point. Up to 60 seconds.", IN: 3500, WEST: 150, GULF: 550, SG: 350, MY: 525 },
  flashy:      { group: "Edit", name: "3D text and VFX reel", what: "Text tracked into the shot, heavy effects. Up to 60 seconds.", IN: 5000, WEST: 200, GULF: 750, SG: 450, MY: 675 },
  blender:     { group: "Edit", name: "Blender 3D video", what: "3D scenes and letters made in Blender, placed in your video. Up to 60 seconds.", IN: 6000, WEST: 330, GULF: 1250, SG: 750, MY: 1125 },
  trip3d:      { group: "Edit + AI", name: "3D trip film", what: "Your trip with a 3D car, made in Blender and AI. Up to 60 seconds.", IN: 15000, WEST: 330, GULF: 1250, SG: 750, MY: 1125, noPack: true },
  ai_offer:    { group: "Edit + AI", name: "AI offer ad", what: "AI scenes, your real logo and prices, motion graphics. Up to 20 seconds.", IN: 5000, WEST: 200, GULF: 750, SG: 450, MY: 675 },
  ai_story:    { group: "Edit + AI", name: "AI story ad", what: "Script, characters and AI scenes, finished by hand. Up to 30 seconds.", IN: 4000, WEST: 340, GULF: 1250, SG: 750, MY: 1350 },
  ai_film:     { group: "Edit + AI", name: "Cinematic AI film", what: "A brand film without a shoot. Up to 30 seconds.", IN: 40000, WEST: 750, GULF: 2750, SG: 1500, MY: 2625 },
  store_ad:    { group: "Design", name: "Animated store ad", what: "Your shop or offer as a short animation. Up to 10 seconds.", IN: 2500, WEST: 190, GULF: 700, SG: 425, MY: 600 },
  movie_title: { group: "Design", name: "Movie title and end credits", what: "Title design with animation. Up to 15 seconds.", IN: 4000, WEST: 260, GULF: 950, SG: 550, MY: 850 },
  show_title:  { group: "Design", name: "Show or episode title", what: "Lettering, scene and sound made for your show. Up to 10 seconds.", IN: 4000, WEST: 320, GULF: 1200, SG: 650, MY: 1050 },
  saas:        { group: "Design", name: "App or SaaS launch video", what: "Your real screens, rebuilt and animated. Up to 30 seconds.", IN: 6000, WEST: 750, GULF: 2750, SG: 1500, MY: 3000 },
};

// Portfolio videos whose kind is known. A video that is not here shows its category's lowest price as "from".
export const VIDEO_KIND: Record<string, string> = {
  Eu634P0qrtQ: "simple", KTIlyllr2lg: "simple", vLrRinpXxkQ: "simple",
  Dratplxyl8s: "talking", "cg--ED8zNDk": "talking", KSoPrGLdUog: "motion",
  "r-dFqVZqWww": "speed", wk4ezLigQ0Y: "sales", oEoeevc1QNM: "flashy",
  MXTPffxQ48A: "ai_offer", mTo5yya3ago: "ai_offer", NgUHikVfDNs: "ai_offer", hLh0h6Vj6w8: "ai_story",
  sTU8iYS_c94: "ai_film", V4oq96XTjeQ: "saas",
  eHCQP30_88Q: "store_ad", Ckb9tqrRO64: "movie_title", aPpVQ63XM7g: "show_title", NGMXnfw2QSw: "show_title", "1WUDPocgLWA": "show_title",
};

// The owner's own rupee price for one film, when it is higher than the lowest price of its kind above.
// All India prices were typed by the owner on 2026-12-29 (website-agent/price-picker). Never change one without asking.
export const VIDEO_INR: Record<string, number> = {
  "ottawa-home": 4000, "3z0l0bOr0NI": 3500, DgZ3qeKFtBo: 25000, HI50vxdp5es: 3500, eHCQP30_88Q: 3500, V4oq96XTjeQ: 30000,
};

// noPack: no discount for many videos. Owner's rule, 2026-12-29: a 3D trip film is never under ₹15,000. 3D ads are not part of this.
// Discount by number of videos in one order, with half paid now. Paying everything now adds FULL_PAY_EXTRA from 5 videos up.
export const DEALS = [{ min: 5, percent: 5 }, { min: 10, percent: 10 }, { min: 20, percent: 15 }];
export const FULL_PAY_EXTRA = 5;

export function quote(each: number, count: number, payFull = false, kind = "") {
  const base = KINDS[kind]?.noPack ? 0 : DEALS.reduce((p, t) => (count >= t.min ? t.percent : p), 0);
  const percent = base && payFull ? base + FULL_PAY_EXTRA : base;
  const full = each * count;
  const total = Math.round(full * (1 - percent / 100));
  return { full, total, percent, saved: full - total, now: payFull ? total : Math.round(total / 2) };
}
// PRICE-SHARED-END

const GULF: Record<string, [string, number]> = { AE: ["AED", 1], SA: ["SAR", 1], QA: ["QAR", 1], KW: ["USD", 1 / 3.67], BH: ["USD", 1 / 3.67], OM: ["USD", 1 / 3.67] };
const EURO = ["FR", "DE", "IT", "ES", "NL", "BE", "IE", "PT", "AT", "FI", "GR", "LU"];
// Units of this currency for one US dollar, the same rates as ppp.ts.
const WEST: Record<string, [string, number]> = { GB: ["GBP", 0.75], CA: ["CAD", 1.39], AU: ["AUD", 1.52], NZ: ["NZD", 1.72] };
const LKR_PER_INR = 3.25;

export interface Market { zone: Zone; currency: string; rate: number }
export function marketFor(country: string): Market {
  const c = String(country || "IN").toUpperCase();
  if (c === "IN") return { zone: "IN", currency: "INR", rate: 1 };
  if (c === "LK") return { zone: "IN", currency: "LKR", rate: LKR_PER_INR };
  if (c === "SG") return { zone: "SG", currency: "SGD", rate: 1 };
  if (c === "MY") return { zone: "MY", currency: "MYR", rate: 1 };
  if (GULF[c]) return { zone: "GULF", currency: GULF[c][0], rate: GULF[c][1] };
  if (EURO.includes(c)) return { zone: "WEST", currency: "EUR", rate: 0.86 };
  const w = WEST[c] || ["USD", 1];
  return { zone: "WEST", currency: w[0], rate: w[1] };
}

const tidy = (n: number) => { const s = n < 1000 ? 5 : n < 10000 ? 50 : 500; return Math.round(n / s) * s; };

export function kindPrice(kind: string, m: Market): number {
  const n = KINDS[kind][m.zone];
  return m.rate === 1 ? n : tidy(n * m.rate);
}

// A rupee price typed in the admin panel, for a visitor abroad: scaled like the listed kind closest to it.
export function rupeePrice(inr: number, m: Market): number {
  if (m.currency === "INR") return inr;
  const near = Object.values(KINDS).reduce((a, b) => (Math.abs(b.IN - inr) < Math.abs(a.IN - inr) ? b : a));
  return tidy((near[m.zone] / near.IN) * inr * m.rate);
}

const SIGN: Record<string, string> = { INR: "₹", USD: "$", GBP: "£", EUR: "€", CAD: "C$", AUD: "A$", NZD: "NZ$", SGD: "S$", MYR: "RM ", LKR: "LKR ", AED: "AED ", SAR: "SAR ", QAR: "QAR " };
export const money = (n: number, currency: string) => `${SIGN[currency] || currency + " "}${n.toLocaleString(currency === "INR" ? "en-IN" : "en-US")}`;

// ?country=AE previews another country, on this PC only, so a visitor cannot pick a cheaper one. Falls back to India when the lookup fails.
export async function visitorCountry(): Promise<string> {
  const forced = new URLSearchParams(window.location.search).get("country");
  if (forced && ["localhost", "127.0.0.1"].includes(window.location.hostname)) return forced.toUpperCase();
  try { return (await (await fetch("/api/geo")).json())?.country || "IN"; } catch { return "IN"; }
}
