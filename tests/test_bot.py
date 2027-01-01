# Запуск: python -m unittest discover -s tests -v
import base64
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
import music_api  # noqa: E402
import server  # noqa: E402


def make_cfg(**kw):
    base = dict(token="1:abc", app_url="https://x.netlify.app", app_link="https://t.me/b/liza", admin_id=777)
    base.update(kw)
    return bot.Config(**base)


def sign_init_data(user_dict: dict, bot_token: str) -> str:
    pairs = {"auth_date": "1700000000", "user": json.dumps(user_dict)}
    check = "\n".join(f"{k}={v}" for k, v in sorted(pairs.items()))
    secret = hmac.new(b"WebAppData", bot_token.encode("utf-8"), hashlib.sha256).digest()
    h = hmac.new(secret, check.encode("utf-8"), hashlib.sha256).hexdigest()
    return urllib.parse.urlencode({**pairs, "hash": h})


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

    def test_startapp_mini_app_links_never_expose_raw_browser_url(self):
        # Без Main Mini App — ссылка ведёт в бота внутри Telegram (?start=open), а не в браузер
        u_no_main = bot.build_tg_mini_app_link("silentaorta_bot", "https://noignore45.github.io/for-you/", False, "https://abc.lhr.life", "sec123")
        self.assertEqual(u_no_main, "https://t.me/silentaorta_bot?start=open")

        # С Main Mini App — ссылка открывает нативный Mini App в 1 тап и передаёт живой API в startapp
        u_main = bot.build_tg_mini_app_link("silentaorta_bot", "https://t.me/silentaorta_bot?startapp=liza", True, "https://abc.lhr.life", "sec123")
        self.assertTrue(u_main.startswith("https://t.me/silentaorta_bot?startapp=s1_"))
        param = urllib.parse.parse_qs(urllib.parse.urlsplit(u_main).query)["startapp"][0]
        b64 = param[3:] + "=" * ((4 - len(param[3:]) % 4) % 4)
        self.assertEqual(base64.urlsafe_b64decode(b64).decode("utf-8"), "https://abc.lhr.life|sec123")

    def test_env_and_bad_config(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / ".env"
            p.write_text('BOT_TOKEN=1:abc\nAPP_URL="https://a.app"\nADMIN_ID=5216996562\nALLOWED_USERNAMES=noignore1,cherby0\n', encoding="utf-8")
            cfg = bot.Config.from_env(bot.load_env(p))
        self.assertEqual(cfg.admin_id, 5216996562)
        self.assertTrue(cfg.is_admin(5216996562))
        self.assertFalse(cfg.is_admin(999))
        self.assertIn("cherby0", cfg.allowed_usernames)
        with self.assertRaises(SystemExit):
            bot.Config.from_env({"BOT_TOKEN": "x", "APP_URL": "https://a"})


class DatabaseAndApiTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = db_mod.LoveDB(Path(self.tmp.name) / "test.db")
        self._orig_avatars = server.AVATARS_DIR
        self._orig_music = server.MUSIC_DIR
        server.AVATARS_DIR = Path(self.tmp.name) / "avatars"
        server.MUSIC_DIR = Path(self.tmp.name) / "music"

    def tearDown(self):
        server.AVATARS_DIR = self._orig_avatars
        server.MUSIC_DIR = self._orig_music
        self.tmp.cleanup()

    def test_tracks_and_ai_messages_db_and_download(self):
        tr = self.db.add_track("Papaoutai", "Stromae", "", "telegram", "", "", 232, True, "Кирилл")
        self.assertEqual(tr["title"], "Papaoutai")
        self.assertEqual(len(self.db.list_tracks()), 1)
        server.MUSIC_DIR.mkdir(parents=True, exist_ok=True)
        fake_mp3 = b"ID3" + b"\x00" * 4096
        (server.MUSIC_DIR / f"track_{tr['id']}.mp3").write_bytes(fake_mp3)
        self.db.set_track_local_file(tr["id"], f"track_{tr['id']}.mp3")

        self.db.add_ai_message("liza", "french", "user", "Привет")
        self.db.add_ai_message("liza", "french", "assistant", "Bonjour!")
        self.assertEqual(len(self.db.list_ai_messages("liza")), 2)
        self.assertEqual(len(self.db.list_ai_messages("kirill")), 0)
        self.assertEqual(music_api.safe_filename("Stromae", "Papaoutai?", ".mp3"), "Stromae - Papaoutai.mp3")

        srv = server.start_api_server(0, self.db, "secret_k", "1:tok", 5216996562, lambda *a: None)
        port = srv.server_address[1]
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/music/download/{tr['id']}?k=secret_k", timeout=5) as r:
                self.assertEqual(r.read(), fake_mp3)
                self.assertIn("attachment", r.headers.get("Content-Disposition", ""))

            # HTTP 206 Partial Content (Range) для стриминга аудио
            req_rng = urllib.request.Request(
                f"http://127.0.0.1:{port}/api/music/stream/{tr['id']}?k=secret_k&proxy=1",
                headers={"Range": "bytes=0-1023"},
            )
            with urllib.request.urlopen(req_rng, timeout=5) as r2:
                self.assertEqual(r2.status, 206)
                self.assertEqual(len(r2.read()), 1024)
                self.assertIn("bytes 0-1023/", r2.headers.get("Content-Range", ""))

            # Без AI_API_KEY -> 503 ai_not_configured
            req_ai = urllib.request.Request(
                f"http://127.0.0.1:{port}/api/ai/chat",
                data=json.dumps({"prompt": "Привет", "mode": "chat", "key": "secret_k"}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
            )
            with self.assertRaises(urllib.error.HTTPError) as ctx:
                urllib.request.urlopen(req_ai, timeout=5)
            self.assertEqual(ctx.exception.code, 503)

            # /api/music/recommendations без авторизации -> 403
            with self.assertRaises(urllib.error.HTTPError) as ctx_vk:
                urllib.request.urlopen(f"http://127.0.0.1:{port}/api/music/recommendations", timeout=5)
            self.assertEqual(ctx_vk.exception.code, 403)

            # Добавление VK-трека по схеме vk://owner_id_audio_id
            req_vk = urllib.request.Request(
                f"http://127.0.0.1:{port}/api/event",
                data=json.dumps({
                    "type": "track_add",
                    "payload": {
                        "title": "Малый повзрослел", "artist": "Макс Корж",
                        "audio_url": "vk://371745449_456392423", "source": "vk", "is_full": True, "duration": 215,
                    },
                    "key": "secret_k",
                }).encode("utf-8"),
                headers={"Content-Type": "application/json"},
            )
            with urllib.request.urlopen(req_vk, timeout=5) as r:
                res_vk = json.loads(r.read().decode("utf-8"))
            self.assertTrue(res_vk["ok"])
            self.assertEqual(res_vk["track"]["source"], "vk")
            self.assertEqual(res_vk["track"]["is_full"], 1)
        finally:
            srv.shutdown()
            srv.server_close()

    def test_vk_music_normalization_and_config(self):
        self.assertFalse(music_api.is_vk_configured({}))
        self.assertTrue(music_api.is_vk_configured({"token": "vk1.a.test"}))
        self.assertTrue(music_api.is_vk_configured({"api_url": "http://127.0.0.1:8000"}))

        # Формат прямого VK API (audio.search)
        direct_norm = music_api._normalize_vk_api_items([{
            "owner_id": 371745449, "id": 456392423, "title": "Шантаж", "artist": "Макс Корж",
            "duration": 190, "album": {"thumb": {"photo_600": "https://img/600.jpg"}},
        }])
        self.assertEqual(direct_norm[0]["audio_url"], "vk://371745449_456392423")
        self.assertEqual(direct_norm[0]["cover_url"], "https://img/600.jpg")
        self.assertTrue(direct_norm[0]["is_full"])

        # Формат внешнего сервера TraftG/vk-music-bot-api
        ext_norm = music_api._normalize_vk_api_items([{
            "id": "-2000123_987654", "title": "Alors on danse", "artist": "Stromae",
            "duration": 206, "cover_url": "https://img/c.jpg",
        }])
        self.assertEqual(ext_norm[0]["audio_url"], "vk://-2000123_987654")
        self.assertEqual(ext_norm[0]["source"], "vk")
        self.assertIsNotNone(music_api.find_ffmpeg())

    def test_default_start_date_and_empty_upgrade(self):
        self.assertEqual(self.db.get_kv("start_date"), "2026-09-11")
        # Проверяем, что пустая строка в старой БД обновляется при повторной инициализации
        self.db.set_kv("start_date", "")
        db2 = db_mod.LoveDB(self.db.path)
        self.assertEqual(db2.get_kv("start_date"), "2026-09-11")

    def test_strict_two_person_role_resolution(self):
        allow_ids = {5216996562}
        allow_names = {"noignore1", "cherby0"}
        self.assertEqual(
            server.resolve_user_role({"id": 5216996562, "username": "NoIgnore1"}, 5216996562, allow_ids, allow_names, self.db),
            "kirill",
        )
        self.assertEqual(
            server.resolve_user_role({"id": 8888, "username": "Cherby0", "first_name": "Лиза"}, 5216996562, allow_ids, allow_names, self.db),
            "liza",
        )
        # ID Лизы должен сохраниться в БД, чтобы она пускалась даже при смене username
        self.assertEqual(self.db.get_kv("liza_id"), "8888")
        self.assertEqual(
            server.resolve_user_role({"id": 8888, "username": "renamed"}, 5216996562, allow_ids, allow_names, self.db),
            "liza",
        )
        # Посторонний -> None
        self.assertIsNone(
            server.resolve_user_role({"id": 12345, "username": "stranger"}, 5216996562, allow_ids, allow_names, self.db)
        )

    def test_blind_reveal_daily_question_and_doodles(self):
        # Сначала отвечает Лиза — Кирилл не видит её ответ, пока сам не ответит
        d_liza = self.db.save_daily_answer("2027-01-01", "liza", "О чём мечтаешь?", "Улететь в Париж", 888, "Лиза")
        self.assertFalse(d_liza["both_answered"])
        self.assertEqual(d_liza["my_answer"], "Улететь в Париж")
        self.assertEqual(d_liza["other_answer"], "")

        view_kirill_before = self.db.get_daily_answers("2027-01-01", viewer_role="kirill")
        self.assertFalse(view_kirill_before["both_answered"])
        self.assertTrue(view_kirill_before["other_answered"])
        self.assertEqual(view_kirill_before["other_answer"], "")

        # Отвечает Кирилл — оба ответа раскрываются!
        d_kirill = self.db.save_daily_answer("2027-01-01", "kirill", "О чём мечтаешь?", "Готовить завтрак вместе", 5216996562, "Кирилл")
        self.assertTrue(d_kirill["both_answered"])
        self.assertEqual(d_kirill["other_answer"], "Улететь в Париж")
        self.assertEqual(d_kirill["my_answer"], "Готовить завтрак вместе")

        # Общий холст (рисунки: добавление, редактирование, удаление)
        png = "data:image/png;base64," + base64.b64encode(b"\x89PNG\r\n\x1a\nfake").decode("ascii")
        png2 = "data:image/png;base64," + base64.b64encode(b"\x89PNG\r\n\x1a\nedited").decode("ascii")
        dod = self.db.add_doodle("liza", "Лиза", png, "сердечко")
        self.assertEqual(dod["caption"], "сердечко")
        self.assertEqual(len(self.db.list_doodles()), 1)
        upd = self.db.update_doodle(dod["id"], png2, "обновлённое сердечко")
        self.assertEqual(upd["caption"], "обновлённое сердечко")
        self.assertEqual(upd["image_data"], png2)
        self.db.delete_doodle(dod["id"])
        self.assertEqual(len(self.db.list_doodles()), 0)

    def test_lrc_lyrics_parser(self):
        lrc = "[00:19.49]Затянись мною в последний раз\n[00:21.86][01:05.5]Повторяющаяся строка\n[ti:Название]"
        parsed = music_api.parse_lrc(lrc)
        self.assertEqual(len(parsed), 3)
        self.assertEqual(parsed[0]["t"], 19.49)
        self.assertEqual(parsed[0]["text"], "Затянись мною в последний раз")
        self.assertEqual(parsed[1]["t"], 21.86)
        self.assertEqual(parsed[2]["t"], 65.5)

    def test_universal_translator_languages_and_chunking(self):
        for code in ("auto", "ru", "fr", "en", "ja", "ko", "de", "es", "it", "zh-CN", "tr", "ar"):
            self.assertIn(code, music_api.SUPPORTED_LANGS)
        # Короткий текст остаётся одним чанком
        self.assertEqual(music_api._split_chunks("Привет мир", max_len=420), ["Привет мир"])
        # Длинный текст из нескольких предложений делится без потери слов
        long_text = " ".join(f"Предложение номер {i} про любовь и Париж." for i in range(25))
        chunks = music_api._split_chunks(long_text, max_len=200)
        self.assertGreater(len(chunks), 2)
        self.assertTrue(all(len(c) <= 200 for c in chunks))
        self.assertEqual(" ".join(chunks), long_text)
        # Длинная строка без знаков препинания тоже не теряет слова
        no_punct = " ".join(f"слово{i}" for i in range(80))
        chunks2 = music_api._split_chunks(no_punct, max_len=120)
        self.assertTrue(all(len(c) <= 120 for c in chunks2))
        self.assertEqual(" ".join(chunks2), no_punct)
        # Одинаковые исходный и целевой языки возвращаются мгновенно без HTTP
        same = music_api.translate_text("Bonjour", source="fr", target="fr")
        self.assertEqual(same["translated"], "Bonjour")
        self.assertEqual(same["detected"], "fr")

    def test_db_wishes_coupons_genshin_french_and_admin_views(self):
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

        self.db.set_status("kirill", "warm", "Спокойно", "думаю о тебе", 777, "Кирилл")
        m = self.db.add_mood("miss", "Скучаю", "приезжай скорее", 101, "Лиза")
        self.assertEqual(m["mood_id"], "miss")
        d = self.db.add_date("Пикник в парке", "С круассанами", "🥐", "Лиза", "want", "walk")
        self.db.set_date_status(d["id"], "done")
        mem = self.db.add_memory("Первый снег 2026", "Было волшебно", "Ноябрь 2026", "•", "Лиза")
        self.assertEqual(mem["title"], "Первый снег 2026")

        st = self.db.get_public_state("liza")
        self.assertEqual(st["hugs"], 2)
        self.assertEqual(st["statuses"]["kirill"]["mood_id"], "warm")
        self.assertEqual(st["statuses"]["liza"]["mood_id"], "miss")
        self.assertEqual(st["wishes"][0]["admin_reply"], "Полетим обязательно!")
        self.assertTrue(any(c["title"] == "Массаж" and c["status"] == "active" for c in st["coupons"]))
        self.assertTrue(any(x["title"] == "Пикник в парке" and x["status"] == "done" for x in st["dates"]))
        self.assertTrue(any(x["title"] == "Первый снег 2026" for x in st["memories"]))

        # Админка рендерится без ошибок
        self.assertIn("Админ нашей любви", bot.build_admin_home(self.db, "https://x", True)["text"])
        self.assertIn("круассан", bot.build_wishes_view(self.db)["text"])
        self.assertIn("Массаж", bot.build_coupons_view(self.db)["text"])
        self.assertIn("Пикник", bot.build_dates_view(self.db)["text"])
        self.assertIn("Первый снег 2026", bot.build_memories_view(self.db)["text"])
        self.assertIn("Фонтейн", bot.build_events_view(self.db)["text"])

    def test_http_api_access_control_avatars_and_two_way_notifications(self):
        notified = []
        tok = "1:tok_secret"
        srv = server.start_api_server(
            0, self.db, "secret_k", tok, 5216996562,
            lambda txt, kb, target=None: notified.append((txt, kb, target)),
            allowed_ids={5216996562},
            allowed_usernames={"noignore1", "cherby0"},
        )
        port = srv.server_address[1]
        try:
            # 1. Без ключа -> 403
            with self.assertRaises(urllib.error.HTTPError) as ctx:
                urllib.request.urlopen(f"http://127.0.0.1:{port}/api/state", timeout=5)
            self.assertEqual(ctx.exception.code, 403)

            # 2. Посторонний Telegram-пользователь с валидной подписью initData -> всё равно 403!
            stranger_init = sign_init_data({"id": 99999, "username": "evil_stranger"}, tok)
            req_stranger = urllib.request.Request(
                f"http://127.0.0.1:{port}/api/state",
                headers={"X-Telegram-Init-Data": stranger_init},
            )
            with self.assertRaises(urllib.error.HTTPError) as ctx2:
                urllib.request.urlopen(req_stranger, timeout=5)
            self.assertEqual(ctx2.exception.code, 403)

            # 3. Лиза (@cherby0) с валидным initData -> 200, role='liza', liza_id сохраняется
            liza_init = sign_init_data({"id": 4444, "username": "cherby0", "first_name": "Лиза"}, tok)
            req_liza = urllib.request.Request(
                f"http://127.0.0.1:{port}/api/state",
                headers={"X-Telegram-Init-Data": liza_init},
            )
            with urllib.request.urlopen(req_liza, timeout=5) as r:
                st_liza = json.loads(r.read().decode("utf-8"))
            self.assertTrue(st_liza["ok"])
            self.assertEqual(st_liza["role"], "liza")
            self.assertEqual(self.db.get_kv("liza_id"), "4444")

            # 4. Двусторонний жест: Кирилл отправляет прикосновение -> уведомление уходит Лизе (4444)!
            kirill_init = sign_init_data({"id": 5216996562, "username": "NoIgnore1", "first_name": "Кирилл"}, tok)
            req_gest = urllib.request.Request(
                f"http://127.0.0.1:{port}/api/event",
                data=json.dumps({"type": "gesture", "payload": {"label": "Обнять"}}).encode("utf-8"),
                headers={"Content-Type": "application/json", "X-Telegram-Init-Data": kirill_init},
            )
            with urllib.request.urlopen(req_gest, timeout=5) as r:
                res_g = json.loads(r.read().decode("utf-8"))
            self.assertTrue(res_g["ok"])
            self.assertEqual(notified[-1][2], 4444)

            # 5. Загрузка аватарки и проверка её отдачи (200 с ключом, 403 без ключа)
            fake_jpg = b"\xff\xd8\xff\xe0TESTJPEG"
            data_url = "data:image/jpeg;base64," + base64.b64encode(fake_jpg).decode("ascii")
            req_av = urllib.request.Request(
                f"http://127.0.0.1:{port}/api/event",
                data=json.dumps({"type": "avatar_upload", "payload": {"role": "kirill", "image": data_url}}).encode("utf-8"),
                headers={"Content-Type": "application/json", "X-Telegram-Init-Data": kirill_init},
            )
            with urllib.request.urlopen(req_av, timeout=5) as r:
                res_av = json.loads(r.read().decode("utf-8"))
            self.assertTrue(res_av["ok"])
            self.assertTrue(res_av["ver"])

            with self.assertRaises(urllib.error.HTTPError) as ctx3:
                urllib.request.urlopen(f"http://127.0.0.1:{port}/api/avatar/kirill", timeout=5)
            self.assertEqual(ctx3.exception.code, 403)

            with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/avatar/kirill?k=secret_k", timeout=5) as r:
                self.assertEqual(r.read(), fake_jpg)
        finally:
            srv.shutdown()
            srv.server_close()

    def test_telegram_init_data_hmac(self):
        token = "123:test_secret"
        init_data = sign_init_data({"id": 555, "first_name": "Liza"}, token)
        user = server.verify_telegram_init_data(init_data, token)
        self.assertEqual(user["id"], 555)
        self.assertIsNone(server.verify_telegram_init_data(init_data + "bad", token))


if __name__ == "__main__":
    unittest.main()
