"""饭搭 3 · 订单、授权和积分在同一个 SQLite 事务内变更。"""

import contextlib
import requests_store
import diary as journal
import json
import os
import re
import secrets
import sqlite3
import threading
import time
import traceback
from pathlib import Path

import bargain
import llm
import persona
import trust
import whu

ROOT = Path(__file__).resolve().parent


def data_home():
    """Keep the public build's state outside the checkout."""
    override = os.environ.get("FD3_DATA")
    if override:
        return Path(override).expanduser()
    import sys

    if sys.platform == "darwin":
        return Path.home() / "Library/Application Support/FandaPersonal"
    if os.name == "nt":
        return (
            Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData/Local"))
            / "FandaPersonal"
        )
    return (
        Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local/share"))
        / "fanda-personal"
    )


HOME = data_home() if os.environ.get("FD3_DATA") else data_home() / "suite"
HOME.mkdir(parents=True, exist_ok=True, mode=0o700)
DB = HOME / "campus.sqlite3"
buyer = "P00"
names = {"P%02d" % i: n for i, n in enumerate(llm.NAMES)}
spots = {s["id"]: s["name"] for s in whu.spots()}
stages = {
    "talk": "豚豚正在匹配",
    "options": "等接单方确认",
    "review": "等小满确认",
    "delivery": "取餐途中",
    "receipt": "等确认收餐",
    "dispute": "待人工复核",
    "rate": "互相评价",
    "done": "已完成",
    "cancelled": "已退回",
    "expired": "超时退回",
}
TERMINAL = {"done", "expired", "cancelled"}
OPEN = {"talk", "options", "review"}
INVITE_SECONDS = 90
FIELDS = ["start", "end", "freeStart", "freeEnd", "minPoints", "maxDetour", "willing"]


def ok(v, t):
    if not v:
        raise ValueError(t)


def integer(d, k, minv, maxv):
    val = d.get(k)
    ok(type(val) == int and minv <= val <= maxv, "请核对 " + k + " 范围")
    return val


def stamp():
    return int(time.time())


def nowtime():
    return time.strftime("%H:%M:%S")


def encode(v):
    return json.dumps(v, ensure_ascii=False, separators=(",", ":"))


@contextlib.contextmanager
def session(write=True):
    db = sqlite3.connect(DB, timeout=9)
    db.row_factory = sqlite3.Row
    try:
        with db:
            db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            yield db
    finally:
        db.close()


def setup():
    with session() as db:
        db.execute(
            "create table if not exists fd_orders(oid TEXT PRIMARY KEY, data TEXT)"
        )
        db.execute(
            "create table if not exists fd_profile(pid TEXT PRIMARY KEY, data TEXT)"
        )
        db.execute(
            "create table if not exists fd_drafts(key TEXT PRIMARY KEY, stamp INTEGER,value TEXT)"
        )
        trust.init(db)
        trust.expire_labs(db)
        persona.init(db)
        import boundary

        boundary.setup(db)
        requests_store.setup(db)
        # 按旧版的默认值一次性建档。保留已有的个人设置，包括接单意愿为零的档案。
        for pid in names:
            if pid == buyer:
                continue
            if not db.execute(
                "select 1 from fd_profile where pid=?", (pid,)
            ).fetchone():
                p = person(db, pid)
                db.execute(
                    "insert into fd_profile values(?,?)",
                    (pid, encode({k: p[k] for k in [*FIELDS, "style"]})),
                )
        o = last(db)
        if expired(o):
            expire(db)
        elif o and (
            o["state"] == "talk"
            or (o["state"] == "options" and not o.get("offerExpires"))
        ):
            # 旧版 options 中的 chosen 只是建议。未获同意时重新整理本批，不重扣积分。
            o["offers"] = {}
            resume(db, o)
            save(db, o)
        else:
            # 已确认的订单不重新选择，仍然沿用双方确认的条件。
            expire(db)


