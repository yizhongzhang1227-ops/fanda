"""Verify three sets of ten real UI submissions against their isolated SQLite files."""

from pathlib import Path
import json, sqlite3, sys, shutil
from contextlib import closing

root = Path(sys.argv[1])
target = root / "delivery"
target.mkdir(exist_ok=True)


def get(d):
    return json.loads(d.read_text())


figures = []
data = []
for n in [1, 2, 3]:
    path = root / f"run{n}"
    r = get(path / "result.json")
    l = get(path / "live.json")
    plans = get(root / "plans.json")
    spot = plans["spots"]
    assert r["passed"] and not r["errors"]
    assert l["success"] == l["total"] == 10
    assert l["passed"] and l["mean"] <= 3 and l["maxGroup"] <= 3
    assert len(set(o["oid"] for o in r["orders"])) == 10
    assert r["planned"] == plans["plans"][n - 1]
    sample = get(path / "trial.json")
    negative = get(path / "short.json")
    assert sample["total"] == negative["total"] == 10
    assert (
        negative["items"][0]["winner"] is None
        and negative["mean"] is None
        and not negative["passed"]
    )
    assert len(l["items"]) == 10
    groups = declines = contacts = scorechecks = 0
    entries = []
    with closing(
        sqlite3.connect(
            (path / "private" / "campus.sqlite3").resolve().as_uri() + "?mode=ro",
            uri=True,
        )
    ) as db:
        db.row_factory = sqlite3.Row
        assert db.execute("pragma integrity_check").fetchone()[0] == "ok"
        assert db.execute("select count(*) from fd_orders").fetchone()[0] == 10
        assert (
            db.execute(
                "select count(*) from tr_deal where status='paid' and oid like 'FD3-%'"
            ).fetchone()[0]
            == 10
        )
        assert db.execute("select sum(locked) from tr_wallet").fetchone()[0] == 0
        for i, (order, item, report) in enumerate(
            zip(
                db.execute("select oid,data from fd_orders order by rowid"),
                l["items"][::-1],
                r["orders"],
            )
        ):
            o = json.loads(order["data"])
            assert o["id"] == order["oid"] == item["oid"] == report["oid"]
            m = o["messages"]
            types = [e["type"] for e in m]
            assert o["state"] in ("done", "rate")
            for phase in (
                "PUBLISH",
                "PROPOSED",
                "LOCK",
                "DROPOFF",
                "RECEIPT",
                "SETTLED",
            ):
                assert types.count(phase) == 1
            assert (
                types.index("PROPOSED")
                < types.index("LOCK")
                < types.index("DROPOFF")
                < types.index("RECEIPT")
                < types.index("SETTLED")
            )
            if i == 0:
                assert types.count("REVIEW") == 2
            declined = types.count("DECLINE")
            declines += declined
            assert declined == report["declines"]
            assert (
                [e["to"] for e in m if e["type"] == "INVITE"]
                == [p["id"] for g in item["groups"] for p in g["people"]]
                == o["asked"]
            )
            assert len(o["asked"]) == len(set(o["asked"]))
            assert [g["batch"] for g in item["groups"]] == list(
                range(1, len(item["groups"]) + 1)
            )
            for g in item["groups"]:
                assert len(g["people"]) in (1, 2, 3)
                prev = 100
                for who in g["people"]:
                    expected = dict(
                        distance=round(
                            26 * max(0, 1 - (who["detour"] - 3) / 24)
                            + 9 * max(0, 1 - who["pickupMinutes"] / 18),
                            1,
                        ),
                        time=round(25 * min(1, max(0, who["slack"]) / 20), 1),
                        willing=round(0.2 * who["willing"], 1),
                        credit=round(0.2 * who["credit"], 1),
                    )
                    assert who["scores"] == expected and who["score"] == round(
                        sum(expected.values()), 1
                    )
                    assert who["score"] <= prev
                    prev = who["score"]
                    scorechecks += 1
            groups += len(item["groups"])
            contacts += len(o["asked"])
            amount = db.execute(
                "select cap,paid,status from tr_deal where oid=?", (o["id"],)
            ).fetchone()
            assert (
                amount["status"] == "paid"
                and amount["cap"] == o["task"]["points"]
                and amount["paid"] == o["deal"]["points"]
            )
            assert (
                db.execute(
                    "select sum(delta_a + delta_l) from tr_ledger where oid=?",
                    (o["id"],),
                ).fetchone()[0]
                == 0
            )
            row = {
                "round": n,
                "sequence": i + 1,
                "oid": o["id"],
                "item": o["task"]["item"],
                "pickup": spot[o["task"]["pickup"]],
                "dest": spot[o["task"]["dest"]],
                "start": "%02d:%02d" % divmod(o["task"]["now"], 60),
                "deadline": "%02d:%02d" % divmod(o["task"]["deadline"], 60),
                "cap": amount["cap"],
                "batches": [len(g["people"]) for g in item["groups"]],
                "declines": declined,
                "winner": item["winner"],
                "when": o["deal"]["when"],
                "paid": amount["paid"],
                "returned": amount["cap"] - amount["paid"],
                "statement": "核对一致",
            }
            assert o["id"] not in {r["oid"] for r in data}
            entries.append(row)
            data.append(row)
        assert l["rounds"] == groups and l["mean"] == groups / 10
    summary = {
        "round": n,
        "seed": r["seed"],
        "startUTC": r["started"],
        "finishUTC": r["finished"],
        "actual": l["success"],
        "rounds": groups,
        "mean": l["mean"],
        "batch_max": l["maxGroup"],
        "invites": contacts,
        "declines": declines,
        "rescored": scorechecks,
        "trial_simulated_only": sample["success"],
        "infeasible_control_simulated_only": negative["success"],
        "orders": entries,
    }
    figures.append(summary)
    print(n, {k: v for k, v in summary.items() if k != "orders"})
    for f in [
        "04-first-batch",
        "05-handoff",
        "06-live",
        "07-overview",
        "08-escrow",
        "02-infeasible",
    ]:
        shutil.copyfile(path / (f + ".png"), target / (f"{n}-" + f + ".png"))
    (target / f"round{n}.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2)
    )
