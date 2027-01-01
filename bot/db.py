"""
SQLite-хранилище пространства для двоих (bot/love.db).
Хранит:
  • wishes           — желания + ответы + статус
  • coupons          — купоны (базовые + добавленные)
  • moods            — история настроений
  • statuses         — текущее состояние обоих (kirill / liza)
  • daily_answers    — «Вопрос дня для двоих» (ответы открываются, когда ответили оба)
  • doodles          — общие мини-рисунки с холста (data-URL PNG)
  • dates            — копилка свиданий и планов
  • memories         — хроника моментов (от 11 сентября 2026)
  • events           — лента событий
  • kv               — настройки (записка, дата начала 2026-09-11, тепло, Геншин, французский, ID Лизы)
"""
from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime
from pathlib import Path

DEFAULT_START_DATE = "2026-09-11"

DEFAULT_COUPONS = [
    ("coffee", "☕", "Завтрак и любимый кофе", "Приготовлю или принесу в любое утро по первому слову"),
    ("movie", "🎬", "Вечер кино на твой выбор", "Фильм выбираешь ты, а я отвечаю за уют и вкусное"),
    ("hugs", "🤍", "Обнимашки без лимита", "Без срока годности и в любом настроении"),
    ("walk", "🌙", "Вечер-сюрприз", "Прогулка, тёплый вечер и всё, что ты любишь"),
]

DEFAULT_DATES = [
    ("🥐", "Вечер Франции дома", "Круассаны, французское кино и тёплый плед", "home"),
    ("✦", "Кооп-вечер в Геншине", "Погулять по Фонтейну, пофармить и поболтать обо всём", "games"),
    ("🌅", "Встретить закат вдвоём", "Горячий напиток, музыка и никуда не спешить", "walk"),
    ("📸", "Мини-фотосессия для нас", "Сохранить живые, настоящие кадры в нашу хронику", "walk"),
    ("🍝", "Приготовить ужин вместе", "Новая паста или десерт под спокойную музыку", "home"),
    ("🗼", "Поездка мечты вдвоём", "Однажды обязательно выпьем кофе с видом на Париж", "walk"),
]

DEFAULT_MEMORIES = [
    ("11 сен 2026", "Начало нашей истории", "День, с которого мы считаем наше время вместе."),
    ("Осень 2026", "Долгие разговоры", "Те вечера, когда время пролетает незаметно, а на душе спокойно."),
    ("Зима 2026", "Наш первый общий Новый год", "Итоги года, в котором ты стала главным человеком."),
]


def _now() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def _today() -> str:
    return datetime.now().strftime("%Y-%m-%d")


