"""饭搭 | 仅模拟积分与场景内信用。调用方持有 SQLite 事务和角色授权。"""

import re
import time
import uuid
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from fractions import Fraction

TZ = timezone(timedelta(hours=8))
NAMES = "小满 青禾 可可 阿澈 南星 泡泡 花卷 云朵 大麦 七七 叶子 圆圆 麦芽 沐言 一一 方糖 石头 橙子 晓月 竹青 乐乐".split()
IDS = {f"P{i:02}": name for i, name in enumerate(NAMES)}
SAMPLES = 220


def _now():
    return int(time.time())


def _str(t):
    return datetime.fromtimestamp(t, TZ).strftime("%m-%d %H:%M:%S")


def _start():
    return int(
        datetime.now(TZ).replace(hour=0, minute=0, second=0, microsecond=0).timestamp()
    )


def _must(condition, why):
    if not condition:
        raise ValueError(why)


def _integer(v, low, high):
    _must(
        type(v) is int and low <= v <= high,
        "请输入 %d 至 %d 之间的整数。" % (low, high),
    )
    return v


def _user(pid):
    _must(type(pid) is str and pid in IDS, "无效的互助角色。")
    return pid


def _main(oid):
    _must(
        isinstance(oid, str) and re.fullmatch("FD3-[A-Za-z0-9_.:-]{1,104}", oid),
        "主订单号无效。",
    )


def _lock(db):
    # 把写操作序列化。调用方控制事务边界，不能调用 executescript。
    db.execute("UPDATE tr_mutex SET v=v WHERE v=1")


def init(db):
    for s in (
        "CREATE TABLE IF NOT EXISTS tr_mutex(v INTEGER PRIMARY KEY)",
        "CREATE TABLE IF NOT EXISTS tr_wallet(pid TEXT PRIMARY KEY, avail INTEGER CHECK(avail>=0), locked INTEGER CHECK(locked>=0), onecap INTEGER, daycap INTEGER)",
        "CREATE TABLE IF NOT EXISTS tr_deal(oid TEXT PRIMARY KEY, payer TEXT, cap INTEGER, status TEXT, payee TEXT, paid INTEGER, created INTEGER, ended INTEGER, failed TEXT)",
        "CREATE TABLE IF NOT EXISTS tr_ledger(id INTEGER PRIMARY KEY, oid TEXT, event TEXT, who TEXT, delta_a INTEGER, delta_l INTEGER, after_a INTEGER, after_l INTEGER, ts INTEGER)",
        "CREATE INDEX IF NOT EXISTS tr_owner ON tr_deal(payer,created)",
        "CREATE INDEX IF NOT EXISTS tr_details ON tr_ledger(oid,id)",
        "CREATE TABLE IF NOT EXISTS tr_rating(oid TEXT, who TEXT, peer TEXT, stars INTEGER, note TEXT, ts INTEGER, PRIMARY KEY(oid,who))",
        "CREATE TABLE IF NOT EXISTS tr_lab(actor TEXT PRIMARY KEY, wallet TEXT, last_oid TEXT)",
        "CREATE TABLE IF NOT EXISTS tr_examples(oid TEXT PRIMARY KEY, payer TEXT, payee TEXT, at INTEGER, done INTEGER, a INTEGER, b INTEGER)",
        "CREATE TABLE IF NOT EXISTS tr_quote(oid TEXT PRIMARY KEY,points INTEGER)",
        "CREATE TABLE IF NOT EXISTS tr_trial(actor TEXT, who TEXT, stars INTEGER, note TEXT, PRIMARY KEY(actor,who))",
    ):
        db.execute(s)
    db.execute("INSERT OR IGNORE INTO tr_mutex VALUES(1)")
    for i in IDS:
        _open(db, i)
    if db.execute("SELECT COUNT(*) FROM tr_examples").fetchone()[0] != SAMPLES:
        db.executemany(
            "INSERT OR IGNORE INTO tr_examples VALUES(?,?,?,?,?,?,?)", sample_rows()
        )


