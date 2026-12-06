export async function onRequestPost({ request, env }) {
  const json = (obj, status = 200) =>
    new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json" } });

  if (!env.RESEND_API_KEY) return json({ success: false, message: "No API key" }, 500);

  let body;
  try { body = await request.json(); } catch (e) { return json({ success: false }, 400); }

  const esc = (s) => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const to = env.TO_EMAIL || "horizondecalsx@gmail.com";
  const email = String(body.email || "").trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) return json({ success: false, message: "Bad email" }, 400);

  const couponCode = String(body.discount_code || "").trim().toUpperCase().replace(/\s+/g, "");
  const usesOneTimeCoupon = couponCode === "ONETIMEUSE";
  if (usesOneTimeCoupon) {
    if (!env.COUPONS_KV) return json({ success: false, reason: "coupon_state" }, 500);
    if (await env.COUPONS_KV.get("__USED__:ONETIMEUSE")) {
      return json({ success: false, reason: "coupon_used" }, 409);
    }
  }

  const photos = (Array.isArray(body.photos) ? body.photos : []).slice(0, 5)
    .filter((p) => p && typeof p.data === "string" && /^[A-Za-z0-9+/=]+$/.test(p.data));

  const attachments = photos.map((p, i) => ({
    filename: String(p.name || "photo-" + (i + 1) + ".jpg").replace(/[^\w.\- ]/g, "_"),
    content: p.data,
    content_type: /^image\/(jpeg|png|webp|gif)$/.test(p.type) ? p.type : "image/jpeg",
    content_id: "photo" + i
  }));

  const imgs = photos.length
    ? '<h3 style="margin:24px 0 8px">Bike-Fotos (' + photos.length + ')</h3>' +
      attachments.map((a) =>
        '<img src="cid:' + a.content_id + '" alt="' + esc(a.filename) +
        '" style="display:block;max-width:100%;width:560px;height:auto;margin:0 0 12px;border-radius:8px;border:1px solid #cfd6e0">'
      ).join("")
    : "";

  const html =
    '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#111827;max-width:640px">' +
    '<h2 style="margin:0 0 4px">Neue Anfrage – ' + esc(body.name) + '</h2>' +
    '<p style="margin:0 0 16px;color:#526071">' + esc(email) + ' · Gesamt: <strong>' + esc(body.total) + '</strong></p>' +
    '<pre style="white-space:pre-wrap;font:13px/1.5 ui-monospace,Consolas,monospace;background:#f3f4f6;border-radius:8px;padding:14px;margin:0">' +
    esc(body.text) + '</pre>' + imgs + '</div>';

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Authorization": "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.FROM_EMAIL || "HORIZON DESIGNS <onboarding@resend.dev>",
      to: [to],
      reply_to: email,
      subject: String(body.subject || "HORIZON DESIGNS Inquiry").slice(0, 200),
      html: html,
      text: String(body.text || ""),
      attachments: attachments
    })
  });

  if (!res.ok) return json({ success: false, message: await res.text() }, 502);
  if (usesOneTimeCoupon) {
    try {
      await env.COUPONS_KV.put("__USED__:ONETIMEUSE", new Date().toISOString());
    } catch {
      return json({ success: false, reason: "coupon_state" }, 503);
    }
  }
  return json({ success: true });
}