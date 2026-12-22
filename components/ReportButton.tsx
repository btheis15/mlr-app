"use client";

import { useState } from "react";
import { Icon } from "@/components/Icon";
import { reportContent, REPORT_REASONS, type ReportEntity } from "@/lib/moderation";

/**
 * A small "Report" affordance for a post or comment. Tapping opens a short list
 * of reasons; choosing one calls the `report_content` RPC (which dedups and
 * auto-holds an item once enough members flag it). Guests are routed to sign-in
 * first — reporting is tied to identity so it can't be abused anonymously.
 *
 * `variant="post"` is a flag icon (post header); `variant="comment"` is
 * a quiet "Flag" link (inline with a comment).
 */
export function ReportButton({
  entity,
  entityId,
  needsSignIn,
  variant = "post",
  onReported,
}: {
  entity: ReportEntity;
  entityId: string;
  needsSignIn: () => boolean; // returns true if it handled a guest (stop)
  variant?: "post" | "comment";
  onReported?: (entityId: string) => void; // hide it locally for the flagger
}) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const choose = async (reason: string) => {
    setBusy(true);
    setErr(null);
    const msg = await reportContent(entity, entityId, reason);
    setBusy(false);
    if (msg) {
      setErr(msg);
      return;
    }
    setOpen(false);
    setDone(true);
    onReported?.(entityId);
  };

  if (done) {
    return (
      <span className={variant === "comment" ? "shrink-0 text-xs text-faint" : "px-3 py-1.5 text-xs text-faint"}>
        Flagged ✓
      </span>
    );
  }

  const trigger = (
    <button
      type="button"
      onClick={() => {
        if (needsSignIn()) return;
        setOpen((o) => !o);
      }}
      aria-label="Flag as inappropriate"
      className={
        variant === "comment"
          ? "press shrink-0 text-faint hover:text-accent"
          : "press flex h-10 w-10 items-center justify-center rounded-full text-faint hover:text-accent"
      }
    >
      {variant === "comment" ? "Flag" : <Icon name="flag" size={18} />}
    </button>
  );

  if (!open) return trigger;

  return (
    <div className="relative inline-block">
      {trigger}
      <div className="absolute right-0 z-10 mt-1 w-52 space-y-1 rounded-xl bg-card p-1.5 text-left shadow-lg ring-1 ring-border">
        <p className="px-2 pt-1 text-xs font-semibold uppercase tracking-wide text-faint">Flag as inappropriate — why?</p>
        {REPORT_REASONS.map((r) => (
          <button
            key={r}
            type="button"
            disabled={busy}
            onClick={() => choose(r)}
            className="press block w-full rounded-lg px-2 py-1.5 text-left text-xs text-foreground/75 hover:bg-background disabled:opacity-50"
          >
            {r}
          </button>
        ))}
        {err && <p className="px-2 py-1 text-xs text-accent">{err}</p>}
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="press block w-full rounded-lg px-2 py-1.5 text-left text-xs text-faint"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
