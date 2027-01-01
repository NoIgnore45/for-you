"""
Telegram-бот «Админ нашей любви» — закрытое пространство ТОЛЬКО для двоих:
Кирилла (ADMIN_ID) и Лизы (@cherby0). Для всех остальных доступ полностью закрыт.
"""
from __future__ import annotations

import base64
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
import music_api
from server import MUSIC_DIR, resolve_user_role, save_avatar_bytes, start_api_server
from tunnel import SSHTunnel


# ---------------------------------------------------------------- config ----

def load_env(path: Path) -> dict:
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
    app_url: str
    app_link: str
    admin_id: int = 0
    api_port: int = 8765
    api_key: str = ""
    public_api_url: str = ""
    auto_tunnel: bool = True
    default_text: str = "для тебя 🤍"
    button_text: str = "открыть"
    allowed_ids: set = field(default_factory=set)
    allowed_usernames: set = field(default_factory=lambda: {"noignore1", "cherby0"})
    ai_api_url: str = "https://openrouter.ai/api/v1/chat/completions"
    ai_api_key: str = ""
    ai_model: str = "google/gemini-2.5-flash"
    vk_token: str = ""
    vk_user_agent: str = "VKAndroidApp/5.52-4543"
    vk_music_api_url: str = ""

    @classmethod
    def from_env(cls, env: dict) -> "Config":
        token = env.get("BOT_TOKEN", "")
        app_url = env.get("APP_URL", "")
        if not token or ":" not in token:
            raise SystemExit("❌ В .env не указан BOT_TOKEN (его выдаёт @BotFather).")
        if not app_url.startswith("https://"):
            raise SystemExit("❌ APP_URL должен начинаться с https://.")
        admin_raw = env.get("ADMIN_ID", "").strip()
        admin_id = int(admin_raw) if admin_raw.isdigit() else 0
        raw_ids = env.get("ALLOWED_IDS") or env.get("ALLOWED_USER_IDS") or ""
        ids = {int(x) for x in raw_ids.replace(" ", "").split(",") if x.isdigit()}
        if admin_id:
            ids.add(admin_id)
        raw_names = env.get("ALLOWED_USERNAMES", "noignore1,cherby0")
        names = {x.strip().lstrip("@").lower() for x in raw_names.split(",") if x.strip()}
        return cls(
            token=token,
            app_url=app_url,
            app_link=env.get("APP_LINK") or app_url,
            admin_id=admin_id,
            api_port=int(env.get("API_PORT") or 8765),
            api_key=env.get("API_KEY", "").strip(),
            public_api_url=env.get("PUBLIC_API_URL", "").strip().rstrip("/"),
            auto_tunnel=(env.get("AUTO_TUNNEL", "1").strip() != "0"),
            default_text=env.get("DEFAULT_TEXT") or cls.default_text,
            button_text=env.get("BUTTON_TEXT") or cls.button_text,
            allowed_ids=ids,
            allowed_usernames=names,
            ai_api_url=env.get("AI_API_URL", "").strip() or cls.ai_api_url,
            ai_api_key=env.get("AI_API_KEY", "").strip(),
            ai_model=env.get("AI_MODEL", "").strip() or cls.ai_model,
            vk_token=env.get("VK_TOKEN", "").strip(),
            vk_user_agent=env.get("VK_USER_AGENT", "").strip() or cls.vk_user_agent,
            vk_music_api_url=env.get("VK_MUSIC_API_URL", "").strip().rstrip("/"),
        )

    def is_admin(self, user_id: int | None) -> bool:
        return bool(self.admin_id and user_id and int(user_id) == self.admin_id)

    def is_allowed(self, user_id: int) -> bool:
        return not self.allowed_ids or user_id in self.allowed_ids


def build_live_app_url(base_url: str, api_url: str = "", api_key: str = "") -> str:
    if not api_url:
        return base_url
    parts = urllib.parse.urlsplit(base_url)
    qs = dict(urllib.parse.parse_qsl(parts.query))
    qs["api"] = api_url.rstrip("/")
    if api_key:
        qs["k"] = api_key
    return urllib.parse.urlunsplit((parts.scheme, parts.netloc, parts.path, urllib.parse.urlencode(qs), parts.fragment))


