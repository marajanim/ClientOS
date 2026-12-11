"use client";

import { useEffect, useState } from "react";
import { Square, Timer as TimerIcon } from "lucide-react";
import { ActionForm, SubmitButton, type FormAction } from "./forms";

function fmt(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function RunningTimer({ startedAt, label, stop }: { startedAt: string; label: string; stop: FormAction }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const sec = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000));
  return (
    <ActionForm action={stop} className="flex items-center gap-2 rounded-lg bg-emerald-50 px-2 py-1 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
      <TimerIcon size={14} className="animate-pulse" />
      <span className="max-w-40 truncate text-xs" title={label}>
        {label}
      </span>
      <span className="font-mono text-xs tabular-nums" suppressHydrationWarning>
        {fmt(sec)}
      </span>
      <SubmitButton variant="ghost" size="sm" pendingText="…">
        <Square size={12} /> Stop
      </SubmitButton>
    </ActionForm>
  );
}
