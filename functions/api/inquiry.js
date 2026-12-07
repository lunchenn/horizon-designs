/*
  functions/api/inquiry.js

  Benötigte Variablen / Bindings in Cloudflare:
    INQUIRIES_DB     (D1-Binding)                       Pflicht
    RESEND_API_KEY   (Secret)                           Pflicht  -> Mail an dich (Admin)
    COUPONS_KV       (KV-Binding)                       optional (alte Rabattcodes)
    TO_EMAIL         (Text)                             optional, Standard: horizondecalsx@gmail.com
                                                        (ohne eigene Domain muss das deine Resend-Account-Adresse sein)
    FROM_EMAIL       (Text)                             NICHT setzen ohne eigene Domain
    BREVO_API_KEY    (Secret)                           optional -> Bestätigungsmail an den Kunden
    BREVO_SENDER     (Text)                             optional, in Brevo verifizierte Absenderadresse
*/

const JSON_HEADERS = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });

const MAX_PHOTOS = 5;
const MAX_PHOTO_BASE64_LENGTH = 8 * 1024 * 1024; /* ca. 6 MB pro Foto */

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/* Führt eine Aktion aus und schluckt Fehler (nur für Nebenschritte) */
async function safe(label, fn) {
  try { return await fn(); }
  catch (error) { console.error(label + " failed", error); return null; }
}

/* Mail an dich (Admin) über Resend */
async function sendAdminEmail(env, payload) {
  let response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": "Bearer " + env.RESEND_API_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });
  } catch (error) {
    console.error("Resend request failed", error);
    return false;
  }
  if (!response.ok) {
    console.error("Resend rejected an email", response.status, await response.text());
    return false;
  }
  return true;
}

/* Bestätigungsmail an den Kunden über Brevo (funktioniert ohne eigene Domain) */
async function sendCustomerEmail(env, { to, name, replyTo, subject, html, text }) {
  if (!env.BREVO_API_KEY || !env.BREVO_SENDER) return false;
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
        to: [{ email: to, name: name }],
        replyTo: { email: replyTo },
        subject,
        htmlContent: html,
        textContent: text
      })
    });
    if (!response.ok) {
      console.error("Brevo rejected the email", response.status, await response.text());
      return false;
    }
    return true;
  } catch (error) {
    console.error("Brevo request failed", error);
    return false;
  }
}

/* Sorgt dafür, dass IMMER gültiges JSON zurückkommt */
export async function onRequestPost(context) {
  try {
    return await handleInquiry(context);
  } catch (error) {
    console.error("Unhandled inquiry error", error);
    return json({ success: false, message: "Internal error" }, 500);
  }
}

