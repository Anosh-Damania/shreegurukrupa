import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { sessions, users, type User, type UserRole } from "@/lib/db/schema";
import { ConflictError, RateLimitError, UnauthorizedError, ValidationError } from "@/lib/domain/errors";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { generateSessionToken, hashSessionToken, sessionExpiry } from "@/lib/auth/session";
import {
  deleteExpiredSessions,
  deleteSession,
  deleteSessionsForUser,
  findUserByEmail,
  findUserById,
  updateUserPassword,
} from "@/lib/repositories/users";
import type { CreateUserInput } from "@/lib/validation/schemas";
import { loginSchema } from "@/lib/validation/schemas";

/* -------------------------------------------------------------------------- */
/*  Login throttling                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Simple in-memory throttle per (email + client key). Good enough for a single-instance
 * deployment; it raises the cost of online password guessing without any external store.
 * Resets when the process restarts, which is acceptable for a boutique CMS.
 */
const attempts = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 8;

function throttleKey(email: string, clientKey: string): string {
  return `${email.toLowerCase()}|${clientKey}`;
}

export function checkLoginAllowed(email: string, clientKey: string, now = Date.now()): void {
  const entry = attempts.get(throttleKey(email, clientKey));
  if (!entry) return;
  if (entry.resetAt <= now) {
    attempts.delete(throttleKey(email, clientKey));
    return;
  }
  if (entry.count >= MAX_ATTEMPTS) {
    const minutes = Math.max(1, Math.ceil((entry.resetAt - now) / 60000));
    throw new RateLimitError(`Too many sign-in attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`);
  }
}

export function recordLoginFailure(email: string, clientKey: string, now = Date.now()): void {
  const key = throttleKey(email, clientKey);
  const entry = attempts.get(key);
  if (!entry || entry.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
  // Opportunistically drop stale entries so the map cannot grow without bound.
  if (attempts.size > 5000) {
    for (const [k, v] of attempts) if (v.resetAt <= now) attempts.delete(k);
  }
}

export function clearLoginFailures(email: string, clientKey: string): void {
  attempts.delete(throttleKey(email, clientKey));
}

export function resetThrottleForTests(): void {
  attempts.clear();
}

/* -------------------------------------------------------------------------- */
/*  Sign in / session                                                          */
/* -------------------------------------------------------------------------- */

/** Verify credentials and create a session. Returns the raw token (to be set as cookie). */
export async function signIn(
  input: { email: string; password: string },
  clientKey: string,
): Promise<{ token: string; user: User; expiresAt: Date }> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) throw new UnauthorizedError("Invalid email or password");
  const { email, password } = parsed.data;

  checkLoginAllowed(email, clientKey);

  const db = getDb();
  const user = await findUserByEmail(db, email);
  // Always run a hash comparison so a missing account is not distinguishable by timing.
  const fallbackHash = "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$" + Buffer.alloc(64).toString("base64");
  const ok = await verifyPassword(password, user?.passwordHash ?? fallbackHash);
  if (!user || !ok) {
    recordLoginFailure(email, clientKey);
    throw new UnauthorizedError("Invalid email or password");
  }

  clearLoginFailures(email, clientKey);
  const now = new Date();
  await deleteExpiredSessions(db, now);
  const token = generateSessionToken();
  const expiresAt = sessionExpiry(now);
  await db.insert(sessions).values({ id: hashSessionToken(token), userId: user.id, expiresAt });
  return { token, user, expiresAt };
}

export async function signOut(token: string | undefined): Promise<void> {
  if (!token) return;
  await deleteSession(getDb(), hashSessionToken(token));
}

/* -------------------------------------------------------------------------- */
/*  Users (admin only; the caller checks the role)                             */
/* -------------------------------------------------------------------------- */

export type PublicUser = Omit<User, "passwordHash">;

function stripHash(user: User): PublicUser {
  return { id: user.id, email: user.email, name: user.name, role: user.role, createdAt: user.createdAt, updatedAt: user.updatedAt };
}

export async function createUser(input: CreateUserInput): Promise<PublicUser> {
  const db = getDb();
  const existing = await findUserByEmail(db, input.email);
  if (existing) throw new ConflictError("A user with that email already exists");
  const passwordHash = await hashPassword(input.password);
  const [created] = await db
    .insert(users)
    .values({ email: input.email, name: input.name, passwordHash, role: input.role })
    .returning();
  return stripHash(created!);
}

export async function changeOwnPassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
  const db = getDb();
  const user = await findUserById(db, userId);
  if (!user) throw new UnauthorizedError();
  const ok = await verifyPassword(currentPassword, user.passwordHash);
  if (!ok) throw new ValidationError("Current password is incorrect");
  const hash = await hashPassword(newPassword);
  await updateUserPassword(db, userId, hash);
  // Invalidate every other session for this account.
  await deleteSessionsForUser(db, userId);
}

async function adminCount(): Promise<number> {
  const rows = await getDb().select({ id: users.id }).from(users).where(eq(users.role, "admin"));
  return rows.length;
}

export async function setUserRole(userId: string, role: UserRole, actingUserId: string): Promise<void> {
  const db = getDb();
  if (userId === actingUserId) throw new ValidationError("You cannot change your own role");
  const target = await findUserById(db, userId);
  if (!target) throw new ValidationError("User not found");
  if (target.role === "admin" && role !== "admin" && (await adminCount()) <= 1) {
    throw new ValidationError("The last administrator cannot be demoted");
  }
  await db.update(users).set({ role, updatedAt: new Date() }).where(eq(users.id, userId));
  await deleteSessionsForUser(db, userId);
}

export async function removeUser(userId: string, actingUserId: string): Promise<void> {
  const db = getDb();
  if (userId === actingUserId) throw new ValidationError("You cannot delete your own account");
  const target = await findUserById(db, userId);
  if (!target) return;
  if (target.role === "admin" && (await adminCount()) <= 1) {
    throw new ValidationError("The last administrator cannot be deleted");
  }
  await db.delete(users).where(eq(users.id, userId));
}

export async function renameUser(userId: string, name: string): Promise<void> {
  const db = getDb();
  const target = await findUserById(db, userId);
  if (!target) throw new ValidationError("User not found");
  await db.update(users).set({ name, updatedAt: new Date() }).where(eq(users.id, userId));
}
