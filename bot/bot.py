"""
Telegram-бот «Админ нашей любви» для открытки Лизы.

Возможности:
  • Для Лизы (и любых гостей): без лишнего приветственного текста — сразу чистая карточка
    «для тебя 🤍» с кнопкой «открыть», запускающей мини-апп внутри Telegram.
  • Для Кирилла (ADMIN_ID): полноценная админ-панель любви прямо в Telegram:
      — просмотр и ответы на желания Лизы (ответ появляется у неё внутри открытки!);
      — управление купонами (выполнено / сбросить / добавить новый купон прямо из бота);
      — живая записка, которая появляется на карточке Лизы;
      — статистика и полная лента действий (визиты, Геншин 5★, любимый французский, тепло);
      — выдача чистой карточки «для тебя 🤍» для пересылки;
      — мгновенные уведомления в ЛС о каждом желании и действии Лизы.
  • Встроенная БД SQLite (bot/love.db) + HTTP API + автоматический HTTPS-туннель (localhost.run).
"""
from __future__ import annotations

import json
import secrets
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

from db import LoveDB
from server import start_api_server
from tunnel import SSHTunnel


# ---------------------------------------------------------------- config ----

def load_env(path: Path) -> dict:
    """Простой парсер .env: KEY=VALUE, комментарии через #."""
    env = {}
    if not path.exists():
        return env
    for raw in path.read_text(encoding="utf-8-sig").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        env[key.strip()] = value.strip().strip('"').strip("'")
    return env


@dataclass
class Config:
    token: str
    app_url: str                      # https-адрес сайта (GitHub Pages)
    app_link: str                     # https://t.me/<бот>/<app> или app_url
    admin_id: int = 0                 # Telegram ID Кирилла (админа)
    api_port: int = 8765
    api_key: str = ""
    public_api_url: str = ""          # если задан вручную — туннель не нужен
    auto_tunnel: bool = True
    default_text: str = "для тебя 🤍"
    button_text: str = "открыть"
    allowed_ids: set = field(default_factory=set)

    @classmethod
    def from_env(cls, env: dict) -> "Config":
        token = env.get("BOT_TOKEN", "")
        app_url = env.get("APP_URL", "")
        if not token or ":" not in token:
            raise SystemExit("❌ В .env не указан BOT_TOKEN (его выдаёт @BotFather).")
        if not app_url.startswith("https://"):
            raise SystemExit("❌ APP_URL должен начинаться с https:// (ссылка на выложенный сайт).")
        ids = {int(x) for x in env.get("ALLOWED_USER_IDS", "").replace(" ", "").split(",") if x.isdigit()}
        admin_raw = env.get("ADMIN_ID", "").strip()
        return cls(
            token=token,
            app_url=app_url,
            app_link=env.get("APP_LINK") or app_url,
            admin_id=int(admin_raw) if admin_raw.isdigit() else 0,
            api_port=int(env.get("API_PORT") or 8765),
            api_key=env.get("API_KEY", "").strip(),
            public_api_url=env.get("PUBLIC_API_URL", "").strip().rstrip("/"),
            auto_tunnel=(env.get("AUTO_TUNNEL", "1").strip() != "0"),
            default_text=env.get("DEFAULT_TEXT") or cls.default_text,
            button_text=env.get("BUTTON_TEXT") or cls.button_text,
            allowed_ids=ids,
        )

    def is_allowed(self, user_id: int) -> bool:
        return not self.allowed_ids or user_id in self.allowed_ids

    def is_admin(self, user_id: int | None) -> bool:
        return bool(self.admin_id and user_id and int(user_id) == self.admin_id)


def build_live_app_url(base_url: str, api_url: str = "", api_key: str = "") -> str:
    """Добавляет параметры ?api=...&k=... к адресу мини-аппа, чтобы он сразу знал живой бэкенд."""
    if not api_url:
        return base_url
    parts = urllib.parse.urlsplit(base_url)
    qs = dict(urllib.parse.parse_qsl(parts.query))
    qs["api"] = api_url.rstrip("/")
    if api_key:
        qs["k"] = api_key
    return urllib.parse.urlunsplit((parts.scheme, parts.netloc, parts.path, urllib.parse.urlencode(qs), parts.fragment))


