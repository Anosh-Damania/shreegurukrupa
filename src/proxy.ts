import { NextResponse, type NextRequest } from "next/server";

/**
 * Exposes the requested admin path to server components as an internal request header.
 * The protected admin layout uses it to build the `/admin/login?next=…` return path
 * without trusting client-supplied headers. Only non-public paths are stamped.
 *
 * Next.js 16 renamed the `middleware` file convention to `proxy`; see the local docs at
 * `node_modules/next/dist/docs/app/api-reference/file-conventions/proxy.md`.
 */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set("x-admin-path", `${request.nextUrl.pathname}${request.nextUrl.search}`);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/admin", "/admin/((?!login).*)"],
};
