from flask import Flask, render_template, request, jsonify, url_for, abort
from werkzeug.middleware.proxy_fix import ProxyFix
from urllib.parse import urlparse, parse_qs, urlencode
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
from psycopg.types.json import Jsonb
import psycopg
import secrets, threading, time, os, logging, json
import qrcode
from io import BytesIO
import base64

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", secrets.token_hex(32))
app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)
DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = "postgresql://" + DATABASE_URL[len("postgres://"):]
rooms = {}
party_events = {}
youtube_search_cache = {}
lock = threading.RLock()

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
            CREATE TABLE IF NOT EXISTS party_events (
                id BIGSERIAL PRIMARY KEY,
                room_key TEXT NOT NULL,
                event_type TEXT NOT NULL,
                payload JSONB NOT NULL DEFAULT '{}'::jsonb,
                created DOUBLE PRECISION NOT NULL
            )
        """)
        conn.execute("CREATE INDEX IF NOT EXISTS party_events_room_id_idx ON party_events (room_key, id)")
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


@app.get("/api/youtube/search")
def youtube_search():
    api_key = os.environ.get("YOUTUBE_API_KEY", "").strip()
    if not api_key:
        return jsonify({"error": "ยังไม่ได้ตั้งค่า YouTube API Key ใน Render"}), 503
    query = (request.args.get("q") or "").strip()
    if len(query) < 2:
        return jsonify({"items": []})
    if len(query) > 100:
        query = query[:100]
    cache_key = query.casefold()
    now = time.time()
    cached = youtube_search_cache.get(cache_key)
    if cached and cached["expires"] > now:
        return jsonify({"items": cached["items"], "cached": True})
    params = urlencode({
        "part": "snippet",
        "type": "video",
        "videoEmbeddable": "true",
        "maxResults": 8,
        "regionCode": "TH",
        "relevanceLanguage": "th",
        "safeSearch": "none",
        "q": query,
        "key": api_key
    })
    req = Request(
        "https://www.googleapis.com/youtube/v3/search?" + params,
        headers={"User-Agent": "NightPartyKaraoke/1.0"}
    )
    try:
        with urlopen(req, timeout=8) as response:
            result = json.loads(response.read(1024 * 1024).decode("utf-8"))
        items = []
        for item in result.get("items", []):
            vid = (item.get("id") or {}).get("videoId")
            snippet = item.get("snippet") or {}
            if not vid or len(vid) != 11:
                continue
            thumbs = snippet.get("thumbnails") or {}
            thumb = (thumbs.get("medium") or thumbs.get("default") or {}).get("url") or ""
            items.append({
                "videoId": vid,
                "title": (snippet.get("title") or "เพลงจาก YouTube")[:180],
                "channel": (snippet.get("channelTitle") or "")[:100],
                "thumbnail": thumb
            })
        if len(youtube_search_cache) > 250:
            for key in list(youtube_search_cache)[:100]:
                youtube_search_cache.pop(key, None)
        youtube_search_cache[cache_key] = {"items": items, "expires": now + 180}
        return jsonify({"items": items, "cached": False})
    except HTTPError as exc:
        try:
            detail = json.loads(exc.read(200000).decode("utf-8"))
            reason = detail.get("error", {}).get("errors", [{}])[0].get("reason", "")
        except Exception:
            reason = ""
        if reason in ("quotaExceeded", "dailyLimitExceeded"):
            return jsonify({"error": "โควตาค้นหา YouTube วันนี้เต็มแล้ว ลองใหม่วันพรุ่งนี้ได้ครับ"}), 429
        app.logger.warning("YouTube search API returned HTTP %s (%s)", exc.code, reason)
        return jsonify({"error": "YouTube ไม่อนุญาตให้ค้นหาในขณะนี้ กรุณาตรวจสอบ API Key และการเปิดใช้ YouTube Data API v3"}), 502
    except (URLError, TimeoutError, json.JSONDecodeError) as exc:
        app.logger.warning("YouTube search request failed: %s", exc)
        return jsonify({"error": "เชื่อมต่อ YouTube ไม่สำเร็จ กรุณาลองอีกครั้ง"}), 502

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

@app.post("/api/rooms/<key>/party-events")
def add_party_event(key):
    if get_room(key) is None: abort(404)
    data = request.get_json(silent=True) or {}
    event_type = (data.get("type") or "").strip()
    if event_type not in {"cheer", "message", "score"}:
        return jsonify({"error": "ประเภทกิจกรรมไม่ถูกต้อง"}), 400
    payload = {}
    if event_type == "cheer":
        emoji = data.get("emoji")
        if emoji not in ("❤️", "👏", "🔥", "🎉"):
            return jsonify({"error": "ปุ่มเชียร์ไม่ถูกต้อง"}), 400
        payload = {"emoji": emoji, "by": str(data.get("by") or "แขก").strip()[:24]}
    elif event_type == "message":
        message = str(data.get("message") or "").strip()
        by = str(data.get("by") or "แขก").strip()[:24]
        if not message or len(message) > 140:
            return jsonify({"error": "ข้อความต้องมี 1–140 ตัวอักษร"}), 400
        payload = {"message": message, "by": by}
    else:
        try:
            score = max(1, min(100, int(data.get("score") or 0)))
        except (TypeError, ValueError):
            score = 0
        payload = {"by": str(data.get("by") or "นักร้อง").strip()[:24],
                   "song": str(data.get("song") or "")[:100], "score": score,
                   "award": str(data.get("award") or "ดาวเด่นประจำเวที")[:50]}
    now = time.time()
    if DATABASE_URL:
        with db_connect() as conn:
            row = conn.execute(
                "INSERT INTO party_events (room_key, event_type, payload, created) VALUES (%s, %s, %s, %s) RETURNING id",
                (key, event_type, Jsonb(payload), now)
            ).fetchone()
            event_id = row[0]
            conn.execute("DELETE FROM party_events WHERE room_key=%s AND created < %s", (key, now - 86400))
    else:
        with lock:
            items = party_events.setdefault(key, [])
            event_id = (items[-1]["id"] + 1) if items else 1
            items.append({"id": event_id, "type": event_type, "payload": payload, "created": now})
            party_events[key] = items[-250:]
    return jsonify({"ok": True, "id": event_id})


@app.get("/api/rooms/<key>/party-events")
def get_party_events(key):
    if get_room(key) is None: abort(404)
    try:
        after = max(0, int(request.args.get("after", "0")))
    except ValueError:
        after = 0
    if DATABASE_URL:
        with db_connect() as conn:
            rows = conn.execute(
                "SELECT id, event_type, payload, created FROM party_events WHERE room_key=%s AND id>%s ORDER BY id ASC LIMIT 100",
                (key, after)
            ).fetchall()
        items = [{"id": row[0], "type": row[1], "payload": row[2], "created": row[3]} for row in rows]
    else:
        with lock:
            items = [item for item in party_events.get(key, []) if item["id"] > after][:100]
    return jsonify({"events": items})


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
