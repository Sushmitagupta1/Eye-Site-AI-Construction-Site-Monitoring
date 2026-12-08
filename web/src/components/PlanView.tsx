"use client";

import { useMemo, useState } from "react";

export type ScheduleTask = {
  id: string;
  phase: string;
  name: string;
  planned_start: string;
  planned_end: string;
  actual_start: string | null;
  actual_end: string | null;
  status: "completed" | "in_progress" | "not_started";
};

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const STATUS_BAR: Record<ScheduleTask["status"], string> = {
  completed: "bg-emerald-500",
  in_progress: "bg-amber-400",
  not_started: "bg-zinc-600",
};

function dayNum(iso: string): number {
  return Math.floor(new Date(`${iso}T00:00:00Z`).getTime() / 86_400_000);
}

export default function PlanView({ tasks }: { tasks: ScheduleTask[] }) {
  const [openId, setOpenId] = useState<string | null>(null);

  const chart = useMemo(() => {
    if (tasks.length === 0) return null;

    const days = tasks.flatMap((t) => [
      dayNum(t.planned_start),
      dayNum(t.planned_end),
      ...(t.actual_start ? [dayNum(t.actual_start)] : []),
      ...(t.actual_end ? [dayNum(t.actual_end)] : []),
    ]);
    const pad = 10;
    const start = Math.min(...days) - pad;
    const end = Math.max(...days) + pad;
    const pct = (iso: string) => ((dayNum(iso) - start) / (end - start)) * 100;
    const today = Math.floor(Date.now() / 86_400_000);

    const months: { label: string; pct: number }[] = [];
    const cursor = new Date(start * 86_400_000);
    cursor.setUTCDate(1);
    while (Math.floor(cursor.getTime() / 86_400_000) <= end) {
      const d = Math.floor(cursor.getTime() / 86_400_000);
      months.push({ label: MONTHS[cursor.getUTCMonth()], pct: ((d - start) / (end - start)) * 100 });
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }

    const phases: { phase: string; tasks: ScheduleTask[] }[] = [];
    for (const t of tasks) {
      const bucket = phases.find((p) => p.phase === t.phase);
      if (bucket) bucket.tasks.push(t);
      else phases.push({ phase: t.phase, tasks: [t] });
    }

    return { pct, todayPct: ((today - start) / (end - start)) * 100, months, phases };
  }, [tasks]);

  if (!chart) {
    return <p className="text-sm text-zinc-500">Loading schedule...</p>;
  }

  const { pct, todayPct, months, phases } = chart;
  const doneCount = tasks.filter((t) => t.status === "completed").length;

  return (
    <div className="mx-auto max-w-2xl">
      <p className="mb-3 font-mono text-[11px] uppercase tracking-widest text-zinc-500">
        the whole build &middot; {doneCount}/{tasks.length} tasks done
      </p>

      <div className="mb-3 flex flex-wrap items-center gap-4 font-mono text-[10px] uppercase tracking-wide text-zinc-400">
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-3 rounded-full bg-zinc-200/60" /> plan
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-3 rounded-full bg-emerald-500" /> completed
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-3 rounded-full bg-amber-400" /> in progress
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-px bg-red-400" /> today
        </span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-white/10 bg-black/20 p-2">
        <div className="relative min-w-[560px]">
          <div className="relative h-5 border-b border-white/10 font-mono text-[10px] text-zinc-500">
            {months.map((m, i) => (
              <span
                key={i}
                className="absolute -translate-x-1/2"
                style={{ left: `${m.pct}%` }}
              >
                {m.label}
              </span>
            ))}
          </div>

          <div className="relative">
            <div
              className="pointer-events-none absolute top-0 bottom-0 z-10 w-px bg-red-400/70"
              style={{ left: `${todayPct}%` }}
            />

            {phases.map((g) => (
              <div key={g.phase}>
                <div className="mt-2 rounded bg-white/5 px-2 py-1 font-mono text-[10px] uppercase tracking-wide text-zinc-300">
                  {g.phase}
                </div>
                {g.tasks.map((t) => {
                  const open = openId === t.id;
                  const planLeft = pct(t.planned_start);
                  const planWidth = Math.max(pct(t.planned_end) - planLeft, 0.6);
                  const actualLeft = t.actual_start ? pct(t.actual_start) : null;
                  const actualWidth =
                    actualLeft !== null
                      ? Math.max(pct(t.actual_end ?? t.actual_start!) - actualLeft, 0.6)
                      : 0;
                  return (
                    <div key={t.id} className="border-b border-white/5 py-1.5">
                      <button
                        onClick={() => setOpenId(open ? null : t.id)}
                        className="block w-full text-left"
                      >
                        <p className="truncate px-1 text-[11px] text-zinc-300">{t.name}</p>
                        <div className="relative mt-1 h-4 px-1">
                          <div
                            className="absolute top-0 h-1.5 rounded-full bg-zinc-200/60"
                            style={{ left: `${planLeft}%`, width: `${planWidth}%` }}
                          />
                          {actualLeft !== null && (
                            <div
                              className={`absolute top-2 h-1.5 rounded-full ${STATUS_BAR[t.status]}`}
                              style={{ left: `${actualLeft}%`, width: `${actualWidth}%` }}
                            />
                          )}
                        </div>
                      </button>
                      {open && (
                        <div className="mt-1 px-1 font-mono text-[10px] text-zinc-500">
                          <p>plan: {t.planned_start} to {t.planned_end}</p>
                          <p>
                            actual:{" "}
                            {t.actual_start
                              ? `${t.actual_start} to ${t.actual_end ?? "ongoing"}`
                              : "not started"}{" "}
                            &middot; {t.status.replace("_", " ")}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
      <p className="mt-2 text-center text-[11px] text-zinc-600">tap a task to see its dates</p>
    </div>
  );
}
