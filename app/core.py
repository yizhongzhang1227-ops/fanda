"""饭搭 3 · 订单、授权和积分在同一个 SQLite 事务内变更。"""

import contextlib
import json
import os
import re
import secrets
import sqlite3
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
        return Path.home() / "Library/Application Support/FandaCommunity"
    if os.name == "nt":
        return (
            Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData/Local"))
            / "FandaCommunity"
        )
    return (
        Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local/share"))
        / "fanda-community"
    )


HOME = data_home()
HOME.mkdir(parents=True, exist_ok=True, mode=0o700)
DB = HOME / "campus.sqlite3"
buyer = "P00"
names = {"P%02d" % i: n for i, n in enumerate(llm.NAMES)}
spots = {s["id"]: s["name"] for s in whu.spots()}
stages = {
    "talk": "助手协商中",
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
            if write:
                db.execute("BEGIN IMMEDIATE")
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
        persona.init(db)
        o = last(db)
        if o and o["state"] == "talk":
            o["state"] = "options"
            o["run"] = ""
            o["issue"] = "上次服务中断，已保留报价，可选一位本人处理或重谈。"
            save(db, o)
        expire(db)


def person(db, pid):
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
        p, id=pid, name=names[pid], style=style, credit=int(trust.credit(db, pid))
    )


def people(db):
    return [person(db, pid) for pid in names if pid != buyer]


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
    return {"stamp": row[1], "value": json.loads(row[2])} if row else None


