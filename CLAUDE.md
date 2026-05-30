# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

A personal weekly calendar web app built with Flask + vanilla JS. Designed for taking meeting notes during an internship — users click time slots to open a note editor alongside the calendar view.

## Commands

```bash
# Install dependency
pip install flask

# Run the dev server (auto-creates calendar.db on first run)
python main.py
# → http://localhost:5000
```

## Architecture

**Backend** (`main.py` + `database.py`): Flask serves a single HTML page and exposes a REST API. SQLite (`calendar.db`, auto-created) stores events. `database.py` owns the connection helper (`get_db()`) and schema init (`init_db()`).

**API**: Four endpoints under `/api/events` — GET (fetch week by `?week_start=YYYY-MM-DD`), POST (create), PUT `/<id>` (update), DELETE `/<id>`.

**Frontend** (`static/js/calendar.js`): All calendar state lives in a module-level `Map` called `eventStore` keyed by event `id`. `openWeek(mondayISO)` is the central function — it fetches events, populates `eventStore`, and re-renders chips. `renderEventChips()` clears and rebuilds all event chips from `eventStore` after every mutation.

**Calendar grid** (`static/css/calendar.css`): CSS grid with 60px time gutter + 7 day columns, 48 half-hour rows (30px each). Event chips are absolutely positioned inside per-column wrapper divs using slot math: `topPx = slotIndex * 30`, `heightPx = durationInHalfHours * 30`.

**Note editor**: A slide-in side panel (fixed right, 360px) — not a modal — so the calendar stays visible while typing notes. Fields: title, start/end time (pre-filled from clicked slot), and a large notes textarea. Clicking an empty slot opens a new event form; clicking an existing chip opens it pre-filled.

## Data Model

```sql
events(id, title, notes, date TEXT "YYYY-MM-DD", start_time TEXT "HH:MM", end_time TEXT "HH:MM", created_at, updated_at)
```

Date stored as ISO text so SQLite `BETWEEN` works correctly for week-range queries.
