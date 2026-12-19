"""Local operations for the unified Fanda suite. Never import app modules here:
they create a writable data directory at import time.
"""

import argparse
from contextlib import closing
from datetime import datetime, timezone
import hashlib
import http.client
import json
import os
from pathlib import Path
import shutil
import sqlite3
import sys
import time
import tempfile

DB = "campus.sqlite3"
FORMAT = "fanda-suite-snapshot-v1"
FEATURES = {
    "newOrder": True,
    "boundary": 12,
    "settlement": 13,
    "credit": 14,
    "dispatch": 15,
    "diary": 16,
}
# The application uses positional INSERTs, so check the column order too.
COLUMNS = {
    "fd_schema": "component version",
    "fd_receipts": "token oid fingerprint",
    "fd_orders": "oid data",
    "fd_profile": "pid data",
    "fd_drafts": "key stamp value",
    "fd_persona": "actor setting",
    "fd_ratelimit": "channel actor peer seen",
    "fd_gate": "k actor peer action expires",
    "fd_journal": "seq actor oid event_key payload",
    "fd_boundary": "id ts oid peer decision rule ai reason scope",
    "fd_boundary_config": "id enabled",
    "fd_boundary_zone": "oid peer nonce ts state",
    "tr_mutex": "v",
    "tr_wallet": "pid avail locked onecap daycap",
    "tr_deal": "oid payer cap status payee paid created ended failed",
    "tr_ledger": "id oid event who delta_a delta_l after_a after_l ts",
    "tr_rating": "oid who peer stars note ts",
    "tr_lab": "actor wallet last_oid",
    "tr_examples": "oid payer payee at done a b",
    "tr_quote": "oid points",
    "tr_trial": "actor who stars note",
}


class Problem(Exception):
    """Only static, non-sensitive messages are suitable for the console."""


def home():
    if os.getenv("FD3_DATA"):
        return Path(os.environ["FD3_DATA"]).expanduser()
    if sys.platform == "darwin":
        return Path.home() / "Library/Application Support/FandaPersonal/suite"
    if os.name == "nt":
        return (
            Path(os.getenv("LOCALAPPDATA", Path.home() / "AppData/Local"))
            / "FandaPersonal/suite"
        )
    return (
        Path(os.getenv("XDG_DATA_HOME", Path.home() / ".local/share"))
        / "fanda-personal/suite"
    )


def connect(path, snapshot=False):
    if not path.is_file() or path.is_symlink():
        raise Problem("需要本地数据库普通文件，请检查 FD3_DATA 或备份目录。")
    uri = path.resolve().as_uri() + "?mode=ro" + ("&immutable=1" if snapshot else "")
    db = sqlite3.connect(uri, uri=True, timeout=3)
    db.execute("PRAGMA trusted_schema=OFF")
    db.execute("PRAGMA query_only=ON")
    return db


