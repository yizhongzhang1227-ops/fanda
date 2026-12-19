"""Order submission receipts. Written inside the same transaction as the deposit."""

import hashlib
import json


def setup(db):
    db.execute(
        "CREATE TABLE IF NOT EXISTS fd_schema (component TEXT PRIMARY KEY, version INTEGER NOT NULL)"
    )
    version = db.execute(
        "SELECT version FROM fd_schema WHERE component='suite'"
    ).fetchone()
    if version and version[0] != 1:
        raise ValueError("本机数据版本不兼容，请核对版本或使用新的数据目录。")
    db.execute(
        "CREATE TABLE IF NOT EXISTS fd_receipts (token TEXT PRIMARY KEY, oid TEXT UNIQUE NOT NULL, fingerprint TEXT)"
    )
    db.execute("CREATE INDEX IF NOT EXISTS fd_audit_order ON fd_boundary(oid,id)")
    db.execute(
        "CREATE INDEX IF NOT EXISTS fd_inbox ON fd_ratelimit(channel,actor,peer,seen)"
    )
    if version:
        return
    # Prior branches persisted the key but not the full request. Never replay a migrated key.
    for oid, data in db.execute("SELECT oid,data FROM fd_orders"):
        token = json.loads(data).get("request")
        if token:
            db.execute("INSERT INTO fd_receipts VALUES(?,?,NULL)", (token, oid))
    db.execute("INSERT INTO fd_schema VALUES('suite',1)")


def validate(key):
    if (
        not isinstance(key, str)
        or not key.strip()
        or len(key) > 50
        or not key.isprintable()
    ):
        raise ValueError("请求编号须为 1 至 50 个可见字符。")


def lookup(db, d):
    if "request" not in d:
        return None, None
    token = d["request"]
    validate(token)
    payload = {k: v for k, v in d.items() if k not in ("actor", "request")}
    raw = json.dumps(
        payload, sort_keys=True, separators=(",", ":"), allow_nan=False
    ).encode()
    signature = hashlib.sha256(raw).hexdigest()
    prior = db.execute(
        "SELECT oid,fingerprint FROM fd_receipts WHERE token=?", (token,)
    ).fetchone()
    if prior and prior[1] and signature != prior[1]:
        raise ValueError("该请求编号已用于另一份委托，请核对原单后重新发单。")
    return prior[0] if prior else None, signature
