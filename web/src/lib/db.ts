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
