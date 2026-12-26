from flask import Flask, render_template, request, jsonify, redirect, url_for, abort
from werkzeug.middleware.proxy_fix import ProxyFix
from urllib.parse import urlparse, parse_qs
import secrets, threading, time, os
import qrcode
from io import BytesIO
import base64

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", secrets.token_hex(32))
# Trust the single reverse proxy used by Render for HTTPS public QR links.
app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)
rooms = {}
lock = threading.RLock()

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

def snapshot(room):
    return {
        "name": room["name"], "queue": room["queue"],
        "current": room["current"], "playing": room["playing"],
        "closed": room["closed"], "updated": room["updated"]
    }

@app.get("/")
def home():
    return render_template("home.html")

@app.post("/api/rooms")
def create_room():
    name = (request.json or {}).get("name", "ปาร์ตี้ปีใหม่").strip()[:50] or "ปาร์ตี้ปีใหม่"
    key = secrets.token_urlsafe(5).replace("-", "").replace("_", "")[:8].upper()
    with lock:
        rooms[key] = {"name": name, "queue": [], "current": None, "playing": False,
                      "closed": False, "updated": time.time()}
    return jsonify({"key": key, "host": url_for("host", key=key), "guest": url_for("guest", key=key)})

@app.get("/host/<key>")
def host(key):
    if key not in rooms: abort(404)
    guest_url = request.url_root.rstrip("/") + url_for("guest", key=key)
    qr = qrcode.make(guest_url)
    buf = BytesIO(); qr.save(buf, format="PNG")
    qr_data = base64.b64encode(buf.getvalue()).decode()
    return render_template("host.html", key=key, qr=qr_data, guest_url=guest_url)

@app.get("/r/<key>")
def guest(key):
    if key not in rooms: abort(404)
    return render_template("guest.html", key=key)

@app.get("/api/rooms/<key>")
def room_state(key):
    with lock:
        if key not in rooms: abort(404)
        return jsonify(snapshot(rooms[key]))

@app.post("/api/rooms/<key>/queue")
def add_song(key):
    data = request.json or {}
    vid = video_id(data.get("url"))
    title = (data.get("title") or "เพลงจาก YouTube").strip()[:100]
    by = (data.get("by") or "แขกรับเชิญ").strip()[:30]
    with lock:
        if key not in rooms: abort(404)
        room = rooms[key]
        if room["closed"]: return jsonify({"error":"ห้องปิดรับเพลงแล้ว"}), 403
        if not vid: return jsonify({"error":"ลิงก์ YouTube ไม่ถูกต้อง"}), 400
        if len(room["queue"]) >= 80: return jsonify({"error":"คิวเพลงเต็มแล้ว"}), 400
        room["queue"].append({"id": secrets.token_hex(5), "videoId": vid, "title": title, "by": by})
        room["updated"] = time.time()
        return jsonify(snapshot(room))

@app.post("/api/rooms/<key>/control")
def control(key):
    data = request.json or {}
    action = data.get("action")
    with lock:
        if key not in rooms: abort(404)
        room = rooms[key]
        if action == "next":
            room["current"] = room["queue"].pop(0) if room["queue"] else None
            room["playing"] = bool(room["current"])
        elif action == "play": room["playing"] = bool(room["current"])
        elif action == "pause": room["playing"] = False
        elif action == "close": room["closed"] = True
        elif action == "open": room["closed"] = False
        elif action == "clear": room["queue"] = []
        elif action == "remove":
            song_id = data.get("id")
            room["queue"] = [s for s in room["queue"] if s["id"] != song_id]
        else: return jsonify({"error":"คำสั่งไม่ถูกต้อง"}), 400
        room["updated"] = time.time()
        return jsonify(snapshot(room))

@app.get("/health")
def health():
    return {"status":"ok"}

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), debug=False, threaded=True)
