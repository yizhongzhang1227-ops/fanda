"""Compare the latest order with its diary and ledger without opening a write transaction."""

import argparse
from pathlib import Path
import sys
from report import ROOT, read_snapshot, table, page

sys.path.insert(0, str(ROOT / "app"))
import diary


def report16(db):
    order, ledger, _ = read_snapshot(db)
    d = diary.page(diary.snapshot(order), order["id"])
    rows = []
    for e in d["steps"]:
        m = order["messages"][e["no"] - 1]
        agrees = m["type"] == e["code"] and m["time"] == e["at"]
        for field in ("when", "points", "returned"):
            if field in e:
                agrees &= e[field] == m["data"][field]
        if e["talk"] and m.get("voice"):
            agrees &= m["voice"] == e["speaker"] and m["data"]["say"] == e["text"]
        if e["code"] == "SETTLED":
            agrees &= (
                e["points"] == ledger["paid"]
                and e["returned"] + e["points"] == ledger["cap"]
            )
        rows.append(
            (
                e["no"],
                e["at"],
                e["code"],
                e["title"],
                e["fact"] or "—",
                "一致" if agrees else "待核对",
            )
        )
    count = sum(row[-1] == "一致" for row in rows)
    body = "<h2>逐项核对 · 按原消息序号排列</h2>" + table(
        ["序号", "本机时间", "订单事件", "日记记录", "条件或结果", "比对"], rows
    )
    return (
        page(
            "diary",
            order,
            "豚豚日记与订单核对",
            [
                ("发单时性格", d["original"]),
                ("回谈轮次", d["turns"]),
                ("婉拒或超时", d["switches"]),
                ("一致条数", f"{count} / {len(rows)}"),
            ],
            body,
        ),
        count,
        len(rows),
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--db", required=True, type=Path)
    p.add_argument("--out", type=Path, default=Path("reports"))
    args = p.parse_args()
    html, match, total = report16(args.db)
    args.out.mkdir(parents=True, exist_ok=True)
    target = args.out / "diary.html"
    if target.resolve() == args.db.resolve():
        raise ValueError("报告不能写入数据文件")
    target.write_text(html, encoding="utf-8")
    print(f"日记与 SQLite 对照 {match}/{total}")
    if total != match:
        sys.exit(1)
