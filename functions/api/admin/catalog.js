import { json, requireAdmin } from "../../_lib/session.js";

const allowedKinds = ["product", "extra"];

export async function onRequestGet({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  if (!env.INQUIRIES_DB) return json({ success: false, message: "Database not configured" }, 500);
  const [products, extras] = await Promise.all([
    env.INQUIRIES_DB.prepare("SELECT * FROM shop_products ORDER BY sort_order, name").all(),
    env.INQUIRIES_DB.prepare("SELECT * FROM shop_extras ORDER BY sort_order, name").all()
  ]);
  return json({ success: true, products: products.results || [], extras: extras.results || [] });
}

export async function onRequestPost({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  if (!env.INQUIRIES_DB) return json({ success: false, message: "Database not configured" }, 500);
  let body;
  try { body = await request.json(); } catch { return json({ success: false, message: "Invalid JSON" }, 400); }
  const kind = String(body.kind || "");
  if (!allowedKinds.includes(kind)) return json({ success: false, message: "Invalid kind" }, 400);
  const action = String(body.action || "save");
  const table = kind === "product" ? "shop_products" : "shop_extras";

  if (action === "delete") {
    const id = String(body.id || "").trim();
    if (!id) return json({ success: false, message: "Missing id" }, 400);
    await env.INQUIRIES_DB.prepare("DELETE FROM " + table + " WHERE id = ?").bind(id).run();
    return json({ success: true });
  }

  const id = String(body.id || "").trim();
  const name = String(body.name || "").trim();
  const price = Number(body.price);
  const imageUrl = String(body.image_url || "").trim();
  const enabled = body.enabled === false ? 0 : 1;
  const sortOrder = Number.isFinite(Number(body.sort_order)) ? Number(body.sort_order) : 0;
  if (!name || name.length > 120) return json({ success: false, message: "Name required" }, 400);
  if (!Number.isFinite(price) || price < 0) return json({ success: false, message: "Invalid price" }, 400);
  if (imageUrl.length > 700000) return json({ success: false, message: "Image is too large" }, 400);
  if (kind === "product" && !imageUrl) return json({ success: false, message: "Product image required" }, 400);

  const now = new Date().toISOString();
  if (id) {
    if (kind === "product") {
      await env.INQUIRIES_DB.prepare(
        "UPDATE shop_products SET name=?, short_name=?, price=?, image_url=?, enabled=?, sort_order=?, updated_at=? WHERE id=?"
      ).bind(name, name, price, imageUrl, enabled, sortOrder, now, id).run();
    } else {
      await env.INQUIRIES_DB.prepare(
        "UPDATE shop_extras SET name=?, description=?, price=?, image_url=?, enabled=?, sort_order=?, updated_at=? WHERE id=?"
      ).bind(name, String(body.description || "").trim(), price, imageUrl, enabled, sortOrder, now, id).run();
    }
  } else {
    const newId = crypto.randomUUID();
    if (kind === "product") {
      await env.INQUIRIES_DB.prepare(
        "INSERT INTO shop_products (id,name,short_name,price,image_url,enabled,sort_order,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)"
      ).bind(newId, name, name, price, imageUrl, enabled, sortOrder, now, now).run();
    } else {
      await env.INQUIRIES_DB.prepare(
        "INSERT INTO shop_extras (id,name,description,price,image_url,enabled,sort_order,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)"
      ).bind(newId, name, String(body.description || "").trim(), price, imageUrl, enabled, sortOrder, now, now).run();
    }
  }
  return json({ success: true });
}
