"use client";

import { useOptimistic, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";

export type KanbanItem = { id: string; column: string; node: ReactNode };
export type KanbanColumn = { key: string; label: string; footer?: ReactNode; accent?: string };

export function Kanban({
  columns,
  items,
  onMove,
  readOnly,
}: {
  columns: KanbanColumn[];
  items: KanbanItem[];
  onMove: (id: string, column: string, index: number) => Promise<unknown>;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [, start] = useTransition();
  const [optimistic, move] = useOptimistic(items, (state, m: { id: string; column: string; index: number }) => {
    const item = state.find((i) => i.id === m.id);
    if (!item) return state;
    const rest = state.filter((i) => i.id !== m.id);
    const col = rest.filter((i) => i.column === m.column);
    const others = rest.filter((i) => i.column !== m.column);
    col.splice(m.index, 0, { ...item, column: m.column });
    return [...others, ...col];
  });

  function drop(e: React.DragEvent, column: string) {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain");
    if (!id) return;
    const colEl = e.currentTarget as HTMLElement;
    const cards = Array.from(colEl.querySelectorAll<HTMLElement>("[data-card]")).filter((c) => c.dataset.card !== id);
    let index = cards.length;
    for (let i = 0; i < cards.length; i++) {
      const r = cards[i]!.getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2) {
        index = i;
        break;
      }
    }
    start(async () => {
      move({ id, column, index });
      await onMove(id, column, index);
      router.refresh();
    });
  }

  return (
    <div className="flex gap-4 overflow-x-auto pb-4">
      {columns.map((col) => {
        const colItems = optimistic.filter((i) => i.column === col.key);
        return (
          <div
            key={col.key}
            className="flex w-72 shrink-0 flex-col rounded-xl bg-slate-100/80 p-2 dark:bg-slate-900/60"
            onDragOver={(e) => !readOnly && e.preventDefault()}
            onDrop={(e) => !readOnly && drop(e, col.key)}
          >
            <div className="mb-2 flex items-center justify-between px-1.5 pt-1">
              <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                <span className="h-2 w-2 rounded-full" style={{ background: col.accent ?? "#94a3b8" }} />
                {col.label}
              </span>
              <span className="rounded-full bg-white px-2 text-xs text-slate-500 dark:bg-slate-800">{colItems.length}</span>
            </div>
            <div className="flex min-h-16 flex-1 flex-col gap-2">
              {colItems.map((item) => (
                <div
                  key={item.id}
                  data-card={item.id}
                  draggable={!readOnly}
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/plain", item.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  className={clsx("rounded-lg border border-slate-200 bg-white p-3 shadow-xs dark:border-slate-800 dark:bg-slate-900", !readOnly && "cursor-grab active:cursor-grabbing")}
                >
                  {item.node}
                </div>
              ))}
            </div>
            {col.footer && <div className="mt-2">{col.footer}</div>}
          </div>
        );
      })}
    </div>
  );
}
