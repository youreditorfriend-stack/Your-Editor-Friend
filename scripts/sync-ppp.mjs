// Copies the PPP-SHARED block from src/lib/ppp.ts into api/create-order.ts.
//   node scripts/sync-ppp.mjs          → write
//   node scripts/sync-ppp.mjs --check  → exit 1 if the copies differ
import { readFileSync, writeFileSync } from "fs";
const re = /\/\/ PPP-SHARED-START[\s\S]*?\/\/ PPP-SHARED-END/;
const src = readFileSync("src/lib/ppp.ts", "utf8").replace(/\r\n/g, "\n").match(re)[0];
const target = "api/create-order.ts";
const cur = readFileSync(target, "utf8").replace(/\r\n/g, "\n");
const next = cur.replace(re, () => src);
if (process.argv.includes("--check")) {
  if (cur !== next) { console.error("PPP table out of sync — run: node scripts/sync-ppp.mjs"); process.exit(1); }
  console.log("PPP copies in sync");
} else { writeFileSync(target, next); console.log("synced", target); }
