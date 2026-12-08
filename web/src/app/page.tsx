"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import PlanView, { type ScheduleTask } from "@/components/PlanView";

type Camera = { id: string; name: string; status: string };
type Clip = {
  id: string;
  camera_id: string;
  date: string;
  start_time: string;
  video_path: string;
  frame_path: string | null;
  duration: number;
};
type AiReport = {
  id: string;
  camera_id: string;
  clip_id: string | null;
  timestamp: string;
  people_count: number | null;
  activity_text: string | null;
  hazard_text: string | null;
  is_mock: number;
};

type View = "live" | "clips" | "analysis";
type Section = "cameras" | "plan";

const SPRING = { type: "spring" as const, stiffness: 500, damping: 35 };
const fadeSlide = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -10 },
  transition: { duration: 0.2, ease: "easeOut" as const },
};

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function clockStr() {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function timeOf(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function isRealHazard(text: string | null) {
  return Boolean(text) && text!.trim().toLowerCase() !== "none visible";
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

export default function Home() {
  const [cameras, setCameras] = useState<Camera[]>([]);
  const [liveClips, setLiveClips] = useState<Clip[]>([]);
  const [focusCameraId, setFocusCameraId] = useState<string | null>(null);
  const [focusReports, setFocusReports] = useState<AiReport[]>([]);

  const [dayCam, setDayCam] = useState<string | null>(null);
  const [dayClips, setDayClips] = useState<Clip[]>([]);

  const [analysisReports, setAnalysisReports] = useState<AiReport[]>([]);

  const [dates, setDates] = useState<string[]>([]);
  const [today, setToday] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [clock, setClock] = useState<string | null>(null);
  const [osd, setOsd] = useState<string | null>(null);
  const [view, setView] = useState<View>("live");
  const [section, setSection] = useState<Section>("cameras");
  const [scheduleTasks, setScheduleTasks] = useState<ScheduleTask[]>([]);

  // Clock + "today" only ever get read after mount, never during render.
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setClock(clockStr());
      setOsd(`${now.toISOString().slice(0, 10)} ${clockStr()}`);
    };
    tick();
    const t = todayStr();
    setToday(t);
    setDate((cur) => cur ?? t);
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  // Plan tab's schedule, seeded once server-side on first request.
  useEffect(() => {
    fetch("/api/schedule")
      .then((r) => r.json())
      .then((d: { tasks: ScheduleTask[] }) => setScheduleTasks(d.tasks ?? []))
      .catch(() => {});
  }, []);

  // Camera roster, so a worker started after the page loads still shows up.
  useEffect(() => {
    const load = () =>
      fetch("/api/cameras")
        .then((r) => r.json())
        .then((d: { cameras: Camera[] }) => {
          setCameras(d.cameras);
          setFocusCameraId((cur) => cur ?? d.cameras[0]?.id ?? null);
          setDayCam((cur) => cur ?? d.cameras[0]?.id ?? null);
        })
        .catch(() => {});
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);

  // Dates any camera has clips for, across the whole site.
  useEffect(() => {
    const load = () =>
      fetch("/api/clips?dates=1")
        .then((r) => r.json())
        .then((d: { dates: string[] }) => setDates(d.dates ?? []))
        .catch(() => {});
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, []);

  // Live tab: latest clip per camera, for the grid thumbnails.
  useEffect(() => {
    const load = () =>
      fetch("/api/clips?latest=1")
        .then((r) => r.json())
        .then((d: { clips: Clip[] }) => setLiveClips(d.clips ?? []))
        .catch(() => {});
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, []);

  // Live tab: the focused camera's own recent reports (always "today").
  useEffect(() => {
    if (!focusCameraId || !today) return;
    const load = () =>
      fetch(`/api/reports?camera=${focusCameraId}&date=${today}`)
        .then((r) => r.json())
        .then((d: { reports: AiReport[] }) => setFocusReports(d.reports ?? []))
        .catch(() => {});
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [focusCameraId, today]);

  // Day Clips tab: one camera's clips for the selected date.
  useEffect(() => {
    if (!dayCam || !date) return;
    const load = () =>
      fetch(`/api/clips?camera=${dayCam}&date=${date}`)
        .then((r) => r.json())
        .then((d: { clips: Clip[] }) => setDayClips(d.clips ?? []))
        .catch(() => {});
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [dayCam, date]);

  // Analysis tab: every camera's reports for the selected date, newest first.
  useEffect(() => {
    if (!date) return;
    const load = () =>
      fetch(`/api/reports?date=${date}`)
        .then((r) => r.json())
        .then((d: { reports: AiReport[] }) => setAnalysisReports(d.reports ?? []))
        .catch(() => {});
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [date]);

  const camNumber = useMemo(() => {
    const m = new Map<string, string>();
    cameras.forEach((c, i) => m.set(c.id, pad(i + 1)));
    return m;
  }, [cameras]);

  const camById = useMemo(() => {
    const m = new Map<string, Camera>();
    cameras.forEach((c) => m.set(c.id, c));
    return m;
  }, [cameras]);

  const focusCamera = focusCameraId ? camById.get(focusCameraId) ?? null : null;
  const focusClip = liveClips.find((c) => c.camera_id === focusCameraId) ?? null;
  const focusReport = focusReports[0] ?? null;

  return (
    <div
      className={`flex min-h-screen flex-col font-sans transition-colors duration-500 ${
        section === "plan" ? "bg-[#eef2f0] text-[#2b2230]" : "bg-[#241b26] text-zinc-100"
      }`}
    >
      {section === "cameras" && (
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-white/10 bg-[#241b26]/90 px-5 py-4 backdrop-blur">
          <div className="flex items-center gap-2.5">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_2px_rgba(52,211,153,0.5)]" />
            <div>
              <p className="font-mono text-[11px] uppercase tracking-widest text-zinc-400">
                Eye Site &middot; demo
              </p>
              <h1 className="text-lg font-semibold tracking-tight">Your Site</h1>
            </div>
          </div>
          <div className="text-right">
            <p className="font-mono text-sm tabular-nums text-zinc-200">{clock ?? "--:--:--"}</p>
            <p className="font-mono text-[11px] text-zinc-500">
              {cameras.length === 0 ? "connecting..." : `${cameras.length} camera(s)`}
            </p>
          </div>
        </header>
      )}

      <AnimatePresence mode="wait">
        {section === "plan" ? (
          <motion.main key="plan" {...fadeSlide} className="flex-1 px-5 py-6">
            <PlanView tasks={scheduleTasks} />
          </motion.main>
        ) : cameras.length === 0 ? (
          <motion.div
            key="empty"
            {...fadeSlide}
            className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-sm text-zinc-400"
          >
            <svg
              width="40"
              height="40"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.3"
              className="shimmer rounded-full text-zinc-600"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
            <p>
              No cameras yet. Start the ingestion worker (see{" "}
              <code className="rounded bg-white/10 px-1 py-0.5">ingestion/worker.py</code>
              ) and this page will pick it up within a few seconds.
            </p>
          </motion.div>
        ) : (
          <motion.div key="cameras-section" {...fadeSlide} className="flex flex-1 flex-col">
            {/* Live / Day Clips / Analysis tabs -- shared sliding highlight */}
            <div className="flex gap-2 px-5 pt-4">
              {(["live", "clips", "analysis"] as View[]).map((v) => (
                <button
                  key={v}
                  onClick={() => setView(v)}
                  className={`relative rounded-sm px-3 py-1.5 text-xs font-mono uppercase tracking-wide transition-colors active:scale-95 ${
                    view === v
                      ? "text-[#241b26]"
                      : "border border-white/20 text-zinc-300 hover:border-white/40 hover:bg-white/5"
                  }`}
                >
                  {view === v && (
                    <motion.span
                      layoutId="viewPill"
                      transition={SPRING}
                      className="absolute inset-0 rounded-sm bg-white shadow-[0_2px_10px_rgba(0,0,0,0.3)]"
                    />
                  )}
                  <span className="relative z-10">{v === "clips" ? "Day Clips" : v}</span>
                </button>
              ))}
            </div>

            {/* date picker (Day Clips / Analysis only) */}
            {view !== "live" && today && (
              <div className="thin-scroll flex gap-2 overflow-x-auto px-5 pt-3 pb-1">
                {[today, ...dates.filter((d) => d !== today)].map((d) => (
                  <button
                    key={d}
                    onClick={() => setDate(d)}
                    className={`relative whitespace-nowrap rounded-sm px-3 py-1 text-xs font-mono transition-colors active:scale-95 ${
                      d === date
                        ? "text-[#241b26]"
                        : "border border-white/20 text-zinc-400 hover:border-white/40"
                    }`}
                  >
                    {d === date && (
                      <motion.span
                        layoutId="datePill"
                        transition={SPRING}
                        className="absolute inset-0 rounded-sm bg-white shadow-[0_2px_10px_rgba(0,0,0,0.3)]"
                      />
                    )}
                    <span className="relative z-10">{d === today ? "Today" : d}</span>
                  </button>
                ))}
              </div>
            )}

            {/* camera picker (Day Clips only -- Live shows every camera at once) */}
            {view === "clips" && (
              <div className="thin-scroll flex gap-2 overflow-x-auto px-5 pt-3 pb-1">
                {cameras.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setDayCam(c.id)}
                    className={`relative whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition-colors active:scale-95 ${
                      c.id === dayCam
                        ? "text-[#241b26]"
                        : "border border-white/20 text-zinc-300 hover:border-white/40 hover:bg-white/5"
                    }`}
                  >
                    {c.id === dayCam && (
                      <motion.span
                        layoutId="camPill"
                        transition={SPRING}
                        className="absolute inset-0 rounded-full bg-white shadow-[0_2px_10px_rgba(0,0,0,0.3)]"
                      />
                    )}
                    <span className="relative z-10">
                      {camNumber.get(c.id)} {c.name}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <main className="relative flex-1 overflow-hidden px-5 py-5">
              <AnimatePresence mode="wait">
                {view === "live" && (
                  <motion.div key="live" {...fadeSlide} className="mx-auto max-w-md">
                    <motion.div
                      className="grid grid-cols-2 gap-3"
                      initial="hidden"
                      animate="show"
                      variants={{ show: { transition: { staggerChildren: 0.06 } } }}
                    >
                      {cameras.map((c) => {
                        const clip = liveClips.find((cl) => cl.camera_id === c.id);
                        const isFocus = c.id === focusCameraId;
                        return (
                          <motion.button
                            key={c.id}
                            variants={{
                              hidden: { opacity: 0, y: 14, scale: 0.95 },
                              show: { opacity: 1, y: 0, scale: 1 },
                            }}
                            whileHover={{ y: -4, scale: 1.02 }}
                            whileTap={{ scale: 0.97 }}
                            transition={{ type: "spring", stiffness: 300, damping: 22 }}
                            onClick={() => setFocusCameraId(c.id)}
                            className={`group overflow-hidden rounded-sm border text-left ${
                              isFocus
                                ? "border-white shadow-[0_0_0_2px_rgba(255,255,255,0.8)]"
                                : "border-white/10 hover:border-white/40 hover:shadow-lg"
                            }`}
                          >
                            <div className="relative aspect-video w-full overflow-hidden bg-black">
                              {clip ? (
                                <video
                                  src={clip.video_path}
                                  autoPlay
                                  loop
                                  muted
                                  playsInline
                                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                />
                              ) : (
                                <div className="flex h-full items-center justify-center font-mono text-[10px] text-zinc-600">
                                  no feed yet
                                </div>
                              )}
                              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/90 to-transparent" />
                              <span className="absolute left-1.5 top-1.5 flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[10px] backdrop-blur-sm">
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    c.status === "online" ? "live-dot bg-red-500" : "bg-zinc-600"
                                  }`}
                                />
                                {c.status === "online" ? "LIVE" : "OFFLINE"}
                              </span>
                              <span className="absolute right-1.5 top-1.5 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300 backdrop-blur-sm">
                                {camNumber.get(c.id)}
                              </span>
                              {osd && (
                                <span className="absolute bottom-1.5 left-1.5 font-mono text-[9px] tabular-nums text-zinc-300">
                                  {osd}
                                </span>
                              )}
                            </div>
                            <div className="border-t border-white/10 bg-black/40 px-2 py-1.5">
                              <p className="truncate font-mono text-[11px] uppercase tracking-wide text-zinc-300">
                                {c.name}
                              </p>
                            </div>
                          </motion.button>
                        );
                      })}
                    </motion.div>

                    {/* expanded view of the camera tapped above */}
                    <AnimatePresence mode="wait">
                      {focusCamera && (
                        <motion.div
                          key={focusCamera.id}
                          initial={{ opacity: 0, y: 12, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -8, scale: 0.98 }}
                          transition={{ duration: 0.22, ease: "easeOut" }}
                          className="mt-4 overflow-hidden rounded-sm border border-white/10 bg-black shadow-xl"
                        >
                          <div className="relative aspect-video w-full bg-black">
                            {focusClip ? (
                              <video
                                key={focusClip.id}
                                src={focusClip.video_path}
                                autoPlay
                                loop
                                muted
                                playsInline
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full items-center justify-center font-mono text-xs text-zinc-600">
                                waiting for first clip...
                              </div>
                            )}
                            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/90 to-transparent" />
                            <span className="absolute left-2 top-2 flex items-center gap-1.5 rounded bg-black/70 px-2 py-0.5 font-mono text-[11px] backdrop-blur-sm">
                              <span className="live-dot h-1.5 w-1.5 rounded-full bg-red-500" /> LIVE
                              &middot; {camNumber.get(focusCamera.id)} {focusCamera.name}
                            </span>
                            {osd && (
                              <span className="absolute bottom-2 left-2 font-mono text-[10px] tabular-nums text-zinc-300">
                                {osd}
                              </span>
                            )}
                          </div>
                          <AnimatePresence mode="wait">
                            {focusReport ? (
                              <motion.div
                                key={focusReport.id}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                transition={{ duration: 0.25 }}
                                className="border-t border-white/10 bg-black/40 p-3"
                              >
                                <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                                  <span>the ai wrote &middot; {timeOf(focusReport.timestamp)}</span>
                                  {Boolean(focusReport.is_mock) && (
                                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-400">
                                      mock
                                    </span>
                                  )}
                                </div>
                                <p className="mt-1 text-sm text-zinc-100">
                                  {focusReport.people_count ?? "?"} people.{" "}
                                  {focusReport.activity_text}
                                </p>
                                {isRealHazard(focusReport.hazard_text) && (
                                  <p className="mt-2 border-l-2 border-[#c9a586] pl-2 text-sm text-[#d9bfa8]">
                                    {focusReport.hazard_text}
                                  </p>
                                )}
                              </motion.div>
                            ) : (
                              <motion.p
                                key="no-report"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className="border-t border-white/10 bg-black/40 p-3 text-xs text-zinc-500"
                              >
                                no AI report yet for this camera today.
                              </motion.p>
                            )}
                          </AnimatePresence>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                )}

                {view === "clips" && (
                  <motion.div key="clips" {...fadeSlide} className="mx-auto max-w-md space-y-3">
                    {dayClips.length === 0 && (
                      <p className="text-sm text-zinc-500">No clips for this date yet.</p>
                    )}
                    {dayClips.map((c, i) => (
                      <motion.div
                        key={c.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.04, duration: 0.2 }}
                        className="overflow-hidden rounded-sm border border-white/10 bg-black/40 transition-colors hover:border-white/25"
                      >
                        <video
                          src={c.video_path}
                          controls
                          className="aspect-video w-full bg-black"
                        />
                        <div className="flex justify-between px-3 py-2 font-mono text-[11px] text-zinc-400">
                          <span>{timeOf(c.start_time)}</span>
                          <span>{c.duration}s</span>
                        </div>
                      </motion.div>
                    ))}
                  </motion.div>
                )}

                {view === "analysis" && (
                  <motion.div key="analysis" {...fadeSlide} className="mx-auto max-w-md space-y-3">
                    {analysisReports.length === 0 && (
                      <p className="text-sm text-zinc-500">No AI reports for this date yet.</p>
                    )}
                    {analysisReports.map((r, i) => {
                      const cam = camById.get(r.camera_id);
                      const hazardous = isRealHazard(r.hazard_text);
                      return (
                        <motion.div
                          key={r.id}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: Math.min(i, 8) * 0.03, duration: 0.2 }}
                          className={`rounded-sm border bg-black/30 p-3 transition-colors hover:bg-black/45 ${
                            hazardous ? "border-[#c9a586]/30" : "border-white/10"
                          }`}
                        >
                          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                            <span>
                              {camNumber.get(r.camera_id) ?? "--"} {cam?.name ?? r.camera_id}{" "}
                              &middot; {timeOf(r.timestamp)}
                            </span>
                            {Boolean(r.is_mock) && (
                              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-400">
                                mock
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-sm text-zinc-100">
                            {r.people_count ?? "?"} people. {r.activity_text}
                          </p>
                          {isRealHazard(r.hazard_text) && (
                            <p className="mt-2 border-l-2 border-[#c9a586] pl-2 text-sm text-[#d9bfa8]">
                              {r.hazard_text}
                            </p>
                          )}
                        </motion.div>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </main>
          </motion.div>
        )}
      </AnimatePresence>

      <nav className="relative flex border-t border-white/10 bg-[#241b26] text-xs">
        <button
          onClick={() => setSection("cameras")}
          className={`relative flex flex-1 flex-col items-center gap-1 py-3 font-mono uppercase tracking-wide transition-colors ${
            section === "cameras" ? "text-white" : "text-zinc-600 hover:text-zinc-400"
          }`}
        >
          {section === "cameras" && (
            <motion.span layoutId="navPill" transition={SPRING} className="absolute inset-x-3 top-0 h-px bg-white" />
          )}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="2" y="6" width="14" height="12" rx="1.5" />
            <path d="M16 10l5-3v10l-5-3" />
          </svg>
          Cameras
        </button>
        <button
          onClick={() => setSection("plan")}
          className={`relative flex flex-1 flex-col items-center gap-1 py-3 font-mono uppercase tracking-wide transition-colors ${
            section === "plan" ? "text-white" : "text-zinc-600 hover:text-zinc-400"
          }`}
        >
          {section === "plan" && (
            <motion.span layoutId="navPill" transition={SPRING} className="absolute inset-x-3 top-0 h-px bg-white" />
          )}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="3" y="4" width="18" height="17" rx="1.5" />
            <path d="M3 9h18M8 2v4M16 2v4" />
            <path d="M6.5 13h5M6.5 16.5h3" />
          </svg>
          Plan
        </button>
      </nav>
    </div>
  );
}
