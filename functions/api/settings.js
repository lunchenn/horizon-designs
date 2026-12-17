import { json } from "../_lib/session.js";

const defaults = {
  price_semi: 200,
  price_full: 320,
  price_extra_fender: 19,
  price_extra_swing: 22,
  price_extra_shroud: 35,
  price_extra_headlights: 20,
  price_express: 15,
  price_luxury: 75
};

export async function onRequestGet({ env }) {
  if (!env.INQUIRIES_DB) return json({ success: false, message: "Database not configured" }, 500);
  const settings = { ...defaults };
  const result = await env.INQUIRIES_DB.prepare(
    "SELECT key, value FROM shop_settings"
  ).all();
  for (const row of result.results || []) {
    if (Object.prototype.hasOwnProperty.call(settings, row.key)) {
      const value = Number(row.value);
      if (Number.isFinite(value) && value >= 0) settings[row.key] = value;
    }
  }
  const [products, extras] = await Promise.all([
    env.INQUIRIES_DB.prepare(
      "SELECT id, name, short_name, price, image_url, sort_order FROM shop_products WHERE enabled = 1 ORDER BY sort_order, name"
    ).all(),
    env.INQUIRIES_DB.prepare(
      "SELECT id, name, description, price, image_url, sort_order FROM shop_extras WHERE enabled = 1 ORDER BY sort_order, name"
    ).all()
  ]);
  return json({
    success: true,
    settings,
    products: products.results || [],
    extras: extras.results || []
  });
}
