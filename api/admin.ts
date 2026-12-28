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
//   actions "links" / "save-links" { urls } → the private links of paid files ({ item id: link }).
//   actions "give" / "take" { uid, itemId } → a product for one customer, in the library and in entitlements.
//   action "lock-files" { go } → moves paid links out of the public store data and writes who owns what.
//                        Without go it only counts.
//   action "renew-files" { go } → copies paid files to new addresses. The old files stay.
//   action "offer-report" → the 2027 offer: who came, saw it, pressed buy, started an order, paid.
//   action "item-report" { itemId, days } → the same numbers for one product or course.
//   action "sheet-sales" { key, days } → paid Razorpay sales for the owner's
//                        Google Sheet (no customer details). Its script sends
//                        its own key instead of an idToken.
// NOTE: self-contained (no relative imports) — see create-order.ts.
import crypto from "crypto";
import { AwsClient } from "aws4fetch";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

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

const OFFER_ID = "bundle-titlecards-2027", OFFER_START = "2026-12-27", MOST_VISITS = 5000;
const indiaDay = (at: string | number) => new Date(new Date(at).getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);

// Exported for the test. People are counted once: by browser for visits, by Google account for orders.
type Look = (what: string, detail: string, page: string) => boolean;
export const OFFER_LOOK = {
  id: OFFER_ID,
  saw: ((what, d) => what === "see" && d === "offer") as Look,
  buy: ((what, d) => (what === "press" && /^Get all \d/.test(d)) || (/^buy_/.test(what) && /2027 offer/.test(d))) as Look,
};
export const itemLook = (id: string, name: string) => {
  // The recorder shortens and cleans names the same way (src/lib/behaviour.ts).
  const same = name.replace(/\s+/g, " ").trim().slice(0, 100), mine = (page: string) => page === `/products/${id}` || page === `/courses/${id}`;
  return {
    id,
    saw: ((what, d) => what === "page" && mine(d)) as Look,
    buy: ((what, d, page) => (what === "press" && mine(page) && /^(login (to (buy|get free)|&)|get it (now|free))/i.test(d)) || (/^buy_/.test(what) && !!same && d === same)) as Look,
  };
};

export function offerReport(visits: any[], orders: any[], users: Record<string, { name: string; email: string }>, of = OFFER_LOOK) {
  const came = new Set<string>(), saw = new Set<string>(), pressed = new Set<string>();
  const from = new Map<string, [Set<string>, Set<string>]>(), days = new Map<string, [Set<string>, Set<string>, Set<string>]>();
  const day = (d: string) => { if (!days.has(d)) days.set(d, [new Set(), new Set(), new Set()]); return days.get(d)!; };
  for (const v of visits) {
    const steps = (v.parts || []).flatMap((p: string) => { try { return JSON.parse(p)[1]; } catch { return []; } });
    let page = "", buy = false, look = false;
    for (const [, what, d] of steps) {
      if (what === "page") page = d;
      if (of.buy(what, String(d), page)) buy = look = true;
      else if (of.saw(what, String(d), page)) look = true;
    }
    came.add(v.who);
    if (!look) continue;
    const place = v.from || "unknown";
    if (!from.has(place)) from.set(place, [new Set(), new Set()]);
    saw.add(v.who); from.get(place)![0].add(v.who); day(indiaDay(v.start || v.last))[0].add(v.who);
    if (buy) { pressed.add(v.who); from.get(place)![1].add(v.who); }
  }
  const people = new Map<string, any>(), prices = new Map<number, number>();
  let income = 0, refunded = 0;
  for (const o of [...orders].sort((a, b) => a.created_at - b.created_at)) {
    const uid = o.notes?.uid, user = users[uid];
    if (o.notes?.itemId !== of.id || !uid || ADMIN_EMAILS.includes((user?.email || "").toLowerCase())) continue;
    const pays = o.payments?.items || [], good = pays.find((p: any) => p.status === "captured" || p.status === "refunded");
    const bad = pays.filter((p: any) => p.status === "failed").pop(), at = new Date((good || o).created_at * 1000).toISOString();
    const old = people.get(uid);
    day(indiaDay(o.created_at * 1000))[1].add(uid);
    if (good) {
      const amount = good.amount / 100;
      income += amount - (good.amount_refunded || 0) / 100; refunded += (good.amount_refunded || 0) / 100;
      prices.set(amount, (prices.get(amount) || 0) + 1); day(indiaDay(at))[2].add(uid);
    }
    const tries = (old?.tries || 0) + 1;
    if (old?.state === "paid" && !good) { old.tries = tries; continue; }
    people.set(uid, { uid, name: user?.name || "", email: user?.email || "", tries, at, amount: (good || o).amount / 100,
      state: good ? "paid" : bad ? "failed" : "left", reason: good ? "" : bad?.error_description || "" });
  }
  const all = [...people.values()].sort((a, b) => b.at.localeCompare(a.at)), paid = all.filter(p => p.state === "paid").length;
  return {
    came: came.size, saw: saw.size, pressed: pressed.size, ordered: all.length, paid, left: all.length - paid, income, refunded,
    prices: [...prices].sort((a, b) => b[1] - a[1]),
    from: [...from].map(([k, [s, p]]) => [k, s.size, p.size] as [string, number, number]).sort((a, b) => b[1] - a[1]).slice(0, 12),
    days: [...days].map(([k, [s, o, p]]) => [k, s.size, o.size, p.size]).sort((a, b) => String(b[0]).localeCompare(String(a[0]))),
    people: all.slice(0, 300),
  };
}

