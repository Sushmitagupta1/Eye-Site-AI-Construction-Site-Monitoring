# Eye Site — web app

The Next.js dashboard for the Eye Site demo. It reads the shared SQLite
database and storage folder written by `../ingestion/worker.py`.

For the full project overview, architecture, API reference, and setup guide,
see the [root README](../README.md).

## Run locally

From this directory:

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. In a second terminal, start the simulated camera:

```bash
cd ../ingestion
pip install -r requirements.txt
cp .env.example .env
python worker.py
```

## Requirements

- Node.js 22+ (required by `better-sqlite3` 13)
- ffmpeg (only for the ingestion worker)

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Development server with Turbopack |
| `npm run build` | Production build (includes TypeScript checks) |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |

## Where things live

- `src/app/page.tsx` — dashboard shell and the Live / Day Clips / Analysis views
- `src/app/api/` — camera, clip, report, and schedule JSON endpoints
- `src/components/PlanView.tsx` — Plan vs Actual Gantt
- `src/lib/db.ts` — schema, queries, and the sample schedule seed
- `public/storage/` — generated clips/frames (git-ignored)