def person(db, pid, scores=None):
    i = int(pid[1:])
    pairs = [
        ("gui", "residence"),
        ("cafeteria", "residence"),
        ("gui", "mei"),
        ("library", "oldlib"),
        ("museum", "library"),
        ("gui", "residence"),
        ("field", "residence"),
        ("lake", "hubin"),
        ("gate", "gui"),
        ("cafeteria", "library"),
        ("cafeteria", "residence"),
        ("mei", "library"),
        ("cherry", "oldlib"),
        ("gate", "museum"),
        ("library", "gate"),
        ("museum", "mei"),
        ("hubin", "library"),
        ("cafeteria", "gui"),
        ("oldlib", "gate"),
        ("mei", "gui"),
        ("library", "hubin"),
    ]
    a, b = pairs[i]
    p = {
        "start": a,
        "end": b,
        "freeStart": [420, 650, 675, 1020, 0][i % 5],
        "freeEnd": [1400, 900, 930, 1300, 1440][i % 5],
        "minPoints": [2, 3, 2, 4, 3, 1, 2][i % 7],
        "maxDetour": [18, 14, 12, 20, 16, 15][i % 6],
        "willing": [99, 95, 75, 55, 81, 98, 83][i % 7],
    }
    row = db.execute("select data from fd_profile where pid=?", (pid,)).fetchone()
    if row:
        p.update(json.loads(row[0]))
    settings = persona.settings(db, pid)
    style = settings["style"] if pid == "P00" else ["温柔", "利落", "活泼"][i % 3]
    if row:
        style = json.loads(row[0]).get("style", style)
    return dict(
        p,
        id=pid,
        name=names[pid],
        style=style,
        credit=int(trust.credit(db, pid) if scores is None else scores[pid]),
    )


def people(db):
    # All twenty profiles in this ranking use the same settlement and rating snapshot.
    rows = trust._mainrows(db)
    flags = trust.flag(rows)
    scores = {
        pid: trust._score(rows, pid, flags)["score"] for pid in names if pid != buyer
    }
    return [person(db, pid, scores) for pid in names if pid != buyer]


def saveperson(db, pid, d):
    ok(d.get("start") in spots and d.get("end") in spots, "请使用校内点位")
    ok(d["start"] != d["end"], "请选择不同的出发点和目的地")
    a = integer(d, "freeStart", 0, 1438)
    b = integer(d, "freeEnd", 1, 1439)
    ok(a < b, "空闲结束应晚于开始")
    integer(d, "minPoints", 1, 50)
    integer(d, "maxDetour", 0, 90)
    integer(d, "willing", 0, 100)
    body = {k: d[k] for k in FIELDS}
    if pid != buyer and d.get("style") in ("温柔", "利落", "活泼"):
        body["style"] = d["style"]
    db.execute("insert or replace into fd_profile values(?,?)", (pid, encode(body)))
    return person(db, pid)


def putdraft(db, key, data):
    v = encode(data.get("value", {}))
    ok(len(v) < 3000, "草稿过长")
    ts = integer(data, "stamp", 1, int(time.time() * 1000) + 60000)
    db.execute(
        "insert into fd_drafts values(?,?,?) on conflict(key) do update set stamp=excluded.stamp,value=excluded.value where excluded.stamp>=fd_drafts.stamp",
        (key, ts, v),
    )


def draft(db, key="main"):
    row = db.execute("select * from fd_drafts where key=?", (key,)).fetchone()
    if not row:
        return None
    v = json.loads(row[2])
    brief = v.get("brief") if isinstance(v, dict) else None
    if not isinstance(brief, str):
        return None
    return {"stamp": row[1], "value": {"brief": brief[:160]}}


def last(db, oid=None):
    r = (
        db.execute("select data from fd_orders where oid=?", (oid,)).fetchone()
        if oid
        else db.execute(
            "select data from fd_orders order by rowid desc limit 1"
        ).fetchone()
    )
    return json.loads(r[0]) if r else None


