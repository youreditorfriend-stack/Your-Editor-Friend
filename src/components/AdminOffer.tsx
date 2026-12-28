import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { OFFER_BUNDLE } from "../config/titlecardPricing";
import { adminApi } from "../lib/adminFiles";
import { ago } from "../lib/checkoutEvents";
import { Button } from "./admin/ui";

interface Person { uid: string; name: string; email: string; state: "paid" | "failed" | "left"; amount: number; reason: string; tries: number; at: string }
interface Report {
  came: number; saw: number; pressed: number; ordered: number; paid: number; left: number; income: number; refunded: number;
  prices: [number, number][]; from: [string, number, number][]; days: [string, number, number, number][]; people: Person[]; capped: boolean;
}

const LOOK = {
  paid: ["Paid", "text-[#25D366]"], failed: ["Payment failed", "text-red-400"], left: ["Left without paying", "text-[#FF7A1A]"],
} as const;
const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const card = "rounded-2xl border border-white/10 bg-[#131313] p-4";

/** The 2027 offer in numbers: api/admin.ts (action "offer-report") counts visits and Razorpay orders. */
export function AdminOffer() {
  const [r, setR] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [show, setShow] = useState<"all" | Person["state"]>("all");
  const load = () => { setError(""); setR(null); adminApi("offer-report").then(setR).catch(e => setError(e.message || "Could not load")); };
  useEffect(load, []);

  const steps: [string, string, number][] = r ? [
    ["Came to the site", "people, since the offer started", r.came],
    ["Saw the offer", "it was on their screen", r.saw],
    ["Pressed the buy button", "with or without signing in", r.pressed],
    ["Started an order", "the payment window opened", r.ordered],
    ["Bought", "money received", r.paid],
  ] : [];
  const list = r?.people.filter(p => show === "all" || p.state === show) || [];

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-extrabold tracking-tight">2027 offer</h1>
          <p className="text-sm text-zinc-400 mt-1">{OFFER_BUNDLE.productIds.length} title cards. Ends {OFFER_BUNDLE.endsText}. Your own visits and orders are not counted.</p>
        </div>
        <Button onClick={load}><RefreshCw size={15} /> Refresh</Button>
      </div>
      {error && <p role="alert" className="text-red-400">{error}</p>}
      {!r && !error && <p className="text-zinc-400">Loading…</p>}
      {r && <>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {([["Bought", r.paid, "text-[#25D366]"], ["Started an order, did not pay", r.left, "text-[#FF7A1A]"], ["Saw it, no order", Math.max(0, r.saw - r.ordered), ""], ["Money received", rupees(r.income), ""]] as const).map(([name, n, tone]) => (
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
          {r.prices.length > 0 && <p className="text-sm text-zinc-400 mt-3">{r.prices.map(([price, n]) => `${n} paid ${rupees(price)}`).join(", ")}{r.refunded ? `. Refunded: ${rupees(r.refunded)}` : ""}</p>}
          <p className="text-[13px] text-zinc-500 mt-2">Browsers that ask not to be tracked are missing in the first three rows. Orders and money come from Razorpay and are complete.{r.capped && " Only the latest 5,000 visits are counted."}</p>
        </section>

        <div className="grid md:grid-cols-2 gap-3">
          <section className={card}>
            <h2 className="font-bold mb-3">Day by day</h2>
            <table className="w-full text-sm tabular-nums"><thead><tr className="text-zinc-400 text-left"><th className="font-normal pb-2">Day</th><th className="font-normal pb-2 text-right">Saw it</th><th className="font-normal pb-2 text-right">Orders</th><th className="font-normal pb-2 text-right">Bought</th></tr></thead>
              <tbody>{r.days.map(([day, saw, ordered, paid]) => <tr key={day} className="border-t border-white/10"><td className="py-2">{new Date(`${day}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</td><td className="text-right">{saw}</td><td className="text-right">{ordered}</td><td className="text-right font-bold">{paid}</td></tr>)}</tbody></table>
          </section>
          <section className={card}>
            <h2 className="font-bold mb-3">Where they came from</h2>
            <table className="w-full text-sm tabular-nums"><thead><tr className="text-zinc-400 text-left"><th className="font-normal pb-2">Place</th><th className="font-normal pb-2 text-right">Saw it</th><th className="font-normal pb-2 text-right">Pressed buy</th></tr></thead>
              <tbody>{r.from.map(([place, saw, pressed]) => <tr key={place} className="border-t border-white/10"><td className="py-2 break-all">{place}</td><td className="text-right">{saw}</td><td className="text-right font-bold">{pressed}</td></tr>)}</tbody></table>
          </section>
        </div>

        <section>
          <h2 className="font-bold text-lg mb-2">People who started an order</h2>
          <div className="flex flex-wrap gap-2 mb-3" role="group" aria-label="Filter">
            {(["all", "paid", "left", "failed"] as const).map(k => <button key={k} onClick={() => setShow(k)} aria-pressed={show === k} className={`h-11 px-4 rounded-xl text-sm font-semibold border ${show === k ? "bg-white text-black border-white" : "border-white/15 text-zinc-300"}`}>{k === "all" ? "All" : LOOK[k][0]} {k === "all" ? r.people.length : r.people.filter(p => p.state === k).length}</button>)}
          </div>
          {list.length === 0 && <p className="text-zinc-400">Nobody here yet.</p>}
          <ul className="space-y-2">
            {list.map(p => (
              <li key={p.uid} className="rounded-xl border border-white/10 bg-[#131313] px-4 py-3 text-sm flex flex-wrap justify-between gap-x-4 gap-y-1">
                <span className="min-w-0"><b>{p.name || "No name"}</b> <span className="text-zinc-400 break-all">{p.email}</span></span>
                <span><b className={LOOK[p.state][1]}>{LOOK[p.state][0]}</b> <span className="text-zinc-400">{rupees(p.amount)} · {ago(p.at)}{p.tries > 1 ? ` · ${p.tries} tries` : ""}</span></span>
                {p.reason && <span className="w-full text-zinc-400">{p.reason}</span>}
              </li>
            ))}
          </ul>
        </section>
      </>}
    </div>
  );
}
