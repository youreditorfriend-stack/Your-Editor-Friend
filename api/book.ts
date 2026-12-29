// POST /api/book  { workId, count, payFull }           -> Razorpay order in rupees: half, or everything
// POST /api/book  { orderId, paymentId, signature }    -> checks the payment, saves the booking
// The price is worked out here from Firestore; nothing about money is taken from the browser.
// NOTE: self-contained — no relative imports (see create-order.ts).
// The PRICE-SHARED block is a copy of src/lib/prices.ts. Do not edit it here: npm run sync:prices
import crypto from "crypto";
import Razorpay from "razorpay";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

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

const OWNER_EMAIL = "youreditorfriend@gmail.com";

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

const youtubeId = (url: any): string | null => {
  const m = String(url || "").match(/(?:shorts\/|youtu\.be\/|[?&]v=|embed\/)([\w-]{6,20})/);
  return m ? m[1] : null;
};

export function priceFor(d: any, workId: string, count: number, payFull = false) {
  for (const c of d.portfolio || []) {
    if (c.enabled === false) continue;
    for (const p of c.projects || []) {
      const yt = p.youtubeId || youtubeId(p.url || p.link);
      if (p.enabled === false || !yt || yt !== workId) continue;
      const each = Number(p.price) > 0 ? Number(p.price) : (VIDEO_KIND[yt] && VIDEO_INR[yt]) || KINDS[VIDEO_KIND[yt]]?.IN || 0;
      if (!each) return null;
      return { title: String(p.title || "Video"), ...quote(each, count, payFull, VIDEO_KIND[yt]) };
    }
  }
  return null;
}

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) return json(res, 503, { error: "Razorpay not configured" });
  const rzp = new Razorpay({ key_id: keyId, key_secret: keySecret });

  try {
    const { workId, count, payFull, orderId, paymentId, signature } = req.body || {};

    if (orderId) {
      const expected = crypto.createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest();
      const given = Buffer.from(String(signature || ""), "hex");
      if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
        return json(res, 400, { error: "Invalid payment signature" });
      }
      const [order, payment]: any[] = await Promise.all([rzp.orders.fetch(orderId), rzp.payments.fetch(paymentId)]);
      if (order.notes?.kind !== "booking") return json(res, 400, { error: "Not a booking" });
      const booking = {
        workId: order.notes.workId,
        title: order.notes.title,
        count: Number(order.notes.count),
        total: Number(order.notes.total),
        paid: Number(order.amount) / 100,
        paymentId,
        phone: String(payment.contact || ""),
        email: String(payment.email || ""),
        status: Number(order.amount) / 100 >= Number(order.notes.total) ? "fully paid" : "advance paid",
        at: new Date().toISOString(),
      };
      await adminDb().doc(`bookings/${orderId}`).set(booking, { merge: true });

      // The owner hears about it even if the client never opens WhatsApp.
      if (process.env.RESEND_API_KEY) {
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: process.env.EMAIL_FROM || "Your Editor Friend <onboarding@resend.dev>",
            to: [OWNER_EMAIL],
            subject: `New booking: Rs ${booking.paid} paid, ${booking.count} video(s)`,
            text: `${booking.count} x ${booking.title}\nTotal Rs ${booking.total}, paid now Rs ${booking.paid}\nPhone ${booking.phone}\nEmail ${booking.email}\nOrder ${orderId}\nPayment ${paymentId}\nhttps://www.youreditorfriend.in/portfolio?v=${booking.workId}`,
          }),
        }).catch(e => console.error("booking email failed:", e));
      }
      return json(res, 200, { ok: true });
    }

    // Rupee prices are for visitors in India. Vercel sets this header, the browser cannot.
    const from = String(req.headers["x-vercel-ip-country"] || "IN").toUpperCase();
    if (from !== "IN") return json(res, 403, { error: "Online booking is for India. Please book on WhatsApp." });
    const n = Number(count);
    if (!workId || !Number.isInteger(n) || n < 1 || n > 60) return json(res, 400, { error: "workId and count (1 to 60) are required" });
    const snap = await adminDb().doc("portfolio/data").get();
    const p = priceFor(snap.data() || {}, String(workId), n, payFull === true);
    if (!p) return json(res, 404, { error: "No fixed price for this video" });
    const order = await rzp.orders.create({
      amount: p.now * 100,
      currency: "INR",
      receipt: `book-${Date.now()}`,
      notes: { kind: "booking", workId: String(workId), title: p.title.slice(0, 200), count: String(n), total: String(p.total) },
    });
    return json(res, 200, { orderId: order.id, amount: order.amount, keyId });
  } catch (e) {
    console.error("book failed:", e);
    return json(res, 500, { error: "Booking failed" });
  }
}