def _open(db, pid, n=100):
    db.execute("INSERT OR IGNORE INTO tr_wallet VALUES(?,?,0,50,100)", (pid, n))


def _wallet(db, pid):
    w = db.execute("SELECT * FROM tr_wallet WHERE pid=?", (pid,)).fetchone()
    _must(w, "未找到积分账户。")
    return dict(w)


def balance(db, pid):
    return _wallet(db, _user(pid))["avail"]


def _daily(db, pid):
    return db.execute(
        "SELECT COALESCE(SUM(CASE WHEN status='refunded' THEN 0 WHEN status='paid' THEN paid ELSE cap END),0) FROM tr_deal WHERE payer=? AND created>=?",
        (pid, _start()),
    ).fetchone()[0]


def _entry(db, oid, pid, kind, da, dl):
    db.execute(
        "UPDATE tr_wallet SET avail=avail+?,locked=locked+? WHERE pid=?", (da, dl, pid)
    )
    w = _wallet(db, pid)
    db.execute(
        "INSERT INTO tr_ledger(oid,event,who,delta_a,delta_l,after_a,after_l,ts) VALUES(?,?,?,?,?,?,?,?)",
        (oid, kind, pid, da, dl, w["avail"], w["locked"], _now()),
    )


def _order(db, oid, optional=False):
    r = db.execute("SELECT * FROM tr_deal WHERE oid=?", (oid,)).fetchone()
    if r:
        return dict(r)
    if not optional:
        raise ValueError("未找到此笔冻结记录。")


def hold(db, oid, payer, points):
    _main(oid)
    _user(payer)
    return _hold(db, oid, payer, points)


def _hold(db, oid, payer, points):
    _integer(points, 1, 50)
    _lock(db)
    r = _order(db, oid, True)
    if r:
        _must(
            r["payer"] == payer and r["cap"] == points, "该单已冻结，不能重复修改授权。"
        )
        return r
    w = _wallet(db, payer)
    _must(points <= w["onecap"], "超过单笔上限，请降低积分或修改限额。")
    _must(_daily(db, payer) + points <= w["daycap"], "超过今日上限，未扣分。")
    _must(points <= w["avail"], "可用积分不足，未扣分。")
    db.execute(
        "INSERT INTO tr_deal VALUES(?,?,?,'held',NULL,0,?,NULL,NULL)",
        (oid, payer, points, _now()),
    )
    _entry(db, oid, payer, "冻结", -points, points)
    return _order(db, oid)


def release(db, oid, payee, points=None):
    _main(oid)
    _user(payee)
    return _release(db, oid, payee, points)


def _release(db, oid, payee, points=None):
    _lock(db)
    r = _order(db, oid)
    p = r["cap"] if points is None else _integer(points, 1, r["cap"])
    payer = r["payer"]
    delta = r["cap"] - p
    _must(payer != payee, "不能向自己放款。")
    if r["status"] == "paid":
        _must(r["payee"] == payee and r["paid"] == p, "该订单已按其他条件结算。")
        return r
    _must(r["status"] in ("held", "accepted", "dispute"), "订单已退回，无法再放款。")
    _must(_wallet(db, payer)["locked"] >= r["cap"], "冻结余额不足，请人工复核。")
    _wallet(db, payee)
    if r["status"] == "dispute":
        _entry(db, oid, payer, "人工判给接单方", 0, 0)
    if delta:
        _entry(db, oid, payer, "差额退回", delta, -delta)
    _entry(db, oid, payer, "解冻放款", 0, -p)
    _entry(db, oid, payee, "收到积分", p, 0)
    db.execute(
        "UPDATE tr_deal SET status='paid',paid=?,payee=?,ended=? WHERE oid=?",
        (p, payee, _now(), oid),
    )
    return _order(db, oid)


