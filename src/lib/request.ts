import { headers } from "next/headers";

/**
 * Best-effort client identifier for login throttling. Behind a trusted reverse proxy the
 * first `X-Forwarded-For` hop is the real client; without one we fall back to a constant
 * so the throttle still limits password guessing per account.
 */
export async function getClientKey(): Promise<string> {
  const h = await headers();
  if (process.env.TRUST_PROXY === "true") {
    const xff = h.get("x-forwarded-for");
    if (xff) return xff.split(",")[0]!.trim().slice(0, 64);
    const realIp = h.get("x-real-ip");
    if (realIp) return realIp.trim().slice(0, 64);
  }
  return "direct";
}

export function isSafeRelativePath(path: string | null | undefined): path is string {
  return typeof path === "string" && path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/\\");
}
