import { useEffect, useState } from "react";
import { adminAuthBody } from "../lib/adminAuth";
import { offerHash } from "../lib/offerHash";
import { Button } from "./admin/ui";

const send = async (extra: object) => {
  const r = await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(await adminAuthBody()), action: "offer-buyers", ...extra }) });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error || `Error ${r.status}`);
  return d.count as number;
};

// SuperProfile buyers pay less for the 2027 offer. The addresses are hashed here and never leave this browser.
export function AdminOfferBuyers() {
  const [text, setText] = useState("");
  const [count, setCount] = useState<number | null>(null);
  const [note, setNote] = useState("");
  useEffect(() => { send({}).then(setCount).catch(e => setNote(e.message)); }, []);
  const mails = [...new Set(text.toLowerCase().match(/[^\s,;"'<>]+@[^\s,;"'<>]+\.[a-z]{2,}/g) || [])];
  const save = async () => {
    setNote("Saving…");
    try { setCount(await send({ hashes: await Promise.all(mails.map(offerHash)) })); setText(""); setNote("Saved."); } catch (e: any) { setNote(e.message || "Could not save"); }
  };
  return (
    <div className="mt-10 space-y-3">
      <h2 className="text-xl font-extrabold tracking-tight">SuperProfile title card buyers</h2>
      <p className="text-sm text-zinc-400">They see the offer for ₹50 less after signing in with the same mail ID. {count === null ? "" : `${count} saved now.`} A new list replaces the old one.</p>
      <textarea value={text} onChange={e => setText(e.target.value)} rows={4} aria-label="Buyer mail IDs" placeholder="Paste the mail IDs" className="w-full rounded-xl border border-white/10 bg-[#131313] p-3 text-base outline-none" />
      <div className="flex items-center gap-3"><Button onClick={save} disabled={!mails.length}>Save {mails.length} mail IDs</Button><span role="status" className="text-sm text-zinc-400">{note}</span></div>
    </div>
  );
}
