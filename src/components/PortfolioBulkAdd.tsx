import { useState } from "react";
import { parseVideoLines } from "../lib/portfolio";

// Paste many YouTube links at once instead of adding videos one by one.
export function PortfolioBulkAdd({ categories, onDone }: { categories: any[]; onDone: (added: any[]) => unknown }) {
  const [cat, setCat] = useState("");
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const target = cat || categories[0]?.id || "";
  const { good, bad } = parseVideoLines(text);

  const add = async () => {
    setBusy(true);
    await onDone(good.map((v, i) => ({ id: Date.now() + i, category: target, enabled: true, ...v })));
    setBusy(false);
    setText(bad.join("\n"));
    setNote(`${good.length} added${bad.length ? `. ${bad.length} left: check the link` : ""}`);
  };

  return (
    <details className="bg-white/[0.02] border border-white/10 rounded-xl p-4 text-xs">
      <summary className="font-bold text-white cursor-pointer">Add many videos</summary>
      <label className="block text-zinc-400 mt-3">
        Category{" "}
        <select value={target} onChange={e => setCat(e.target.value)} className="bg-zinc-950 border border-white/10 rounded-lg px-2.5 py-1.5 text-white ml-1">
          {categories.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </label>
      <label className="block text-zinc-400 mt-3">
        One video on each line: title | YouTube link | price
        <textarea
          rows={6}
          value={text}
          onChange={e => { setText(e.target.value); setNote(""); }}
          placeholder={"Diwali offer ad | https://youtube.com/shorts/... | 6000"}
          className="block w-full mt-1.5 bg-zinc-950 border border-white/10 rounded-lg p-2.5 text-white font-mono"
        />
      </label>
      <div className="flex items-center gap-3 mt-3">
        <button type="button" disabled={busy || !good.length || !target} onClick={add} className="rounded-lg bg-white text-black font-bold px-4 py-2 cursor-pointer disabled:opacity-50">
          {busy ? "Saving…" : `Add ${good.length || ""} videos`}
        </button>
        <span className="text-zinc-400" role="status">{note}</span>
      </div>
    </details>
  );
}