def encode_startapp_param(api_url: str = "", api_key: str = "") -> str:
    """Кодирует живой URL API + ключ в безопасный параметр Telegram ?startapp=s1_... (до 512 символов)."""
    clean_api = (api_url or "").strip().rstrip("/")
    if not clean_api:
        return "liza"
    raw = f"{clean_api}|{api_key or ''}".encode("utf-8")
    return "s1_" + base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def build_tg_mini_app_link(bot_username: str, app_link: str, has_main_web_app: bool,
                           api_url: str = "", api_key: str = "") -> str:
    """
    Возвращает ТОЛЬКО нативную Telegram-ссылку (никогда внешний github.io):
      • Если включён Main Mini App или указан t.me/bot/shortname -> ?startapp=s1_... (открывает Mini App в 1 тап!)
      • Иначе -> https://t.me/<bot>?start=open (остаётся внутри Telegram и сразу выдаёт кнопку Mini App).
    """
    param = encode_startapp_param(api_url, api_key)
    uname = (bot_username or "").lstrip("@").strip()
    if app_link and "t.me/" in app_link:
        parts = urllib.parse.urlsplit(app_link)
        qs = dict(urllib.parse.parse_qsl(parts.query))
        if has_main_web_app or len([seg for seg in parts.path.split("/") if seg]) >= 2:
            qs["startapp"] = param
            qs.pop("start", None)
            return urllib.parse.urlunsplit((parts.scheme, parts.netloc, parts.path, urllib.parse.urlencode(qs), ""))
    if has_main_web_app and uname:
        return f"https://t.me/{uname}?startapp={param}"
    if uname:
        return f"https://t.me/{uname}?start=open"
    return app_link


