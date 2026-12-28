import { TITLE_CARDS } from "../config/titlecardPricing";

// KEEP IN SYNC with buyerHash in api/create-order.ts. Gmail ignores dots and +tags, so one person stays one person.
export async function offerHash(email: string): Promise<string> {
  let [name, host = ""] = email.trim().toLowerCase().split("@");
  if (host === "googlemail.com") host = "gmail.com";
  if (host === "gmail.com") name = name.split("+")[0].replace(/\./g, "");
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${name}@${host}`));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
}

// One line per sale: the mail ID and the product name, as SuperProfile writes it.
// "RJ Balaji Title Card (Karuppu Movie Inspired)" also says Karuppu, so RJ is looked for first.
export function salesFrom(text: string) {
  const owns: Record<string, string[]> = {}, skipped: string[] = [];
  for (const line of text.split("\n").filter(l => l.trim())) {
    const mail = line.toLowerCase().match(/[^\s,;"'<>]+@[^\s,;"'<>]+\.[a-z]{2,}/)?.[0];
    const rest = mail ? line.toLowerCase().replace(mail, "") : "";
    const key = ["rj", "leo", "karuppu", "scene", "madharasi"].find(k => new RegExp(`\\b${k}\\b`).test(rest));
    const id = TITLE_CARDS.find(c => c.key === key)?.productId;
    if (!mail || !id) { skipped.push(line); continue; }
    owns[mail] = [...new Set([...(owns[mail] || []), id])];
  }
  return { owns, skipped };
}
