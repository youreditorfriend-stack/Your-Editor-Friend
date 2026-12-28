import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";

// Shop and work lists. Vercel keeps one copy for everybody (api/item-page?kind=store|portfolio), so a rush of
// visitors costs the database almost nothing. If that fails: the database itself, then the last copy this
// browser saw. Null only when all three fail.
async function fromServer(kind: string) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 5000);
  try {
    const r = await fetch(`/api/item-page?kind=${kind}`, { signal: ctl.signal });
    if (!r.ok) throw new Error(String(r.status));
    return await r.json();
  } finally { clearTimeout(t); }
}

async function load(kind: string, fromDb: () => Promise<any>): Promise<any | null> {
  const key = `yef-copy-${kind}`;
  for (const get of [() => fromServer(kind), fromDb]) {
    try {
      const d = await get();
      if (!d?.data) continue;
      try { localStorage.setItem(key, JSON.stringify(d)); } catch { /* full or private mode */ }
      return d;
    } catch (e) { console.warn(`${kind}:`, e); }
  }
  try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; }
}

const read = async (path: "store" | "portfolio", id: string) => (await getDoc(doc(db, path, id))).data() || null;

export const loadStoreData = (): Promise<{ data: any; titlecard: any } | null> =>
  load("store", async () => {
    const [data, titlecard] = await Promise.all([read("store", "data"), read("store", "titlecard").catch(() => null)]);
    return { data, titlecard };
  });
export const loadPortfolioData = (): Promise<any | null> =>
  load("portfolio", async () => ({ data: await read("portfolio", "data") })).then(d => d?.data || null);
