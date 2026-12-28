import { auth } from "../firebase";

// Paid files: the link is not in the public store data. The server gives it after checking that this account
// paid (api/create-order, action "download"). Free files still carry their link.
export interface HasFile { id: string; downloadUrl?: string; accessUrl?: string; hasFile?: boolean }

export const directLink = (item: HasFile) => item.downloadUrl || item.accessUrl || "";
export const hasDownload = (item: HasFile) => !!directLink(item) || !!item.hasFile;

export async function openPaidFile(item: HasFile) {
  // The tab has to open during the click, or phones block it.
  const tab = window.open("", "_blank");
  try {
    const idToken = await auth.currentUser?.getIdToken();
    if (!idToken) throw new Error("Please sign in again.");
    const r = await fetch("/api/create-order", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "download", itemId: item.id, idToken }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.url) throw new Error(d.error || "Could not open the file. Please try again.");
    if (tab) { tab.opener = null; tab.location.href = d.url; } else window.location.href = d.url;
  } catch (e: any) {
    tab?.close();
    alert(`${e?.message || "Could not open the file."}\nIf you paid for this, message me on WhatsApp and I will send it.`);
  }
}
