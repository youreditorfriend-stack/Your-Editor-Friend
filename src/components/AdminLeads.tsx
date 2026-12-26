import { useEffect, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { adminAuthBody } from "../lib/adminAuth";
import { ago } from "../lib/checkoutEvents";
import { Button } from "./admin/ui";

interface Lead { code: string; country: string; text: string; page: string; at: string; clicks: number }

const countryName = (c: string) => {
  try { return c ? new Intl.DisplayNames(["en"], { type: "region" }).of(c) || c : "Unknown"; } catch { return c; }
};

// Who pressed a WhatsApp button, and the country the server saw them in.
export function AdminLeads() {
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [error, setError] = useState("");
  const [find, setFind] = useState("");

  const load = async () => {
    setError("");
    try {
      const r = await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(await adminAuthBody()), action: "leads" }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || `Error ${r.status}`);
      setLeads(d.leads);
    } catch (e: any) { setError(e.message || "Could not load"); }
  };
  useEffect(() => { load(); }, []);

  // Accept a bare code, "SG-7K2QX", or the whole pasted message.
  const typed = find.trim().toUpperCase();
  const m = typed.match(/(?:CODE:\s*)?(?:\b([A-Z]{2})-)?\b([A-HJ-NP-Z2-9]{5})\s*$/);
  const hit = m && leads?.find(l => l.code === m[2]);
  const changed = hit && m![1] && hit.country && m![1] !== hit.country;

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-extrabold tracking-tight">WhatsApp clients</h1>
          <p className="text-sm text-zinc-400 mt-1">The country each person was really in when they pressed WhatsApp on the site. A VPN can hide it.</p>
        </div>
        <Button onClick={load}><RefreshCw size={15} /> Refresh</Button>
      </div>

      <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#131313] px-3">
        <Search size={16} className="text-zinc-500" />
        <input value={find} onChange={e => setFind(e.target.value)} placeholder="Paste the code or the whole message" aria-label="Find a code" className="w-full bg-transparent py-3 text-base outline-none" />
      </label>
      {typed && leads && (
        <p role="status" className={`rounded-xl border p-4 text-base ${hit && !changed ? "border-[#25D366]/40 text-[#25D366]" : "border-red-500/40 text-red-400"}`}>
          {hit
            ? <><b>{countryName(hit.country)}</b>. {changed ? `The message says ${countryName(m![1])}: it was changed.` : "Check that the price below is the same as in the message."}</>
            : "This code is not in the latest 200. It may have been changed."}
        </p>
      )}

      {error && <p role="alert" className="text-red-400">{error}</p>}
      {!leads && !error && <p className="text-zinc-400">Loading…</p>}
      {leads?.length === 0 && <p className="text-zinc-400">Nobody has pressed WhatsApp yet.</p>}
      <ul className="space-y-2">
        {(hit ? [hit] : leads || []).map(l => (
          <li key={l.code} className="rounded-2xl border border-white/[0.08] bg-[#131313] p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <b className="text-lg">{countryName(l.country)}</b>
              <span className="text-sm text-zinc-400">{l.country && `${l.country}-`}{l.code}, {ago(l.at)}{l.clicks > 1 && `, pressed ${l.clicks} times`}</span>
            </div>
            <p className="mt-2 text-sm text-zinc-300 whitespace-pre-line break-words">{l.text}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