def refund(db, oid, failed_peer=None, *, reason="退回冻结"):
    _main(oid)
    if failed_peer is not None:
        _user(failed_peer)
    return _refund(db, oid, failed_peer, reason)


def _refund(db, oid, failed_peer=None, reason="退回冻结"):
    _lock(db)
    r = _order(db, oid)
    if r["status"] == "refunded":
        _must(r["failed"] == failed_peer, "退款已登记，不能重写裁定。")
        return r
    _must(r["status"] != "paid", "该单已经放款，不能重复退款。")
    _must(_wallet(db, r["payer"])["locked"] >= r["cap"], "冻结余额不足，请人工复核。")
    if r["status"] == "dispute":
        reason = "人工裁定退回"
    _entry(db, oid, r["payer"], reason, r["cap"], -r["cap"])
    db.execute(
        "UPDATE tr_deal SET status='refunded',ended=?,failed=? WHERE oid=?",
        (_now(), failed_peer, oid),
    )
    return _order(db, oid)


def dispute(db, oid):
    _main(oid)
    return _dispute(db, oid)


def _dispute(db, oid):
    _lock(db)
    r = _order(db, oid)
    if r["status"] == "dispute":
        return r
    _must(r["status"] in ("held", "accepted"), "已完成的账目不能再次冻结。")
    db.execute("UPDATE tr_deal SET status='dispute' WHERE oid=?", (oid,))
    _entry(db, oid, r["payer"], "争议转人工", 0, 0)
    return _order(db, oid)


def _note(s):
    _must(
        type(s) is str and len(s) <= 120 and not re.search(r"\d{7,}|@|https?://", s),
        "评语限 120 字，不要填写真实联系方式。",
    )
    return s.strip()


def rate(db, oid, actor, peer, stars, note=""):
    _main(oid)
    _user(actor)
    _user(peer)
    _integer(stars, 1, 5)
    note = _note(note)
    _lock(db)
    r = _order(db, oid)
    _must(
        r["status"] == "paid" and {actor, peer} == {r["payer"], r["payee"]},
        "仅成功放款后的互助双方可以互评。",
    )
    old = db.execute(
        "SELECT * FROM tr_rating WHERE oid=? AND who=?", (oid, actor)
    ).fetchone()
    if old:
        _must(
            old["stars"] == stars and old["note"] == note, "本单已评价，不能重复计分。"
        )
    else:
        db.execute(
            "INSERT INTO tr_rating VALUES(?,?,?,?,?,?)",
            (oid, actor, peer, stars, note, _now()),
        )
    return {"stars": stars, "note": note, "peer": peer}


