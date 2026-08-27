import gzip
import os
import re
import sqlite3
import tempfile
from contextlib import closing
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from supabase import Client, create_client


TABLES = ("routes", "trips", "stops", "stop_times", "shapes")
PAGE_SIZE = 1000
VERSION_PATTERN = re.compile(r"^gtfs_v(\d+)\.sqlite\.gz$")

# Load local backend/.env for development. Deployed environment variables take
# precedence when the process is started by a hosting provider.
load_dotenv(Path(__file__).resolve().parents[1] / ".env")


def required_env(name: str) -> str:
    value = os.getenv(name)
    if not value:
        raise RuntimeError(f"Missing required environment variable: {name}")
    return value


SUPABASE_URL = required_env("SUPABASE_URL")
SUPABASE_SECRET_KEY = required_env("SUPABASE_SECRET_KEY")
STORAGE_BUCKET = os.getenv("GTFS_STORAGE_BUCKET", "gtfs_bundles")
ALLOWED_ORIGINS = [origin.strip() for origin in os.getenv("ALLOWED_ORIGINS", "").split(",") if origin.strip()]
supabase: Client = create_client(SUPABASE_URL, SUPABASE_SECRET_KEY)

app = FastAPI(title="Para GTFS Bundle Service")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)


def admin_user(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="A Supabase access token is required")
    token = authorization.split(" ", 1)[1].strip()
    try:
        user_response = supabase.auth.get_user(token)
        user = user_response.user
        if not user:
            raise ValueError("Invalid user")
        result = supabase.table("admin_users").select("user_id").eq("user_id", user.id).maybe_single().execute()
        if not result.data:
            raise HTTPException(status_code=403, detail="Administrator access is required")
        return {"id": user.id}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired access token") from exc


def fetch_table(table_name: str) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    start = 0
    while True:
        response = (
            supabase.table(table_name)
            .select("*")
            .range(start, start + PAGE_SIZE - 1)
            .execute()
        )
        page = response.data or []
        rows.extend(page)
        if len(page) < PAGE_SIZE:
            return rows
        start += PAGE_SIZE


def create_database(path: Path) -> dict[str, int]:
    data = {table: fetch_table(table) for table in TABLES}
    with closing(sqlite3.connect(path)) as connection, connection:
        connection.execute("PRAGMA foreign_keys = ON")
        connection.executescript("""
            CREATE TABLE routes (route_id TEXT PRIMARY KEY, route_long_name TEXT NOT NULL, route_type INTEGER NOT NULL DEFAULT 0);
            CREATE TABLE trips (trip_id TEXT PRIMARY KEY, route_id TEXT NOT NULL, shape_id TEXT, FOREIGN KEY (route_id) REFERENCES routes (route_id));
            CREATE TABLE stops (stop_id TEXT PRIMARY KEY, stop_name TEXT NOT NULL, stop_lat REAL NOT NULL, stop_lon REAL NOT NULL);
            CREATE TABLE stop_times (trip_id TEXT NOT NULL, stop_sequence INTEGER NOT NULL, stop_id TEXT NOT NULL, PRIMARY KEY (trip_id, stop_sequence), FOREIGN KEY (trip_id) REFERENCES trips (trip_id), FOREIGN KEY (stop_id) REFERENCES stops (stop_id));
            CREATE TABLE shapes (shape_id TEXT NOT NULL, shape_pt_sequence INTEGER NOT NULL, shape_pt_lat REAL NOT NULL, shape_pt_lon REAL NOT NULL, PRIMARY KEY (shape_id, shape_pt_sequence));
            CREATE INDEX idx_stop_times_stop_id ON stop_times(stop_id);
            CREATE INDEX idx_trips_route_id ON trips(route_id);
        """)
        inserts = {
            "routes": "INSERT INTO routes (route_id, route_long_name, route_type) VALUES (:route_id, :route_long_name, :route_type)",
            "trips": "INSERT INTO trips (trip_id, route_id, shape_id) VALUES (:trip_id, :route_id, :shape_id)",
            "stops": "INSERT INTO stops (stop_id, stop_name, stop_lat, stop_lon) VALUES (:stop_id, :stop_name, :stop_lat, :stop_lon)",
            "stop_times": "INSERT INTO stop_times (trip_id, stop_sequence, stop_id) VALUES (:trip_id, :stop_sequence, :stop_id)",
            "shapes": "INSERT INTO shapes (shape_id, shape_pt_sequence, shape_pt_lat, shape_pt_lon) VALUES (:shape_id, :shape_pt_sequence, :shape_pt_lat, :shape_pt_lon)",
        }
        # Parent tables must be populated before child tables.
        for table in TABLES:
            connection.executemany(inserts[table], data[table])
        integrity = connection.execute("PRAGMA integrity_check").fetchone()
        if not integrity or integrity[0] != "ok":
            raise RuntimeError("SQLite integrity validation failed")
    return {table: len(data[table]) for table in TABLES}


def next_version() -> int:
    files = supabase.storage.from_(STORAGE_BUCKET).list(path="")
    versions = [int(match.group(1)) for file in files or [] if (match := VERSION_PATTERN.match(file.get("name", "")))]
    return max(versions, default=0) + 1


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/admin/build-gtfs-bundle")
def build_bundle(_: dict[str, Any] = Depends(admin_user)) -> dict[str, Any]:
    with tempfile.TemporaryDirectory() as directory:
        sqlite_path = Path(directory) / "gtfs_local.sqlite"
        counts = create_database(sqlite_path)
        sqlite_size = sqlite_path.stat().st_size
        compressed_path = Path(directory) / "gtfs_bundle.sqlite.gz"
        with sqlite_path.open("rb") as source, gzip.open(compressed_path, "wb", compresslevel=9) as target:
            target.write(source.read())
        version = next_version()
        filename = f"gtfs_v{version}.sqlite.gz"
        try:
            supabase.storage.from_(STORAGE_BUCKET).upload(
                filename,
                compressed_path.read_bytes(),
                {"content-type": "application/gzip", "cache-control": "no-cache", "upsert": "false"},
            )
        except Exception as exc:
            raise HTTPException(status_code=500, detail="Failed to upload the GTFS bundle") from exc
        try:
            metadata = supabase.table("dataset_metadata").upsert(
                {"id": 1, "version": version, "file_path": filename},
                on_conflict="id",
            ).execute()
            if not metadata.data:
                raise RuntimeError("The dataset metadata row was not returned")
        except Exception as exc:
            raise HTTPException(status_code=500, detail="Bundle uploaded, but dataset metadata could not be updated") from exc
        return {"success": True, "version": version, "filename": filename, "row_counts": counts, "sqlite_size_bytes": sqlite_size, "compressed_size_bytes": compressed_path.stat().st_size}
