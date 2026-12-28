// KEEP IN SYNC with buyerHash in api/create-order.ts. Gmail ignores dots and +tags, so one person stays one person.
export async function offerHash(email: string): Promise<string> {
  let [name, host = ""] = email.trim().toLowerCase().split("@");
  if (host === "googlemail.com") host = "gmail.com";
  if (host === "gmail.com") name = name.split("+")[0].replace(/\./g, "");
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${name}@${host}`));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
}
