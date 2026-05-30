import sqlite3
import threading

_local = threading.local()

def get_db():
    if not hasattr(_local, 'conn'):
        _local.conn = sqlite3.connect('calendar.db')
        _local.conn.row_factory = sqlite3.Row
    return _local.conn

def init_db():
    conn = sqlite3.connect('calendar.db')
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS events (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            title       TEXT NOT NULL DEFAULT '',
            notes       TEXT NOT NULL DEFAULT '',
            date        TEXT NOT NULL,
            start_time  TEXT NOT NULL,
            end_time    TEXT NOT NULL,
            category    TEXT NOT NULL DEFAULT 'meeting',
            created_at  TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_events_date ON events(date);
    """)
    conn.commit()
    # Migration: add category to databases created before this column existed
    try:
        conn.execute("ALTER TABLE events ADD COLUMN category TEXT NOT NULL DEFAULT 'meeting'")
        conn.commit()
    except sqlite3.OperationalError:
        pass  # column already exists
    conn.close()
