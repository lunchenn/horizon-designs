import { clearSessionCookie, isSameOrigin, json } from "../../_lib/session.js";

export async function onRequestPost({ request }) {
  if (!isSameOrigin(request)) return json({ success: false, message: "Invalid request origin" }, 403);
  return json({ success: true }, 200, { "Set-Cookie": clearSessionCookie() });
}
