"""
Интеграции внешних API (музыка, переводчик FR ↔ RU, ИИ-ассистент).
Все HTTP-запросы идут через curl.exe (Schannel на Windows) с резервным urllib,
чтобы никогда не зависать на TLS/OpenSSL.
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import urllib.parse
import urllib.request
from pathlib import Path

CURL = shutil.which("curl.exe") or shutil.which("curl")
AUDIUS_HOST = "https://discoveryprovider.audius.co"

AI_SYSTEM_PROMPTS = {
    "french": (
        "Ты тёплый и грамотный репетитор французского языка. "
        "Помогай с переводами, грамматикой, произношением (давай простую русскую транскрипцию в [скобках]) "
        "и живыми фразами. Отвечай ясно, структурированно и без воды."
    ),
    "genshin": (
        "Ты знающий советник по Genshin Impact (Тейват, билды персонажей, артефакты, отряды, ротации, "
        "прокачка талантов и планирование примогемов). Отвечай чётко, по делу и на русском языке."
    ),
    "study": (
        "Ты внимательный помощник по учёбе и текстам: объясняй сложные темы простыми словами, "
        "помогай с конспектами, формулировками и редактурой. Отвечай структурированно и кратко."
    ),
    "chat": (
        "Ты умный, спокойный и тактичный личный помощник. Отвечай по-русски, кратко, полезно и без клише."
    ),
}


def _http_get_json(url: str, timeout: int = 8) -> dict:
    if CURL:
        proc = subprocess.run(
            [CURL, "-sSL", "-m", str(timeout), "-H", "Accept: application/json", url],
            capture_output=True, timeout=timeout + 4,
        )
        if proc.returncode != 0 or not proc.stdout:
            raise OSError(proc.stderr.decode("utf-8", "replace").strip() or f"curl {proc.returncode}")
        return json.loads(proc.stdout.decode("utf-8", "replace"))
    req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "LizaApp/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8", "replace"))


def _http_post_json(url: str, payload: dict, headers: dict[str, str], timeout: int = 35) -> dict:
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    if CURL:
        cmd = [CURL, "-sSL", "-m", str(timeout), "-H", "Content-Type: application/json"]
        for k, v in headers.items():
            cmd.extend(["-H", f"{k}: {v}"])
        cmd.extend(["--data-binary", "@-", url])
        proc = subprocess.run(cmd, input=body, capture_output=True, timeout=timeout + 5)
        if proc.returncode != 0 or not proc.stdout:
            raise OSError(proc.stderr.decode("utf-8", "replace").strip() or f"curl {proc.returncode}")
        return json.loads(proc.stdout.decode("utf-8", "replace"))
    all_headers = {"Content-Type": "application/json", **headers}
    req = urllib.request.Request(url, data=body, headers=all_headers)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8", "replace"))


def search_deezer(query: str, limit: int = 6) -> list[dict]:
    url = f"https://api.deezer.com/search?q={urllib.parse.quote(query)}&limit={limit}"
    data = _http_get_json(url, timeout=7)
    out = []
    for item in (data.get("data") or [])[:limit]:
        preview = item.get("preview") or ""
        if not preview:
            continue
        alb = item.get("album") or {}
        art = item.get("artist") or {}
        out.append({
            "title": str(item.get("title_short") or item.get("title") or "").strip(),
            "artist": str(art.get("name") or "").strip(),
            "cover_url": str(alb.get("cover_medium") or alb.get("cover") or ""),
            "audio_url": preview,
            "duration": int(item.get("duration") or 30),
            "source": "deezer",
            "is_full": False,
        })
    return out


def search_itunes(query: str, limit: int = 6) -> list[dict]:
    url = f"https://itunes.apple.com/search?term={urllib.parse.quote(query)}&media=music&entity=song&limit={limit}"
    data = _http_get_json(url, timeout=7)
    out = []
    for item in (data.get("results") or [])[:limit]:
        preview = item.get("previewUrl") or ""
        if not preview:
            continue
        art_url = str(item.get("artworkUrl100") or "").replace("100x100", "300x300")
        out.append({
            "title": str(item.get("trackName") or "").strip(),
            "artist": str(item.get("artistName") or "").strip(),
            "cover_url": art_url,
            "audio_url": preview,
            "duration": int((item.get("trackTimeMillis") or 30000) / 1000),
            "source": "itunes",
            "is_full": False,
        })
    return out


def search_audius(query: str, limit: int = 5) -> list[dict]:
    url = f"{AUDIUS_HOST}/v1/tracks/search?query={urllib.parse.quote(query)}&app_name=liza_app"
    data = _http_get_json(url, timeout=7)
    out = []
    for item in (data.get("data") or [])[:limit]:
        tid = item.get("id")
        if not tid or not item.get("is_streamable", True):
            continue
        art = item.get("artwork") or {}
        usr = item.get("user") or {}
        out.append({
            "title": str(item.get("title") or "").strip(),
            "artist": str(usr.get("name") or usr.get("handle") or "").strip(),
            "cover_url": str(art.get("480x480") or art.get("150x150") or ""),
            "audio_url": f"{AUDIUS_HOST}/v1/tracks/{tid}/stream?app_name=liza_app",
            "duration": int(item.get("duration") or 0),
            "source": "audius",
            "is_full": True,
        })
    return out


def search_music(query: str, src: str = "all") -> list[dict]:
    q = (query or "").strip()
    if not q:
        return []
    results: list[dict] = []
    if src in ("all", "audius"):
        try:
            results.extend(search_audius(q, limit=4 if src == "all" else 8))
        except Exception:
            pass
    if src in ("all", "deezer"):
        try:
            dz = search_deezer(q, limit=6 if src == "all" else 10)
            results.extend(dz)
        except Exception:
            dz = []
        if not dz and src == "all":
            try:
                results.extend(search_itunes(q, limit=6))
            except Exception:
                pass
    elif src == "itunes":
        try:
            results.extend(search_itunes(q, limit=8))
        except Exception:
            pass

    # Убираем очевидные дубли по (artist, title)
    seen = set()
    unique = []
    for r in results:
        key = (r["artist"].lower(), r["title"].lower(), r["is_full"])
        if key in seen or not r["title"]:
            continue
        seen.add(key)
        unique.append(r)
    return unique[:12]


def download_audio_to_file(url: str, dest: Path) -> Path:
    if not url or not url.startswith(("http://", "https://")):
        raise ValueError("bad_audio_url")
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(".tmp")
    if CURL:
        proc = subprocess.run(
            [CURL, "-sSL", "-m", "40", "--max-filesize", "36700160", "-o", str(tmp), url],
            capture_output=True, timeout=45,
        )
        if proc.returncode != 0 or not tmp.is_file():
            tmp.unlink(missing_ok=True)
            raise OSError(proc.stderr.decode("utf-8", "replace").strip() or "download_failed")
    else:
        req = urllib.request.Request(url, headers={"User-Agent": "LizaApp/1.0"})
        with urllib.request.urlopen(req, timeout=35) as r:
            tmp.write_bytes(r.read(36700160))

    head = tmp.read_bytes()[:64].lstrip().lower()
    if tmp.stat().st_size < 2048 or head.startswith((b"<html", b"<!doc", b"{\"err")):
        tmp.unlink(missing_ok=True)
        raise ValueError("not_audio")
    tmp.replace(dest)
    return dest


def safe_filename(artist: str, title: str, ext: str = ".mp3") -> str:
    raw = f"{artist} - {title}" if artist else title
    clean = re.sub(r'[\\/:*?"<>|\r\n]+', "", raw).strip()[:90] or "track"
    return clean + ext


def translate_text(text: str, direction: str = "ru-fr") -> dict:
    clean = (text or "").strip()[:450]
    if not clean:
        raise ValueError("empty_text")
    pair = "fr|ru" if direction == "fr-ru" else "ru|fr"
    url = f"https://api.mymemory.translated.net/get?q={urllib.parse.quote(clean)}&langpair={pair}"
    data = _http_get_json(url, timeout=8)
    main = ((data.get("responseData") or {}).get("translatedText") or "").strip()
    alts = []
    for m in (data.get("matches") or [])[:4]:
        tr = (m.get("translation") or "").strip()
        if tr and tr.lower() != main.lower() and tr not in alts:
            alts.append(tr)
    return {"translated": main, "alternatives": alts[:3], "direction": direction}


def ask_ai(ai_cfg: dict, mode: str, history: list[dict], prompt: str, user_role: str = "liza") -> str:
    api_key = (ai_cfg or {}).get("api_key", "").strip()
    api_url = (ai_cfg or {}).get("api_url", "").strip() or "https://openrouter.ai/api/v1/chat/completions"
    model = (ai_cfg or {}).get("model", "").strip() or "google/gemini-2.5-flash"
    if not api_key:
        raise RuntimeError("ai_not_configured")

    sys_prompt = AI_SYSTEM_PROMPTS.get(mode, AI_SYSTEM_PROMPTS["chat"])
    who = "Лиза" if user_role == "liza" else "Кирилл"
    messages = [{"role": "system", "content": f"{sys_prompt} С тобой сейчас общается {who}."}]
    for h in history[-8:]:
        r = "assistant" if h.get("sender") == "assistant" else "user"
        if h.get("content"):
            messages.append({"role": r, "content": h["content"][:1500]})
    messages.append({"role": "user", "content": prompt.strip()[:2000]})

    headers = {
        "Authorization": f"Bearer {api_key}",
        "HTTP-Referer": "https://noignore45.github.io/for-you/",
        "X-Title": "Kirill & Liza",
    }
    res = _http_post_json(
        api_url,
        {"model": model, "messages": messages, "temperature": 0.7, "max_tokens": 900},
        headers,
        timeout=40,
    )
    if "error" in res:
        err = res["error"]
        msg = err.get("message") if isinstance(err, dict) else str(err)
        raise RuntimeError(f"ai_error: {msg}")
    choices = res.get("choices") or []
    if not choices:
        raise RuntimeError("ai_empty")
    content = ((choices[0].get("message") or {}).get("content") or "").strip()
    if not content:
        raise RuntimeError("ai_empty")
    return content
