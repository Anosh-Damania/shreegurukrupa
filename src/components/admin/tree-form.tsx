"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createTreeAction, updateTreeAction, type CreateState } from "@/app/admin/actions";
import { AdminForm, Alert, Button, Checkbox, Field, SubmitButton, TextArea, TextInput } from "@/components/admin/ui";
import type { ActionResult } from "@/lib/actions";

export interface TreeFormValues {
  name: string;
  slug: string;
  description: string;
  isPublished: boolean;
}

/** Create a new collection. On success the router navigates to its tree page. */
export function CreateTreeForm() {
  const router = useRouter();
  const [state, formAction] = useActionState<CreateState, FormData>(createTreeAction, null);

  useEffect(() => {
    if (state?.ok) router.push(`/admin/collections/${state.data}`);
  }, [state, router]);

  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;

  return (
    <AdminForm action={formAction} state={state} restoreWhen={(s) => Boolean(s && !(s as { ok: boolean }).ok)} className="space-y-4">
      {state && !state.ok ? <Alert>{state.error}</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="new-tree-name" required error={fieldErrors?.name}>
          <TextInput id="new-tree-name" name="name" required placeholder="e.g. Silk" />
        </Field>
        <Field label="URL slug" htmlFor="new-tree-slug" hint="Leave blank to derive from the name" error={fieldErrors?.slug}>
          <TextInput id="new-tree-slug" name="slug" placeholder="silk" />
        </Field>
      </div>
      <Field label="Description" htmlFor="new-tree-description" hint="Optional intro shown at the top of the collection page" error={fieldErrors?.description}>
        <TextArea id="new-tree-description" name="description" rows={2} placeholder="A short editorial line about this collection." />
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
          <input type="checkbox" name="isPublished" defaultChecked className="h-4 w-4 accent-ink" />
          Published on the website
        </label>
        <SubmitButton pendingLabel="Creating…">Create collection</SubmitButton>
      </div>
    </AdminForm>
  );
}

/** Edit the collection's own name, slug, description and publication state. */
export function EditTreeForm({ treeId, initial }: { treeId: string; initial: TreeFormValues }) {
  const [state, formAction] = useActionState<ActionResult | null, FormData>(updateTreeAction.bind(null, treeId), null);
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;

  return (
    <AdminForm action={formAction} state={state} restoreWhen={(s) => Boolean(s && !(s as { ok: boolean }).ok)} className="space-y-4">
      {state && !state.ok ? <Alert>{state.error}</Alert> : null}
      {state?.ok ? <Alert tone="success">Collection details saved.</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="tree-name" required error={fieldErrors?.name}>
          <TextInput id="tree-name" name="name" defaultValue={initial.name} required />
        </Field>
        <Field label="URL slug" htmlFor="tree-slug" hint="Changing this changes the public URL" error={fieldErrors?.slug}>
          <TextInput id="tree-slug" name="slug" defaultValue={initial.slug} />
        </Field>
      </div>
      <Field label="Description" htmlFor="tree-description" error={fieldErrors?.description}>
        <TextArea id="tree-description" name="description" rows={2} defaultValue={initial.description} />
      </Field>
      <Checkbox name="isPublished" label="Published on the website" hint="Unpublishing hides this collection and everything inside it without deleting anything." defaultChecked={initial.isPublished} />
      <div className="flex items-center gap-3">
        <SubmitButton>Save collection</SubmitButton>
        <Button type="reset" variant="ghost">
          Reset
        </Button>
      </div>
    </AdminForm>
  );
}
