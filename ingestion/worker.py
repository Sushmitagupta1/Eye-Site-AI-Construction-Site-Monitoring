"""Simulates one IP camera and runs it through the real pipeline.

No physical camera needed for this demo: ffmpeg's built-in "testsrc" filter
stands in for an RTSP feed. Swap `make_clip()` for an RTSP `-i` input and the
rest of the pipeline (storage layout, DB rows, AI call) is unchanged -- this
is the same shape described in the build-guide doc's ingestion section.

Usage:
    cd ingestion
    pip install -r requirements.txt
    cp .env.example .env        # optionally add ANTHROPIC_API_KEY
    python worker.py
"""

from __future__ import annotations

import base64
import json
import os
import sqlite3
import subprocess
import sys
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

try:
    from dotenv import load_dotenv

    load_dotenv()
except ImportError:
    pass  # python-dotenv not installed yet -- env vars still work if exported manually

ROOT = Path(__file__).resolve().parent.parent
DB_PATH = ROOT / "data" / "eyesite.db"
STORAGE_ROOT = ROOT / "web" / "public" / "storage"

CAMERA_ID = os.environ.get("CAMERA_ID", "camera1")
CAMERA_NAME = os.environ.get("CAMERA_NAME", "Front of building (test)")
CLIP_SECONDS = int(os.environ.get("CLIP_SECONDS", "10"))
CYCLES = int(os.environ.get("CYCLES", "6"))  # 0 = run forever, Ctrl+C to stop
FFMPEG_BIN = os.environ.get("FFMPEG_BIN", "ffmpeg")  # override if ffmpeg isn't on PATH

SCHEMA = """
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
"""

MOCK_SAMPLES = [
    {
        "people_count": 3,
        "activity": "Two people move brick stacks near the front wall.",
        "hazards": "A ladder leans against the slab edge with no visible securing.",
    },
    {
        "people_count": 2,
        "activity": "One person ties rebar near the columns.",
        "hazards": "Exposed vertical rebar ends are uncapped.",
    },
    {
        "people_count": 5,
        "activity": "A small crew mixes concrete near the gate.",
        "hazards": "Loose timber with possible nails lies across the access path.",
    },
    {
        "people_count": 1,
        "activity": "One person walks the yard, no specific task visible.",
        "hazards": "none visible",
    },
]
_mock_i = 0


def db() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.executescript(SCHEMA)
    return conn


def ensure_camera(conn: sqlite3.Connection) -> None:
    conn.execute(
        "INSERT INTO cameras (id, name, status) VALUES (?, ?, 'online') "
        "ON CONFLICT(id) DO UPDATE SET status = 'online'",
        (CAMERA_ID, CAMERA_NAME),
    )
    conn.commit()


def make_clip(out_dir: Path, clip_id: str) -> tuple[Path, Path]:
    """Writes a short synthetic "camera" clip + one extracted frame."""
    out_dir.mkdir(parents=True, exist_ok=True)
    video_path = out_dir / f"clip_{clip_id}.mp4"
    frame_path = out_dir / f"frame_{clip_id}.jpg"

    subprocess.run(
        [
            FFMPEG_BIN,
            "-y",
            "-f",
            "lavfi",
            "-i",
            f"testsrc=size=1280x720:rate=15:duration={CLIP_SECONDS}",
            "-pix_fmt",
            "yuv420p",
            str(video_path),
        ],
        check=True,
        capture_output=True,
    )
    subprocess.run(
        [
            FFMPEG_BIN,
            "-y",
            "-i",
            str(video_path),
            "-frames:v",
            "1",
            "-ss",
            str(max(CLIP_SECONDS // 2, 1)),
            str(frame_path),
        ],
        check=True,
        capture_output=True,
    )
    return video_path, frame_path


def mock_report() -> dict:
    global _mock_i
    sample = dict(MOCK_SAMPLES[_mock_i % len(MOCK_SAMPLES)])
    _mock_i += 1
    sample["_mock"] = True
    return sample


def analyze_frame(frame_path: Path) -> dict:
    api_key = os.environ.get("ANTHROPIC_API_KEY")
    if not api_key:
        return mock_report()

    try:
        import anthropic

        client = anthropic.Anthropic(api_key=api_key)
        image_b64 = base64.standard_b64encode(frame_path.read_bytes()).decode("utf-8")
        prompt = (
            "You are watching a construction-site camera. Reply with ONLY JSON, "
            "no other text: "
            '{"people_count": <int>, "activity": "<1-2 lines on what is happening>", '
            '"hazards": "<1-2 lines on what looks unsafe, or \\"none visible\\">"}'
        )
        msg = client.messages.create(
            model="claude-sonnet-5",
            max_tokens=300,
            messages=[
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "image",
                            "source": {
                                "type": "base64",
                                "media_type": "image/jpeg",
                                "data": image_b64,
                            },
                        },
                        {"type": "text", "text": prompt},
                    ],
                }
            ],
        )
        text = msg.content[0].text.strip()
        data = json.loads(text)
        data["_mock"] = False
        return data
    except Exception as exc:  # noqa: BLE001 - demo: any failure falls back to mock
        print(f"[worker] AI call failed, falling back to mock: {exc}", file=sys.stderr)
        return mock_report()