def inspect(path, snapshot=False):
    with closing(connect(path, snapshot)) as db:
        db.execute("BEGIN")
        if (
            db.execute("PRAGMA integrity_check").fetchone() != ("ok",)
            or db.execute("PRAGMA foreign_key_check").fetchone()
        ):
            raise Problem("SQLite 完整性检查失败。")
        tables = {
            t
            for (t,) in db.execute("SELECT name FROM sqlite_master WHERE type='table'")
        }
        version = db.execute("PRAGMA user_version").fetchone()[0]
        if version != 0 or not tables.issuperset(COLUMNS):
            raise Problem("需要匹配的饭搭整合版数据库，未执行迁移。")
        for name, columns in COLUMNS.items():
            if [
                r[1] for r in db.execute(f"PRAGMA table_info({name})")
            ] != columns.split():
                raise Problem("列结构不兼容，请使用相同版本的工程。")
        if not db.execute("SELECT 1 FROM tr_wallet WHERE pid='P00'").fetchone():
            raise Problem("账户尚未初始化。")
        if db.execute(
            "SELECT version FROM fd_schema WHERE component='suite'"
        ).fetchone() != (1,):
            raise Problem("整合版库版本不兼容。")
        checks = (
            "SELECT 1 FROM fd_receipts r LEFT JOIN fd_orders o USING(oid) WHERE o.oid IS NULL",
            "SELECT 1 FROM fd_orders o LEFT JOIN tr_deal d USING(oid) WHERE d.oid IS NULL",
            "SELECT 1 FROM tr_deal d LEFT JOIN fd_orders o USING(oid) WHERE d.oid LIKE 'FD3-%' AND o.oid IS NULL",
            "SELECT 1 FROM tr_ledger l LEFT JOIN tr_deal d USING(oid) WHERE d.oid IS NULL",
            """SELECT 1 FROM tr_deal d LEFT JOIN tr_ledger l USING(oid)
               GROUP BY d.oid HAVING COUNT(l.id)=0 OR SUM(l.delta_a + l.delta_l) <> 0""",
            """SELECT 1 FROM tr_wallet w LEFT JOIN tr_deal d
               ON w.pid=d.payer AND d.status IN ('held','dispute','accepted')
               GROUP BY w.pid HAVING w.locked <> COALESCE(SUM(d.cap),0)""",
        )
        if any(db.execute(sql).fetchone() for sql in checks):
            raise Problem("订单、担保、冻结余额或流水不一致，请核对原库。")
        # Replay opening balances from trust.init and the independent lab wallets.
        balances = {
            pid: (0 if pid.endswith("-R") else 100, 0)
            for (pid,) in db.execute("SELECT pid FROM tr_wallet")
            if isinstance(pid, str)
        }
        for who, da, dl, aa, al in db.execute(
            "SELECT who,delta_a,delta_l,after_a,after_l FROM tr_ledger ORDER BY id"
        ):
            if who not in balances or not all(type(x) is int for x in (da, dl, aa, al)):
                raise Problem("积分账户或变动记录无效。")
            avail, locked = balances[who]
            balances[who] = avail + da, locked + dl
            if balances[who] != (aa, al) or min(aa, al) < 0:
                raise Problem("流水余额复算不一致。")
        if balances != {
            pid: (a, l)
            for pid, a, l in db.execute("SELECT pid,avail,locked FROM tr_wallet")
        }:
            raise Problem("当前余额与流水复算不一致。")
        orders = db.execute("SELECT COUNT(*) FROM fd_orders").fetchone()[0]
        return {"database": "ok", "orders": orders, "user_version": version}


