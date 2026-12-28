// POST /api/create-order  { itemId, uid, couponCode? }
// Creates a Razorpay order for the item. The final amount is computed
// server-side from Firestore, so a tampered client can't buy at a lower price.
// NOTE: self-contained — Vercel functions can't resolve extensionless
// relative TS imports at runtime, so helpers are inlined in each api file.
import crypto from "crypto";
import Razorpay from "razorpay";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

function adminDb() {
  if (!getApps().length) {
    const svc = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || "{}");
    initializeApp({ credential: cert(svc) });
  }
  return getFirestore();
}

function json(res: any, status: number, body: any) {
  res.status(status).setHeader("Content-Type", "application/json").send(JSON.stringify(body));
}

// ---- Purchasing-power pricing: copied verbatim from src/lib/ppp.ts ----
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

function countryOf(req: any): string {
  const raw = String(req.headers?.["x-vercel-ip-country"] || "").toUpperCase();
  return /^[A-Z]{2}$/.test(raw) ? raw : "IN";
}

// Loads item + coupon list from Firestore in one round-trip so we can compute
// the discounted price without trusting anything sent by the client.
// Title card project file price (₹). KEEP IN SYNC with PROJECT_FILE.price in
// src/config/titlecardPricing.ts — api/ files can't import from src/ (see NOTE).
const TITLECARD_FILE_PRICE = 249;

// 2027 title card offer. KEEP IN SYNC with OFFER_BUNDLE in src/config/titlecardPricing.ts.
const OFFER_BUNDLE = {
  id: "bundle-titlecards-2027",
  name: "4 title cards, 2027 offer",
  productIds: ["product-1794393927890", "product-1784754373472", "product-1784320953849", "product-1784322492885"],
  price: 299,
  // Five extra minutes for someone who pressed Buy in the last seconds.
  get enabled() { return Date.now() <= new Date("2027-01-03T23:59:59+05:30").getTime() + 5 * 60_000; },
};

// The offer costs less for people who bought a title card before, here or on SuperProfile.
const BUYER_OFF = 50;
const TITLE_CARD_IDS = [...OFFER_BUNDLE.productIds, "product-1784318689091"]; // + RJ Balaji
const FIREBASE_API_KEY = "AIzaSyBqgmzrNelS701uQ1ngLvcoatUkcBuiRic"; // public web key

// KEEP IN SYNC with src/lib/offerHash.ts. Gmail ignores dots and +tags, so one person stays one person.
function buyerHash(email: string) {
  let [name, host = ""] = email.trim().toLowerCase().split("@");
  if (host === "googlemail.com") host = "gmail.com";
  if (host === "gmail.com") name = name.split("+")[0].replace(/\./g, "");
  return crypto.createHash("sha256").update(`${name}@${host}`).digest("hex");
}

// Who is asking is proven by the Google sign-in token, never by a uid or mail address the page sends.
async function signedIn(idToken: unknown): Promise<any | null> {
  if (typeof idToken !== "string" || !idToken) return null;
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken }),
  });
  const user = r.ok ? (await r.json())?.users?.[0] : null;
  return user?.localId ? user : null;
}

// Title cards this person bought on SuperProfile (list saved from the admin).
const superProfileCards = (user: any, list: any): string[] =>
  (user.email && user.emailVerified && list.exists && list.data()?.owns?.[buyerHash(user.email)]) || [];

// `purchases` can be changed by the visitor, so it proves nothing: `payments` is what verify-payment writes.
async function buyerOff(idToken: unknown, uid?: string): Promise<number> {
  try {
    const user = await signedIn(idToken);
    if (!user || (uid && uid !== user.localId)) return 0;
    const ref = adminDb().doc(`users/${user.localId}`);
    const [me, list] = await Promise.all([ref.get(), adminDb().doc("private/offerBuyers").get()]);
    const mine = (me.exists ? me.data() : {}) || {};
    const bought = superProfileCards(user, list);
    // Cards bought on SuperProfile open in My Library here too.
    if (bought.some(id => !(mine.purchases || []).includes(id))) {
      // On a first visit the page writes the profile at the same moment: write the same fields, or the
      // database rules would refuse the page's own write.
      const profile = me.exists ? {} : { uid: user.localId, email: user.email, name: user.displayName || "", photo: user.photoUrl || "" };
      await adminDb().doc(`entitlements/${user.localId}`).set({ items: FieldValue.arrayUnion(...bought) }, { merge: true });
      await ref.set({ ...profile, purchases: FieldValue.arrayUnion(...bought) }, { merge: true });
    }
    return bought.length || (mine.payments || []).some((p: any) => TITLE_CARD_IDS.includes(p?.itemId)) ? BUYER_OFF : 0;
  } catch (e) {
    console.error("buyer check failed:", e);
    return 0;
  }
}

