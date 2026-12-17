import { json } from "../_lib/session.js";

export async function onRequestGet({ env }) {
  if (!env.INQUIRIES_DB) return json({ success: false, message: "Database not configured" }, 500);
  const [products, extras] = await Promise.all([
    env.INQUIRIES_DB.prepare(
      "SELECT id, name, short_name, price, image_url, enabled, sort_order FROM shop_products WHERE enabled = 1 ORDER BY sort_order, name"
    ).all(),
    env.INQUIRIES_DB.prepare(
      "SELECT id, name, description, price, image_url, enabled, sort_order FROM shop_extras WHERE enabled = 1 ORDER BY sort_order, name"
    ).all()
  ]);
  return json({
    success: true,
    products: products.results || [],
    extras: extras.results || []
  });
}
