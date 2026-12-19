"""第 15 题。只在本机操作台开放，模拟回执和本人接单分开统计。"""

import hashlib
import json

import core as C
import delegation


def plan(db, case):
    C.ok(isinstance(case, dict), "请填写求助。")
    prefs = C.persona.settings(db, C.buyer)
    for key in ("pickup", "dest"):
        C.ok(
            isinstance(case.get(key), str) and case[key] in C.spots, "请选择图中地点。"
        )
    C.ok(case["pickup"] != case["dest"], "取餐、交接地点不能相同。")
    now = C.integer(case, "now", 0, 1437)
    deadline = C.integer(case, "deadline", now + 1, 1439)
    points = C.integer(case, "points", 1, 50)
    item = C.check_item(case.get("item"))
    C.ok(not C.persona._risk(item), "只填写虚构餐品。")
    return dict(
        item=item,
        pickup=case["pickup"],
        dest=case["dest"],
        now=now,
        deadline=deadline,
        points=points,
        pref=prefs["preference"],
        ideal=min(points, prefs["ideal"]),
        target=max(now, deadline - 15),
        rounds=3,
        mode="model" if prefs["useModel"] and C.llm.READY else "local",
        timeout=900,
    )


def publish(db, data):
    t = plan(db, data.get("case"))
    C.ok(data["case"].get("mode", "local") == t["mode"], "协商方式已变化，请重新预览并授权。")
    prefs = C.persona.settings(db, C.buyer)
    C.ok(
        t["points"] <= prefs["points"],
        "超过本人积分上限，请降低积分或先修改「我的助手」。",
    )
    C.ok(
        isinstance(data.get("request"), str) and 0 < len(data["request"]) <= 50,
        "请重新核对派单。",
    )
    return C.launch(
        db,
        dict(
            t,
            request=data["request"],
            payOK=data.get("payOK"),
            placeOK=data.get("placeOK"),
            meetOK=data.get("meetOK"),
        ),
    )


def demo_reply(t, p):
    # One reproducible draw per request and virtual peer, independent of list order.
    key = [t[k] for k in ("item", "pickup", "dest", "now", "deadline", "points")]
    digest = hashlib.sha256(C.encode(key + [p["id"]]).encode()).digest()
    return int.from_bytes(digest[:4], "big") % 100


def alternatives(db, t, roster):
    """Only propose changes with eligible candidates. Do not invite or edit a request."""
    choices = []
    for minutes in (5, 10, 20, 30):
        if t["deadline"] + minutes > 1439:
            break
        later = dict(t, deadline=t["deadline"] + minutes)
        rows = C.rank(db, later, roster=roster)
        if rows:
            choices.append(dict(deadline=later["deadline"], eligible=len(rows)))
            break
    for pickup in ("cafeteria", "mei", "lake"):
        if pickup in (t["pickup"], t["dest"]):
            continue
        rows = C.rank(db, dict(t, pickup=pickup), roster=roster)
        if rows:
            choices.append(dict(pickup=pickup, eligible=len(rows)))
    return choices


def trial(db, case, roster, stress=False, suggest=False):
    t = plan(db, case)
    excluded = []
    rows = C.rank(db, t, excluded=excluded, roster=roster)
    pending = rows[:]
    groups = []
    winner = None
    while pending and not winner:
        group = C.shortlist(pending)
        replies = []
        for p in group:
            value = demo_reply(t, p)
            yes = value < p["willing"] and not (stress and not groups)
            if yes and not winner:
                winner = p["name"]
            replies.append(
                dict(
                    C.explain(p),
                    draw=value,
                    status="模拟接单"
                    if yes and p["name"] == winner
                    else "有意愿"
                    if yes
                    else "模拟婉拒",
                )
            )
        groups.append(dict(batch=len(groups) + 1, people=replies))
        pending = pending[len(group) :]
    choices = alternatives(db, t, roster) if suggest and not rows else []
    return dict(
        task=t,
        groups=groups,
        winner=winner,
        eligible=len(rows),
        excluded=excluded,
        alternatives=choices,
        waiting=[C.explain(p) for p in pending],
        stress=stress,
    )


def summary(items):
    total = len(items)
    wins = sum(bool(r["winner"]) for r in items)
    largest = max((len(g["people"]) for r in items for g in r["groups"]), default=0)
    count = sum(len(r["groups"]) for r in items)
    valid = total == wins == 10
    return dict(
        success=wins,
        total=total,
        maxGroup=largest,
        rounds=count,
        mean=count / total if valid else None,
        passed=valid and count <= 30 and largest <= C.GROUP_LIMIT,
    )


def snapshot(o):
    # Read persisted events, never a new ranking that could rewrite history.
    events = o["messages"]
    choices = {}
    winner = None
    last_peer = None
    for m in events:
        if m["type"] == "SHORTLIST":
            last_peer = m["to"]
        if m["type"] == "DECLINE":
            choices[m["from"]] = "已婉拒"
        if m["type"] == "TIMEOUT" and last_peer:
            choices[last_peer] = "已超时"
        if m["type"] == "REASSIGN":
            choices[m["to"]] = "授权已撤回"
            winner = None
        if m["type"] == "PROPOSED":
            winner = C.names[m["from"]]
            choices[m["from"]] = "本人已接"
    groups = []
    for b in o.get("dispatch", []):
        group = []
        for p in b["people"]:
            state = (
                "已结束"
                if winner or o["state"] in C.TERMINAL or b["batch"] < o["batch"]
                else "已询问"
            )
            if p["id"] == o["chosen"] and o["state"] == "options":
                state = "待本人确认"
            group.append(dict(p, status=choices.get(p["id"], state)))
        groups.append(dict(b, people=group))
    return dict(
        oid=o["id"],
        task=o["task"],
        state=C.stages[o["state"]],
        groups=groups,
        winner=winner,
        reason=o.get("reason"),
        updated=o["updated"],
    )


def handle(db, path, d):
    if path == "/api/dispatch/live":
        items = [
            snapshot(json.loads(r[0]))
            for r in db.execute(
                "SELECT data FROM fd_orders ORDER BY rowid DESC LIMIT 10"
            )
        ]
        return dict(items=items, **summary(items))
    if path == "/api/dispatch/parse":
        v = delegation.preview(db, d.get("brief"))
        return dict(v, now=delegation.START)
    if path == "/api/dispatch/examples":
        food = [
            "热干面",
            "少糖豆浆",
            "牛肉粉",
            "豆皮",
            "米酒",
            "鲜肉包",
            "蛋炒饭",
            "藕汤",
            "面窝",
            "凉面",
        ]
        return dict(cases=[dict(C.whu._example(i), item=v) for i, v in enumerate(food)])
    if path == "/api/dispatch/test":
        cases = d.get("cases")
        C.ok(type(cases) is list and len(cases) in (1, 10), "请提交一单或完整十单。")
        stress = d.get("stress") is True
        C.ok(not stress or len(cases) == 1, "强制婉拒只供单笔演练。")
        roster = C.people(db)
        items = []
        for i, case in enumerate(cases):
            try:
                items.append(
                    trial(
                        db, case, roster, stress, suggest=len(cases) == 1 and not stress
                    )
                )
            except ValueError as exc:
                raise ValueError(f"第 {i + 1} 单 · {exc}") from exc
        return dict(items=items, **summary(items))
    raise ValueError("无此派单操作。")
