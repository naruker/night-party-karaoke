from flask import Flask, render_template, request, jsonify, url_for, abort
from werkzeug.middleware.proxy_fix import ProxyFix
from urllib.parse import urlparse, parse_qs
from urllib.request import Request, urlopen
from psycopg.types.json import Jsonb
import psycopg
import secrets, threading, time, os, logging, json
import qrcode
import re
from io import BytesIO
import base64

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", secrets.token_hex(32))
app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)
DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = "postgresql://" + DATABASE_URL[len("postgres://"):]
rooms = {}
lyrics_store = {}
lock = threading.RLock()
app.config['MAX_CONTENT_LENGTH'] = 1024 * 1024

def db_connect():
    return psycopg.connect(DATABASE_URL, connect_timeout=8)

def init_db():
    if not DATABASE_URL:
        app.logger.warning("DATABASE_URL is not set; using temporary in-memory rooms.")
        return
    with db_connect() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS karaoke_rooms (
                room_key TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                queue JSONB NOT NULL DEFAULT '[]'::jsonb,
                current_song JSONB,
                playing BOOLEAN NOT NULL DEFAULT FALSE,
                closed BOOLEAN NOT NULL DEFAULT FALSE,
                updated DOUBLE PRECISION NOT NULL
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS karaoke_lyrics (
                room_key TEXT NOT NULL,
                video_id TEXT NOT NULL,
                lrc_text TEXT NOT NULL,
                updated DOUBLE PRECISION NOT NULL,
                PRIMARY KEY (room_key, video_id)
            )
        """)
    app.logger.info("PostgreSQL persistence is ready.")

def video_id(value):
    value = (value or "").strip()
    if len(value) == 11 and all(c.isalnum() or c in "-_" for c in value):
        return value
    try:
        u = urlparse(value)
        host = (u.hostname or "").lower()
        if host in ("youtu.be", "www.youtu.be"):
            candidate = u.path.strip("/").split("/")[0]
        elif host.endswith("youtube.com") or host.endswith("youtube-nocookie.com"):
            if u.path == "/watch":
                candidate = parse_qs(u.query).get("v", [""])[0]
            else:
                parts = [p for p in u.path.split("/") if p]
                candidate = parts[1] if len(parts) >= 2 and parts[0] in ("embed", "shorts", "live") else ""
        else:
            return None
        return candidate if len(candidate) == 11 and all(c.isalnum() or c in "-_" for c in candidate) else None
    except Exception:
        return None

def youtube_title(vid):
    # Public YouTube oEmbed metadata; no YouTube Data API key required.
    url = "https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=" + vid + "&format=json"
    try:
        req = Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urlopen(req, timeout=3) as response:
            data = json.loads(response.read(256000).decode("utf-8"))
        return (data.get("title") or "").strip()[:100] or "เพลงจาก YouTube"
    except Exception as exc:
        app.logger.info("Could not retrieve YouTube title for %s: %s", vid, exc)
        return "เพลงจาก YouTube"

def snapshot(room):
    return {"name": room["name"], "queue": room["queue"], "current": room["current"],
            "playing": room["playing"], "closed": room["closed"], "updated": room["updated"]}

def get_room(key):
    if DATABASE_URL:
        with db_connect() as conn:
            row = conn.execute("SELECT name, queue, current_song, playing, closed, updated FROM karaoke_rooms WHERE room_key = %s", (key,)).fetchone()
        if not row: return None
        return {"name": row[0], "queue": row[1], "current": row[2], "playing": row[3], "closed": row[4], "updated": row[5]}
    return rooms.get(key)

def create_room_record(key, room):
    if DATABASE_URL:
        with db_connect() as conn:
            conn.execute("""INSERT INTO karaoke_rooms (room_key, name, queue, current_song, playing, closed, updated)
                VALUES (%s, %s, %s, %s, %s, %s, %s)""",
                (key, room["name"], Jsonb(room["queue"]), None, room["playing"], room["closed"], room["updated"]))
    else: rooms[key] = room

def change_room(key, change):
    if DATABASE_URL:
        with db_connect() as conn:
            row = conn.execute("""SELECT name, queue, current_song, playing, closed, updated
                FROM karaoke_rooms WHERE room_key = %s FOR UPDATE""", (key,)).fetchone()
            if not row: return None
            room = {"name": row[0], "queue": row[1], "current": row[2], "playing": row[3], "closed": row[4], "updated": row[5]}
            result = change(room); room["updated"] = time.time()
            conn.execute("""UPDATE karaoke_rooms SET name=%s, queue=%s, current_song=%s, playing=%s, closed=%s, updated=%s
                WHERE room_key=%s""", (room["name"], Jsonb(room["queue"]), Jsonb(room["current"]) if room["current"] is not None else None,
                room["playing"], room["closed"], room["updated"], key))
            return result
    with lock:
        room = rooms.get(key)
        if room is None: return None
        result = change(room); room["updated"] = time.time()
        return result

@app.get("/")
def home():
    return render_template("home.html")

@app.post("/api/rooms")
def create_room():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "ปาร์ตี้ปีใหม่").strip()[:50] or "ปาร์ตี้ปีใหม่"
    key = secrets.token_urlsafe(5).replace("-", "").replace("_", "")[:8].upper()
    room = {"name": name, "queue": [], "current": None, "playing": False, "closed": False, "updated": time.time()}
    create_room_record(key, room)
    return jsonify({"key": key, "host": url_for("host", key=key), "guest": url_for("guest", key=key)})

@app.get("/host/<key>")
def host(key):
    if get_room(key) is None: abort(404)
    guest_url = request.url_root.rstrip("/") + url_for("guest", key=key)
    qr = qrcode.make(guest_url); buf = BytesIO(); qr.save(buf, format="PNG")
    return render_template("host.html", key=key, qr=base64.b64encode(buf.getvalue()).decode(), guest_url=guest_url)

@app.get("/r/<key>")
def guest(key):
    if get_room(key) is None: abort(404)
    return render_template("guest.html", key=key)

@app.get("/api/rooms/<key>")
def room_state(key):
    room = get_room(key)
    if room is None: abort(404)
    return jsonify(snapshot(room))

@app.get("/api/rooms/<key>/lyrics")
def get_lyrics(key):
    if get_room(key) is None: abort(404)
    vid = (request.args.get("video_id") or "").strip()
    if not re.fullmatch(r"[A-Za-z0-9_-]{11}", vid):
        return jsonify({"error": "รหัสเพลงไม่ถูกต้อง"}), 400
    if DATABASE_URL:
        with db_connect() as conn:
            row = conn.execute(
                "SELECT lrc_text FROM karaoke_lyrics WHERE room_key=%s AND video_id=%s",
                (key, vid)
            ).fetchone()
        return jsonify({"video_id": vid, "lyrics": row[0] if row else None})
    with lock:
        return jsonify({"video_id": vid, "lyrics": lyrics_store.get((key, vid))})


@app.post("/api/rooms/<key>/lyrics")
def upload_lyrics(key):
    if get_room(key) is None: abort(404)
    vid = (request.form.get("video_id") or "").strip()
    if not re.fullmatch(r"[A-Za-z0-9_-]{11}", vid):
        return jsonify({"error": "รหัสเพลงไม่ถูกต้อง"}), 400
    uploaded = request.files.get("file")
    if not uploaded or not uploaded.filename:
        return jsonify({"error": "กรุณาเลือกไฟล์ .lrc"}), 400
    if not uploaded.filename.lower().endswith(".lrc"):
        return jsonify({"error": "รองรับเฉพาะไฟล์ .lrc"}), 400
    raw = uploaded.stream.read(1024 * 1024 + 1)
    if len(raw) > 1024 * 1024:
        return jsonify({"error": "ไฟล์ใหญ่เกิน 1 MB"}), 413
    try:
        lrc_text = raw.decode("utf-8-sig").strip()
    except UnicodeDecodeError:
        return jsonify({"error": "ไฟล์ต้องบันทึกเป็น UTF-8"}), 400
    timestamp_pattern = re.compile(r"\[(\d{1,2}):([0-5]\d)(?:[.:](\d{1,3}))?\]")
    timed_lines = [line for line in lrc_text.splitlines() if timestamp_pattern.search(line)]
    if not timed_lines:
        return jsonify({"error": "ไม่พบเวลาในไฟล์ LRC กรุณาตรวจสอบรูปแบบไฟล์"}), 400
    if len(lrc_text) > 500000:
        return jsonify({"error": "เนื้อเพลงยาวเกินกำหนด"}), 400
    if DATABASE_URL:
        with db_connect() as conn:
            conn.execute("""
                INSERT INTO karaoke_lyrics (room_key, video_id, lrc_text, updated)
                VALUES (%s, %s, %s, %s)
                ON CONFLICT (room_key, video_id)
                DO UPDATE SET lrc_text=EXCLUDED.lrc_text, updated=EXCLUDED.updated
            """, (key, vid, lrc_text, time.time()))
    else:
        with lock:
            lyrics_store[(key, vid)] = lrc_text
    return jsonify({"ok": True, "video_id": vid, "message": "อัปโหลดเนื้อเพลงเรียบร้อยแล้ว"})


@app.post("/api/rooms/<key>/queue")
def add_song(key):
    data = request.get_json(silent=True) or {}
    vid = video_id(data.get("url"))
    if not vid: return jsonify({"error":"ลิงก์ YouTube ไม่ถูกต้อง"}), 400
    title = (data.get("title") or "").strip()[:100] or youtube_title(vid)
    by = (data.get("by") or "แขกรับเชิญ").strip()[:30]
    def add(room):
        if room["closed"]: return ("closed", None)
        if len(room["queue"]) >= 80: return ("full", None)
        room["queue"].append({"id": secrets.token_hex(5), "videoId": vid, "title": title, "by": by})
        return ("ok", snapshot(room))
    result = change_room(key, add)
    if result is None: abort(404)
    status, payload = result
    if status == "closed": return jsonify({"error":"ห้องปิดรับเพลงแล้ว"}), 403
    if status == "full": return jsonify({"error":"คิวเพลงเต็มแล้ว"}), 400
    return jsonify(payload)

@app.post("/api/rooms/<key>/control")
def control(key):
    data = request.get_json(silent=True) or {}; action = data.get("action")
    def apply(room):
        if action == "next":
            room["current"] = room["queue"].pop(0) if room["queue"] else None
            room["playing"] = bool(room["current"])
        elif action == "play": room["playing"] = bool(room["current"])
        elif action == "pause": room["playing"] = False
        elif action == "close": room["closed"] = True
        elif action == "open": room["closed"] = False
        elif action == "clear": room["queue"] = []
        elif action == "remove":
            song_id = data.get("id"); room["queue"] = [s for s in room["queue"] if s["id"] != song_id]
        else: return ("invalid", None)
        return ("ok", snapshot(room))
    result = change_room(key, apply)
    if result is None: abort(404)
    status, payload = result
    if status == "invalid": return jsonify({"error":"คำสั่งไม่ถูกต้อง"}), 400
    return jsonify(payload)

@app.get("/health")
def health():
    if DATABASE_URL:
        try:
            with db_connect() as conn: conn.execute("SELECT 1")
        except Exception:
            app.logger.exception("Database health check failed")
            return jsonify({"status":"error", "database":"unavailable"}), 503
        return jsonify({"status":"ok", "database":"connected"})
    return jsonify({"status":"ok", "database":"memory-only"})

if DATABASE_URL: init_db()
else: init_db()

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), debug=False, threaded=True)