def save_results(
    conn: sqlite3.Connection,
    clip_id: str,
    video_path: Path,
    frame_path: Path,
    date_str: str,
    now_iso: str,
    report: dict,
) -> None:
    rel_video = f"/storage/{CAMERA_ID}/{date_str}/{video_path.name}"
    rel_frame = f"/storage/{CAMERA_ID}/{date_str}/{frame_path.name}"
    conn.execute(
        "INSERT INTO clips (id, camera_id, date, start_time, video_path, frame_path, duration) "
        "VALUES (?, ?, ?, ?, ?, ?, ?)",
        (clip_id, CAMERA_ID, date_str, now_iso, rel_video, rel_frame, CLIP_SECONDS),
    )
    conn.execute(
        "INSERT INTO ai_reports (id, camera_id, clip_id, timestamp, people_count, "
        "activity_text, hazard_text, is_mock) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (
            str(uuid.uuid4()),
            CAMERA_ID,
            clip_id,
            now_iso,
            report.get("people_count"),
            report.get("activity"),
            report.get("hazards"),
            int(report.get("_mock", True)),
        ),
    )
    conn.commit()


def main() -> None:
    conn = db()
    ensure_camera(conn)
    print(f"[worker] simulating '{CAMERA_ID}' ({CAMERA_NAME})")
    print(f"[worker] clips/frames -> {STORAGE_ROOT / CAMERA_ID}")
    print(f"[worker] database     -> {DB_PATH}")
    if not os.environ.get("ANTHROPIC_API_KEY"):
        print(
            "[worker] ANTHROPIC_API_KEY not set -> using mock AI reports "
            "(copy .env.example to .env and set it for real analysis)"
        )

    i = 0
    try:
        while CYCLES == 0 or i < CYCLES:
            now = datetime.now(timezone.utc)
            date_str = now.strftime("%Y-%m-%d")
            clip_id = now.strftime("%H%M%S") + f"-{uuid.uuid4().hex[:6]}"
            out_dir = STORAGE_ROOT / CAMERA_ID / date_str

            video_path, frame_path = make_clip(out_dir, clip_id)
            report = analyze_frame(frame_path)
            save_results(conn, clip_id, video_path, frame_path, date_str, now.isoformat(), report)

            tag = "mock" if report.get("_mock") else "AI"
            print(
                f"[worker] clip {clip_id}: {report.get('people_count')} people "
                f"- {report.get('activity')} [{tag}]"
            )
            if report.get("hazards") and report["hazards"].lower() != "none visible":
                print(f"[worker]   hazard: {report['hazards']}")

            i += 1
            if CYCLES == 0 or i < CYCLES:
                time.sleep(2)
    except KeyboardInterrupt:
        print("\n[worker] stopped")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
