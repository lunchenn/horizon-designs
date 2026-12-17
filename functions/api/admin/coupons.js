import { json, requireAdmin } from "../../_lib/session.js";

export async function onRequestGet({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  if (!env.INQUIRIES_DB) return json({ success: false, message: "Inquiry database is not configured" }, 500);

  const result = await env.INQUIRIES_DB.prepare(
    "SELECT code, discount_percent, max_uses, used_count, enabled, created_at, updated_at " +
    "FROM coupons ORDER BY code"
  ).all();
  return json({ success: true, coupons: result.results || [] });
}

export async function onRequestPost({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  if (!env.INQUIRIES_DB) return json({ success: false, message: "Inquiry database is not configured" }, 500);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ success: false, message: "Invalid JSON" }, 400);
  }

  if (body.action === "delete") {
    const code = String(body.code || "").trim().toUpperCase();
    if (!code) return json({ success: false, message: "Missing code" }, 400);
    await env.INQUIRIES_DB.prepare("DELETE FROM coupons WHERE code = ?").bind(code).run();
    return json({ success: true });
  }

  const originalCode = String(body.original_code || "").trim().toUpperCase();
  const code = String(body.code || "").trim().toUpperCase().replace(/\s+/g, "");
  const discountPercent = Number(body.discount_percent);
  const maxUsesText = String(body.max_uses == null ? "" : body.max_uses).trim();
  const maxUses = maxUsesText === "" ? null : Number(maxUsesText);
  const usedCount = Number(body.used_count);
  const enabled = body.enabled === true ? 1 : body.enabled === false ? 0 : null;

  if (!/^[A-Z0-9_-]{1,24}$/.test(code)) {
    return json({ success: false, message: "Use 1–24 letters, numbers, underscores or hyphens for the code" }, 400);
  }
  if (!Number.isInteger(discountPercent) || discountPercent < 1 || discountPercent > 100) {
    return json({ success: false, message: "Discount must be a whole percentage from 1 to 100" }, 400);
  }
  if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)) {
    return json({ success: false, message: "Maximum uses must be blank or a whole number greater than zero" }, 400);
  }
  if (!Number.isInteger(usedCount) || usedCount < 0 || usedCount > 1000000000) {
    return json({ success: false, message: "Used count must be a non-negative whole number" }, 400);
  }
  if (enabled === null) return json({ success: false, message: "Invalid enabled state" }, 400);
  if (originalCode && !/^[A-Z0-9_-]{1,24}$/.test(originalCode)) {
    return json({ success: false, message: "Invalid original code" }, 400);
  }

  const collision = await env.INQUIRIES_DB.prepare(
    "SELECT code FROM coupons WHERE code = ? AND code != ?"
  ).bind(code, originalCode).first();
  if (collision) return json({ success: false, message: "A coupon with this code already exists" }, 409);

  const now = new Date().toISOString();
  if (originalCode) {
    const result = await env.INQUIRIES_DB.prepare(
      "UPDATE coupons SET code = ?, discount_percent = ?, max_uses = ?, used_count = ?, enabled = ?, updated_at = ? WHERE code = ?"
    ).bind(code, discountPercent, maxUses, usedCount, enabled, now, originalCode).run();
    if (!result.meta || result.meta.changes === 0) {
      return json({ success: false, message: "Coupon not found" }, 404);
    }
  } else {
    await env.INQUIRIES_DB.prepare(
      "INSERT INTO coupons (code, discount_percent, max_uses, used_count, enabled, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).bind(code, discountPercent, maxUses, usedCount, enabled, now, now).run();
  }

  return json({ success: true });
}
