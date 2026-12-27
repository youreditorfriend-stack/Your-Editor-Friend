// Title card offer — ONE place to change prices, copy and examples.
// The project file ₹ amount here is also read by /api/create-order, so the
// server never trusts a client amount.

export const WHATSAPP_NUMBER = "916374343169";

export type EditTierId = "photo";

export interface EditTier {
  id: EditTierId;
  name: string;
  price: number;           // ₹
  badge?: string;
  delivery: string;        // shown on the card + FAQ
  revisions: number;
  features: string[];
  message: string;         // prefilled WhatsApp text (line breaks kept)
}

/** Done-for-you edit — name on the site, pay by Razorpay, then photos on WhatsApp.
 *  Price KEEP IN SYNC with EDIT_PRICE in api/titlecard.ts. */
export const EDIT_TIERS: EditTier[] = [
  {
    id: "photo",
    name: "I edit it for you",
    price: 599,
    delivery: "24–48 hours",
    revisions: 1,
    features: ["Your name + your photo", "Pick a pose", "1080p MP4 on WhatsApp", "1 revision", "24–48 hour delivery"],
    message: "Hi! I want the SCENE title card edit — Name + Photo (₹599)\nName to show: ___\nSmall top line (optional): ___\nI'll send 1–3 clear photos here",
  },
];

/** Template only — bought on the site (Razorpay + instant download). */
export const PROJECT_FILE = {
  id: "file" as const,
  name: "AE project file",
  price: 249,              // ₹ — KEEP IN SYNC with TITLECARD_FILE_PRICE in api/create-order.ts
  oldPrice: 499,           // shown struck-through
  badge: "INSTANT DOWNLOAD",
  subtext: "Skip the 1.5-hour tutorial — ready-made After Effects file. You edit it yourself.",
  features: ["After Effects project (2022+)", "You add your own name & photo", "Instant download"],
};

/** Every title card that can be bought as a template and edited for the customer.
 *  editPrice: pay-on-site price of the edit. Without it, the edit is agreed on WhatsApp.
 *  KEEP editPrice IN SYNC with EDIT_CARDS in api/titlecard.ts. */
export interface TitleCardItem {
  key: string;
  productId: string;
  name: string;
  image: string;
  needs: string;
  editPrice?: number;
}
export const TITLE_CARDS: TitleCardItem[] = [
  { key: "scene", productId: "product-1794393927890", name: "Scene", image: "/titlecard/cards/scene.jpg", needs: "After Effects 2022 or newer, no paid plugins", editPrice: 599 },
  { key: "leo", productId: "product-1784754373472", name: "Leo", image: "/titlecard/cards/leo.jpg", needs: "After Effects with the Element 3D plugin", editPrice: 599 },
  { key: "karuppu", productId: "product-1784320953849", name: "Karuppu", image: "/titlecard/cards/karuppu.jpg", needs: "After Effects 2024 or newer and Photoshop, no paid plugins", editPrice: 1499 },
  { key: "madharasi", productId: "product-1784322492885", name: "Madharasi", image: "/titlecard/cards/madharasi.jpg", needs: "After Effects 2024 or newer and Photoshop, no paid plugins", editPrice: 599 },
  { key: "rj", productId: "product-1784318689091", name: "RJ Balaji card", image: "/titlecard/cards/rj.jpg", needs: "After Effects 2024 or newer and Photoshop, no paid plugins", editPrice: 599 },
];
export const titleCardOf = (productId: string) => TITLE_CARDS.find(c => c.productId === productId);

/** On this PC only: ?offer=off shows the site as it looks after the offer, ?offer=on brings it back. */
function offerPreview() {
  if (typeof location === "undefined" || !["localhost", "127.0.0.1"].includes(location.hostname)) return "";
  try {
    const q = new URLSearchParams(location.search).get("offer");
    if (q) sessionStorage.setItem("yef-offer", q);
    return sessionStorage.getItem("yef-offer") || "";
  } catch { return ""; }
}

/** 2027 offer: 4 templates together. It ends by itself at endsAt (change endsText too): the old home page comes back
 *  and the server stops selling it.
 *  KEEP IN SYNC with OFFER_BUNDLE in api/create-order.ts and api/verify-payment.ts. */
export const OFFER_BUNDLE = {
  id: "bundle-titlecards-2027",
  name: "4 title cards, 2027 offer",
  tagline: "Scene, Leo, Karuppu and Madharasi After Effects templates. Leo needs the Element 3D plugin.",
  productIds: ["product-1794393927890", "product-1784754373472", "product-1784320953849", "product-1784322492885"],
  price: 299,
  // Template prices in the order of productIds, so the opening can start before the shop data arrives. Same as in the admin panel.
  each: [PROJECT_FILE.price, 299, 149, 299],
  endsAt: "2027-01-03T23:59:59+05:30",
  endsText: "January 3",
  get enabled() { return offerPreview() !== "off" && Date.now() <= new Date(this.endsAt).getTime(); },
  featured: true,
};

/** WhatsApp message for an edit whose price is agreed in the chat. */
export const askEditMessage = (card: string, name = "") =>
  `Hi Janish! I want you to edit the ${card} title card for me.\nName to show: ${name.trim() || "___"}\nI'll send my photos here. What is the price?`;

export const SHOW_SOCIAL_PROOF = false;
export const SOCIAL_PROOF_COUNT = 0;   // "{n} people already got theirs"

export interface TitleCardExample { src: string; name: string; type: "video" | "image" }
// "Made for them" section — hidden while empty. Add real ones later, e.g.
// { src: "/titlecard/examples/arun.mp4", name: "ARUN", type: "video" }
export const EXAMPLES: TitleCardExample[] = [];

// No emoji in the messages: WhatsApp's link page turns them into "�".
export const waText = (text: string) =>
  `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
export const waLink = (tier: EditTier) => waText(tier.message);

/** Message opened on WhatsApp right after the edit payment succeeds. */
export const paidMessage = (card: string, orderId: string, big: string, top: string) =>
  `Hi! I paid for the ${card} title card edit.\nOrder ID: ${orderId}\nName to show: ${big}\nSmall top line: ${top || "-"}\nSending my photos now.`;

/** What the buyer must send on WhatsApp after paying (shown as a checklist). */
export const SEND_ON_WHATSAPP = [
  "1–3 clear photos of you (face visible, waist-up, good light)",
  "Your order ID (filled in for you)",
  "Pose you like (optional — send a reference photo)",
];
