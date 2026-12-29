import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { RECENT } from '../src/lib/recentWorks';
import { categoryLabel, eachPrice, parsePortfolio, parseVideoLines, whatsappText, youtubeId } from '../src/lib/portfolio';
import { KINDS, kindPrice, marketFor, quote, rupeePrice, VIDEO_KIND } from '../src/lib/prices';
import { priceFor } from '../api/book';

assert.equal(youtubeId('https://youtube.com/shorts/cg--ED8zNDk'), 'cg--ED8zNDk');
assert.equal(youtubeId('https://youtu.be/NGMXnfw2QSw?x=1'), 'NGMXnfw2QSw');
assert.equal(youtubeId('https://www.youtube.com/watch?v=abcDEF12345'), 'abcDEF12345');
assert.equal(youtubeId(''), null);
assert.equal(categoryLabel('MOGRAPH (VERTICLE)'), categoryLabel('MOGRAPH (HORIZONTAL)'));

// India, half now and everything now
assert.deepEqual(quote(6000, 4), { full: 24000, total: 24000, percent: 0, saved: 0, now: 12000 });
assert.deepEqual(quote(6000, 4, true), { full: 24000, total: 24000, percent: 0, saved: 0, now: 24000 });
assert.deepEqual(quote(6000, 10), { full: 60000, total: 54000, percent: 10, saved: 6000, now: 27000 });
assert.deepEqual(quote(6000, 10, true), { full: 60000, total: 51000, percent: 15, saved: 9000, now: 51000 });
assert.equal(quote(6000, 20, true).percent, 20);

// User rule: no India video ends below the ₹800 market price, even with the largest discount
for (const k of Object.values(KINDS)) assert.ok(quote(k.IN, 20, true).total / 20 >= 800, k.name);

// Owner's rule, 2026-12-29: a 3D trip film is never under ₹15,000, also in a big order. 3D ads keep the usual discount
for (const n of [1, 5, 10, 20, 60]) for (const full of [false, true]) assert.equal(quote(KINDS.trip3d.IN, n, full, 'trip3d').total, 15000 * n);
assert.equal(eachPrice(parsePortfolio({}).prices['palakkad-trip'], marketFor('IN')), 15000);
assert.equal(eachPrice(parsePortfolio({}).prices['ueir-anchor-sale'], marketFor('IN')), 6000);
assert.equal(quote(6000, 10, false, 'blender').total, 54000);
// A film with a price of its own: that price in India, the price of its kind abroad
assert.deepEqual(['IN', 'LK', 'US'].map(c => eachPrice(parsePortfolio({}).prices['ottawa-home'], marketFor(c))), [4000, 13000, 90]);
assert.match(whatsappText(parsePortfolio({}).recent[0], 10, { kind: 'trip3d', exact: false }, marketFor('IN'), true), /from ₹1,50,000$/m);

// Countries
assert.equal(kindPrice('talking', marketFor('IN')), 1800);
assert.equal(kindPrice('talking', marketFor('AE')), 340);
assert.equal(kindPrice('talking', marketFor('SG')), 250);
assert.equal(kindPrice('talking', marketFor('MY')), 375);
assert.equal(kindPrice('talking', marketFor('US')), 90);
assert.equal(kindPrice('talking', marketFor('CA')), 125);
assert.deepEqual(['GB', 'FR', 'KW', 'QA', 'LK', 'ZZ'].map(c => marketFor(c).currency), ['GBP', 'EUR', 'USD', 'QAR', 'LKR', 'USD']);
assert.equal(rupeePrice(6000, marketFor('IN')), 6000);
for (const c of ['IN', 'LK', 'US', 'GB', 'CA', 'FR', 'AE', 'KW', 'SG', 'MY']) for (const k of Object.keys(KINDS)) assert.ok(kindPrice(k, marketFor(c)) > 0, `${k} ${c}`);
for (const k of Object.values(VIDEO_KIND)) assert.ok(KINDS[k], k);