async function handleInquiry({ request, env }) {
  if (!env.INQUIRIES_DB) return json({ success: false, message: "Inquiry database is not configured" }, 500);
  if (!env.RESEND_API_KEY) return json({ success: false, message: "Email service is not configured" }, 500);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ success: false, message: "Invalid request body" }, 400);
  }
  if (!body || typeof body !== "object") {
    return json({ success: false, message: "Invalid request body" }, 400);
  }

  const email = String(body.email || "").trim();
  const name = String(body.name || "").trim();
  const total = String(body.total || "").trim();
  const details = String(body.text || "");
  const discountCode = String(body.discount_code || "").trim().toUpperCase().slice(0, 24);
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) return json({ success: false, message: "Bad email" }, 400);
  if (!name || name.length > 200) return json({ success: false, message: "Bad name" }, 400);
  if (!total || total.length > 50) return json({ success: false, message: "Bad total" }, 400);
  if (!details.trim() || details.length > 50000) return json({ success: false, message: "Bad inquiry details" }, 400);

  /* ---- Rabattcode nur PRÜFEN (noch nichts verbrauchen) ---- */
  const couponCode = discountCode.replace(/\s+/g, "");
  let managedCouponCode = "";
  let legacyOneTimeCoupon = "";
  if (couponCode) {
    /* Fehlt die Tabelle "coupons", fällt die Prüfung auf KV zurück statt zu crashen */
    const managedCoupon = await safe("managed coupon lookup", () =>
      env.INQUIRIES_DB.prepare(
        "SELECT max_uses, used_count, enabled FROM coupons WHERE code = ?"
      ).bind(couponCode).first()
    );

    if (managedCoupon) {
      if (!managedCoupon.enabled) return json({ success: false, reason: "coupon_invalid" }, 400);
      if (managedCoupon.max_uses != null && managedCoupon.used_count >= managedCoupon.max_uses) {
        return json({ success: false, reason: "coupon_used" }, 409);
      }
      managedCouponCode = couponCode;
    } else {
      const legacyCoupon = env.COUPONS_KV
        ? await safe("legacy coupon lookup", () => env.COUPONS_KV.get(couponCode, "json"))
        : null;
      if (!legacyCoupon) return json({ success: false, reason: "coupon_invalid" }, 400);
      if (legacyCoupon.until && new Date() > new Date(legacyCoupon.until + "T23:59:59")) {
        return json({ success: false, reason: "coupon_invalid" }, 400);
      }
      if (legacyCoupon.once) {
        const used = await safe("legacy coupon used check", () => env.COUPONS_KV.get("__USED__:" + couponCode));
        if (used) return json({ success: false, reason: "coupon_used" }, 409);
        legacyOneTimeCoupon = couponCode;
      }
    }
  }

  /* ---- Anfrage speichern ---- */
  const requestNumber = "HD-" + crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase();
  const createdAt = new Date().toISOString();
  try {
    await env.INQUIRIES_DB.prepare(
      "INSERT INTO inquiries (request_number, name, email, total, discount_code, details, status, email_status, created_at, updated_at) " +
      "VALUES (?, ?, ?, ?, ?, ?, 'new', 'pending', ?, ?)"
    ).bind(requestNumber, name, email, total, discountCode, details, createdAt, createdAt).run();
  } catch (error) {
    console.error("D1 insert failed", error);
    return json({ success: false, message: "Could not save inquiry" }, 500);
  }

  const deleteInquiry = () => safe("delete inquiry", () =>
    env.INQUIRIES_DB.prepare("DELETE FROM inquiries WHERE request_number = ?").bind(requestNumber).run());
  const setEmailStatus = (status) => safe("set email status", () =>
    env.INQUIRIES_DB.prepare("UPDATE inquiries SET email_status = ?, updated_at = ? WHERE request_number = ?")
      .bind(status, new Date().toISOString(), requestNumber).run());

  /* ---- Rabattcode reservieren (vor dem Mailversand, damit er nicht doppelt genutzt wird) ---- */
  if (managedCouponCode) {
    let changes = 0;
    try {
      const redemption = await env.INQUIRIES_DB.prepare(
        "UPDATE coupons SET used_count = used_count + 1, updated_at = ? " +
        "WHERE code = ? AND enabled = 1 AND (max_uses IS NULL OR used_count < max_uses)"
      ).bind(new Date().toISOString(), managedCouponCode).run();
      changes = redemption.meta ? redemption.meta.changes : 0;
    } catch (error) {
      console.error("Coupon redeem failed", error);
    }
    if (!changes) {
      await deleteInquiry();
      return json({ success: false, reason: "coupon_used" }, 409);
    }
  }
  if (legacyOneTimeCoupon) {
    try {
      await env.COUPONS_KV.put("__USED__:" + legacyOneTimeCoupon, new Date().toISOString());
    } catch (error) {
      console.error("KV coupon mark failed", error);
      await deleteInquiry();
      /* Noch nichts gesendet -> der Kunde kann gefahrlos erneut senden */
      return json({ success: false, reason: "coupon_state" }, 503);
    }
  }

  /* Gibt den Code wieder frei, falls die Anfrage am Ende doch nicht rausgeht */
  const releaseCoupon = async () => {
    if (managedCouponCode) {
      await safe("release managed coupon", () =>
        env.INQUIRIES_DB.prepare(
          "UPDATE coupons SET used_count = MAX(used_count - 1, 0), updated_at = ? WHERE code = ?"
        ).bind(new Date().toISOString(), managedCouponCode).run());
    }
    if (legacyOneTimeCoupon) {
      await safe("release legacy coupon", () => env.COUPONS_KV.delete("__USED__:" + legacyOneTimeCoupon));
    }
  };

  /* ---- Mail an dich (Admin) ---- */
  const photos = (Array.isArray(body.photos) ? body.photos : []).slice(0, MAX_PHOTOS)
    .filter((photo) =>
      photo && typeof photo.data === "string" &&
      photo.data.length > 0 && photo.data.length <= MAX_PHOTO_BASE64_LENGTH &&
      /^[A-Za-z0-9+/=]+$/.test(photo.data));
  const attachments = photos.map((photo, index) => ({
    filename: String(photo.name || "photo-" + (index + 1) + ".jpg").replace(/[^\w.\- ]/g, "_"),
    content: photo.data,
    content_type: /^image\/(jpeg|png|webp|gif)$/.test(photo.type) ? photo.type : "image/jpeg",
    content_id: "photo" + index
  }));
  const images = attachments.length
    ? '<h3 style="margin:24px 0 8px">Bike-Fotos (' + attachments.length + ')</h3>' +
      attachments.map((attachment) =>
        '<img src="cid:' + attachment.content_id + '" alt="' + escapeHtml(attachment.filename) +
        '" style="display:block;max-width:100%;width:560px;height:auto;margin:0 0 12px;border-radius:8px;border:1px solid #cfd6e0">'
      ).join("")
    : "";

  const recipient = env.TO_EMAIL || "horizondecalsx@gmail.com";
  const from = env.FROM_EMAIL || "HORIZON DESIGNS <onboarding@resend.dev>";
  const adminHtml =
    '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#111827;max-width:640px">' +
    '<h2 style="margin:0 0 4px">Neue Anfrage ' + escapeHtml(requestNumber) + ' – ' + escapeHtml(name) + '</h2>' +
    '<p style="margin:0 0 16px;color:#526071">' + escapeHtml(email) + ' · Gesamt: <strong>' + escapeHtml(total) + '</strong></p>' +
    '<pre style="white-space:pre-wrap;font:13px/1.5 ui-monospace,Consolas,monospace;background:#f3f4f6;border-radius:8px;padding:14px;margin:0">' +
    escapeHtml(details) + '</pre>' + images + '</div>';

  const adminSent = await sendAdminEmail(env, {
    from,
    to: [recipient],
    reply_to: email,
    subject: "Neue Anfrage " + requestNumber + ": " + String(body.subject || name).slice(0, 180),
    html: adminHtml,
    text: "Anfragenummer: " + requestNumber + "\n\n" + details,
    attachments
  });
  if (!adminSent) {
    await setEmailStatus("failed");
    await releaseCoupon();
    return json({ success: false, reason: "email_failed", request_number: requestNumber }, 502);
  }

  /* Ab hier ist die Anfrage ANGEKOMMEN. Alles Weitere darf sie nicht mehr kippen. */

  /* ---- Bestätigungsmail an den Kunden (Brevo, Nebenschritt) ---- */
  const isEnglish = body.language === "en";
  const box = "font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#111827;max-width:640px";
  const pre = "white-space:pre-wrap;font:13px/1.5 Consolas,monospace;background:#f3f4f6;border-radius:8px;padding:14px";
  const customerHtml = isEnglish
    ? '<div style="' + box + '"><h2>We received your inquiry</h2><p>Thank you, ' + escapeHtml(name) +
      '. Your inquiry number is <strong>' + escapeHtml(requestNumber) + '</strong>. Please include it in any follow-up messages.</p>' +
      '<p><strong>Important: Please also check your spam folder if you cannot find this email in your inbox.</strong></p>' +
      '<p>We will email your first design proof within 48 hours.</p><p><strong>Your inquiry</strong></p><pre style="' + pre + '">' +
      escapeHtml(details) + '</pre><p>HORIZON DESIGNS</p></div>'
    : '<div style="' + box + '"><h2>Wir haben deine Anfrage erhalten</h2><p>Vielen Dank, ' + escapeHtml(name) +
      '. Deine Anfragenummer lautet <strong>' + escapeHtml(requestNumber) + '</strong>. Bitte gib sie bei Rückfragen an.</p>' +
      '<p><strong>Wichtig: Bitte schau auch im Spam-Ordner nach, falls du diese E-Mail nicht im Posteingang findest.</strong></p>' +
      '<p>Deinen ersten Design-Entwurf erhältst du innerhalb von 48 Stunden per E-Mail.</p><p><strong>Deine Anfrage</strong></p><pre style="' + pre + '">' +
      escapeHtml(details) + '</pre><p>HORIZON DESIGNS</p></div>';
  const customerText = isEnglish
    ? "We received your inquiry. Your inquiry number is " + requestNumber + ". Please include it in any follow-up messages.\n\nIMPORTANT: Please also check your spam folder if you cannot find this email in your inbox.\n\nYour first design proof will arrive within 48 hours.\n\n" + details
    : "Wir haben deine Anfrage erhalten. Deine Anfragenummer lautet " + requestNumber + ". Bitte gib sie bei Rückfragen an.\n\nWICHTIG: Bitte schau auch im Spam-Ordner nach, falls du diese E-Mail nicht im Posteingang findest.\n\nDeinen ersten Design-Entwurf erhältst du innerhalb von 48 Stunden per E-Mail.\n\n" + details;

  const customerSent = await sendCustomerEmail(env, {
    to: email,
    name,
    replyTo: recipient,
    subject: (isEnglish ? "Inquiry confirmation " : "Bestätigung deiner Anfrage ") + requestNumber,
    html: customerHtml,
    text: customerText
  });

  await setEmailStatus(customerSent ? "sent" : "customer_failed");

  return json({
    success: true,
    request_number: requestNumber,
    customer_email_sent: customerSent
  });
}