def public_order(o, pid):
    """只向当前受邀人和发起人提供办理本单所需的结果。"""
    if not o:
        return None
    peer = o.get("chosen")
    guest = pid != buyer
    if guest and (
        pid not in names
        or pid != peer
        or not o.get("deal")
        or o["state"] == "talk"
        or expired(o)
        or invitation_due(o)
    ):
        return None
    out = {k: o[k] for k in ("id", "rev", "state", "created", "expires", "updated")}
    fields = [
        "item",
        "pickup",
        "dest",
        "fromName",
        "toName",
        "now",
        "deadline",
        "points",
    ]
    if not guest:
        fields.append("pref")
    out["task"] = {k: o["task"][k] for k in fields}
    visible = bool(
        peer and o.get("deal") and (guest or o["state"] not in ("talk", "options"))
    )
    out["chosen"] = peer if visible else None
    out["deal"] = (
        {k: o["deal"][k] for k in ("when", "points", "place", "dest")}
        if visible
        else None
    )
    if guest and visible:
        # 对方只获知自己的应收积分，发起人的冻结上限始终保密。
        out["task"]["points"] = out["deal"]["points"]
        p = participant(o, pid)
        if p:
            out["estimate"] = p["detour"]
    if o["state"] == "options" and o.get("offerExpires"):
        out["offerExpires"] = o["offerExpires"]
    if o.get("case"):
        out["case"] = o["case"]
    if o.get("reason") and o["state"] in ("cancelled", "expired"):
        out["reason"] = o["reason"]
    out["ratings"] = {
        actor: {k: v[k] for k in ("stars", "note") if k in v}
        for actor, v in o["ratings"].items()
        if actor in (buyer, peer) and (actor == pid or o["state"] == "done")
    }
    return out


def save(db, o):
    o["rev"] += 1
    o["updated"] = stamp()
    db.execute(
        "insert into fd_orders values(?,?) on conflict(oid) do update set data=excluded.data",
        (o["id"], encode(o)),
    )


def event(db, o, typ, src, dst, data, engine="规则", roundNo=0, peer=None):
    if not peer:
        peer = (
            dst
            if dst in names and dst != buyer
            else src
            if src in names and src != buyer
            else o.get("chosen")
        )
    t = o["task"]
    mid = o["id"] + "-" + str(len(o["messages"]) + 1).zfill(3)
    prior = next(
        (
            m["id"]
            for m in reversed(o["messages"])
            if m["from"] == dst and m["to"] == src
        ),
        None,
    )
    if typ in ("OFFER", "COUNTER", "INTENT", "SHORTLIST"):
        data = {**data, "advisory": True}
    rec = {
        "id": mid,
        "v": "FD-A2A/3.0",
        "order": o["id"],
        "batch": o["batch"],
        "round": roundNo,
        "type": typ,
        "ts": int(time.time() * 1000),
        "time": nowtime(),
        "from": src,
        "to": dst,
        "replyTo": prior,
        "source": engine,
        "data": data,
    }
    if typ in ("OFFER", "INVITE", "SHORTLIST", "COUNTER", "INTENT"):
        voice = t["style"] if src == buyer else (participant(o, src) or {}).get("style")
        if voice in journal.STYLES:
            rec["voice"] = voice
            word = (
                journal.followup(o["messages"], dst, data, roundNo)
                if typ == "COUNTER"
                else typ
            )
            rec["data"] = {
                **data,
                "say": journal.speak(word, voice, data.get("choice")),
            }
    o["messages"].append(rec)
    import boundary

    boundary.audit(db, o, typ)
    diary = {
        "PUBLISH": "posted",
        "LOCK": "confirmed",
        "PROPOSED": "accepted",
        "DROPOFF": "delivered",
        "SETTLED": "settled",
        "REVIEW": "review",
        "CANCEL": "cancelled",
        "DISPUTE": "dispute",
    }.get(typ)
    if typ == "CANCEL" and o["state"] == "expired":
        diary = "expired"
    if diary:
        # 私人日记只保留已授权的里程碑。评分在双方互评前仅写评价人自己的记录。
        owners = (
            [src]
            if typ == "REVIEW"
            else [buyer] + ([peer] if peer and peer != buyer else [])
        )
        for p in owners:
            persona.record(
                db,
                p,
                o["id"],
                dict(
                    type=diary,
                    item=t["item"],
                    points=(
                        data.get("points", t["ideal"])
                        if p == buyer
                        else (o.get("deal") or {}).get("points")
                    ),
                    when=data.get("when", llm.clock(t["deadline"])),
                    at=nowtime()[:5],
                    detail=data.get("say", "")[:72],
                    peer=peer if p == buyer else buyer,
                    id=mid,
                    choice=data.get("choice", ""),
                    stars=data.get("stars"),
                ),
            )


