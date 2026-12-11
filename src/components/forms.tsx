"use client";

import { createContext, useActionState, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import clsx from "clsx";
import { X } from "lucide-react";

export type ActionState = { ok?: boolean; error?: string; message?: string; at?: number } | undefined;
export type FormAction = (prev: ActionState, fd: FormData) => Promise<ActionState>;

const ModalCtx = createContext<{ close: () => void } | null>(null);

export function SubmitButton({ children, className, variant = "primary", pendingText, size }: { children: ReactNode; className?: string; variant?: "primary" | "secondary" | "danger" | "ghost"; pendingText?: string; size?: "sm" }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={clsx("btn", `btn-${variant}`, size === "sm" && "btn-sm", className)}>
      {pending ? pendingText ?? "Saving…" : children}
    </button>
  );
}

export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess,
  confirm,
  showSuccess = false,
}: {
  action: FormAction;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  confirm?: string;
  showSuccess?: boolean;
}) {
  const [state, formAction] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const modal = useContext(ModalCtx);
  useEffect(() => {
    if (state?.ok) {
      if (resetOnSuccess) ref.current?.reset();
      modal?.close();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.at]);
  return (
    <form
      ref={ref}
      action={formAction}
      className={className}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {children}
      {state?.error && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">{state.error}</p>}
      {state?.ok && showSuccess && state.message && <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">{state.message}</p>}
    </form>
  );
}

/** A one-button form, e.g. Delete / Mark paid. */
export function ActionButton({
  action,
  fields,
  children,
  confirm,
  variant = "secondary",
  size = "sm",
  className,
}: {
  action: FormAction;
  fields?: Record<string, string | number | boolean | null | undefined>;
  children: ReactNode;
  confirm?: string;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "sm";
  className?: string;
}) {
  return (
    <ActionForm action={action} confirm={confirm} className={clsx("inline", className)}>
      {fields && Object.entries(fields).map(([k, v]) => (v === null || v === undefined ? null : <input key={k} type="hidden" name={k} value={String(v)} />))}
      <SubmitButton variant={variant} size={size} pendingText="…">
        {children}
      </SubmitButton>
    </ActionForm>
  );
}

export function Modal({ trigger, title, children, triggerClass, wide }: { trigger: ReactNode; title: string; children: ReactNode; triggerClass?: string; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => {
    ref.current?.close();
    setOpen(false);
  };
  return (
    <ModalCtx.Provider value={{ close }}>
      <button
        type="button"
        className={triggerClass ?? "btn btn-primary"}
        onClick={() => {
          setOpen(true);
          ref.current?.showModal();
        }}
      >
        {trigger}
      </button>
      <dialog
        ref={ref}
        onClose={() => setOpen(false)}
        className={clsx(
          "m-auto w-[calc(100%-2rem)] rounded-2xl border border-slate-200 bg-white p-0 text-slate-800 shadow-2xl backdrop:bg-slate-900/50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200",
          wide ? "max-w-3xl" : "max-w-lg",
        )}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3 dark:border-slate-800">
          <h3 className="font-semibold">{title}</h3>
          <button type="button" onClick={close} className="btn btn-ghost btn-sm" aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className="max-h-[75vh] overflow-y-auto p-5">{open && children}</div>
      </dialog>
    </ModalCtx.Provider>
  );
}

/** <select> that submits its form when changed (for quick status changes). */
export function AutoSelect({ name, defaultValue, options, className }: { name: string; defaultValue?: string; options: { value: string; label: string }[]; className?: string }) {
  return (
    <select
      name={name}
      defaultValue={defaultValue}
      className={clsx("input !w-auto !py-1 text-xs", className)}
      onChange={(e) => e.currentTarget.form?.requestSubmit()}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
