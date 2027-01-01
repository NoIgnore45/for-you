"""
Встроенный HTTP API-сервер пространства для двоих (Кирилл и Лиза @cherby0).
Строгий контроль доступа:
  • внутри Telegram — криптографическая проверка подписи initData + белый список (только двое!)
  • вне Telegram — только при наличии приватного API_KEY
Поддерживает: статусы обоих, Вопрос дня (слепое раскрытие), общие рисунки, желания,
купоны, свидания, хронику, загрузку и отдачу аватарок (/api/avatar/kirill, /api/avatar/liza).
"""
from __future__ import annotations

import base64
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
import music_api

PROJECT_ROOT = Path(__file__).resolve().parent.parent
AVATARS_DIR = Path(__file__).resolve().parent / "avatars"
MUSIC_DIR = Path(__file__).resolve().parent / "music"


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


def resolve_user_role(tg_user: dict | None, admin_id: int, allowed_ids: set[int],
                      allowed_usernames: set[str], db: LoveDB) -> str | None:
    """
    Возвращает 'kirill', 'liza' или None (доступ запрещён).
    Разрешены ТОЛЬКО двое: Кирилл (ADMIN_ID) и Лиза (@cherby0 / сохранённый liza_id).
    """
    if not tg_user:
        return None
    uid = tg_user.get("id")
    uname = (tg_user.get("username") or "").lstrip("@").lower()
    if uid and int(uid) == int(admin_id or 0):
        return "kirill"
    liza_saved = db.get_kv("liza_id", "")
    if uid and liza_saved.isdigit() and int(uid) == int(liza_saved):
        return "liza"
    if uname and uname in allowed_usernames:
        if uname == "noignore1":
            return "kirill"
        if uid:
            db.set_kv("liza_id", str(uid))
            db.set_kv("liza_name", tg_user.get("first_name") or "Лиза")
        return "liza"
    if uid and int(uid) in allowed_ids:
        return "kirill" if int(uid) == int(admin_id or 0) else "liza"
    return None


def save_avatar_bytes(role: str, raw: bytes, db: LoveDB) -> str:
    if role not in ("kirill", "liza"):
        raise ValueError("bad_role")
    if not raw or len(raw) > 2 * 1024 * 1024:
        raise ValueError("bad_size")
    AVATARS_DIR.mkdir(parents=True, exist_ok=True)
    target = AVATARS_DIR / f"{role}.jpg"
    target.write_bytes(raw)
    ver = str(int(time.time()))
    db.set_kv(f"avatar_{role}_ver", ver)
    return ver


