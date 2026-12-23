"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Pencil, Shield, ShieldOff, Trash2, UserPlus, X } from "lucide-react";
import {
  createUserAction,
  changePasswordAction,
  setUserRoleAction,
  removeUserAction,
  renameUserAction,
} from "@/app/admin/actions";
import { AdminForm, Alert, Badge, Button, Field, Panel, Select, SubmitButton, TextInput } from "@/components/admin/ui";
import type { ActionResult } from "@/lib/actions";

export interface UserRow {
  id: string;
  name: string;
  email: string;
  role: "admin" | "editor";
  createdAt: string;
  isSelf: boolean;
}

export function UsersManager({ users, currentUserId }: { users: UserRow[]; currentUserId: string }) {
  const [createState, createFormAction] = useActionState<ActionResult | null, FormData>(createUserAction, null);
  const error = createState && !createState.ok ? createState.error : null;

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="lg:col-span-2">
        <Panel title={`Users (${users.length})`} description="Editors can manage all content. Administrators can also manage users.">
          <ul className="divide-y divide-line">
            {users.map((u) => (
              <UserRowItem key={u.id} user={u} isSelf={u.id === currentUserId} />
            ))}
          </ul>
        </Panel>
      </div>

      <div className="space-y-6">
        <Panel title="Add a user">
          <AdminForm action={createFormAction} state={createState} restoreWhen={(s) => Boolean(s && !(s as { ok: boolean }).ok)} className="space-y-4">
            {error ? <Alert>{error}</Alert> : null}
            {createState?.ok ? <Alert tone="success">User created. Share the password securely — they can change it after signing in.</Alert> : null}
            <Field label="Full name" htmlFor="new-user-name" required error={createState && !createState.ok ? createState.fieldErrors?.name : undefined}>
              <TextInput id="new-user-name" name="name" required autoComplete="off" />
            </Field>
            <Field label="Email" htmlFor="new-user-email" required error={createState && !createState.ok ? createState.fieldErrors?.email : undefined}>
              <TextInput id="new-user-email" name="email" type="email" required autoComplete="off" />
            </Field>
            <Field label="Temporary password" htmlFor="new-user-password" required hint="10+ chars, 3 of: lower, upper, digit, symbol" error={createState && !createState.ok ? createState.fieldErrors?.password : undefined}>
              <TextInput id="new-user-password" name="password" type="text" required autoComplete="new-password" className="font-mono" />
            </Field>
            <Field label="Role" htmlFor="new-user-role" required error={createState && !createState.ok ? createState.fieldErrors?.role : undefined}>
              <Select id="new-user-role" name="role" defaultValue="editor">
                <option value="editor">Editor — manage content</option>
                <option value="admin">Administrator — content + users</option>
              </Select>
            </Field>
            <SubmitButton pendingLabel="Creating…" className="w-full">
              <UserPlus className="h-4 w-4" strokeWidth={1.8} />
              Create user
            </SubmitButton>
          </AdminForm>
        </Panel>
        <div className="rounded-lg border border-line bg-paper-dim/60 p-4 text-xs leading-relaxed text-ink-soft">
          <p className="font-semibold text-ink">Good practice</p>
          <p className="mt-1.5">Give each person their own account. Removing a user signs them out everywhere immediately and keeps their content.</p>
        </div>
      </div>
    </div>
  );
}

