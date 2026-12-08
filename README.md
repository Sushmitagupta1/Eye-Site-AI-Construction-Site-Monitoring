# Eye Site — AI Construction Site Monitor (Demo)

An end-to-end, runnable slice of a multi-camera AI construction-site monitor.
A simulated camera feeds a real ingestion → storage → AI-analysis → web-app
pipeline, so you can try the whole workflow **without a physical camera or an
API key**. When you are ready, swap the simulated feed for an RTSP URL and the
rest of the pipeline stays the same.

> **TL;DR** — start the web app in one terminal
> (`cd web && npm install && npm run dev`), then install and run the worker in
> another (`cd ingestion && pip install -r requirements.txt && python worker.py`).
> Open <http://localhost:3000>. Full steps are in [Quick start](#quick-start).

---

## Table of contents

- [What it does](#what-it-does)
- [Feature tour](#feature-tour)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Repository layout](#repository-layout)
- [Requirements](#requirements)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [Simulating multiple cameras](#simulating-multiple-cameras)
- [How the pipeline works](#how-the-pipeline-works)
- [API reference](#api-reference)
- [Database schema](#database-schema)
- [Plan & Actual](#plan--actual)
- [Using a real camera](#using-a-real-camera)
- [AI analysis and the mock fallback](#ai-analysis-and-the-mock-fallback)
- [Scripts](#scripts)
- [Troubleshooting](#troubleshooting)
- [Deployment notes](#deployment-notes)
- [Limitations and roadmap](#limitations-and-roadmap)
- [License](#license)

---

## What it does

Eye Site watches construction-site cameras and turns short video clips into
useful, searchable information:

1. **Capture** — an ingestion worker records a short clip from each camera and
   extracts a representative frame.
2. **Analyse** — the frame is sent to a vision model, which reports the number
   of people, what they are doing, and any visible safety hazards. If no API key
   is configured (or the call fails), a rotating mock report is stored instead
   so the demo still works offline.
3. **Store** — clips are written to a shared folder and metadata is written to a
   shared SQLite database.
4. **View** — the Next.js app polls the database and presents a live camera grid,
   a day-by-day clip browser, a cross-camera AI activity feed, and a
   Plan vs Actual schedule.

Everything is local; no cloud services are required.

## Feature tour

| Area | What you get |
| --- | --- |
| **Live** | A responsive grid with the latest clip from every camera, autoplaying and looping. Tap a camera to expand it and see its most recent AI report. Online/offline state, camera numbering, clock and timestamp overlays are included. |
| **Day Clips** | Pick a date and a camera to browse every recorded clip for that day, with native video controls and duration labels. |
| **Analysis** | A combined, newest-first feed of AI reports from all cameras for the selected date. Reports containing a real hazard are highlighted in orange; mock reports are clearly badged. |
| **Plan** | A Gantt-style **Plan vs Actual** schedule with phase grouping, planned/actual bars, colour-coded status, a progress ring, a "today" marker, and a detail card for every task. |
| **Live updates** | The UI polls the API (every 4–8 seconds, depending on the panel), so a worker started after the page loads appears automatically. No websockets or refresh required. |
| **Graceful degradation** | A missing API key, a failed AI request, or an empty database all produce understandable states instead of a crash. |

> "Live" here means **the latest recorded clip loops** — not a low-latency
> WebRTC stream. This keeps the demo dependency-free while preserving the real
> ingestion/storage/analysis shape.

## Architecture

```text
┌──────────────────────────────┐
│ ingestion/worker.py          │
│                              │
│ ffmpeg testsrc  ──►  clip.mp4│
│                  ──►  frame.jpg
│ anthropic (optional)         │
└──────────────┬───────────────┘
               │ writes metadata + files
               ▼
┌──────────────────────────────────────────────┐
│ data/eyesite.db            (SQLite, WAL)     │
│ web/public/storage/<camera>/<date>/...       │
└──────────────┬───────────────────────────────┘
               │ better-sqlite3 + static files
               ▼
┌──────────────────────────────────────────────┐
│ web/  Next.js 16 App Router + React 19       │
│                                              │
│ /api/cameras  /api/clips                     │
│ /api/reports  /api/schedule                  │
│                                              │
│ Live · Day Clips · Analysis · Plan & Actual  │
└──────────────────────────────────────────────┘
```

The Python worker and the Next.js app deliberately share **the same SQLite file
and the same on-disk storage directory**. That is the entire integration:
whoever writes a row or a file, the other side sees it on the next request or
poll.

## Tech stack

| Layer | Technology |
| --- | --- |
| Ingestion | Python 3.10+, `ffmpeg`, `python-dotenv`, optional `anthropic` SDK |
| Storage | SQLite (WAL mode), local filesystem |
| Web | Next.js 16.5 (App Router, Turbopack), React 19, TypeScript |
| Styling | Tailwind CSS 4, custom glassmorphism / gradient theme |
| Animation | Framer Motion |
| Data access | `better-sqlite3` (synchronous, server-side only) |
| Charts | Hand-built Gantt/timeline components (no chart library) |

## Repository layout

```text
eye-site-demo/
├── README.md                  ← you are here
├── LICENSE                    ← MIT
├── .gitignore                 ← ignores runtime data, storage, env files
├── data/                      ← created at runtime (ignored)
│   └── eyesite.db             ← shared SQLite database
├── ingestion/
│   ├── worker.py              ← simulated camera + AI analysis + DB writes
│   ├── requirements.txt
│   └── .env.example           ← copy to .env
└── web/
    ├── package.json
    ├── next.config.ts
    ├── src/
    │   ├── app/
    │   │   ├── page.tsx       ← main dashboard (client component)
    │   │   ├── layout.tsx
    │   │   ├── globals.css
    │   │   └── api/
    │   │       ├── cameras/route.ts
    │   │       ├── clips/route.ts
    │   │       ├── reports/route.ts
    │   │       └── schedule/route.ts
    │   ├── components/
    │   │   ├── PlanView.tsx   ← Plan vs Actual Gantt
    │   │   └── Segmented.tsx  ← animated pill control
    │   └── lib/db.ts          ← schema, queries, schedule seed
    └── public/
        └── storage/           ← generated clips/frames (ignored)
```

## Requirements

- **Node.js 22+** and npm 10+
  (`better-sqlite3` 13 requires Node 22; the Next.js app itself requires
  20.9+.)
- **Python 3.10+**
- **ffmpeg** available on your `PATH` — verify with `ffmpeg -version`
- Optional: an **Anthropic API key** for real AI reports instead of mock ones

On Windows, if ffmpeg is not on `PATH`, set `FFMPEG_BIN` in `ingestion/.env` to
the full executable path (for example `C:\ffmpeg\ffmpeg.exe`).

## Quick start

### 1. Clone and start the web app

```bash
git clone https://github.com/Sushmitagupta1/Eye-Site-AI-Construction-Site-Monitoring.git eye-site-demo
cd eye-site-demo/web
npm install
npm run dev
```

Open <http://localhost:3000>. Until the worker starts you will see
**"No cameras yet"** — that is expected.

The web app creates `data/eyesite.db` on first request, so it is safe to open
the site before starting ingestion.

### 2. Start the simulated camera

In a second terminal:

```bash
cd eye-site-demo/ingestion

# optional but recommended: isolate Python dependencies
python -m venv .venv
source .venv/bin/activate        # macOS / Linux
# .venv\Scripts\Activate.ps1     # Windows PowerShell

pip install -r requirements.txt
cp .env.example .env             # Windows: copy .env.example .env
# optionally edit .env and add ANTHROPIC_API_KEY for real AI reports
python worker.py
```

Within a few seconds the worker will:

- register the camera,
- generate 6 clips (one immediately, then roughly every 2 seconds),
- write each clip and frame under `web/public/storage/`,
- insert clip + AI report rows into `data/eyesite.db`.

Refresh the browser (or just wait — it polls) and the camera, clips, and AI
reports will appear.

By default the worker stops after `CYCLES=6`. Set `CYCLES=0` in `.env` to keep
it running until you press <kbd>Ctrl</kbd>+<kbd>C</kbd>.

## Configuration

All worker settings live in `ingestion/.env` (copy from
`ingestion/.env.example`). Environment variables already exported in your shell
also work.

| Variable | Default | Description |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | *(empty)* | Enables real vision analysis. Empty → mock reports. |
| `CAMERA_ID` | `camera1` | Stable camera identifier; also the storage folder name. |
| `CAMERA_NAME` | `Front of building (test)` | Human-readable name shown in the UI. |
| `CLIP_SECONDS` | `10` | Length of each generated clip, in seconds. |
| `CYCLES` | `6` | Number of clips to produce. `0` = run forever. |
| `FFMPEG_BIN` | `ffmpeg` | ffmpeg executable. Set a full path if it is not on `PATH`. |

The Next.js side needs no configuration — it always reads
`../data/eyesite.db` relative to the `web/` working directory and serves
`web/public/storage/` as static files.

## Simulating multiple cameras

Run the worker again with a different ID and name. Each process represents one
camera and writes to its own storage folder:

```bash
# macOS / Linux
CAMERA_ID=camera2 CAMERA_NAME="Gate" CYCLES=0 python worker.py

# Windows PowerShell
$env:CAMERA_ID="camera2"; $env:CAMERA_NAME="Gate"; $env:CYCLES="0"; python worker.py
```

Or give each camera its own `.env` copy in a separate directory. The web app's
camera picker and Live grid handle any number of cameras.

Camera display numbers follow the camera IDs in sorted order, so `camera1`,
`camera2`, … appear as `01`, `02`, … in the UI.

## How the pipeline works

Each worker cycle performs four steps, all in `ingestion/worker.py`:

1. **`make_clip()`** — uses ffmpeg's `lavfi` `testsrc` source to generate a
   short 1280×720 test-pattern MP4, then extracts a JPEG frame from the middle.
   Paths:
   - `web/public/storage/<camera_id>/<YYYY-MM-DD>/clip_<id>.mp4`
   - `web/public/storage/<camera_id>/<YYYY-MM-DD>/frame_<id>.jpg`
2. **`ensure_camera()`** — upserts the camera as `online` in SQLite.
3. **`analyze_frame()`** — sends the frame as base64 to Anthropic (if a key is
   present) and asks for strict JSON:
   ```json
   {
     "people_count": 3,
     "activity": "Two people move brick stacks near the front wall.",
     "hazards": "A ladder leans against the slab edge with no visible securing."
   }
   ```
   Any error falls back to a rotating mock report and sets `is_mock = 1`.
4. **`save_results()`** — inserts the clip row and its AI report with an ISO-8601
   UTC timestamp, then commits.

The web app opens one `better-sqlite3` connection per server process, enables
WAL mode, and creates the schema if needed. Queries are read-only from the web
side. WAL lets the Python writer and the Next.js reader work concurrently
without blocking each other.

## API reference

All routes are under `/api` and return JSON.

| Method | Endpoint | Returns |
| --- | --- | --- |
| `GET` | `/api/cameras` | `{ cameras: Camera[] }`, sorted by id |
| `GET` | `/api/clips?latest=1` | `{ clips: Clip[] }` — latest clip per camera |
| `GET` | `/api/clips?dates=1` | `{ dates: string[] }` — dates with clips across all cameras |
| `GET` | `/api/clips?camera=<id>` | `{ dates: string[] }` — dates for one camera |
| `GET` | `/api/clips?camera=<id>&date=<YYYY-MM-DD>` | `{ clips: Clip[] }` — newest first |
| `GET` | `/api/reports?date=<YYYY-MM-DD>` | `{ reports: AiReport[] }` — all cameras, newest first |
| `GET` | `/api/reports?camera=<id>&date=<YYYY-MM-DD>` | `{ reports: AiReport[] }` — one camera |
| `GET` | `/api/schedule` | `{ tasks: ScheduleTask[] }` — seeds the sample plan on first call |

Missing required parameters return `400` with an `{ error: "..." }` body.

Example:

```bash
curl http://localhost:3000/api/cameras
curl "http://localhost:3000/api/clips?latest=1"
curl "http://localhost:3000/api/reports?date=2026-12-08"
```

## Database schema

SQLite database: `data/eyesite.db` (created automatically, ignored by git).

```sql
cameras (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'offline'
)

clips (
  id TEXT PRIMARY KEY,
  camera_id TEXT NOT NULL,
  date TEXT NOT NULL,             -- YYYY-MM-DD, UTC
  start_time TEXT NOT NULL,       -- ISO-8601, UTC
  video_path TEXT NOT NULL,       -- e.g. /storage/camera1/2026-12-08/clip_....mp4
  frame_path TEXT,
  duration INTEGER                -- seconds
)

ai_reports (
  id TEXT PRIMARY KEY,
  camera_id TEXT NOT NULL,
  clip_id TEXT,
  timestamp TEXT NOT NULL,        -- ISO-8601, UTC
  people_count INTEGER,
  activity_text TEXT,
  hazard_text TEXT,
  is_mock INTEGER DEFAULT 0
)

schedule_tasks (
  id TEXT PRIMARY KEY,
  phase TEXT NOT NULL,
  name TEXT NOT NULL,
  planned_start TEXT NOT NULL,    -- YYYY-MM-DD
  planned_end TEXT NOT NULL,
  actual_start TEXT,
  actual_end TEXT,
  status TEXT NOT NULL            -- completed | in_progress | not_started
)
```

To reset the demo, stop both processes and delete `data/` and
`web/public/storage/` (both are generated and git-ignored). They will be
recreated on the next run.

## Plan & Actual

The **Plan** tab is a working Gantt-style view, not a placeholder:

- Tasks are grouped by construction phase.
- Every task shows a **planned bar** (violet) and an **actual bar** (green =
  completed, amber = in progress, grey = not started).
- A vertical "today" line and month scale keep the schedule oriented.
- A progress ring shows the share of completed tasks.
- "Whole picture" / "With names" switches the level of detail.
- Tapping a task opens a detail card with planned/actual dates, durations, and
  an early/late/on-time result for completed work.

The sample schedule is seeded **once** into `schedule_tasks` the first time
`/api/schedule` is called. Dates are generated relative to the current date, so
the chart always shows a believable mix of past, current, and upcoming work.
Editing or importing real schedules is left for a later phase.

## Using a real camera

The only function that knows the feed is synthetic is `make_clip()` in
`ingestion/worker.py`. Replace its two ffmpeg invocations with an RTSP pull and
everything downstream stays unchanged.

Minimal example — record 10 seconds from an RTSP camera:

```bash
ffmpeg -y \
  -rtsp_transport tcp \
  -i "rtsp://user:pass@192.168.1.50:554/stream1" \
  -t 10 -c copy \
  web/public/storage/.../clip_<id>.mp4
```

Then extract the frame exactly as the demo does:

```bash
ffmpeg -y -i clip.mp4 -frames:v 1 -ss 5 frame.jpg
```

In practice you would also:

- run one worker process per camera,
- set `CAMERA_ID` / `CAMERA_NAME` to the real camera,
- handle reconnects and ffmpeg failures with retries,
- segment longer recordings instead of pulling one clip per analysis cycle,
- add retention/cleanup so storage does not grow forever.

None of those changes affect the database schema, API routes, or UI.

## AI analysis and the mock fallback

When `ANTHROPIC_API_KEY` is set, the worker sends the extracted JPEG plus a
strict JSON-only prompt to the configured vision model
(`claude-sonnet-5` in `worker.py`). The response is parsed and stored.

To keep the demo useful without credentials:

- with no key, `mock_report()` rotates through four realistic sample reports;
- if the API call raises for any reason, the error is logged to stderr and the
  same mock path is used;
- every report records `is_mock`, and the UI shows a **mock** badge so real and
  simulated analysis are never confused.

The prompt asks for `people_count`, `activity`, and `hazards`. A hazard value of
`"none visible"` is treated as "no hazard" by the UI.

## Scripts

From `web/`:

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js dev server on <http://localhost:3000> |
| `npm run build` | Production build (includes TypeScript checking) |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |

Python has no build step; run `python worker.py` from `ingestion/`.

## Troubleshooting

| Symptom | Likely cause / fix |
| --- | --- |
| Page says **"No cameras yet"** forever | The worker is not running, or it is writing to a different database. Start `python worker.py`; both sides must run from their repo folders. |
| `ffmpeg: command not found` / `[WinError 2]` | Install ffmpeg and put it on `PATH`, or set `FFMPEG_BIN` to the full executable path in `ingestion/.env`. |
| `spawn ffmpeg ENOENT` but ffmpeg works in a terminal | The process that started the worker does not see the same `PATH`. Use `FFMPEG_BIN`. |
| `Could not locate the bindings file` / `better-sqlite3` install errors | Use Node 22+ (Node 22/24 LTS recommended), delete `node_modules` and `package-lock.json`, then `npm install` again. On minimal Linux images you may need `python3`, `make`, and `g++`. |
| `EADDRINUSE` on port 3000 | Another dev server is running. Stop it or use `npm run dev -- --port 3001`. |
| No AI report, only **mock** badges | No `ANTHROPIC_API_KEY`, or the API call failed. Check the worker terminal for the logged error. |
| Clips appear but video is blank | The browser may not support the codec, or `testsrc` output was interrupted. Check the file on disk under `web/public/storage/`. |
| Old clips or cameras keep showing | Stop both processes, delete `data/` and `web/public/storage/`, then restart. |
| Dates look off by a few hours | Timestamps are stored in UTC; the UI formats them in your local timezone. |

## Deployment notes

This is a **local demo**, not a production deployment blueprint. In particular:

- SQLite and `web/public/storage/` are local files. A serverless platform such
  as Vercel has an ephemeral filesystem and no shared disk, so the demo will not
  work there as-is.
- The Python worker must run somewhere with access to the same database and
  storage as the web app.
- There is no authentication, authorisation, camera management, retention
  policy, or alerting.

To deploy for real, move the database to Postgres (or similar), put clips in
object storage (S3/R2/GCS), run ingestion as a container/cron service, and add
auth + a proper camera registry.

## Limitations and roadmap

Already working:

- simulated multi-camera ingestion
- clip/frame storage and shared SQLite metadata
- optional real vision-model analysis with mock fallback
- Live, Day Clips, and cross-camera Analysis views
- animated Plan vs Actual Gantt with seeded sample data

Possible next steps:

- real RTSP capture with reconnect/backoff and segmented recordings
- editable/importable project schedules (CSV/MS Project/Primavera)
- actual-progress capture from site activity
- hazard alerting (email/Slack/push) and acknowledgement workflow
- user accounts, roles, and per-site access
- retention policies, archival, and object-storage backends
- richer analytics (people counts over time, hazard trends, camera uptime)
- containerised deployment (Docker Compose: web + ingestion + Postgres/S3)

## License

Released under the [MIT License](LICENSE).

---

Built as a demonstration of the full capture → analyse → store → present loop.
Contributions and experiments are welcome — open an issue or a pull request.