def service(port):
    if not 1 <= port <= 65535:
        raise Problem("端口无效。")
    try:
        with closing(
            http.client.HTTPConnection("127.0.0.1", port, timeout=3)
        ) as client:
            client.request("GET", "/api/status")
            reply = client.getresponse()
            if reply.status != 200:
                raise Problem("本机服务未返回成功状态。")
            status = json.loads(reply.read(8192))
    except (http.client.HTTPException, OSError, ValueError) as exc:
        raise Problem("请启动饭搭整合版，并检查 FD3_PORT。") from exc
    if (
        not isinstance(status, dict)
        or status.get("app") != "fanda-personal"
        or status.get("suite") != "1.0.1"
        or any(status.get(k) != v for k, v in FEATURES.items())
    ):
        raise Problem("当前端口的服务未标明全部六个模块。")
    return {"service": "ok", "features": 6}


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as src:
        for block in iter(lambda: src.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def fresh(out):
    # No overwrite flag. Two concurrent invocations cannot reserve the same name.
    try:
        out.mkdir(mode=0o700, parents=True, exist_ok=False)
    except FileExistsError as exc:
        raise Problem("目标已存在，请指定新目录。") from exc
    return out / DB


def verify(folder):
    manifest = folder / "manifest.json"
    if (
        folder.is_symlink()
        or not folder.is_dir()
        or {f.name for f in folder.iterdir() if f.name != ".DS_Store"}
        != {DB, manifest.name}
    ):
        raise Problem("备份目录须仅含数据库和清单。")
    if (
        manifest.is_symlink()
        or not manifest.is_file()
        or manifest.stat().st_size > 4096
    ):
        raise Problem("备份清单异常。")
    data = json.loads(manifest.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or data.get("format") != FORMAT:
        raise Problem("备份格式不兼容。")
    path = folder / DB
    if path.is_symlink() or not path.is_file() or digest(path) != data.get("sha256"):
        raise Problem("快照摘要不符。")
    return inspect(path, True), data["sha256"]


def backup(path, out):
    deadline = time.monotonic() + 60

    def tick(status, remaining, total):
        if time.monotonic() > deadline:
            raise Problem("备份超时，请在写入较少时重试。")

    with closing(connect(path)) as source:
        target = fresh(out)
        # WAL sources may leave a transient -shm file after journal conversion.
        # Keep all SQLite sidecars in a private staging directory.
        with tempfile.TemporaryDirectory(dir=out) as stage:
            draft = Path(stage) / DB
            with closing(sqlite3.connect(draft)) as dest:
                source.backup(dest, pages=128, progress=tick, sleep=0.1)
                if dest.execute("PRAGMA journal_mode=DELETE").fetchone()[0] != "delete":
                    raise Problem("无法生成独立快照。")
            with draft.open("rb") as src, target.open("xb") as dst:
                shutil.copyfileobj(src, dst)
                dst.flush()
                os.fsync(dst.fileno())
    inspect(target, True)
    data = {
        "format": FORMAT,
        "sha256": digest(target),
        "created_utc": datetime.now(timezone.utc).isoformat(),
    }
    with (out / "manifest.json").open("x", encoding="utf-8") as f:
        json.dump(data, f, indent=2)
    return verify(out)[0]


def restore(folder, out):
    _, expected = verify(folder)
    target = fresh(out)
    # Never point the live app at the snapshot directory. Publish only a verified copy.
    pending = target.with_suffix(".partial")
    with (folder / DB).open("rb") as src, pending.open("xb") as dst:
        shutil.copyfileobj(src, dst)
        dst.flush()
        os.fsync(dst.fileno())
    if digest(pending) != expected:
        raise Problem("恢复副本校验失败。")
    result = inspect(pending, True)
    # Atomic create, never replace an existing name, even if a concurrent app created it.
    os.link(pending, target)
    pending.unlink()
    return result


def main(argv=None):
    p = argparse.ArgumentParser(
        description="饭搭整合版运维。数据目录优先采用 FD3_DATA。"
    )
    sub = p.add_subparsers(dest="cmd", required=True)
    health = sub.add_parser("health", help="检查本机服务标识和指定数据目录")
    health.add_argument("--offline", action="store_true", help="仅检查本地数据库")
    for cmd, label in (
        ("backup", "备份到新目录"),
        ("verify", "复核快照"),
        ("restore", "恢复到新目录"),
    ):
        entry = sub.add_parser(cmd, help=label)
        if cmd != "backup":
            entry.add_argument("folder", type=Path)
        if cmd != "verify":
            entry.add_argument("--out", type=Path, required=True)
    args = p.parse_args(argv)
    try:
        if args.cmd == "health":
            result = inspect(home() / DB)
            if not args.offline:
                result.update(service(int(os.getenv("FD3_PORT", "18616"))))
        elif args.cmd == "backup":
            result = backup(home() / DB, args.out)
        elif args.cmd == "restore":
            result = restore(args.folder, args.out)
        else:
            result = verify(args.folder)[0]
    except Problem as exc:
        result = {"error": str(exc)}
    except (ValueError, OSError, sqlite3.Error, RecursionError):
        result = {"error": "文件、端口或数据库异常，请检查配置、权限和可用空间。"}
    ok = "error" not in result
    print(json.dumps({"ok": ok, "action": args.cmd, **result}, ensure_ascii=False))
    return 0 if ok else 1


if __name__ == "__main__":
    os.umask(0o077)
    sys.exit(main())
