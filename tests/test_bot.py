# Запуск: python -m unittest discover -s tests
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "bot"))
import bot  # noqa: E402


def make_cfg(**kw):
    base = dict(token="1:abc", app_url="https://x.netlify.app", app_link="https://t.me/b/liza")
    base.update(kw)
    return bot.Config(**base)


class InlineTests(unittest.TestCase):
    def test_default_text_and_button(self):
        res = bot.build_inline_results("", make_cfg())
        self.assertEqual(len(res), 1)
        self.assertEqual(res[0]["input_message_content"]["message_text"], "для тебя 🤍")
        btn = res[0]["reply_markup"]["inline_keyboard"][0][0]
        self.assertEqual(btn, {"text": "открыть", "url": "https://t.me/b/liza"})

    def test_custom_text(self):
        res = bot.build_inline_results("  люблю тебя  ", make_cfg())
        self.assertEqual(res[0]["input_message_content"]["message_text"], "люблю тебя")

    def test_start_uses_web_app(self):
        msg = bot.build_start_message(make_cfg(), "my_bot")
        self.assertEqual(msg["reply_markup"]["inline_keyboard"][0][0]["web_app"]["url"], "https://x.netlify.app")
        self.assertIn("@my_bot", msg["text"])

    def test_gift_card_forwardable(self):
        card = bot.build_gift_card(make_cfg())
        self.assertEqual(card["text"], "для тебя 🤍")
        self.assertEqual(card["reply_markup"]["inline_keyboard"][0][0]["url"], "https://t.me/b/liza")

    def test_apply_main_app_link(self):
        cfg = make_cfg(app_link="https://x.netlify.app")
        self.assertFalse(bot.apply_main_app_link(cfg, {"username": "b", "has_main_web_app": False}))
        self.assertEqual(cfg.app_link, "https://x.netlify.app")
        self.assertTrue(bot.apply_main_app_link(cfg, {"username": "b", "has_main_web_app": True}))
        self.assertEqual(cfg.app_link, "https://t.me/b?startapp=liza")

    def test_allowed(self):
        self.assertTrue(make_cfg().is_allowed(5))
        cfg = make_cfg(allowed_ids={1})
        self.assertTrue(cfg.is_allowed(1))
        self.assertFalse(cfg.is_allowed(2))


class EnvTests(unittest.TestCase):
    def test_load_env_and_config(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / ".env"
            p.write_text('# c\nBOT_TOKEN=1:abc\nAPP_URL="https://a.app"\nALLOWED_USER_IDS=1, 2\n', encoding="utf-8")
            cfg = bot.Config.from_env(bot.load_env(p))
        self.assertEqual(cfg.app_url, "https://a.app")
        self.assertEqual(cfg.app_link, "https://a.app")  # запасной вариант
        self.assertEqual(cfg.allowed_ids, {1, 2})

    def test_bad_config(self):
        with self.assertRaises(SystemExit):
            bot.Config.from_env({"BOT_TOKEN": "x", "APP_URL": "https://a"})
        with self.assertRaises(SystemExit):
            bot.Config.from_env({"BOT_TOKEN": "1:a", "APP_URL": "http://a"})


if __name__ == "__main__":
    unittest.main()