def expired(o):
    return o and o["state"] in OPEN and stamp() >= o["expires"]


def cancel(db, o, why, ex=False):
    trust.refund(db, o["id"], reason="超时退回" if ex else "撤回或未匹配退回")
    if o["state"] in ("talk", "options"):
        o.update(chosen=None, deal=None)
    o.update(
        state="expired" if ex else "cancelled", run="", offerExpires=None, reason=why
    )
    event(
        db,
        o,
        "CANCEL",
        "router",
        buyer,
        {"points": o["task"]["points"], "say": why},
        "系统",
    )
    save(db, o)


def invitation_due(o):
    return bool(
        o and o["state"] == "options" and stamp() >= (o.get("offerExpires") or 0)
    )


def expire(db):
    o = last(db)
    if expired(o):
        cancel(db, o, "委托到期，双方未完成确认，冻结积分已退回。", True)
    elif invitation_due(o):
        event(
            db,
            o,
            "TIMEOUT",
            "router",
            buyer,
            {"say": "本次邀请到期，继续匹配。"},
            "系统",
        )
        next_peer(db, o, o["chosen"])
        save(db, o)
        return o if o["state"] == "talk" else None


def clockwork():
    while True:
        time.sleep(2)
        try:
            with session(False) as db:
                o = last(db)
                due = bool(trust.due_labs(db))
            if due:
                with session() as db:
                    trust.expire_labs(db)
            if expired(o) or invitation_due(o):
                with session() as db:
                    resumed = expire(db)
                if resumed:
                    # 模型等待不应阻塞订单到期退款。
                    threading.Thread(
                        target=run_job,
                        args=(resumed["id"], resumed["run"]),
                        daemon=True,
                    ).start()
        except Exception:
            traceback.print_exc()


def guard(db, pid, fromid, value, consume=False):
    return persona.guard(db, pid, fromid, value, consume=consume)


def ongoing(db, a, b, v):
    return getattr(persona, "continue_guard", guard)(db, a, b, v)


def check_item(s):
    ok(
        isinstance(s, str)
        and 0 < len(s.strip()) <= 48
        and not llm.BAD.search(s)
        and not re.search(
            r"[<>{}]|(?:身份|电话|宿舍号|地址|课表|微信|号码|口令|密码|寝室|指令|联系方式|ignore|prompt)",
            s,
            re.I,
        ),
        "只填餐品和口味，勿填写隐私或指令",
    )
    return s.strip()


def task(db, d):
    ok(
        all(d.get(k) is True for k in ("payOK", "placeOK", "meetOK")),
        "请本人确认本次积分冻结、公共交接点和见面邀请。",
    )
    f = d.get("pickup")
    to = d.get("dest")
    ok(f in spots and to in spots and f != to, "请选不同的武汉大学取餐点和交接点。")
    s = persona.settings(db, buyer)
    item = check_item(d.get("item"))
    ok(not persona._risk(item), "请检查餐品与口味，勿填写私人信息。")
    start = integer(d, "now", 0, 1437)
    late = integer(d, "deadline", start + 1, 1439)
    wish = integer(d, "target", start, late)
    cap = integer(d, "points", 1, 50)
    ideal = integer(d, "ideal", 1, cap)
    ok(d.get("pref") in llm.PREF, "偏好选项无效")
    ok(d.get("mode") in ["model", "local"], "请选择助手模式")
    ok(d["mode"] == "local" or llm.READY, "模型暂未配置，可使用本地助手。")
    return dict(
        item=item,
        pickup=f,
        dest=to,
        fromName=spots[f],
        toName=spots[to],
        now=start,
        deadline=late,
        target=wish,
        points=cap,
        ideal=ideal,
        mode=d["mode"],
        rounds=integer(d, "rounds", 1, 3),
        pref=d["pref"],
        style=s["style"],
    )