function UserRowItem({ user, isSelf }: { user: UserRow; isSelf: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(user.name);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const run = (fn: () => Promise<ActionResult>, done?: () => void) => {
    setError(null);
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) {
        setError(res.error);
        return;
      }
      done?.();
      router.refresh();
    });
  };

  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${user.role === "admin" ? "bg-ink text-paper" : "bg-paper-dim text-ink-soft"}`}>
            {user.name.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            {renaming ? (
              <form
                className="flex items-center gap-1.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(() => renameUserAction(user.id, name), () => setRenaming(false));
                }}
              >
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  aria-label="Name"
                  autoFocus
                  maxLength={120}
                  className="h-8 w-44 rounded-md border border-line bg-white px-2 text-sm text-ink focus:border-ink focus:outline-none"
                />
                <button type="submit" disabled={pending || !name.trim()} aria-label="Save name" className="inline-flex h-8 w-8 items-center justify-center rounded bg-ink text-paper disabled:opacity-50">
                  {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" strokeWidth={2.2} />}
                </button>
                <button type="button" onClick={() => { setName(user.name); setRenaming(false); }} aria-label="Cancel rename" className="inline-flex h-8 w-8 items-center justify-center rounded text-ink-muted hover:bg-paper-dim">
                  <X className="h-3.5 w-3.5" strokeWidth={2} />
                </button>
              </form>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-ink">{user.name}</span>
                {user.role === "admin" ? <Badge tone="clay">Admin</Badge> : <Badge>Editor</Badge>}
                {isSelf ? <Badge tone="success">You</Badge> : null}
              </div>
            )}
            <p className="truncate text-xs text-ink-muted">{user.email}</p>
          </div>
        </div>

        {!renaming ? (
          <div className="flex flex-wrap items-center gap-1">
            <Button type="button" variant="ghost" size="sm" onClick={() => setRenaming(true)} disabled={pending} title="Rename">
              <Pencil className="h-3.5 w-3.5" strokeWidth={1.8} />
              Rename
            </Button>
            {!isSelf ? (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={pending}
                  onClick={() => run(() => setUserRoleAction(user.id, user.role === "admin" ? "editor" : "admin"))}
                  title={user.role === "admin" ? "Demote to editor" : "Promote to administrator"}
                >
                  {user.role === "admin" ? <ShieldOff className="h-3.5 w-3.5" strokeWidth={1.8} /> : <Shield className="h-3.5 w-3.5" strokeWidth={1.8} />}
                  {user.role === "admin" ? "Make editor" : "Make admin"}
                </Button>
                {confirmRemove ? (
                  <span className="inline-flex items-center gap-1">
                    <Button type="button" variant="danger" size="sm" disabled={pending} onClick={() => run(() => removeUserAction(user.id))}>
                      {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Confirm remove"}
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmRemove(false)} disabled={pending}>
                      Cancel
                    </Button>
                  </span>
                ) : (
                  <Button type="button" variant="ghost" size="sm" className="text-ink-muted hover:text-red-700" onClick={() => setConfirmRemove(true)} disabled={pending} title="Remove user">
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                    Remove
                  </Button>
                )}
              </>
            ) : null}
          </div>
        ) : null}
      </div>
      {error ? <p role="alert" className="mt-2 text-xs text-red-700">{error}</p> : null}
    </li>
  );
}

/* -------------------------------------------------------------------------- */
/*  Own account                                                                */
/* -------------------------------------------------------------------------- */

export function AccountPanel({ user }: { user: { name: string; email: string; role: string } }) {
  const router = useRouter();
  const [state, formAction] = useActionState<ActionResult | null, FormData>(changePasswordAction, null);
  const signedOut = Boolean(state?.ok);

  useEffect(() => {
    if (!signedOut) return;
    const t = window.setTimeout(() => {
      router.replace("/admin/login");
      router.refresh();
    }, 1500);
    return () => window.clearTimeout(t);
  }, [signedOut, router]);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel title="Your account">
        <dl className="space-y-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-ink-muted">Name</dt>
            <dd className="font-medium text-ink">{user.name}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-ink-muted">Email</dt>
            <dd className="font-medium text-ink">{user.email}</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-ink-muted">Role</dt>
            <dd className="font-medium text-ink capitalize">{user.role}</dd>
          </div>
        </dl>
        <p className="mt-5 text-xs leading-relaxed text-ink-muted">
          To update your name or role, ask another administrator. You can change your own password on the right.
        </p>
      </Panel>

      <Panel title="Change password" description="Changing your password signs you out of every device, including this one.">
        {signedOut ? (
          <Alert tone="success">Password changed. Redirecting to the sign-in page…</Alert>
        ) : (
          <AdminForm action={formAction} state={state} className="space-y-4">
            {state && !state.ok ? <Alert>{state.error}</Alert> : null}
            <Field label="Current password" htmlFor="acc-current" required>
              <TextInput id="acc-current" name="currentPassword" type="password" autoComplete="current-password" required />
            </Field>
            <Field label="New password" htmlFor="acc-new" required hint="10+ chars, 3 of: lower, upper, digit, symbol">
              <TextInput id="acc-new" name="newPassword" type="password" autoComplete="new-password" required />
            </Field>
            <SubmitButton pendingLabel="Updating…">Update password</SubmitButton>
          </AdminForm>
        )}
      </Panel>
    </div>
  );
}
