"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Segmented from "@/components/Segmented";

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

const ACCENT = "#7c3aed"; // violet-600, the app's accent

const ACTUAL_BAR: Record<ScheduleTask["status"], string> = {
  completed: "bg-emerald-500",
  in_progress: "bg-amber-400",
  not_started: "bg-stone-300",
};

const ROW_TINT: Record<ScheduleTask["status"], string> = {
  completed: "bg-emerald-50/70",
  in_progress: "bg-amber-50/70",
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

export default function PlanView({
  tasks,
  today,
}: {
  tasks: ScheduleTask[];
  today: string | null;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [picture, setPicture] = useState<"whole" | "names">("names");

  const chart = useMemo(() => {
    if (tasks.length === 0 || !today) return null;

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
    const todayDay = dayNum(today);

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
      todayPct: ((todayDay - start) / (end - start)) * 100,
      months,
      phases,
      dayOfProject: todayDay - projectStart + 1,
      totalProjectDays: projectEnd - projectStart + 1,
    };
  }, [tasks, today]);

  if (!chart) {
    return (
      <div className="mx-auto max-w-2xl space-y-2">
        <div className="shimmer-light h-4 w-40 rounded-full" />
        <div className="shimmer-light h-7 w-56 rounded-full" />
        <div className="shimmer-light mt-4 h-48 w-full rounded-2xl" />
      </div>
    );
  }

  const { pct, todayPct, months, phases, dayOfProject, totalProjectDays } = chart;
  const openTask = tasks.find((t) => t.id === openId) ?? null;
  const doneCount = tasks.filter((t) => t.status === "completed").length;
  const progressPct = Math.round((doneCount / tasks.length) * 100);

  return (
    <div className="mx-auto max-w-2xl text-[#211a2e]">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-widest text-[#8a7a96]">
            The whole build &middot; day {dayOfProject} of {totalProjectDays}
          </p>
          <h2 className="mt-0.5 text-2xl font-bold tracking-tight">Plan &amp; Actual</h2>
        </div>
        <div className="flex flex-col items-end">
          <div className="relative h-14 w-14">
            <svg viewBox="0 0 36 36" className="h-14 w-14 -rotate-90">
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="#ece7f5" strokeWidth="3.5" />
              <circle
                cx="18"
                cy="18"
                r="15.5"
                fill="none"
                stroke={ACCENT}
                strokeWidth="3.5"
                strokeDasharray={`${progressPct * 0.974} 1000`}
                strokeLinecap="round"
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-xs font-bold">
              {progressPct}%
            </span>
          </div>
        </div>
      </div>

      <p className="mt-3 text-sm leading-relaxed text-[#584a66]">
        Every task has two bars: the plan on top, the actual under it. Tap a line to read its
        dates.
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] font-medium text-[#6b5c7a]">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: ACCENT }} /> Plan
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Completed
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> In progress
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-0.5 rounded-full bg-emerald-600" /> Today
        </span>
      </div>

      <div className="mt-4">
        <Segmented
          options={["whole", "names"] as const}
          value={picture}
          onChange={setPicture}
          labels={{ whole: "Whole picture", names: "With names" }}
          layoutId="planToggle"
          light
        />
      </div>

      <div className="thin-scroll thin-scroll-dark glass-light mt-3 overflow-x-auto rounded-2xl shadow-[0_8px_30px_rgba(124,58,237,0.08)]">
        <div className="relative min-w-[560px]">
          <div className="relative h-7 border-b border-black/5 font-medium text-[10px] text-[#9a8aa6]">
            {months.map((m, i) => (
              <span key={i} className="absolute -translate-x-1/2 top-2" style={{ left: `${m.pct}%` }}>
                {m.label}
              </span>
            ))}
            <span
              className="absolute top-1.5 -translate-x-1/2 rounded-full px-2 py-0.5 text-[9px] font-semibold text-white shadow-sm"
              style={{ left: `${todayPct}%`, backgroundColor: "#059669" }}
            >
              today
            </span>
          </div>

          <div className="relative">
            <div
              className="pointer-events-none absolute top-0 bottom-0 z-10 w-px bg-emerald-600/70"
              style={{ left: `${todayPct}%` }}
            />

            {phases.map((g) => (
              <div key={g.phase}>
                <div
                  className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-white"
                  style={{ background: `linear-gradient(90deg, ${ACCENT}, #4f46e5)` }}
                >
                  {g.phase}
                </div>
                {g.tasks.map((t) => {
                  const open = openId === t.id;
                  const planLeft = pct(t.planned_start);
                  const planWidth = Math.max(pct(t.planned_end) - planLeft, 0.8);
                  const actualLeft = t.actual_start ? pct(t.actual_start) : null;
                  const actualWidth =
                    actualLeft !== null
                      ? Math.max(pct(t.actual_end ?? t.actual_start!) - actualLeft, 0.8)
                      : 0;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setOpenId(open ? null : t.id)}
                      className={`block w-full border-b border-black/5 py-2 text-left transition-colors hover:bg-violet-50/60 ${ROW_TINT[t.status]} ${
                        open ? "bg-violet-50" : ""
                      }`}
                    >
                      {picture === "names" && (
                        <p className="truncate px-3 text-[11px] font-medium text-[#584a66]">{t.name}</p>
                      )}
                      <div className="relative mt-1.5 h-3.5 px-3">
                        <div
                          className="absolute top-0 h-1.5 rounded-full transition-all duration-300"
                          style={{ left: `${planLeft}%`, width: `${planWidth}%`, backgroundColor: ACCENT }}
                        />
                        {actualLeft !== null && (
                          <div
                            className={`absolute top-2 h-1.5 rounded-full transition-all duration-300 ${ACTUAL_BAR[t.status]}`}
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
            className="glass-light mt-3 overflow-hidden rounded-2xl p-4 shadow-[0_8px_30px_rgba(124,58,237,0.08)]"
          >
            <p className="text-base font-semibold">{openTask.name}</p>
            <div className="mt-2 space-y-1.5 text-xs text-[#584a66]">
              <p className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: ACCENT }} />
                <span className="font-medium uppercase tracking-wide text-[#9a8aa6]">Plan</span>
                <span>
                  {humanDate(openTask.planned_start)} to {humanDate(openTask.planned_end)} &middot;{" "}
                  {durationDays(openTask.planned_start, openTask.planned_end)} days
                </span>
              </p>
              {openTask.actual_start ? (
                <p className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${ACTUAL_BAR[openTask.status]}`} />
                  <span className="font-medium uppercase tracking-wide text-[#9a8aa6]">Actual</span>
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
                        <span className="font-semibold text-emerald-600">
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
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-stone-300" />
                  <span className="font-medium uppercase tracking-wide text-[#9a8aa6]">Actual</span>
                  <span>not started yet</span>
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <p className="mt-2 text-center text-[11px] text-[#9a8aa6]">tap a task to read its dates</p>
    </div>
  );
}
