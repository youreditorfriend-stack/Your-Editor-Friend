// POST /api/admin  { idToken, action }
// One admin-only endpoint for small dashboard tools, so the project stays
// under Vercel Hobby's 12-function limit.
//   action "r2-usage" → total size + file count of the Cloudflare R2 bucket,
//                        and the 8 biggest files.
//   action "leads"    → the latest 200 people who pressed a WhatsApp button,
//                        with the country the server saw (saved by geo.ts).
//   action "visits" { days } → what the latest 1000 visitors did (saved by geo.ts).
//   action "visits-backup" { key, since } → the same, oldest first, 300 at a time, for the daily copy on the
//                        owner's computer. That script sends its own key too.
//   action "offer-buyers" { owns } → saves who bought which title card on SuperProfile: { hash of the mail address:
//                        product ids }. create-order.ts opens those cards in My Library and gives the lower 2027
//                        offer price. Without owns: the count.
//   action "sheet-sales" { key, days } → paid Razorpay sales for the owner's
//                        Google Sheet (no customer details). Its script sends
//                        its own key instead of an idToken.
// NOTE: self-contained (no relative imports) — see create-order.ts.
import crypto from "crypto";
import { AwsClient } from "aws4fetch";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const ADMIN_EMAILS = ["youreditorfriend@gmail.com"];
const FIREBASE_API_KEY = "AIzaSyBqgmzrNelS701uQ1ngLvcoatUkcBuiRic";

// The five title cards. KEEP IN SYNC with TITLE_CARDS in src/config/titlecardPricing.ts.
const TITLE_CARD_IDS = ["product-1794393927890", "product-1784754373472", "product-1784320953849", "product-1784322492885", "product-1784318689091"];

async function assertAdmin(idToken?: string) {
  if (!idToken) throw new Error("Not signed in");
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken }),
  });
  if (!r.ok) throw new Error("Invalid sign-in");
  const user = (await r.json())?.users?.[0];
  const email = user?.email?.toLowerCase();
  if (!email || !user.emailVerified || !ADMIN_EMAILS.includes(email)) throw new Error("Not admin");
}

function json(res: any, status: number, body: any) {
  res.status(status).setHeader("Content-Type", "application/json").send(JSON.stringify(body));
}

const tag = (xml: string, name: string) => [...xml.matchAll(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, "g"))].map(m => m[1]);

async function r2Usage() {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) return { error: "R2 not configured" };
  const r2 = new AwsClient({ accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY, service: "s3", region: "auto" });
  let token = "", bytes = 0, count = 0, pages = 0, truncated = false;
  const files: { key: string; size: number }[] = [];
  const byFolder: Record<string, number> = {};
  do {
    const url = `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${R2_BUCKET}?list-type=2&max-keys=1000${token ? `&continuation-token=${encodeURIComponent(token)}` : ""}`;
    const r = await r2.fetch(url);
    if (!r.ok) return { error: `List failed (${r.status})` };
    const xml = await r.text();
    const keys = tag(xml, "Key"), sizes = tag(xml, "Size").map(Number);
    keys.forEach((k, i) => {
      const s = sizes[i] || 0; bytes += s; count++;
      const folder = k.split("/")[0] || "other"; byFolder[folder] = (byFolder[folder] || 0) + s;
      files.push({ key: k, size: s });
    });
    files.sort((a, b) => b.size - a.size).splice(8);
    truncated = tag(xml, "IsTruncated")[0] === "true";
    token = tag(xml, "NextContinuationToken")[0] || "";
    pages++;
  } while (truncated && token && pages < 30);
  const base = (R2_PUBLIC_URL || "").replace(/\/$/, "");
  return {
    bytes, count, byFolder, partial: truncated,
    biggest: files.map(f => ({ name: f.key.split("/").pop(), size: f.size, url: base ? `${base}/${f.key}` : "" })),
    freeLimitBytes: 10 * 1024 ** 3,
  };
}

// SHA-256 of the random key kept in the Google Sheet's script. The key has 244
// random bits, so its hash is safe in a public repo.
const SHEET_KEY_HASH = "b96f4aa9be190f36c23c4b5434a78bd7a4d78f98707167d8fde57781e51b85c6";

// Same idea for the backup script (website-agent/behaviour-backup, not in this repo).
const BACKUP_KEY_HASH = "e6be2544da14573b9247f96f0820e7b3af45740bff0acb3fe21695b0aa4a759e";

function keyFits(key: unknown, hash: string) {
  if (typeof key !== "string" || key.length < 32) return false;
  const got = crypto.createHash("sha256").update(key).digest();
  return crypto.timingSafeEqual(got, Buffer.from(hash, "hex"));
}

