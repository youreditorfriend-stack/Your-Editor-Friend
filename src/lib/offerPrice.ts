import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { OFFER_BUNDLE } from "../config/titlecardPricing";
import { useAuth } from "./auth";

// The 2027 offer costs less for people who bought a title card before. Only the server knows who they are: it
// checks the signed-in Google account (api/create-order), for the price shown here and again for the payment.
const seen = new Map<string, Promise<number>>();

/** On this PC only: ?buyer=on shows the page as a past buyer sees it. The payment is not changed by it. */
const previewBuyer = () => import.meta.env.DEV && new URLSearchParams(location.search).get("buyer") === "on";

function ask(user: User): Promise<number> {
  let p = seen.get(user.uid);
  if (!p) {
    p = (async () => {
      const r = await fetch("/api/create-order", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "offer-price", idToken: await user.getIdToken() }),
      });
      const price = r.ok ? Number((await r.json()).price) : 0;
      if (!(price > 0)) throw new Error("no price");
      return price;
    })();
    p.catch(() => seen.delete(user.uid));
    seen.set(user.uid, p);
  }
  return p;
}

/** price: what this visitor pays. off: how much less than everybody else. checked: the account was looked up. */
export function useOfferPrice() {
  const { user } = useAuth();
  const [got, setGot] = useState<{ uid: string; price: number } | null>(null);
  useEffect(() => {
    if (!user) return; // also after the offer: this call adds SuperProfile cards to My Library
    let on = true;
    ask(user).then(price => { if (on) setGot({ uid: user.uid, price }); }).catch(() => {});
    return () => { on = false; };
  }, [user]);
  const mine = got && got.uid === user?.uid ? got.price : null;
  const price = previewBuyer() ? OFFER_BUNDLE.price - 50 : mine ?? OFFER_BUNDLE.price;
  return { price, off: OFFER_BUNDLE.price - price, checked: mine !== null, signedIn: !!user };
}

/** Opened from the offer mail (/?from=mail). */
export const fromMail = () => new URLSearchParams(location.search).get("from") === "mail";
