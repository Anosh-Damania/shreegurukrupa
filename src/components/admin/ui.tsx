"use client";

import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import type { ReactNode } from "react";

/* -------------------------------------------------------------------------- */
/*  Forms                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * React 19 resets uncontrolled fields as soon as a `<form action={fn}>` settles, which
 * means a validation error would wipe everything the user typed. `AdminForm` snapshots
 * the submitted values and writes them back once the action's new state has rendered, so
 * errors keep the form filled in while success behaves normally.
 *
 * Pass the `useActionState` state as `state`; the restore runs whenever it changes.
 * Use `restoreWhen` for forms that should stay cleared after success (file uploads,
 * "create user").
 */
export function AdminForm({
  action,
  state,
  restoreWhen,
  className,
  children,
  ...rest
}: Omit<React.FormHTMLAttributes<HTMLFormElement>, "action"> & {
  action: (formData: FormData) => void;
  state: unknown;
  restoreWhen?: (state: unknown) => boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const submittedRef = useRef<FormData | null>(null);
  const mountedRef = useRef(false);

  useEffect(() => {
    // Skip the initial mount; only a settled submission triggers a restore.
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    const form = formRef.current;
    const data = submittedRef.current;
    if (!form || !data) return;
    if (restoreWhen && !restoreWhen(state)) return;
    // One macrotask later so React's own form reset has already run.
    const timer = window.setTimeout(() => restoreFormValues(form, data), 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restore reacts to a new action result only
  }, [state]);

  return (
    <form
      {...rest}
      ref={formRef}
      className={className}
      action={(formData) => {
        submittedRef.current = formData;
        action(formData);
      }}
    >
      {children}
    </form>
  );
}

/** Put the submitted values back into a form's inputs, textareas, selects and checkboxes. */
function restoreFormValues(form: HTMLFormElement, data: FormData): void {
  for (const el of Array.from(form.elements)) {
    if (el instanceof HTMLInputElement) {
      if (el.type === "file" || el.type === "submit" || el.type === "button" || el.type === "hidden" || el.type === "reset") continue;
      if (el.type === "checkbox") {
        el.checked = data.has(el.name);
        continue;
      }
      if (el.type === "radio") {
        el.checked = data.get(el.name) === el.value;
        continue;
      }
      const value = data.get(el.name);
      if (typeof value === "string") el.value = value;
    } else if (el instanceof HTMLTextAreaElement) {
      const value = data.get(el.name);
      if (typeof value === "string") el.value = value;
    } else if (el instanceof HTMLSelectElement) {
      if (el.multiple) {
        const chosen = new Set(data.getAll(el.name).filter((v): v is string => typeof v === "string"));
        for (const option of Array.from(el.options)) option.selected = chosen.has(option.value);
      } else {
        const value = data.get(el.name);
        if (typeof value === "string") el.value = value;
      }
    }
  }
}

/* -------------------------------------------------------------------------- */
/*  Form fields                                                               */
/* -------------------------------------------------------------------------- */

const inputClass =
  "w-full rounded-md border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/60 transition-colors focus:border-ink focus:outline-none disabled:bg-paper-dim disabled:text-ink-muted";

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  children,
  className = "",
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 flex items-baseline justify-between gap-2 text-xs font-semibold tracking-wide text-ink-soft">
        <span>
          {label}
          {required ? <span className="ml-0.5 text-clay" aria-hidden>*</span> : null}
        </span>
        {hint ? <span className="text-[11px] font-normal tracking-normal text-ink-muted normal-case">{hint}</span> : null}
      </label>
      {children}
      {error ? (
        <p role="alert" className="mt-1.5 text-xs text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const { className = "", ...rest } = props;
  return <input {...rest} className={`${inputClass} ${className}`} />;
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { className = "", ...rest } = props;
  return <textarea {...rest} className={`${inputClass} min-h-24 leading-relaxed ${className}`} />;
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  const { className = "", ...rest } = props;
  return <select {...rest} className={`${inputClass} h-[42px] ${className}`} />;
}

export function Checkbox({ label, hint, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-md border border-line bg-white px-3.5 py-3">
      <input {...props} type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-ink" />
      <span>
        <span className="block text-sm font-medium text-ink">{label}</span>
        {hint ? <span className="mt-0.5 block text-xs leading-relaxed text-ink-muted">{hint}</span> : null}
      </span>
    </label>
  );
}

/* -------------------------------------------------------------------------- */
/*  Buttons                                                                   */
/* -------------------------------------------------------------------------- */

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";

const buttonStyles: Record<ButtonVariant, string> = {
  primary: "bg-ink text-paper hover:bg-clay-deep border-transparent",
  secondary: "bg-white text-ink border-line hover:border-ink/40",
  danger: "bg-red-700 text-white hover:bg-red-800 border-transparent",
  ghost: "bg-transparent text-ink-soft hover:bg-paper-dim border-transparent",
};

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: "sm" | "md" }) {
  return (
    <button
      {...rest}
      className={`inline-flex items-center justify-center gap-2 rounded-md border font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
        size === "sm" ? "h-8 px-3 text-xs" : "h-10 px-4 text-sm"
      } ${buttonStyles[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

/** Submit button that reflects the enclosing form's pending state. */
export function SubmitButton({
  children,
  pendingLabel,
  variant = "primary",
  className = "",
}: {
  children: ReactNode;
  pendingLabel?: string;
  variant?: ButtonVariant;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant={variant} disabled={pending} className={className}>
      {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
      {pending ? (pendingLabel ?? "Saving…") : children}
    </Button>
  );
}

/* -------------------------------------------------------------------------- */
/*  Feedback                                                                  */
/* -------------------------------------------------------------------------- */

export function Alert({ tone = "error", children }: { tone?: "error" | "success" | "info"; children: ReactNode }) {
  const styles =
    tone === "error"
      ? "border-red-200 bg-red-50 text-red-800"
      : tone === "success"
        ? "border-emerald-200 bg-emerald-50 text-emerald-900"
        : "border-line bg-paper-dim text-ink-soft";
  const Icon = tone === "success" ? CheckCircle2 : AlertCircle;
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`flex items-start gap-2.5 rounded-md border px-3.5 py-2.5 text-sm ${styles}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Layout                                                                    */
/* -------------------------------------------------------------------------- */

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="font-display text-3xl text-ink sm:text-[2rem]">{title}</h1>
        {description ? <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Panel({ title, description, children, className = "" }: { title?: string; description?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-line bg-white p-5 shadow-[0_1px_2px_rgb(29_26_23/0.04)] sm:p-6 ${className}`}>
      {title ? (
        <div className="mb-5">
          <h2 className="text-sm font-semibold tracking-wide text-ink uppercase">{title}</h2>
          {description ? <p className="mt-1 text-sm text-ink-muted">{description}</p> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "success" | "warning" | "clay" }) {
  const styles = {
    neutral: "bg-paper-dim text-ink-soft",
    success: "bg-emerald-50 text-emerald-800",
    warning: "bg-amber-50 text-amber-800",
    clay: "bg-clay/12 text-clay-deep",
  }[tone];
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${styles}`}>{children}</span>;
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-lg border border-dashed border-line bg-paper px-6 py-14 text-center">
      <p className="font-display text-xl text-ink">{title}</p>
      {description ? <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-muted">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