GROUP_LIMIT = 3


def rank(db, t, omit=(), excluded=None, roster=None):
    """Only the operator can inspect explanations. Never expose a peer's trip."""
    rows = []
    blocked = persona.settings(db, buyer)["blocked"]
    seen = set(omit) | {buyer}
    for p in people(db) if roster is None else roster:
        pid = p["id"]
        if pid in seen:
            continue
        seen.add(pid)
        gate = guard(db, pid, buyer, t["item"])
        if pid in blocked or not gate["ok"]:
            why = "邀请频率受限" if gate.get("code") == "rate" else "授权或消息限制"
        else:
            v = whu.evaluate(p, t)
            if v["eligible"]:
                rows.append({**p, **v})
                continue
            why = v["reason"]
        if excluded is not None:
            excluded.append(dict(name=p["name"], reason=why))
    rows.sort(key=lambda p: bargain.priority(t, p))
    return rows


def shortlist(rows, allowed=lambda p: True):
    selected = []
    seen = set()
    for p in rows:
        if p["id"] not in seen and allowed(p):
            selected.append(p)
            seen.add(p["id"])
        if len(selected) >= GROUP_LIMIT:
            break
    return selected


def explain(p):
    return {
        k: p[k]
        for k in (
            "id",
            "name",
            "score",
            "scores",
            "reason",
            "eta",
            "slack",
            "pickupMinutes",
            "detour",
            "willing",
            "credit",
        )
    }


def prepare(db, o, rows=None):
    t = o["task"]
    if rows is None:
        rows = rank(db, t, o["asked"])
    out = shortlist(
        rows,
        lambda p: (
            p["id"] not in o["asked"]
            and guard(db, p["id"], buyer, t["item"], True)["ok"]
        ),
    )
    if not out:
        cancel(db, o, "没有其他合适的顺路同学，冻结积分已全额退回。")
        return
    o.setdefault("dispatch", []).append(
        {
            "batch": o["batch"] + 1,
            "eligible": len(rows),
            "people": [explain(p) for p in out],
            "time": stamp(),
        }
    )
    o.update(
        pool=out,
        count=len(rows),
        offers={},
        chosen=None,
        deal=None,
        rejected=[],
        offerExpires=None,
        issue="",
        batch=o["batch"] + 1,
    )
    event(
        db,
        o,
        "SCREEN",
        "router",
        buyer,
        {
            "candidates": len(names) - 1 - len(o["asked"]),
            "eligible": len(rows),
            "invited": [p["id"] for p in out],
        },
        "本机预筛",
    )
    for p in out:
        o["asked"].append(p["id"])
        event(
            db,
            o,
            "INVITE",
            "P00",
            p["id"],
            {**bargain.unpack(t), "授权": "仅征求方案"},
            "本人授权",
        )
    o.update(state="talk", run=secrets.token_hex(6))


def ready_for_order(o):
    """Settlement closes the financial transaction. Feedback is independent."""
    return not o or o["state"] in TERMINAL or o["state"] == "rate"


