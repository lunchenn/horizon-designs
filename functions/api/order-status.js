import { json } from "../_lib/session.js";

export async function onRequestPost({ request, env }) {
  if (!env.INQUIRIES_DB) return json({ success: false, message: "Inquiry database is not configured" }, 500);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ success: false, message: "Invalid request body" }, 400);
  }

  const requestNumber = String(body && body.request_number || "").trim().toUpperCase();
  const email = String(body && body.email || "").trim();
  if (!/^HD-[A-F0-9]{11,12}$/.test(requestNumber) || !/^\S+@\S+\.\S+$/.test(email) || email.length > 254) {
    return json({ success: false, message: "Inquiry not found" }, 404);
  }

  const inquiry = await env.INQUIRIES_DB.prepare(
    "SELECT request_number, total, details, status, customer_notes, created_at, updated_at " +
    "FROM inquiries WHERE request_number = ? AND lower(email) = lower(?)"
  ).bind(requestNumber, email).first();

  if (!inquiry) return json({ success: false, message: "Inquiry not found" }, 404);

  return json({
    success: true,
    inquiry: {
      request_number: inquiry.request_number,
      total: inquiry.total,
      details: inquiry.details,
      status: inquiry.status,
      customer_notes: inquiry.customer_notes,
      created_at: inquiry.created_at,
      updated_at: inquiry.updated_at
    }
  });
}
