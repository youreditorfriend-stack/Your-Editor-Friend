// GET /api/geo → { country: "FR" }
// Vercel adds x-vercel-ip-country to every request. The client uses this to
// show purchasing-power prices; /api/create-order reads the same header to
// charge, so a visitor can't pick a cheaper country by editing the request.
export default function handler(req: any, res: any) {
  const raw = String(req.headers["x-vercel-ip-country"] || "").toUpperCase();
  const country = /^[A-Z]{2}$/.test(raw) ? raw : "IN";
  res.status(200)
    .setHeader("Content-Type", "application/json")
    .setHeader("Cache-Control", "private, no-store")
    .send(JSON.stringify({ country }));
}