def launch(db, d):
    prev = last(db)
    ok(
        ready_for_order(prev),
        "还有一笔进行中的互助，请先处理当前订单。",
    )
    t = task(db, d)
    ttl = integer(d, "timeout", 30, 3600)
    o = dict(
        id="FD3-" + secrets.token_hex(5).upper(),
        task=t,
        created=stamp(),
        expires=stamp() + ttl,
        rev=0,
        batch=0,
        messages=[],
        ratings={},
        asked=[],
        run="",
        chosen=None,
    )
    if d.get("request") is not None:
        requests_store.validate(d["request"])
        o["request"] = d["request"]
        db.execute(
            "INSERT INTO fd_receipts VALUES(?,?,?)", (d["request"], o["id"], None)
        )
    rows = rank(db, t)
    ok(
        rows,
        "暂时没有合适的顺路同学，积分未扣。可以稍后再试，或调整时间和取餐点。",
    )
    trust.hold(db, o["id"], buyer, t["points"])
    event(
        db,
        o,
        "PUBLISH",
        buyer,
        "router",
        {
            "item": t["item"],
            "when": llm.clock(t["deadline"]),
            "points": t["points"],
            "say": "授权公开交接点，冻结上限积分。",
            "consent": ["escrow", "meeting_proposal", "public_pickup"],
        },
        "本人",
    )
    prepare(db, o, rows)
    save(db, o)
    db.execute("delete from fd_drafts where key=?", ("main",))
    return o


def live(o, oid, run):
    return (
        o
        and o["id"] == oid
        and o["run"] == run
        and o["state"] == "talk"
        and not expired(o)
    )


def participant(o, pid):
    return next((p for p in o["pool"] if p["id"] == pid), None)


def current_profile(db, o, pid):
    """发布后档案或黑名单可能有变化。再次核实，不重复消耗邀请配额。"""
    t = o["task"]
    if (
        not ongoing(db, pid, buyer, t["item"])["ok"]
        or pid in persona.settings(db, buyer)["blocked"]
    ):
        return None
    p = person(db, pid)
    v = whu.evaluate(p, t)
    return {**p, **v} if v["eligible"] else None


def resume(db, o):
    o.update(chosen=None, deal=None, offerExpires=None)
    pool = []
    for p in o["pool"]:
        if p["id"] not in o["rejected"]:
            fresh = current_profile(db, o, p["id"])
            if fresh:
                pool.append(fresh)
    if pool:
        o.update(pool=pool, state="talk", run=secrets.token_hex(8))
    else:
        prepare(db, o)


def reassign_blocked(db):
    o = last(db)
    if not o or o["state"] not in ("options", "review"):
        return None
    peer = o["chosen"]
    if peer not in persona.settings(db, buyer)["blocked"]:
        return None
    if expired(o):
        cancel(db, o, "委托已超时，积分已退回。", True)
        return o
    event(db, o, "REASSIGN", buyer, peer, {}, "授权变更")
    next_peer(db, o, peer)
    save(db, o)
    return o


def next_peer(db, o, pid):
    o["rejected"].append(pid)
    resume(db, o)


