// GET  /api/geo → { country: "FR" }
// Vercel adds x-vercel-ip-country to every request. The client uses this to
// show purchasing-power prices; /api/create-order reads the same header to
// charge, so a visitor can't pick a cheaper country by editing the request.
//
// POST /api/geo { code, text, page } → a visitor pressed a WhatsApp button.
// Saves leads/<code> with the country Vercel saw, so the owner can check who
// really wrote, whatever the message says. No IP address is kept.
// It lives here because Vercel Hobby allows 12 functions and all 12 are used.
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

export default async function handler(req: any, res: any) {
  const send = (status: number, body: any) => res.status(status)
    .setHeader("Content-Type", "application/json")
    .setHeader("Cache-Control", "private, no-store")
    .send(JSON.stringify(body));

  if (req.method === "POST") {
    let body = req.body;
    try { if (typeof body === "string") body = JSON.parse(body); } catch { body = null; }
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

  const raw = String(req.headers["x-vercel-ip-country"] || "").toUpperCase();
  return send(200, { country: /^[A-Z]{2}$/.test(raw) ? raw : "IN" });
}
