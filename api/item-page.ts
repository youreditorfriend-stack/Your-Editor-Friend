// GET /api/item-page?kind=product|course&id=<id>
// Fetches the SPA's index.html and injects og:* / twitter:* tags for this
// specific product or course, so WhatsApp / Instagram / Twitter show a real
// preview card instead of the site's generic one.
//
// A vercel.json rewrite points /products/:id and /courses/:id here BEFORE the
// SPA catch-all — so every visitor (human or bot) gets the enriched HTML.
// NOTE: self-contained — no imports from src/, no firebase-admin/auth.
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

function adminDb() {
  if (!getApps().length) {
    const svc = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || "{}");
    initializeApp({ credential: cert(svc) });
  }
  return getFirestore();
}

// HTML-escape untrusted strings before dropping them into an attribute
function esc(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Trim to a single-line summary for og:description
function summarise(text: string, max = 200): string {
  const clean = text.replace(/[#*_`>\-]+/g, "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
}

async function loadItem(kind: string, id: string) {
  const snap = await adminDb().doc("store/data").get();
  if (!snap.exists) return null;
  const d = snap.data() || {};
  const list = kind === "course" ? d.courses : d.products;
  const raw = (list || []).find((x: any) => x.id === id && x.enabled !== false);
  if (!raw) return null;
  return kind === "course"
    ? { title: raw.title, image: raw.thumbnail, price: raw.price, tagline: raw.tagline, description: raw.description }
    : { title: raw.name, image: raw.image, price: raw.price, tagline: raw.tagline, description: raw.description };
}

export default async function handler(req: any, res: any) {
  const kind = String(req.query?.kind || "product");
  const id = String(req.query?.id || "");

  // The shop and work lists for every visitor (src/lib/catalog.ts). Vercel answers from its own copy, so the
  // database is asked about once a minute, however many people come; if it fails, the old copy stays in use.
  if (kind === "store" || kind === "portfolio") {
    try {
      const db = adminDb();
      let body: any;
      if (kind === "store") {
        const [data, titlecard] = await Promise.all([db.doc("store/data").get(), db.doc("store/titlecard").get()]);
        body = { data: data.data(), titlecard: titlecard.data() || null };
      } else {
        const { adminPassword, ...data } = (await db.doc("portfolio/data").get()).data() || {};
        body = { data };
      }
      if (!body.data) throw new Error("empty");
      res.status(200).setHeader("Content-Type", "application/json")
        .setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=86400, stale-if-error=86400").send(JSON.stringify(body));
    } catch (e) {
      console.error(`item-page ${kind} failed:`, e);
      res.status(503).setHeader("Cache-Control", "no-store").send("{}");
    }
    return;
  }

  // Title card launch offer: fixed share card (1200×630).
  if (kind === "titlecard") {
    try {
      const host = (req.headers["x-forwarded-host"] || req.headers.host) as string;
      const proto = ((req.headers["x-forwarded-proto"] as string) || "https").split(",")[0];
      const origin = `${proto}://${host}`;
      let html = await (await fetch(`${origin}/index.html`)).text();
      const title = "Your name in a cinematic title card 🔥";
      // prices: keep in sync with src/config/titlecardPricing.ts
      const desc = "Your name in a cinematic title card — AE project file ₹249, or I edit it for you from ₹599.";
      const image = `${origin}/titlecard/og.jpg`;
      const tags = [
        `<meta property="og:type" content="product">`,
        `<meta property="og:url" content="${esc(origin + "/titlecard")}">`,
        `<meta property="og:title" content="${esc(title)}">`,
        `<meta property="og:description" content="${esc(desc)}">`,
        `<meta property="og:image" content="${esc(image)}">`,
        `<meta property="og:image:width" content="1200">`,
        `<meta property="og:image:height" content="630">`,
        `<meta name="twitter:card" content="summary_large_image">`,
        `<meta name="twitter:title" content="${esc(title)}">`,
        `<meta name="twitter:description" content="${esc(desc)}">`,
        `<meta name="twitter:image" content="${esc(image)}">`,
        `<title>${esc("Your Name, Cinematic Title Card | Your Editor Friend")}</title>`,
      ].join("\n    ");
      html = html.replace(/<title>[^<]*<\/title>/i, "").replace(/<\/head>/i, `    ${tags}\n  </head>`);
      res.status(200).setHeader("Content-Type", "text/html; charset=utf-8")
        .setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600").send(html);
    } catch (e) {
      console.error("item-page titlecard failed:", e);
      res.status(302).setHeader("Location", "/").send("");
    }
    return;
  }

  // The page for people who want a video edited. Search engines read these words, so they say what is sold and where.
  if (kind === "hire") {
    const host = (req.headers["x-forwarded-host"] || req.headers.host) as string;
    const proto = ((req.headers["x-forwarded-proto"] as string) || "https").split(",")[0];
    const origin = `${proto}://${host}`;
    try {
      let html = await (await fetch(`${origin}/index.html`)).text();
      const title = "Hire a Video Editor in Tamil Nadu | Reels, AI Ads, 3D, Motion Graphics";
      const desc = "Watch my edits, swipe to compare prices and book on WhatsApp. Shop offer ads, AI and 3D ads, real estate reels, talking head reels, motion graphics and title animation. From ₹1,000 a video.";
      const ld = {
        "@context": "https://schema.org", "@type": "ProfessionalService", name: "Your Editor Friend", url: `${origin}/hire`, image: `${origin}/works/ueir-3d.jpg`,
        telephone: "+91 63743 43169", areaServed: ["IN", "AE", "SG", "MY", "US", "GB", "CA"], knowsLanguage: ["ta", "en"], priceRange: "₹1,000 - ₹40,000",
        makesOffer: ["Video editing", "AI video ads", "3D product ads", "Real estate reels", "Motion graphics", "Movie title design"].map(name => ({ "@type": "Offer", itemOffered: { "@type": "Service", name } })),
      };
      const tags = [
        `<meta name="description" content="${esc(desc)}">`,
        `<link rel="canonical" href="https://www.youreditorfriend.in/hire">`,
        `<meta property="og:type" content="website">`,
        `<meta property="og:url" content="${esc(origin + "/hire")}">`,
        `<meta property="og:title" content="Need a video edited?">`,
        `<meta property="og:description" content="${esc(desc)}">`,
        `<meta property="og:image" content="${esc(origin + "/works/ueir-3d.jpg")}">`,
        `<meta name="twitter:card" content="summary_large_image">`,
        `<title>${esc(title)}</title>`,
        `<script type="application/ld+json">${JSON.stringify(ld)}</script>`,
      ].join("\n    ");
      html = html.replace(/<title>[^<]*<\/title>/i, "").replace(/<meta name="description"[^>]*>/i, "").replace(/<\/head>/i, () => `    ${tags}\n  </head>`);
      res.status(200).setHeader("Content-Type", "text/html; charset=utf-8")
        .setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600").send(html);
    } catch (e) {
      console.error("item-page hire failed:", e);
      res.status(302).setHeader("Location", "/").send("");
    }
    return;
  }

  // A video someone shared: /hire?v=<YouTube id> (before: /portfolio?v=).
  if (kind === "work") {
    const host = (req.headers["x-forwarded-host"] || req.headers.host) as string;
    const proto = ((req.headers["x-forwarded-proto"] as string) || "https").split(",")[0];
    const origin = `${proto}://${host}`;
    let html = "";
    try {
      html = await (await fetch(`${origin}/index.html`)).text();
      if (/^[\w-]{6,20}$/.test(id)) {
        const d = (await adminDb().doc("portfolio/data").get()).data() || {};
        const work = (d.portfolio || [])
          .filter((c: any) => c.enabled !== false)
          .flatMap((c: any) => c.projects || [])
          .find((p: any) => p.enabled !== false && String(p.youtubeId || p.url || p.link || "").includes(id));
        // The newest works (src/lib/recentWorks.ts) have their poster on this site. An unknown path returns the page, not an image.
        const poster = `${origin}/works/${id}.jpg`;
        const own = !work && ((await fetch(poster, { method: "HEAD" })).headers.get("content-type") || "").startsWith("image/");
        if (work || own) {
          const name = work ? work.title : "Latest work";
          const title = own ? "Want a video like this?" : `Want a video like this? ${name}`;
          const desc = "Watch it, choose how many you need and book it on WhatsApp.";
          const image = own ? poster : `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`;
          const tags = [
            `<meta property="og:type" content="website">`,
            `<meta property="og:url" content="${esc(`${origin}/hire?v=${id}`)}">`,
            `<meta property="og:title" content="${esc(title)}">`,
            `<meta property="og:description" content="${esc(desc)}">`,
            `<meta property="og:image" content="${esc(image)}">`,
            `<meta name="twitter:card" content="summary_large_image">`,
            `<title>${esc(`${name} | Your Editor Friend`)}</title>`,
          ].join("\n    ");
          html = html.replace(/<title>[^<]*<\/title>/i, "").replace(/<\/head>/i, () => `    ${tags}\n  </head>`);
        }
      }
    } catch (e) {
      console.error("item-page work failed:", e);
    }
    // The page itself still works without the preview tags.
    if (!html) { res.status(302).setHeader("Location", "/").send(""); return; }
    res.status(200).setHeader("Content-Type", "text/html; charset=utf-8")
      .setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600").send(html);
    return;
  }

  if (!id || (kind !== "product" && kind !== "course")) {
    res.status(400).send("Bad request");
    return;
  }

  try {
    const item = await loadItem(kind, id);

    // Always fall through to the SPA — even for unknown ids, so the React
    // router's redirect can run and the user isn't stranded on a bare error.
    const host = (req.headers["x-forwarded-host"] || req.headers.host) as string;
    const proto = ((req.headers["x-forwarded-proto"] as string) || "https").split(",")[0];
    const origin = `${proto}://${host}`;
    const canonical = `${origin}/${kind === "course" ? "courses" : "products"}/${id}`;

    const shellRes = await fetch(`${origin}/index.html`);
    let html = await shellRes.text();

    if (item) {
      const title = `${item.title} · Your Editor Friend`;
      const desc =
        summarise(item.description || item.tagline || `${item.title} — buy on Your Editor Friend`, 200);
      const image = item.image || "";

      const tags = [
        `<meta property="og:type" content="product">`,
        `<meta property="og:url" content="${esc(canonical)}">`,
        `<meta property="og:title" content="${esc(title)}">`,
        `<meta property="og:description" content="${esc(desc)}">`,
        image ? `<meta property="og:image" content="${esc(image)}">` : "",
        image ? `<meta property="og:image:width" content="1080">` : "",
        image ? `<meta property="og:image:height" content="${kind === "course" ? 608 : 1080}">` : "",
        item.price
          ? `<meta property="product:price:amount" content="${Number(item.price).toFixed(2)}">`
          : "",
        `<meta property="product:price:currency" content="INR">`,
        `<meta name="twitter:card" content="summary_large_image">`,
        `<meta name="twitter:title" content="${esc(title)}">`,
        `<meta name="twitter:description" content="${esc(desc)}">`,
        image ? `<meta name="twitter:image" content="${esc(image)}">` : "",
        `<link rel="canonical" href="${esc(canonical)}">`,
        `<title>${esc(title)}</title>`,
      ]
        .filter(Boolean)
        .join("\n    ");

      // Drop the shell's own <title> — our injected one replaces it.
      html = html.replace(/<title>[^<]*<\/title>/i, "");
      html = html.replace(/<\/head>/i, `    ${tags}\n  </head>`);
    }

    res
      .status(200)
      .setHeader("Content-Type", "text/html; charset=utf-8")
      // Public cache: a few minutes fresh, then serve stale while revalidating.
      .setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600")
      .send(html);
  } catch (e) {
    console.error("item-page failed:", e);
    // On failure, forward to the plain SPA so the page still loads.
    res.status(302).setHeader("Location", `/`).send("");
  }
}
