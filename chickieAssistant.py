"""Chikki Assistant safe PC companion.

This agent polls the Chikki server for authenticated, allowlisted PC actions.
It intentionally does not execute arbitrary shell commands or expose files.

Required environment variables:
    CHIKKI_SERVER_URL       Chikki deployment URL, for example https://example.fly.dev
    CHIKKI_PC_AGENT_TOKEN   Private token configured on the server
Optional:
    CHIKKI_PC_POLL_MS       Poll interval in milliseconds (minimum 2000)
"""

from __future__ import annotations

import json
import os
import platform
import shutil
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any


SERVER_URL = os.environ.get("CHIKKI_SERVER_URL", "").rstrip("/")
TOKEN = os.environ.get("CHIKKI_PC_AGENT_TOKEN", "").strip()
try:
    POLL_SECONDS = max(2.0, float(os.environ.get("CHIKKI_PC_POLL_MS", "4000")) / 1000)
except ValueError:
    POLL_SECONDS = 4.0


def run_program(program: str, args: list[str]) -> bool:
    """Run one fixed OS program without invoking a shell."""
    if not shutil.which(program):
        return False
    try:
        completed = subprocess.run(
            [program, *args],
            check=False,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=15,
        )
        return completed.returncode == 0
    except (OSError, subprocess.SubprocessError):
        return False


def safe_http_url(value: Any) -> str | None:
    """Accept only absolute HTTP(S) URLs."""
    try:
        parsed = urllib.parse.urlparse(str(value or ""))
    except ValueError:
        return None
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        return None
    return urllib.parse.urlunparse(parsed)


def execute(command: dict[str, Any]) -> bool:
    """Execute only the two actions supported by the server allowlist."""
    action = command.get("action")

    if action == "open_url":
        url = safe_http_url(command.get("url"))
        if not url:
            return False
        system = platform.system().lower()
        if system == "windows":
            return run_program("cmd", ["/c", "start", "", url])
        if system == "darwin":
            return run_program("open", [url])
        return run_program("xdg-open", [url])

    if action == "lock_screen":
        system = platform.system().lower()
        if system == "windows":
            return run_program("rundll32", ["user32.dll,LockWorkStation"])
        if system == "darwin":
            return run_program(
                "/System/Library/CoreServices/Menu Extras/User.menu/Contents/Resources/CGSession",
                ["-suspend"],
            )
        return run_program("loginctl", ["lock-session"])

    return False


def poll_once() -> None:
    """Fetch and process one batch of queued commands."""
    request = urllib.request.Request(
        f"{SERVER_URL}/api/pc/commands",
        headers={"X-Chikki-PC-Token": TOKEN, "Accept": "application/json"},
        method="GET",
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            if response.status < 200 or response.status >= 300:
                raise RuntimeError(f"poll failed: HTTP {response.status}")
            payload = json.loads(response.read().decode("utf-8"))
        commands = payload.get("commands", []) if isinstance(payload, dict) else []
        if not isinstance(commands, list):
            commands = []
        for command in commands:
            if isinstance(command, dict):
                ok = execute(command)
                print(f"[Chikki PC] {command.get('action')}: {'done' if ok else 'rejected'}", flush=True)
    except (OSError, urllib.error.URLError, json.JSONDecodeError, RuntimeError) as error:
        print(f"[Chikki PC] {error}", flush=True)


def main() -> None:
    if not SERVER_URL or not TOKEN:
        raise SystemExit(
            "Set CHIKKI_SERVER_URL and CHIKKI_PC_AGENT_TOKEN before starting the Chikki Python agent."
        )
    print(
        f"[Chikki PC] Python agent online on {platform.system()} {platform.machine()}. "
        f"Polling {SERVER_URL}",
        flush=True,
    )
    while True:
        poll_once()
        time.sleep(POLL_SECONDS)


if __name__ == "__main__":
    main()
