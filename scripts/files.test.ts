// Runs the real server code against a fake database: a paid file's link reaches only people who paid.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { mock } from 'node:test';

const base = 'https://files.test', link = (n: string) => `${base}/files/1784322492885-ab12cd34-${n}.zip`;
const LEO = 'product-1784754373472', RJ = 'product-1784318689091', KARUPPU = 'product-1784320953849';
const fresh = () => ({
  'store/data': { pages: [{ id: 'keep' }],
    products: [{ id: LEO, name: 'Leo', price: 299, downloadUrl: link('leo') }, { id: RJ, name: 'RJ', price: 149, downloadUrl: link('rj') },
      { id: KARUPPU, name: 'K', price: 149, downloadUrl: 'https://drive.test/k' }, { id: 'free-1', name: 'F', price: 0, downloadUrl: link('free') }],
    courses: [{ id: 'course-1', title: 'C', price: 999, accessUrl: 'https://yt.test/c' }] },
  'store/titlecard': {},
  'users/paid': { purchases: [LEO, 'free-1', `${RJ}::free`], payments: [{ itemId: LEO }] }, 'users/gift': { purchases: [RJ] },
  'users/nobody': { purchases: ['free-1'] }, 'users/thief': { purchases: [] },
} as Record<string, any>);
let docs = fresh();
const op = (kind: string) => (...v: any[]) => ({ [kind]: v });
const merge = (old: any, v: any): any => {
  if (v?.union) return [...new Set([...(old || []), ...v.union])];
  if (v?.remove) return (old || []).filter((x: any) => !v.remove.includes(x));
  if (v && typeof v === 'object' && !Array.isArray(v)) return Object.fromEntries([...new Set([...Object.keys(old || {}), ...Object.keys(v)])].map(k => [k, k in v ? merge(old?.[k], v[k]) : old[k]]));
  return v;
};
const put = (p: string, v: any, o?: any) => { docs[p] = merge(o?.merge ? docs[p] : undefined, v); };
const snap = (p: string) => ({ id: p.split('/')[1], exists: !!docs[p], data: () => docs[p] && structuredClone(docs[p]) });
const ref = (p: string) => ({ p, get: async () => snap(p), set: async (v: any, o: any) => put(p, v, o) });
const db = {
  doc: ref,
  collection: (c: string) => ({ get: async () => Object.keys(docs).filter(p => p.startsWith(`${c}/`)).map(snap) }),
  batch: () => { const w: any[] = []; return { set: (r: any, v: any, o: any) => w.push([r.p, v, o]), commit: async () => w.forEach(x => put(...(x as [string, any, any]))) }; },
  runTransaction: async (f: any) => { const w: any[] = []; const r = await f({ get: (x: any) => x.get(), set: (x: any, v: any, o: any) => w.push([x.p, v, o]) }); w.forEach(x => put(...(x as [string, any, any]))); return r; },
};
const orders: Record<string, any> = {};
class Razorpay { orders = { create: async (o: any) => (orders[`o${Object.keys(orders).length}`] = { ...o, id: `o${Object.keys(orders).length}` }), fetch: async (id: string) => orders[id] }; }
mock.module('razorpay', { defaultExport: Razorpay });
mock.module('firebase-admin/app', { namedExports: { cert: () => ({}), getApps: () => [1], initializeApp: () => ({}) } });
mock.module('firebase-admin/firestore', { namedExports: { getFirestore: () => db, FieldValue: { arrayUnion: op('union'), arrayRemove: op('remove') } } });
mock.module('../src/firebase', { namedExports: { auth: {}, db: {} } });
const copies: string[] = [];
let copyWorks = true;
mock.module('aws4fetch', { namedExports: { AwsClient: class { async fetch(u: string, o: any) { copies.push(`${o.headers['x-amz-copy-source']} > ${u}`); return { ok: true, text: async () => (copyWorks ? '<ETag>1</ETag>' : '<Error/>') }; } } } });
Object.assign(process.env, { RAZORPAY_KEY_ID: 'test', RAZORPAY_KEY_SECRET: 'test', R2_ACCOUNT_ID: 'a', R2_ACCESS_KEY_ID: 'a', R2_SECRET_ACCESS_KEY: 'a', R2_BUCKET: 'b', R2_PUBLIC_URL: `${base}/`, RESEND_API_KEY: 'x' });
const mails: any[] = [];
const people = ['paid', 'gift', 'nobody', 'thief', 'buyer', 'sp'];
globalThis.fetch = (async (u: any, o: any) => {
  const body = JSON.parse(o.body);
  if (String(u).includes('resend')) { mails.push(body); return { ok: true, json: async () => ({}) }; }
  const t = body.idToken, user = t === 'admin' ? { localId: 'admin', email: 'youreditorfriend@gmail.com', emailVerified: true } : people.includes(t) && { localId: t, email: `${t}@b.test`, emailVerified: true };
  return { ok: !!user, json: async () => ({ users: user ? [user] : [] }) };
}) as any;
const call = async (h: any, body: any) => {
  const out: any = {};
  const res = { status: (s: number) => { out.status = s; return res; }, setHeader: () => res, send: (b: string) => { Object.assign(out, JSON.parse(b)); } };
  await h({ method: 'POST', headers: { 'x-vercel-ip-country': 'IN' }, body }, res);
  return out;
};
const [createOrder, verify, admin, titlecard] = (await Promise.all([import('../api/create-order'), import('../api/verify-payment'), import('../api/admin'), import('../api/titlecard')])).map(m => m.default);
const { offerHash } = await import('../src/lib/offerHash');
const get = (who: string | undefined, itemId: string) => call(createOrder, { action: 'download', itemId, idToken: who });
const boss = (action: string, extra = {}, idToken = 'admin') => call(admin, { action, idToken, ...extra });

