"""Read-only developer snapshots of a local demo order and its ledger.

python3 tools/report.py --db /path/to/campus.sqlite3 [--out reports]
The service need not be running. These pages are private diagnostic files.
"""

import argparse
import html
import json
import os
import sqlite3
import tempfile
from contextlib import closing
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

SQL = """SELECT id, event, who, delta_a, delta_l, after_a, after_l
FROM tr_ledger WHERE oid = ? ORDER BY id;"""


def escape(value):
    return html.escape(str(value))


def read_snapshot(database):
    """The order and ledger must refer to the same committed revision."""
    if not database.is_file():
        raise ValueError("找不到本机演示库，请检查 --db 指定的文件。")
    uri = database.resolve().as_uri() + "?mode=ro"
    with closing(sqlite3.connect(uri, uri=True)) as db:
        db.row_factory = sqlite3.Row
        db.execute("BEGIN")
        row = db.execute(
            "SELECT oid, data FROM fd_orders ORDER BY rowid DESC LIMIT 1"
        ).fetchone()
        if not row:
            raise ValueError("演示库中还没有订单。")
        order = json.loads(row["data"])
        if order["id"] != row["oid"]:
            raise ValueError("订单编号不一致，请检查演示库。")
        oid = (row["oid"],)
        deal = db.execute(
            "SELECT cap, paid, status FROM tr_deal WHERE oid=?", oid
        ).fetchone()
        rows = db.execute(SQL, oid).fetchall()
        if not deal or not rows:
            raise ValueError("缺少订单对应的冻结记录或积分流水，无法核对。")
        return order, deal, rows


def table(columns, rows):
    th = "".join(f"<th>{escape(x)}</th>" for x in columns)
    body = "".join(
        "<tr>" + "".join(f"<td>{escape(value)}</td>" for value in row) + "</tr>"
        for row in rows
    )
    return f"<table><thead><tr>{th}</tr></thead><tbody>{body}</tbody></table>"


def page(which, order, title, summary, body):
    style = (ROOT / "tools" / "report.css").read_text(encoding="utf-8")
    n = order["id"]
    cards = "".join(
        f"<div><small>{escape(k)}</small><strong>{escape(v)}</strong></div>"
        for k, v in summary
    )
    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    return f"""<!doctype html><html lang="zh-CN"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>饭搭 · {title}</title><style>{style}</style>
    <header><nav><div><b>饭搭</b>  Fanda　 /　 后端检查</div>
    <div><a class="{"on" if which == "api" else ""}" href="api.html">订单快照</a>
    <a class="{"on" if which == "ledger" else ""}" href="ledger.html">积分账本</a></div><span>只读快照　 ·　 {now}</span></nav></header>
    <main><div class="row"><h1>{title}</h1><code>{escape(n)}</code></div>
    <section class="cards">{cards}</section>{body}
    <footer>虚拟校园演示　 /　 仅供开发调试 · 数据来自指定的本机 SQLite 文件　　 ·　　 不含配对凭证、联系方式和评价原文</footer></main></html>"""


