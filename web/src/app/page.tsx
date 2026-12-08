"use client";

import { useEffect, useMemo, useState } from "react";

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

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function timeOf(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function Home() {
  const [cameras, setCameras] = useState<Camera[]>([]);
  const [cameraId, setCameraId] = useState<string | null>(null);
  const [dates, setDates] = useState<string[]>([]);
  const [today, setToday] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [clips, setClips] = useState<Clip[]>([]);
  const [reports, setReports] = useState<AiReport[]>([]);
  const [view, setView] = useState<View>("live");

  // Reading the clock only happens after mount, never during render/prerender.
  useEffect(() => {
    const t = todayStr();
    setToday(t);
    setDate((cur) => cur ?? t);
  }, []);

  // Poll the camera list so a worker started after the page loads still shows up.
  useEffect(() => {
    const load = () =>
      fetch("/api/cameras")
        .then((r) => r.json())
        .then((d: { cameras: Camera[] }) => {
          setCameras(d.cameras);
          setCameraId((cur) => cur ?? d.cameras[0]?.id ?? null);
        })
        .catch(() => {});
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);

  // Dates this camera has clips for (so the date picker isn't empty on day 1).
  useEffect(() => {
    if (!cameraId) return;
    fetch(`/api/clips?camera=${cameraId}`)
      .then((r) => r.json())
      .then((d: { dates: string[] }) => setDates(d.dates))
      .catch(() => {});
  }, [cameraId]);

  // Clips + AI reports for the selected camera/date, refreshed every few seconds
  // so new clips from the worker appear without a manual reload.
  useEffect(() => {
    if (!cameraId || !date) return;
    const load = () => {
      fetch(`/api/clips?camera=${cameraId}&date=${date}`)
        .then((r) => r.json())
        .then((d: { clips: Clip[] }) => setClips(d.clips ?? []))
        .catch(() => {});
      fetch(`/api/reports?camera=${cameraId}&date=${date}`)
        .then((r) => r.json())
        .then((d: { reports: AiReport[] }) => setReports(d.reports ?? []))
        .catch(() => {});
    };
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [cameraId, date]);

  const latestClip = clips[0];
  const camera = useMemo(
    () => cameras.find((c) => c.id === cameraId) ?? null,
    [cameras, cameraId]
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#241b26] text-zinc-100">
      <header className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-400">
            Eye Site &middot; demo
          </p>
          <h1 className="text-lg font-semibold">Your Site</h1>
        </div>
        <span className="font-mono text-xs text-zinc-400">
          {cameras.length === 0 ? "connecting..." : `${cameras.length} camera(s)`}
        </span>
      </header>

      {cameras.length === 0 ? (
        <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-zinc-400">
          No cameras yet. Start the ingestion worker (see{" "}
          <code className="rounded bg-white/10 px-1 py-0.5">ingestion/worker.py</code>
          ) and this page will pick it up within a few seconds.
        </div>
      ) : (
        <>
          {/* camera picker */}
          <div className="flex gap-2 overflow-x-auto border-b border-white/10 px-5 py-3">
            {cameras.map((c) => (
              <button
                key={c.id}
                onClick={() => setCameraId(c.id)}
                className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  c.id === cameraId
                    ? "border-white bg-white text-[#241b26]"
                    : "border-white/20 text-zinc-300 hover:border-white/40"
                }`}
              >
                {c.name}{" "}
                <span
                  className={c.status === "online" ? "text-emerald-500" : "text-zinc-500"}
                >
                  &bull;
                </span>
              </button>
            ))}
          </div>

          {/* Live / Day Clips / Analysis tabs */}
          <div className="flex gap-2 px-5 pt-4">
            {(["live", "clips", "analysis"] as View[]).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`rounded-md border px-3 py-1.5 text-xs font-mono uppercase tracking-wide transition ${
                  view === v
                    ? "border-white bg-white text-[#241b26]"
                    : "border-white/20 text-zinc-300"
                }`}
              >
                {v === "clips" ? "Day Clips" : v}
              </button>
            ))}
          </div>

          {/* date picker (only matters for Day Clips / Analysis) */}
          {view !== "live" && today && (
            <div className="flex gap-2 overflow-x-auto px-5 pt-3">
              {[today, ...dates.filter((d) => d !== today)].map((d) => (
                <button
                  key={d}
                  onClick={() => setDate(d)}
                  className={`whitespace-nowrap rounded-md border px-3 py-1 text-xs font-mono transition ${
                    d === date
                      ? "border-white bg-white text-[#241b26]"
                      : "border-white/20 text-zinc-400"
                  }`}
                >
                  {d === today ? "Today" : d}
                </button>
              ))}
            </div>
          )}

          <main className="flex-1 px-5 py-5">
            {view === "live" && (
              <div className="mx-auto max-w-md">
                <div className="relative overflow-hidden rounded-lg border border-white/10 bg-black">
                  {latestClip ? (
                    <video
                      key={latestClip.id}
                      src={latestClip.video_path}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="aspect-video w-full"
                    />
                  ) : (
                    <div className="flex aspect-video w-full items-center justify-center text-xs text-zinc-500">
                      waiting for first clip...
                    </div>
                  )}
                  <span className="absolute left-2 top-2 flex items-center gap-1 rounded bg-black/60 px-2 py-0.5 font-mono text-[11px]">
                    <span className="h-1.5 w-1.5 rounded-full bg-red-500" /> LIVE &middot;{" "}
                    {camera?.name}
                  </span>
                </div>
                {latestClip && (
                  <p className="mt-2 text-center text-xs text-zinc-500">
                    last clip recorded {timeOf(latestClip.start_time)}
                  </p>
                )}
              </div>
            )}

            {view === "clips" && (
              <div className="mx-auto max-w-md space-y-3">
                {clips.length === 0 && (
                  <p className="text-sm text-zinc-500">No clips for this date yet.</p>
                )}
                {clips.map((c) => (
                  <div
                    key={c.id}
                    className="overflow-hidden rounded-lg border border-white/10 bg-black/40"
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
                  </div>
                ))}
              </div>
            )}

            {view === "analysis" && (
              <div className="mx-auto max-w-md space-y-3">
                {reports.length === 0 && (
                  <p className="text-sm text-zinc-500">
                    No AI reports for this date yet.
                  </p>
                )}
                {reports.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-lg border border-white/10 bg-black/30 p-3"
                  >
                    <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wide text-zinc-500">
                      <span>
                        the ai wrote &middot; {timeOf(r.timestamp)}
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
                    {r.hazard_text &&
                      r.hazard_text.trim().toLowerCase() !== "none visible" && (
                        <p className="mt-2 border-l-2 border-red-500 pl-2 text-sm text-red-300">
                          {r.hazard_text}
                        </p>
                      )}
                  </div>
                ))}
              </div>
            )}
          </main>
        </>
      )}

      <nav className="flex border-t border-white/10 text-xs">
        <div className="flex-1 py-3 text-center font-mono uppercase tracking-wide text-white">
          Cameras
        </div>
        <div className="flex-1 py-3 text-center font-mono uppercase tracking-wide text-zinc-600">
          Plan <span className="normal-case">(phase 2)</span>
        </div>
      </nav>
    </div>
  );
}
