import assert from 'node:assert/strict';
import { leadFrom } from '../api/geo';
import { withCode } from '../src/lib/lead';

const sg = { 'x-vercel-ip-country': 'SG' };
// The browser claims India; the saved country is still Singapore.
assert.equal(leadFrom(sg, { code: '7K2QX', country: 'IN', text: 'I am in India' })?.country, 'SG');
assert.equal(leadFrom({}, { code: '7K2QX' })?.country, '');
for (const code of ['', 'SG-7K2QX', '7k2qx', '../users', '7K2QXX', '7K1QX']) assert.equal(leadFrom(sg, { code }), null, code);
assert.equal(leadFrom(sg, { code: '7K2QX', text: 'x'.repeat(5000) })?.text.length, 600);
assert.equal(withCode('Hi', 'SG', '7K2QX'), 'Hi\n\nCode: SG-7K2QX');
assert.equal(withCode(withCode('Hi', 'SG', '7K2QX'), 'SG', '7K2QX'), 'Hi\n\nCode: SG-7K2QX');
assert.equal(withCode('Hi', '', '7K2QX'), 'Hi\n\nCode: 7K2QX');
console.log('lead tests passed');
process.exit(0);
