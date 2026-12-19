"""Read-only, owner-only projection. One SQLite snapshot covers all six modules."""

import json
import time
import boundary
import core as C
import diary
import trust


def overview(db):
    wallet = trust._wallet_info(db, C.buyer)
    rows = trust._mainrows(db)
    credit = trust._score(rows, C.buyer, trust.flag(rows))
    pending_reviews = sum(
        not r["submitted"] for r in rows if r["done"] and r["payer"] == C.buyer
    )
    o = C.last(db)
    pending = 0
    if o and o.get("chosen") and boundary.eligible(o, o["id"], o["chosen"]):
        pending = db.execute(
            """SELECT count(*) FROM fd_boundary_zone WHERE state='ask' AND ts>? AND oid=? AND peer=?""",
            (time.time() - 120, o["id"], o["chosen"]),
        ).fetchone()[0]
    orders = []
    for r in db.execute("""SELECT o.data,d.cap,d.status,d.paid FROM fd_orders o LEFT JOIN tr_deal d USING(oid)
                           ORDER BY o.rowid DESC LIMIT 60"""):
        order = json.loads(r["data"])
        t = order["task"]
        orders.append(
            dict(
                oid=order["id"],
                item=t["item"],
                start=t["fromName"],
                end=t["toName"],
                time=trust._str(order["created"]),
                state=order["state"],
                status=r["status"],
                amount=r["paid"] if r["status"] == "paid" else r["cap"],
                mine=C.buyer in order["ratings"],
                rounds=order["batch"],
            )
        )
    return dict(
        wallet=wallet,
        score=credit["score"],
        reviews=pending_reviews,
        approvals=pending,
        orders=orders,
        total=db.execute("select count(*) from fd_orders").fetchone()[0],
        latest=C.public_order(o, C.buyer),
        voice=C.persona.settings(db, C.buyer)["style"],
    )


def trace(db, oid):
    C.ok(isinstance(oid, str) and 0 < len(oid) <= 80, "请指定订单。")
    o = C.last(db, oid)
    C.ok(o, "未找到相应的订单。")
    d = trust._order(db, oid)
    logs = db.execute(
        "SELECT rule FROM fd_boundary WHERE oid=? AND decision='订单' ORDER BY id",
        (oid,),
    ).fetchall()
    grants = [r["rule"] for r in logs]
    events = [m["type"] for m in o["messages"]]
    e = diary.page(diary.snapshot(o), oid)
    batches = o.get("dispatch", [])
    asked = [p["id"] for group in batches for p in group["people"]]
    ledger = db.execute(
        "SELECT * FROM tr_ledger WHERE oid=? ORDER BY id", (oid,)
    ).fetchall()
    held = d["cap"] if d["status"] in ("held", "dispute") else 0
    paid = d["paid"]
    my = [r for r in ledger if r["who"] == C.buyer]
    expected = {
        "dispute": "dispute",
        "done": "paid",
        "rate": "paid",
        "cancelled": "refunded",
        "expired": "refunded",
    }.get(o["state"], "held")
    consent = next(
        (m["data"].get("consent", []) for m in o["messages"] if m["type"] == "PUBLISH"),
        [],
    )
    checks = {
        "授权记录": "consent" in grants
        and set(consent) == {"escrow", "meeting_proposal", "public_pickup"}
        and ("LOCK" not in events or "lock" in grants)
        and ("RECEIPT" not in events or "pay" in grants),
        "派单批次": len(batches) == o["batch"]
        and all(1 <= len(g["people"]) <= 3 for g in batches)
        and asked == o["asked"]
        and len(set(asked)) == len(asked),
        "订单状态": expected == d["status"] and d["cap"] == o["task"]["points"],
        "积分守恒": bool(my)
        and sum(r["delta_a"] + r["delta_l"] for r in ledger) == 0
        and sum(r["delta_l"] for r in my) == held
        and sum(r["delta_a"] for r in my) == -held - paid,
        "结算依据": not paid
        or (
            ("RECEIPT" in events or "RULING" in events)
            and paid == o["deal"]["points"]
            and d["payee"] == o["chosen"]
        ),
        "日记结论": sum(x["code"] == "SETTLED" for x in e["steps"])
        == int(expected == "paid")
        and sum(x["code"] == "CANCEL" for x in e["steps"])
        == int(expected == "refunded"),
    }
    stars = o["ratings"]
    feedback = (
        "双方已评价"
        if o["state"] == "done"
        else "我已评价"
        if C.buyer in stars
        else "待我评价"
        if paid
        else "尚未进入互评"
    )
    return dict(
        oid=oid,
        item=o["task"]["item"],
        status=C.stages[o["state"]],
        checks=checks,
        grants=[boundary.TITLES.get(x, x) for x in grants],
        batches=[len(g["people"]) for g in batches],
        feedback=feedback,
        style=e["style"],
        story=e["story"],
        turns=e["turns"],
        cap=d["cap"],
        paid=paid,
        returned=d["cap"] - held - paid,
        held=held,
        ledger=[
            dict(
                event=r["event"],
                time=trust._str(r["ts"]),
                available=r["delta_a"],
                frozen=r["delta_l"],
            )
            for r in my
        ],
    )
