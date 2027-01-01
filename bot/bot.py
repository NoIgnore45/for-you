"""
Telegram-бот для мини-аппа «для тебя».

Что умеет:
  • Inline-режим: в чате с Лизой пишешь «@твой_бот» и выбираешь карточку.
    Уходит сообщение «для тебя 🤍» с пометкой «с помощью @бот» и кнопкой «открыть»,
    как в оригинальном видео. После «@твой_бот» можно дописать свой текст.
  • /start в личке с ботом: кнопка, которая открывает мини-апп (для проверки).
  • Кнопка меню бота сразу открывает мини-апп.

Зависимостей нет, нужен только Python 3.8+. Настройки лежат в файле .env рядом (см. .env.example).
Боту не обязательно работать постоянно: он нужен только в момент отправки.
Кнопка «открыть» — обычная ссылка и работает, даже когда бот выключен.
"""
from __future__ import annotations

import json
import sys
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path

HERE = Path(__file__).resolve().parent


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
    app_url: str                      # https-адрес сайта (Netlify и т.п.)
    app_link: str                     # https://t.me/<бот>/<app> — открывает мини-апп внутри Telegram
    default_text: str = "для тебя 🤍"
    button_text: str = "открыть"
    allowed_ids: set = field(default_factory=set)   # пусто = пользоваться может кто угодно

    @classmethod
    def from_env(cls, env: dict) -> "Config":
        token = env.get("BOT_TOKEN", "")
        app_url = env.get("APP_URL", "")
        if not token or ":" not in token:
            raise SystemExit("❌ В .env не указан BOT_TOKEN (его выдаёт @BotFather).")
        if not app_url.startswith("https://"):
            raise SystemExit("❌ APP_URL должен начинаться с https:// (ссылка на выложенный сайт).")
        ids = {int(x) for x in env.get("ALLOWED_USER_IDS", "").replace(" ", "").split(",") if x.isdigit()}
        return cls(
            token=token,
            app_url=app_url,
            app_link=env.get("APP_LINK") or app_url,
            default_text=env.get("DEFAULT_TEXT") or cls.default_text,
            button_text=env.get("BUTTON_TEXT") or cls.button_text,
            allowed_ids=ids,
        )

    def is_allowed(self, user_id: int) -> bool:
        return not self.allowed_ids or user_id in self.allowed_ids


# -------------------------------------------------------------- messages ----

def build_inline_results(query: str, cfg: Config) -> list:
    """Карточка для inline-режима. Кнопка-ссылка t.me/<бот>/<app> открывает мини-апп."""
    text = (query or "").strip() or cfg.default_text
    return [{
        "type": "article",
        "id": "gift",
        "title": "💌 Отправить открытку",
        "description": f"Текст: {text}",
        "input_message_content": {"message_text": text},
        "reply_markup": {"inline_keyboard": [[{"text": cfg.button_text, "url": cfg.app_link}]]},
    }]


def build_gift_card(cfg: Config) -> dict:
    """Готовая открытка для пересылки: url-кнопка сохраняется при пересылке."""
    return {
        "text": cfg.default_text,
        "reply_markup": {"inline_keyboard": [[{"text": cfg.button_text, "url": cfg.app_link}]]},
    }


def build_start_message(cfg: Config, bot_username: str) -> dict:
    """Ответ на /start в личке: кнопка web_app (разрешена только в личном чате с ботом)."""
    return {
        "text": (
            "Привет! 🤍\n\n"
            "Нажми «открыть», чтобы посмотреть открытку.\n\n"
            "<b>Как отправить Лизе:</b>\n"
            "• перешли ей следующее сообщение «" + cfg.default_text + "», или\n"
            f"• в чате с ней напиши <code>@{bot_username}</code> и нажми на карточку "
            "(нужен включённый inline-режим в @BotFather)."
        ),
        "parse_mode": "HTML",
        "reply_markup": {"inline_keyboard": [[{"text": cfg.button_text, "web_app": {"url": cfg.app_url}}]]},
    }


# ------------------------------------------------------------------- api ----

class TelegramAPI:
    def __init__(self, token: str):
        self.base = f"https://api.telegram.org/bot{token}/"

    def call(self, method: str, timeout: float = 70, retries: int = 4, **params):
        req = urllib.request.Request(
            self.base + method,
            data=json.dumps(params).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        for attempt in range(retries):
            try:
                with urllib.request.urlopen(req, timeout=timeout) as resp:
                    data = json.load(resp)
                break
            except urllib.error.HTTPError as e:
                data = json.loads(e.read().decode("utf-8") or "{}")
                break
            except OSError:  # обрыв соединения / таймаут — пробуем ещё
                if attempt == retries - 1:
                    raise
                time.sleep(1.5 * (attempt + 1))
        if not data.get("ok"):
            raise RuntimeError(f"{method}: {data.get('description', 'unknown error')}")
        return data["result"]


# -------------------------------------------------------------- handlers ----

def handle_update(api: TelegramAPI, cfg: Config, me: dict, upd: dict) -> None:
    if "inline_query" in upd:
        iq = upd["inline_query"]
        results = build_inline_results(iq.get("query", ""), cfg) if cfg.is_allowed(iq["from"]["id"]) else []
        api.call("answerInlineQuery", inline_query_id=iq["id"], results=results, cache_time=0, is_personal=True)
        return

    msg = upd.get("message")
    if msg and msg.get("chat", {}).get("type") == "private":
        user = msg.get("from", {})
        print(f"💬 {user.get('first_name', '')} (id {user.get('id')}): {msg.get('text', '')!r}")
        api.call("sendMessage", chat_id=msg["chat"]["id"], **build_start_message(cfg, me["username"]))
        api.call("sendMessage", chat_id=msg["chat"]["id"], **build_gift_card(cfg))


def setup(api: TelegramAPI, cfg: Config) -> dict:
    me = api.call("getMe")
    print(f"🤖 Бот @{me['username']} запущен.")
    if not me.get("supports_inline_queries"):
        print("⚠️  Inline-режим выключен! В @BotFather: /setinline → выбери бота → введи подсказку.")
    api.call("deleteWebhook")
    for method, params in (
        ("setChatMenuButton", {"menu_button": {"type": "web_app", "text": "для тебя", "web_app": {"url": cfg.app_url}}}),
        ("setMyCommands", {"commands": [{"command": "start", "description": "открыть открытку"}]}),
    ):
        try:
            api.call(method, **params)
        except Exception as e:  # не критично
            print(f"⚠️  {method}: {e}")
    print(f"💌 В чате с Лизой напиши: @{me['username']}   (Ctrl+C — остановить)")
    return me


def main() -> None:
    cfg = Config.from_env(load_env(HERE / ".env"))
    api = TelegramAPI(cfg.token)
    me = setup(api, cfg)
    offset = None
    while True:
        try:
            params = {"timeout": 50, "allowed_updates": ["message", "inline_query"]}
            if offset is not None:
                params["offset"] = offset
            for upd in api.call("getUpdates", **params):
                offset = upd["update_id"] + 1
                try:
                    handle_update(api, cfg, me, upd)
                except Exception as e:  # одна ошибка не должна ронять бота
                    print(f"⚠️  {e}")
        except KeyboardInterrupt:
            print("\n👋 Бот остановлен.")
            return
        except (urllib.error.URLError, TimeoutError, OSError, RuntimeError) as e:
            print(f"⚠️  Нет связи с Telegram ({e}), повтор через 3 с…")
            time.sleep(3)


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    main()
