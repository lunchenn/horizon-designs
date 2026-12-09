// Cloudflare Pages Function: POST /api/coupon
// Verwaltete Gutscheine liegen in INQUIRIES_DB; COUPONS_KV wird nur für Alt-Codes gelesen.

const JSON_HEADERS = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const reply = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: JSON_HEADERS });
export async function onRequestPost({ request, env }) {
  let body;
  try { body = await request.json(); } catch { return reply({ ok: false, reason: "bad" }, 400); }

  const code = String(body && body.code || "").trim().toUpperCase().replace(/\s+/g, "");
  const items = Array.isArray(body && body.items) ? body.items : null;
  if (!/^[A-Z0-9_-]{1,24}$/.test(code)) return reply({ ok: false, reason: "bad" });
  if (!env.INQUIRIES_DB) return reply({ ok: false, reason: "config" }, 500);
  if (items && items.length && !items.some((item) => {
    return typeof item.modeName === "string" && item.modeName.indexOf("Full Custom") === 0;
  })) {
    return reply({ ok: false, reason: "semi" });
  }

  const managedCoupon = await env.INQUIRIES_DB.prepare(
    "SELECT discount_percent, max_uses, used_count, enabled FROM coupons WHERE code = ?"
  ).bind(code).first();
  let def = managedCoupon
    ? {
        type: "percent",
        value: managedCoupon.discount_percent,
        max_uses: managedCoupon.max_uses,
        used_count: managedCoupon.used_count,
        enabled: managedCoupon.enabled
      }
    : null;

  if (!def) {
    if (env.COUPONS_KV) def = await env.COUPONS_KV.get(code, "json");
  }
  if (!def) return reply({ ok: false, reason: "bad" });

  if (def.enabled === 0 || def.enabled === false) return reply({ ok: false, reason: "bad" });
  if (def.max_uses != null && Number(def.used_count || 0) >= Number(def.max_uses)) {
    return reply({ ok: false, reason: "used" });
  }
  if (def.until && new Date() > new Date(def.until + "T23:59:59")) {
    return reply({ ok: false, reason: "expired" });
  }
  if (!managedCoupon && def.once) {
    if (!env.COUPONS_KV) return reply({ ok: false, reason: "config" }, 500);
    if (await env.COUPONS_KV.get("__USED__:" + code)) return reply({ ok: false, reason: "used" });
  }

  return reply({
    ok: true,
    coupon: {
      type: def.type,
      value: def.value,
      min: def.min || 0,
      until: def.until || null,
      once: !!def.once,
      max_uses: def.max_uses == null ? null : def.max_uses,
      used_count: Number(def.used_count || 0)
    }
  });
}