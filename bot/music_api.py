"""
Интеграции внешних API (музыка: VK Music / vk-music-bot-api / Audius / Deezer / iTunes,
переводчик FR ↔ RU, ИИ-ассистент).
Все HTTP-запросы идут через curl.exe (Schannel на Windows) с резервным urllib,
а HLS-потоки VK (.m3u8) автоматически конвертируются в чистый MP3 через FFmpeg.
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
DEFAULT_VK_UA = "VKAndroidApp/5.52-4543"
KATE_VK_UA = "KateMobileAndroid/56 lite-460 (Android 4.4.2; SDK 19; x86; unknown Android SDK built for x86; en)"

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


def find_ffmpeg() -> str | None:
    found = shutil.which("ffmpeg")
    if found:
        return found
    for p in Path.home().glob("AppData/Local/Microsoft/WinGet/Packages/*FFmpeg*/**/ffmpeg.exe"):
        if p.is_file():
            return str(p)
    return None


def is_vk_configured(vk_cfg: dict | None) -> bool:
    if not vk_cfg:
        return False
    return bool((vk_cfg.get("token") or "").strip() or (vk_cfg.get("api_url") or "").strip())


def _http_get_json(url: str, timeout: int = 8, headers: dict[str, str] | None = None) -> dict:
    hdrs = {"Accept": "application/json", **(headers or {})}
    if CURL:
        cmd = [CURL, "-sSL", "-m", str(timeout)]
        for k, v in hdrs.items():
            cmd.extend(["-H", f"{k}: {v}"])
        cmd.append(url)
        proc = subprocess.run(cmd, capture_output=True, timeout=timeout + 4)
        if proc.returncode != 0 or not proc.stdout:
            raise OSError(proc.stderr.decode("utf-8", "replace").strip() or f"curl {proc.returncode}")
        return json.loads(proc.stdout.decode("utf-8", "replace"))
    req = urllib.request.Request(url, headers={"User-Agent": "LizaApp/1.0", **hdrs})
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


# ---------------- VK Music (встроенный VK API + адаптер TraftG/vk-music-bot-api) ----------------

def _normalize_vk_api_items(items: list[dict], limit: int = 15) -> list[dict]:
    out = []
    for item in (items or [])[:limit]:
        if not isinstance(item, dict):
            continue
        owner_id = item.get("owner_id")
        aid = item.get("id")
        if owner_id is not None and aid is not None:
            vk_id = f"{owner_id}_{aid}"
        else:
            vk_id = str(aid or "")
        if not vk_id:
            continue
        alb = item.get("album") or {}
        thumb = alb.get("thumb") if isinstance(alb, dict) else {}
        cover = ""
        if isinstance(thumb, dict):
            cover = str(thumb.get("photo_600") or thumb.get("photo_300") or thumb.get("photo_68") or "")
        if not cover:
            cover = str(item.get("cover_url") or "")
        out.append({
            "vk_id": vk_id,
            "title": str(item.get("title") or "").strip(),
            "artist": str(item.get("artist") or "").strip(),
            "cover_url": cover,
            # Сохраняем стабильный vk:// идентификатор — свежая ссылка берётся по audio.getById при скачивании/стриме
            "audio_url": f"vk://{vk_id}",
            "duration": int(item.get("duration") or 0),
            "source": "vk",
            "is_full": True,
        })
    return [x for x in out if x["title"]]


def _vk_method(method: str, params: dict, vk_cfg: dict) -> tuple[dict, str]:
    """Вызывает метод VK API, автоматически подбирая User-Agent (Kate Mobile / VK Android)."""
    ua_pref = (vk_cfg.get("user_agent") or "").strip()
    candidates = [u for u in (ua_pref, KATE_VK_UA, DEFAULT_VK_UA) if u]
    # Сохраняем порядок без дублей
    seen = set()
    uas = [u for u in candidates if not (u in seen or seen.add(u))]
    qs = urllib.parse.urlencode({"access_token": (vk_cfg.get("token") or "").strip(), "v": "5.131", **params})
    url = f"https://api.vk.com/method/{method}?{qs}"
    last_data: dict = {}
    last_ua = uas[0]
    for ua in uas:
        last_ua = ua
        data = _http_get_json(url, timeout=9, headers={"User-Agent": ua})
        last_data = data
        if "error" not in data:
            return data, ua
        code = (data.get("error") or {}).get("error_code")
        # 5/15/25/28 — несовпадение User-Agent с типом токена, пробуем следующий UA
        if code not in (5, 15, 25, 28):
            break
    return last_data, last_ua


def search_vk(query: str, vk_cfg: dict | None, limit: int = 15) -> list[dict]:
    if not is_vk_configured(vk_cfg):
        return []
    api_url = (vk_cfg.get("api_url") or "").strip().rstrip("/")

    # Вариант 2: внешний сервер TraftG/vk-music-bot-api
    if api_url:
        url = f"{api_url}/api/music/search?q={urllib.parse.quote(query)}"
        data = _http_get_json(url, timeout=10)
        return _normalize_vk_api_items(data.get("items") or [], limit=limit)

    # Вариант 1: прямой VK Audio API (точно как в TraftG/vk-music-bot-api/app/services/vk.py)
    data, _ = _vk_method("audio.search", {"q": query, "count": limit, "sort": 2, "auto_complete": 1}, vk_cfg)
    if "error" in data:
        raise RuntimeError(f"VK API: {data['error'].get('error_msg', 'error')}")
    items = (data.get("response") or {}).get("items") or []
    return _normalize_vk_api_items(items, limit=limit)


def get_vk_recommendations(vk_cfg: dict | None, track_id: str = "", query: str = "", limit: int = 12) -> list[dict]:
    if not is_vk_configured(vk_cfg):
        return []
    api_url = (vk_cfg.get("api_url") or "").strip().rstrip("/")

    if api_url:
        params = {"limit": limit}
        if track_id:
            params["track_id"] = track_id
        if query:
            params["query"] = query
        url = f"{api_url}/api/music/recommendations?{urllib.parse.urlencode(params)}"
        data = _http_get_json(url, timeout=10)
        return _normalize_vk_api_items(data.get("items") or [], limit=limit)

    params = {"count": limit}
    if track_id and re.match(r"^-?\d+_\d+$", track_id):
        params["target_audio"] = track_id
    data, _ = _vk_method("audio.getRecommendations", params, vk_cfg)
    items = (data.get("response") or {}).get("items") or [] if "error" not in data else []
    if not items:
        return search_vk(query or "Top 100", vk_cfg, limit=limit)
    return _normalize_vk_api_items(items, limit=limit)


def resolve_vk_audio_url(vk_id: str, vk_cfg: dict | None) -> tuple[str, str]:
    if not re.match(r"^-?\d+_\d+$", vk_id or ""):
        raise ValueError("bad_vk_track_id")
    if not is_vk_configured(vk_cfg):
        raise RuntimeError("vk_not_configured")

    api_url = (vk_cfg.get("api_url") or "").strip().rstrip("/")
    ua_pref = (vk_cfg.get("user_agent") or "").strip() or KATE_VK_UA

    if api_url:
        return f"{api_url}/api/music/download/{vk_id}", ua_pref

    data, used_ua = _vk_method("audio.getById", {"audios": vk_id}, vk_cfg)
    if "error" in data:
        raise RuntimeError(f"VK getById: {data['error'].get('error_msg', 'error')}")
    items = data.get("response") or []
    if not items or not items[0].get("url"):
        raise RuntimeError("vk_track_unavailable")
    return str(items[0]["url"]), used_ua


# ---------------- Другие каталоги (Audius / Deezer / iTunes) ----------------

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


def search_music(query: str, src: str = "all", vk_cfg: dict | None = None) -> list[dict]:
    q = (query or "").strip()
    if not q:
        return []
    results: list[dict] = []

    if src == "vk":
        return search_vk(q, vk_cfg, limit=15)

    if src == "all" and is_vk_configured(vk_cfg):
        try:
            results.extend(search_vk(q, vk_cfg, limit=10))
        except Exception:
            pass

    if src in ("all", "audius") and (src == "audius" or len(results) < 8):
        try:
            results.extend(search_audius(q, limit=4 if src == "all" else 8))
        except Exception:
            pass
    if src in ("all", "deezer") and (src == "deezer" or len(results) < 10):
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

    seen = set()
    unique = []
    for r in results:
        key = (r["artist"].lower(), r["title"].lower(), r["is_full"])
        if key in seen or not r["title"]:
            continue
        seen.add(key)
        unique.append(r)
    return unique[:15]


# ---------------- Скачивание MP3 (включая конвертацию VK HLS .m3u8 -> MP3 через FFmpeg) ----------------

def _convert_hls_to_mp3(m3u8_url: str, dest: Path, ua: str = DEFAULT_VK_UA) -> Path:
    ff = find_ffmpeg()
    if not ff:
        raise RuntimeError("ffmpeg_not_found")
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(".tmp.mp3")
    cmd = [
        ff, "-y", "-loglevel", "error",
        "-user_agent", ua,
        "-i", m3u8_url,
        "-vn", "-c:a", "libmp3lame", "-b:a", "128k",
        str(tmp),
    ]
    proc = subprocess.run(cmd, capture_output=True, timeout=90)
    if proc.returncode != 0 or not tmp.is_file() or tmp.stat().st_size < 4096:
        tmp.unlink(missing_ok=True)
        raise OSError(proc.stderr.decode("utf-8", "replace").strip() or "ffmpeg_hls_failed")
    tmp.replace(dest)
    return dest


def download_audio_to_file(url: str, dest: Path, vk_cfg: dict | None = None) -> Path:
    real_url = (url or "").strip()
    ua = ((vk_cfg or {}).get("user_agent") or "").strip() or DEFAULT_VK_UA

    if real_url.startswith("vk://"):
        vk_id = real_url[5:]
        real_url, ua = resolve_vk_audio_url(vk_id, vk_cfg)

    if not real_url.startswith(("http://", "https://")):
        raise ValueError("bad_audio_url")

    # VK часто отдаёт HLS-плейлист index.m3u8 — конвертируем в полноценный MP3 через FFmpeg
    if ".m3u8" in real_url.lower():
        return _convert_hls_to_mp3(real_url, dest.with_suffix(".mp3"), ua=ua)

    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(".tmp")
    if CURL:
        proc = subprocess.run(
            [CURL, "-sSL", "-m", "45", "-A", ua, "--max-filesize", "36700160", "-o", str(tmp), real_url],
            capture_output=True, timeout=50,
        )
        if proc.returncode != 0 or not tmp.is_file():
            tmp.unlink(missing_ok=True)
            raise OSError(proc.stderr.decode("utf-8", "replace").strip() or "download_failed")
    else:
        req = urllib.request.Request(real_url, headers={"User-Agent": ua})
        with urllib.request.urlopen(req, timeout=35) as r:
            tmp.write_bytes(r.read(36700160))

    head = tmp.read_bytes()[:64].lstrip()
    # Если сервер отдал HLS-текст без расширения .m3u8 в URL (например, после редиректа vk-music-bot-api)
    if head.startswith(b"#EXTM3U"):
        tmp.unlink(missing_ok=True)
        return _convert_hls_to_mp3(real_url, dest.with_suffix(".mp3"), ua=ua)

    if tmp.stat().st_size < 2048 or head.lower().startswith((b"<html", b"<!doc", b"{\"err")):
        tmp.unlink(missing_ok=True)
        raise ValueError("not_audio")
    tmp.replace(dest)
    return dest


def safe_filename(artist: str, title: str, ext: str = ".mp3") -> str:
    raw = f"{artist} - {title}" if artist else title
    clean = re.sub(r'[\\/:*?"<>|\r\n]+', "", raw).strip()[:90] or "track"
    return clean + ext


# ---------------- Синхронизированные тексты песен (LRCLIB + LRC-парсер) ----------------

_LRC_TIME_RE = re.compile(r"\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]")


def parse_lrc(lrc_text: str) -> list[dict]:
    """Парсит LRC-текст с таймкодами '[01:23.45] строка' в отсортированный список {t, text}."""
    lines = []
    for raw in (lrc_text or "").splitlines():
        times = list(_LRC_TIME_RE.finditer(raw))
        if not times:
            continue
        text = _LRC_TIME_RE.sub("", raw).strip()
        if not text:
            continue
        for m in times:
            mins = int(m.group(1))
            secs = int(m.group(2))
            frac = m.group(3) or "0"
            ms = int(frac.ljust(3, "0")[:3])
            t = round(mins * 60 + secs + ms / 1000.0, 2)
            lines.append({"t": t, "text": text})
    lines.sort(key=lambda x: x["t"])
    return lines


def _clean_music_label(s: str) -> str:
    s = re.sub(r"\s*[\(\[](?:feat\.?|ft\.?|remix|prod\.?|official|audio|video|slowed|sped up)[^\)\]]*[\)\]]", "", s or "", flags=re.I)
    s = re.sub(r"\s+(?:feat\.?|ft\.?)\s+.*$", "", s, flags=re.I)
    return s.strip()


def fetch_lyrics(artist: str, title: str, duration: int = 0) -> dict:
    """Подтягивает синхронизированный (по времени) или обычный текст песни через LRCLIB."""
    a_raw = (artist or "").strip()
    t_raw = (title or "").strip()
    if not t_raw:
        return {"synced": [], "plain": ""}

    a_clean = _clean_music_label(a_raw)
    t_clean = _clean_music_label(t_raw)

    # 1. Точный запрос (оригинал и очищенный от feat./remix)
    for art, trk in ((a_raw, t_raw), (a_clean, t_clean)):
        if not art or not trk:
            continue
        try:
            params = {"artist_name": art, "track_name": trk}
            if duration and int(duration) > 10:
                params["duration"] = int(duration)
            url = f"https://lrclib.net/api/get?{urllib.parse.urlencode(params)}"
            d = _http_get_json(url, timeout=6)
            if isinstance(d, dict) and (d.get("syncedLyrics") or d.get("plainLyrics")):
                return {
                    "synced": parse_lrc(d.get("syncedLyrics") or ""),
                    "plain": (d.get("plainLyrics") or "").strip(),
                }
        except Exception:
            pass

    # 2. Нечёткий поиск через /api/search
    try:
        q = f"{a_clean} {t_clean}".strip() or t_raw
        url = f"https://lrclib.net/api/search?{urllib.parse.urlencode({'q': q})}"
        arr = _http_get_json(url, timeout=7)
        if isinstance(arr, list) and arr:
            # Предпочитаем запись с syncedLyrics и близкой длительностью
            def score(item):
                has_sync = 100 if item.get("syncedLyrics") else 0
                has_plain = 20 if item.get("plainLyrics") else 0
                dur_diff = abs(int(item.get("duration") or 0) - int(duration or 0)) if duration else 0
                return has_sync + has_plain - min(dur_diff, 60)
            best = max(arr[:8], key=score)
            return {
                "synced": parse_lrc(best.get("syncedLyrics") or ""),
                "plain": (best.get("plainLyrics") or "").strip(),
            }
    except Exception:
        pass

    return {"synced": [], "plain": ""}


SUPPORTED_LANGS = {
    "auto": "Автоопределение",
    "ru": "Русский",
    "fr": "Французский",
    "en": "Английский",
    "ja": "Японский",
    "ko": "Корейский",
    "de": "Немецкий",
    "es": "Испанский",
    "it": "Итальянский",
    "zh-CN": "Китайский",
    "pt": "Португальский",
    "tr": "Турецкий",
    "pl": "Польский",
    "uk": "Украинский",
    "cs": "Чешский",
    "nl": "Нидерландский",
    "sv": "Шведский",
    "fi": "Финский",
    "el": "Греческий",
    "ar": "Арабский",
    "he": "Иврит",
    "hi": "Хинди",
    "vi": "Вьетнамский",
    "th": "Тайский",
    "kk": "Казахский",
}


def _split_chunks(text: str, max_len: int = 420) -> list[str]:
    if len(text) <= max_len:
        return [text]
    chunks, cur = [], ""
    for part in re.split(r"(?<=[.!?\n])\s+", text):
        if len(part) > max_len:
            if cur:
                chunks.append(cur)
                cur = ""
            # Разбиваем слишком длинное предложение без знаков препинания по словам
            for word in part.split():
                if len(cur) + len(word) + 1 <= max_len:
                    cur = f"{cur} {word}".strip() if cur else word
                else:
                    if cur:
                        chunks.append(cur)
                    while len(word) > max_len:
                        chunks.append(word[:max_len])
                        word = word[max_len:]
                    cur = word
        elif len(cur) + len(part) + 1 <= max_len:
            cur = f"{cur} {part}".strip() if cur else part
        else:
            if cur:
                chunks.append(cur)
            cur = part
    if cur:
        chunks.append(cur)
    return chunks or [text[:max_len]]


def translate_text(text: str, direction: str = "", source: str = "", target: str = "") -> dict:
    """
    Универсальный переводчик на 24+ языков через MyMemory API с автоопределением исходного языка.
    Поддерживает как новые параметры (source='auto'|'ru'|..., target='fr'|'en'|'ja'|...),
    так и обратную совместимость со старым direction='ru-fr' | 'fr-ru'.
    """
    clean = (text or "").strip()[:1200]
    if not clean:
        raise ValueError("empty_text")

    if not source and not target:
        if direction == "fr-ru":
            source, target = "fr", "ru"
        elif direction == "ru-fr":
            source, target = "ru", "fr"
        elif direction and "-" in direction:
            source, target = direction.split("-", 1)
        else:
            source, target = "auto", "fr"

    src_code = "autodetect" if (not source or source == "auto") else source.strip()
    dst_code = (target or "fr").strip()
    if src_code == dst_code and src_code != "autodetect":
        return {"translated": clean, "alternatives": [], "detected": src_code, "source": source or "auto", "target": dst_code}

    chunks = _split_chunks(clean, max_len=420)
    parts_out = []
    detected = ""
    alts = []
    for chunk in chunks:
        url = f"https://api.mymemory.translated.net/get?q={urllib.parse.quote(chunk)}&langpair={urllib.parse.quote(src_code)}|{urllib.parse.quote(dst_code)}"
        data = _http_get_json(url, timeout=9)
        rd = data.get("responseData") or {}
        tr = re.sub(r"\s+", " ", str(rd.get("translatedText") or "")).strip()
        if "PLEASE SELECT TWO DISTINCT LANGUAGES" in tr.upper():
            tr = chunk
        if tr:
            parts_out.append(tr)
        if not detected and rd.get("detectedLanguage"):
            detected = str(rd["detectedLanguage"]).split("-")[0].lower()
        if len(chunks) == 1:
            for m in (data.get("matches") or [])[:5]:
                cand = re.sub(r"\s+", " ", str(m.get("translation") or "")).strip()
                if cand and cand.lower() != tr.lower() and cand not in alts:
                    alts.append(cand)

    return {
        "translated": " ".join(parts_out).strip(),
        "alternatives": alts[:3],
        "detected": detected,
        "source": source or "auto",
        "target": dst_code,
        "direction": f"{source or 'auto'}-{dst_code}",
    }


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
