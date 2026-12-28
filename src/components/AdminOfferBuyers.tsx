import { useEffect, useState } from "react";
import { adminAuthBody } from "../lib/adminAuth";
import { offerHash, salesFrom } from "../lib/offerHash";
import { Button } from "./admin/ui";

// Two spellings of one Gmail address give one hash, so their cards are put together.
async function hashed(owns: Record<string, string[]>) {
  const out: Record<string, string[]> = {};
  for (const [mail, ids] of Object.entries(owns)) { const h = await offerHash(mail); out[h] = [...new Set([...(out[h] || []), ...ids])]; }
  return out;
}

const send = async (extra: object) => {
  const r = await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(await adminAuthBody()), action: "offer-buyers", ...extra }) });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error || `Error ${r.status}`);
  return d.count as number;
};

// These buyers get their card in My Library here and pay less for the 2027 offer.
// The addresses are hashed here and never leave this browser.
export function AdminOfferBuyers() {
  const [text, setText] = useState("");
  const [count, setCount] = useState<number | null>(null);
  const [note, setNote] = useState("");
  useEffect(() => { send({}).then(setCount).catch(e => setNote(e.message)); }, []);
  const { owns, skipped } = salesFrom(text), mails = Object.keys(owns);
  const save = async () => {
    setNote("Saving…");
    try { setCount(await send({ owns: await hashed(owns) })); setText(""); setNote("Saved."); } catch (e: any) { setNote(e.message || "Could not save"); }
  };
  return (
    <div className="mt-10 space-y-3">
      <h2 className="text-xl font-extrabold tracking-tight">SuperProfile title card buyers</h2>
      <p className="text-sm text-zinc-400">When they sign in with the same mail ID, their card opens in My Library and the offer costs ₹50 less. {count === null ? "" : `${count} saved now.`} A new list replaces the old one.</p>
      <textarea value={text} onChange={e => setText(e.target.value)} rows={4} aria-label="Buyer mail IDs" placeholder="One sale per line: mail ID, then the card name" className="w-full rounded-xl border border-white/10 bg-[#131313] p-3 text-base outline-none" />
      <div className="flex items-center gap-3"><Button onClick={save} disabled={!mails.length}>Save {mails.length} mail IDs</Button>{skipped.length > 0 && <span className="text-sm text-red-400">{skipped.length} lines have no mail ID or card name</span>}<span role="status" className="text-sm text-zinc-400">{note}</span></div>
    </div>
  );
}