async function sheetSales(days: number) {
  const { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET } = process.env;
  if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) throw new Error("Razorpay not configured");
  const auth = "Basic " + Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString("base64");
  const from = Math.floor(Date.now() / 1000) - days * 86400;
  const sales: any[] = [];
  for (let skip = 0; ; skip += 100) {
    const r = await fetch(`https://api.razorpay.com/v1/orders?count=100&skip=${skip}&from=${from}&expand[]=payments`, { headers: { Authorization: auth } });
    if (!r.ok) throw new Error(`Razorpay orders failed (${r.status})`);
    const orders = (await r.json()).items || [];
    for (const o of orders) {
      const n = o.notes || {};
      if (!n.itemId) continue; // not a sale made by this site
      for (const p of o.payments?.items || []) {
        if (p.status !== "captured" && p.status !== "refunded") continue;
        sales.push({
          id: `WEB-${p.id}`,
          at: new Date(p.created_at * 1000).toISOString(),
          type: n.kind === "titlecard" ? "Service" : "Product",
          product: String(n.itemName || "").trim(),
          qty: 1,
          amount: p.amount / 100,
          fee: p.fee == null ? null : p.fee / 100, // includes GST
          refunded: (p.amount_refunded || 0) / 100,
          coupon: n.couponCode || "",
        });
      }
    }
    if (orders.length < 100) return { sales };
  }
}

function adminDb() {
  if (!getApps().length) {
    initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || "{}")) });
  }
  return getFirestore();
}

async function visits(days: number) {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const snap = await adminDb().collection("visits").where("last", ">=", since).orderBy("last", "desc").limit(1000).get();
  return { visits: snap.docs.map(d => d.data()) };
}

async function visitsBackup(since: string) {
  const snap = await adminDb().collection("visits").where("last", ">=", since).orderBy("last", "asc").limit(300).get();
  return { visits: snap.docs.map(d => d.data()), more: snap.size === 300 };
}

async function leads() {
  const snap = await adminDb().collection("leads").orderBy("at", "desc").limit(200).get();
  return { leads: snap.docs.map(d => d.data()) };
}

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });
  const { idToken, action } = req.body || {};
  if (action === "sheet-sales") {
    if (!keyFits(req.body.key, SHEET_KEY_HASH)) return json(res, 401, { error: "Not authorised" });
    try {
      return json(res, 200, await sheetSales(Math.min(Math.max(Number(req.body.days) || 45, 1), 730)));
    } catch (e) {
      console.error("sheet sales failed:", e);
      return json(res, 500, { error: "Failed" });
    }
  }
  if (action === "visits-backup") {
    if (!keyFits(req.body.key, BACKUP_KEY_HASH)) return json(res, 401, { error: "Not authorised" });
    const since = String(req.body.since || "2026-01-01");
    if (!/^\d{4}-\d\d-\d\d[\dT:.Z]*$/.test(since)) return json(res, 400, { error: "Bad date" });
    try {
      return json(res, 200, await visitsBackup(since));
    } catch (e) {
      console.error("visits backup failed:", e);
      return json(res, 500, { error: "Failed" });
    }
  }
  try { await assertAdmin(idToken); } catch { return json(res, 401, { error: "Not authorised" }); }
  try {
    if (action === "r2-usage") return json(res, 200, await r2Usage());
    if (action === "visits") return json(res, 200, await visits(Math.min(Math.max(Number(req.body.days) || 7, 1), 365)));
    if (action === "leads") return json(res, 200, await leads());
    if (action === "offer-buyers") {
      const { owns } = req.body, ref = adminDb().doc("private/offerBuyers");
      if (owns === undefined) { const d = await ref.get(); return json(res, 200, { count: Object.keys((d.exists && d.data()?.owns) || {}).length }); }
      const rows = owns && typeof owns === "object" ? Object.entries(owns) : [];
      const ok = ([h, ids]: [string, any]) => /^[0-9a-f]{64}$/.test(h) && Array.isArray(ids) && ids.length > 0 && ids.every(i => TITLE_CARD_IDS.includes(i));
      if (!rows.length || rows.length > 5000 || !rows.every(ok)) return json(res, 400, { error: "Bad list" });
      await ref.set({ owns, at: new Date().toISOString() });
      return json(res, 200, { count: rows.length });
    }
    return json(res, 400, { error: "Unknown action" });
  } catch (e: any) {
    console.error("admin api failed:", e);
    return json(res, 500, { error: "Failed" });
  }
}
