import { createSession, isSameOrigin, json, matchesAdminPassword, sessionCookie } from "../../_lib/session.js";

export async function onRequestPost({ request, env }) {
  const password = String(env.ADMIN_PASSWORD || "");
  const sessionSecret = String(env.ADMIN_SESSION_SECRET || "");
  if (password.length < 16 || sessionSecret.length < 32) {
    return json({ success: false, message: "Admin login is not configured" }, 500);
  }
  if (!isSameOrigin(request)) return json({ success: false, message: "Invalid request origin" }, 403);
  if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) {
    return json({ success: false, message: "JSON request required" }, 415);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ success: false, message: "Invalid request" }, 400);
  }

  const supplied = body && typeof body.password === "string" ? body.password : "";
  if (supplied.length > 256 || !(await matchesAdminPassword(supplied, password))) {
    return json({ success: false, message: "Passwort ist falsch." }, 401);
  }

  const session = await createSession(sessionSecret);
  return json({ success: true }, 200, { "Set-Cookie": sessionCookie(session.token) });
}
