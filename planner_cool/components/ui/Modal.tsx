"use client";

import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
import { X } from "lucide-react";

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      className="m-auto w-[min(92vw,620px)] rounded-[28px] border-2 border-ink bg-card p-0 text-ink shadow-[8px_8px_0_var(--ink)] backdrop:bg-ink/50 backdrop:backdrop-blur-sm focus:outline-none"
    >
      <div className="flex items-start justify-between gap-4 border-b-2 border-ink/15 p-5">
        <div>
          <h2 id={titleId} className="display text-xl leading-none text-ink">
            {title}
          </h2>
          {description ? (
            <p id={descriptionId} className="mt-2 text-xs leading-relaxed text-muted">
              {description}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-ink bg-paper text-ink transition hover:bg-sun"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div data-lenis-prevent className="max-h-[70vh] overflow-y-auto p-5">
        {children}
      </div>
    </dialog>
  );
}
