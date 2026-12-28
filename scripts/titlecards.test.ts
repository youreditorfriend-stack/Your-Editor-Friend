// Runs the real order code with a fake Razorpay and Firestore, so the price shown is the price charged.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { mock } from 'node:test';
import { OFFER_BUNDLE, PROJECT_FILE, TITLE_CARDS } from '../src/config/titlecardPricing';

const ids = Object.fromEntries(TITLE_CARDS.map(c => [c.key, c.productId]));
const docs: Record<string, any> = {
  // The Scene price saved in the admin panel is still the old one: the code must win.
  'store/data': { products: [[ids.scene, 149], [ids.leo, 299], [ids.karuppu, 149], [ids.madharasi, 299], [ids.rj, 149]].map(([id, price]) => ({ id, price, name: String(id) })) },
  'store/titlecard': { fileProductId: ids.scene, booked: 5 },
  'users/new': {}, 'users/owner': { purchases: [ids.scene] },
};
const orders: Record<string, any> = {};
const ref = (p: string) => ({ p, get: async () => ({ exists: !!docs[p], data: () => docs[p] }), set: async (v: any) => { docs[p] = { ...docs[p], ...v }; } });
const db = {
  doc: ref,
  runTransaction: (f: any) => f({ get: (r: any) => r.get(), set: (r: any, v: any) => { docs[r.p] = { ...docs[r.p], ...v }; } }),
};
class Razorpay {
  orders = {
    create: async (o: any) => (orders[`order_${Object.keys(orders).length}`] = { ...o, id: `order_${Object.keys(orders).length}` }),
    fetch: async (id: string) => orders[id],
  };
}
mock.module('razorpay', { defaultExport: Razorpay });
mock.module('firebase-admin/app', { namedExports: { cert: () => ({}), getApps: () => [1], initializeApp: () => ({}) } });
mock.module('firebase-admin/firestore', { namedExports: { getFirestore: () => db, FieldValue: { arrayUnion: (...v: any[]) => v } } });
process.env.RAZORPAY_KEY_ID = 'test'; process.env.RAZORPAY_KEY_SECRET = 'test'; delete process.env.RESEND_API_KEY;
let uid = 'new';
globalThis.fetch = (async () => ({ ok: true, json: async () => ({ users: [{ localId: uid, email: 'a@b.test' }] }) })) as any;

const call = async (handler: any, body: any) => {
  const out: any = {};
  const res = { status: (s: number) => { out.status = s; return res; }, setHeader: () => res, send: (b: string) => { Object.assign(out, JSON.parse(b)); } };
  await handler({ method: 'POST', headers: { 'x-vercel-ip-country': 'IN' }, body }, res);
  return out;
};
const pay = (orderId: string) => ({ orderId, paymentId: 'pay_1', signature: crypto.createHmac('sha256', 'test').update(`${orderId}|pay_1`).digest('hex') });

const createOrder = (await import('../api/create-order')).default;
const titlecard = (await import('../api/titlecard')).default;
const verify = (await import('../api/verify-payment')).default;

// Templates and the offer
assert.equal((await call(createOrder, { itemId: ids.scene, uid })).amount, PROJECT_FILE.price * 100);
assert.equal((await call(createOrder, { itemId: ids.leo, uid })).amount, 29900);
const offer = await call(createOrder, { itemId: OFFER_BUNDLE.id, uid });
assert.equal(offer.amount, OFFER_BUNDLE.price * 100);
assert.equal((await call(verify, pay(offer.orderId))).status, 200);
assert.deepEqual([...docs['users/new'].purchases].sort(), [OFFER_BUNDLE.id, ...OFFER_BUNDLE.productIds].sort());
docs['users/new'] = {};

// The offer ends by itself: not sold after the end, but an order made in time still unlocks
const late = await call(createOrder, { itemId: OFFER_BUNDLE.id, uid });
const realNow = Date.now;
Date.now = () => new Date(OFFER_BUNDLE.endsAt).getTime() - 1000;
assert.equal(OFFER_BUNDLE.enabled, true);
Date.now = () => new Date(OFFER_BUNDLE.endsAt).getTime() + 10 * 60_000;
assert.equal(OFFER_BUNDLE.enabled, false);
assert.equal((await call(createOrder, { itemId: OFFER_BUNDLE.id, uid })).status, 404);
assert.equal((await call(createOrder, { itemId: ids.leo, uid })).amount, 29900);
assert.equal((await call(verify, pay(late.orderId))).status, 200);
assert.ok(docs['users/new'].purchases.includes(OFFER_BUNDLE.id));
Date.now = realNow;
docs['users/new'] = {};