assert len(set(r["item"] for r in data)) == 30
text = [
    "# 饭搭 T02 · 30 笔随机求助实测",
    "",
    f"在本机 Chrome 执行三轮，各用独立空库。种子 `{plans['seed']}`。每轮抽十道虚构餐品、三处食堂与多个目的地，随机选择出发、最晚送达和积分上限。取餐点与目的地组合从示意路网可达的午间场景中抽取，同一轮餐品与路线均不重复。",
    "",
    "全部通过页面点击发单、接单人确认、发单人确认、送达、收餐及放款。每轮首单用一句话解析并完成双方盲评，其余九单从复测页带入后逐项授权，再真实走完订单流程。前两单各由首批三人依次婉拒，第十单安排首位婉拒。每轮另把第一单时限缩短为一分钟，对照不可达的试算结果，核对自动建议不发单、不占款。",
    "",
    "三轮都是同一台 Mac 上的自动化浏览器点击。每轮十笔订单在同一库内连续提交。联系人、食堂和积分均为演示数据。这里的接单动作由浏览器扮演双方，不代表真实校园用户意愿。",
    "",
    "| 轮次 | 结算 | 邀请批次 | 平均批次 | 单批上限 | 主动婉拒 | 独立复算人数次 |",
    "|---|---:|---:|---:|---:|---:|---:|",
]
for r in figures:
    text.append(
        f"| {r['round']} | {r['actual']}/10 | {r['rounds']} | {r['mean']} | {r['batch_max']} | {r['declines']} | {r['rescored']} |"
    )
text += [
    "",
    "按导出的本人接单回执逐条核对 SQLite 中的实际邀请名单，查重并验算分项与总分、排序及收支。十单模拟结果和缩短时限后的模拟结果单独保存在每轮 JSON 内，未当作接单成绩。",
    "",
]
for s in figures:
    n = s["round"]
    text += [
        f"## 第 {n} 轮",
        "",
        f"[本人接单回执截图]({n}-06-live.png)　·　[逐单核对]({n}-07-overview.png)　·　[积分担保]({n}-08-escrow.png)　·　[结构化明细](round{n}.json)",
        "",
        "| 序号 | 单号 | 餐品与路线 | 出发至截止 | 按批邀请人数 | 婉拒 | 已确认 | 积分上限 / 实扣 |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for r in s["orders"]:
        text.append(
            f"| {r['sequence']} | {r['oid']} | {r['item']} · {r['pickup']} → {r['dest']} | {r['start']}–{r['deadline']} | {' + '.join(map(str, r['batches']))} | {r['declines']} | {r['winner']} · {r['when']} | {r['cap']} / {r['paid']} |"
        )
    text += [""]
(target / "README.md").write_text("\n".join(text))
