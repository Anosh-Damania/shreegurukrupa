/**
 * Create the first administrator from environment variables. Safe to run repeatedly: if
 * the email already exists, the password is left untouched unless RESET_PASSWORD=1.
 *
 *   ADMIN_EMAIL=owner@example.com ADMIN_PASSWORD='...' ADMIN_NAME='Store Owner' npm run admin:create
 */
import "./load-env";
import { eq } from "drizzle-orm";
import { closeDb, getDb } from "../src/lib/db";
import { users } from "../src/lib/db/schema";
import { hashPassword, validatePasswordStrength } from "../src/lib/auth/password";

async function main() {
  const email = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? "";
  const name = (process.env.ADMIN_NAME ?? "Administrator").trim();
  if (!email || !password) {
    console.error("ADMIN_EMAIL and ADMIN_PASSWORD are required.");
    process.exit(1);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error("ADMIN_EMAIL is not a valid email address.");
    process.exit(1);
  }
  const weak = validatePasswordStrength(password);
  if (weak) {
    console.error(`ADMIN_PASSWORD rejected: ${weak}`);
    process.exit(1);
  }

  const db = getDb();
  const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const passwordHash = await hashPassword(password);
  if (existing[0]) {
    if (process.env.RESET_PASSWORD === "1") {
      await db.update(users).set({ passwordHash, name, role: "admin", updatedAt: new Date() }).where(eq(users.id, existing[0].id));
      console.log(`Updated administrator ${email} (password reset).`);
    } else {
      console.log(`User ${email} already exists; nothing to do (set RESET_PASSWORD=1 to reset the password).`);
    }
    return;
  }
  await db.insert(users).values({ email, name, passwordHash, role: "admin" });
  console.log(`Created administrator ${email}.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