def order_report(o):
    events = o["messages"]
    kinds = {
        "PUBLISH",
        "INVITE",
        "DECLINE",
        "TIMEOUT",
        "OFFER",
        "SHORTLIST",
        "COUNTER",
        "INTENT",
        "PROPOSED",
        "LOCK",
        "DROPOFF",
        "RECEIPT",
        "SETTLED",
        "CANCEL",
        "RULING",
        "DISPUTE",
    }
    selected = [e for e in events if e["type"] in kinds][-12:]
    rows = []
    for m in selected:
        data = m["data"]
        rows.append(
            [
                m["id"].split("-")[-1],
                m["type"],
                f"{m['from']} → {m['to']}",
                data.get("when", "—"),
                data.get("points", "—"),
            ]
        )
    view = table(["序号", "事件", "消息方向", "交接时间", "积分"], rows)
    rounds = []
    seen = set()
    for batch in o.get("dispatch", []):
        num = batch["batch"]
        recipients = [e["to"] for e in events if e["type"] == "INVITE" and e["batch"] == num]
        unique = len(set(recipients)) == len(recipients) and seen.isdisjoint(recipients)
        aligned = recipients == [p["id"] for p in batch["people"]]
        seen.update(recipients)
        rounds.append([num, " · ".join(recipients), len(recipients),
                       sum(e["type"] == "DECLINE" and e["batch"] == num for e in events),
                       next((e["from"] for e in events if e["batch"] == num and e["type"] == "PROPOSED"), "—"),
                       "一致" if unique and aligned and 0 < len(recipients) <= 3 else "请复核"])
    audit = table(["轮次", "邀请事件中的对象", "人数", "婉拒", "接单", "去重、人数与快照"], rounds)
    fields = ["id", "state", "rev", "chosen", "batch", "deal"]
    raw = json.dumps(
        {"order": {k: o.get(k) for k in fields}}, ensure_ascii=False, indent=2
    )
    summary = [
        ("订单状态", o["state"]),
        ("已邀请", len(o["asked"])),
        ("回谈次数", sum(m["type"] == "COUNTER" for m in events)),
        ("消息总数", len(events)),
    ]
    body = f"""<section><h2>逐轮核对邀请 <i>INVITE · DECLINE · PROPOSED</i></h2>{audit}</section><div class="cols"><section><h2>本机事件摘要 <span>最近 {len(rows)} 条关键事件</span></h2>{view}</section>
    <section><h2>订单存档节选 <i>SQLite · fd_orders</i></h2>
    <pre>{escape(raw)}</pre><p>本页从指定的本机演示库只读生成，仅供开发者核对。</p>
    <p>用户接口不下发助手协商过程。这里列出的内部字段和事件仅来自本机存档。</p></section></div>"""
    return page("api", o, "本机订单快照", summary, body)


def ledger_report(o, deal, rows):
    def delta(x):
        return f"{x:+}" if x else "0"

    values = [
        [
            r["id"],
            r["event"],
            r["who"],
            delta(r["delta_a"]),
            delta(r["delta_l"]),
            r["after_a"],
            r["after_l"],
        ]
        for r in rows
    ]
    data = table(
        ["行号", "动作", "账户", "可用变化", "冻结变化", "可用余额", "冻结余额"], values
    )
    bal = sum(r["delta_a"] + r["delta_l"] for r in rows)
    locked = sum(r["delta_l"] for r in rows)
    actual = deal["paid"]
    refund = deal["cap"] - actual - locked
    summary = [
        ("初始冻结", deal["cap"]),
        ("实际放款", actual),
        ("退回发单方", refund),
        ("本单仍冻结", locked),
    ]
    body = f"""<section><h2>本单积分流水 <i>{len(rows)} rows</i></h2>{data}</section>
    <div class="cols"><section><h2>只读查询 <span>SQLite</span></h2><pre>{escape(SQL)}\n\n参数　{escape(o["id"])}</pre></section>
    <section><h2>账目核对 <i>{"平衡" if bal == 0 else "需复核"}</i></h2>
    <p>本单所有账户的可用变化与冻结变化相加</p><div class="equation">Σ (Δ 可用 + Δ 冻结) = {bal}</div><p>结算状态　<code>{escape(deal["status"])}</code></p></section></div>"""
    return page("ledger", o, "虚拟积分与结算流水", summary, body)


def main():
    parser = argparse.ArgumentParser(description="从本机演示库只读生成两份调试快照。")
    parser.add_argument("--db", required=True, type=Path, help="演示库 campus.sqlite3 文件")
    parser.add_argument("--out", default=ROOT / "reports", type=Path, help="本地输出目录")
    args = parser.parse_args()
    database = args.db.expanduser().resolve()
    out = args.out.expanduser()
    try:
        o, deal, rows = read_snapshot(database)
        pages = [
            (out / "api.html", order_report(o)),
            (out / "ledger.html", ledger_report(o, deal, rows)),
        ]
        if any(path.resolve() == database for path, _ in pages):
            parser.error("输出文件与演示库重名，请更换 --out 目录。")
        out.mkdir(mode=0o700, parents=True, exist_ok=True)
        # Stage both pages privately before replacing an earlier snapshot.
        with tempfile.TemporaryDirectory(dir=out) as staging:
            for path, content in pages:
                temp = Path(staging) / path.name
                temp.write_text(content, encoding="utf-8")
                temp.chmod(0o600)
            for path, _ in pages:
                os.replace(Path(staging) / path.name, path)
                print(path)
    except (OSError, sqlite3.Error, ValueError, KeyError, TypeError) as exc:
        parser.error("无法生成本机快照，%s" % exc)


if __name__ == "__main__":
    main()
