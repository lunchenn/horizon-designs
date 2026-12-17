import { json, requireAdmin } from "../../_lib/session.js";

const keys = [
  "price_semi", "price_full", "price_extra_fender", "price_extra_swing",
  "price_extra_shroud", "price_extra_headlights", "price_express", "price_luxury"
];

export async function onRequestGet({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  if (!env.INQUIRIES_DB) return json({ success: false, message: "Database not configured" }, 500);
  const settings = {};
  const result = await env.INQUIRIES_DB.prepare("SELECT key, value FROM shop_settings").all();
  for (const row of result.results || []) settings[row.key] = Number(row.value);
  return json({ success: true, settings });
}

export async function onRequestPost({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  if (!env.INQUIRIES_DB) return json({ success: false, message: "Database not configured" }, 500);

  let body;
  try { body = await request.json(); } catch { return json({ success: false, message: "Invalid JSON" }, 400); }

  const now = new Date().toISOString();
  for (const key of keys) {
    const value = Number(body[key]);
    if (!Number.isFinite(value) || value < 0 || value > 100000) {
      return json({ success: false, message: "Ungültiger Preis für " + key }, 400);
    }
  }

  const statements = keys.map((key) =>
    env.INQUIRIES_DB.prepare(
      "INSERT INTO shop_settings (key, value, updated_at) VALUES (?, ?, ?) " +
      "ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
    ).bind(key, String(body[key]), now)
  );
  await env.INQUIRIES_DB.batch(statements);
  return json({ success: true });
}
