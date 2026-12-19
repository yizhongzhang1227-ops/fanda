"""Order-backed statement for the requester. Never expose another wallet's balances."""
import json

import trust


def statement(db, actor):
    account = trust._wallet_info(db, actor)
    orders = trust._journal(db, actor)
    source = {row["oid"]: json.loads(row["data"]) for row in db.execute("SELECT * FROM fd_orders")}
    issues = []
    available, frozen = 100, 0
    for row in db.execute("SELECT * FROM tr_ledger WHERE who=? ORDER BY id", (actor,)):
        available += row["delta_a"]
        frozen += row["delta_l"]
        if (available, frozen) != (row["after_a"], row["after_l"]):
            issues.append("第 %d 行余额不符" % row["id"])
    if (available, frozen) != (account["avail"], account["locked"]):
        issues.append("账户余额与流水不符")
    milestones = {
        "PUBLISH": "发起委托", "PROPOSED": "同意接单", "LOCK": "确认交接",
        "DROPOFF": "报告送达", "RECEIPT": "确认收餐", "DISPUTE": "申请复核",
        "RULING": "人工裁定", "SETTLED": "完成结算", "CANCEL": "关闭订单",
    }
    total_held = 0
    for order in orders:
        oid = order["oid"]
        data = source.pop(oid, {})
        deal = data.get("deal") or {}
        state = data.get("state")
        task = data.get("task", {})
        status = order["status"]
        settled = status == "paid"
        held = order["cap"] if status in ("held", "dispute") else 0
        total_held += held
        expected = {"rate": "paid", "done": "paid", "cancelled": "refunded",
                    "expired": "refunded", "dispute": "dispute"}.get(state, "held")
        entries = list(db.execute("SELECT * FROM tr_ledger WHERE oid=? ORDER BY id", (oid,)))
        mine = [r for r in entries if r["who"] == actor]
        valid = (
            state and status == expected and task.get("points") == order["cap"]
            and mine and mine[0]["delta_l"] == order["cap"]
            and sum(r["delta_l"] for r in mine) == held
            and sum(r["delta_a"] for r in mine) == -held - order["paid"]
            and (not settled or (
                deal.get("points") == order["paid"]
                and sum(r["delta_a"] for r in entries if r["who"] == data["chosen"]) == order["paid"]
            ))
        )
        order["ok"] = bool(order["ok"] and valid)
        if not order["ok"]:
            issues.append(oid + " 订单与流水不符")
        order["steps"] = [
            {"at": trust._str(m["ts"] / 1000), "step": milestones[m["type"]]}
            for m in data.get("messages", []) if m.get("type") in milestones
        ]
        case = data.get("case")
        if not case and status == "dispute":
            case = {"reason": "历史订单待核实"}
        order.update(item=task.get("item", "历史订单"), stage=state, held=held,
                     returned=order["cap"] - held - order["paid"],
                     agreed=deal.get("points") if state not in ("talk","options") else None,
                     case=case, reason=data.get("reason"), expires=data.get("expires"))
    if total_held != account["locked"]:
        issues.append("未结订单与冻结余额不符")
    if source:
        issues.append("存在没有担保记录的订单")
    return dict(wallet=account, orders=orders, issues=issues, checked=trust._now())