def last(db, oid=None):
    r = (
        db.execute("select data from fd_orders where oid=?", (oid,)).fetchone()
        if oid
        else db.execute(
            "select data from fd_orders order by rowid desc limit 1"
        ).fetchone()
    )
    return json.loads(r[0]) if r else None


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
    o["messages"].append(rec)
    diary = {
        "PUBLISH": "posted",
        "SHORTLIST": "shortlist",
        "DECLINE": "declined",
        "OFFER": "offer",
        "COUNTER": "counter",
        "INTENT": "intent",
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
        for p in [buyer] + ([peer] if peer and peer != buyer else []):
            persona.record(
                db,
                p,
                o["id"],
                dict(
                    type=diary,
                    item=t["item"],
                    points=data.get("points", t["ideal"]),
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
    trust.refund(db, o["id"])
    o.update(state="expired" if ex else "cancelled", run="")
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


def expire(db):
    o = last(db)
    if expired(o):
        cancel(db, o, "超时无人完成接单，冻结积分原路退回。", True)


def clockwork():
    while True:
        time.sleep(2)
        try:
            with session(False) as db:
                due = expired(last(db))
            if due:
                with session() as db:
                    expire(db)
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
        "请本人逐一授权积分冻结、公开交接点和会面协商。",
    )
    f = d.get("pickup")
    to = d.get("dest")
    ok(f in spots and to in spots and f != to, "请选不同的武汉大学取餐点和交接点。")
    s = persona.settings(db, buyer)
    item = check_item(d.get("item"))
    start = integer(d, "now", 0, 1437)
    late = integer(d, "deadline", start + 1, 1439)
    wish = integer(d, "target", start, late)
    cap = integer(d, "points", 1, 50)
    ideal = integer(d, "ideal", 1, cap)
    ok(d.get("pref") in llm.PREF, "偏好选项无效")
    ok(d.get("mode") in ["model", "local"], "请选择协商模式")
    ok(d["mode"] == "local" or llm.READY, "模型暂未配置，可使用本地协商。")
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


def rank(db, t, omit=()):
    rows = []
    for p in people(db):
        if p["id"] in omit:
            continue
        if not guard(db, p["id"], buyer, t["item"])["ok"]:
            continue
        if p["id"] in persona.settings(db, buyer)["blocked"]:
            continue
        v = whu.evaluate(p, t)
        if (
            v["eligible"]
            and p["freeEnd"] > v["eta"]
            and max(p["freeStart"], v["eta"]) <= t["deadline"]
            and p["minPoints"] <= t["points"]
        ):
            rows.append({**p, **v})
    rows.sort(key=lambda x: (-x["score"], x["detour"], x["id"]))
    return rows


def prepare(db, o):
    t = o["task"]
    rows = rank(db, t, o["asked"])
    out = []
    for p in rows:
        if guard(db, p["id"], buyer, t["item"], True)["ok"]:
            out.append(p)
        if len(out) == 3:
            break
    o.update(
        pool=out,
        count=len(rows),
        offers={},
        chosen=None,
        deal=None,
        rejected=[],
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
    if not out:
        o.update(
            run="",
            state="options",
            issue="没有更多合适的同学。可取消退款，调整时间或积分再发。",
        )
        return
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


def launch(db, d):
    prev = last(db)
    ok(
        not prev or prev["state"] in TERMINAL,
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
    if d.get("request"):
        o["request"] = str(d["request"])[:50]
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
    prepare(db, o)
    ok(o["pool"], "这次没有符合路线和授权的同学。积分未扣，请放宽时限或换个取餐点。")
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
                data = {**data, "say": "已拦截敏感内容，请以结构化提议为准。"}
            if typ in ("OFFER", "INTENT"):
                o["offers"][src] = dict(data)
            event(db, o, typ, src, dst, data, source, roundno)
            save(db, o)

    try:
        with session(False) as db:
            o = last(db)
        if not live(o, oid, run):
            return
        peer, v = bargain.run(o["task"], o["pool"], emit, valid)
        with session() as db:
            o = last(db)
            if live(o, oid, run):
                o.update(chosen=peer, run="", state="options")
                save(db, o)
    except InterruptedError:
        pass
    except Exception:
        traceback.print_exc()
        with session() as db:
            o = last(db)
            if live(o, oid, run):
                o.update(
                    state="options",
                    run="",
                    issue="协商被打断。保留当前报价，可由双方本人继续。",
                )
                save(db, o)


def participant(o, pid):
    return next((p for p in o["pool"] if p["id"] == pid), None)


def next_peer(db, o, pid):
    o["rejected"].append(pid)
    o.update(state="options", deal=None, chosen=None)
    if all(p["id"] in o["rejected"] for p in o["pool"]):
        prepare(db, o)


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
    o = last(db)
    ok(o and o["id"] == d.get("oid"), "订单已更换，请刷新。")
    ok(d.get("rev") == o["rev"], "进度刚刚更新，请按最新状态再试。")
    t = o["task"]
    st = o["state"]
    act = d.get("action")
    peer = o.get("chosen")
    oid = o["id"]
    ok(not expired(o), "已超时，稍后自动退回。")
    p = participant(o, actor)
    if act == "cancel" and actor == buyer and st in OPEN:
        cancel(db, o, "小满撤回，已全额退回。")
        return o
    if act == "manual" and actor == buyer and st == "talk":
        o.update(state="options", run="", issue="已暂停模型回谈，请接单方本人核对。")
    elif act == "retry" and actor == buyer and st == "options" and o["pool"]:
        ok(not o["rejected"], "已有同学婉拒，请继续联系本轮其他同学。")
        o.update(
            state="talk", run=secrets.token_hex(6), offers={}, issue="", chosen=None
        )
    elif act == "pass" and st == "options" and p and actor not in o["rejected"]:
        event(
            db, o, "DECLINE", actor, buyer, {"say": "这一趟不方便，我先婉拒。"}, "本人"
        )
        next_peer(db, o, actor)
    elif act == "propose" and st == "options" and p and actor not in o["rejected"]:
        ok(d.get("confirm") is True, "请接单方本人确认时间、积分及公开交接点。")
        ok(
            ongoing(db, actor, buyer, t["item"])["ok"]
            and actor not in persona.settings(db, buyer)["blocked"],
            "当前授权不允许此笔接单。",
        )
        amount = integer(d, "points", p["minPoints"], t["points"])
        at = integer(
            d,
            "at",
            bargain.low_time(t, p),
            min(t["deadline"], p["freeEnd"] - 1, p.get("latest", 1440)),
        )
        deal = {
            "points": amount,
            "when": llm.clock(at),
            "dest": t["dest"],
            "place": t["toName"],
        }
        o.update(state="review", chosen=actor, deal=deal)
        event(
            db,
            o,
            "PROPOSED",
            actor,
            buyer,
            {**deal, "say": "我已核对取餐和交接条件，请小满确认。"},
            "本人",
        )
    elif act == "reject" and st == "review" and actor == buyer:
        event(
            db,
            o,
            "DECLINE",
            buyer,
            peer,
            {"say": "小满未接受提议，请换一位同学。"},
            "本人",
        )
        next_peer(db, o, peer)
    elif act == "lock" and st == "review" and actor == buyer:
        ok(d.get("confirm") is True, "小满需确认最后条件。")
        ok(
            ongoing(db, peer, buyer, t["item"])["ok"]
            and peer not in persona.settings(db, buyer)["blocked"],
            "授权变化，建议取消退款。",
        )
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
        trust.dispute(db, oid)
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
            trust.refund(db, oid)
            o.update(state="cancelled")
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
