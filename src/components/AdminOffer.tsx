import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { OFFER_BUNDLE } from "../config/titlecardPricing";
import { adminApi } from "../lib/adminFiles";
import { AnalyticsData, loadAnalytics } from "../lib/analytics";
import { ago } from "../lib/checkoutEvents";
import { Button } from "./admin/ui";

interface Person { uid: string; name: string; email: string; state: "paid" | "failed" | "left"; amount: number; reason: string; tries: number; at: string }
interface Report {
  came: number; saw: number; pressed: number; ordered: number; paid: number; left: number; income: number; refunded: number;
  prices: [number, number][]; from: [string, number, number][]; days: [string, number, number, number][]; people: Person[]; capped: boolean; inBundles?: number;
}

const LOOK = {
  paid: ["Paid", "text-[#25D366]"], failed: ["Payment failed", "text-red-400"], left: ["Left without paying", "text-[#FF7A1A]"],
} as const;
const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const card = "rounded-2xl border border-white/10 bg-[#131313] p-4";

interface Words { title: string; note: string; saw: string; sawNote: string; free?: boolean; extra?: React.ReactNode }

/** One offer or product in numbers: api/admin.ts counts visits and Razorpay orders. */
function Numbers({ load: get, title, note, saw, sawNote, free, extra }: Words & { load: () => Promise<Report> }) {
  const [r, setR] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [show, setShow] = useState<"all" | Person["state"]>("all");
  const [round, setRound] = useState(0);
  useEffect(() => {
    let on = true;
    setError(""); setR(null);
    get().then(x => { if (on) setR(x); }).catch(e => { if (on) setError(e.message || "Could not load"); });
    return () => { on = false; };
  }, [get, round]);

  const steps: [string, string, number][] = r ? [
    ["Came to the site", "people", r.came],
    [saw, sawNote, r.saw],
    [free ? "Pressed the free button" : "Pressed the buy button", "with or without signing in", r.pressed],
    ...(free ? [["Got it free", "it is in their library", r.paid]] : [["Started an order", "the payment window opened", r.ordered], ["Bought", "money received", r.paid]]) as [string, string, number][],
  ] : [];
  const list = r?.people.filter(p => show === "all" || p.state === show) || [];

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-extrabold tracking-tight">{title}</h1>
          <p className="text-sm text-zinc-400 mt-1">{note} your own visits and orders are not counted.</p>
        </div>
        <Button onClick={() => setRound(n => n + 1)}><RefreshCw size={15} /> Refresh</Button>
      </div>
      {extra}
      {error && <p role="alert" className="text-red-400">{error}</p>}
      {!r && !error && <p className="text-zinc-400">Loading…</p>}
      {r && <>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {(free
            ? [["Got it free", r.paid, "text-[#25D366]"], ["Saw it, did not take it", Math.max(0, r.saw - r.paid), "text-[#FF7A1A]"], [saw, r.saw, ""], ["Came to the site", r.came, ""]]
            : [["Bought", r.paid, "text-[#25D366]"], ["Started an order, did not pay", r.left, "text-[#FF7A1A]"], ["Saw it, no order", Math.max(0, r.saw - r.ordered), ""], ["Money received", rupees(r.income), ""]] as [string, string | number, string][]).map(([name, n, tone]) => (
            <div key={name} className={card}><p className="text-sm text-zinc-400">{name}</p><p className={`text-[28px] font-extrabold tabular-nums ${tone}`}>{n}</p></div>
          ))}
        </div>

        <section className={card}>
          <h2 className="font-bold mb-3">Step by step</h2>
          <ol className="space-y-2">
            {steps.map(([name, note, n]) => (
              <li key={name} className="relative flex items-center justify-between gap-3 px-3 py-2">
                <span className="absolute inset-y-0 left-0 rounded-md bg-[#FF7A1A]/20" style={{ width: `${Math.min(100, (n / Math.max(r.came, 1)) * 100)}%` }} />
                <span className="relative min-w-0"><b className="block text-sm">{name}</b><span className="text-[13px] text-zinc-400">{note}</span></span>
                <b className="relative text-lg tabular-nums">{n}</b>
              </li>
            ))}
          </ol>
          {!!r.inBundles && <p className="text-sm text-zinc-400 mt-3">{r.inBundles} more got it inside a bundle. Their money is counted at the bundle.</p>}
          {!free && r.prices.length > 0 && <p className="text-sm text-zinc-400 mt-3">{r.prices.map(([price, n]) => `${n} paid ${rupees(price)}`).join(", ")}{r.refunded ? `. Refunded: ${rupees(r.refunded)}` : ""}</p>}
          <p className="text-[13px] text-zinc-500 mt-2">Browsers that ask not to be tracked are missing in the first three rows. Visits are recorded since 27 December 2026.{free ? "" : " Orders and money come from Razorpay and are complete. SuperProfile sales are not in here."}{r.capped && " Only the latest 5,000 visits are counted."}</p>
        </section>

        <div className="grid md:grid-cols-2 gap-3">
          <section className={card}>
            <h2 className="font-bold mb-3">Day by day</h2>
            <table className="w-full text-sm tabular-nums"><thead><tr className="text-zinc-400 text-left"><th className="font-normal pb-2">Day</th><th className="font-normal pb-2 text-right">Saw it</th><th className="font-normal pb-2 text-right">{free ? "" : "Orders"}</th><th className="font-normal pb-2 text-right">{free ? "Got it" : "Bought"}</th></tr></thead>
              <tbody>{r.days.map(([day, saw, ordered, paid]) => <tr key={day} className="border-t border-white/10"><td className="py-2">{new Date(`${day}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</td><td className="text-right">{saw}</td><td className="text-right">{free ? "" : ordered}</td><td className="text-right font-bold">{paid}</td></tr>)}</tbody></table>
          </section>
          <section className={card}>
            <h2 className="font-bold mb-3">Where they came from</h2>
            <table className="w-full text-sm tabular-nums"><thead><tr className="text-zinc-400 text-left"><th className="font-normal pb-2">Place</th><th className="font-normal pb-2 text-right">Saw it</th><th className="font-normal pb-2 text-right">{free ? "Pressed get" : "Pressed buy"}</th></tr></thead>
              <tbody>{r.from.map(([place, saw, pressed]) => <tr key={place} className="border-t border-white/10"><td className="py-2 break-all">{place}</td><td className="text-right">{saw}</td><td className="text-right font-bold">{pressed}</td></tr>)}</tbody></table>
          </section>
        </div>

        <section>
          <h2 className="font-bold text-lg mb-2">{free ? "People who got it" : "People who started an order"}</h2>
          {!free && <div className="flex flex-wrap gap-2 mb-3" role="group" aria-label="Filter">
            {(["all", "paid", "left", "failed"] as const).map(k => <button key={k} onClick={() => setShow(k)} aria-pressed={show === k} className={`h-11 px-4 rounded-xl text-sm font-semibold border ${show === k ? "bg-white text-black border-white" : "border-white/15 text-zinc-300"}`}>{k === "all" ? "All" : LOOK[k][0]} {k === "all" ? r.people.length : r.people.filter(p => p.state === k).length}</button>)}
          </div>}
          {list.length === 0 && <p className="text-zinc-400">Nobody here yet.</p>}
          <ul className="space-y-2">
            {list.map(p => (
              <li key={p.uid} className="rounded-xl border border-white/10 bg-[#131313] px-4 py-3 text-sm flex flex-wrap justify-between gap-x-4 gap-y-1">
                <span className="min-w-0"><b>{p.name || "No name"}</b> <span className="text-zinc-400 break-all">{p.email}</span></span>
                <span><b className={LOOK[p.state][1]}>{free ? "Free" : LOOK[p.state][0]}</b> <span className="text-zinc-400">{free ? "" : `${rupees(p.amount)} · `}{ago(p.at)}{p.tries > 1 ? ` · ${p.tries} tries` : ""}</span></span>
                {p.reason && <span className="w-full text-zinc-400">{p.reason}</span>}
              </li>
            ))}
          </ul>
        </section>
      </>}
    </div>
  );
}

const loadOffer = () => adminApi("offer-report");
export const AdminOffer = () => (
  <Numbers load={loadOffer} title="2027 offer" note={`${OFFER_BUNDLE.productIds.length} title cards. Ends ${OFFER_BUNDLE.endsText}. Here,`} saw="Saw the offer" sawNote="it was on their screen" />
);

/** The Sales tab of one product or course. */
export function ItemNumbers({ id, name, price }: { id: string; name: string; price: number }) {
  const [days, setDays] = useState(30);
  const [ever, setEver] = useState<AnalyticsData | null>(null);
  const load = useCallback(() => adminApi("item-report", { itemId: id, days }), [id, days]);
  useEffect(() => { loadAnalytics(id).then(setEver); }, [id]);
  return (
    <Numbers load={load} title={name} free={price === 0} saw="Opened its page" sawNote="this product's own page"
      note={ever ? `Since the start its page was opened ${ever.views.toLocaleString("en-IN")} times by ${ever.uniqueViewers.toLocaleString("en-IN")} people, you included. Below,` : "Here,"}
      extra={<div className="flex gap-2" role="group" aria-label="Time">
        {([[1, "Today"], [7, "7 days"], [30, "30 days"], [90, "90 days"]] as const).map(([d, label]) => <button key={d} onClick={() => setDays(d)} aria-pressed={days === d} className={`h-11 px-3.5 rounded-xl text-sm font-semibold border ${days === d ? "bg-white text-black border-white" : "border-white/15 text-zinc-300"}`}>{label}</button>)}
      </div>} />
  );
}
