"""
Встроенный HTTP API-сервер (без сторонних библиотек) для связи мини-аппа Лизы
с SQLite-базой (bot/love.db) и мгновенных уведомлений Кириллу в Telegram.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import mimetypes
import threading
import time
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Callable

from db import LoveDB

PROJECT_ROOT = Path(__file__).resolve().parent.parent


def verify_telegram_init_data(init_data: str, bot_token: str) -> dict | None:
    """Проверяет подпись Telegram WebApp initData (HMAC-SHA256) и возвращает user dict."""
    if not init_data or not bot_token:
        return None
    try:
        pairs = urllib.parse.parse_qsl(init_data, keep_blank_values=True)
        data = dict(pairs)
        recv_hash = data.pop("hash", "")
        if not recv_hash:
            return None
        check_string = "\n".join(f"{k}={v}" for k, v in sorted(data.items()))
        secret = hmac.new(b"WebAppData", bot_token.encode("utf-8"), hashlib.sha256).digest()
        calc_hash = hmac.new(secret, check_string.encode("utf-8"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(calc_hash, recv_hash):
            return None
        user_raw = data.get("user")
        return json.loads(user_raw) if user_raw else {}
    except Exception:
        return None


def make_handler(db: LoveDB, api_key: str, bot_token: str, admin_id: int,
                 on_notify: Callable[[str, dict | None], None]):
    """Фабрика обработчика HTTP-запросов."""
    last_hug_notify = {"ts": 0.0}
    last_visit_notify = {"ts": 0.0}

    def check_auth(req_key: str, init_data: str) -> tuple[bool, dict | None]:
        tg_user = verify_telegram_init_data(init_data, bot_token)
        if tg_user is not None:
            return True, tg_user
        if not api_key or hmac.compare_digest(req_key or "", api_key):
            return True, None
        return False, None

    def process_event(body: dict, tg_user: dict | None) -> dict:
        ev = str(body.get("type") or "")
        payload = body.get("payload") if isinstance(body.get("payload"), dict) else {}
        uid = (tg_user or {}).get("id") or body.get("user_id")
        uname = (tg_user or {}).get("first_name") or body.get("user_name") or "Лиза"

        # Запоминаем ID Лизы (не админа), чтобы Кирилл мог писать ей или видеть статус
        if uid and int(uid) != int(admin_id or 0):
            db.set_kv("liza_id", str(uid))
            db.set_kv("liza_name", str(uname))

        if ev == "visit":
            db.log_event("visit", {"source": payload.get("source", "app")}, uid, uname)
            now = time.monotonic()
            # Антиспам: не чаще раза в 5 минут и не уведомляем, если открыл сам админ
            if (not uid or int(uid) != int(admin_id or 0)) and now - last_visit_notify["ts"] > 300:
                last_visit_notify["ts"] = now
                if db.get_kv("notify_all", "1") == "1":
                    on_notify(f"✨ <b>{uname}</b> открыла открытку!", None)
            return {"ok": True}

        if ev == "wish":
            text = str(payload.get("text") or "").strip()
            if not text:
                return {"ok": False, "error": "empty_wish"}
            w = db.add_wish(text, uid, uname)
            kb = {
                "inline_keyboard": [[
                    {"text": "💬 Ответить", "callback_data": f"adm:reply:{w['id']}"},
                    {"text": "✅ Исполнено", "callback_data": f"adm:wdone:{w['id']}"},
                ]]
            }
            on_notify(f"🌠 <b>Новое желание от {uname}!</b>\n\n«{_esc(w['text'])}»\n\n<i>#желание_{w['id']}</i>", kb)
            return {"ok": True, "wish": w, "state": db.get_public_state()}

        if ev == "coupon":
            cid = str(payload.get("id") or "")
            coupon = db.get_coupon(cid)
            if not coupon:
                return {"ok": False, "error": "unknown_coupon"}
            if coupon["status"] == "done":
                return {"ok": True, "coupon": coupon, "state": db.get_public_state()}
            new_status = "active" if coupon["status"] == "available" else "available"
            updated = db.set_coupon_status(cid, new_status)
            db.log_event("coupon", {"id": cid, "title": coupon["title"], "status": new_status}, uid, uname)
            if new_status == "active":
                kb = {
                    "inline_keyboard": [[
                        {"text": "✅ Выполнено", "callback_data": f"adm:cdone:{cid}"},
                        {"text": "🔄 Сбросить", "callback_data": f"adm:creset:{cid}"},
                    ]]
                }
                on_notify(
                    f"🎟️ <b>{uname} активировала купон!</b>\n\n"
                    f"{coupon['icon']} <b>{_esc(coupon['title'])}</b>\n{_esc(coupon['desc'])}",
                    kb,
                )
            return {"ok": True, "coupon": updated, "state": db.get_public_state()}

        if ev == "genshin_pull":
            item_id = str(payload.get("id") or "")
            item_name = str(payload.get("name") or "5★ Легендарка")
            pulled = db.record_genshin_pull(item_id, item_name, uid, uname)
            if db.get_kv("notify_all", "1") == "1":
                on_notify(f"✦ <b>{uname} выбила 5★ в Молитве любви!</b>\n★★★★★ {_esc(item_name)}", None)
            return {"ok": True, "genshin_pulled": pulled, "state": db.get_public_state()}

        if ev == "french_fav":
            idx = int(payload.get("idx", 0))
            fr = str(payload.get("fr") or "")
            ru = str(payload.get("ru") or "")
            added, favs = db.toggle_french_fav(idx, fr, ru, uid, uname)
            if added and db.get_kv("notify_all", "1") == "1":
                on_notify(f"🥐 <b>{uname} сохранила фразу на французском:</b>\n«{_esc(fr)}»\n<i>{_esc(ru)}</i>", None)
            return {"ok": True, "added": added, "french_favs": favs, "state": db.get_public_state()}

        if ev == "promise":
            idx = int(payload.get("idx", 0))
            lit = bool(payload.get("lit", True))
            text = str(payload.get("text") or "")
            all_lit = bool(payload.get("all_lit", False))
            promises = db.set_promise(idx, lit, text, uid, uname)
            if all_lit and db.get_kv("notify_all", "1") == "1":
                on_notify(f"🌟 <b>{uname} зажгла все звёзды обещаний!</b>", None)
            return {"ok": True, "promises": promises, "state": db.get_public_state()}

        if ev == "mood":
            mid = str(payload.get("id") or "custom")
            label = str(payload.get("label") or "").strip()
            note = str(payload.get("note") or "").strip()
            if not label:
                return {"ok": False, "error": "empty_mood"}
            m = db.add_mood(mid, label, note, uid, uname)
            extra = f"\n«{_esc(note)}»" if note else ""
            kb = {"inline_keyboard": [[{"text": "💌 Написать записку в апп", "callback_data": "adm:note"}]]}
            on_notify(f"🎭 <b>Настроение {uname}:</b> {label}{extra}", kb)
            return {"ok": True, "mood": m, "state": db.get_public_state()}

        if ev == "date_toggle":
            did = int(payload.get("id") or 0)
            d = db.get_date(did)
            if not d:
                return {"ok": False, "error": "unknown_date"}
            if d["status"] == "done":
                return {"ok": True, "date": d, "state": db.get_public_state()}
            new_st = "want" if d["status"] == "idea" else "idea"
            updated = db.set_date_status(did, new_st)
            db.log_event("date_toggle", {"id": did, "title": d["title"], "status": new_st}, uid, uname)
            if new_st == "want":
                kb = {"inline_keyboard": [[{"text": "✅ Сбылось!", "callback_data": f"adm:ddone:{did}"}]]}
                on_notify(f"🗺️ <b>{uname} хочет свидание:</b>\n{d['icon']} <b>{_esc(d['title'])}</b>", kb)
            return {"ok": True, "date": updated, "state": db.get_public_state()}

        if ev == "date_add":
            title = str(payload.get("title") or "").strip()
            descr = str(payload.get("desc") or "").strip()
            if not title:
                return {"ok": False, "error": "empty_date"}
            d = db.add_date(title, descr, icon="💞", author=uname, status="want")
            kb = {"inline_keyboard": [[{"text": "✅ Сбылось!", "callback_data": f"adm:ddone:{d['id']}"}]]}
            on_notify(f"🗺️ <b>{uname} добавила идею свидания!</b>\n💞 <b>{_esc(d['title'])}</b>" + (f"\n{_esc(descr)}" if descr else ""), kb)
            return {"ok": True, "date": d, "state": db.get_public_state()}

        if ev == "memory_add":
            title = str(payload.get("title") or "").strip()
            text = str(payload.get("text") or "").strip()
            dlabel = str(payload.get("date_label") or "2027").strip()
            if not title:
                return {"ok": False, "error": "empty_memory"}
            mem = db.add_memory(title, text, date_label=dlabel, icon="✨", author=uname)
            on_notify(f"📖 <b>{uname} добавила момент в нашу историю!</b>\n✨ <b>{_esc(mem['title'])}</b>" + (f"\n{_esc(text)}" if text else ""), None)
            return {"ok": True, "memory": mem, "state": db.get_public_state()}

        if ev == "pulse":
            total = db.add_hug(1, uid, uname)
            now = time.monotonic()
            # Уведомляем мягко (не спамим при быстрых кликах подряд)
            if db.get_kv("notify_all", "1") == "1" and (now - last_hug_notify["ts"] > 12 or total == 1):
                last_hug_notify["ts"] = now
                on_notify(f"❤️ <b>{uname} передаёт тебе тепло!</b> (всего объятий: {total})", None)
            return {"ok": True, "hugs": total}

        return {"ok": False, "error": "unknown_event"}

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):
            return  # без лишнего шума в консоли

        def _cors(self):
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Api-Key, X-Telegram-Init-Data")

        def _send_json(self, obj: dict, status: int = 200):
            raw = json.dumps(obj, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self._cors()
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def do_OPTIONS(self):
            self.send_response(204)
            self._cors()
            self.end_headers()

        def do_GET(self):
            parsed = urllib.parse.urlsplit(self.path)
            qs = urllib.parse.parse_qs(parsed.query)
            req_key = self.headers.get("X-Api-Key") or (qs.get("k", [""])[0])
            init_data = self.headers.get("X-Telegram-Init-Data") or ""

            if parsed.path == "/api/health":
                self._send_json({"ok": True})
                return

            if parsed.path == "/api/state":
                ok, _ = check_auth(req_key, init_data)
                if not ok:
                    self._send_json({"ok": False, "error": "forbidden"}, 403)
                    return
                self._send_json({"ok": True, "state": db.get_public_state()})
                return

            # Отдача статики мини-аппа (удобно для локальной проверки и прямого открытия)
            rel = "index.html" if parsed.path in ("", "/") else parsed.path.lstrip("/")
            if rel.startswith(("bot/", "tests/", ".")) or ".." in rel:
                self._send_json({"ok": False, "error": "not_found"}, 404)
                return
            target = (PROJECT_ROOT / rel).resolve()
            if not str(target).startswith(str(PROJECT_ROOT.resolve())) or not target.is_file():
                self._send_json({"ok": False, "error": "not_found"}, 404)
                return
            mime, _ = mimetypes.guess_type(str(target))
            data = target.read_bytes()
            self.send_response(200)
            self._cors()
            self.send_header("Content-Type", mime or "application/octet-stream")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_POST(self):
            parsed = urllib.parse.urlsplit(self.path)
            if parsed.path != "/api/event":
                self._send_json({"ok": False, "error": "not_found"}, 404)
                return
            try:
                length = min(int(self.headers.get("Content-Length", "0")), 32768)
                raw = self.rfile.read(length) if length > 0 else b"{}"
                body = json.loads(raw.decode("utf-8") or "{}")
            except Exception:
                self._send_json({"ok": False, "error": "bad_json"}, 400)
                return

            qs = urllib.parse.parse_qs(parsed.query)
            req_key = self.headers.get("X-Api-Key") or body.get("key") or (qs.get("k", [""])[0])
            init_data = self.headers.get("X-Telegram-Init-Data") or body.get("init_data") or ""
            ok, tg_user = check_auth(req_key, init_data)
            if not ok:
                self._send_json({"ok": False, "error": "forbidden"}, 403)
                return

            try:
                res = process_event(body, tg_user)
                self._send_json(res, 200 if res.get("ok") else 400)
            except Exception as e:
                self._send_json({"ok": False, "error": str(e)}, 500)

    return Handler


def _esc(s: str) -> str:
    return str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def start_api_server(port: int, db: LoveDB, api_key: str, bot_token: str, admin_id: int,
                     on_notify: Callable[[str, dict | None], None]) -> ThreadingHTTPServer:
    handler = make_handler(db, api_key, bot_token, admin_id, on_notify)
    srv = ThreadingHTTPServer(("127.0.0.1", port), handler)
    t = threading.Thread(target=srv.serve_forever, daemon=True, name="love-api")
    t.start()
    return srv
