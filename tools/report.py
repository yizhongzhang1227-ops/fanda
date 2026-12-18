"""Create two local, read-only diagnostic pages for the most recent demo order.

Usage: python3 tools/report.py . The files are private local reports and
are not part of the public repository. No extra server or endpoint is opened.
"""

import html
import json
import os
import sqlite3
import sys
from datetime import datetime
from http.client import HTTPConnection
from pathlib import Path
from contextlib import closing

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "app"))
import core
import fanda

SQL = """SELECT id, event, who, delta_a, delta_l, after_a, after_l
FROM tr_ledger WHERE oid = ? ORDER BY id;"""


def escape(value):
    return html.escape(str(value))


def read_api():
    with closing(HTTPConnection("127.0.0.1", fanda.PORT, timeout=5)) as c:
        c.request(
            "POST",
            "/api/state",
            b"{}",
            {"Origin": fanda.ORIGIN, "X-FD": "3", "Content-Type": "application/json"},
        )
        r = c.getresponse()
        if r.status != 200:
            raise RuntimeError(f"POST /api/state returned {r.status}")
        s = json.load(r)
        if not s.get("order"):
            raise RuntimeError("请先在本机发起一笔虚拟互助。")
        return s["order"], r.status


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
    <div><a class="{"on" if which == "api" else ""}" href="api.html">订单接口</a>
    <a class="{"on" if which == "ledger" else ""}" href="ledger.html">积分账本</a></div><span>只读快照　 ·　 {now}</span></nav></header>
    <main><div class="row"><h1>{title}</h1><code>{escape(n)}</code></div>
    <section class="cards">{cards}</section>{body}
    <footer>虚拟校园演示　 /　 由本机服务和 SQLite 生成　　 ·　　 不含配对凭证、联系方式和评价原文</footer></main></html>"""


def api_report(o, status):
    events = o["messages"]
    kinds = {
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
    fields = ["id", "state", "rev", "chosen", "batch", "deal"]
    raw = json.dumps(
        {"order": {k: o.get(k) for k in fields}}, ensure_ascii=False, indent=2
    )
    summary = [
        ("订单状态", core.stages.get(o["state"], o["state"])),
        ("已邀请", len(o["asked"])),
        ("回谈轮次", sum(m["type"] == "COUNTER" for m in events)),
        ("消息总数", len(events)),
    ]
    body = f"""<div class="cols"><section><h2>协商与履约事件 <span>最近 {len(rows)} 条关键事件</span></h2>{view}</section>
    <section><h2><code>POST /api/state</code><i>{status} OK</i></h2><p>响应字段节选</p>
    <pre>{escape(raw)}</pre><p>每次状态变更都会更新 rev，旧版本操作会被拒绝。</p></section></div>"""
    return page("api", o, "订单与消息记录", summary, body)


def ledger_report(o):
    if not core.DB.is_file():
        raise RuntimeError("找不到当前服务的数据库，请核对 FD3_DATA。")
    with closing(
        sqlite3.connect(core.DB.resolve().as_uri() + "?mode=ro", uri=True)
    ) as c:
        c.row_factory = sqlite3.Row
        c.execute("BEGIN")
        oid = (o["id"],)
        r = c.execute("SELECT data FROM fd_orders WHERE oid=?", oid).fetchone()
        if not r or json.loads(r[0])["rev"] != o["rev"]:
            raise RuntimeError("订单已更新或不是同一数据库，请稍后重新运行。")
        deal = c.execute(
            "SELECT cap,paid,status FROM tr_deal WHERE oid=?", oid
        ).fetchone()
        rows = c.execute(SQL, oid).fetchall()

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
    o, status = read_api()
    out = ROOT / "reports"
    out.mkdir(mode=0o700, exist_ok=True)
    for file, content in [
        ("api.html", api_report(o, status)),
        ("ledger.html", ledger_report(o)),
    ]:
        p = out / file
        p.write_text(content, encoding="utf-8")
        print(p)


if __name__ == "__main__":
    main()
