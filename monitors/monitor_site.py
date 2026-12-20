#!/usr/bin/env python3
import os
import time
import subprocess
import urllib.request
from urllib.error import URLError, HTTPError
from datetime import datetime, timezone

URL = "https://wordsmashing.com"
CHECK_INTERVAL = 900  # 15 minutes
LOCK_FILE = "/tmp/wordsmashing_monitor.lock"
LOG_FILE = "/nvme0n1-disk/code/wordsmashing/monitors/monitor_site.log"
CODEX_LOCAL = os.environ.get("CODEX_LOCAL", "/usr/local/bin/codex")
CODEX_CMD = [
    CODEX_LOCAL,
    "exec",
    "--dangerously-bypass-approvals-and-sandbox",
    "-m",
    "gpt-6-astra",
    "--config",
    "model_reasoning_effort=medium",
]

CLAUDE_PROMPT = """wordsmashing.com is DOWN and not responding.

Investigate and fix this issue. Here's what you need to know:

## Services
- Main app: supervisor process `wordsmashing` running uvicorn on port 9799
- Cloudflare tunnel: supervisor process `cloudflared-wordsmashing` connecting to Cloudflare

## Commands to check status
- sudo supervisorctl status wordsmashing cloudflared-wordsmashing
- curl http://localhost:9799/
- curl https://wordsmashing.com/

## Logs
- Main app: /var/log/supervisor/wordsmashing.log and wordsmashing-error.log
- Cloudflared: /var/log/supervisor/cloudflared-wordsmashing.log and cloudflared-wordsmashing-error.log

## To restart services
- sudo supervisorctl restart wordsmashing
- sudo supervisorctl restart cloudflared-wordsmashing

## Project location
/nvme0n1-disk/code/wordsmashing

## Tunnel info
- Tunnel: token-based, config in /etc/supervisor/conf.d/cloudflared-wordsmashing.conf

## Common issues
- Tunnel disconnected: sudo supervisorctl restart cloudflared-wordsmashing
- App crashed: check error log, restart wordsmashing

## Verify fix
After fixing, verify with:
- curl https://wordsmashing.com/
- jscheck https://wordsmashing.com/campaign/easy/1 (check for console errors)

Fix the issue so the site responds again."""


def log(message: str) -> None:
    ts = datetime.now(timezone.utc).isoformat()
    with open(LOG_FILE, "a") as fh:
        fh.write(f"{ts} {message}\n")
    print(f"{ts} {message}")


def check_site(url: str, timeout: int = 15) -> bool:
    try:
        req = urllib.request.Request(
            url,
            headers={"User-Agent": "Mozilla/5.0 Monitor"},
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status < 400
    except (HTTPError, URLError, ValueError, TimeoutError) as e:
        log(f"Error checking {url}: {e}")
        return False


def run_claude_agent() -> None:
    log("Routing outage for wordsmashing into debounced Helium agy auto-responder...")
    subprocess.run(
        [
            "/usr/bin/python3",
            "/nvme0n1-disk/code/monitoring/helium_autoresponder.py",
            "--ingest", "--app", "wordsmashing",
            "--kind", "outage",
            "--message", f"{URL} health check failed",
            "--dispatch",
        ],
        cwd="/nvme0n1-disk/code/monitoring",
        timeout=30,
        check=False,
    )

def main():
    import os
    ok = check_site(URL)
    if ok:
        log(f"{URL} UP")
        if os.path.exists(LOCK_FILE):
            os.remove(LOCK_FILE)
    else:
        log(f"{URL} DOWN")
        run_claude_agent()


if __name__ == "__main__":
    main()
