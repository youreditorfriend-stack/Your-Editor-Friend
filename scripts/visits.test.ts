// Recorder, server, admin report and the daily backup, with a fake Firestore and a local server.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { visitFrom, worksIn } from '../api/geo';
import { clean } from '../src/lib/behaviour';
import { favouriteFirst, rankWorks } from '../src/lib/interest';
import { KIND_TA, NEEDS, needFor } from '../src/lib/needs';
import { KINDS } from '../src/lib/prices';
import { report } from '../src/lib/visitReport';

const hex = (n: number) => n.toString(16).padStart(16, '0');
const body = { visit: hex(1), who: hex(2), part: 0, events: [[0, 'page', '/products/product-1784321049494'], [3, 'press', 'Call +91 98765 43210 or a@b.com']], meta: { from: 'instagram.com', again: false, device: 'Android' } };
const v = visitFrom({ 'x-vercel-ip-country': 'IN' }, body)!;
assert.deepEqual(JSON.parse(v.part)[1], [[0, 'page', '/products/product-1784321049494'], [3, 'press', 'Call (number) or (email)']]);
assert.equal(clean('/products/product-1784321049494'), '/products/product-1784321049494');
assert.equal(clean('98765 43210'), '(number)');
for (const bad of [{ visit: '../x' }, { part: 61 }, { events: [] }, { events: [[0, 'BAD NAME', '']] }, { events: Array(81).fill([0, 'page', '/']) }]) assert.equal(visitFrom({}, { ...body, ...bad }), null);
assert.equal(visitFrom({ 'user-agent': 'Googlebot' }, body), null);

assert.deepEqual(worksIn(JSON.stringify([0, [[1, 'work_open', 'ueir-3d'], [9, 'work_watch', 'ueir-3d | 8s'], [9, 'work_watch', 'ueir-3d | 999s'], [10, 'work_ask', 'ueir-3d'], [11, 'work_open', 'a.b']]])), { 'ueir-3d': { o: 1, s: 300, a: 1 } });

const w = ['a', 'b', 'c'].map(id => ({ id, title: id, category: id === 'c' ? 'X' : 'Y', wide: false }));
assert.deepEqual(rankWorks(w, { c: { o: 5, s: 500 } }).map(x => x.id), ['a', 'b', 'c']); // too few visits: the owner's order
assert.deepEqual(rankWorks(w, { a: { o: 40, s: 80 }, c: { o: 40, s: 900, a: 6 } }).map(x => x.id), ['c', 'b', 'a']);
assert.deepEqual(favouriteFirst(w, 'X').map(x => x.id), ['c', 'a', 'b']);

for (const n of NEEDS) for (const a of n.answers) assert.ok(a.to || a.ask || KINDS[a.kind!], n.id);
for (const [typed, id] of [['I need an ad for my shop', 'shop'], ['கடைக்கு ஆஃபர் வீடியோ', 'shop'], ['வீட்டை விக்கணும், வீடு வீடியோ', 'home'], ['podcast reels', 'talk'], ['app demo', 'app'], ['short film title', 'title'], ['wedding video', 'other'], ['', 'other'], ['கல்யாண வீடியோ', 'other']]) assert.equal(needFor(typed).id, id, typed);

assert.deepEqual(Object.keys(KIND_TA).sort(), Object.keys(KINDS).sort());
const r = report([{ id: hex(1), who: hex(2), country: 'IN', last: 'x', from: 'direct', again: true, parts: [
  JSON.stringify([1, [[30, 'buy_opened', 'Leo'], [40, 'read', '/ | 40s | 80%']]]), JSON.stringify([0, [[0, 'page', '/'], [2, 'see', 'offer']]])] }]);
assert.deepEqual([r.visits[0].steps[0][1], r.seconds, r.steps.map(s => s[1])], ['page', 40, [1, 1, 1, 0]]);

// Backup: two pages of visits, a visit that grows later, nothing lost, wrong key reported.
const dir = mkdtempSync(join(tmpdir(), 'yef-')), run = promisify(execFile);
writeFileSync(join(dir, 'key.txt'), 'k'.repeat(40));
let db = [1, 2, 3].map(i => ({ id: hex(i), start: `2026-12-2${i}T10:00:00.000Z`, last: `2026-12-2${i}T10:00:00.000Z`, parts: ['p0'] }));
let status = 200;
const server = createServer((q, s) => {
  let t = ''; q.on('data', c => { t += c; }).on('end', () => {
    s.setHeader('Content-Type', 'application/json');
    if (q.method === 'GET') return s.end(JSON.stringify({ documents: [{ name: 'x/leo', fields: { views: { integerValue: '7' } } }] }));
    const { since } = JSON.parse(t), hits = db.filter(x => x.last >= since).sort((a, b) => (a.last < b.last ? -1 : 1));
    s.statusCode = status; s.end(JSON.stringify({ visits: hits.slice(0, 2), more: hits.length > 2 }));
  });
}).listen(0);
const url = `http://127.0.0.1:${(server.address() as any).port}`;
const backup = () => run(process.execPath, ['../behaviour-backup/backup.mjs'], { env: { ...process.env, BACKUP_DIR: dir, BACKUP_SITE: url, BACKUP_COUNTS: url } });
const day = (d: string) => JSON.parse(readFileSync(join(dir, `visits/${d}.json`), 'utf8'));
await backup();
assert.deepEqual(['2026-12-21', '2026-12-22', '2026-12-23'].map(d => Object.keys(day(d)).length), [1, 1, 1]);
db = [{ ...db[2], last: '2026-12-23T10:05:00.000Z', parts: ['p0', 'p1'] }]; // the server lost the older ones; the copy keeps them
await backup();
assert.deepEqual(day('2026-12-23')[hex(3)].parts, ['p0', 'p1']);
assert.ok(existsSync(join(dir, 'visits/2026-12-21.json')) && existsSync(join(dir, `counts/${new Date().toLocaleDateString('sv')}.json`)));
status = 401;
await assert.rejects(backup());
assert.match(readFileSync(join(dir, 'log.txt'), 'utf8'), /visits FAILED.*401/);
server.close();
console.log('visits tests passed');
process.exit(0);