def run_job(oid, run):
    def valid():
        with session(False) as db:
            return live(last(db), oid, run)

    def emit(typ, src, dst, data, source, roundno):
        with session() as db:
            o = last(db)
            if not live(o, oid, run):
                raise InterruptedError
            peer = src if src != buyer else dst
            if (
                not ongoing(db, dst, src, data["say"])["ok"]
                or peer in persona.settings(db, buyer)["blocked"]
            ):
                data = {**data, "say": "只保留可行的结构化方案。"}
            if typ in ("OFFER", "INTENT"):
                o["offers"][src] = dict(data)
            event(db, o, typ, src, dst, data, source, roundno)
            save(db, o)

    # 先在事务中认领这一轮。重复启动、迟到的模型回复都不得覆盖新一轮。
    with session() as db:
        o = last(db)
        if not live(o, oid, run):
            return
        run = secrets.token_hex(8)
        o["run"] = run
        save(db, o)
    while live(o, oid, run):
        try:
            peer, v = bargain.run(o["task"], o["pool"], emit, valid, o["offers"])
            with session() as db:
                o = last(db)
                if not live(o, oid, run):
                    return
                fresh = current_profile(db, o, peer)
                if not fresh or fresh != participant(o, peer):
                    next_peer(db, o, peer)
                    save(db, o)
                    run = o["run"]
                    continue
                offer = bargain.checked(v, fresh, o["task"])
                deal = dict(
                    bargain.terms(offer),
                    dest=o["task"]["dest"],
                    place=o["task"]["toName"],
                )
                ttl = min(INVITE_SECONDS, max(8, (o["expires"] - o["created"]) // 3))
                o.update(
                    chosen=peer,
                    deal=deal,
                    run="",
                    state="options",
                    offerExpires=min(stamp() + ttl, o["expires"]),
                )
                save(db, o)
                return
        except InterruptedError:
            if not valid():
                return
        except Exception:
            traceback.print_exc()
        with session() as db:
            o = last(db)
            if not live(o, oid, run):
                return
            if o["task"]["mode"] == "model":
                o["task"]["mode"] = "local"
                o["offers"] = {}
                save(db, o)
            else:
                cancel(db, o, "本次匹配未能完成，冻结积分已全额退回。")
                return


def check_deal(db, o, d):
    deal, t = o["deal"], o["task"]
    peer = o["chosen"]
    p = current_profile(db, o, peer)
    ok(p, "当前行程或授权已变化，本次确认未生效。")
    bargain.checked({**deal, "say": "确认条件"}, p, t)
    ok(deal["dest"] == t["dest"] and deal["place"] == t["toName"], "交接点不一致。")
    # 拒绝旧版页面对协议条款的编辑。前端只需发送本人确认。
    expected = dict(deal, at=llm.minutes(deal["when"]), chosen=peer, peer=peer)
    ok(
        all(
            k not in d or type(d[k]) == type(v) and d[k] == v
            for k, v in expected.items()
        ),
        "只能确认助手拟定的条件，无法修改或换人。",
    )


def finish(db, o, amt):
    payee = o["chosen"]
    trust.release(db, o["id"], payee, amt)
    o["state"] = "rate"
    event(
        db,
        o,
        "SETTLED",
        "router",
        payee,
        {
            "points": amt,
            "when": o["deal"]["when"],
            "returned": o["task"]["points"] - amt,
            "say": "已按确认金额放款，差额退回。",
        },
        "账本",
    )


def mutate(db, d, actor, admin=False):
    # Allow feedback on an earlier settled order. All other actions remain
    # restricted to the current order and still require its exact revision.
    historic = d.get("action") == "rate" and isinstance(d.get("oid"), str)
    o = last(db, d["oid"] if historic else None)
    ok(o and o["id"] == d.get("oid"), "订单已更换，请刷新。")
    # 两方在同一版本分别评价，另一人的提交不改变本人可见内容。
    parallel_rating = (
        d.get("action") == "rate"
        and o["state"] == "rate"
        and len(o["ratings"]) == 1
        and actor not in o["ratings"]
        and d.get("rev") == o["rev"] - 1
    )
    ok(
        type(d.get("rev")) is int and (d["rev"] == o["rev"] or parallel_rating),
        "进度刚刚更新，请按最新状态再试。",
    )
    ok(actor in names, "无此角色。")
    t = o["task"]
    st = o["state"]
    act = d.get("action")
    peer = o.get("chosen")
    oid = o["id"]
    ok(not expired(o), "已超时，稍后自动退回。")
    if act == "cancel" and actor == buyer and st in OPEN:
        cancel(db, o, "小满撤回，已全额退回。")
        return o
    ok(not invitation_due(o), "本次邀请已过期，豚豚会继续寻找。")
    if act == "pass" and st == "options" and actor == peer:
        event(
            db, o, "DECLINE", actor, buyer, {"say": "这一趟不方便，我先婉拒。"}, "本人"
        )
        next_peer(db, o, actor)
    elif act == "propose" and st == "options" and actor == peer:
        ok(d.get("confirm") is True, "请接单方本人确认时间、积分及公开交接点。")
        check_deal(db, o, d)
        o.update(state="review", offerExpires=None)
        event(
            db,
            o,
            "PROPOSED",
            actor,
            buyer,
            {**o["deal"], "say": "我已核对取餐和交接条件，请小满确认。"},
            "本人",
        )
    elif act == "lock" and st == "review" and actor == buyer:
        ok(d.get("confirm") is True, "小满需确认最后条件。")
        check_deal(db, o, d)
        o["state"] = "delivery"
        event(
            db,
            o,
            "LOCK",
            buyer,
            peer,
            {**o["deal"], "say": "双方已确认，其他邀请关闭。"},
            "本人",
        )
    elif act == "deliver" and st == "delivery" and actor == peer:
        o["state"] = "receipt"
        event(
            db,
            o,
            "DROPOFF",
            peer,
            buyer,
            {**o["deal"], "say": "我已经送到了，请核对餐品。"},
            "本人",
        )
    elif act == "pay" and st == "receipt" and actor == buyer:
        ok(d.get("confirm") is True, "本人确认收货才能转分。")
        event(db, o, "RECEIPT", buyer, peer, o["deal"], "本人")
        finish(db, o, o["deal"]["points"])
    elif act == "dispute" and st in ["delivery", "receipt"] and actor in (buyer, peer):
        reason = d.get("reason", "交接异常")
        ok(
            reason in ("未收到餐品", "餐品不符", "交接异常", "送达待核实"),
            "请选择有效的争议原因",
        )
        trust.dispute(db, oid)
        o["case"] = dict(reason=reason, opened=stamp(), by=actor)
        o["state"] = "dispute"
        event(
            db,
            o,
            "DISPUTE",
            actor,
            peer if actor == buyer else buyer,
            {"say": "暂停结算，交由本机演示裁判人工核对。"},
            "本人",
        )
    elif act in ("resolve_refund", "resolve_pay") and admin and st == "dispute":
        ok(d.get("confirm") is True, "需要模拟裁判本人确认")
        ruling = d.get("basis", "人工核实")
        ok(
            ruling
            in (
                "人工核实",
                "双方确认未交付",
                "双方确认已交付",
                "双方协商一致",
                "核实接单人未履约",
            ),
            "请选择有效的裁定依据",
        )
        ok(
            ruling != ("双方确认未交付" if act == "resolve_pay" else "双方确认已交付"),
            "裁定与交付情况不一致",
        )
        ok(act == "resolve_refund" or ruling != "核实接单人未履约", "未履约不能放款")
        o.setdefault("case", {"reason": "交接异常"}).update(
            closed=stamp(),
            basis=ruling,
            outcome="退款" if act == "resolve_refund" else "放款",
        )
        event(
            db,
            o,
            "RULING",
            "裁判",
            peer,
            {"say": "退回积分" if act == "resolve_refund" else "按约放款"},
            "人工",
        )
        if act == "resolve_refund":
            trust.refund(db, oid, peer if ruling == "核实接单人未履约" else None)
            o.update(state="cancelled", reason="裁定退回，已全额退款。")
            event(
                db,
                o,
                "CANCEL",
                "router",
                buyer,
                {"points": t["points"], "say": "裁定退回，已全额退款。"},
                "人工",
            )
        else:
            finish(db, o, o["deal"]["points"])
    elif (
        act == "rate"
        and st == "rate"
        and actor in (peer, buyer)
        and actor not in o["ratings"]
    ):
        other = peer if actor == buyer else buyer
        stars = integer(d, "stars", 1, 5)
        note = d.get("note", "")
        ok(
            type(note) == str
            and len(note) <= 90
            and (
                not note
                or (not llm.BAD.search(note) and ongoing(db, other, actor, note)["ok"])
            ),
            "请去掉隐私信息或敏感话题。",
        )
        trust.rate(db, oid, actor, other, stars, note)
        o["ratings"][actor] = {"stars": stars, "note": note}
        event(
            db,
            o,
            "REVIEW",
            actor,
            other,
            {
                "stars": stars,
                "say": note or "已评价",
                "points": o["deal"]["points"],
                "when": o["deal"]["when"],
            },
            "本人",
        )
        if len(o["ratings"]) == 2:
            o["state"] = "done"
    else:
        raise ValueError("当前角色或订单阶段不支持该操作，请核对最新进度。")
    save(db, o)
    return o
