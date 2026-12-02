// Cloudflare Pages Function: POST /api/coupon
// Erwartet KV-Binding "COUPONS_KV". Key = Code in GROSSBUCHSTABEN, Value = JSON:
//   {"type":"percent","value":20,"min":0,"until":"2026-12-31"}
// type: "percent" (Prozent) oder "fixed" (Euro-Betrag); min und until sind optional.

const JSON_HEADERS = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const reply = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: JSON_HEADERS });

export async function onRequestPost({ request, env }) {
  if (!env.COUPONS_KV) return reply({ ok: false, reason: "config" }, 500);

  let body;
  try { body = await request.json(); } catch { return reply({ ok: false, reason: "bad" }, 400); }

  const code = String(body && body.code || "").trim().toUpperCase().replace(/\s+/g, "");
  if (!/^[A-Z0-9_-]{1,24}$/.test(code)) return reply({ ok: false, reason: "bad" });

  const def = await env.COUPONS_KV.get(code, "json");
  if (!def) return reply({ ok: false, reason: "bad" });

  if (def.until && new Date() > new Date(def.until + "T23:59:59")) {
    return reply({ ok: false, reason: "expired" });
  }

  return reply({
    ok: true,
    coupon: { type: def.type, value: def.value, min: def.min || 0, until: def.until || null }
  });
}