const raw = {
  portfolio: [
    { label: 'REAL ESTATE', projects: [
      { title: 'a', link: 'https://youtube.com/shorts/wk4ezLigQ0Y?feature=share' },
      { title: 'b', link: 'https://youtu.be/bbbbbbbbbbb' }, { title: 'own price', link: 'https://youtu.be/V4oq96XTjeQ' },
      { title: 'off', enabled: false, link: 'https://youtu.be/ccccccccccc' }] },
    { label: 'NEW KIND', projects: [
      { id: 77, title: 'file', price: 7000, orientation: 'vertical', link: 'https://youtube.com/shorts/fffffffffff' }, { title: 'n', link: 'https://youtu.be/ddddddddddd' }] },
    { label: 'HIDDEN', enabled: false, projects: [{ title: 'h', link: 'https://youtu.be/eeeeeeeeeee' }] }],
};
const d = parsePortfolio(raw);
const IN = marketFor('IN');
assert.deepEqual(d.works.map(w => w.id), ['fffffffffff', 'wk4ezLigQ0Y', 'bbbbbbbbbbb', 'V4oq96XTjeQ', 'ddddddddddd']); // the one with an adding time first
assert.ok(d.categories.includes('Real estate') && d.categories.includes('New kind'));
// Owner's rule, 2026-12-27: Ueir Organic is never in "AI ads"; among the newest works only Blossam Deccors is.
for (const r of RECENT) if (r.id.startsWith('ueir-')) assert.equal(r.category, 'AI + 3D ads', r.id);
assert.deepEqual(RECENT.filter(r => r.category === 'AI ads').map(r => r.id), ['blossam']);
assert.equal(new Set(RECENT.map(r => r.id)).size, RECENT.length);
for (const r of RECENT) {
  assert.match(r.id, /^[\w-]{6,20}$/); // api/item-page.ts accepts only this
  assert.ok(KINDS[r.kind] && existsSync(`public/works/${r.id}.mp4`) && existsSync(`public/works/${r.id}.jpg`), r.id);
  assert.equal(priceFor(raw, r.id, 1), null); // "from" prices are never charged online
}
assert.deepEqual([eachPrice(d.prices.wk4ezLigQ0Y, IN), d.prices.wk4ezLigQ0Y.exact], [2500, true]);
assert.deepEqual([eachPrice(d.prices.bbbbbbbbbbb, IN), d.prices.bbbbbbbbbbb.exact], [3000, false]);
assert.equal(eachPrice(d.prices.fffffffffff, IN), 7000);
assert.equal(d.prices.ddddddddddd, undefined);
assert.match(whatsappText(d.works[1], 10, d.prices.wk4ezLigQ0Y, IN, true), /₹21,250 \(15% off included\)/);
assert.match(whatsappText(d.works[1], 1, d.prices.wk4ezLigQ0Y, marketFor('AE'), false), /AED 525/);
assert.doesNotMatch(whatsappText(d.works[0], 6, undefined, IN, false), /₹/);
// The server must charge exactly what the page shows, for every priced video.
for (const w of d.works) for (const n of [1, 4, 5, 10, 20, 60]) for (const full of [false, true]) {
  const shown = d.prices[w.id];
  const server = priceFor(raw, w.id, n, full);
  if (shown?.exact) {
    const q = quote(eachPrice(shown, IN), n, full);
    assert.deepEqual([server?.total, server?.now], [q.total, q.now], `${w.id} x${n}`);
  } else assert.equal(server, null);
}
assert.equal(priceFor(raw, 'eeeeeeeeeee', 1), null);
const lines = parseVideoLines('Offer ad | https://youtube.com/shorts/aaaaaaaaaaa | ₹6,000\n\nTitle | https://youtu.be/bbbbbbbbbbb\nno link here');
assert.deepEqual(lines.good.map(l => [l.title, l.price, l.orientation]), [['Offer ad', 6000, 'vertical'], ['Title', 0, 'horizontal']]);
assert.deepEqual(lines.bad, ['no link here']);
console.log('portfolio tests passed');
