# Eye Site (demo)

A working, end-to-end slice of the multi-camera AI construction-site monitor
described in the build-guide doc: one simulated camera feeding a real
ingestion -> storage -> AI-analysis -> web-app pipeline. No physical camera
needed to try it -- swap the simulated feed for a real RTSP URL later and the
rest of the pipeline is unchanged.

```
cameras (simulated)  ->  ingestion/worker.py  ->  data/eyesite.db + web/public/storage/
                                                          |
                                                          v
                                                  web (Next.js app)
```

## What's here

- `ingestion/worker.py` -- stands in for a camera. Generates a short test-pattern
  clip every few seconds (via ffmpeg), extracts a frame, sends it to an AI
  vision model for a people-count / activity / hazard report (or falls back to
  rotating mock reports if no API key is set), and writes everything to a
  shared SQLite database.
- `web/` -- the Next.js (TypeScript) app: Live / Day Clips / Analysis tabs,
  reading from the same SQLite database and serving the clips as static files.
- `data/eyesite.db` -- created on first run, shared by both sides.

The Plan vs Actual (Gantt) module from the build-guide doc is **not** built
yet -- it's an independent piece, left for phase 2 (see the bottom nav's
"Plan (phase 2)" placeholder in the app).

## Requirements

- Node.js 18+ and npm
- Python 3.10+
- [ffmpeg](https://ffmpeg.org/download.html) on your `PATH` (`ffmpeg -version`
  should work in a terminal)
- Optional: an Anthropic API key, for real AI reports instead of mock ones

## Run it

**1. Start the web app** (terminal 1):

```bash
cd web
npm install   # already run once while scaffolding, re-run if you pull fresh
npm run dev
```

Open http://localhost:3000 -- it'll say "No cameras yet" until the worker
below starts.

**2. Start the simulated camera** (terminal 2):

```bash
cd ingestion
pip install -r requirements.txt
cp .env.example .env
# optionally edit .env and set ANTHROPIC_API_KEY for real AI reports
python worker.py
```

By default it generates 6 clips (about 10 seconds apart) and stops; set
`CYCLES=0` in `.env` to let it run until you press Ctrl+C. Refresh the web
app (or just wait a few seconds -- it polls automatically) and you'll see the
camera, its live clip, and AI reports show up.

Run `python worker.py` a second time with a different `CAMERA_ID`/`CAMERA_NAME`
in `.env` (or `CAMERA_ID=camera2 CAMERA_NAME="Gate" python worker.py` on one
line) to simulate a second camera -- the app's camera picker handles any
number of them.

## Swapping in a real camera later

In `ingestion/worker.py`, `make_clip()` is the only function that knows the
feed is synthetic. Replace its two `ffmpeg -f lavfi -i testsrc=...` calls with
an `ffmpeg -i rtsp://<camera-url> ...` pull (segmented recording), and point
`CAMERA_ID`/`CAMERA_NAME` at the real camera. Everything downstream (storage
layout, database rows, AI call, the web app) stays the same.