def esc(s: str) -> str:
    return str(s or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


# -------------------------------------------------------------- messages ----

def build_inline_results(query: str, cfg: Config, live_link: str | None = None) -> list:
    text = (query or "").strip() or cfg.default_text
    return [{
        "type": "article",
        "id": "gift",
        "title": "💌 Отправить",
        "description": f"Текст: {text}",
        "input_message_content": {"message_text": text},
        "reply_markup": {"inline_keyboard": [[{"text": cfg.button_text, "url": live_link or cfg.app_link}]]},
    }]


def build_gift_card(cfg: Config, live_link: str | None = None, as_web_app: bool = False) -> dict:
    btn = (
        {"text": cfg.button_text, "web_app": {"url": live_link or cfg.app_url}}
        if as_web_app
        else {"text": cfg.button_text, "url": live_link or cfg.app_link}
    )
    return {"text": cfg.default_text, "reply_markup": {"inline_keyboard": [[btn]]}}


def build_start_message(cfg: Config, bot_username: str, live_url: str | None = None) -> dict:
    return build_gift_card(cfg, live_link=live_url or cfg.app_url, as_web_app=True)


def build_admin_home(db: LoveDB, live_url: str, tunnel_ok: bool) -> dict:
    st = db.get_stats()
    notify_on = db.get_kv("notify_all", "1") == "1"
    note = st["admin_note"]
    liza_st = (st.get("statuses") or {}).get("liza")
    mood_line = f"🎭 Лиза сейчас: <b>{esc(liza_st['mood_label'])}</b>" + (f" ({liza_st['updated_at'][5:16]})" if liza_st else "") if liza_st else "🎭 Статус Лизы: пока пусто"
    av_k = "✅" if db.get_kv("avatar_kirill_ver") else "—"
    av_l = "✅" if db.get_kv("avatar_liza_ver") else "—"
    lines = [
        "❤️ <b>Админ нашей любви</b> (доступ: только Кирилл и @cherby0)",
        "",
        mood_line,
        f"🌠 Желаний: <b>{st['wishes_total']}</b>" + (f" (новых: <b>{st['wishes_new']}</b>)" if st["wishes_new"] else ""),
        f"🎟️ Купонов ждут: <b>{st['coupons_active']}</b> · выполнено: {st['coupons_done']}",
        f"🗺️ Свиданий: <b>{st['dates_want']}</b> в плане · сбылось: {st['dates_done']}",
        f"📖 Хроника: <b>{st['memories_total']}</b> · 🎨 Рисунков: <b>{st['doodles_total']}</b>",
        f"🖼️ Аватарки: Кирилл {av_k} · Лиза {av_l}",
        f"📅 Вместе с: <code>{esc(st['start_date'])}</code>",
        f"🔗 Сервер: {'🟢 онлайн' if tunnel_ok else '🟡 локально'}",
    ]
    if note:
        lines.append(f"\n💌 Записка дня:\n<i>«{esc(note)}»</i>")
    kb = [
        [
            {"text": f"🌠 Желания ({st['wishes_total']})", "callback_data": "adm:wishes"},
            {"text": f"🎟️ Купоны ({st['coupons_active']})", "callback_data": "adm:coupons"},
        ],
        [
            {"text": f"🗺️ Свидания ({st['dates_want']})", "callback_data": "adm:dates"},
            {"text": f"📖 Хроника ({st['memories_total']})", "callback_data": "adm:memories"},
        ],
        [
            {"text": "💌 Записка дня", "callback_data": "adm:note"},
            {"text": "🖼️ Аватарки", "callback_data": "adm:avatars"},
        ],
        [
            {"text": "📅 Дата начала", "callback_data": "adm:startdate"},
            {"text": "📜 Лента", "callback_data": "adm:events"},
            {"text": "🎁 Карточка", "callback_data": "adm:card"},
        ],
        [
            {"text": "🚀 Открыть наш мир", "web_app": {"url": live_url}},
            {"text": f"🔔 {'ВСЕ' if notify_on else 'ВАЖНОЕ'}", "callback_data": "adm:toggle_notify"},
            {"text": "🔄", "callback_data": "adm:home"},
        ],
    ]
    return {"text": "\n".join(lines), "parse_mode": "HTML", "reply_markup": {"inline_keyboard": kb}}


def build_avatars_view(db: LoveDB) -> dict:
    av_k = "загружена ✅" if db.get_kv("avatar_kirill_ver") else "пока монограмма К"
    av_l = "загружена ✅" if db.get_kv("avatar_liza_ver") else "пока монограмма Л"
    text = (
        "🖼️ <b>Аватарки на загрузочном экране и в статусе</b>\n\n"
        f"• Кирилл: {av_k}\n"
        f"• Лиза: {av_l}\n\n"
        "Нажми кнопку ниже и отправь фото в этот чат — оно сразу появится на экране приветствия."
    )
    kb = [
        [
            {"text": "📸 Фото Кирилла", "callback_data": "adm:av:kirill"},
            {"text": "📸 Фото Лизы", "callback_data": "adm:av:liza"},
        ],
        [{"text": "← Назад", "callback_data": "adm:home"}],
    ]
    return {"text": text, "parse_mode": "HTML", "reply_markup": {"inline_keyboard": kb}}


def build_wishes_view(db: LoveDB) -> dict:
    wishes = db.list_wishes(limit=10)
    if not wishes:
        return {"text": "🌠 <b>Желания</b>\n\nПока пусто.", "parse_mode": "HTML",
                "reply_markup": {"inline_keyboard": [[{"text": "← Назад", "callback_data": "adm:home"}]]}}
    lines = ["🌠 <b>Желания</b> (последние 10):", ""]
    kb = []
    for w in wishes:
        mark = "✅" if w["status"] == "done" else "🆕"
        lines.append(f"{mark} <b>#{w['id']}</b> ({w['created_at'][5:16]}): «{esc(w['text'])}»")
        if w["admin_reply"]:
            lines.append(f"   ↳ <i>{esc(w['admin_reply'])}</i>")
        row = [{"text": f"💬 Ответить #{w['id']}", "callback_data": f"adm:reply:{w['id']}"}]
        if w["status"] != "done":
            row.append({"text": f"✅ Исполнено #{w['id']}", "callback_data": f"adm:wdone:{w['id']}"})
        kb.append(row)
    kb.append([{"text": "← Назад", "callback_data": "adm:home"}])
    return {"text": "\n".join(lines), "parse_mode": "HTML", "reply_markup": {"inline_keyboard": kb}}


def build_coupons_view(db: LoveDB) -> dict:
    coupons = db.list_coupons()
    st_lbl = {"available": "⚪ свободен", "active": "🔥 активен", "done": "✅ выполнен"}
    lines = ["🎟️ <b>Купоны</b>", ""]
    kb = []
    for c in coupons:
        lines.append(f"{c['icon']} <b>{esc(c['title'])}</b> — {st_lbl.get(c['status'], c['status'])}")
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
    kb.append([{"text": "➕ Добавить купон", "callback_data": "adm:cadd"}])
    kb.append([{"text": "← Назад", "callback_data": "adm:home"}])
    return {"text": "\n".join(lines), "parse_mode": "HTML", "reply_markup": {"inline_keyboard": kb}}


def build_dates_view(db: LoveDB) -> dict:
    dates = db.list_dates()
    st_lbl = {"want": "🔥 хочет скоро", "idea": "⚪ идея", "done": "✅ сбылось"}
    lines = ["🗺️ <b>Копилка свиданий</b>", ""]
    kb = []
    for d in dates[:12]:
        lines.append(f"{d['icon']} <b>{esc(d['title'])}</b> — {st_lbl.get(d['status'], d['status'])}")
        row = []
        if d["status"] != "done":
            row.append({"text": f"✅ Сбылось: {d['title'][:18]}", "callback_data": f"adm:ddone:{d['id']}"})
        else:
            row.append({"text": f"🔄 Снова: {d['title'][:16]}", "callback_data": f"adm:dreset:{d['id']}"})
        row.append({"text": "🗑", "callback_data": f"adm:ddel:{d['id']}"})
        kb.append(row)
    kb.append([{"text": "➕ Добавить идею", "callback_data": "adm:dadd"}])
    kb.append([{"text": "← Назад", "callback_data": "adm:home"}])
    return {"text": "\n".join(lines), "parse_mode": "HTML", "reply_markup": {"inline_keyboard": kb}}


def build_memories_view(db: LoveDB) -> dict:
    mems = db.list_memories(limit=10)
    lines = ["📖 <b>Наша хроника</b>", ""]
    kb = []
    for m in mems:
        lines.append(f"• <b>[{esc(m['date_label'])}] {esc(m['title'])}</b>")
        if m["text"]:
            lines.append(f"  <i>{esc(m['text'][:110])}</i>")
        kb.append([{"text": f"🗑 «{m['title'][:22]}»", "callback_data": f"adm:mdel:{m['id']}"}])
    kb.append([{"text": "➕ Добавить момент", "callback_data": "adm:madd"}])
    kb.append([{"text": "← Назад", "callback_data": "adm:home"}])
    return {"text": "\n".join(lines), "parse_mode": "HTML", "reply_markup": {"inline_keyboard": kb}}


def build_events_view(db: LoveDB) -> dict:
    events = db.list_events(limit=15)
    if not events:
        text = "📜 <b>Лента</b>\n\nПока событий нет."
    else:
        lines = ["📜 <b>Лента событий</b> (последние 15):", ""]
        for e in events:
            ts = e["created_at"][5:16]
            pl = e["payload"]
            et = e["event_type"]
            who = esc(e["user_name"]) if e["user_name"] else ""
            if et == "wish":
                desc = f"🌠 {who}: «{esc(pl.get('text', ''))}»"
            elif et == "mood":
                desc = f"🎭 {who}: {esc(pl.get('label', ''))}" + (f" ({esc(pl.get('note', ''))})" if pl.get("note") else "")
            elif et == "gesture":
                desc = f"🤍 {who} — {esc(pl.get('label', ''))}"
            elif et == "question_answer":
                desc = f"💬 {who} ответил(а) на вопрос дня"
            elif et == "doodle":
                desc = f"🎨 {who} оставил(а) рисунок"
            elif et == "decision":
                desc = f"🎲 {who} выбрал(а): {esc(pl.get('title', ''))}"
            elif et == "coupon":
                desc = f"🎟️ Купон «{esc(pl.get('title', ''))}» → {pl.get('status', '')}"
            elif et in ("date_add", "date_toggle"):
                desc = f"🗺️ Свидание: «{esc(pl.get('title', ''))}»"
            elif et == "memory_add":
                desc = f"📖 Момент: «{esc(pl.get('title', ''))}»"
            elif et == "genshin_pull":
                desc = f"✦ 5★: {esc(pl.get('name', ''))}"
            elif et == "french_fav":
                desc = f"🥐 «{esc(pl.get('fr', ''))}»"
            elif et == "pulse":
                desc = f"🤍 Тепло ({pl.get('total', '')})"
            elif et == "visit":
                desc = f"✨ {who or 'Вход'} открыл(а) апп"
            else:
                desc = f"• {esc(et)}"
            lines.append(f"<code>{ts}</code> {desc}")
        text = "\n".join(lines)
    kb = [[{"text": "🔄 Обновить", "callback_data": "adm:events"}, {"text": "← Назад", "callback_data": "adm:home"}]]
    return {"text": text, "parse_mode": "HTML", "reply_markup": {"inline_keyboard": kb}}


# ------------------------------------------------------------------- api ----

class TelegramAPI:
    def __init__(self, token: str):
        self.token = token
        self.base = f"https://api.telegram.org/bot{token}/"
        self.file_base = f"https://api.telegram.org/file/bot{token}/"
        self.curl = shutil.which("curl.exe") or shutil.which("curl")

    def _post_curl(self, url: str, body: bytes, timeout: float) -> dict:
        proc = subprocess.run(
            [self.curl, "-sS", "-m", str(int(max(1, timeout))),
             "-H", "Content-Type: application/json", "--data-binary", "@-", url],
            input=body, capture_output=True, timeout=timeout + 5,
        )
        if proc.returncode != 0:
            raise OSError(proc.stderr.decode("utf-8", "replace").strip() or f"curl exit {proc.returncode}")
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

    def download_file(self, file_id: str) -> bytes:
        info = self.call("getFile", file_id=file_id)
        fp = info["file_path"]
        url = self.file_base + fp
        if self.curl:
            proc = subprocess.run([self.curl, "-sS", "-m", "35", url], capture_output=True, timeout=40)
            if proc.returncode == 0 and proc.stdout:
                return proc.stdout
        with urllib.request.urlopen(url, timeout=35) as resp:
            return resp.read()

    def send_audio(self, chat_id: int, file_path: Path, title: str = "", performer: str = "") -> dict:
        url = self.base + "sendAudio"
        if not self.curl:
            raise RuntimeError("curl_required_for_audio")
        cmd = [
            self.curl, "-sS", "-m", "45",
            "-F", f"chat_id={chat_id}",
            "-F", f"audio=@{str(file_path)}",
        ]
        if title:
            cmd.extend(["-F", f"title={title[:64]}"])
        if performer:
            cmd.extend(["-F", f"performer={performer[:64]}"])
        cmd.append(url)
        proc = subprocess.run(cmd, capture_output=True, timeout=50)
        if proc.returncode != 0:
            raise OSError(proc.stderr.decode("utf-8", "replace").strip() or f"curl {proc.returncode}")
        data = json.loads(proc.stdout.decode("utf-8") or "{}")
        if not data.get("ok"):
            raise RuntimeError(data.get("description", "sendAudio failed"))
        return data["result"]


def apply_main_app_link(cfg: Config, me: dict) -> bool:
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
        self.pending: dict[int, dict] = {}

    def live_app_url(self) -> str:
        return build_live_app_url(self.cfg.app_url, self.api_url, self.cfg.api_key)

    def live_card_link(self) -> str:
        return build_tg_mini_app_link(
            self.me.get("username", ""),
            self.cfg.app_link,
            bool(self.me.get("has_main_web_app")),
            self.api_url,
            self.cfg.api_key,
        )

    def notify(self, html_text: str, reply_markup: dict | None = None, target_chat: int | None = None) -> None:
        chat_id = target_chat or self.cfg.admin_id
        if not chat_id:
            return
        params = {"chat_id": chat_id, "text": html_text, "parse_mode": "HTML"}
        if reply_markup:
            params["reply_markup"] = reply_markup
        try:
            self.api.call("sendMessage", _timeout=12, _retries=3, **params)
        except Exception as e:
            print(f"⚠️  Уведомление ({chat_id}) не доставлено: {e}")

    def sync_menu_button(self) -> None:
        try:
            self.api.call(
                "setChatMenuButton",
                menu_button={"type": "web_app", "text": "Наш мир", "web_app": {"url": self.live_app_url()}},
            )
        except Exception as e:
            print(f"⚠️  setChatMenuButton: {e}")

    def on_tunnel_url(self, new_url: str) -> None:
        self.api_url = new_url
        self.db.set_kv("last_tunnel_url", new_url)
        print(f"🌐 HTTPS API онлайн: {new_url}")
        self.sync_menu_button()

    def try_sync_avatar(self, role: str, user_id: int) -> None:
        """Если аватарка ещё не загружена, пробуем забрать фото профиля из Telegram."""
        if self.db.get_kv(f"avatar_{role}_ver", ""):
            return
        try:
            res = self.api.call("getUserProfilePhotos", _timeout=8, _retries=1, user_id=user_id, limit=1)
            photos = res.get("photos") or []
            if photos and photos[0]:
                file_id = photos[0][-1]["file_id"]
                raw = self.api.download_file(file_id)
                save_avatar_bytes(role, raw, self.db)
                print(f"🖼️  Синхронизирована аватарка {role} из Telegram")
        except Exception:
            pass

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
            self.api.call("answerCallbackQuery", callback_query_id=cb["id"], text="🔒 Доступ закрыт.")
            return

        self.api.call("answerCallbackQuery", callback_query_id=cb["id"])
        parts = data.split(":")
        action = parts[1] if len(parts) > 1 else "home"

        if action == "home":
            self.pending.pop(uid, None)
            self._edit_or_send(chat_id, msg_id, build_admin_home(self.db, self.live_app_url(), bool(self.api_url)))
        elif action == "avatars":
            self._edit_or_send(chat_id, msg_id, build_avatars_view(self.db))
        elif action == "av" and len(parts) > 2 and parts[2] in ("kirill", "liza"):
            role = parts[2]
            who = "Кирилла" if role == "kirill" else "Лизы"
            self.pending[uid] = {"mode": "upload_avatar", "role": role}
            self.api.call("sendMessage", chat_id=chat_id, text=f"📸 Отправь сюда фото {who} (как обычное фото в Telegram; /cancel — отмена).")
        elif action == "wishes":
            self._edit_or_send(chat_id, msg_id, build_wishes_view(self.db))
        elif action == "wdone" and len(parts) > 2:
            wid = int(parts[2])
            if self.db.set_wish_status(wid, "done"):
                self.api.call("sendMessage", chat_id=chat_id, text=f"✅ Желание #{wid} отмечено выполненным.")
            self._edit_or_send(chat_id, msg_id, build_wishes_view(self.db))
        elif action == "reply" and len(parts) > 2:
            wid = int(parts[2])
            w = self.db.get_wish(wid)
            if not w:
                return
            self.pending[uid] = {"mode": "reply_wish", "wish_id": wid}
            self.api.call("sendMessage", chat_id=chat_id, parse_mode="HTML",
                          text=f"💬 Напиши ответ на желание #{wid}:\n<i>«{esc(w['text'])}»</i>\n(/cancel — отмена)")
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
            self.api.call("sendMessage", chat_id=chat_id, parse_mode="HTML",
                          text="➕ Новый купон:\n<code>Название | Описание</code>\n(/cancel — отмена)")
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
            self.api.call("sendMessage", chat_id=chat_id, parse_mode="HTML",
                          text="🗺️ Новая идея:\n<code>Название | Описание</code>\n(/cancel — отмена)")
        elif action == "memories":
            self._edit_or_send(chat_id, msg_id, build_memories_view(self.db))
        elif action == "mdel" and len(parts) > 2:
            self.db.delete_memory(int(parts[2]))
            self._edit_or_send(chat_id, msg_id, build_memories_view(self.db))
        elif action == "madd":
            self.pending[uid] = {"mode": "add_memory"}
            self.api.call("sendMessage", chat_id=chat_id, parse_mode="HTML",
                          text="📖 Новый момент:\n<code>Дата | Заголовок | Текст</code>\n(/cancel — отмена)")
        elif action == "note":
            self.pending[uid] = {"mode": "set_note"}
            cur = self.db.get_kv("admin_note", "")
            extra = f"\n\nСейчас:\n<i>«{esc(cur)}»</i>" if cur else ""
            self.api.call("sendMessage", chat_id=chat_id, parse_mode="HTML",
                          text="💌 Напиши записку дня (<code>-</code> чтобы убрать; /cancel — отмена)." + extra)
        elif action == "startdate":
            self.pending[uid] = {"mode": "set_start_date"}
            self.api.call("sendMessage", chat_id=chat_id, parse_mode="HTML",
                          text="📅 Дата начала в формате <code>ГГГГ-ММ-ДД</code> (сейчас <code>2026-09-11</code>; /cancel — отмена).")
        elif action == "events":
            self._edit_or_send(chat_id, msg_id, build_events_view(self.db))
        elif action == "card":
            self.api.call("sendMessage", chat_id=chat_id, **build_gift_card(self.cfg, self.live_card_link(), as_web_app=False))
        elif action == "toggle_notify":
            cur = self.db.get_kv("notify_all", "1")
            self.db.set_kv("notify_all", "0" if cur == "1" else "1")
            self._edit_or_send(chat_id, msg_id, build_admin_home(self.db, self.live_app_url(), bool(self.api_url)))

    def handle_admin_input(self, chat_id: int, uid: int, msg: dict) -> bool:
        task = self.pending.get(uid)
        if not task:
            return False
        text = (msg.get("text") or "").strip()
        if text == "/cancel":
            self.pending.pop(uid, None)
            self.api.call("sendMessage", chat_id=chat_id, text="Отменено.")
            return True

        mode = task["mode"]
        if mode == "upload_avatar":
            photos = msg.get("photo") or []
            if not photos:
                self.api.call("sendMessage", chat_id=chat_id, text="Отправь именно фото (или /cancel).")
                return True
            self.pending.pop(uid, None)
            raw = self.api.download_file(photos[-1]["file_id"])
            save_avatar_bytes(task["role"], raw, self.db)
            self.api.call("sendMessage", chat_id=chat_id, text="✅ Аватарка сохранена и сразу обновится в аппе!")
            self.api.call("sendMessage", chat_id=chat_id, **build_avatars_view(self.db))
            return True

        if not text:
            return False
        self.pending.pop(uid, None)

        if mode == "reply_wish":
            wid = task["wish_id"]
            w = self.db.reply_wish(wid, text)
            self.api.call("sendMessage", chat_id=chat_id, text=f"💌 Записка к желанию #{wid} сохранена.")
            liza_id = self.db.get_kv("liza_id", "")
            if liza_id.isdigit() and w:
                self.notify(f"💌 {esc(text)}", {"inline_keyboard": [[{"text": self.cfg.button_text, "web_app": {"url": self.live_app_url()}}]]}, int(liza_id))
            return True
        if mode == "set_note":
            clean = "" if text == "-" else text[:260]
            self.db.set_kv("admin_note", clean)
            self.api.call("sendMessage", chat_id=chat_id, text="💌 Записка дня обновлена." if clean else "🗑 Записка убрана.")
            self.api.call("sendMessage", chat_id=chat_id, **build_admin_home(self.db, self.live_app_url(), bool(self.api_url)))
            return True
        if mode == "add_coupon":
            parts = [p.strip() for p in text.split("|", 1)]
            c = self.db.add_coupon(parts[0], parts[1] if len(parts) > 1 else "", icon="🎀")
            self.api.call("sendMessage", chat_id=chat_id, text=f"🎀 Купон «{c['title']}» добавлен.")
            self.api.call("sendMessage", chat_id=chat_id, **build_coupons_view(self.db))
            return True
        if mode == "add_date":
            parts = [p.strip() for p in text.split("|", 1)]
            d = self.db.add_date(parts[0], parts[1] if len(parts) > 1 else "", icon="•", author="Кирилл", status="idea")
            self.api.call("sendMessage", chat_id=chat_id, text=f"🗺️ Идея «{d['title']}» добавлена.")
            self.api.call("sendMessage", chat_id=chat_id, **build_dates_view(self.db))
            return True
        if mode == "add_memory":
            parts = [p.strip() for p in text.split("|")]
            dlabel, title, body = (parts[0], parts[1], parts[2]) if len(parts) >= 3 else (("2027", parts[0], parts[1]) if len(parts) == 2 else ("2027", parts[0], ""))
            m = self.db.add_memory(title, body, date_label=dlabel, icon="•", author="Кирилл")
            self.api.call("sendMessage", chat_id=chat_id, text=f"📖 Момент «{m['title']}» добавлен.")
            self.api.call("sendMessage", chat_id=chat_id, **build_memories_view(self.db))
            return True
        if mode == "set_start_date":
            val = "" if text == "-" else text
            if val and (len(val) != 10 or val[4] != "-" or val[7] != "-"):
                self.api.call("sendMessage", chat_id=chat_id, text="⚠️ Нужен формат ГГГГ-ММ-ДД.")
                return True
            self.db.set_kv("start_date", val)
            self.api.call("sendMessage", chat_id=chat_id, text=f"📅 Дата обновлена: {val or 'сброшена'}.")
            self.api.call("sendMessage", chat_id=chat_id, **build_admin_home(self.db, self.live_app_url(), bool(self.api_url)))
            return True
        return False

    def handle_update(self, upd: dict) -> None:
        if "callback_query" in upd:
            self.handle_callback(upd["callback_query"])
            return

        if "inline_query" in upd:
            iq = upd["inline_query"]
            role = resolve_user_role(iq.get("from"), self.cfg.admin_id, self.cfg.allowed_ids, self.cfg.allowed_usernames, self.db)
            results = build_inline_results(iq.get("query", ""), self.cfg, self.live_card_link()) if role else []
            self.api.call("answerInlineQuery", _timeout=10, _retries=2, inline_query_id=iq["id"], results=results, cache_time=0, is_personal=True)
            return

        msg = upd.get("message")
        if not msg or msg.get("chat", {}).get("type") != "private":
            return

        user = msg.get("from") or {}
        uid = user.get("id")
        uname = user.get("first_name") or ""
        username = user.get("username") or ""
        text = (msg.get("text") or "").strip()
        chat_id = msg["chat"]["id"]
        print(f"💬 {uname} (@{username}, id {uid}): {text!r}")

        # Строгий доступ: ТОЛЬКО Кирилл и Лиза (@cherby0)
        role = resolve_user_role(user, self.cfg.admin_id, self.cfg.allowed_ids, self.cfg.allowed_usernames, self.db)
        if not role:
            self.api.call("sendMessage", chat_id=chat_id, text="🔒 Доступ закрыт.")
            self.notify(f"🔒 Попытка входа от постороннего: {esc(uname)} (@{esc(username)}, id <code>{uid}</code>)", None, self.cfg.admin_id)
            return

        self.try_sync_avatar(role, uid)

        # Если Кирилл или Лиза прислали/переслали аудио — сразу сохраняем полную песню в общий плейлист!
        audio = msg.get("audio")
        if audio and audio.get("file_id"):
            try:
                raw = self.api.download_file(audio["file_id"])
                title = (audio.get("title") or audio.get("file_name") or "Песня").rsplit(".", 1)[0][:120]
                artist = (audio.get("performer") or "").strip()[:100]
                cover = ""
                try:
                    found = music_api.search_deezer(f"{artist} {title}".strip(), limit=1)
                    if found:
                        cover = found[0].get("cover_url", "")
                except Exception:
                    pass
                who_name = "Кирилл" if role == "kirill" else (uname or "Лиза")
                tr = self.db.add_track(
                    title=title, artist=artist, cover_url=cover, source="telegram",
                    duration=int(audio.get("duration") or 0), is_full=True, added_by=who_name,
                )
                MUSIC_DIR.mkdir(parents=True, exist_ok=True)
                fname = f"track_{tr['id']}.mp3"
                (MUSIC_DIR / fname).write_bytes(raw)
                self.db.set_track_local_file(tr["id"], fname)
                lbl = f"{artist} — {title}" if artist else title
                self.api.call("sendMessage", chat_id=chat_id, text=f"🎵 Добавлено в общий плейлист: {lbl}")
                other = self.cfg.admin_id if role == "liza" else (int(self.db.get_kv("liza_id", "0")) if self.db.get_kv("liza_id", "").isdigit() else None)
                if other and other != chat_id:
                    self.notify(f"🎵 <b>{esc(who_name)}</b> добавил(а) полную песню: <b>{esc(lbl)}</b>", None, other)
            except Exception as e:
                self.api.call("sendMessage", chat_id=chat_id, text=f"⚠️ Не удалось сохранить трек: {e}")
            return

        if role == "kirill":
            if self.handle_admin_input(chat_id, uid, msg):
                return
            if text in ("/card", "/gift"):
                self.api.call("sendMessage", chat_id=chat_id, **build_gift_card(self.cfg, self.live_card_link(), as_web_app=False))
                return
            self.api.call("sendMessage", chat_id=chat_id, **build_admin_home(self.db, self.live_app_url(), bool(self.api_url)))
            return

        # Лиза (@cherby0): без приветственной стены текста — только чистая карточка
        self.api.call("sendMessage", chat_id=chat_id, **build_start_message(self.cfg, self.me.get("username", ""), self.live_app_url()))
        if self.db.get_kv("notify_all", "1") == "1":
            self.notify(f"💌 <b>{esc(uname or 'Лиза')}</b> открыла бота.", None, self.cfg.admin_id)


# ------------------------------------------------------------------ main ----

def setup(bot: LoveAdminBot) -> dict:
    me = bot.api.call("getMe")
    bot.me = me
    print(f"🤖 Бот @{me['username']} запущен (закрытый доступ: Кирилл + @cherby0).")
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

    if not cfg.api_key:
        saved = db.get_kv("api_key", "")
        if not saved:
            saved = secrets.token_urlsafe(12)
            db.set_kv("api_key", saved)
        cfg.api_key = saved

    api = TelegramAPI(cfg.token)
    bot = LoveAdminBot(api, cfg, db)
    setup(bot)

    ai_cfg = {"api_url": cfg.ai_api_url, "api_key": cfg.ai_api_key, "model": cfg.ai_model}
    vk_cfg = {"token": cfg.vk_token, "user_agent": cfg.vk_user_agent, "api_url": cfg.vk_music_api_url}
    start_api_server(
        cfg.api_port, db, cfg.api_key, cfg.token, cfg.admin_id, bot.notify,
        allowed_ids=cfg.allowed_ids, allowed_usernames=cfg.allowed_usernames,
        ai_cfg=ai_cfg, on_send_audio=api.send_audio, vk_cfg=vk_cfg,
    )
    print(f"🗄️  БД SQLite: {db.path} · API: http://127.0.0.1:{cfg.api_port}")

    tunnel = None
    if not cfg.public_api_url and cfg.auto_tunnel:
        tunnel = SSHTunnel(cfg.api_port, bot.on_tunnel_url)
        tunnel.start(wait_seconds=12.0)

    print(f"❤️  Живая ссылка (для двоих): {bot.live_app_url()}")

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
            if not bot.me.get("has_main_web_app") and time.monotonic() - last_check > 10:
                last_check = time.monotonic()
                try:
                    bot.me.update(api.call("getMe", _timeout=8, _retries=1))
                    if apply_main_app_link(cfg, bot.me):
                        print(f"✨ Обнаружен Main Mini App: {cfg.app_link}")
                        bot.notify(
                            "✨ <b>Main Mini App подключён!</b>\nТеперь кнопка из <code>@silentaorta_bot</code> и «🎁 Карточка» открывают мини-апп в одно нажатие прямо в чате.",
                            {"inline_keyboard": [[{"text": cfg.button_text, "url": bot.live_card_link()}]]},
                            cfg.admin_id,
                        )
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