// The link of a file, for those who may have it. `entitlements/<uid>` is written only by the server
// (verify-payment, admin); no browser can read or change it.
async function download(idToken: unknown, itemId: unknown, res: any) {
  if (typeof itemId !== "string" || !itemId) return json(res, 400, { error: "itemId is required" });
  const user = await signedIn(idToken);
  if (!user) return json(res, 401, { error: "Please sign in again." });
  const db = adminDb();
  const [store, links, owned, list] = await Promise.all(
    ["store/data", "private/links", `entitlements/${user.localId}`, "private/offerBuyers"].map(p => db.doc(p).get()));
  const d = (store.data() || {}) as any;
  const item = [...(d.products || []), ...(d.courses || [])].find((x: any) => x.id === itemId);
  if (!item) return json(res, 404, { error: "This file was not found." });
  const mine: string[] = [...((owned.exists && owned.data()?.items) || []), ...superProfileCards(user, list)];
  if (item.price !== 0 && !mine.includes(itemId)) return json(res, 403, { error: "No payment was found for this Google account." });
  const url = (links.exists && links.data()?.urls?.[itemId]) || item.downloadUrl || item.accessUrl;
  if (!url) return json(res, 404, { error: "The file is not ready yet." });
  res.setHeader("Cache-Control", "no-store");
  return json(res, 200, { url });
}

async function loadStore(itemId: string) {
  const [snap, tc] = await Promise.all([
    adminDb().doc("store/data").get(),
    adminDb().doc("store/titlecard").get().catch(() => null),
  ]);
  if (!snap.exists) return { item: null, coupons: [] };
  const d = snap.data() || {};
  const tcFileId = tc?.exists ? (tc.data()?.fileProductId || "") : "";
  if (tcFileId && itemId === tcFileId) {
    const p = (d.products || []).find((x: any) => x.id === itemId);
    return { item: p ? { id: p.id, price: TITLECARD_FILE_PRICE, name: p.name, noPpp: true } : null, coupons: (d.coupons || []) as any[] };
  }
  const items = [
    ...(d.products || []).map((p: any) => ({ id: p.id, price: p.price, name: p.name })),
    ...(d.courses || []).map((c: any) => ({ id: c.id, price: c.price, name: c.title })),
    // Bundles: only enabled ones can be bought.
    ...[OFFER_BUNDLE, ...(d.bundles || [])].filter((b: any) => b.enabled).map((b: any) => ({ id: b.id, price: b.price, name: b.name })),
  ];
  const item = items.find((i: any) => i.id === itemId) || null;
  return { item, coupons: (d.coupons || []) as any[] };
}

// Same rules as src/lib/store.ts#applyCoupon — kept in sync manually because
// api/ functions cannot import from src/ (extensionless ESM resolution fails at
// runtime in the deployed bundle).
function pickCoupon(coupons: any[], code: string | undefined, itemId: string, now: Date) {
  if (!code) return { ok: true as const, coupon: null, discount: 0 };
  const wanted = code.trim().toUpperCase();
  const c = coupons.find((x: any) => (x.code || "").toUpperCase() === wanted);
  if (!c) return { ok: false as const, error: "Invalid coupon code" };
  if (!c.enabled) return { ok: false as const, error: "Coupon is not active" };
  if (c.expiresAt && new Date(c.expiresAt).getTime() < now.getTime()) {
    return { ok: false as const, error: "Coupon has expired" };
  }
  if (c.maxUses != null && (c.uses ?? 0) >= c.maxUses) {
    return { ok: false as const, error: "Coupon has already been fully used" };
  }
  if (Array.isArray(c.appliesTo) && c.appliesTo.length > 0 && !c.appliesTo.includes(itemId)) {
    return { ok: false as const, error: "Coupon doesn't apply to this item" };
  }
  if (!(c.percentOff > 0 && c.percentOff <= 100)) {
    return { ok: false as const, error: "Coupon is misconfigured" };
  }
  return { ok: true as const, coupon: c, discount: c.percentOff };
}

// First-time-buyer window — mirrors src/lib/store.ts (kept in sync manually,
// same reason as pickCoupon). The window start (`firstPurchaseAt`) is written
// exclusively by verify-payment via the Admin SDK, so reading it here is the
// authoritative check — the client never decides whether the discount applies.
const FIRST_BUYER_DISCOUNT_PERCENT = 25;
const FIRST_BUYER_WINDOW_MS = 5 * 60 * 1000;

