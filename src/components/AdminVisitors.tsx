import React, { useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { adminAuthBody } from "../lib/adminAuth";
import { ago } from "../lib/checkoutEvents";
import { report, SavedVisit } from "../lib/visitReport";
import { Button } from "./admin/ui";

const RANGES = [[1, "Today"], [7, "7 days"], [30, "30 days"]] as const;
const time = (s: number) => (s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`);
const countryName = (c: string) => { try { return new Intl.DisplayNames(["en"], { type: "region" }).of(c) || c; } catch { return c; } };

const List: React.FC<{ title: string; rows: [string, number][]; total: number }> = ({ title, rows, total }) => rows.length === 0 ? null : (
  <section className="rounded-2xl border border-white/10 bg-[#131313] p-4">
    <h2 className="font-bold mb-3">{title}</h2>
    <ul className="space-y-2">
      {rows.slice(0, 10).map(([name, n]) => (
        <li key={name} className="relative flex justify-between gap-3 px-2.5 py-1.5 text-sm">
          <span className="absolute inset-y-0 left-0 rounded-md bg-[#FF7A1A]/20" style={{ width: `${Math.min(100, (n / Math.max(total, 1)) * 100)}%` }} />
          <span className="relative truncate">{name}</span><b className="relative tabular-nums">{n}</b>
        </li>
      ))}
    </ul>
  </section>
);

/** What visitors did on the site: src/lib/behaviour.ts records it, api/geo.ts keeps it. */
export function AdminVisitors() {
  const [days, setDays] = useState(7);
  const [saved, setSaved] = useState<SavedVisit[] | null>(null);
  const [error, setError] = useState("");

  const load = async () => {
    setError(""); setSaved(null);
    try {
      const r = await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(await adminAuthBody()), action: "visits", days }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || `Error ${r.status}`);
      setSaved(d.visits);
    } catch (e: any) { setError(e.message || "Could not load"); }
  };
  useEffect(() => { load(); }, [days]);
  const r = useMemo(() => saved && report(saved), [saved]);
  const n = r?.visits.length || 0;

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-extrabold tracking-tight">Visitors</h1>
          <p className="text-sm text-zinc-400 mt-1">What people did on the site. Typed text is never saved. Your own visits are left out from now on in this browser.</p>
        </div>
        <Button onClick={load}><RefreshCw size={15} /> Refresh</Button>
      </div>
      <div className="flex gap-2" role="group" aria-label="Time">
        {RANGES.map(([d, name]) => <button key={d} onClick={() => setDays(d)} aria-pressed={days === d} className={`h-11 px-4 rounded-xl text-sm font-semibold border ${days === d ? "bg-white text-black border-white" : "border-white/15 text-zinc-300"}`}>{name}</button>)}
      </div>

      {error && <p role="alert" className="text-red-400">{error}</p>}
      {!saved && !error && <p className="text-zinc-400">Loading…</p>}
      {r && n === 0 && <p className="text-zinc-400">No visits saved in this time yet.</p>}
      {r && n > 0 && <>
        <p className="text-lg leading-relaxed"><b>{n}</b> visits from <b>{r.people}</b> people. <b>{r.again}</b> came back. They stay <b>{time(r.seconds)}</b> on average.{n === 1000 && " Only the latest 1,000 are counted here; the backup has all."}</p>
        <div className="grid md:grid-cols-2 gap-3">
          <List title="Shop" rows={r.steps} total={n} />
          <List title="Hiring an editor" rows={r.hire} total={n} />
          <List title="Came from" rows={r.from} total={n} />
          <List title="Country" rows={r.countries.map(([c, x]) => [countryName(c), x])} total={n} />
          <List title="Pages" rows={r.pages} total={n} />
          <List title="Buttons pressed" rows={r.presses} total={n} />
          <List title="What they need (question helper)" rows={r.needs} total={n} />
          <List title="Phone or computer" rows={r.devices} total={n} />
          <List title="Errors they met" rows={r.errors} total={n} />
        </div>
        <section>
          <h2 className="font-bold text-lg mb-2">Latest visits</h2>
          <ul className="space-y-2">
            {r.visits.slice(0, 60).map(v => (
              <li key={v.id}>
                <details className="rounded-xl border border-white/10 bg-[#131313]">
                  <summary className="cursor-pointer px-4 py-3 text-sm flex flex-wrap gap-x-3 gap-y-1"><b>{ago(v.last)}</b><span>{countryName(v.country) || "Unknown"}</span><span className="text-zinc-400">{v.device} · from {v.from} · {time(v.seconds)}{v.again ? " · came back" : ""}</span></summary>
                  <ol className="px-4 pb-3 text-[13px] text-zinc-300 space-y-1">
                    {v.steps.map((s, i) => <li key={i} className="grid grid-cols-[52px_120px_1fr] gap-2"><span className="text-zinc-500 tabular-nums">{time(s[0])}</span><span>{s[1].replace(/_/g, " ")}</span><span className="break-words min-w-0">{s[2]}</span></li>)}
                  </ol>
                </details>
              </li>
            ))}
          </ul>
        </section>
      </>}
    </div>
  );
}