// Admin only
for (const a of ['links', 'save-links', 'give', 'take', 'lock-files', 'renew-files']) assert.equal((await boss(a, { go: true }, 'paid')).status, 401, a);

// Check changes nothing; then lock
let before = structuredClone(docs);
let r = await boss('lock-files');
assert.deepEqual([r.paidLinksStillPublic, r.peopleWithPaidItems, r.ofThoseWithoutAnyPayment, r.changed], [4, 2, 1, false]);
assert.deepEqual(docs, before);
docs['private/offerBuyers'] = { owns: { [await offerHash('sp@b.test')]: [KARUPPU] } };
assert.equal((await boss('lock-files', { go: true })).status, 200);
const pub = JSON.stringify(docs['store/data']);
for (const s of ['leo', 'rj.zip', 'drive.test', 'yt.test']) assert.ok(!pub.includes(s), s);
assert.ok(pub.includes(link('free')) && pub.includes('"hasFile":true') && pub.includes('keep'));
const backup = Object.keys(docs).find(p => p.startsWith('private/storeBackup-'))!;
assert.deepEqual(docs[backup].products, before['store/data'].products);

// Who gets what
assert.equal((await get('paid', LEO)).url, link('leo'));
assert.equal((await get('gift', RJ)).url, link('rj'));
assert.equal((await get('sp', KARUPPU)).url, 'https://drive.test/k');
assert.equal((await get('nobody', 'free-1')).url, link('free'));
for (const [who, id, status] of [['paid', RJ, 403], ['sp', LEO, 403], ['nobody', LEO, 403], [undefined, LEO, 401], ['fake', LEO, 401], ['paid', 'no-such', 404], ['paid', '', 400]] as const) {
  const x = await get(who, id); assert.equal(x.status, status, `${who} ${id}`); assert.equal(x.url, undefined);
}
// Adding a product to your own library list opens nothing, not even after the owner locks again
docs['users/thief'] = { purchases: [LEO, RJ, KARUPPU, 'course-1'], payments: [{ itemId: LEO }] };
assert.equal((await get('thief', LEO)).status, 403);
await boss('lock-files', { go: true });
assert.equal((await get('thief', LEO)).status, 403);
assert.equal((await get('paid', LEO)).url, link('leo'));
const editPrice = async (who: string) => (await call(titlecard, { action: 'create-order', simple: true, card: 'leo', idToken: who, big: 'JANISH' })).amount;
assert.ok(await editPrice('paid') < await editPrice('nobody'));
assert.equal(await editPrice('thief'), await editPrice('nobody'));

// A new payment opens the file, and the mail does not carry the link
docs['users/buyer'] = { email: 'buyer@b.test', name: 'B' };
const o = await call(createOrder, { itemId: LEO, uid: 'buyer' });
assert.equal((await get('buyer', LEO)).status, 403);
const sign = (id: string) => crypto.createHmac('sha256', 'test').update(`${id}|p1`).digest('hex');
assert.notEqual((await call(verify, { orderId: o.orderId, paymentId: 'p1', signature: 'bad' })).status, 200);
assert.equal((await get('buyer', LEO)).status, 403);
assert.equal((await call(verify, { orderId: o.orderId, paymentId: 'p1', signature: sign(o.orderId) })).status, 200);
assert.equal((await get('buyer', LEO)).url, link('leo'));
assert.equal((await get('buyer', RJ)).status, 403);
// Asked again (the answer got lost): still fine, recorded once, one mail
const sent = mails.length;
assert.equal((await call(verify, { orderId: o.orderId, paymentId: 'p1', signature: sign(o.orderId) })).status, 200);
assert.equal(docs['users/buyer'].payments.length, 1); assert.equal(mails.length, sent);
assert.ok(mails.length && !JSON.stringify(mails).includes('files.test'));

