"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import type { ActionResult } from "@/lib/actions";
import { Button } from "@/components/admin/ui";

type Variant = "primary" | "secondary" | "danger" | "ghost";

/**
 * Runs a server action from a click. Used for row-level operations (publish toggles,
 * delete, reorder, move) that don't belong to a full form. Deletion asks for
 * confirmation first, both inline and via a native confirm for keyboard users.
 */
export function ActionButton({
  action,
  children,
  confirmMessage,
  variant = "secondary",
  size = "sm",
  className = "",
  onDone,
  redirectTo,
  ariaLabel,
}: {
  action: () => Promise<ActionResult<unknown>>;
  children: React.ReactNode;
  confirmMessage?: string;
  variant?: Variant;
  size?: "sm" | "md";
  className?: string;
  onDone?: (result: ActionResult<unknown>) => void;
  redirectTo?: string;
  ariaLabel?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const run = () => {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (!result.ok) {
          setError(result.error);
          onDone?.(result);
          return;
        }
        onDone?.(result);
        if (redirectTo) router.push(redirectTo);
        router.refresh();
      } catch {
        setError("Something went wrong. Please try again.");
      }
    });
  };

  const handleClick = () => {
    if (confirmMessage && !confirming) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    run();
  };

  return (
    <span className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
      <Button
        type="button"
        variant={confirming ? "danger" : variant}
        size={size}
        disabled={pending}
        onClick={handleClick}
        aria-label={ariaLabel}
        title={error ?? undefined}
      >
        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : null}
        {confirming ? (confirmMessage ?? "Confirm?") : children}
      </Button>
      {confirming && !pending ? (
        <Button type="button" variant="ghost" size={size} onClick={() => setConfirming(false)}>
          Cancel
        </Button>
      ) : null}
      {error ? (
        <span role="alert" className="w-full text-xs text-red-700">
          {error}
        </span>
      ) : null}
    </span>
  );
}
