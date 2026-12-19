"""Fanda credit statement. Only the authenticated owner and isolated synthetic data."""
import json

import trust as t


def _live(db, actor):
    rows = t._mainrows(db)
    flags = t.flag(rows)
    history = []
    for row in sorted(rows, key=lambda r: r["at"], reverse=True):
        if actor not in (row["payer"], row["payee"]):
            continue
        oid = row["oid"]
        order = db.execute("SELECT data FROM fd_orders WHERE oid=?", (oid,)).fetchone()
        item = json.loads(order[0])["task"]["item"] if order else "互助单"
        # 单方互评期间，不返回另一方的评价、是否提交或由此推导出的分值。
        history.append(dict(oid=oid, item=item, time=t._str(row["at"]),
                            done=bool(row["done"]), peer=t.IDS[row["payee"]],
                            submitted=bool(row["submitted"]), given=row["a"],
                            received=row["b"], flags=sorted(flags.get(oid, ()))))
    return dict(score=t._score(rows, actor, flags), history=history)


def _sample(db, actor, change):
    rows = [dict(r) for r in db.execute("SELECT * FROM tr_examples ORDER BY at")]
    by_id = {r["oid"]: r for r in rows}
    original = t.flag(rows)
    before = t._score(rows, actor, original)
    if change is not None:
        t._must(isinstance(change, dict), "请选择一条已完成的样本。")
        key = change.get("id")
        t._must(isinstance(key, str) and key in by_id and by_id[key]["done"],
                "只允许试算已完成的虚拟订单。")
        by_id[key]["a"] = t._integer(change.get("stars"), 1, 5)
    flags = t.flag(rows)
    for row in rows:
        row["time"] = t._str(row["at"])
        row["flags"] = sorted(flags.get(row["oid"], ()))
        row["previous"] = sorted(original.get(row["oid"], ()))
    return dict(pid=actor, score=t._score(rows, actor, flags), before=before,
                rows=rows, flagged=len(flags), original=len(original),
                people=len(t.IDS), completed=sum(r["done"] for r in rows))


def report(db, owner, request):
    t._must(owner == "P00", "仅限饭搭发单端。")
    pid = t._user(request.get("sample", owner))
    return dict(live=_live(db, owner), names=t.IDS, owner=owner,
                sample=_sample(db, pid, request.get("change")))