// Edits: every card priced on the page is charged that price; the others cannot be paid for here
const edit = (card: string) => call(titlecard, { action: 'create-order', simple: true, card, idToken: 'x', big: 'JANISH' });
for (const c of TITLE_CARDS) {
  uid = 'new';
  const o = await edit(c.key);
  if (!c.editPrice) { assert.equal(o.status, 400, c.key); continue; }
  assert.equal(o.amount, c.editPrice * 100, c.key);
  docs['users/new'] = {};
  const paid = await call(verify, pay(o.orderId));
  assert.equal(paid.status, 200);
  assert.deepEqual(docs['users/new'].purchases, [c.productId]);
  assert.equal(docs[`editOrders/${paid.titlecard.id}`].cardName, c.name);
}
uid = 'owner';
assert.equal((await edit('scene')).amount, (599 - PROJECT_FILE.price) * 100);
// Every template owner pays the difference; the 4-card offer gives none
for (const c of TITLE_CARDS) {
  docs['users/owner'] = { purchases: [c.productId] };
  const file = c.key === 'scene' ? PROJECT_FILE.price : docs['store/data'].products.find((p: any) => p.id === c.productId).price;
  assert.equal((await edit(c.key)).amount, (c.editPrice! - file) * 100, c.key);
  docs['users/owner'] = { purchases: [OFFER_BUNDLE.id, ...OFFER_BUNDLE.productIds] };
  assert.equal((await edit(c.key)).amount, c.editPrice! * 100, c.key);
}
assert.equal((await edit('constructor')).status, 400);

// Past buyers pay 50 less for the offer, only on the account that bought, and nothing sent by the page can fake it
const { offerHash, salesFrom } = await import('../src/lib/offerHash');
const signedIn = globalThis.fetch;
const accounts: Record<string, any> = {
  buyer: { localId: 'buyer', email: 'b@b.test', emailVerified: true }, sp: { localId: 'sp', email: 'Ra.Vi+x@gmail.com', emailVerified: true },
  unverified: { localId: 'unverified', email: 'ravi@gmail.com', emailVerified: false }, other: { localId: 'other', email: 'o@b.test', emailVerified: true },
};
globalThis.fetch = (async (_: any, o: any) => { const a = accounts[JSON.parse(o.body).idToken]; return { ok: !!a, json: async () => ({ users: a ? [a] : [] }) }; }) as any;
docs['users/buyer'] = { payments: [{ itemId: ids.rj }] };
docs['users/sp'] = {}; docs['users/unverified'] = {};
docs['users/other'] = { purchases: [ids.scene], payments: [{ itemId: 'course-1' }] };
docs['private/offerBuyers'] = { owns: { [await offerHash('ravi@gmail.com')]: [ids.karuppu, ids.rj], [await offerHash('n@b.test')]: [ids.leo] } };
accounts.fresh = { localId: 'fresh', email: 'n@b.test', emailVerified: true, displayName: 'N', photoUrl: 'p' };
const full = OFFER_BUNDLE.price, less = full - 50;
const shown = async (idToken?: string) => (await call(createOrder, { action: 'offer-price', idToken })).price;
const charged = async (who: string, idToken?: string, itemId = OFFER_BUNDLE.id) => (await call(createOrder, { itemId, uid: who, idToken })).amount / 100;
for (const [who, want] of [['buyer', less], ['sp', less], ['unverified', full], ['other', full], ['fresh', less]] as const) {
  assert.equal(await shown(who), want, who);
  assert.equal(await charged(who, who), want, who);
}
assert.equal(await shown(), full); assert.equal(await shown('fake'), full);
assert.equal(await charged('buyer'), full);             // no proof of who it is
assert.equal(await charged('buyer', 'fake'), full);
assert.equal(await charged('other', 'buyer'), full);    // somebody else's sign-in
assert.equal(await charged('buyer', 'buyer', ids.leo), 299); // only the offer is cheaper
// SuperProfile cards are in the library, for a new account too; nobody else got anything
assert.deepEqual(docs['users/sp'].purchases, [ids.karuppu, ids.rj]);
assert.deepEqual(docs['users/fresh'], { uid: 'fresh', email: 'n@b.test', name: 'N', photo: 'p', purchases: [ids.leo] });
assert.equal(docs['users/unverified'].purchases, undefined);
assert.deepEqual(docs['users/other'].purchases, [ids.scene]);
assert.deepEqual(salesFrom('A@b.co\tRJ Balaji Title Card (Karuppu Movie Inspired) | After Effects\na@b.co, Thalapathy Vijay Title card (Karuppu surya inspiration)\nleo@b.co, School intro\n'),
  { owns: { 'a@b.co': [ids.rj, ids.karuppu] }, skipped: ['leo@b.co, School intro'] });
globalThis.fetch = signedIn;
console.log('title card tests passed');
process.exit(0);
