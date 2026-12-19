"""Local read-only consistency check. Only for Fanda demo databases."""
import argparse
from contextlib import closing
from fractions import Fraction
from pathlib import Path
import sqlite3
import sys

from report import table, escape, ROOT
sys.path.insert(0, str(ROOT / "app"))
import trust


def independent(rows, flags, pid):
    accepted = [r for r in rows if not flags.get(r["oid"])]
    helpers = [r["done"] for r in accepted if r["payee"] == pid]
    stars = [r[key] for r in accepted for key, role in (("a", "payee"), ("b", "payer"))
             if r[role] == pid and r[key] is not None]
    delivery = Fraction(70 * sum(helpers), len(helpers)) if helpers else 49
    feedback = Fraction(6 * sum(stars), len(stars)) if stars else 21
    return int(delivery + feedback + Fraction(1, 2))


def check(db):
    db.row_factory = sqlite3.Row
    db.execute("BEGIN")
    sample = [dict(r) for r in db.execute("SELECT * FROM tr_examples ORDER BY at")]
    live = trust._mainrows(db)
    flags, pending = trust.flag(sample), trust.flag(live)
    scores, checks = [], 0
    for rows, held, label in [(live, pending, "本机互助"), (sample, flags, "虚构样本")]:
        for pid in trust.IDS:
            s = trust._score(rows, pid, held)
            result = independent(rows, held, pid)
            if s["score"] != result:
                raise ValueError("信用分复算不一致")
            checks += 1
            if pid in ("P00", "P05") or (label == "本机互助" and s["due"]):
                scores.append([label, trust.IDS[pid], "%s / %s" % (s["ok"], s["due"]) if s["due"] else "初始 70%",
                               s["count"], s["skip"], s["a"], s["b"], s["score"], result])
    examples = []
    for k, caption in (("pair", "重复互评"), ("ring", "循环互评"), ("rush", "短时集中好评")):
        group = [r for r in sample if k in flags.get(r["oid"], ())]
        examples.append([caption, len(group), " · ".join(r["oid"] for r in group)])
    latest = db.execute("""SELECT d.oid, count(r.who) n FROM tr_deal d
        LEFT JOIN tr_rating r USING (oid) WHERE d.oid LIKE 'FD3-%' AND d.status='paid'
        GROUP BY d.oid ORDER BY d.ended DESC LIMIT 1""").fetchone()
    oid, count = (latest["oid"], latest["n"]) if latest else ("暂无已结算订单", 0)
    stats = [("独立复算一致", f"{checks} / {checks}"), ("最近放款单的评价", f"{count} / 2"),
             ("模拟订单", len(sample)), ("暂缓计分的样本", len(flags))]
    print("SQLite", oid, stats)
    return f"""<!doctype html><html lang="zh-CN"><meta charset="utf-8">
    <title>饭搭 · 互助信用核对</title><style>{(ROOT/'tools/report.css').read_text()}</style>
    <header><nav><div><b>饭搭</b> Fanda　 /　 互评与信用规则</div><span>SQLite　·　只读核对</span></nav></header>
    <main><div class="row"><h1>信用分复算结果</h1><code>{escape(oid)}</code></div>
    <section class="cards">{''.join(f'<div><small>{k}</small><strong>{v}</strong></div>' for k,v in stats)}</section>
    <section><h2>本机与样本分开计算 <span>每组 21 人 · 展示部分账户</span></h2>
    {table(["数据","角色","履约 / 应履约","收到评价","待复核","履约分","互评分","系统分","独立复算"],scores)}
    <p>从 tr_deal 与 tr_rating 读取本机记录，从 tr_examples 读取模拟订单。使用同一组异常标记，独立复算分数。</p></section>
    <section style="margin-top:18px"><h2>异常识别 <span>按模拟订单号去重，整组暂缓计分</span></h2>
    {table(["触发规则","涉及单数","模拟订单号"],examples)}</section>
    <footer>限饭搭本机演示 · 不含评语、真实身份或配对信息</footer></main></html>"""


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--db", type=Path, required=True)
    p.add_argument("--out", type=Path, required=True)
    args = p.parse_args()
    if args.out.suffix != ".html":
        p.error("输出必须为本地 .html 文件")
    with closing(sqlite3.connect(args.db.resolve().as_uri() + "?mode=ro", uri=True)) as db:
        args.out.write_text(check(db), encoding="utf-8")
