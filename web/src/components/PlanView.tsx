"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

const SPRING = { type: "spring" as const, stiffness: 500, damping: 35 };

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

const PLUM = "#3a2d3c";

const ACTUAL_BAR: Record<ScheduleTask["status"], string> = {
  completed: "bg-emerald-600",
  in_progress: "bg-amber-500",
  not_started: "bg-stone-300",
};

const ROW_TINT: Record<ScheduleTask["status"], string> = {
  completed: "bg-emerald-50",
  in_progress: "bg-amber-50",
  not_started: "",
};

function dayNum(iso: string): number {
  return Math.floor(new Date(`${iso}T00:00:00Z`).getTime() / 86_400_000);
}

function humanDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].toLowerCase()}`;
}

function durationDays(startIso: string, endIso: string): number {
  return dayNum(endIso) - dayNum(startIso) + 1;
}

export default function PlanView({ tasks }: { tasks: ScheduleTask[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [withNames, setWithNames] = useState(true);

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

    const projectStart = Math.min(...tasks.map((t) => dayNum(t.planned_start)));
    const projectEnd = Math.max(...tasks.map((t) => dayNum(t.planned_end)));

    return {
      pct,
      todayPct: ((today - start) / (end - start)) * 100,
      months,
      phases,
      dayOfProject: today - projectStart + 1,
      totalProjectDays: projectEnd - projectStart + 1,
    };
  }, [tasks]);

  if (!chart) {
    return (
      <div className="mx-auto max-w-2xl space-y-2">
        <div className="shimmer-light h-4 w-40 rounded-sm" />
        <div className="shimmer-light h-7 w-56 rounded-sm" />
        <div className="shimmer-light mt-4 h-48 w-full rounded-sm" />
      </div>
    );
  }

  const { pct, todayPct, months, phases, dayOfProject, totalProjectDays } = chart;
  const openTask = tasks.find((t) => t.id === openId) ?? null;

  return (
    <div className="mx-auto max-w-2xl text-[#2b2230]">
      <p className="font-mono text-[11px] uppercase tracking-widest text-[#8a7a86]">
        the whole build &middot; day {dayOfProject} of {totalProjectDays}
      </p>
      <h2 className="mt-0.5 text-2xl font-bold tracking-tight">Plan and Actual</h2>

      <div className="mt-3 flex flex-wrap items-center gap-4 font-mono text-[10px] uppercase tracking-wide text-[#6b5c66]">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5" style={{ backgroundColor: PLUM }} /> plan
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 bg-emerald-600" /> completed
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 bg-amber-500" /> in progress
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-0.5 bg-emerald-700" /> today
        </span>
      </div>

      <p className="mt-3 text-sm leading-relaxed text-[#584a54]">
        Every task has two bars: the plan on top, the actual under it. A green row is
        completed. An amber row is in progress. Tap a line to read its dates.
      </p>

      <div className="relative mt-3 flex gap-2 rounded-sm border p-1" style={{ borderColor: PLUM }}>
        <button
          onClick={() => setWithNames(false)}
          className="relative z-10 flex-1 px-3 py-1.5 text-xs font-mono uppercase tracking-wide transition-colors active:scale-95"
          style={{ color: !withNames ? "#fff" : PLUM }}
        >
          {!withNames && (
            <motion.span layoutId="planTogglePill" transition={SPRING} className="absolute inset-0 -z-10 rounded-[2px]" style={{ backgroundColor: PLUM }} />
          )}
          Whole picture
        </button>
        <button
          onClick={() => setWithNames(true)}
          className="relative z-10 flex-1 px-3 py-1.5 text-xs font-mono uppercase tracking-wide transition-colors active:scale-95"
          style={{ color: withNames ? "#fff" : PLUM }}
        >
          {withNames && (
            <motion.span layoutId="planTogglePill" transition={SPRING} className="absolute inset-0 -z-10 rounded-[2px]" style={{ backgroundColor: PLUM }} />
          )}
          With names
        </button>
      </div>

      <div className="thin-scroll thin-scroll-dark mt-3 overflow-x-auto rounded-sm border border-[#e3dde1] bg-white shadow-sm">
        <div className="relative min-w-[560px]">
          <div className="relative h-6 border-b border-[#d8d2d6] font-mono text-[10px] text-[#8a7a86]">
            {months.map((m, i) => (
              <span key={i} className="absolute -translate-x-1/2" style={{ left: `${m.pct}%` }}>
                {m.label}
              </span>
            ))}
            <span
              className="absolute -translate-x-1/2 rounded-sm px-1 py-px text-[9px] font-semibold text-white shadow-sm"
              style={{ left: `${todayPct}%`, backgroundColor: "#1f7a3f" }}
            >
              today
            </span>
          </div>

          <div className="relative">
            <div
              className="pointer-events-none absolute top-0 bottom-0 z-10 w-px bg-emerald-700"
              style={{ left: `${todayPct}%` }}
            />

            {phases.map((g) => (
              <div key={g.phase}>
                <div
                  className="px-2 py-1.5 font-mono text-[10px] uppercase tracking-wide text-white"
                  style={{ backgroundColor: PLUM }}
                >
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
                    <button
                      key={t.id}
                      onClick={() => setOpenId(open ? null : t.id)}
                      className={`block w-full border-b border-[#ece7ea] py-1.5 text-left transition-colors hover:bg-black/[0.03] ${ROW_TINT[t.status]} ${
                        open ? "ring-1 ring-inset ring-[#3a2d3c]/30" : ""
                      }`}
                    >
                      {withNames && (
                        <p className="truncate px-2 text-[11px] text-[#584a54]">{t.name}</p>
                      )}
                      <div className="relative mt-1 h-4 px-2">
                        <div
                          className="absolute top-0 h-1.5 rounded-[1px] transition-all duration-300"
                          style={{ left: `${planLeft}%`, width: `${planWidth}%`, backgroundColor: PLUM }}
                        />
                        {actualLeft !== null && (
                          <div
                            className={`absolute top-2 h-1.5 rounded-[1px] transition-all duration-300 ${ACTUAL_BAR[t.status]}`}
                            style={{ left: `${actualLeft}%`, width: `${actualWidth}%` }}
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* detail card for the tapped task, styled like the demo's bottom panel */}
      <AnimatePresence mode="wait">
      {openTask && (
        <motion.div
          key={openTask.id}
          initial={{ opacity: 0, y: -8, height: 0 }}
          animate={{ opacity: 1, y: 0, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="mt-3 overflow-hidden rounded-sm border bg-white p-3 shadow-sm"
          style={{ borderColor: "#e3dde1", borderLeftColor: PLUM, borderLeftWidth: 3 }}
        >
          <p className="text-base font-semibold">{openTask.name}</p>
          <div className="mt-2 space-y-1.5 font-mono text-xs text-[#584a54]">
            <p className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0" style={{ backgroundColor: PLUM }} />
              <span className="uppercase tracking-wide text-[#8a7a86]">plan</span>
              <span>
                {humanDate(openTask.planned_start)} to {humanDate(openTask.planned_end)} &middot;{" "}
                {durationDays(openTask.planned_start, openTask.planned_end)} days
              </span>
            </p>
            {openTask.actual_start ? (
              <p className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 shrink-0 ${ACTUAL_BAR[openTask.status]}`} />
                <span className="uppercase tracking-wide text-[#8a7a86]">actual</span>
                <span>
                  {humanDate(openTask.actual_start)} to{" "}
                  {openTask.actual_end ? humanDate(openTask.actual_end) : "ongoing"}
                  {openTask.actual_end && (
                    <>
                      {" "}
                      &middot; {durationDays(openTask.actual_start, openTask.actual_end)} days
                    </>
                  )}
                  {openTask.status === "completed" && openTask.actual_end && (
                    <>
                      {" "}
                      &middot;{" "}
                      <span className="font-semibold text-emerald-700">
                        {(() => {
                          const diff = dayNum(openTask.planned_end) - dayNum(openTask.actual_end!);
                          if (diff > 0) return `done, ${diff} day${diff === 1 ? "" : "s"} early`;
                          if (diff < 0) return `done, ${-diff} day${-diff === 1 ? "" : "s"} late`;
                          return "done, on time";
                        })()}
                      </span>
                    </>
                  )}
                  {openTask.status === "in_progress" && " · in progress"}
                </span>
              </p>
            ) : (
              <p className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 bg-stone-300" />
                <span className="uppercase tracking-wide text-[#8a7a86]">actual</span>
                <span>not started yet</span>
              </p>
            )}
          </div>
        </motion.div>
      )}
      </AnimatePresence>

      <p className="mt-2 text-center text-[11px] text-[#8a7a86]">tap a task to read its dates</p>
    </div>
  );
}
