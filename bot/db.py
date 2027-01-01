"""
SQLite-хранилище бота «Админ нашей любви» (bot/love.db).
Сохраняет желания Лизы (и ответы Кирилла на них), купоны (включая кастомные),
крутки Геншина, любимые фразы на французском, обещания, счётчик тепла и ленту действий.
"""
from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime
from pathlib import Path

DEFAULT_COUPONS = [
    ("coffee", "☕", "Завтрак и любимый кофе", "Приготовлю или принесу в любое утро по первому слову"),
    ("movie", "🎬", "Вечер кино на твой выбор", "Выбираешь фильм и вкусняшки, а я обнимаю весь вечер"),
    ("hugs", "🤍", "Обнимашки без лимита", "Действует 24/7, без срока годности и в любом настроении"),
    ("walk", "🌙", "Свидание-сюрприз", "Прогулка, тёплый вечер и всё, что ты любишь"),
]


def _now() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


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
            """)
            # Инициализируем базовые купоны, если таблица пуста
            cnt = con.execute("SELECT COUNT(*) FROM coupons").fetchone()[0]
            if cnt == 0:
                now = _now()
                for idx, (cid, ico, title, descr) in enumerate(DEFAULT_COUPONS):
                    con.execute(
                        "INSERT INTO coupons (id, icon, title, descr, status, is_custom, sort_order, updated_at) "
                        "VALUES (?, ?, ?, ?, 'available', 0, ?, ?)",
                        (cid, ico, title, descr, idx, now),
                    )

    # ---------------- KV настройки ----------------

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
            con.execute(
                "UPDATE wishes SET admin_reply = ?, replied_at = ? WHERE id = ?",
                (reply_text.strip()[:500], now, wish_id),
            )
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
                    "id": r["id"],
                    "icon": r["icon"],
                    "title": r["title"],
                    "desc": r["descr"],
                    "status": r["status"],
                    "is_custom": bool(r["is_custom"]),
                    "updated_at": r["updated_at"],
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
                    "id": r["id"],
                    "created_at": r["created_at"],
                    "user_id": r["user_id"],
                    "user_name": r["user_name"],
                    "event_type": r["event_type"],
                    "payload": pl,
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

    def get_public_state(self) -> dict:
        """Состояние, которое подгружает мини-апп Лизы при открытии."""
        return {
            "admin_note": self.get_kv("admin_note", ""),
            "coupons": self.list_coupons(),
            "wishes": [
                {
                    "id": w["id"],
                    "text": w["text"],
                    "status": w["status"],
                    "admin_reply": w["admin_reply"],
                    "created_at": w["created_at"],
                }
                for w in self.list_wishes(limit=12)
            ],
            "hugs": int(self.get_kv("hugs", "0") or 0),
            "promises": self.get_json("promises", {}),
            "french_favs": self.get_json("french_favs", []),
            "genshin_pulled": self.get_json("genshin_pulled", []),
            "genshin_total": int(self.get_kv("genshin_total", "0") or 0),
        }

    def get_stats(self) -> dict:
        """Сводка для админ-панели Кирилла."""
        with self._lock, self._conn() as con:
            wishes_total = con.execute("SELECT COUNT(*) FROM wishes").fetchone()[0]
            wishes_new = con.execute("SELECT COUNT(*) FROM wishes WHERE status = 'new'").fetchone()[0]
            coupons_active = con.execute("SELECT COUNT(*) FROM coupons WHERE status = 'active'").fetchone()[0]
            coupons_done = con.execute("SELECT COUNT(*) FROM coupons WHERE status = 'done'").fetchone()[0]
            visits = con.execute("SELECT COUNT(*) FROM events WHERE event_type = 'visit'").fetchone()[0]
            events_total = con.execute("SELECT COUNT(*) FROM events").fetchone()[0]
        return {
            "visits": visits,
            "events_total": events_total,
            "wishes_total": wishes_total,
            "wishes_new": wishes_new,
            "coupons_active": coupons_active,
            "coupons_done": coupons_done,
            "hugs": int(self.get_kv("hugs", "0") or 0),
            "genshin_total": int(self.get_kv("genshin_total", "0") or 0),
            "genshin_unique": len(self.get_json("genshin_pulled", [])),
            "french_favs": len(self.get_json("french_favs", [])),
            "admin_note": self.get_kv("admin_note", ""),
            "liza_id": self.get_kv("liza_id", ""),
            "liza_name": self.get_kv("liza_name", ""),
        }