def esc(s: str) -> str:
    return str(s or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


# -------------------------------------------------------------- messages ----

def build_inline_results(query: str, cfg: Config, live_link: str | None = None) -> list:
    """Карточка для inline-режима (@бот в чате с Лизой)."""
    text = (query or "").strip() or cfg.default_text
    return [{
        "type": "article",
        "id": "gift",
        "title": "💌 Отправить открытку",
        "description": f"Текст: {text}",
        "input_message_content": {"message_text": text},
        "reply_markup": {"inline_keyboard": [[{"text": cfg.button_text, "url": live_link or cfg.app_link}]]},
    }]


def build_gift_card(cfg: Config, live_link: str | None = None, as_web_app: bool = False) -> dict:
    """Чистая карточка «для тебя 🤍» без лишнего текста."""
    btn = (
        {"text": cfg.button_text, "web_app": {"url": live_link or cfg.app_url}}
        if as_web_app
        else {"text": cfg.button_text, "url": live_link or cfg.app_link}
    )
    return {
        "text": cfg.default_text,
        "reply_markup": {"inline_keyboard": [[btn]]},
    }


def build_start_message(cfg: Config, bot_username: str, live_url: str | None = None) -> dict:
    """Для Лизы и гостей: никакого громоздкого приветствия — только чистая карточка."""
    return build_gift_card(cfg, live_link=live_url or cfg.app_url, as_web_app=True)


def build_admin_home(db: LoveDB, live_url: str, tunnel_ok: bool) -> dict:
    """Главная панель «Админ нашей любви» для Кирилла."""
    st = db.get_stats()
    notify_on = db.get_kv("notify_all", "1") == "1"
    note = st["admin_note"]
    lm = st.get("last_mood")
    mood_line = f"🎭 Настроение Лизы: <b>{esc(lm['mood_label'])}</b>" + (f" ({lm['created_at'][5:16]})" if lm else "") if lm else "🎭 Настроение: пока не отмечала"
    lines = [
        "❤️ <b>Админ нашей любви</b>",
        "",
        mood_line,
        f"🌠 Желаний: <b>{st['wishes_total']}</b>" + (f" (новых: <b>{st['wishes_new']}</b>)" if st["wishes_new"] else ""),
        f"🎟️ Купонов ждут: <b>{st['coupons_active']}</b> · выполнено: {st['coupons_done']}",
        f"🗺️ Свиданий в плане: <b>{st['dates_want']}</b> · сбылось: {st['dates_done']}",
        f"📖 Моментов в истории: <b>{st['memories_total']}</b>",
        f"✦ Геншин 5★: <b>{st['genshin_unique']}/6</b> · 🥐 Франц.: <b>{st['french_favs']}</b> · 🤍 Тепла: <b>{st['hugs']}</b>",
        f"📅 Дата начала: <code>{esc(st['start_date']) if st['start_date'] else 'не задана'}</code>",
        f"🔗 Связь с мини-аппом: {'🟢 онлайн' if tunnel_ok else '🟡 локально'}",
    ]
    if note:
        lines.append(f"\n💌 Записка на экране Лизы:\n<i>«{esc(note)}»</i>")
    kb = [
        [
            {"text": f"🌠 Желания ({st['wishes_total']})", "callback_data": "adm:wishes"},
            {"text": f"🎟️ Купоны ({st['coupons_active']})", "callback_data": "adm:coupons"},
        ],
        [
            {"text": f"🗺️ Свидания ({st['dates_want']})", "callback_data": "adm:dates"},
            {"text": f"📖 История ({st['memories_total']})", "callback_data": "adm:memories"},
        ],
        [
            {"text": "💌 Записка Лизе", "callback_data": "adm:note"},
            {"text": "📅 Дата начала", "callback_data": "adm:startdate"},
        ],
        [
            {"text": "📜 Лента действий", "callback_data": "adm:events"},
            {"text": "🎁 Карточка Лизе", "callback_data": "adm:card"},
        ],
        [
            {"text": "🚀 Открыть наш мир", "web_app": {"url": live_url}},
            {"text": f"🔔 {'ВСЕ' if notify_on else 'ВАЖНОЕ'}", "callback_data": "adm:toggle_notify"},
            {"text": "🔄", "callback_data": "adm:home"},
        ],
    ]
    return {"text": "\n".join(lines), "parse_mode": "HTML", "reply_markup": {"inline_keyboard": kb}}


def build_wishes_view(db: LoveDB) -> dict:
    wishes = db.list_wishes(limit=10)
    if not wishes:
        text = "🌠 <b>Желания Лизы</b>\n\nПока пусто — как только Лиза загадает желание в открытке, оно сразу прилетит тебе сюда и сохранится в БД."
        kb = [[{"text": "← Назад", "callback_data": "adm:home"}]]
        return {"text": text, "parse_mode": "HTML", "reply_markup": {"inline_keyboard": kb}}

    lines = ["🌠 <b>Желания Лизы</b> (последние 10):", ""]
    kb = []
    for w in wishes:
        mark = "✅" if w["status"] == "done" else "🆕"
        lines.append(f"{mark} <b>#{w['id']}</b> ({w['created_at'][5:16]}): «{esc(w['text'])}»")
        if w["admin_reply"]:
            lines.append(f"   ↳ <i>Твой ответ: {esc(w['admin_reply'])}</i>")
        row = [{"text": f"💬 Ответить #{w['id']}", "callback_data": f"adm:reply:{w['id']}"}]
        if w["status"] != "done":
            row.append({"text": f"✅ Исполнено #{w['id']}", "callback_data": f"adm:wdone:{w['id']}"})
        kb.append(row)
    kb.append([{"text": "← Назад", "callback_data": "adm:home"}])
    return {"text": "\n".join(lines), "parse_mode": "HTML", "reply_markup": {"inline_keyboard": kb}}


def build_coupons_view(db: LoveDB) -> dict:
    coupons = db.list_coupons()
    status_label = {"available": "⚪ свободен", "active": "🔥 ждёт тебя!", "done": "✅ выполнен"}
    lines = ["🎟️ <b>Купоны Лизы</b>", ""]
    kb = []
    for c in coupons:
        lines.append(f"{c['icon']} <b>{esc(c['title'])}</b> — {status_label.get(c['status'], c['status'])}")
        row = []
        if c["status"] == "active":
            row.append({"text": f"✅ Выполнено: {c['icon']}", "callback_data": f"adm:cdone:{c['id']}"})
            row.append({"text": f"🔄 Сбросить: {c['icon']}", "callback_data": f"adm:creset:{c['id']}"})
        elif c["status"] == "done":
            row.append({"text": f"🔄 Подарить снова: {c['icon']}", "callback_data": f"adm:creset:{c['id']}"})
        if c["is_custom"]:
            row.append({"text": "🗑", "callback_data": f"adm:cdel:{c['id']}"})
        if row:
            kb.append(row)
    kb.append([{"text": "➕ Добавить новый купон", "callback_data": "adm:cadd"}])
    kb.append([{"text": "← Назад", "callback_data": "adm:home"}])
    return {"text": "\n".join(lines), "parse_mode": "HTML", "reply_markup": {"inline_keyboard": kb}}


def build_dates_view(db: LoveDB) -> dict:
    dates = db.list_dates()
    st_lbl = {"want": "🔥 хочет скоро!", "idea": "⚪ идея", "done": "✅ сбылось"}
    lines = ["🗺️ <b>Копилка свиданий</b>", ""]
    kb = []
    for d in dates[:12]:
        lines.append(f"{d['icon']} <b>{esc(d['title'])}</b> — {st_lbl.get(d['status'], d['status'])}")
        row = []
        if d["status"] != "done":
            row.append({"text": f"✅ Сбылось: {d['title'][:18]}", "callback_data": f"adm:ddone:{d['id']}"})
        else:
            row.append({"text": f"🔄 Повторить: {d['title'][:16]}", "callback_data": f"adm:dreset:{d['id']}"})
        row.append({"text": "🗑", "callback_data": f"adm:ddel:{d['id']}"})
        kb.append(row)
    kb.append([{"text": "➕ Добавить идею свидания", "callback_data": "adm:dadd"}])
    kb.append([{"text": "← Назад", "callback_data": "adm:home"}])
    return {"text": "\n".join(lines), "parse_mode": "HTML", "reply_markup": {"inline_keyboard": kb}}


def build_memories_view(db: LoveDB) -> dict:
    mems = db.list_memories(limit=10)
    lines = ["📖 <b>Наша история и моменты 2026</b>", ""]
    kb = []
    for m in mems:
        lines.append(f"{m['icon']} <b>[{esc(m['date_label'])}] {esc(m['title'])}</b>")
        if m["text"]:
            lines.append(f"   <i>{esc(m['text'][:110])}</i>")
        kb.append([{"text": f"🗑 Удалить «{m['title'][:20]}»", "callback_data": f"adm:mdel:{m['id']}"}])
    kb.append([{"text": "➕ Добавить момент в историю", "callback_data": "adm:madd"}])
    kb.append([{"text": "← Назад", "callback_data": "adm:home"}])
    return {"text": "\n".join(lines), "parse_mode": "HTML", "reply_markup": {"inline_keyboard": kb}}


def build_events_view(db: LoveDB) -> dict:
    events = db.list_events(limit=15)
    if not events:
        text = "📜 <b>Лента действий Лизы</b>\n\nПока событий нет."
    else:
        lines = ["📜 <b>Лента действий Лизы</b> (последние 15):", ""]
        for e in events:
            ts = e["created_at"][5:16]
            pl = e["payload"]
            et = e["event_type"]
            if et == "wish":
                desc = f"🌠 Желание: «{esc(pl.get('text', ''))}»"
            elif et == "mood":
                desc = f"🎭 Настроение: {esc(pl.get('label', ''))}" + (f" ({esc(pl.get('note', ''))})" if pl.get("note") else "")
            elif et == "coupon":
                desc = f"🎟️ Купон «{esc(pl.get('title', ''))}» → {pl.get('status', '')}"
            elif et in ("date_add", "date_toggle"):
                desc = f"🗺️ Свидание: «{esc(pl.get('title', ''))}»"
            elif et == "memory_add":
                desc = f"📖 Момент: «{esc(pl.get('title', ''))}»"
            elif et == "genshin_pull":
                desc = f"✦ Геншин 5★: {esc(pl.get('name', ''))}"
            elif et == "french_fav":
                desc = f"🥐 Французский ♥: «{esc(pl.get('fr', ''))}»"
            elif et == "promise":
                desc = f"🌟 Зажгла обещание: «{esc(pl.get('text', ''))[:45]}»"
            elif et == "pulse":
                desc = f"❤️ Передала тепло (всего: {pl.get('total', '')})"
            elif et == "visit":
                desc = "✨ Открыла наш мир"
            else:
                desc = f"• {esc(et)}"
            lines.append(f"<code>{ts}</code> {desc}")
        text = "\n".join(lines)
    kb = [[{"text": "🔄 Обновить", "callback_data": "adm:events"}, {"text": "← Назад", "callback_data": "adm:home"}]]
    return {"text": text, "parse_mode": "HTML", "reply_markup": {"inline_keyboard": kb}}


# ------------------------------------------------------------------- api ----

class TelegramAPI:
    def __init__(self, token: str):
        self.base = f"https://api.telegram.org/bot{token}/"
        self.curl = shutil.which("curl.exe") or shutil.which("curl")

    def _post_curl(self, url: str, body: bytes, timeout: float) -> dict:
        proc = subprocess.run(
            [self.curl, "-sS", "-m", str(int(max(1, timeout))),
             "-H", "Content-Type: application/json", "--data-binary", "@-", url],
            input=body,
            capture_output=True,
            timeout=timeout + 5,
        )
        if proc.returncode != 0:
            err = proc.stderr.decode("utf-8", "replace").strip() or f"curl exit {proc.returncode}"
            raise OSError(err)
        return json.loads(proc.stdout.decode("utf-8") or "{}")

    def _post_urllib(self, url: str, body: bytes, timeout: float) -> dict:
        req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.load(resp)
        except urllib.error.HTTPError as e:
            return json.loads(e.read().decode("utf-8") or "{}")

    def call(self, method: str, *, _timeout: float = 12, _retries: int = 4, **params):
        url = self.base + method
        body = json.dumps(params).encode("utf-8")
        for attempt in range(_retries):
            try:
                data = self._post_curl(url, body, _timeout) if self.curl else self._post_urllib(url, body, _timeout)
                break
            except (OSError, subprocess.TimeoutExpired):
                if attempt == _retries - 1:
                    raise
                time.sleep(1.0 * (attempt + 1))
        if not data.get("ok"):
            raise RuntimeError(f"{method}: {data.get('description', 'unknown error')}")
        return data["result"]


def apply_main_app_link(cfg: Config, me: dict) -> bool:
    """Если в @BotFather включён Main Mini App и APP_LINK не задан вручную, переключаемся на t.me-ссылку."""
    if cfg.app_link == cfg.app_url and me.get("has_main_web_app") and me.get("username"):
        cfg.app_link = f"https://t.me/{me['username']}?startapp=liza"
        return True
    return False


# -------------------------------------------------------------- bot app ----

class LoveAdminBot:
    def __init__(self, api: TelegramAPI, cfg: Config, db: LoveDB):
        self.api = api
        self.cfg = cfg
        self.db = db
        self.me: dict = {}
        self.api_url: str = cfg.public_api_url
        # Состояние ввода для админа (ответ на желание / записка / новый купон)
        self.pending: dict[int, dict] = {}

    def live_app_url(self) -> str:
        return build_live_app_url(self.cfg.app_url, self.api_url, self.cfg.api_key)

    def live_card_link(self) -> str:
        # Для кнопок-ссылок (пересылка / inline) добавляем ?api=... если это не t.me-ссылка
        if "t.me/" in self.cfg.app_link:
            return self.cfg.app_link
        return self.live_app_url()

    def notify_admin(self, html_text: str, reply_markup: dict | None = None) -> None:
        if not self.cfg.admin_id:
            return
        params = {"chat_id": self.cfg.admin_id, "text": html_text, "parse_mode": "HTML"}
        if reply_markup:
            params["reply_markup"] = reply_markup
        try:
            self.api.call("sendMessage", _timeout=12, _retries=3, **params)
        except Exception as e:
            print(f"⚠️  Уведомление админу не доставлено: {e}")

    def sync_menu_button(self) -> None:
        try:
            self.api.call(
                "setChatMenuButton",
                menu_button={"type": "web_app", "text": "для тебя", "web_app": {"url": self.live_app_url()}},
            )
        except Exception as e:
            print(f"⚠️  setChatMenuButton: {e}")

    def on_tunnel_url(self, new_url: str) -> None:
        self.api_url = new_url
        self.db.set_kv("last_tunnel_url", new_url)
        print(f"🌐 HTTPS API онлайн: {new_url}")
        self.sync_menu_button()

    def _edit_or_send(self, chat_id: int, msg_id: int | None, payload: dict) -> None:
        if msg_id:
            try:
                self.api.call("editMessageText", chat_id=chat_id, message_id=msg_id, **payload)
                return
            except Exception:
                pass
        self.api.call("sendMessage", chat_id=chat_id, **payload)

    def handle_callback(self, cb: dict) -> None:
        uid = cb["from"]["id"]
        data = cb.get("data") or ""
        msg = cb.get("message") or {}
        chat_id = msg.get("chat", {}).get("id")
        msg_id = msg.get("message_id")

        if not self.cfg.is_admin(uid):
            self.api.call("answerCallbackQuery", callback_query_id=cb["id"], text="Только для админа ❤️")
            return

        self.api.call("answerCallbackQuery", callback_query_id=cb["id"])
        parts = data.split(":")
        action = parts[1] if len(parts) > 1 else "home"

        if action == "home":
            self.pending.pop(uid, None)
            self._edit_or_send(chat_id, msg_id, build_admin_home(self.db, self.live_app_url(), bool(self.api_url)))

        elif action == "wishes":
            self._edit_or_send(chat_id, msg_id, build_wishes_view(self.db))

        elif action == "wdone" and len(parts) > 2:
            wid = int(parts[2])
            w = self.db.set_wish_status(wid, "done")
            if w:
                self.api.call("sendMessage", chat_id=chat_id, text=f"✅ Желание #{wid} отмечено как исполненное!")
            self._edit_or_send(chat_id, msg_id, build_wishes_view(self.db))

        elif action == "reply" and len(parts) > 2:
            wid = int(parts[2])
            w = self.db.get_wish(wid)
            if not w:
                return
            self.pending[uid] = {"mode": "reply_wish", "wish_id": wid}
            self.api.call(
                "sendMessage",
                chat_id=chat_id,
                text=(
                    f"💬 Напиши ответ на желание #{wid}:\n<i>«{esc(w['text'])}»</i>\n\n"
                    "Ответ сохранится в БД и появится у Лизы прямо в карточке желаний (или отправь /cancel)."
                ),
                parse_mode="HTML",
            )

        elif action == "coupons":
            self._edit_or_send(chat_id, msg_id, build_coupons_view(self.db))

        elif action == "cdone" and len(parts) > 2:
            self.db.set_coupon_status(parts[2], "done")
            self._edit_or_send(chat_id, msg_id, build_coupons_view(self.db))

        elif action == "creset" and len(parts) > 2:
            self.db.set_coupon_status(parts[2], "available")
            self._edit_or_send(chat_id, msg_id, build_coupons_view(self.db))

        elif action == "cdel" and len(parts) > 2:
            self.db.delete_coupon(parts[2])
            self._edit_or_send(chat_id, msg_id, build_coupons_view(self.db))

        elif action == "cadd":
            self.pending[uid] = {"mode": "add_coupon"}
            self.api.call(
                "sendMessage",
                chat_id=chat_id,
                text=(
                    "➕ Напиши новый купон в формате:\n"
                    "<code>Массаж плеч | В любой вечер без ограничений</code>\n\n"
                    "(или просто название — описание необязательно; /cancel для отмены)."
                ),
                parse_mode="HTML",
            )

        elif action == "note":
            self.pending[uid] = {"mode": "set_note"}
            cur = self.db.get_kv("admin_note", "")
            extra = f"\n\nСейчас стоит:\n<i>«{esc(cur)}»</i>" if cur else ""
            self.api.call(
                "sendMessage",
                chat_id=chat_id,
                text=(
                    "💌 Напиши тёплую записку — она появится на карточке у Лизы.\n"
                    "Чтобы убрать записку, отправь <code>-</code> (или /cancel)." + extra
                ),
                parse_mode="HTML",
            )

        elif action == "dates":
            self._edit_or_send(chat_id, msg_id, build_dates_view(self.db))

        elif action == "ddone" and len(parts) > 2:
            self.db.set_date_status(int(parts[2]), "done")
            self._edit_or_send(chat_id, msg_id, build_dates_view(self.db))

        elif action == "dreset" and len(parts) > 2:
            self.db.set_date_status(int(parts[2]), "idea")
            self._edit_or_send(chat_id, msg_id, build_dates_view(self.db))

        elif action == "ddel" and len(parts) > 2:
            self.db.delete_date(int(parts[2]))
            self._edit_or_send(chat_id, msg_id, build_dates_view(self.db))

        elif action == "dadd":
            self.pending[uid] = {"mode": "add_date"}
            self.api.call(
                "sendMessage", chat_id=chat_id, parse_mode="HTML",
                text="🗺️ Напиши идею свидания:\n<code>Ночной пикник | Плед, чай и звёзды</code>\n(или просто название; /cancel — отмена).",
            )

        elif action == "memories":
            self._edit_or_send(chat_id, msg_id, build_memories_view(self.db))

        elif action == "mdel" and len(parts) > 2:
            self.db.delete_memory(int(parts[2]))
            self._edit_or_send(chat_id, msg_id, build_memories_view(self.db))

        elif action == "madd":
            self.pending[uid] = {"mode": "add_memory"}
            self.api.call(
                "sendMessage", chat_id=chat_id, parse_mode="HTML",
                text="📖 Напиши момент для нашей истории:\n<code>Июль 2026 | Наша первая прогулка | Тот самый вечер под дождём</code>\n(формат: Дата | Заголовок | Текст, или просто Заголовок | Текст; /cancel — отмена).",
            )

        elif action == "startdate":
            self.pending[uid] = {"mode": "set_start_date"}
            self.api.call(
                "sendMessage", chat_id=chat_id, parse_mode="HTML",
                text="📅 Введи дату начала ваших отношений в формате <code>ГГГГ-ММ-ДД</code> (например <code>2026-04-12</code>) — в мини-аппе сразу пойдёт живой счётчик «мы вместе»!\nОтправь <code>-</code>, чтобы скрыть счётчик.",
            )

        elif action == "events":
            self._edit_or_send(chat_id, msg_id, build_events_view(self.db))

        elif action == "card":
            # Чистая карточка, которую Кирилл может переслать Лизе
            self.api.call("sendMessage", chat_id=chat_id, **build_gift_card(self.cfg, self.live_card_link(), as_web_app=False))

        elif action == "toggle_notify":
            cur = self.db.get_kv("notify_all", "1")
            self.db.set_kv("notify_all", "0" if cur == "1" else "1")
            self._edit_or_send(chat_id, msg_id, build_admin_home(self.db, self.live_app_url(), bool(self.api_url)))

    def handle_admin_input(self, chat_id: int, uid: int, text: str) -> bool:
        task = self.pending.get(uid)
        if not task:
            return False
        if text.strip() == "/cancel":
            self.pending.pop(uid, None)
            self.api.call("sendMessage", chat_id=chat_id, text="Отменено.")
            return True

        mode = task["mode"]
        self.pending.pop(uid, None)

        if mode == "reply_wish":
            wid = task["wish_id"]
            w = self.db.reply_wish(wid, text)
            self.api.call(
                "sendMessage",
                chat_id=chat_id,
                text=f"💌 Ответ на желание #{wid} сохранён — Лиза увидит его в своей открытке!",
            )
            # Если мы знаем Telegram ID Лизы (она писала боту), можно мягко сообщить ей
            liza_id = self.db.get_kv("liza_id", "")
            if liza_id.isdigit() and w:
                try:
                    self.api.call(
                        "sendMessage",
                        chat_id=int(liza_id),
                        text=f"✨ Ответ на твоё желание «{esc(w['text'])}»:\n\n{esc(text)}",
                        parse_mode="HTML",
                        reply_markup={"inline_keyboard": [[{"text": self.cfg.button_text, "web_app": {"url": self.live_app_url()}}]]},
                    )
                except Exception:
                    pass
            return True

        if mode == "set_note":
            clean = "" if text.strip() == "-" else text.strip()[:260]
            self.db.set_kv("admin_note", clean)
            msg = "💌 Записка обновлена — появится у Лизы при открытии!" if clean else "🗑 Записка убрана."
            self.api.call("sendMessage", chat_id=chat_id, text=msg)
            self.api.call("sendMessage", chat_id=chat_id, **build_admin_home(self.db, self.live_app_url(), bool(self.api_url)))
            return True

        if mode == "add_coupon":
            parts = [p.strip() for p in text.split("|", 1)]
            title = parts[0]
            descr = parts[1] if len(parts) > 1 else "Личный купон от меня ❤️"
            c = self.db.add_coupon(title, descr, icon="🎀")
            self.api.call("sendMessage", chat_id=chat_id, text=f"🎀 Купон «{c['title']}» добавлен в БД и сразу появится у Лизы!")
            self.api.call("sendMessage", chat_id=chat_id, **build_coupons_view(self.db))
            return True

        if mode == "add_date":
            parts = [p.strip() for p in text.split("|", 1)]
            d = self.db.add_date(parts[0], parts[1] if len(parts) > 1 else "", icon="✨", author="Кирилл", status="idea")
            self.api.call("sendMessage", chat_id=chat_id, text=f"🗺️ Идея «{d['title']}» добавлена в копилку свиданий!")
            self.api.call("sendMessage", chat_id=chat_id, **build_dates_view(self.db))
            return True

        if mode == "add_memory":
            parts = [p.strip() for p in text.split("|")]
            if len(parts) >= 3:
                dlabel, title, body = parts[0], parts[1], parts[2]
            elif len(parts) == 2:
                dlabel, title, body = "2026", parts[0], parts[1]
            else:
                dlabel, title, body = "2026", parts[0], ""
            m = self.db.add_memory(title, body, date_label=dlabel, icon="✨", author="Кирилл")
            self.api.call("sendMessage", chat_id=chat_id, text=f"📖 Момент «{m['title']}» добавлен в вашу историю!")
            self.api.call("sendMessage", chat_id=chat_id, **build_memories_view(self.db))
            return True

        if mode == "set_start_date":
            val = "" if text.strip() == "-" else text.strip()
            if val and (len(val) != 10 or val[4] != "-" or val[7] != "-"):
                self.api.call("sendMessage", chat_id=chat_id, text="⚠️ Нужен формат ГГГГ-ММ-ДД, например 2026-05-14.")
                return True
            self.db.set_kv("start_date", val)
            self.api.call("sendMessage", chat_id=chat_id, text=(f"📅 Дата установлена: {val} — живой счётчик включён!" if val else "📅 Дата сброшена."))
            self.api.call("sendMessage", chat_id=chat_id, **build_admin_home(self.db, self.live_app_url(), bool(self.api_url)))
            return True

        return False

    def handle_update(self, upd: dict) -> None:
        if "callback_query" in upd:
            self.handle_callback(upd["callback_query"])
            return

        if "inline_query" in upd:
            iq = upd["inline_query"]
            results = build_inline_results(iq.get("query", ""), self.cfg, self.live_card_link()) if self.cfg.is_allowed(iq["from"]["id"]) else []
            self.api.call("answerInlineQuery", _timeout=10, _retries=2, inline_query_id=iq["id"], results=results, cache_time=0, is_personal=True)
            return

        msg = upd.get("message")
        if not msg or msg.get("chat", {}).get("type") != "private":
            return

        user = msg.get("from", {})
        uid = user.get("id")
        uname = user.get("first_name") or "Лиза"
        text = (msg.get("text") or "").strip()
        chat_id = msg["chat"]["id"]
        print(f"💬 {uname} (id {uid}): {text!r}")

        if self.cfg.is_admin(uid):
            if self.handle_admin_input(chat_id, uid, text):
                return
            if text in ("/card", "/gift"):
                self.api.call("sendMessage", chat_id=chat_id, **build_gift_card(self.cfg, self.live_card_link(), as_web_app=False))
                return
            # Для админа /start и /admin сразу открывают панель управления любовью
            self.api.call("sendMessage", chat_id=chat_id, **build_admin_home(self.db, self.live_app_url(), bool(self.api_url)))
            return

        # Для Лизы (и любых гостей): убрали приветственное сообщение — только чистая карточка!
        if uid:
            self.db.set_kv("liza_id", str(uid))
            self.db.set_kv("liza_name", uname)
        self.api.call("sendMessage", chat_id=chat_id, **build_start_message(self.cfg, self.me.get("username", ""), self.live_app_url()))
        if self.db.get_kv("notify_all", "1") == "1":
            self.notify_admin(f"💌 <b>{esc(uname)}</b> открыла бота!")


# ------------------------------------------------------------------ main ----

def setup(bot: LoveAdminBot) -> dict:
    me = bot.api.call("getMe")
    bot.me = me
    print(f"🤖 Бот @{me['username']} запущен (Админ нашей любви).")
    if apply_main_app_link(bot.cfg, me):
        print(f"✨ Нативный Mini App: {bot.cfg.app_link}")
    bot.api.call("deleteWebhook")
    bot.sync_menu_button()
    try:
        bot.api.call("setMyCommands", commands=[{"command": "start", "description": "открыть"}])
    except Exception as e:
        print(f"⚠️  setMyCommands: {e}")
    return me


def main() -> None:
    cfg = Config.from_env(load_env(HERE / ".env"))
    db = LoveDB(HERE / "love.db")

    # Если API_KEY не указан в .env — генерируем один раз и храним в БД
    if not cfg.api_key:
        saved = db.get_kv("api_key", "")
        if not saved:
            saved = secrets.token_urlsafe(12)
            db.set_kv("api_key", saved)
        cfg.api_key = saved

    api = TelegramAPI(cfg.token)
    bot = LoveAdminBot(api, cfg, db)
    setup(bot)

    # 1. Запускаем локальный API-сервер + SQLite
    start_api_server(cfg.api_port, db, cfg.api_key, cfg.token, cfg.admin_id, bot.notify_admin)
    print(f"🗄️  БД SQLite: {db.path} · API: http://127.0.0.1:{cfg.api_port}")

    # 2. Запускаем HTTPS-туннель (если не задан свой PUBLIC_API_URL)
    tunnel = None
    if not cfg.public_api_url and cfg.auto_tunnel:
        tunnel = SSHTunnel(cfg.api_port, bot.on_tunnel_url)
        tunnel.start(wait_seconds=12.0)

    print(f"❤️  Готово! Живая ссылка открытки: {bot.live_app_url()}")

    offset = None
    last_check = time.monotonic()
    while True:
        try:
            params = {"timeout": 25, "allowed_updates": ["message", "inline_query", "callback_query"]}
            if offset is not None:
                params["offset"] = offset
            for upd in api.call("getUpdates", _timeout=35, _retries=1, **params):
                offset = upd["update_id"] + 1
                try:
                    bot.handle_update(upd)
                except Exception as e:
                    print(f"⚠️  {e}")
            if cfg.app_link == cfg.app_url and time.monotonic() - last_check > 30:
                last_check = time.monotonic()
                try:
                    bot.me.update(api.call("getMe", _timeout=8, _retries=1))
                    if apply_main_app_link(cfg, bot.me):
                        print(f"✨ Обнаружен Main Mini App: {cfg.app_link}")
                except Exception:
                    pass
        except KeyboardInterrupt:
            print("\n👋 Бот остановлен.")
            if tunnel:
                tunnel.stop()
            return
        except (urllib.error.URLError, TimeoutError, OSError, subprocess.SubprocessError, RuntimeError) as e:
            print(f"⚠️  Нет связи с Telegram ({e}), повтор через 3 с…")
            time.sleep(3)


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    main()