def make_handler(db: LoveDB, api_key: str, bot_token: str, admin_id: int,
                 on_notify: Callable[[str, dict | None, int | None], None],
                 allowed_ids: set[int] | None = None,
                 allowed_usernames: set[str] | None = None,
                 ai_cfg: dict | None = None,
                 on_send_audio: Callable | None = None,
                 vk_cfg: dict | None = None):
    """Фабрика HTTP-обработчика с проверкой доступа только для двоих."""
    allow_ids = allowed_ids or ({admin_id} if admin_id else set())
    allow_names = {u.lstrip("@").lower() for u in (allowed_usernames or {"noignore1", "cherby0"}) if u}
    ai_settings = ai_cfg or {}
    vk_settings = vk_cfg or {}
    last_hug_notify = {"ts": 0.0}
    last_visit_notify = {"ts": 0.0}

    def ensure_track_file(track: dict) -> Path:
        if track.get("local_file"):
            p = MUSIC_DIR / track["local_file"]
            if p.is_file() and p.stat().st_size > 2048:
                return p
        url = track.get("audio_url") or ""
        ext = ".m4a" if ".m4a" in url.lower() else ".mp3"
        fname = f"track_{track['id']}{ext}"
        dest = MUSIC_DIR / fname
        saved = music_api.download_audio_to_file(url, dest, vk_cfg=vk_settings)
        db.set_track_local_file(track["id"], saved.name)
        return saved

    def decorate_state(st: dict) -> dict:
        st["ai_configured"] = bool(ai_settings.get("api_key"))
        st["vk_music_configured"] = music_api.is_vk_configured(vk_settings)
        return st

    def notify(html_text: str, kb: dict | None = None, target_chat: int | None = None):
        # Поддерживаем старую 2-аргументную сигнатуру из unit-тестов и новую 3-аргументную
        try:
            on_notify(html_text, kb, target_chat)
        except TypeError:
            on_notify(html_text, kb)

    def partner_chat_id(sender_role: str) -> int | None:
        if sender_role == "liza":
            return admin_id or None
        lid = db.get_kv("liza_id", "")
        return int(lid) if lid.isdigit() else None

    def check_auth(req_key: str, init_data: str, role_hint: str = "") -> tuple[bool, dict | None, str]:
        if init_data:
            tg_user = verify_telegram_init_data(init_data, bot_token)
            if tg_user is None:
                return False, None, ""
            role = resolve_user_role(tg_user, admin_id, allow_ids, allow_names, db)
            if not role:
                return False, tg_user, ""
            return True, tg_user, role
        # Прямой доступ по приватному ключу (для предпросмотра Кирилла / тестов)
        if api_key and hmac.compare_digest(req_key or "", api_key):
            role = "kirill" if role_hint == "kirill" else "liza"
            return True, None, role
        return False, None, ""

    def process_event(body: dict, tg_user: dict | None, role: str) -> dict:
        ev = str(body.get("type") or "")
        payload = body.get("payload") if isinstance(body.get("payload"), dict) else {}
        uid = (tg_user or {}).get("id") or body.get("user_id")
        uname = "Кирилл" if role == "kirill" else ((tg_user or {}).get("first_name") or "Лиза")
        other_chat = partner_chat_id(role)

        if ev == "visit":
            db.log_event("visit", {"role": role, "source": payload.get("source", "app")}, uid, uname)
            now = time.monotonic()
            if role == "liza" and now - last_visit_notify["ts"] > 300:
                last_visit_notify["ts"] = now
                if db.get_kv("notify_all", "1") == "1":
                    notify(f"✨ <b>{uname}</b> зашла в ваш мир.", None, admin_id)
            return {"ok": True}

        if ev == "mood":
            mid = str(payload.get("id") or "custom")
            label = str(payload.get("label") or "").strip()
            note = str(payload.get("note") or "").strip()
            if not label:
                return {"ok": False, "error": "empty_mood"}
            st = db.set_status(role, mid, label, note, uid, uname)
            extra = f"\n«{_esc(note)}»" if note else ""
            kb = {"inline_keyboard": [[{"text": "💌 Обновить записку", "callback_data": "adm:note"}]]} if role == "liza" else None
            if other_chat:
                notify(f"<b>{uname}</b>: {label}{extra}", kb, other_chat)
            return {"ok": True, "status": st, "state": db.get_public_state(role)}

        if ev == "gesture":
            label = str(payload.get("label") or "обнимает тебя").strip()[:80]
            total = db.add_hug(1, uid, uname)
            db.log_event("gesture", {"role": role, "label": label}, uid, uname)
            if other_chat:
                notify(f"🤍 <b>{uname}</b> — {label.lower()}", None, other_chat)
            return {"ok": True, "hugs": total, "state": db.get_public_state(role)}

        if ev == "question_answer":
            day_key = str(payload.get("day_key") or "")
            question = str(payload.get("question") or "").strip()
            answer = str(payload.get("answer") or "").strip()
            if not answer:
                return {"ok": False, "error": "empty_answer"}
            daily = db.save_daily_answer(day_key or time.strftime("%Y-%m-%d"), role, question, answer, uid, uname)
            if other_chat:
                if daily["both_answered"]:
                    notify(f"✨ Вы оба ответили на вопрос дня!\n<i>«{_esc(question)}»</i>\nОткрой «Наш мир», чтобы прочитать ответы.", None, other_chat)
                else:
                    notify(f"💬 <b>{uname}</b> ответил(а) на вопрос дня — теперь твоя очередь, чтобы открыть оба ответа.", None, other_chat)
            return {"ok": True, "daily": daily, "state": db.get_public_state(role, daily["day_key"])}

        if ev == "doodle":
            img = str(payload.get("image") or "")
            caption = str(payload.get("caption") or "")
            d = db.add_doodle(role, uname, img, caption)
            if other_chat:
                extra = f": «{_esc(caption)}»" if caption else ""
                notify(f"🎨 <b>{uname}</b> оставил(а) рисунок на вашем экране{extra}", None, other_chat)
            return {"ok": True, "doodle": {"id": d["id"]}, "state": decorate_state(db.get_public_state(role))}

        if ev == "doodle_update":
            did = int(payload.get("id") or 0)
            img = str(payload.get("image") or "")
            cap = payload.get("caption")
            if not did:
                return {"ok": False, "error": "bad_doodle_id"}
            d = db.update_doodle(did, img, cap if cap is not None else None)
            if not d:
                return {"ok": False, "error": "unknown_doodle"}
            return {"ok": True, "doodle": {"id": d["id"]}, "state": decorate_state(db.get_public_state(role))}

        if ev == "doodle_delete":
            did = int(payload.get("id") or 0)
            if did:
                db.delete_doodle(did)
            return {"ok": True, "state": decorate_state(db.get_public_state(role))}

        if ev == "decision":
            title = str(payload.get("title") or "").strip()[:120]
            if title:
                db.log_event("decision", {"role": role, "title": title}, uid, uname)
                if other_chat:
                    notify(f"🎲 <b>{uname}</b> выбрал(а) план на вечер: <b>{_esc(title)}</b>", None, other_chat)
            return {"ok": True}

        if ev == "avatar_upload":
            target_role = str(payload.get("role") or role)
            if target_role not in ("kirill", "liza"):
                return {"ok": False, "error": "bad_role"}
            data_url = str(payload.get("image") or "")
            if "," not in data_url:
                return {"ok": False, "error": "bad_image"}
            raw = base64.b64decode(data_url.split(",", 1)[1])
            ver = save_avatar_bytes(target_role, raw, db)
            return {"ok": True, "ver": ver, "state": db.get_public_state(role)}

        if ev == "note_update" and role == "kirill":
            note_txt = str(payload.get("text") or "").strip()[:260]
            db.set_kv("admin_note", note_txt)
            return {"ok": True, "state": db.get_public_state(role)}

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
            notify(f"🌠 <b>Новое желание от {uname}!</b>\n\n«{_esc(w['text'])}»\n\n<i>#желание_{w['id']}</i>", kb, admin_id)
            return {"ok": True, "wish": w, "state": db.get_public_state(role)}

        if ev == "wish_reply" and role == "kirill":
            wid = int(payload.get("id") or 0)
            reply_txt = str(payload.get("reply") or "").strip()
            if wid and reply_txt:
                db.reply_wish(wid, reply_txt)
            return {"ok": True, "state": db.get_public_state(role)}

        if ev == "wish_done" and role == "kirill":
            wid = int(payload.get("id") or 0)
            if wid:
                db.set_wish_status(wid, "done")
            return {"ok": True, "state": db.get_public_state(role)}

        if ev == "coupon":
            cid = str(payload.get("id") or "")
            coupon = db.get_coupon(cid)
            if not coupon:
                return {"ok": False, "error": "unknown_coupon"}
            if coupon["status"] == "done":
                return {"ok": True, "coupon": coupon, "state": db.get_public_state(role)}
            new_status = "done" if (role == "kirill" and coupon["status"] == "active") else ("active" if coupon["status"] == "available" else "available")
            updated = db.set_coupon_status(cid, new_status)
            db.log_event("coupon", {"id": cid, "title": coupon["title"], "status": new_status}, uid, uname)
            if new_status == "active" and role == "liza":
                kb = {
                    "inline_keyboard": [[
                        {"text": "✅ Выполнено", "callback_data": f"adm:cdone:{cid}"},
                        {"text": "🔄 Сбросить", "callback_data": f"adm:creset:{cid}"},
                    ]]
                }
                notify(f"🎟️ <b>{uname} активировала купон!</b>\n\n{coupon['icon']} <b>{_esc(coupon['title'])}</b>\n{_esc(coupon['desc'])}", kb, admin_id)
            return {"ok": True, "coupon": updated, "state": db.get_public_state(role)}

        if ev == "date_toggle":
            did = int(payload.get("id") or 0)
            d = db.get_date(did)
            if not d:
                return {"ok": False, "error": "unknown_date"}
            if d["status"] == "done":
                return {"ok": True, "date": d, "state": db.get_public_state(role)}
            new_st = "want" if d["status"] == "idea" else "idea"
            updated = db.set_date_status(did, new_st)
            db.log_event("date_toggle", {"id": did, "title": d["title"], "status": new_st}, uid, uname)
            if new_st == "want" and other_chat:
                kb = {"inline_keyboard": [[{"text": "✅ Сбылось!", "callback_data": f"adm:ddone:{did}"}]]} if role == "liza" else None
                notify(f"🗺️ <b>{uname} хочет план:</b>\n{d['icon']} <b>{_esc(d['title'])}</b>", kb, other_chat)
            return {"ok": True, "date": updated, "state": db.get_public_state(role)}

        if ev == "date_add":
            title = str(payload.get("title") or "").strip()
            descr = str(payload.get("desc") or "").strip()
            cat = str(payload.get("category") or "any").strip()
            if not title:
                return {"ok": False, "error": "empty_date"}
            d = db.add_date(title, descr, icon="•", author=uname, status="want", category=cat)
            if other_chat:
                notify(f"🗺️ <b>{uname} добавил(а) идею:</b> {_esc(d['title'])}", None, other_chat)
            return {"ok": True, "date": d, "state": db.get_public_state(role)}

        if ev == "memory_add":
            title = str(payload.get("title") or "").strip()
            text = str(payload.get("text") or "").strip()
            dlabel = str(payload.get("date_label") or "2027").strip()
            if not title:
                return {"ok": False, "error": "empty_memory"}
            mem = db.add_memory(title, text, date_label=dlabel, icon="•", author=uname)
            if other_chat:
                notify(f"📖 <b>{uname} добавил(а) момент в хронику:</b> {_esc(mem['title'])}", None, other_chat)
            return {"ok": True, "memory": mem, "state": db.get_public_state(role)}

        if ev == "genshin_pull":
            item_id = str(payload.get("id") or "")
            item_name = str(payload.get("name") or "5★ Легендарка")
            pulled = db.record_genshin_pull(item_id, item_name, uid, uname)
            if role == "liza" and db.get_kv("notify_all", "1") == "1":
                notify(f"✦ <b>{uname} выбила 5★:</b> {_esc(item_name)}", None, admin_id)
            return {"ok": True, "genshin_pulled": pulled, "state": db.get_public_state(role)}

        if ev == "french_fav":
            idx = int(payload.get("idx", 0))
            fr = str(payload.get("fr") or "")
            ru = str(payload.get("ru") or "")
            added, favs = db.toggle_french_fav(idx, fr, ru, uid, uname)
            if added and role == "liza" and db.get_kv("notify_all", "1") == "1":
                notify(f"🥐 <b>{uname} сохранила фразу:</b> «{_esc(fr)}» — <i>{_esc(ru)}</i>", None, admin_id)
            return {"ok": True, "added": added, "french_favs": favs, "state": db.get_public_state(role)}

        if ev == "promise":
            idx = int(payload.get("idx", 0))
            lit = bool(payload.get("lit", True))
            text = str(payload.get("text") or "")
            all_lit = bool(payload.get("all_lit", False))
            promises = db.set_promise(idx, lit, text, uid, uname)
            if all_lit and role == "liza" and db.get_kv("notify_all", "1") == "1":
                notify(f"🌟 <b>{uname} зажгла все звёзды обещаний.</b>", None, admin_id)
            return {"ok": True, "promises": promises, "state": db.get_public_state(role)}

        if ev == "pulse":
            total = db.add_hug(1, uid, uname)
            now = time.monotonic()
            if other_chat and db.get_kv("notify_all", "1") == "1" and (now - last_hug_notify["ts"] > 12 or total == 1):
                last_hug_notify["ts"] = now
                notify(f"🤍 <b>{uname}</b> передаёт тебе тепло ({total})", None, other_chat)
            return {"ok": True, "hugs": total}

        if ev == "track_add":
            title = str(payload.get("title") or "").strip()
            artist = str(payload.get("artist") or "").strip()
            audio_url = str(payload.get("audio_url") or "").strip()
            if not title and audio_url:
                title = urllib.parse.unquote(audio_url.split("?")[0].rsplit("/", 1)[-1]).rsplit(".", 1)[0] or "Трек"
            if not title or not audio_url.startswith(("http://", "https://", "vk://")):
                return {"ok": False, "error": "bad_track"}
            tr = db.add_track(
                title=title,
                artist=artist,
                cover_url=str(payload.get("cover_url") or ""),
                source=str(payload.get("source") or "url"),
                audio_url=audio_url,
                duration=int(payload.get("duration") or 0),
                is_full=bool(payload.get("is_full", False)),
                added_by=uname,
            )
            # Фоново кэшируем файл, чтобы скачивание и воспроизведение работали мгновенно
            threading.Thread(target=lambda: _safe_cache(ensure_track_file, tr), daemon=True).start()
            if other_chat:
                who_lbl = f"{artist} — {title}" if artist else title
                notify(f"🎵 <b>{uname}</b> добавил(а) трек в плейлист: <b>{_esc(who_lbl)}</b>", None, other_chat)
            return {"ok": True, "track": tr, "state": decorate_state(db.get_public_state(role))}

        if ev == "track_delete":
            tid = int(payload.get("id") or 0)
            tr = db.get_track(tid) if tid else None
            if tr:
                if tr.get("local_file"):
                    (MUSIC_DIR / tr["local_file"]).unlink(missing_ok=True)
                db.delete_track(tid)
            return {"ok": True, "state": decorate_state(db.get_public_state(role))}

        if ev == "track_send_tg":
            tid = int(payload.get("id") or 0)
            tr = db.get_track(tid) if tid else None
            if not tr:
                return {"ok": False, "error": "unknown_track"}
            target_chat = uid or (admin_id if role == "kirill" else (int(db.get_kv("liza_id", "0")) if db.get_kv("liza_id", "").isdigit() else None))
            if not target_chat or not on_send_audio:
                return {"ok": False, "error": "no_chat"}
            fpath = ensure_track_file(tr)
            on_send_audio(int(target_chat), fpath, tr["title"], tr["artist"])
            return {"ok": True}

        if ev == "track_send_direct_tg":
            audio_url = str(payload.get("audio_url") or "").strip()
            title = str(payload.get("title") or "Трек").strip()[:120]
            artist = str(payload.get("artist") or "").strip()[:100]
            if not audio_url.startswith(("http://", "https://", "vk://")):
                return {"ok": False, "error": "bad_track"}
            target_chat = uid or (admin_id if role == "kirill" else (int(db.get_kv("liza_id", "0")) if db.get_kv("liza_id", "").isdigit() else None))
            if not target_chat or not on_send_audio:
                return {"ok": False, "error": "no_chat"}
            h = hashlib.sha1(audio_url.encode("utf-8")).hexdigest()[:12]
            ext = ".m4a" if ".m4a" in audio_url.lower() else ".mp3"
            dest = MUSIC_DIR / f"direct_{h}{ext}"
            if not (dest.is_file() and dest.stat().st_size > 2048):
                dest = music_api.download_audio_to_file(audio_url, dest, vk_cfg=vk_settings)
            on_send_audio(int(target_chat), dest, title, artist)
            return {"ok": True}

        if ev == "ai_clear":
            db.clear_ai_messages(role)
            return {"ok": True, "state": decorate_state(db.get_public_state(role))}

        return {"ok": False, "error": "unknown_event"}

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):
            return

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

        def _send_audio_file(self, fpath: Path, is_dl: bool = False, artist: str = "", title: str = ""):
            size = fpath.stat().st_size
            mime = "audio/mp4" if fpath.suffix.lower() == ".m4a" else "audio/mpeg"
            rng = self.headers.get("Range") or ""
            start, end = 0, size - 1
            status = 200
            if rng.startswith("bytes=") and not is_dl:
                try:
                    spec = rng[6:].split(",", 1)[0].strip()
                    s_str, e_str = spec.split("-", 1)
                    if s_str:
                        start = int(s_str)
                        end = int(e_str) if e_str else min(size - 1, start + 393216 - 1)
                    else:
                        suffix = int(e_str)
                        start = max(0, size - suffix)
                        end = size - 1
                    start = max(0, min(start, size - 1))
                    end = max(start, min(end, size - 1))
                    status = 206
                except Exception:
                    start, end, status = 0, size - 1, 200

            length = end - start + 1
            self.send_response(status)
            self._cors()
            self.send_header("Content-Type", mime)
            self.send_header("Accept-Ranges", "bytes")
            if status == 206:
                self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            if is_dl:
                fname = music_api.safe_filename(artist, title, fpath.suffix.lower() or ".mp3")
                utf8_name = urllib.parse.quote(fname)
                self.send_header("Content-Disposition", f"attachment; filename=\"track{fpath.suffix or '.mp3'}\"; filename*=UTF-8''{utf8_name}")
            self.send_header("Content-Length", str(length))
            self.end_headers()
            with fpath.open("rb") as fp:
                fp.seek(start)
                rem = length
                while rem > 0:
                    chunk = fp.read(min(32768, rem))
                    if not chunk:
                        break
                    try:
                        self.wfile.write(chunk)
                        self.wfile.flush()
                    except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                        break
                    rem -= len(chunk)

        def _redirect(self, target_url: str):
            self.send_response(302)
            self._cors()
            self.send_header("Location", target_url)
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", "0")
            self.end_headers()

        def do_OPTIONS(self):
            self.send_response(204)
            self._cors()
            self.end_headers()

        def do_GET(self):
            parsed = urllib.parse.urlsplit(self.path)
            qs = urllib.parse.parse_qs(parsed.query)
            req_key = self.headers.get("X-Api-Key") or (qs.get("k", [""])[0])
            init_data = self.headers.get("X-Telegram-Init-Data") or (qs.get("init_data", [""])[0])
            role_hint = (qs.get("as", [""])[0])

            if parsed.path == "/api/health":
                self._send_json({"ok": True})
                return

            if parsed.path in ("/api/avatar/kirill", "/api/avatar/liza"):
                role_name = parsed.path.rsplit("/", 1)[-1]
                ok, _, _ = check_auth(req_key, init_data, role_hint)
                if not ok:
                    self._send_json({"ok": False, "error": "access_denied"}, 403)
                    return
                f = AVATARS_DIR / f"{role_name}.jpg"
                if not f.is_file():
                    self._send_json({"ok": False, "error": "no_avatar"}, 404)
                    return
                data = f.read_bytes()
                self.send_response(200)
                self._cors()
                self.send_header("Content-Type", "image/jpeg")
                self.send_header("Cache-Control", "public, max-age=3600")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
                return

            if parsed.path == "/api/state":
                ok, _, role = check_auth(req_key, init_data, role_hint)
                if not ok:
                    self._send_json({"ok": False, "error": "access_denied"}, 403)
                    return
                day_key = (qs.get("day", [""])[0]) or None
                self._send_json({"ok": True, "role": role, "state": decorate_state(db.get_public_state(role, day_key))})
                return

            if parsed.path == "/api/music/search":
                ok, _, _ = check_auth(req_key, init_data, role_hint)
                if not ok:
                    self._send_json({"ok": False, "error": "access_denied"}, 403)
                    return
                q = (qs.get("q", [""])[0]).strip()
                src = (qs.get("src", ["all"])[0]).strip() or "all"
                try:
                    items = music_api.search_music(q, src=src, vk_cfg=vk_settings)
                    self._send_json({"ok": True, "items": items})
                except Exception as e:
                    self._send_json({"ok": False, "error": str(e)}, 500)
                return

            if parsed.path == "/api/music/recommendations":
                ok, _, _ = check_auth(req_key, init_data, role_hint)
                if not ok:
                    self._send_json({"ok": False, "error": "access_denied"}, 403)
                    return
                track_id = (qs.get("track_id", [""])[0]).strip()
                q = (qs.get("q", [""])[0]).strip()
                try:
                    items = music_api.get_vk_recommendations(vk_settings, track_id=track_id, query=q, limit=12)
                    self._send_json({"ok": True, "items": items})
                except Exception as e:
                    self._send_json({"ok": False, "error": str(e)}, 500)
                return

            if parsed.path == "/api/music/lyrics":
                ok, _, _ = check_auth(req_key, init_data, role_hint)
                if not ok:
                    self._send_json({"ok": False, "error": "access_denied"}, 403)
                    return
                artist = (qs.get("artist", [""])[0]).strip()
                title = (qs.get("title", [""])[0]).strip()
                dur_s = (qs.get("duration", ["0"])[0]).strip()
                dur = int(dur_s) if dur_s.isdigit() else 0
                try:
                    res = music_api.fetch_lyrics(artist, title, duration=dur)
                    self._send_json({"ok": True, **res})
                except Exception as e:
                    self._send_json({"ok": False, "error": str(e)}, 500)
                return

            if parsed.path == "/api/music/direct-download":
                ok, _, _ = check_auth(req_key, init_data, role_hint)
                if not ok:
                    self._send_json({"ok": False, "error": "access_denied"}, 403)
                    return
                audio_url = (qs.get("url", [""])[0]).strip()
                artist = (qs.get("artist", [""])[0]).strip()
                title = (qs.get("title", ["Трек"])[0]).strip() or "Трек"
                if not audio_url.startswith(("http://", "https://", "vk://")):
                    self._send_json({"ok": False, "error": "bad_url"}, 400)
                    return
                try:
                    h = hashlib.sha1(audio_url.encode("utf-8")).hexdigest()[:12]
                    ext = ".m4a" if ".m4a" in audio_url.lower() else ".mp3"
                    dest = MUSIC_DIR / f"direct_{h}{ext}"
                    if not (dest.is_file() and dest.stat().st_size > 2048):
                        dest = music_api.download_audio_to_file(audio_url, dest, vk_cfg=vk_settings)
                except Exception as e:
                    self._send_json({"ok": False, "error": str(e)}, 502)
                    return
                self._send_audio_file(dest, is_dl=True, artist=artist, title=title)
                return

            if parsed.path.startswith("/api/music/vk-preview/"):
                ok, _, _ = check_auth(req_key, init_data, role_hint)
                if not ok:
                    self._send_json({"ok": False, "error": "access_denied"}, 403)
                    return
                vk_id = parsed.path.rsplit("/", 1)[-1]
                is_dl = (qs.get("dl", [""])[0] == "1")
                force_proxy = (qs.get("proxy", [""])[0] == "1")
                artist = (qs.get("artist", [""])[0]).strip()
                title = (qs.get("title", ["Трек"])[0]).strip()
                if not is_dl and not force_proxy:
                    try:
                        direct_url, _ = music_api.resolve_vk_audio_url(vk_id, vk_settings)
                        if direct_url.startswith(("http://", "https://")) and ".m3u8" not in direct_url.lower():
                            self._redirect(direct_url)
                            return
                    except Exception:
                        pass
                try:
                    dest = MUSIC_DIR / f"vkprev_{vk_id}.mp3"
                    if not (dest.is_file() and dest.stat().st_size > 2048):
                        dest = music_api.download_audio_to_file(f"vk://{vk_id}", dest, vk_cfg=vk_settings)
                except Exception as e:
                    self._send_json({"ok": False, "error": str(e)}, 502)
                    return
                self._send_audio_file(dest, is_dl=is_dl, artist=artist, title=title)
                return

            if parsed.path.startswith(("/api/music/stream/", "/api/music/download/")):
                ok, _, _ = check_auth(req_key, init_data, role_hint)
                if not ok:
                    self._send_json({"ok": False, "error": "access_denied"}, 403)
                    return
                is_dl = parsed.path.startswith("/api/music/download/")
                force_proxy = (qs.get("proxy", [""])[0] == "1")
                tid_str = parsed.path.rsplit("/", 1)[-1]
                tr = db.get_track(int(tid_str)) if tid_str.isdigit() else None
                if not tr:
                    self._send_json({"ok": False, "error": "unknown_track"}, 404)
                    return
                # Для потокового воспроизведения отдаём мгновенный 302-редирект на быстрый CDN (минуя узкий SSH-туннель)
                if not is_dl and not force_proxy:
                    aurl = tr.get("audio_url") or ""
                    if aurl.startswith("vk://"):
                        try:
                            direct_url, _ = music_api.resolve_vk_audio_url(aurl[5:], vk_settings)
                            if direct_url.startswith(("http://", "https://")) and ".m3u8" not in direct_url.lower():
                                self._redirect(direct_url)
                                return
                        except Exception:
                            pass
                    elif aurl.startswith(("http://", "https://")) and ".m3u8" not in aurl.lower():
                        self._redirect(aurl)
                        return
                try:
                    fpath = ensure_track_file(tr)
                except Exception as e:
                    self._send_json({"ok": False, "error": str(e)}, 502)
                    return
                self._send_audio_file(fpath, is_dl=is_dl, artist=tr["artist"], title=tr["title"])
                return

            # Локальная отдача статики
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
            if parsed.path not in ("/api/event", "/api/translate", "/api/ai/chat"):
                self._send_json({"ok": False, "error": "not_found"}, 404)
                return
            try:
                length = min(int(self.headers.get("Content-Length", "0")), 262144)
                raw = self.rfile.read(length) if length > 0 else b"{}"
                body = json.loads(raw.decode("utf-8") or "{}")
            except Exception:
                self._send_json({"ok": False, "error": "bad_json"}, 400)
                return

            qs = urllib.parse.parse_qs(parsed.query)
            req_key = self.headers.get("X-Api-Key") or body.get("key") or (qs.get("k", [""])[0])
            init_data = self.headers.get("X-Telegram-Init-Data") or body.get("init_data") or ""
            role_hint = str(body.get("role") or (qs.get("as", [""])[0]))
            ok, tg_user, role = check_auth(req_key, init_data, role_hint)
            if not ok:
                self._send_json({"ok": False, "error": "access_denied"}, 403)
                return

            if parsed.path == "/api/translate":
                try:
                    res = music_api.translate_text(
                        str(body.get("text") or ""),
                        direction=str(body.get("direction") or ""),
                        source=str(body.get("source") or ""),
                        target=str(body.get("target") or ""),
                    )
                    self._send_json({"ok": True, **res})
                except Exception as e:
                    self._send_json({"ok": False, "error": str(e)}, 400)
                return

            if parsed.path == "/api/ai/chat":
                prompt = str(body.get("prompt") or "").strip()
                mode = str(body.get("mode") or "chat").strip()
                if not prompt:
                    self._send_json({"ok": False, "error": "empty_prompt"}, 400)
                    return
                if not ai_settings.get("api_key"):
                    self._send_json({"ok": False, "error": "ai_not_configured"}, 503)
                    return
                try:
                    hist = db.list_ai_messages(role, limit=12)
                    reply = music_api.ask_ai(ai_settings, mode, hist, prompt, user_role=role)
                    db.add_ai_message(role, mode, "user", prompt)
                    db.add_ai_message(role, mode, "assistant", reply)
                    self._send_json({"ok": True, "reply": reply, "messages": db.list_ai_messages(role, limit=24)})
                except Exception as e:
                    self._send_json({"ok": False, "error": str(e)}, 502)
                return

            try:
                res = process_event(body, tg_user, role)
                self._send_json(res, 200 if res.get("ok") else 400)
            except Exception as e:
                self._send_json({"ok": False, "error": str(e)}, 500)

    return Handler


def _safe_cache(fn, tr):
    try:
        fn(tr)
    except Exception:
        pass


def _esc(s: str) -> str:
    return str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def start_api_server(port: int, db: LoveDB, api_key: str, bot_token: str, admin_id: int,
                     on_notify: Callable, allowed_ids: set[int] | None = None,
                     allowed_usernames: set[str] | None = None,
                     ai_cfg: dict | None = None,
                     on_send_audio: Callable | None = None,
                     vk_cfg: dict | None = None) -> ThreadingHTTPServer:
    handler = make_handler(
        db, api_key, bot_token, admin_id, on_notify,
        allowed_ids, allowed_usernames, ai_cfg=ai_cfg, on_send_audio=on_send_audio, vk_cfg=vk_cfg,
    )
    srv = ThreadingHTTPServer(("127.0.0.1", port), handler)
    t = threading.Thread(target=srv.serve_forever, daemon=True, name="love-api")
    t.start()
    return srv
