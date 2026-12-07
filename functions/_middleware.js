import { json, requireAdmin } from "./_lib/session.js";

export async function onRequest(context) {
  const path = new URL(context.request.url).pathname;
  const isLoginEndpoint = path === "/api/admin/login" || path === "/api/admin/logout";
  if (isLoginEndpoint) return context.next();

  const isAdminPage = path === "/admin.html" || path === "/admin.js";
  const isAdminApi = path.startsWith("/api/admin/");
  if (!isAdminPage && !isAdminApi) return context.next();

  const denied = await requireAdmin(context.request, context.env);
  if (!denied) return context.next();

  if (isAdminPage && path === "/admin.html") {
    return Response.redirect(new URL("/admin-login.html?next=%2Fadmin.html", context.request.url), 302);
  }
  if (isAdminApi) return denied;

  return new Response("Unauthorized", {
    status: 401,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
  });
}
