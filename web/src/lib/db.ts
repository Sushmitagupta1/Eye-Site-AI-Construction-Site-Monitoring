import path from "node:path";
import Database from "better-sqlite3";

// Shared with ingestion/worker.py: both read/write the same SQLite file at
// the repo root, so a clip written by the Python worker shows up here on
// the next poll with no extra plumbing.
const DB_PATH = path.join(process.cwd(), "..", "data", "eyesite.db");

let _db: Database.Database | null = null;

export function getDb() {
  if (_db) return _db;
  _db = new Database(DB_PATH);
  _db.pragma("journal_mode = WAL");
  _db.exec(`
    CREATE TABLE IF NOT EXISTS cameras (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'offline'
    );
    CREATE TABLE IF NOT EXISTS clips (
      id TEXT PRIMARY KEY,
      camera_id TEXT NOT NULL,
      date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      video_path TEXT NOT NULL,
      frame_path TEXT,
      duration INTEGER
    );
    CREATE TABLE IF NOT EXISTS ai_reports (
      id TEXT PRIMARY KEY,
      camera_id TEXT NOT NULL,
      clip_id TEXT,
      timestamp TEXT NOT NULL,
      people_count INTEGER,
      activity_text TEXT,
      hazard_text TEXT,
      is_mock INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS schedule_tasks (
      id TEXT PRIMARY KEY,
      phase TEXT NOT NULL,
      name TEXT NOT NULL,
      planned_start TEXT NOT NULL,
      planned_end TEXT NOT NULL,
      actual_start TEXT,
      actual_end TEXT,
      status TEXT NOT NULL DEFAULT 'not_started'
    );
  `);
  return _db;
}

export type Camera = { id: string; name: string; status: string };

export type Clip = {
  id: string;
  camera_id: string;
  date: string;
  start_time: string;
  video_path: string;
  frame_path: string | null;
  duration: number;
};

export type AiReport = {
  id: string;
  camera_id: string;
  clip_id: string | null;
  timestamp: string;
  people_count: number | null;
  activity_text: string | null;
  hazard_text: string | null;
  is_mock: number;
};

export function listCameras(): Camera[] {
  return getDb().prepare("SELECT * FROM cameras ORDER BY id").all() as Camera[];
}

export function listDates(cameraId: string): string[] {
  const rows = getDb()
    .prepare("SELECT DISTINCT date FROM clips WHERE camera_id = ? ORDER BY date DESC")
    .all(cameraId) as { date: string }[];
  return rows.map((r) => r.date);
}

// Distinct dates across every camera, for the date picker shared by all tabs.
export function listAllDates(): string[] {
  const rows = getDb()
    .prepare("SELECT DISTINCT date FROM clips ORDER BY date DESC")
    .all() as { date: string }[];
  return rows.map((r) => r.date);
}

export function listClips(cameraId: string, date: string): Clip[] {
  return getDb()
    .prepare(
      "SELECT * FROM clips WHERE camera_id = ? AND date = ? ORDER BY start_time DESC"
    )
    .all(cameraId, date) as Clip[];
}

// Most recent clip per camera, across all cameras -- what the Live grid's
// thumbnails show.
export function listLatestClips(): Clip[] {
  return getDb()
    .prepare(
      `SELECT c.* FROM clips c
       JOIN (SELECT camera_id, MAX(start_time) AS mx FROM clips GROUP BY camera_id) m
         ON c.camera_id = m.camera_id AND c.start_time = m.mx
       ORDER BY c.camera_id`
    )
    .all() as Clip[];
}

export function listReports(cameraId: string, date: string): AiReport[] {
  return getDb()
    .prepare(
      "SELECT * FROM ai_reports WHERE camera_id = ? AND timestamp LIKE ? ORDER BY timestamp DESC"
    )
    .all(cameraId, `${date}%`) as AiReport[];
}

// Every camera's reports for a date, newest first -- the Analysis tab's
// combined feed (matches the demo: all cameras listed together per time).
export function listReportsAllCameras(date: string): AiReport[] {
  return getDb()
    .prepare(
      "SELECT * FROM ai_reports WHERE timestamp LIKE ? ORDER BY timestamp DESC"
    )
    .all(`${date}%`) as AiReport[];
}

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

function addDays(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Sample "Plan vs Actual" schedule -- the demo video's Gantt-style second
// tab. Dates are generated relative to today (not hardcoded) so the chart
// always shows a sensible mix of completed / in-progress / upcoming work,
// whenever this runs.
function scheduleSeed(): Omit<ScheduleTask, "id">[] {
  return [
    {
      phase: "1 · Site clearance & substructure",
      name: "Excavation + site clear",
      planned_start: addDays(-150),
      planned_end: addDays(-143),
      actual_start: addDays(-150),
      actual_end: addDays(-144),
      status: "completed",
    },
    {
      phase: "1 · Site clearance & substructure",
      name: "Foundation casting",
      planned_start: addDays(-140),
      planned_end: addDays(-134),
      actual_start: addDays(-140),
      actual_end: addDays(-132),
      status: "completed",
    },
    {
      phase: "1 · Site clearance & substructure",
      name: "Column casting till tie beam",
      planned_start: addDays(-131),
      planned_end: addDays(-126),
      actual_start: addDays(-130),
      actual_end: addDays(-124),
      status: "completed",
    },
    {
      phase: "2 · RCC structure",
      name: "Backfilling & compaction",
      planned_start: addDays(-60),
      planned_end: addDays(-55),
      actual_start: addDays(-60),
      actual_end: addDays(-53),
      status: "completed",
    },
    {
      phase: "2 · RCC structure",
      name: "Ground floor columns + roof slab",
      planned_start: addDays(-50),
      planned_end: addDays(-38),
      actual_start: addDays(-50),
      actual_end: addDays(-35),
      status: "completed",
    },
    {
      phase: "2 · RCC structure",
      name: "First floor columns + roof slab",
      planned_start: addDays(-12),
      planned_end: addDays(6),
      actual_start: addDays(-10),
      actual_end: null,
      status: "in_progress",
    },
    {
      phase: "2 · RCC structure",
      name: "Lift machine room / headroom",
      planned_start: addDays(7),
      planned_end: addDays(20),
      actual_start: null,
      actual_end: null,
      status: "not_started",
    },
    {
      phase: "3 · Masonry & plaster",
      name: "Basement masonry + internal plaster",
      planned_start: addDays(21),
      planned_end: addDays(35),
      actual_start: null,
      actual_end: null,
      status: "not_started",
    },
    {
      phase: "3 · Masonry & plaster",
      name: "Ground floor masonry",
      planned_start: addDays(36),
      planned_end: addDays(50),
      actual_start: null,
      actual_end: null,
      status: "not_started",
    },
  ];
}

export function listScheduleTasks(): ScheduleTask[] {
  const conn = getDb();
  const { n } = conn.prepare("SELECT COUNT(*) AS n FROM schedule_tasks").get() as {
    n: number;
  };
  if (n === 0) {
    const insert = conn.prepare(
      "INSERT INTO schedule_tasks (id, phase, name, planned_start, planned_end, actual_start, actual_end, status) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    );
    const insertAll = conn.transaction((rows: Omit<ScheduleTask, "id">[]) => {
      for (const r of rows) {
        insert.run(
          crypto.randomUUID(),
          r.phase,
          r.name,
          r.planned_start,
          r.planned_end,
          r.actual_start,
          r.actual_end,
          r.status
        );
      }
    });
    insertAll(scheduleSeed());
  }
  return conn
    .prepare("SELECT * FROM schedule_tasks ORDER BY planned_start")
    .all() as ScheduleTask[];
}
