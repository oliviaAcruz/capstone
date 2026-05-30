from flask import Flask, render_template, request, jsonify, abort
import database

app = Flask(__name__)

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/events", methods=["GET"])
def get_events():
    week_start = request.args.get("week_start")
    if not week_start:
        abort(400)
    db = database.get_db()
    rows = db.execute(
        "SELECT * FROM events WHERE date BETWEEN ? AND date(?, '+6 days') ORDER BY date, start_time",
        (week_start, week_start),
    ).fetchall()
    return jsonify({"events": [dict(r) for r in rows]})

@app.route("/api/events", methods=["POST"])
def create_event():
    data = request.get_json(force=True)
    title      = data.get("title", "").strip()
    notes      = data.get("notes", "")
    date       = data.get("date", "")
    start_time = data.get("start_time", "")
    end_time   = data.get("end_time", "")
    category   = data.get("category", "meeting")
    if not (date and start_time and end_time):
        abort(400)
    db = database.get_db()
    cur = db.execute(
        "INSERT INTO events (title, notes, date, start_time, end_time, category) VALUES (?, ?, ?, ?, ?, ?)",
        (title, notes, date, start_time, end_time, category),
    )
    db.commit()
    row = db.execute("SELECT * FROM events WHERE id = ?", (cur.lastrowid,)).fetchone()
    return jsonify(dict(row)), 201

@app.route("/api/events/<int:event_id>", methods=["PUT"])
def update_event(event_id):
    row = database.get_db().execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
    if not row:
        abort(404)
    data = request.get_json(force=True)
    db = database.get_db()
    db.execute(
        """UPDATE events SET title=?, notes=?, date=?, start_time=?, end_time=?, category=?,
           updated_at=datetime('now') WHERE id=?""",
        (
            data.get("title",      row["title"]),
            data.get("notes",      row["notes"]),
            data.get("date",       row["date"]),
            data.get("start_time", row["start_time"]),
            data.get("end_time",   row["end_time"]),
            data.get("category",   row["category"]),
            event_id,
        ),
    )
    db.commit()
    updated = db.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone()
    return jsonify(dict(updated))

@app.route("/api/events/<int:event_id>", methods=["DELETE"])
def delete_event(event_id):
    db = database.get_db()
    if not db.execute("SELECT id FROM events WHERE id = ?", (event_id,)).fetchone():
        abort(404)
    db.execute("DELETE FROM events WHERE id = ?", (event_id,))
    db.commit()
    return jsonify({"ok": True})

if __name__ == "__main__":
    database.init_db()
    app.run(debug=True, port=5000)
