import { z } from "zod";
import { ZodError } from "zod";
import { AppError, ForbiddenError, UnauthorizedError, ValidationError } from "@/lib/domain/errors";
import { getCurrentUser, type SessionUser } from "@/lib/auth/guard";

/** Uniform result shape returned by every server action to the client forms. */
export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function fail(error: string, fieldErrors?: Record<string, string>): ActionResult<never> {
  return { ok: false, error, fieldErrors };
}

/** Zod issues -> a flat map of first message per field path. */
export function fieldErrorsFromZod(err: ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_form";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/** Convert any thrown error into a safe ActionResult, hiding internals from the client. */
export function toFailure(err: unknown): ActionResult<never> {
  if (err instanceof ZodError) {
    const fields = fieldErrorsFromZod(err);
    const first = Object.values(fields)[0] ?? "Please check the form and try again.";
    return fail(first, fields);
  }
  if (err instanceof AppError) {
    const fields = (err as AppError & { fieldErrors?: Record<string, string> }).fieldErrors;
    return fail(err.message, fields);
  }
  if (err instanceof Error && err.name === "MediaInUseError") {
    return fail(err.message);
  }
  // Never leak stack traces or SQL details to the browser.
  console.error("[action] unexpected error:", err);
  return fail("Something went wrong. Please try again.");
}

/** Parse form data with a Zod schema, throwing ValidationError with field info. */
export function parseOrThrow<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const fields = fieldErrorsFromZod(result.error);
    const first = Object.values(fields)[0] ?? "Please check the form and try again.";
    const err = new ValidationError(first);
    (err as ValidationError & { fieldErrors?: Record<string, string> }).fieldErrors = fields;
    throw err;
  }
  return result.data;
}

/** Require a signed-in user; throws UnauthorizedError otherwise. */
export async function requireActionUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError("Your session has expired. Sign in again.");
  return user;
}

export async function requireActionAdmin(): Promise<SessionUser> {
  const user = await requireActionUser();
  if (user.role !== "admin") throw new ForbiddenError("Administrator access is required");
  return user;
}

/** True when a thrown error is a redirect/notFound control-flow signal from Next. */
export function isNextControlFlow(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "digest" in err &&
    typeof (err as { digest?: unknown }).digest === "string" &&
    /^(NEXT_REDIRECT|NEXT_NOT_FOUND|NEXT_HTTP_ERROR_FALLBACK)/.test((err as { digest: string }).digest)
  );
}
