"""
Автоматический HTTPS-туннель через встроенный ssh (localhost.run) без сторонних утилит.
Поднимает публичный https://*.lhr.life адрес на локальный API-сервер бота
и сам переподключается при обрыве связи.
"""
from __future__ import annotations

import re
import shutil
import subprocess
import threading
import time
from typing import Callable

URL_RE = re.compile(r"https://[a-zA-Z0-9.-]+\.lhr\.life")


class SSHTunnel:
    def __init__(self, local_port: int, on_url: Callable[[str], None]):
        self.port = local_port
        self.on_url = on_url
        self.url: str = ""
        self._stop = threading.Event()
        self._proc: subprocess.Popen | None = None
        self._ready = threading.Event()
        self._thread: threading.Thread | None = None

    def start(self, wait_seconds: float = 12.0) -> str:
        if not shutil.which("ssh"):
            print("⚠️  ssh не найден — туннель не запущен (API доступен локально).")
            return ""
        self._thread = threading.Thread(target=self._run, daemon=True, name="ssh-tunnel")
        self._thread.start()
        self._ready.wait(timeout=wait_seconds)
        return self.url

    def stop(self) -> None:
        self._stop.set()
        if self._proc and self._proc.poll() is None:
            try:
                self._proc.terminate()
            except OSError:
                pass

    def _run(self) -> None:
        cmd = [
            "ssh", "-T",
            "-o", "StrictHostKeyChecking=no",
            "-o", "UserKnownHostsFile=/dev/null",
            "-o", "ExitOnForwardFailure=yes",
            "-o", "ServerAliveInterval=20",
            "-o", "ServerAliveCountMax=3",
            "-o", "ConnectTimeout=10",
            "-R", f"80:127.0.0.1:{self.port}",
            "nokey@localhost.run",
        ]
        while not self._stop.is_set():
            try:
                self._proc = subprocess.Popen(
                    cmd,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.STDOUT,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                )
                assert self._proc.stdout is not None
                for line in self._proc.stdout:
                    if self._stop.is_set():
                        break
                    m = URL_RE.search(line)
                    if m:
                        new_url = m.group(0)
                        if new_url != self.url:
                            self.url = new_url
                            self._ready.set()
                            try:
                                self.on_url(new_url)
                            except Exception as e:
                                print(f"⚠️  tunnel callback: {e}")
                self._proc.wait()
            except Exception as e:
                print(f"⚠️  Туннель: {e}")
            if not self._stop.is_set():
                time.sleep(3)
