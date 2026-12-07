"""Feedback relay: POST /api/feedback (from the Android app, or the site) → the
"Indian metro rail" Telegram group, through the project's bot.

The bot token lives only on the server (deploy/feedback.env, not in git), so
it is never shipped inside the app. Standard library only; runs in the
india-metro-feedback container (deploy/docker-compose.yml).

  TELEGRAM_BOT_TOKEN   the bot's token
  TELEGRAM_CHAT_ID     the group's chat id (optional: when empty the relay
                       learns it from the bot's updates, i.e. after someone
                       sends /start@<bot> in the group, and keeps it in /data)
"""
import html
import json
import os
import time
import urllib.parse
import urllib.request
from collections import defaultdict, deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "")
CHAT_FILE = os.environ.get("CHAT_FILE", "/data/chat_id")
PORT = int(os.environ.get("PORT", "8080"))
KINDS = {"data": "Wrong data", "bug": "Not working", "idea": "Idea", "other": "Feedback"}
MAX_TEXT = 2000
PER_IP = (5, 600)       # at most 5 messages per address per 10 minutes
GLOBAL = (60, 3600)     # and 60 an hour in all

_hits: dict[str, deque] = defaultdict(deque)
_all: deque = deque()


def _limited(q: deque, n: int, window: int) -> bool:
    now = time.time()
    while q and now - q[0] > window:
        q.popleft()
    if len(q) >= n:
        return True
    q.append(now)
    return False


def _api(method: str, params: dict) -> dict:
    data = urllib.parse.urlencode(params).encode()
    req = urllib.request.Request(f"https://api.telegram.org/bot{TOKEN}/{method}", data=data)
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.load(r)


def chat_id() -> str:
    cid = os.environ.get("TELEGRAM_CHAT_ID", "").strip()
    if cid:
        return cid
    try:
        with open(CHAT_FILE) as f:
            cid = f.read().strip()
        if cid:
            return cid
    except OSError:
        pass
    # Learn it: the newest group or supergroup the bot has heard from.
    for u in reversed(_api("getUpdates", {"limit": 100}).get("result", [])):
        for key in ("message", "my_chat_member", "chat_member", "edited_message"):
            chat = (u.get(key) or {}).get("chat") or {}
            if chat.get("type") in ("group", "supergroup"):
                cid = str(chat["id"])
                try:
                    os.makedirs(os.path.dirname(CHAT_FILE), exist_ok=True)
                    with open(CHAT_FILE, "w") as f:
                        f.write(cid)
                except OSError:
                    pass
                return cid
    return ""


def clip(v, n: int = 80) -> str:
    return html.escape(str(v or "").strip()[:n])


def format_message(m: dict) -> str:
    kind = KINDS.get(m.get("kind"), "Feedback")
    meta = " · ".join(x for x in (clip(m.get("city")), clip(m.get("lang"), 8),
                                  f"app {clip(m.get('app'), 20)}" if m.get("app") else "",
                                  clip(m.get("device"))) if x)
    lines = [f"🚇 <b>India Metro · {html.escape(kind)}</b>", meta, "", html.escape(m["text"].strip()[:MAX_TEXT])]
    if m.get("contact"):
        lines += ["", f"Reply to: {clip(m.get('contact'), 120)}"]
    return "\n".join(lines)


class Handler(BaseHTTPRequestHandler):
    server_version = "feedback"

    def _send(self, code: int, body: dict):
        out = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(out)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(out)

    def do_GET(self):
        if self.path.rstrip("/") == "/api/feedback/health":
            return self._send(200, {"ok": True, "configured": bool(TOKEN)})
        self._send(404, {"ok": False})

    def do_POST(self):
        if self.path.rstrip("/") != "/api/feedback":
            return self._send(404, {"ok": False})
        ip = (self.headers.get("X-Forwarded-For") or self.client_address[0]).split(",")[0].strip()
        try:
            n = int(self.headers.get("Content-Length") or 0)
            if n > 16_000:
                return self._send(413, {"ok": False, "error": "too long"})
            m = json.loads(self.rfile.read(n) or b"{}")
            if not isinstance(m, dict) or not str(m.get("text", "")).strip():
                return self._send(400, {"ok": False, "error": "empty"})
            m["text"] = str(m["text"])
        except (ValueError, TypeError):
            return self._send(400, {"ok": False, "error": "bad json"})
        if _limited(_hits[ip], *PER_IP) or _limited(_all, *GLOBAL):
            return self._send(429, {"ok": False, "error": "slow down"})
        if not TOKEN:
            return self._send(503, {"ok": False, "error": "not configured"})
        try:
            cid = chat_id()
            if not cid:
                return self._send(503, {"ok": False, "error": "no group yet"})
            r = _api("sendMessage", {"chat_id": cid, "text": format_message(m), "parse_mode": "HTML",
                                     "disable_web_page_preview": "true"})
            return self._send(200 if r.get("ok") else 502, {"ok": bool(r.get("ok"))})
        except Exception as e:  # noqa: BLE001 — report, never crash the relay
            print("send failed:", type(e).__name__, e, flush=True)
            return self._send(502, {"ok": False, "error": "telegram"})

    def log_message(self, fmt, *args):
        print("%s %s" % (self.address_string(), fmt % args), flush=True)


if __name__ == "__main__":
    print(f"feedback relay on :{PORT}, token {'set' if TOKEN else 'MISSING'}", flush=True)
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
