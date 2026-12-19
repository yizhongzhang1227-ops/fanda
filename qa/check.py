"""Re-run deterministic acceptance checks in a throwaway environment."""

import os, subprocess, sys, tempfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as folder:
    env = dict(
        os.environ,
        FD3_DATA=folder,
        JIEXIAN_OFFLINE="1",
        FANDA_MODEL="",
        FANDA_API_URL="",
        FANDA_API_KEY="",
    )
    for cmd in [
        ["-m", "unittest", "discover", "-s", "tests"],
        ["qa/matrix.py"],
        ["tools/check_dispatch.py"],
    ]:
        print("Running", " ".join(cmd), flush=True)
        subprocess.run([sys.executable, "-B", *cmd], cwd=root, env=env, check=True)