// Visits and orders since a day. Kept for a minute, so looking at many products does not read every visit each time.
const lastRead = new Map<string, { at: number; data: Promise<{ visits: any[]; orders: any[]; capped: boolean }> }>();
function readSince(day: string) {
  const old = lastRead.get(day);
  if (old && Date.now() - old.at < 60_000) return old.data;
  const { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET } = process.env;
  if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) throw new Error("Razorpay not configured");
  const auth = "Basic " + Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString("base64");
  const start = new Date(`${day}T00:00:00+05:30`);
  const readOrders = async () => {
    const all: any[] = [];
    for (let skip = 0; ; skip += 100) {
      const r = await fetch(`https://api.razorpay.com/v1/orders?count=100&skip=${skip}&from=${start.getTime() / 1000}&expand[]=payments`, { headers: { Authorization: auth } });
      if (!r.ok) throw new Error(`Razorpay orders failed (${r.status})`);
      const page = (await r.json()).items || [];
      all.push(...page.filter((o: any) => o.notes?.itemId));
      if (page.length < 100) return all;
    }
  };
  const data = Promise.all([
    adminDb().collection("visits").where("last", ">=", start.toISOString()).orderBy("last", "desc").limit(MOST_VISITS).get(), readOrders(),
  ]).then(([snap, orders]) => ({ visits: snap.docs.map((d: any) => d.data()), orders, capped: snap.size === MOST_VISITS }));
  lastRead.set(day, { at: Date.now(), data });
  data.catch(() => lastRead.delete(day));
  return data;
}

async function namesOf(orders: any[]) {
  const users: Record<string, any> = {};
  await Promise.all([...new Set(orders.map(o => o.notes.uid))].filter(isId).map(async uid => {
    const u = (await adminDb().doc(`users/${uid}`).get()).data() as any;
    users[uid] = { name: u?.name || "", email: u?.email || "" };
  }));
  return users;
}

async function loadOfferReport() {
  const { visits, orders, capped } = await readSince(OFFER_START);
  const mine = orders.filter(o => o.notes.itemId === OFFER_ID);
  return { ...offerReport(visits, mine, await namesOf(mine)), capped };
}

