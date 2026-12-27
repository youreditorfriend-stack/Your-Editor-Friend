// GET  /api/geo → { country: "FR" }
// Vercel adds x-vercel-ip-country to every request. The client uses this to
// show purchasing-power prices; /api/create-order reads the same header to
// charge, so a visitor can't pick a cheaper country by editing the request.
//
// POST /api/geo { code, text, page } → a visitor pressed a WhatsApp button.
// Saves leads/<code> with the country Vercel saw, so the owner can check who
// really wrote, whatever the message says. No IP address is kept.
//
// POST /api/geo { visit, who, part, events, meta } → what a visitor did (src/lib/behaviour.ts).
// Saves visits/<id>. Parts are only ever added, and Firestore's rules let no browser read, change or delete them.
// GET  /api/geo?works=1 → how often each video of the hire page was opened (o), watched in seconds (s) and asked for (a).
// The page puts the videos people like first (src/lib/interest.ts).
// They live here because Vercel Hobby allows 12 functions and all 12 are used.
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

function adminDb() {
  if (!getApps().length) {
    initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || "{}")) });
  }
  return getFirestore();
}

// Exported for the test. null = not a valid lead.
export function leadFrom(headers: any, body: any) {
  const code = String(body?.code || "");
  if (!/^[A-HJ-NP-Z2-9]{5}$/.test(code)) return null;
  const c = String(headers["x-vercel-ip-country"] || "").toUpperCase();
  return {
    code,
    country: /^[A-Z]{2}$/.test(c) ? c : "", // from the server only, never from the browser
    text: String(body.text || "").slice(0, 600),
    page: String(body.page || "").slice(0, 120),
  };
}

const hide = (s: string) => s.replace(/\S+@\S+/g, "(email)").replace(/(^|[^\w-])\+?\d[\d\s-]{7,}\d/g, "$1(number)");
const short = (v: unknown, n: number) => hide(String(v ?? "")).slice(0, n);

// Exported for the test. null = not a valid part of a visit.
export function visitFrom(headers: any, body: any) {
  const id = /^[0-9a-f]{16}$/;
  if (!id.test(body?.visit) || !id.test(body?.who) || !Number.isInteger(body.part) || body.part < 0 || body.part > 60) return null;
  if (!Array.isArray(body.events) || !body.events.length || body.events.length > 80) return null;
  if (/bot|crawl|spider/i.test(String(headers["user-agent"] || ""))) return null;
  const events = [];
  for (const e of body.events) {
    if (!Array.isArray(e) || !Number.isInteger(e[0]) || e[0] < 0 || !/^[a-z0-9_]{2,40}$/.test(e[1])) return null;
    events.push([e[0], e[1], short(e[2], 100)]);
  }
  const c = String(headers["x-vercel-ip-country"] || "").toUpperCase(), m = body.meta;
  return {
    visit: body.visit as string, who: body.who as string, country: /^[A-Z]{2}$/.test(c) ? c : "",
    part: JSON.stringify([body.part, events]), // one string per part: sending the same part twice saves it once
    meta: body.part === 0 && m ? { from: short(m.from, 80), again: m.again === true, screen: short(m.screen, 12), lang: short(m.lang, 12), device: short(m.device, 12), net: short(m.net, 8) } : null,
  };
}

// Exported for the test. What this part of a visit adds to the totals of the videos on the hire page.
export function worksIn(part: string) {
  const w: Record<string, { o?: number; s?: number; a?: number }> = {};
  for (const [, what, detail] of JSON.parse(part)[1]) {
    const [id, time] = String(detail).split(" | ");
    if (!/^work_(open|watch|ask)$/.test(what) || !/^[\w-]{6,20}$/.test(id)) continue;
    const x = (w[id] ||= {});
    if (what === "work_open") x.o = Math.min(5, (x.o || 0) + 1);
    else if (what === "work_ask") x.a = 1;
    else x.s = Math.min(300, (x.s || 0) + (parseInt(time, 10) || 0));
  }
  return w;
}

export default async function handler(req: any, res: any) {
  const send = (status: number, body: any) => res.status(status)
    .setHeader("Content-Type", "application/json")
    .setHeader("Cache-Control", "private, no-store")
    .send(JSON.stringify(body));

  if (req.method === "POST") {
    let body = req.body;
    try { if (typeof body === "string") body = JSON.parse(body); } catch { body = null; }
    if (body?.visit) {
      const v = visitFrom(req.headers, body);
      if (!v) return send(400, { error: "Bad visit" });
      const now = new Date().toISOString();
      try {
        const db = adminDb(), works = Object.entries(worksIn(v.part));
        if (works.length) await db.doc("stats/works").set({
          w: Object.fromEntries(works.map(([id, x]) => [id, Object.fromEntries(Object.entries(x).map(([k, n]) => [k, FieldValue.increment(n)]))])),
        }, { merge: true });
        await db.doc(`visits/${v.visit}`).set({
          id: v.visit, who: v.who, country: v.country, last: now, parts: FieldValue.arrayUnion(v.part), ...(v.meta ? { ...v.meta, start: now } : {}),
        }, { merge: true });
        return send(200, { ok: true });
      } catch (e) {
        console.error("visit save failed:", e);
        return send(500, { error: "Not saved" });
      }
    }
    const lead = leadFrom(req.headers, body);
    if (!lead) return send(400, { error: "Bad code" });
    try {
      await adminDb().doc(`leads/${lead.code}`).set({ ...lead, at: new Date().toISOString(), clicks: FieldValue.increment(1) }, { merge: true });
      return send(200, { ok: true });
    } catch (e) {
      console.error("lead save failed:", e);
      return send(500, { error: "Not saved" });
    }
  }

  if (req.query?.works) {
    try {
      const w = (await adminDb().doc("stats/works").get()).data()?.w || {};
      return res.status(200).setHeader("Content-Type", "application/json").setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=86400").send(JSON.stringify({ w }));
    } catch (e) {
      console.error("works stats failed:", e);
      return send(200, { w: {} });
    }
  }

  const raw = String(req.headers["x-vercel-ip-country"] || "").toUpperCase();
  return send(200, { country: /^[A-Z]{2}$/.test(raw) ? raw : "IN" });
}