async function firstBuyerWindowActive(uid: string, now: Date): Promise<boolean> {
  const snap = await adminDb().doc(`users/${uid}`).get();
  if (!snap.exists) return false;
  const at = snap.data()?.firstPurchaseAt;
  if (!at) return false;
  const start = new Date(at).getTime();
  return Number.isFinite(start) && now.getTime() - start <= FIRST_BUYER_WINDOW_MS;
}

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });

  const { itemId, uid, couponCode, idToken, action } = req.body || {};
  if (action === "download") {
    try { return await download(idToken, itemId, res); } catch (e) {
      console.error("download failed:", e);
      return json(res, 500, { error: "Could not open the file. Please try again." });
    }
  }

  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  const country = countryOf(req);
  const isIndia = pppRow(country).currency === "INR";
  if (!keyId || !keySecret) return json(res, 503, { error: "Razorpay not configured" });

  try {
    // What this visitor would pay for the offer, for the page to show. Asked once per visit after signing in,
    // so it is also where SuperProfile cards are added to My Library.
    if (action === "offer-price") return json(res, 200, { price: OFFER_BUNDLE.price - (await buyerOff(idToken)) });
    if (!itemId || !uid) return json(res, 400, { error: "itemId and uid are required" });

    const now = new Date();
    // Independent reads (store/data vs. users/{uid}) — firing them together
    // instead of sequentially cuts this endpoint's Firestore round-trip time
    // roughly in half on the common path (occasionally wastes the second
    // read if itemId turns out invalid, which is the rare case).
    const [{ item, coupons }, firstBuyerActive] = await Promise.all([
      loadStore(itemId),
      firstBuyerWindowActive(uid, now),
    ]);
    if (!item) return json(res, 404, { error: "Item not found" });
    if (!item.price || item.price <= 0) return json(res, 400, { error: "Item is free — no payment needed" });

    const check = pickCoupon(coupons, couponCode, itemId, now);
    if (!check.ok) return json(res, 400, { error: check.error });

    const couponRupees = check.coupon ? Math.round(item.price * (check.discount / 100)) : 0;

    // Automatic 25% first-buyer discount if within 5 minutes of the user's
    // first verified paid purchase. Not stacked with a coupon — the buyer
    // gets whichever discount is larger.
    const firstBuyerRupees = firstBuyerActive
      ? Math.round(item.price * (FIRST_BUYER_DISCOUNT_PERCENT / 100))
      : 0;

    const usedFirstBuyer = firstBuyerRupees > couponRupees;
    // Discounts are not added up: the biggest one counts.
    const buyerRupees = itemId === OFFER_BUNDLE.id ? await buyerOff(idToken, uid) : 0;
    const usedBuyer = buyerRupees > Math.max(couponRupees, firstBuyerRupees);
    const discountRupees = Math.max(couponRupees, firstBuyerRupees, buyerRupees);
    const finalPrice = Math.max(0, item.price - discountRupees);
    if (finalPrice <= 0) return json(res, 400, { error: "Coupon reduces the price to zero — grant this manually instead" });


    // ---- Razorpay, always INR ----
    // Foreign buyers pay their purchasing-power price, converted to INR at the
    // market rate (the site shows them that local price). Title card file is
    // priced in ₹ only.
    const chargeInr = isIndia || (item as any).noPpp
      ? finalPrice
      : Math.ceil(chargeFor(finalPrice, country, []).amount * PPP_TABLE.IN.fx);

    const rzp = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const order = await rzp.orders.create({
      amount: Math.round(chargeInr * 100), // paise
      currency: "INR",
      receipt: `${itemId}`.slice(0, 40),
      notes: {
        itemId,
        uid,
        itemName: item.name,
        // When the first-buyer discount wins, the coupon wasn't consumed —
        // leave it out of the notes so verify-payment doesn't bump its uses.
        couponCode: !usedFirstBuyer && !usedBuyer && check.coupon ? (check.coupon.code || "").toUpperCase() : "",
        buyerDiscount: usedBuyer ? `₹${buyerRupees}` : "",
        firstBuyerDiscount: usedFirstBuyer && !usedBuyer ? `${FIRST_BUYER_DISCOUNT_PERCENT}%` : "",
      },
    });

    return json(res, 200, {
      gateway: "razorpay",
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId,
      itemName: item.name,
      couponCode: !usedFirstBuyer && !usedBuyer && check.coupon ? (check.coupon.code || "").toUpperCase() : null,
      discount: discountRupees,
      firstBuyerDiscount: usedFirstBuyer && !usedBuyer,
    });
  } catch (e: any) {
    console.error("create-order failed:", e);
    return json(res, 500, { error: "Failed to create order" });
  }
}
