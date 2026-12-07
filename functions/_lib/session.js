const JSON_HEADERS = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const COOKIE_NAME = "__Host-hd_admin_session";
const SESSION_SECONDS = 8 * 60 * 60;

export const json = (body, status = 200, extraHeaders = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...JSON_HEADERS, ...extraHeaders }
  });

function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function encodeBase64Url(value) {
  let binary = "";
  value.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function readCookie(request, name) {
  const cookie = request.headers.get("Cookie") || "";
  const entry = cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(name + "="));
  return entry ? entry.slice(name.length + 1) : "";
}

async function getSigningKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export function sessionCookie(token, maxAge = SESSION_SECONDS) {
  return COOKIE_NAME + "=" + token +
    "; Path=/; Max-Age=" + maxAge + "; HttpOnly; Secure; SameSite=Strict";
}

export function clearSessionCookie() {
  return sessionCookie("", 0);
}

export async function createSession(secret) {
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const payload = encodeBase64Url(new TextEncoder().encode(JSON.stringify({ exp: expiresAt })));
  const key = await getSigningKey(secret);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload)));
  return { token: payload + "." + encodeBase64Url(signature), expiresAt };
}

export async function requireAdmin(request, env) {
  const secret = String(env.ADMIN_SESSION_SECRET || "");
  if (secret.length < 32) {
    return json({ success: false, message: "Admin session secret is not configured" }, 500);
  }

  const token = readCookie(request, COOKIE_NAME);
  const parts = token.split(".");
  if (parts.length !== 2) {
    return json({ success: false, message: "Authentication required" }, 401);
  }

  let payload;
  try {
    payload = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[0])));
  } catch {
    return json({ success: false, message: "Invalid session" }, 401);
  }

  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(payload.exp) || payload.exp <= now) {
    return json({ success: false, message: "Session expired" }, 401);
  }

  try {
    const key = await getSigningKey(secret);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      decodeBase64Url(parts[1]),
      new TextEncoder().encode(parts[0])
    );
    return valid ? null : json({ success: false, message: "Invalid session" }, 401);
  } catch {
    return json({ success: false, message: "Unable to verify admin session" }, 503);
  }
}

export async function matchesAdminPassword(password, expectedPassword) {
  const encoder = new TextEncoder();
  const providedDigest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(password)));
  const expectedDigest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(expectedPassword)));
  let difference = 0;
  for (let index = 0; index < providedDigest.length; index += 1) {
    difference |= providedDigest[index] ^ expectedDigest[index];
  }
  return difference === 0;
}

export function isSameOrigin(request) {
  return request.headers.get("Origin") === new URL(request.url).origin;
}
