# Запуск: python -m unittest discover -s tests -v
import hashlib
import hmac
import json
import sys
import tempfile
import unittest
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "bot"))
import bot  # noqa: E402
import db as db_mod  # noqa: E402
import server  # noqa: E402


def make_cfg(**kw):
    base = dict(token="1:abc", app_url="https://x.netlify.app", app_link="https://t.me/b/liza", admin_id=777)
    base.update(kw)
    return bot.Config(**base)


class BotLogicTests(unittest.TestCase):
    def test_start_is_clean_without_greeting_wall(self):
        msg = bot.build_start_message(make_cfg(), "my_bot", "https://x.netlify.app?api=https://a")
        self.assertEqual(msg["text"], "для тебя 🤍")
        self.assertEqual(msg["reply_markup"]["inline_keyboard"][0][0]["web_app"]["url"], "https://x.netlify.app?api=https://a")

    def test_inline_and_gift_card(self):
        res = bot.build_inline_results("", make_cfg())
        self.assertEqual(res[0]["input_message_content"]["message_text"], "для тебя 🤍")
        self.assertEqual(res[0]["reply_markup"]["inline_keyboard"][0][0]["url"], "https://t.me/b/liza")
        card = bot.build_gift_card(make_cfg())
        self.assertEqual(card["text"], "для тебя 🤍")

    def test_live_url_builder(self):
        u = bot.build_live_app_url("https://noignore45.github.io/for-you/", "https://abc.lhr.life/", "sec123")
        self.assertIn("api=https%3A%2F%2Fabc.lhr.life", u)
        self.assertIn("k=sec123", u)

    def test_apply_main_app_link(self):
        cfg = make_cfg(app_link="https://x.netlify.app")
        self.assertFalse(bot.apply_main_app_link(cfg, {"username": "b", "has_main_web_app": False}))
        self.assertTrue(bot.apply_main_app_link(cfg, {"username": "b", "has_main_web_app": True}))
        self.assertEqual(cfg.app_link, "https://t.me/b?startapp=liza")

    def test_env_and_bad_config(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / ".env"
            p.write_text('BOT_TOKEN=1:abc\nAPP_URL="https://a.app"\nADMIN_ID=5216996562\n', encoding="utf-8")
            cfg = bot.Config.from_env(bot.load_env(p))
        self.assertEqual(cfg.admin_id, 5216996562)
        self.assertTrue(cfg.is_admin(5216996562))
        self.assertFalse(cfg.is_admin(999))
        with self.assertRaises(SystemExit):
            bot.Config.from_env({"BOT_TOKEN": "x", "APP_URL": "https://a"})


class DatabaseAndApiTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = db_mod.LoveDB(Path(self.tmp.name) / "test.db")

    def tearDown(self):
        self.tmp.cleanup()

    def test_db_wishes_coupons_genshin_french(self):
        w = self.db.add_wish("Хочу круассан в Париже", 101, "Лиза")
        self.assertEqual(w["status"], "new")
        self.db.reply_wish(w["id"], "Полетим обязательно!")
        self.db.set_wish_status(w["id"], "done")
        w2 = self.db.get_wish(w["id"])
        self.assertEqual(w2["status"], "done")
        self.assertEqual(w2["admin_reply"], "Полетим обязательно!")

        custom = self.db.add_coupon("Массаж", "В любой вечер", "🎀")
        self.assertTrue(custom["is_custom"])
        self.db.set_coupon_status(custom["id"], "active")

        pulled = self.db.record_genshin_pull("fontaine", "Билет в Фонтейн", 101, "Лиза")
        self.assertIn("fontaine", pulled)
        added, favs = self.db.toggle_french_fav(0, "Tu es mon étoile", "Ты звезда", 101, "Лиза")
        self.assertTrue(added)
        self.assertEqual(favs, [0])
        self.assertEqual(self.db.add_hug(2, 101, "Лиза"), 2)

        # Новые сущности Хаба: настроение, свидания, моменты, дата начала
        m = self.db.add_mood("miss", "🥺 Скучаю по тебе", "приезжай скорее", 101, "Лиза")
        self.assertEqual(m["mood_id"], "miss")
        d = self.db.add_date("Пикник в парке", "С круассанами", "🥐", "Лиза", "want")
        self.db.set_date_status(d["id"], "done")
        mem = self.db.add_memory("Первый снег 2026", "Было волшебно", "Ноябрь 2026", "❄️", "Лиза")
        self.assertEqual(mem["title"], "Первый снег 2026")
        self.db.set_kv("start_date", "2026-04-12")

        st = self.db.get_public_state()
        self.assertEqual(st["hugs"], 2)
        self.assertEqual(st["start_date"], "2026-04-12")
        self.assertEqual(st["last_mood"]["mood_id"], "miss")
        self.assertEqual(st["wishes"][0]["admin_reply"], "Полетим обязательно!")
        self.assertTrue(any(c["title"] == "Массаж" and c["status"] == "active" for c in st["coupons"]))
        self.assertTrue(any(x["title"] == "Пикник в парке" and x["status"] == "done" for x in st["dates"]))
        self.assertTrue(any(x["title"] == "Первый снег 2026" for x in st["memories"]))

        # Проверяем вьюхи админки без ошибок
        self.assertIn("Админ нашей любви", bot.build_admin_home(self.db, "https://x", True)["text"])
        self.assertIn("круассан", bot.build_wishes_view(self.db)["text"])
        self.assertIn("Массаж", bot.build_coupons_view(self.db)["text"])
        self.assertIn("Пикник", bot.build_dates_view(self.db)["text"])
        self.assertIn("Первый снег 2026", bot.build_memories_view(self.db)["text"])
        self.assertIn("Фонтейн", bot.build_events_view(self.db)["text"])

    def test_http_api_and_notifications(self):
        notified = []
        srv = server.start_api_server(0, self.db, "secret_k", "1:tok", 777, lambda txt, kb: notified.append((txt, kb)))
        port = srv.server_address[1]
        try:
            # Без ключа -> 403
            with self.assertRaises(urllib.error.HTTPError) as ctx:
                urllib.request.urlopen(f"http://127.0.0.1:{port}/api/state", timeout=5)
            self.assertEqual(ctx.exception.code, 403)

            # Отправка желания -> сохранение в БД + уведомление админу с кнопками!
            req = urllib.request.Request(
                f"http://127.0.0.1:{port}/api/event",
                data=json.dumps({"type": "wish", "payload": {"text": "Увидеть море"}, "key": "secret_k"}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
            )
            with urllib.request.urlopen(req, timeout=5) as r:
                res = json.loads(r.read().decode("utf-8"))
            self.assertTrue(res["ok"])
            self.assertEqual(res["wish"]["text"], "Увидеть море")
            self.assertEqual(len(notified), 1)
            self.assertIn("Увидеть море", notified[0][0])
            self.assertIsNotNone(notified[0][1])

            # Получение состояния
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/state?k=secret_k", timeout=5) as r:
                st = json.loads(r.read().decode("utf-8"))
            self.assertTrue(st["ok"])
            self.assertEqual(st["state"]["wishes"][0]["text"], "Увидеть море")
        finally:
            srv.shutdown()
            srv.server_close()

    def test_telegram_init_data_hmac(self):
        token = "123:test_secret"
        user_json = json.dumps({"id": 555, "first_name": "Liza"})
        pairs = {"auth_date": "1700000000", "user": user_json}
        check = "\n".join(f"{k}={v}" for k, v in sorted(pairs.items()))
        secret = hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
        h = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
        init_data = urllib.parse.urlencode({**pairs, "hash": h})
        user = server.verify_telegram_init_data(init_data, token)
        self.assertEqual(user["id"], 555)
        self.assertIsNone(server.verify_telegram_init_data(init_data + "bad", token))


if __name__ == "__main__":
    unittest.main()