// The offer in numbers
const { offerReport } = await import('../api/admin');
const visit = (who: string, from: string, last: string, ...steps: any[]) => ({ who, from, last, parts: [JSON.stringify([0, steps])] });
const see = [1, 'see', 'offer'], press = [2, 'press', 'Get all 4 title cards'], OFFER = 'bundle-titlecards-2027';
const order = (user: string, t: number, amount: number, ...items: any[]) => ({ created_at: t, amount, notes: { uid: user, itemId: OFFER }, payments: { items } });
const t0 = Date.parse('2026-12-27T19:00:00Z') / 1000; // already the 28th in India
const rep = offerReport([
  visit('a', 'instagram.com', '2026-12-27T10:00:00Z', see), visit('a', 'instagram.com', '2026-12-28T10:00:00Z', see, press),
  visit('b', 'direct', '2026-12-28T10:00:00Z', see), visit('c', 'direct', '2026-12-28T10:00:00Z', [1, 'page', '/hire']),
  visit('d', 'direct', '2026-12-28T10:00:00Z', [3, 'buy_started', '4 title cards, 2027 offer']), { who: 'e', last: '2026-12-28T10:00:00Z', parts: ['broken'] },
], [
  order('u1', t0, 29900, { status: 'failed', error_description: 'Bank down', created_at: t0, amount: 29900 }),
  order('u1', t0 + 60, 29900, { status: 'captured', amount: 29900, created_at: t0 + 90 }), order('u1', t0 + 600, 29900),
  order('u2', t0, 24900), order('u3', t0, 29900, { status: 'failed', error_description: 'Declined', created_at: t0, amount: 29900 }),
  order('u4', t0, 24900, { status: 'refunded', amount: 24900, amount_refunded: 24900, created_at: t0 }),
  order('boss', t0, 100, { status: 'captured', amount: 100, created_at: t0 }), { ...order('u5', t0, 5), notes: { uid: 'u5', itemId: LEO } },
], { u1: { name: 'One', email: '1@b.test' }, boss: { name: '', email: 'youreditorfriend@gmail.com' } });
assert.deepEqual([rep.came, rep.saw, rep.pressed, rep.ordered, rep.paid, rep.left, rep.income, rep.refunded], [5, 3, 2, 4, 2, 2, 299, 249]);
assert.deepEqual(rep.from, [['direct', 2, 1], ['instagram.com', 1, 1]]);
assert.deepEqual(rep.days, [['2026-12-28', 3, 4, 2], ['2026-12-27', 1, 0, 0]]);
const one = rep.people.find(p => p.uid === 'u1');
assert.deepEqual([one.state, one.tries, one.name, one.reason], ['paid', 3, 'One', '']);
assert.deepEqual(['u2', 'u3'].map(u => rep.people.find(p => p.uid === u).state), ['left', 'failed']);
assert.equal((await boss('offer-report', {}, 'paid')).status, 401);

// One product in numbers: its own page, its own buttons, its own orders
const { itemLook } = await import('../api/admin');
const leoLook = itemLook(LEO, 'Leo  Title Card');
const lr = offerReport([
  visit('a', 'direct', '2026-12-28T10:00:00Z', [0, 'page', `/products/${LEO}`], [4, 'press', 'Login to buy']),
  visit('b', 'direct', '2026-12-28T10:00:00Z', [0, 'page', `/products/${LEO}`], [2, 'press', 'My Library']),
  visit('c', 'direct', '2026-12-28T10:00:00Z', [0, 'page', `/products/${RJ}`], [2, 'press', 'Login to buy']),
  visit('d', 'direct', '2026-12-28T10:00:00Z', [0, 'page', '/'], [2, 'buy_started', 'Leo Title Card']),
], [{ ...order('u5', t0, 29900, { status: 'captured', amount: 29900, created_at: t0 }), notes: { uid: 'u5', itemId: LEO } }, order('u6', t0, 1)], {}, leoLook);
assert.deepEqual([lr.came, lr.saw, lr.pressed, lr.ordered, lr.paid, lr.income], [4, 3, 2, 1, 1, 299]);

// The whole way through the server, for a paid and a free product
const asked = globalThis.fetch, sec = Math.floor(Date.now() / 1000) - 5, fire = db.collection;
globalThis.fetch = (async (u: any, o: any) => String(u).includes('api.razorpay.com')
  ? { ok: true, json: async () => ({ items: [{ created_at: sec, amount: 29900, notes: { uid: 'buyer', itemId: OFFER }, payments: { items: [{ status: 'captured', amount: 29900, created_at: sec }] } }, { created_at: sec, amount: 14900, notes: { uid: 'gift', itemId: KARUPPU }, payments: { items: [] } }] }) }
  : asked(u, o)) as any;
