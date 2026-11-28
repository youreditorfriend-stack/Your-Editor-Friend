// npx tsx scripts/ppp.test.ts — sanity checks for purchasing-power pricing.
import assert from "node:assert/strict";
import { chargeFor, localizeInr, PAYPAL_CURRENCIES, formatMoney } from "../src/lib/ppp";

const show = (c: string) => { const l = localizeInr(149, c); return formatMoney(l.amount, l.currency, l.decimals); };
for (const c of ["IN", "US", "FR", "GB", "JP", "SG", "MY", "LK", "AE", "XX"]) {
  const ch = chargeFor(149, c, PAYPAL_CURRENCIES);
  console.log(`₹149 → ${c}: ${show(c).padEnd(12)} PayPal charges ${ch.currency} ${ch.amount}`);
}
assert.deepEqual(localizeInr(149, "IN"), { amount: 149, currency: "INR", decimals: 0 });
assert.equal(localizeInr(149, "FR").currency, "EUR");
assert.equal(localizeInr(149, "US").amount, 6.99);
assert.equal(localizeInr(149, "JP").currency, "JPY");
assert.ok(Number.isInteger(localizeInr(149, "JP").amount));
assert.equal(chargeFor(149, "LK", PAYPAL_CURRENCIES).currency, "USD");   // LKR not on PayPal
assert.equal(chargeFor(149, "SG", PAYPAL_CURRENCIES).currency, "SGD");
assert.equal(localizeInr(0, "US").amount, 0);
assert.ok(localizeInr(5, "US").amount >= 0.99);                           // ≥ ~1 USD floor
assert.ok(localizeInr(149, "US").amount > localizeInr(149, "LK").amount / 300); // rich pays more in USD terms
console.log("PPP tests passed");