class LoveDB:
    def __init__(self, path: Path | str):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._init()

    def _conn(self) -> sqlite3.Connection:
        con = sqlite3.connect(str(self.path), timeout=15)
        con.row_factory = sqlite3.Row
        con.execute("PRAGMA journal_mode=WAL")
        return con

    def _init(self) -> None:
        with self._lock, self._conn() as con:
            con.executescript("""
                CREATE TABLE IF NOT EXISTS wishes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    created_at TEXT NOT NULL,
                    user_id INTEGER,
                    user_name TEXT,
                    text TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'new',
                    admin_reply TEXT DEFAULT '',
                    replied_at TEXT DEFAULT ''
                );

                CREATE TABLE IF NOT EXISTS coupons (
                    id TEXT PRIMARY KEY,
                    icon TEXT NOT NULL DEFAULT '🎟️',
                    title TEXT NOT NULL,
                    descr TEXT NOT NULL DEFAULT '',
                    status TEXT NOT NULL DEFAULT 'available',
                    is_custom INTEGER NOT NULL DEFAULT 0,
                    sort_order INTEGER NOT NULL DEFAULT 100,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS moods (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    created_at TEXT NOT NULL,
                    user_id INTEGER,
                    user_name TEXT,
                    mood_id TEXT NOT NULL,
                    mood_label TEXT NOT NULL,
                    note TEXT DEFAULT ''
                );

                CREATE TABLE IF NOT EXISTS statuses (
                    role TEXT PRIMARY KEY,
                    mood_id TEXT NOT NULL,
                    mood_label TEXT NOT NULL,
                    note TEXT DEFAULT '',
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS daily_answers (
                    day_key TEXT NOT NULL,
                    role TEXT NOT NULL,
                    question TEXT NOT NULL,
                    answer TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    PRIMARY KEY (day_key, role)
                );

                CREATE TABLE IF NOT EXISTS doodles (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    created_at TEXT NOT NULL,
                    role TEXT NOT NULL,
                    author TEXT NOT NULL,
                    caption TEXT DEFAULT '',
                    image_data TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS dates (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    created_at TEXT NOT NULL,
                    icon TEXT NOT NULL DEFAULT '✨',
                    title TEXT NOT NULL,
                    descr TEXT DEFAULT '',
                    category TEXT DEFAULT 'any',
                    author TEXT DEFAULT 'Кирилл',
                    status TEXT NOT NULL DEFAULT 'idea'
                );

                CREATE TABLE IF NOT EXISTS memories (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    created_at TEXT NOT NULL,
                    date_label TEXT NOT NULL DEFAULT '2026',
                    icon TEXT NOT NULL DEFAULT '•',
                    title TEXT NOT NULL,
                    text TEXT DEFAULT '',
                    author TEXT DEFAULT 'Кирилл'
                );

                CREATE TABLE IF NOT EXISTS events (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    created_at TEXT NOT NULL,
                    user_id INTEGER,
                    user_name TEXT,
                    event_type TEXT NOT NULL,
                    payload TEXT NOT NULL DEFAULT '{}'
                );

                CREATE TABLE IF NOT EXISTS kv (
                    k TEXT PRIMARY KEY,
                    v TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS tracks (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    created_at TEXT NOT NULL,
                    title TEXT NOT NULL,
                    artist TEXT NOT NULL DEFAULT '',
                    cover_url TEXT DEFAULT '',
                    source TEXT NOT NULL DEFAULT 'deezer',
                    audio_url TEXT DEFAULT '',
                    local_file TEXT DEFAULT '',
                    duration INTEGER NOT NULL DEFAULT 0,
                    is_full INTEGER NOT NULL DEFAULT 0,
                    added_by TEXT DEFAULT 'Кирилл'
                );

                CREATE TABLE IF NOT EXISTS ai_messages (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    created_at TEXT NOT NULL,
                    role TEXT NOT NULL,
                    mode TEXT NOT NULL DEFAULT 'chat',
                    sender TEXT NOT NULL,
                    content TEXT NOT NULL
                );
            """)
            # Безопасная миграция старой таблицы dates (добавляем category если нет)
            cols = {r["name"] for r in con.execute("PRAGMA table_info(dates)").fetchall()}
            if "category" not in cols:
                con.execute("ALTER TABLE dates ADD COLUMN category TEXT DEFAULT 'any'")

            now = _now()
            # Устанавливаем дату начала 2026-09-11 по умолчанию (3 месяца и 21 день на 2027-01-01)
            row = con.execute("SELECT v FROM kv WHERE k = 'start_date'").fetchone()
            if not row or not (row["v"] or "").strip():
                con.execute(
                    "INSERT INTO kv (k, v) VALUES ('start_date', ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v",
                    (DEFAULT_START_DATE,),
                )

            if con.execute("SELECT COUNT(*) FROM coupons").fetchone()[0] == 0:
                for idx, (cid, ico, title, descr) in enumerate(DEFAULT_COUPONS):
                    con.execute(
                        "INSERT INTO coupons (id, icon, title, descr, status, is_custom, sort_order, updated_at) "
                        "VALUES (?, ?, ?, ?, 'available', 0, ?, ?)",
                        (cid, ico, title, descr, idx, now),
                    )
            if con.execute("SELECT COUNT(*) FROM dates").fetchone()[0] == 0:
                for ico, title, descr, cat in DEFAULT_DATES:
                    con.execute(
                        "INSERT INTO dates (created_at, icon, title, descr, category, author, status) "
                        "VALUES (?, ?, ?, ?, ?, 'Кирилл', 'idea')",
                        (now, ico, title, descr, cat),
                    )
            if con.execute("SELECT COUNT(*) FROM memories").fetchone()[0] == 0:
                for dlabel, title, text in DEFAULT_MEMORIES:
                    con.execute(
                        "INSERT INTO memories (created_at, date_label, icon, title, text, author) "
                        "VALUES (?, ?, '•', ?, ?, 'Кирилл')",
                        (now, dlabel, title, text),
                    )

    # ---------------- KV ----------------

    def get_kv(self, key: str, default: str = "") -> str:
        with self._lock, self._conn() as con:
            row = con.execute("SELECT v FROM kv WHERE k = ?", (key,)).fetchone()
            return row["v"] if row else default

    def set_kv(self, key: str, value: str) -> None:
        with self._lock, self._conn() as con:
            con.execute("INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", (key, str(value)))

    def get_json(self, key: str, default):
        raw = self.get_kv(key, "")
        if not raw:
            return default
        try:
            return json.loads(raw)
        except json.JSONDecodeError:
            return default

    def set_json(self, key: str, value) -> None:
        self.set_kv(key, json.dumps(value, ensure_ascii=False))

    # ---------------- Двусторонние статусы ----------------

    def set_status(self, role: str, mood_id: str, mood_label: str, note: str = "",
                   user_id: int | None = None, user_name: str = "") -> dict:
        now = _now()
        clean_note = (note or "").strip()[:160]
        with self._lock, self._conn() as con:
            con.execute(
                "INSERT INTO statuses (role, mood_id, mood_label, note, updated_at) VALUES (?, ?, ?, ?, ?) "
                "ON CONFLICT(role) DO UPDATE SET mood_id=excluded.mood_id, mood_label=excluded.mood_label, "
                "note=excluded.note, updated_at=excluded.updated_at",
                (role, mood_id[:32], mood_label[:64], clean_note, now),
            )
            con.execute(
                "INSERT INTO moods (created_at, user_id, user_name, mood_id, mood_label, note) VALUES (?, ?, ?, ?, ?, ?)",
                (now, user_id, user_name or role, mood_id[:32], mood_label[:64], clean_note),
            )
        self.log_event("mood", {"role": role, "id": mood_id, "label": mood_label, "note": clean_note}, user_id, user_name)
        return {"role": role, "mood_id": mood_id, "mood_label": mood_label, "note": clean_note, "updated_at": now}

    def get_statuses(self) -> dict:
        with self._lock, self._conn() as con:
            rows = con.execute("SELECT * FROM statuses").fetchall()
            return {r["role"]: dict(r) for r in rows}

    # Обратная совместимость со старыми тестами
    def add_mood(self, mood_id: str, mood_label: str, note: str = "",
                 user_id: int | None = None, user_name: str = "Лиза") -> dict:
        res = self.set_status("liza", mood_id, mood_label, note, user_id, user_name)
        res["created_at"] = res["updated_at"]
        return res

    def last_mood(self) -> dict | None:
        with self._lock, self._conn() as con:
            r = con.execute("SELECT * FROM moods ORDER BY id DESC LIMIT 1").fetchone()
            return dict(r) if r else None

    # ---------------- Вопрос дня (слепое раскрытие) ----------------

    def save_daily_answer(self, day_key: str, role: str, question: str, answer: str,
                          user_id: int | None = None, user_name: str = "") -> dict:
        clean = (answer or "").strip()[:400]
        if not clean:
            raise ValueError("Пустой ответ")
        now = _now()
        with self._lock, self._conn() as con:
            con.execute(
                "INSERT INTO daily_answers (day_key, role, question, answer, created_at) VALUES (?, ?, ?, ?, ?) "
                "ON CONFLICT(day_key, role) DO UPDATE SET answer=excluded.answer, created_at=excluded.created_at",
                (day_key, role, question[:240], clean, now),
            )
        self.log_event("question_answer", {"day": day_key, "role": role, "question": question[:120], "answer": clean}, user_id, user_name)
        return self.get_daily_answers(day_key, viewer_role=role)

    def get_daily_answers(self, day_key: str | None = None, viewer_role: str = "liza") -> dict:
        dk = day_key or _today()
        with self._lock, self._conn() as con:
            rows = con.execute("SELECT * FROM daily_answers WHERE day_key = ?", (dk,)).fetchall()
        by_role = {r["role"]: dict(r) for r in rows}
        both_answered = "kirill" in by_role and "liza" in by_role
        other = "liza" if viewer_role == "kirill" else "kirill"
        return {
            "day_key": dk,
            "both_answered": both_answered,
            "my_answer": by_role.get(viewer_role, {}).get("answer", ""),
            "other_answered": other in by_role,
            # Ответ партнёра раскрывается ТОЛЬКО когда ответили оба!
            "other_answer": by_role.get(other, {}).get("answer", "") if both_answered else "",
            "kirill_answer": by_role.get("kirill", {}).get("answer", "") if both_answered else "",
            "liza_answer": by_role.get("liza", {}).get("answer", "") if both_answered else "",
        }

    # ---------------- Общий холст (рисунки) ----------------

    def add_doodle(self, role: str, author: str, image_data: str, caption: str = "") -> dict:
        if not image_data or not image_data.startswith("data:image/png;base64,") or len(image_data) > 180000:
            raise ValueError("Некорректный рисунок")
        now = _now()
        clean_cap = (caption or "").strip()[:100]
        with self._lock, self._conn() as con:
            cur = con.execute(
                "INSERT INTO doodles (created_at, role, author, caption, image_data) VALUES (?, ?, ?, ?, ?)",
                (now, role, author, clean_cap, image_data),
            )
            did = cur.lastrowid
            # Храним последние 12 рисунков, чтобы БД оставалась компактной
            con.execute("DELETE FROM doodles WHERE id NOT IN (SELECT id FROM doodles ORDER BY id DESC LIMIT 12)")
        self.log_event("doodle", {"id": did, "role": role, "caption": clean_cap}, user_name=author)
        return {"id": did, "created_at": now, "role": role, "author": author, "caption": clean_cap, "image_data": image_data}

    def list_doodles(self, limit: int = 6) -> list[dict]:
        with self._lock, self._conn() as con:
            rows = con.execute("SELECT * FROM doodles ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
            return [dict(r) for r in rows]

    def update_doodle(self, doodle_id: int, image_data: str = "", caption: str | None = None) -> dict | None:
        with self._lock, self._conn() as con:
            row = con.execute("SELECT * FROM doodles WHERE id = ?", (doodle_id,)).fetchone()
            if not row:
                return None
            new_img = row["image_data"]
            if image_data:
                if not image_data.startswith("data:image/png;base64,") or len(image_data) > 180000:
                    raise ValueError("Некорректный рисунок")
                new_img = image_data
            new_cap = row["caption"] if caption is None else (caption or "").strip()[:100]
            con.execute(
                "UPDATE doodles SET image_data = ?, caption = ?, created_at = ? WHERE id = ?",
                (new_img, new_cap, _now(), doodle_id),
            )
            updated = con.execute("SELECT * FROM doodles WHERE id = ?", (doodle_id,)).fetchone()
            return dict(updated) if updated else None

    def delete_doodle(self, doodle_id: int) -> None:
        with self._lock, self._conn() as con:
            con.execute("DELETE FROM doodles WHERE id = ?", (doodle_id,))

    # ---------------- Желания ----------------

    def add_wish(self, text: str, user_id: int | None = None, user_name: str = "Лиза") -> dict:
        clean = (text or "").strip()[:500]
        if not clean:
            raise ValueError("Пустое желание")
        now = _now()
        with self._lock, self._conn() as con:
            cur = con.execute(
                "INSERT INTO wishes (created_at, user_id, user_name, text, status) VALUES (?, ?, ?, ?, 'new')",
                (now, user_id, user_name or "Лиза", clean),
            )
            wid = cur.lastrowid
        self.log_event("wish", {"id": wid, "text": clean}, user_id=user_id, user_name=user_name)
        return self.get_wish(wid)

    def get_wish(self, wish_id: int) -> dict | None:
        with self._lock, self._conn() as con:
            row = con.execute("SELECT * FROM wishes WHERE id = ?", (wish_id,)).fetchone()
            return dict(row) if row else None

    def list_wishes(self, limit: int = 20) -> list[dict]:
        with self._lock, self._conn() as con:
            rows = con.execute("SELECT * FROM wishes ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
            return [dict(r) for r in rows]

    def set_wish_status(self, wish_id: int, status: str) -> dict | None:
        with self._lock, self._conn() as con:
            con.execute("UPDATE wishes SET status = ? WHERE id = ?", (status, wish_id))
        return self.get_wish(wish_id)

    def reply_wish(self, wish_id: int, reply_text: str) -> dict | None:
        now = _now()
        with self._lock, self._conn() as con:
            con.execute("UPDATE wishes SET admin_reply = ?, replied_at = ? WHERE id = ?", (reply_text.strip()[:500], now, wish_id))
        return self.get_wish(wish_id)

    def delete_wish(self, wish_id: int) -> None:
        with self._lock, self._conn() as con:
            con.execute("DELETE FROM wishes WHERE id = ?", (wish_id,))

    # ---------------- Купоны ----------------

    def list_coupons(self) -> list[dict]:
        with self._lock, self._conn() as con:
            rows = con.execute("SELECT * FROM coupons ORDER BY sort_order ASC, updated_at ASC").fetchall()
            return [
                {
                    "id": r["id"], "icon": r["icon"], "title": r["title"],
                    "desc": r["descr"], "status": r["status"],
                    "is_custom": bool(r["is_custom"]), "updated_at": r["updated_at"],
                }
                for r in rows
            ]

    def get_coupon(self, coupon_id: str) -> dict | None:
        with self._lock, self._conn() as con:
            r = con.execute("SELECT * FROM coupons WHERE id = ?", (coupon_id,)).fetchone()
            if not r:
                return None
            return {
                "id": r["id"], "icon": r["icon"], "title": r["title"],
                "desc": r["descr"], "status": r["status"], "is_custom": bool(r["is_custom"]),
            }

    def set_coupon_status(self, coupon_id: str, status: str) -> dict | None:
        with self._lock, self._conn() as con:
            con.execute("UPDATE coupons SET status = ?, updated_at = ? WHERE id = ?", (status, _now(), coupon_id))
        return self.get_coupon(coupon_id)

    def add_coupon(self, title: str, descr: str = "", icon: str = "💌") -> dict:
        clean_title = (title or "").strip()[:80]
        if not clean_title:
            raise ValueError("Пустое название купона")
        cid = f"c_{int(datetime.now().timestamp() * 1000) % 10000000}"
        now = _now()
        with self._lock, self._conn() as con:
            max_ord = con.execute("SELECT COALESCE(MAX(sort_order), 0) FROM coupons").fetchone()[0]
            con.execute(
                "INSERT INTO coupons (id, icon, title, descr, status, is_custom, sort_order, updated_at) "
                "VALUES (?, ?, ?, ?, 'available', 1, ?, ?)",
                (cid, icon or "💌", clean_title, (descr or "").strip()[:160], max_ord + 1, now),
            )
        return self.get_coupon(cid)

    def delete_coupon(self, coupon_id: str) -> None:
        with self._lock, self._conn() as con:
            con.execute("DELETE FROM coupons WHERE id = ?", (coupon_id,))

    # ---------------- Идеи свиданий ----------------

    def list_dates(self) -> list[dict]:
        with self._lock, self._conn() as con:
            rows = con.execute("SELECT * FROM dates ORDER BY CASE status WHEN 'want' THEN 0 WHEN 'idea' THEN 1 ELSE 2 END, id DESC").fetchall()
            return [
                {
                    "id": r["id"], "icon": r["icon"], "title": r["title"],
                    "desc": r["descr"], "category": r["category"] or "any",
                    "author": r["author"], "status": r["status"],
                }
                for r in rows
            ]

    def get_date(self, date_id: int) -> dict | None:
        with self._lock, self._conn() as con:
            r = con.execute("SELECT * FROM dates WHERE id = ?", (date_id,)).fetchone()
            if not r:
                return None
            return {
                "id": r["id"], "icon": r["icon"], "title": r["title"],
                "desc": r["descr"], "category": r["category"] or "any",
                "author": r["author"], "status": r["status"],
            }

    def add_date(self, title: str, descr: str = "", icon: str = "✨", author: str = "Лиза",
                 status: str = "want", category: str = "any") -> dict:
        clean = (title or "").strip()[:100]
        if not clean:
            raise ValueError("Пустое название свидания")
        now = _now()
        with self._lock, self._conn() as con:
            cur = con.execute(
                "INSERT INTO dates (created_at, icon, title, descr, category, author, status) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (now, icon or "✨", clean, (descr or "").strip()[:180], category or "any", author or "Лиза", status),
            )
            did = cur.lastrowid
        self.log_event("date_add", {"id": did, "title": clean, "author": author}, user_name=author)
        return self.get_date(did)

    def set_date_status(self, date_id: int, status: str) -> dict | None:
        with self._lock, self._conn() as con:
            con.execute("UPDATE dates SET status = ? WHERE id = ?", (status, date_id))
        return self.get_date(date_id)

    def delete_date(self, date_id: int) -> None:
        with self._lock, self._conn() as con:
            con.execute("DELETE FROM dates WHERE id = ?", (date_id,))

    # ---------------- Хроника моментов ----------------

    def list_memories(self, limit: int = 30) -> list[dict]:
        with self._lock, self._conn() as con:
            rows = con.execute("SELECT * FROM memories ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
            return [dict(r) for r in rows]

    def add_memory(self, title: str, text: str = "", date_label: str = "2027",
                   icon: str = "•", author: str = "Лиза") -> dict:
        clean_title = (title or "").strip()[:100]
        if not clean_title:
            raise ValueError("Пустой заголовок момента")
        now = _now()
        with self._lock, self._conn() as con:
            cur = con.execute(
                "INSERT INTO memories (created_at, date_label, icon, title, text, author) VALUES (?, ?, ?, ?, ?, ?)",
                (now, (date_label or "2027").strip()[:24], icon or "•", clean_title, (text or "").strip()[:400], author or "Лиза"),
            )
            mid = cur.lastrowid
        self.log_event("memory_add", {"id": mid, "title": clean_title, "author": author}, user_name=author)
        with self._lock, self._conn() as con:
            return dict(con.execute("SELECT * FROM memories WHERE id = ?", (mid,)).fetchone())

    def delete_memory(self, mem_id: int) -> None:
        with self._lock, self._conn() as con:
            con.execute("DELETE FROM memories WHERE id = ?", (mem_id,))

    # ---------------- Общий плейлист (музыка) ----------------

    def add_track(self, title: str, artist: str = "", cover_url: str = "", source: str = "deezer",
                  audio_url: str = "", local_file: str = "", duration: int = 0,
                  is_full: bool = False, added_by: str = "Кирилл") -> dict:
        clean_title = (title or "").strip()[:140]
        if not clean_title:
            raise ValueError("Пустое название трека")
        now = _now()
        with self._lock, self._conn() as con:
            cur = con.execute(
                "INSERT INTO tracks (created_at, title, artist, cover_url, source, audio_url, local_file, duration, is_full, added_by) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    now, clean_title, (artist or "").strip()[:120], (cover_url or "").strip()[:500],
                    (source or "deezer")[:24], (audio_url or "").strip()[:800],
                    (local_file or "").strip()[:260], max(0, int(duration or 0)),
                    1 if is_full else 0, (added_by or "Кирилл")[:40],
                ),
            )
            tid = cur.lastrowid
        self.log_event("track_add", {"id": tid, "title": clean_title, "artist": artist}, user_name=added_by)
        return self.get_track(tid)

    def get_track(self, track_id: int) -> dict | None:
        with self._lock, self._conn() as con:
            r = con.execute("SELECT * FROM tracks WHERE id = ?", (track_id,)).fetchone()
            return dict(r) if r else None

    def list_tracks(self, limit: int = 40) -> list[dict]:
        with self._lock, self._conn() as con:
            rows = con.execute("SELECT * FROM tracks ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
            return [dict(r) for r in rows]

    def set_track_local_file(self, track_id: int, local_file: str) -> None:
        with self._lock, self._conn() as con:
            con.execute("UPDATE tracks SET local_file = ? WHERE id = ?", (local_file, track_id))

    def delete_track(self, track_id: int) -> None:
        with self._lock, self._conn() as con:
            con.execute("DELETE FROM tracks WHERE id = ?", (track_id,))

    # ---------------- История ИИ-помощника ----------------

    def add_ai_message(self, role: str, mode: str, sender: str, content: str) -> dict:
        clean = (content or "").strip()[:3000]
        if not clean:
            raise ValueError("Пустое сообщение")
        now = _now()
        with self._lock, self._conn() as con:
            cur = con.execute(
                "INSERT INTO ai_messages (created_at, role, mode, sender, content) VALUES (?, ?, ?, ?, ?)",
                (now, role[:16], (mode or "chat")[:24], sender[:16], clean),
            )
            mid = cur.lastrowid
            # Храним последние 40 сообщений на пользователя
            con.execute(
                "DELETE FROM ai_messages WHERE role = ? AND id NOT IN "
                "(SELECT id FROM ai_messages WHERE role = ? ORDER BY id DESC LIMIT 40)",
                (role, role),
            )
        return {"id": mid, "created_at": now, "role": role, "mode": mode, "sender": sender, "content": clean}

    def list_ai_messages(self, role: str, limit: int = 24) -> list[dict]:
        with self._lock, self._conn() as con:
            rows = con.execute(
                "SELECT * FROM (SELECT * FROM ai_messages WHERE role = ? ORDER BY id DESC LIMIT ?) ORDER BY id ASC",
                (role, limit),
            ).fetchall()
            return [dict(r) for r in rows]

    def clear_ai_messages(self, role: str) -> None:
        with self._lock, self._conn() as con:
            con.execute("DELETE FROM ai_messages WHERE role = ?", (role,))

    # ---------------- События и состояние ----------------

    def log_event(self, event_type: str, payload: dict | None = None,
                  user_id: int | None = None, user_name: str = "") -> int:
        with self._lock, self._conn() as con:
            cur = con.execute(
                "INSERT INTO events (created_at, user_id, user_name, event_type, payload) VALUES (?, ?, ?, ?, ?)",
                (_now(), user_id, user_name or "", event_type, json.dumps(payload or {}, ensure_ascii=False)),
            )
            return cur.lastrowid

    def list_events(self, limit: int = 20) -> list[dict]:
        with self._lock, self._conn() as con:
            rows = con.execute("SELECT * FROM events ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
            out = []
            for r in rows:
                try:
                    pl = json.loads(r["payload"])
                except json.JSONDecodeError:
                    pl = {}
                out.append({
                    "id": r["id"], "created_at": r["created_at"],
                    "user_id": r["user_id"], "user_name": r["user_name"],
                    "event_type": r["event_type"], "payload": pl,
                })
            return out

    def record_genshin_pull(self, item_id: str, item_name: str, user_id: int | None = None, user_name: str = "") -> list[str]:
        pulled = self.get_json("genshin_pulled", [])
        if item_id and item_id not in pulled:
            pulled.append(item_id)
            self.set_json("genshin_pulled", pulled)
        count = int(self.get_kv("genshin_total", "0") or 0) + 1
        self.set_kv("genshin_total", str(count))
        self.log_event("genshin_pull", {"id": item_id, "name": item_name, "total": count}, user_id, user_name)
        return pulled

    def toggle_french_fav(self, idx: int, phrase: str, translation: str, user_id: int | None = None, user_name: str = "") -> tuple[bool, list[int]]:
        favs = self.get_json("french_favs", [])
        added = idx not in favs
        if added:
            favs.append(idx)
            self.log_event("french_fav", {"idx": idx, "fr": phrase, "ru": translation}, user_id, user_name)
        else:
            favs = [x for x in favs if x != idx]
        self.set_json("french_favs", favs)
        return added, favs

    def set_promise(self, idx: int, lit: bool, text: str = "", user_id: int | None = None, user_name: str = "") -> dict:
        promises = self.get_json("promises", {})
        promises[str(idx)] = bool(lit)
        self.set_json("promises", promises)
        if lit:
            self.log_event("promise", {"idx": idx, "text": text}, user_id, user_name)
        return promises

    def add_hug(self, delta: int = 1, user_id: int | None = None, user_name: str = "") -> int:
        total = int(self.get_kv("hugs", "0") or 0) + max(1, delta)
        self.set_kv("hugs", str(total))
        self.log_event("pulse", {"total": total}, user_id, user_name)
        return total

    def get_public_state(self, viewer_role: str = "liza", day_key: str | None = None) -> dict:
        """Состояние общего пространства для авторизованного партнёра."""
        return {
            "role": viewer_role,
            "admin_note": self.get_kv("admin_note", ""),
            "start_date": self.get_kv("start_date", DEFAULT_START_DATE) or DEFAULT_START_DATE,
            "statuses": self.get_statuses(),
            "last_mood": self.last_mood(),
            "daily": self.get_daily_answers(day_key or _today(), viewer_role=viewer_role),
            "doodles": self.list_doodles(limit=6),
            "tracks": self.list_tracks(limit=40),
            "ai_messages": self.list_ai_messages(viewer_role, limit=24),
            "coupons": self.list_coupons(),
            "dates": self.list_dates(),
            "memories": self.list_memories(limit=30),
            "wishes": [
                {
                    "id": w["id"], "text": w["text"], "status": w["status"],
                    "admin_reply": w["admin_reply"], "created_at": w["created_at"],
                }
                for w in self.list_wishes(limit=20)
            ],
            "hugs": int(self.get_kv("hugs", "0") or 0),
            "promises": self.get_json("promises", {}),
            "french_favs": self.get_json("french_favs", []),
            "genshin_pulled": self.get_json("genshin_pulled", []),
            "genshin_total": int(self.get_kv("genshin_total", "0") or 0),
            "avatars": {
                "kirill": self.get_kv("avatar_kirill_ver", ""),
                "liza": self.get_kv("avatar_liza_ver", ""),
            },
        }

    def get_stats(self) -> dict:
        with self._lock, self._conn() as con:
            wishes_total = con.execute("SELECT COUNT(*) FROM wishes").fetchone()[0]
            wishes_new = con.execute("SELECT COUNT(*) FROM wishes WHERE status = 'new'").fetchone()[0]
            coupons_active = con.execute("SELECT COUNT(*) FROM coupons WHERE status = 'active'").fetchone()[0]
            coupons_done = con.execute("SELECT COUNT(*) FROM coupons WHERE status = 'done'").fetchone()[0]
            dates_want = con.execute("SELECT COUNT(*) FROM dates WHERE status = 'want'").fetchone()[0]
            dates_done = con.execute("SELECT COUNT(*) FROM dates WHERE status = 'done'").fetchone()[0]
            memories_total = con.execute("SELECT COUNT(*) FROM memories").fetchone()[0]
            doodles_total = con.execute("SELECT COUNT(*) FROM doodles").fetchone()[0]
            visits = con.execute("SELECT COUNT(*) FROM events WHERE event_type = 'visit'").fetchone()[0]
            events_total = con.execute("SELECT COUNT(*) FROM events").fetchone()[0]
        return {
            "visits": visits,
            "events_total": events_total,
            "wishes_total": wishes_total,
            "wishes_new": wishes_new,
            "coupons_active": coupons_active,
            "coupons_done": coupons_done,
            "dates_want": dates_want,
            "dates_done": dates_done,
            "memories_total": memories_total,
            "doodles_total": doodles_total,
            "statuses": self.get_statuses(),
            "last_mood": self.last_mood(),
            "start_date": self.get_kv("start_date", DEFAULT_START_DATE) or DEFAULT_START_DATE,
            "hugs": int(self.get_kv("hugs", "0") or 0),
            "genshin_total": int(self.get_kv("genshin_total", "0") or 0),
            "genshin_unique": len(self.get_json("genshin_pulled", [])),
            "french_favs": len(self.get_json("french_favs", [])),
            "admin_note": self.get_kv("admin_note", ""),
            "liza_id": self.get_kv("liza_id", ""),
            "liza_name": self.get_kv("liza_name", ""),
        }