const nowIso = new Date().toISOString();
(db as any).collection = (c: string) => {
  const rows = c === 'visits' ? [visit('a', 'direct', nowIso, [0, 'page', `/products/${KARUPPU}`])] : c === 'checkoutEvents' ? [{ uid: 'paid', stage: 'free_claimed', at: nowIso }, { uid: 'paid', stage: 'free_failed', at: nowIso }] : [];
  const q: any = { where: () => q, orderBy: () => q, limit: () => q, get: async () => ({ size: rows.length, docs: rows.map(d => ({ data: () => d })) }) };
  return q;
};
const kr = await boss('item-report', { itemId: KARUPPU, days: 7 }), fr = await boss('item-report', { itemId: 'free-1', days: 7 }), or = await boss('offer-report');
assert.deepEqual([kr.saw, kr.ordered, kr.paid, kr.left, kr.inBundles], [1, 1, 0, 1, 1]);
assert.deepEqual([fr.paid, fr.income, fr.people.length], [1, 0, 1]);
assert.deepEqual([or.paid, or.income, or.people[0].email], [1, 299, 'buyer@b.test']);
assert.equal((await boss('item-report', { itemId: '../x' })).status, 400);
assert.equal((await boss('item-report', { itemId: LEO }, 'paid')).status, 401);
db.collection = fire; globalThis.fetch = asked;

// Admin gives and takes
await boss('give', { uid: 'nobody', itemId: RJ });
assert.equal((await get('nobody', RJ)).status, 200); assert.ok(docs['users/nobody'].purchases.includes(RJ));
await boss('take', { uid: 'nobody', itemId: RJ });
assert.equal((await get('nobody', RJ)).status, 403); assert.ok(!docs['users/nobody'].purchases.includes(RJ));
await boss('give', { uid: 'nobody', itemId: 'bundle-titlecards-2027' });
assert.equal((await get('nobody', LEO)).status, 200); assert.equal((await get('nobody', RJ)).status, 403);

// New addresses: a failed copy keeps the old link, links stored elsewhere stay, old files are not touched
copyWorks = false;
r = await boss('renew-files', { go: true });
assert.deepEqual([r.renewed, r.failed.length, r.storedElsewhere], [0, 2, 2]); assert.equal((await get('paid', LEO)).url, link('leo'));
copyWorks = true;
r = await boss('renew-files', { go: true });
assert.deepEqual([r.renewed, r.failed.length], [2, 0]);
const now = (await get('paid', LEO)).url;
assert.match(now, /^https:\/\/files\.test\/files\/[0-9a-f]{32}\/leo\.zip$/);
assert.equal((await get('sp', KARUPPU)).url, 'https://drive.test/k');
assert.equal(docs['private/links'].oldKeys.length, 2); assert.ok(docs['private/links'].locked);
assert.equal((await boss('save-links', { urls: { [LEO]: 'javascript:1' } })).status, 400);

// The admin page never writes a paid link into the public data
const { withLinks, withoutLinks } = await import('../src/lib/adminFiles');
const shown = withLinks(docs['store/data'].products, docs['private/links']);
assert.equal(shown[0].downloadUrl, now);
const saved = withoutLinks(shown);
assert.equal(saved.items[0].downloadUrl, ''); assert.equal(saved.items[0].hasFile, true); assert.equal(saved.urls[LEO], now);
assert.equal(saved.items[3].downloadUrl, link('free'));
assert.equal(withoutLinks(docs['store/data'].courses).items[0].accessUrl, '');
assert.equal(withLinks(docs['store/data'].courses, docs['private/links'])[0].accessUrl, 'https://yt.test/c');
// The lists every visitor gets: no paid link, no admin password; not kept by Vercel when the database fails
const page = (await import('../api/item-page')).default;
const list = async (kind: string) => {
  const out: any = { h: {} };
  const res: any = { status: (s: number) => { out.status = s; return res; }, setHeader: (k: string, v: string) => { out.h[k] = v; return res; }, send: (b: string) => { out.body = b; } };
  await page({ query: { kind }, headers: {} }, res);
  return out;
};
docs['portfolio/data'] = { portfolio: [{ id: 'c' }], adminPassword: 'secret-word' };
const shop = await list('store'), work = await list('portfolio');
assert.equal(shop.status, 200); assert.ok(JSON.parse(shop.body).data.products.length === 4 && !shop.body.includes('drive.test'));
assert.match(shop.h['Cache-Control'], /s-maxage=60/);
assert.ok(work.body.includes('"portfolio"') && !work.body.includes('secret-word'));
delete docs['store/data'];
const down = await list('store');
assert.equal(down.status, 503); assert.equal(down.h['Cache-Control'], 'no-store');
console.log('paid file tests passed');
process.exit(0);
