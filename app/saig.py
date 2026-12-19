"""Server-only access to the separately installed SAIG adapter."""

import json
import os
from pathlib import Path
import subprocess

DEFAULT = "deepseek-v4.1-flash-1214"
BRIDGE = Path.home() / "Library/Application Support/SAIG-Fanda/赛事通道.mjs"
HOST = Path("/Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness")


def available():
    return os.getenv("FANDA_OFFLINE") != "1" and HOST.is_file() and BRIDGE.is_file()


def complete(payload, timeout):
    # This private adapter is fixed to the event model. Never pass a client URL or key.
    if payload.get("model") != DEFAULT or not available():
        raise ValueError("赛事模型不可用")
    body = dict(payload, thinking={"type": "disabled"})
    out = subprocess.run(
        [str(HOST), str(BRIDGE)],
        input=json.dumps(body, ensure_ascii=False).encode(),
        capture_output=True,
        env={**os.environ, "ELECTRON_RUN_AS_NODE": "1"},
        timeout=timeout,
        check=True,
    )
    result = json.loads(out.stdout)
    if not isinstance(result, dict) or result.get("model") != DEFAULT:
        raise ValueError("赛事模型响应异常")
    return result["answer"]
