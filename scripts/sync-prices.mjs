// Copies the PRICE-SHARED block from src/lib/prices.ts into api/book.ts.
//   node scripts/sync-prices.mjs          → write
//   node scripts/sync-prices.mjs --check  → exit 1 if the copies differ
import { readFileSync, writeFileSync } from "fs";
const re = /\/\/ PRICE-SHARED-START[\s\S]*?\/\/ PRICE-SHARED-END/;
const src = readFileSync("src/lib/prices.ts", "utf8").match(re)[0];
const cur = readFileSync("api/book.ts", "utf8");
const next = cur.replace(re, () => src);
if (!process.argv.includes("--check")) { writeFileSync("api/book.ts", next); console.log("synced api/book.ts"); }
else if (cur !== next) { console.error("Prices out of sync. Run: npm run sync:prices"); process.exit(1); }
else console.log("Price copies in sync");