async function itemReport(itemId: string, days: number) {
  const db = adminDb(), since = indiaDay(Date.now() - (days - 1) * 86400_000);
  const [{ visits, orders, capped }, storeSnap] = await Promise.all([readSince(since), db.doc("store/data").get()]);
  const store = (storeSnap.data() || {}) as any;
  const item = [...(store.products || []), ...(store.courses || [])].find((x: any) => x.id === itemId);
  if (!item) throw new Error("No such product");
  let mine = orders.filter(o => o.notes.itemId === itemId);
  if (item.price === 0) {
    // Free things have no Razorpay order: the page notes each claim.
    const claims = await db.collection("checkoutEvents").where("itemId", "==", itemId).get();
    mine = claims.docs.map((d: any) => d.data()).filter((e: any) => e.stage === "free_claimed" && indiaDay(e.at) >= since).map((e: any) => {
      const created_at = Date.parse(e.at) / 1000;
      return { created_at, amount: 0, notes: { itemId, uid: e.uid }, payments: { items: [{ status: "captured", amount: 0, created_at }] } };
    });
  }
  const holding = new Set([...(store.bundles || []), { id: OFFER_ID, productIds: TITLE_CARD_IDS.slice(0, 4) }].filter((b: any) => b.productIds?.includes(itemId)).map((b: any) => b.id));
  const packs = orders.filter(o => holding.has(o.notes.itemId));
  const users = await namesOf([...mine, ...packs]);
  const inBundles = new Set(packs.filter(o => o.payments?.items?.some((p: any) => p.status === "captured") && !ADMIN_EMAILS.includes((users[o.notes.uid]?.email || "").toLowerCase())).map(o => o.notes.uid)).size;
  return { ...offerReport(visits, mine, users, itemLook(itemId, item.name || item.title || "")), capped, inBundles };
}

const isUrl = (u: any) => typeof u === "string" && u.length < 2000 && /^https?:\/\//.test(u);
const isId = (v: any) => typeof v === "string" && /^[\w:-]{1,128}$/.test(v);

async function links() {
  const d = await adminDb().doc("private/links").get();
  return { locked: !!(d.exists && d.data()?.locked), urls: (d.exists && d.data()?.urls) || {} };
}

async function setOwned(uid: string, itemId: string, on: boolean) {
  const db = adminDb(), store = ((await db.doc("store/data").get()).data() || {}) as any;
  const inside = [...(store.bundles || []), { id: "bundle-titlecards-2027", productIds: TITLE_CARD_IDS.slice(0, 4) }].find((b: any) => b.id === itemId)?.productIds || [];
  const ids = [itemId, ...(on ? inside : [])];
  const change = on ? FieldValue.arrayUnion(...ids) : FieldValue.arrayRemove(...ids);
  await db.doc(`entitlements/${uid}`).set({ items: change }, { merge: true });
  await db.doc(`users/${uid}`).set({ purchases: change }, { merge: true });
  return { ok: true };
}

// Order matters: first who owns what, then hide the links, so nobody who paid is locked out in between.
async function lockFiles(go: boolean) {
  const db = adminDb(), ref = db.doc("store/data");
  const store = ((await ref.get()).data() || {}) as any;
  const all = [...(store.products || []), ...(store.courses || [])];
  const free = new Set(all.filter((i: any) => i.price === 0).map((i: any) => i.id));
  const users = await db.collection("users").get();
  const owners: [string, string[]][] = [];
  let withoutPayment = 0;
  users.forEach((u: any) => {
    const d = u.data(), ids = (d.purchases || []).filter((i: any) => isId(i) && !i.includes("::") && !free.has(i));
    if (!ids.length) return;
    owners.push([u.id, ids]);
    if (!(d.payments || []).length) withoutPayment++;
  });
  // Only the first time: later, somebody could have added a product to their own library list.
  if ((await links()).locked) owners.length = withoutPayment = 0;
  const open = all.filter((i: any) => i.price > 0 && (i.downloadUrl || i.accessUrl));
  const report = { paidLinksStillPublic: open.length, peopleWithPaidItems: owners.length, ofThoseWithoutAnyPayment: withoutPayment, changed: go };
  if (!go) return report;

  for (let i = 0; i < owners.length; i += 400) {
    const batch = db.batch();
    owners.slice(i, i + 400).forEach(([uid, ids]) => batch.set(db.doc(`entitlements/${uid}`), { items: FieldValue.arrayUnion(...ids) }, { merge: true }));
    await batch.commit();
  }
  await db.runTransaction(async tx => {
    const now = ((await tx.get(ref)).data() || {}) as any, urls: Record<string, string> = {};
    const strip = (list: any[], field: string) => (list || []).map(i => {
      if (!(i.price > 0)) return i;
      if (i[field]) urls[i.id] = i[field];
      return { ...i, [field]: "", hasFile: !!i[field] || !!i.hasFile };
    });
    const products = strip(now.products, "downloadUrl"), courses = strip(now.courses, "accessUrl");
    // The way back: the two lists exactly as they were.
    if (Object.keys(urls).length) tx.set(db.doc(`private/storeBackup-${Date.now()}`), { products: now.products || [], courses: now.courses || [] });
    tx.set(db.doc("private/links"), { locked: true, urls }, { merge: true });
    tx.set(ref, { products, courses }, { merge: true });
  });
  return report;
}

