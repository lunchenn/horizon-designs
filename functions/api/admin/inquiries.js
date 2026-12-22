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
    "SELECT request_number, name, email, whatsapp, total, discount_code, details, status, admin_notes, customer_notes, email_status, created_at, updated_at " +
    "FROM inquiries " +
    "WHERE (? = '' OR request_number LIKE ? OR name LIKE ? OR email LIKE ? OR whatsapp LIKE ?) " +
    "AND (? = '' OR status = ?) " +
    "ORDER BY created_at DESC LIMIT 100"
  ).bind(query, search, search, search, search, status, status);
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
  if (!body || typeof body !== "object") return json({ success: false, message: "Invalid JSON" }, 400);

  const requestNumber = String(body.request_number || "").trim();
  const name = String(body.name || "").trim();
  const email = String(body.email || "").trim();
  const whatsapp = String(body.whatsapp || "").trim();
  const total = String(body.total || "").trim();
  const details = String(body.details || "");
  const status = String(body.status || "");
  const adminNotes = String(body.admin_notes || "");
  const customerNotes = String(body.customer_notes || "");

  if (!/^HD-[A-F0-9]{11,12}$/.test(requestNumber)) return json({ success: false, message: "Invalid inquiry number" }, 400);
  if (!name || name.length > 200) return json({ success: false, message: "Name is required (max. 200 characters)" }, 400);
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) return json({ success: false, message: "Invalid email address" }, 400);
  if (whatsapp && (!/^[+\d][\d\s().\/\-]*$/.test(whatsapp) || whatsapp.replace(/\D/g, "").length < 7 || whatsapp.replace(/\D/g, "").length > 15)) {
    return json({ success: false, message: "Invalid WhatsApp number" }, 400);
  }
  if (!total || total.length > 50) return json({ success: false, message: "Invalid total" }, 400);
  if (!details.trim() || details.length > 50000) return json({ success: false, message: "Details are required (max. 50,000 characters)" }, 400);
  if (!STATUSES.includes(status)) return json({ success: false, message: "Invalid status" }, 400);
  if (adminNotes.length > 5000) return json({ success: false, message: "Notes must be 5,000 characters or fewer" }, 400);
  if (customerNotes.length > 5000) return json({ success: false, message: "Customer notes must be 5,000 characters or fewer" }, 400);

  const existing = await env.INQUIRIES_DB.prepare(
    "SELECT name, email, whatsapp, total, details, status, customer_notes FROM inquiries WHERE request_number = ?"
  ).bind(requestNumber).first();
  if (!existing) return json({ success: false, message: "Inquiry not found" }, 404);

  const customerChanges = [];
  if (existing.status !== status) {
    customerChanges.push({
      label: "Status",
      detail: (STATUS_NAMES[existing.status] || existing.status) + " → " + (STATUS_NAMES[status] || status)
    });
  }
  if (existing.name !== name || existing.email !== email || (existing.whatsapp || "") !== whatsapp) {
    customerChanges.push({ label: "Kontaktdaten", detail: "Deine Kontaktdaten wurden aktualisiert." });
  }
  if (existing.total !== total) {
    customerChanges.push({ label: "Gesamtbetrag", detail: existing.total + " → " + total });
  }
  if (existing.details !== details) {
    customerChanges.push({ label: "Bestelldetails", detail: "Deine Bestelldetails wurden aktualisiert." });
  }
  const customerNotesChanged = (existing.customer_notes || "") !== customerNotes;
  if (customerNotesChanged) {
    customerChanges.push({
      label: "Nachricht",
      detail: customerNotes || "Die Kundennotiz wurde entfernt."
    });
  }

  const result = await env.INQUIRIES_DB.prepare(
    "UPDATE inquiries SET name = ?, email = ?, whatsapp = ?, total = ?, details = ?, status = ?, admin_notes = ?, customer_notes = ?, updated_at = ? " +
    "WHERE request_number = ?"
  ).bind(name, email, whatsapp, total, details, status, adminNotes, customerNotes, new Date().toISOString(), requestNumber).run();

  if (!result.meta || result.meta.changes === 0) {
    return json({ success: false, message: "Inquiry not found" }, 404);
  }

  let customerNotified = null;
  if (customerChanges.length) {
    customerNotified = await sendCustomerUpdateEmail(env, request, {
      requestNumber,
      name,
      email,
      changes: customerChanges
    });
  }

  return json({ success: true, customer_notified: customerNotified });
}

const STATUS_NAMES = {
  new: "Neu",
  in_progress: "In Bearbeitung",
  waiting_customer: "Warte auf Kunde",
  design_sent: "Entwurf gesendet",
  completed: "Abgeschlossen",
  cancelled: "Abgebrochen"
};

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

async function sendCustomerUpdateEmail(env, request, { requestNumber, name, email, changes }) {
  if (!env.BREVO_API_KEY || !env.BREVO_SENDER) {
    console.error("Customer update email not sent: BREVO_API_KEY or BREVO_SENDER is not configured");
    return false;
  }

  const trackingUrl = new URL("/#track?nr=" + encodeURIComponent(requestNumber), request.url).toString();
  const changesHtml = changes.map((change) =>
    "<li><strong>" + escapeHtml(change.label) + ":</strong> " + escapeHtml(change.detail) + "</li>"
  ).join("");
  const changesText = changes.map((change) => "- " + change.label + ": " + change.detail).join("\n");

  try {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": env.BREVO_API_KEY,
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify({
        sender: { name: "HORIZON DESIGNS", email: env.BREVO_SENDER },
        to: [{ email, name }],
        replyTo: { email: env.TO_EMAIL || "horizondecalsx@gmail.com" },
        subject: "Änderung zu deinem Auftrag " + requestNumber,
        htmlContent:
          "<div style=\"font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#111827;max-width:640px\">" +
          "<h2>Es gibt eine Änderung zu deinem Auftrag</h2><p>Hallo " + escapeHtml(name) + ",</p>" +
          "<p>Bei deinem Auftrag <strong>" + escapeHtml(requestNumber) + "</strong> wurden folgende kundenrelevante Änderungen vorgenommen:</p>" +
          "<ul>" + changesHtml + "</ul>" +
          "<p><a href=\"" + trackingUrl + "\">Auftragsfortschritt ansehen</a></p><p>HORIZON DESIGNS</p></div>",
        textContent:
          "Hallo " + name + ",\n\nBei deinem Auftrag " + requestNumber +
          " wurden folgende kundenrelevante Änderungen vorgenommen:\n" + changesText +
          "\n\nAuftragsfortschritt ansehen: " + trackingUrl + "\n\nHORIZON DESIGNS"
      })
    });
    if (!response.ok) {
      console.error("Brevo rejected the customer update email", response.status, await response.text());
      return false;
    }
    return true;
  } catch (error) {
    console.error("Customer update email request failed", error);
    return false;
  }
}

export async function onRequestDelete({ request, env }) {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;
  if (!env.INQUIRIES_DB) return json({ success: false, message: "Inquiry database is not configured" }, 500);

  const requestNumber = (new URL(request.url).searchParams.get("request_number") || "").trim();
  if (!/^HD-[A-F0-9]{11,12}$/.test(requestNumber)) {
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
