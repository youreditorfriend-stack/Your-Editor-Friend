import { adminAuthBody } from "./adminAuth";
import type { HasFile } from "./files";

export async function adminApi(action: string, extra: object = {}) {
  const r = await fetch("/api/admin", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...(await adminAuthBody()), action, ...extra }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `Error ${r.status}`);
  return d;
}

type Item = HasFile & { price: number };
type Links = { locked: boolean; urls: Record<string, string> };
const linkField = (i: Item) => ("accessUrl" in i ? "accessUrl" : "downloadUrl") as "accessUrl" | "downloadUrl";

/** Puts the private links back into the items, so the editor can show and change them. */
export function withLinks<T extends Item>(items: T[], links: Links | null): T[] {
  return items.map(i => (links?.urls[i.id] && !i[linkField(i)] ? { ...i, [linkField(i)]: links.urls[i.id] } : i));
}
export const loadLinks = (): Promise<Links | null> => adminApi("links").catch(e => { console.error("links:", e); return null; });

/** What may go into the public store data: a paid item without its link. */
export function withoutLinks<T extends Item>(items: T[]): { items: T[]; urls: Record<string, string> } {
  const urls: Record<string, string> = {};
  return {
    urls,
    items: items.map(i => {
      const f = linkField(i), url = i[f];
      if (!(i.price > 0)) return i;
      if (url) urls[i.id] = url;
      return { ...i, [f]: "", hasFile: !!url || !!i.hasFile };
    }),
  };
}

/** Saves the paid links privately and returns the lists for the public store data. An error stops the save. */
export async function lockLinks<P extends Item, C extends Item>(products: P[], courses: C[]) {
  const { locked } = await adminApi("links");
  if (!locked) return { products, courses };
  const p = withoutLinks(products), c = withoutLinks(courses), urls = { ...p.urls, ...c.urls };
  if (Object.keys(urls).length) await adminApi("save-links", { urls });
  return { products: p.items, courses: c.items };
}

/** Gives or takes a product: the library entry and the server's own record together. */
export const setOwned = (uid: string, itemId: string, on: boolean) => adminApi(on ? "give" : "take", { uid, itemId });