def sample_rows():
    base = int(datetime(2026, 10, 15, 9, tzinfo=TZ).timestamp())

    def who(i):
        return "P%02d" % (i % 21)

    for i in range(210):
        helper = who(i + 1 + i // 21)
        ok = int((7 * i + 3) % 23 not in (0, 1))
        a = [5, 4, 5, 3, 4, 5, 5, 4][i % 8] if ok else None
        b = [5, 4, 5, 5, 4, 4, 3, 5, 5][i % 9] if ok else None
        yield ("S%03d" % (i + 1), who(i), helper, base + i * 14400, ok, a, b)
    at = base + 220 * 14400
    for i, (x, y, dt) in enumerate(
        [
            (0, 1, 0),
            (1, 0, 86400),
            (0, 1, 172800),
            (2, 3, 259200),
            (3, 4, 261000),
            (4, 2, 262800),
            (6, 5, 432000),
            (7, 5, 432110),
            (8, 5, 432245),
            (9, 5, 432367),
        ]
    ):
        yield ("S%03d" % (211 + i), who(x), who(y), at + dt, 1, 5, 5)


def flag(rows):
    """滞后窗口扫描。命中的整组订单待复核，同一笔按集合去重。"""
    f = defaultdict(set)
    pairs = defaultdict(list)
    recent = []
    incoming = defaultdict(list)

    def mark(k, grp):
        for r in grp:
            f[r["oid"]].add(k)

    for r in sorted(rows, key=lambda r: r["at"]):
        if not r["done"] or not r["payee"]:
            continue
        x, y, t = r["payer"], r["payee"], r["at"]
        if r["a"] == 5:
            ls = incoming[y] = [u for u in incoming[y] if t - u["at"] <= 600] + [r]
            if len({u["payer"] for u in ls}) >= 4:
                mark("rush", ls)
        if (r["a"], r["b"]) != (5, 5):
            continue
        key = tuple(sorted((x, y)))
        ls = pairs[key] = [u for u in pairs[key] if t - u["at"] <= 604800] + [r]
        if len(ls) >= 3:
            mark("pair", ls)
        recent = [u for u in recent if t - u["at"] <= 86400]
        for u in recent:
            z = u["payee"]
            if u["payer"] == y and z != x:
                for v in recent:
                    if v["payer"] == z and v["payee"] == x:
                        mark("ring", [u, v, r])
        recent.append(r)
    return f


def _score(records, pid, flags):
    due = ok = stars = count = skip = 0
    for r in records:
        if pid not in (r["payer"], r["payee"]):
            continue
        if flags.get(r["oid"]):
            skip += 1
            continue
        if r["payee"] == pid:
            due += 1
            ok += int(r["done"])
        s = r["a"] if r["payee"] == pid else r["b"]
        if s is not None:
            stars += s
            count += 1
    fulfil = Fraction(ok, due) if due else Fraction(7, 10)
    avg = Fraction(stars, count) if count else Fraction(7, 2)
    partA = 70 * fulfil
    partB = 6 * avg
    return dict(
        due=due,
        ok=ok,
        total=stars,
        count=count,
        skip=skip,
        avg=round(float(avg), 3),
        percent=round(float(fulfil * 100), 2),
        a=round(float(partA), 3),
        b=round(float(partB), 3),
        score=int(partA + partB + Fraction(1, 2)),
    )


def _mainrows(db):
    return [
        dict(r)
        for r in db.execute("""SELECT d.oid,d.payer,coalesce(d.payee,d.failed) payee,d.ended AS 'at',d.status='paid' done,
     CASE WHEN b.stars IS NOT NULL THEN a.stars END AS a,
     CASE WHEN a.stars IS NOT NULL THEN b.stars END AS b,
     a.stars IS NOT NULL AS submitted
     FROM tr_deal d LEFT JOIN tr_rating a ON d.oid=a.oid AND d.payer=a.who
     LEFT JOIN tr_rating b ON d.oid=b.oid AND d.payee=b.who
     WHERE d.oid LIKE 'FD3-%' AND (d.status='paid' OR (d.status='refunded' AND d.failed IS NOT NULL))""")
    ]


def credit(db, pid):
    _user(pid)
    rows = _mainrows(db)
    return _score(rows, pid, flag(rows))["score"]


def _limits(db, pid, data):
    one = _integer(data.get("onecap"), 1, 50)
    day = _integer(data.get("daycap"), 1, 500)
    db.execute("UPDATE tr_wallet SET onecap=?,daycap=? WHERE pid=?", (one, day, pid))


def _wallet_info(db, pid):
    w = _wallet(db, pid) if pid else dict(avail=100, locked=0, onecap=50, daycap=100)
    w.pop("pid", None)
    w["today"] = _daily(db, pid) if pid else 0
    w["remaining"] = max(0, w["daycap"] - w["today"])
    return w


def _journal(db, pid, is_demo=False):
    if not pid:
        return []
    rows = db.execute(
        "SELECT * FROM tr_deal WHERE payer=? OR payee=? ORDER BY created DESC,rowid DESC",
        (pid, pid),
    )
    orders = []
    for row in rows:
        o = dict(row)
        events = []
        for evt in db.execute(
            "SELECT * FROM tr_ledger WHERE oid=? ORDER BY id", (o["oid"],)
        ):
            ev = dict(evt)
            v = ev.pop("who")
            if is_demo:
                ev["name"] = "发单人" if v == pid else "接单人"
            else:
                ev["name"] = IDS.get(v, "另一方")
                if v != pid:
                    ev["after_a"] = ev["after_l"] = None
            ev["time"] = _str(ev.pop("ts"))
            events.append(ev)
        o["events"] = events
        o["ok"] = not sum(evt["delta_l"] + evt["delta_a"] for evt in events)
        o["time"] = _str(o["created"])
        for k in ("payer", "payee", "failed"):
            o.pop(k)
        orders.append(o)
    return orders


def due_labs(db):
    return db.execute(
        "SELECT oid FROM tr_deal WHERE status='held' AND oid LIKE 'LAB-%' AND created<=?",
        (_now() - 60,),
    ).fetchall()


def expire_labs(db):
    # Recheck while holding the same write transaction as accept/refund.
    for row in due_labs(db):
        _refund(db, row["oid"], reason="未接单自动退回")


def _labstate(db, actor):
    return db.execute(
        "SELECT wallet,last_oid FROM tr_lab WHERE actor=?", (actor,)
    ).fetchone()


def _escrow(db, actor):
    lab = _labstate(db, actor)
    pid = lab["wallet"] if lab else None
    docs = _journal(db, pid, True)
    last = docs[0] if docs else {}
    if last:
        q = db.execute(
            "SELECT points FROM tr_quote WHERE oid=?", (last["oid"],)
        ).fetchone()
        last["proposal"] = q[0] if q else last["paid"] or last["cap"]
        last["remaining"] = (
            max(0, last["created"] + 60 - _now()) if last["status"] == "held" else None
        )
    w = _wallet_info(db, pid)
    peer = _wallet(db, pid + "-R")["avail"] if pid else 0
    return {
        "actor": actor,
        "name": IDS[actor],
        "main": _wallet_info(db, actor),
        "orders": _journal(db, actor),
        "lab": w,
        "peer": peer,
        "examples": docs,
        "sum": w["avail"] + w["locked"] + peer,
    }


def _lab(db, actor, d):
    a = d.get("action")
    _must(
        a
        in (
            "limits",
            "expire",
            "hold",
            "accept",
            "confirm",
            "timeout",
            "dispute",
            "refund",
            "award",
            "new",
        ),
        "无效的演练动作。",
    )
    _lock(db)
    lab = _labstate(db, actor)
    if a == "new" or lab is None:
        if lab and lab["last_oid"]:
            _must(
                _order(db, lab["last_oid"])["status"] in ("paid", "refunded"),
                "请先处理完当前冻结单。",
            )
        pid = "DEMO-" + uuid.uuid4().hex
        _open(db, pid)
        _open(db, pid + "-R", 0)
        db.execute("INSERT OR REPLACE INTO tr_lab VALUES(?,?,NULL)", (actor, pid))
        lab = _labstate(db, actor)
    pid = lab["wallet"]
    oid = lab["last_oid"]
    cur = _order(db, oid) if oid else {}
    if cur and cur["status"] == "held" and _now() >= cur["created"] + 60:
        _refund(db, oid, reason="未接单自动退回")
        if a not in ("limits", "new", "hold"):
            return
        cur = _order(db, oid)
    if a == "limits":
        _limits(db, pid, d)
    elif a == "hold":
        _must(
            not cur or cur["status"] in ("paid", "refunded"),
            "已有冻结单，不能重复下单。",
        )
        amount = _integer(d.get("cap"), 1, 50)
        points = _integer(d.get("points"), 1, amount)
        new_id = "LAB-" + uuid.uuid4().hex[:12].upper()
        _hold(db, new_id, pid, amount)
        # 未结算的提议金额单独记录，不计为已入账积分。
        db.execute("INSERT INTO tr_quote VALUES(?,?)", (new_id, points))
        db.execute("UPDATE tr_lab SET last_oid=? WHERE actor=?", (new_id, actor))
    elif a not in ("new", "expire"):
        _must(cur and d.get("oid") == oid, "当前演练单已变化，请刷新。")
        expected = {
            "accept": "held",
            "confirm": "accepted",
            "timeout": "held",
            "dispute": "accepted",
            "refund": "dispute",
            "award": "dispute",
        }
        _must(cur["status"] == expected[a], "此状态不能执行该动作。")
        if a == "accept":
            db.execute("UPDATE tr_deal SET status='accepted' WHERE oid=?", (oid,))
            _entry(db, oid, pid + "-R", "模拟本人接单", 0, 0)
        elif a == "timeout":
            _refund(db, oid, reason="模拟等待期满退回")
        elif a == "dispute":
            _dispute(db, oid)
        elif a == "refund":
            _refund(db, oid)
        else:
            q = db.execute("SELECT points FROM tr_quote WHERE oid=?", (oid,)).fetchone()
            _release(db, oid, pid + "-R", q[0] if q else cur["paid"] or cur["cap"])


def _credit(db, actor):
    main = _mainrows(db)
    liveflags = flag(main)
    records = [dict(r) for r in db.execute("SELECT * FROM tr_examples ORDER BY at")]
    flags = flag(records)
    demo = {k: _score(records, k, flags) for k in IDS}
    for r in records:
        r["flags"] = sorted(flags.get(r["oid"], set()))
        r["time"] = _str(r["at"])
    votes = {
        r["who"]: {"stars": r["stars"], "note": r["note"]}
        for r in db.execute("SELECT * FROM tr_trial WHERE actor=?", (actor,))
    }
    test = {
        "oid": "TEST-221",
        "payer": "P00",
        "payee": "P10",
        "at": _now(),
        "done": 1,
        "a": votes.get("P00", {}).get("stars"),
        "b": votes.get("P10", {}).get("stars"),
    }
    after = {k: _score(records + [test], k, flags) for k in ("P00", "P10")}
    return {
        "actor": actor,
        "name": IDS[actor],
        "own": _score(main, actor, liveflags),
        "names": IDS,
        "scores": demo,
        "records": records,
        "trial": votes,
        "after": after,
    }


def handle(db, path, data, actor):
    """只接受宿主认证的角色。主单状态变更不在这些演练接口中开放。"""
    _user(actor)
    d = {} if data is None else data
    _must(type(d) is dict, "请求格式错误。")
    if path == "/api/trust/escrow":
        return _escrow(db, actor)
    if path == "/api/trust/credit":
        return _credit(db, actor)
    if path == "/api/trust/limits":
        _lock(db)
        _limits(db, actor, d)
        return _escrow(db, actor)
    if path == "/api/trust/lab":
        _lab(db, actor, d)
        return _escrow(db, actor)
    if path == "/api/trust/review":
        _lock(db)
        role = d.get("who")
        if role == "reset":
            db.execute("DELETE FROM tr_trial WHERE actor=?", (actor,))
        else:
            _must(role in ("P00", "P10"), "仅允许切换演练单的两位参与者。")
            score = _integer(d.get("stars"), 1, 5)
            old = db.execute(
                "SELECT 1 FROM tr_trial WHERE actor=? AND who=?", (actor, role)
            ).fetchone()
            _must(not old, "这个模拟角色已评价，不能重复计分。")
            db.execute(
                "INSERT INTO tr_trial VALUES(?,?,?,?)",
                (actor, role, score, _note(d.get("note", ""))),
            )
        return _credit(db, actor)
    raise ValueError("未找到该互助页面。")
