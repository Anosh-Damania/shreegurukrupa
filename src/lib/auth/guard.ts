import { cookies } from "next/headers";
import { cache } from "react";
import { getDb } from "@/lib/db";
import type { User, UserRole } from "@/lib/db/schema";
import { findSessionWithUser } from "@/lib/repositories/users";
import { ForbiddenError, UnauthorizedError } from "@/lib/domain/errors";
import { SESSION_COOKIE, hashSessionToken } from "./session";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

function toSessionUser(user: User): SessionUser {
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}

/**
 * Resolve the signed-in user for the current request. `cache` dedupes the lookup within a
 * single server render so layout + page + actions do not hit the DB repeatedly.
 */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = getDb();
  const found = await findSessionWithUser(db, hashSessionToken(token), new Date());
  if (!found) return null;
  return toSessionUser(found.user);
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "admin") throw new ForbiddenError("Administrator access is required");
  return user;
}

export function canManageUsers(role: UserRole): boolean {
  return role === "admin";
}
