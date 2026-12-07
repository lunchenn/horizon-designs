import { json, requireAdmin } from "../../_lib/session.js";

const STATUSES = ["new", "in_progress", "waiting_customer", "design_sent", "completed", "cancelled"];

export async function onRequestGet({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  if (!env.INQUIRIES_DB) return json({ success: false, message: "Inquiry database is not configured" }, 500);

  const url = new URL(request.url);
  const query = (url.searchParams.get("q") || "").trim().slice(0, 100);
  const status = (url.searchParams.get("status") || "").trim();
  if (status && !STATUSES.includes(status)) {
    return json({ success: false, message: "Invalid status" }, 400);
  }

  const search = "%" + query + "%";
  const statement = env.INQUIRIES_DB.prepare(
    "SELECT request_number, name, email, total, discount_code, details, status, admin_notes, email_status, created_at, updated_at " +
    "FROM inquiries " +
    "WHERE (? = '' OR request_number LIKE ? OR name LIKE ? OR email LIKE ?) " +
    "AND (? = '' OR status = ?) " +
    "ORDER BY created_at DESC LIMIT 100"
  ).bind(query, search, search, search, status, status);
  const result = await statement.all();

  return json({ success: true, inquiries: result.results || [] });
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

  const requestNumber = String(body.request_number || "").trim();
  const name = String(body.name || "").trim();
  const email = String(body.email || "").trim();
  const total = String(body.total || "").trim();
  const details = String(body.details || "");
  const status = String(body.status || "");
  const adminNotes = String(body.admin_notes || "");

  if (!/^HD-[A-F0-9]{12}$/.test(requestNumber)) return json({ success: false, message: "Invalid inquiry number" }, 400);
  if (!name || name.length > 200) return json({ success: false, message: "Name is required (max. 200 characters)" }, 400);
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) return json({ success: false, message: "Invalid email address" }, 400);
  if (!total || total.length > 50) return json({ success: false, message: "Invalid total" }, 400);
  if (!details.trim() || details.length > 50000) return json({ success: false, message: "Details are required (max. 50,000 characters)" }, 400);
  if (!STATUSES.includes(status)) return json({ success: false, message: "Invalid status" }, 400);
  if (adminNotes.length > 5000) return json({ success: false, message: "Notes must be 5,000 characters or fewer" }, 400);

  const result = await env.INQUIRIES_DB.prepare(
    "UPDATE inquiries SET name = ?, email = ?, total = ?, details = ?, status = ?, admin_notes = ?, updated_at = ? " +
    "WHERE request_number = ?"
  ).bind(name, email, total, details, status, adminNotes, new Date().toISOString(), requestNumber).run();

  if (!result.meta || result.meta.changes === 0) {
    return json({ success: false, message: "Inquiry not found" }, 404);
  }

  return json({ success: true });
}

export async function onRequestDelete({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  if (!env.INQUIRIES_DB) return json({ success: false, message: "Inquiry database is not configured" }, 500);

  const requestNumber = (new URL(request.url).searchParams.get("request_number") || "").trim();
  if (!/^HD-[A-F0-9]{12}$/.test(requestNumber)) {
    return json({ success: false, message: "Invalid inquiry number" }, 400);
  }

  const result = await env.INQUIRIES_DB.prepare(
    "DELETE FROM inquiries WHERE request_number = ?"
  ).bind(requestNumber).run();

  if (!result.meta || result.meta.changes === 0) {
    return json({ success: false, message: "Inquiry not found" }, 404);
  }

  return json({ success: true });
}