async function renewFiles(go: boolean) {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET || !R2_PUBLIC_URL) return { error: "R2 not configured" };
  const { locked, urls } = await links();
  if (!locked) return { error: "Hide the paid links first" };
  const base = R2_PUBLIC_URL.replace(/\/$/, "") + "/", ref = adminDb().doc("private/links");
  const ours = Object.entries(urls as Record<string, string>).filter(([, u]) => u.startsWith(base));
  const report: any = { files: ours.length, storedElsewhere: Object.keys(urls).length - ours.length, renewed: 0, failed: [] as string[] };
  if (!go) return report;
  const r2 = new AwsClient({ accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY, service: "s3", region: "auto" });
  const path = (key: string) => key.split("/").map(encodeURIComponent).join("/");
  await Promise.all(ours.map(async ([id, url]) => {
    const old = decodeURIComponent(url.slice(base.length).split("?")[0]);
    const name = old.split("/").pop()!.replace(/^\d{13}-[a-z0-9]+-/, "");
    const key = `files/${crypto.randomBytes(16).toString("hex")}/${name}`;
    const r = await r2.fetch(`https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${R2_BUCKET}/${path(key)}`, {
      method: "PUT", headers: { "x-amz-copy-source": `/${R2_BUCKET}/${path(old)}` },
    });
    // S3 can answer 200 with an error inside.
    if (!r.ok || !(await r.text()).includes("<ETag>")) { report.failed.push(id); return; }
    await ref.set({ urls: { [id]: base + path(key) }, oldKeys: FieldValue.arrayUnion(old) }, { merge: true });
    report.renewed++;
  }));
  return report;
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
    if (action === "offer-report") return json(res, 200, await loadOfferReport());
    if (action === "item-report") {
      if (!isId(req.body.itemId)) return json(res, 400, { error: "Bad product" });
      return json(res, 200, await itemReport(req.body.itemId, Math.min(Math.max(Math.round(Number(req.body.days)) || 30, 1), 90)));
    }
    if (action === "links") return json(res, 200, await links());
    if (action === "save-links") {
      const { urls } = req.body, rows = urls && typeof urls === "object" ? Object.entries(urls) : [];
      if (!rows.length || !rows.every(([id, u]) => isId(id) && isUrl(u))) return json(res, 400, { error: "Bad link" });
      await adminDb().doc("private/links").set({ urls }, { merge: true });
      return json(res, 200, { ok: true });
    }
    if (action === "give" || action === "take") {
      const { uid, itemId } = req.body;
      if (!isId(uid) || !isId(itemId)) return json(res, 400, { error: "Bad customer or product" });
      return json(res, 200, await setOwned(uid, itemId, action === "give"));
    }
    if (action === "lock-files") return json(res, 200, await lockFiles(req.body.go === true));
    if (action === "renew-files") return json(res, 200, await renewFiles(req.body.go === true));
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
