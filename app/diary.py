"""Owner-only view of an order. No raw chat, route or candidate profiles cross this boundary."""

import datetime
import json
import re
from pathlib import Path

STYLES = ("温柔", "活泼", "利落")
TITLES = {
    "PUBLISH": "发起委托",
    "SCREEN": "寻找顺路同学",
    "SHORTLIST": "优先方案",
    "COUNTER": "我方回信",
    "INTENT": "对方答复",
    "TIMEOUT": "邀请到期",
    "REASSIGN": "授权变更",
    "DECLINE": "婉拒",
    "PROPOSED": "对方本人确认",
    "LOCK": "双方确认",
    "DROPOFF": "对方报送达",
    "RECEIPT": "确认收餐",
    "DISPUTE": "申请复核",
    "RULING": "人工裁定",
    "SETTLED": "积分结算",
    "CANCEL": "结束委托",
    "REVIEW": "我的评价",
}
STATUS = {
    "talk": "正在商量",
    "options": "等待对方确认",
    "review": "等待我确认",
    "delivery": "等待送达",
    "receipt": "请核对收餐",
    "dispute": "等待复核",
    "rate": "已结算",
    "done": "已完成",
    "cancelled": "已退回",
    "expired": "超时退回",
}
# The same vocabulary drives live assistant messages and the owner's recap.
LINES = {
    "INVITE": (
        "打扰一下，这一趟方便顺路带饭吗？",
        "嗨！这趟能搭个伴吗？",
        "请核对行程。",
    ),
    "OFFER": (
        "我这边可以这样安排，你看合适吗？",
        "我有个顺路的方案！",
        "可行方案如下。",
    ),
    "SHORTLIST": (
        "我先和这位顺路的伙伴商量一下。",
        "有个不错的方案，去问问！",
        "优先核对此方案。",
    ),
    "COUNTER": (
        "能不能按这个时间和积分来呢？",
        "换成这样，行不行呀？",
        "请核对这组条件。",
    ),
    "repeat": (
        "上次的条件，能再帮我考虑一下吗？",
        "再试一次，刚才那组条件还有机会吗？",
        "请再次核对上一组条件。",
    ),
    "revise": (
        "我换了一组条件，你看这样方便吗？",
        "换个提法，这回怎么样？",
        "已调整条件，请复核。",
    ),
    "counter": (
        "这个安排可行，还得请本人确认。",
        "这样可以！等主人点头吧！",
        "调整可行，待本人确认。",
    ),
    "keep": (
        "我这边还是原来的安排更合适。",
        "这回先保留原来的提议吧！",
        "保留原方案。",
    ),
    "PUBLISH": (
        "这份委托我收好啦，积分先替你保管。",
        "收到！带饭小任务出发啦！",
        "委托已发出，积分已冻结。",
    ),
    "SCREEN": ("我再看看还有谁顺路。", "再去问一圈！", "重新匹配。"),
    "TIMEOUT": (
        "这次没等到答复，我再找找。",
        "这一位没赶上，继续找！",
        "邀请到期，继续匹配。",
    ),
    "REASSIGN": ("按你的新设置，我再找一位搭子。", "收到新设置，换个搭子继续找！", "授权已更新，重新匹配。"),
    "DECLINE": (
        "对方这次不方便，我再问问其他人。",
        "这次没搭上，换一位继续问！",
        "对方婉拒，继续匹配。",
    ),
    "PROPOSED": (
        "对方本人愿意帮忙，等你核对。",
        "有人愿意接啦！到你确认了！",
        "对方已同意，待你确认。",
    ),
    "LOCK": (
        "你们都点头了，交接就按约定来。",
        "两边都点头，约好啦！",
        "双方已确认交接。",
    ),
    "DROPOFF": (
        "对方说餐送到了，你核对一下吧。",
        "送达消息来了，快看看！",
        "对方已报送达，待核实。",
    ),
    "RECEIPT": ("收到你的收餐确认了。", "你签收啦！", "已确认收餐。"),
    "DISPUTE": (
        "遇到一点状况，积分先暂停结算。",
        "先按暂停键，等复核消息！",
        "暂停结算，等待复核。",
    ),
    "RULING": ("复核有结果了。", "复核结果来了！", "复核结束。"),
    "SETTLED": ("这一趟的积分已经结清了。", "积分结清啦！", "积分已结算。"),
    "CANCEL": (
        "这次委托结束了，冻结的积分已经退回。",
        "这趟结束啦，积分退回来了！",
        "委托结束，冻结积分已退回。",
    ),
    "expired": (
        "委托到期了，积分都退回来了。",
        "时间到！积分退回啦。",
        "委托超时，已全额退回。",
    ),
    "REVIEW": ("你的评价已经收好了。", "心意记下啦！", "已记录你的评价。"),
}


def speak(kind, style, choice=None):
    key = choice if kind == "INTENT" and choice in ("keep", "counter") else kind
    return LINES[key][STYLES.index(style)] if key in LINES else "等待核对。"


def followup(messages, peer, data, turn):
    if turn <= 1:
        return "COUNTER"
    previous = next(
        (
            m["data"]
            for m in reversed(messages)
            if m["type"] == "COUNTER" and m["to"] == peer
        ),
        None,
    )
    return (
        "repeat"
        if previous and clean_terms(data) == clean_terms(previous)
        else "revise"
    )


def clean_terms(data):
    result = {}
    for k in ("points", "returned"):
        value = data.get(k)
        if type(value) is int and 0 <= value <= 50:
            result[k] = value
    if re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", str(data.get("when", ""))):
        result["when"] = data["when"]
    return result


def terms(e):
    return " · ".join(
        ([e["when"]] if "when" in e else [])
        + ([str(e["points"]) + " 积分"] if "points" in e else [])
    )


def snapshot(o):
    """Project only the proposal actually shortlisted, never losing bids or free text."""
    steps, aliases = [], {}
    for no, m in enumerate(o["messages"], 1):
        k, d = m["type"], m["data"]
        if k not in TITLES or (k == "REVIEW" and m["from"] != "P00"):
            continue
        if k == "SCREEN" and m["batch"] == 1:
            continue
        row = dict(no=no, at=m["time"][:8], code=k)
        if k in ("SHORTLIST", "COUNTER", "INTENT", "PROPOSED", "DECLINE", "LOCK"):
            peer = m["to"] if m["from"] == "P00" else m["from"]
            row["partner"] = aliases.setdefault(peer, len(aliases) + 1)
        if k in (
            "SHORTLIST",
            "COUNTER",
            "INTENT",
            "PROPOSED",
            "LOCK",
            "SETTLED",
            "CANCEL",
            "PUBLISH",
        ):
            row.update(clean_terms(d))
        if k in ("INTENT", "COUNTER"):
            row["turn"] = m["round"]
        if k == "COUNTER":
            row["phrasing"] = followup(o["messages"][: no - 1], m["to"], d, m["round"])
        if k == "INTENT":
            row["kept"] = d.get("choice") == "keep"
            row["voice"] = m.get("voice") if m.get("voice") in STYLES else None
        if k == "RULING":
            row["verdict"] = "退回" if o["state"] == "cancelled" else "放款"
        steps.append(row)
    return dict(
        item=o["task"]["item"],
        style=o["task"]["style"],
        state=o["state"],
        steps=steps,
        date=datetime.datetime.fromtimestamp(o["created"]).strftime("%m 月 %d 日"),
    )


def page(s, key, preview=None, sample=False):
    style = preview or s["style"]
    i = STYLES.index(style)
    rows, lines = [], []
    for event in s["steps"]:
        e = dict(event)
        k = e["code"]
        talk = k in ("COUNTER", "INTENT", "SHORTLIST")
        voice = e.get("voice") if k == "INTENT" else style
        variant = "expired" if k == "CANCEL" and s["state"] == "expired" else k
        if k == "INTENT" and not voice:
            text = "保留原方案。" if e["kept"] else "接受本轮条件，尚待本人确认。"
        else:
            text = speak(
                e.get("phrasing", variant),
                voice,
                "keep" if e.get("kept") else "counter",
            )
        fact = terms(e)
        if k == "PUBLISH":
            fact = (
                "最晚 " + e.get("when", "—") + " · 冻结 %s 积分" % e.get("points", "—")
            )
        if k == "SETTLED":
            fact = (
                "放款 "
                + str(e["points"])
                + " 积分"
                + (" · 退差 %s 积分" % e["returned"] if e.get("returned") else "")
            )
        if k == "RULING":
            fact = e["verdict"]
        rows.append(
            dict(
                **e,
                title=TITLES[k],
                speaker=voice or "对方",
                talk=talk,
                text=text,
                fact=fact,
            )
        )
    codes = [e["code"] for e in rows]

    def last(k):
        return next((e for e in reversed(rows) if e["code"] == k), None)

    if "REASSIGN" in codes:
        lines.append(("你更新了授权，我也调整了人选。", "收到新设置，换人啦！", "授权变更，已重新匹配。")[i])
    if "DECLINE" in codes:
        n = codes.count("DECLINE")
        lines.append(
            (
                f"有 {n} 次没能约上，我又替你找了找。",
                f"碰到 {n} 次婉拒，继续接力！",
                f"婉拒 {n} 次，已继续匹配。",
            )[i]
        )
    if "TIMEOUT" in codes:
        lines.append(speak("TIMEOUT", style))
    n = codes.count("COUNTER")
    if n:
        lines.append(
            (f"来回商量了 {n} 轮。", f"一共聊了 {n} 轮！", f"共商谈 {n} 轮。")[i]
        )
    if (
        last("INTENT")
        and last("SHORTLIST")
        and last("INTENT")["no"] > last("SHORTLIST")["no"]
    ):
        first, final = last("SHORTLIST"), last("INTENT")
        if first["points"] > final["points"]:
            a, b = first["points"], final["points"]
            lines.append(
                (
                    f"我和对方把提议从 {a} 积分谈到了 {b} 积分。",
                    f"这次从 {a} 积分谈到 {b} 积分啦！",
                    f"提议由 {a} 积分降至 {b} 积分。",
                )[i]
            )
        elif first["when"] != final["when"]:
            a, b = first["when"], final["when"]
            lines.append(
                (
                    f"交接提议从 {a} 调到了 {b}。",
                    f"时间从 {a} 换到 {b} 啦！",
                    f"拟交接时间由 {a} 改为 {b}。",
                )[i]
            )
    if last("LOCK"):
        a = last("LOCK")
        lines.append(
            (
                f"你们约好 {a['when']} 交接，用 {a['points']} 积分。",
                f"双方约好了，{a['when']} 见，{a['points']} 积分！",
                f"双方确认 {a['when']} 交接，{a['points']} 积分。",
            )[i]
        )
    if last("RULING"):
        lines.append("复核裁定" + last("RULING")["verdict"] + "。")
    if s["state"] in ("options", "review"):
        lines.append(
            (
                ("还要等对方本人点头。", "等对方点头啦！", "待接单人确认。")[i]
                if s["state"] == "options"
                else speak("PROPOSED", style)
            )
        )
    elif s["state"] == "talk":
        lines.append(("我还在帮你问。", "我还在找搭子！", "仍在匹配。")[i])
    elif s["state"] != "delivery" and rows:
        lines.append(next(e["text"] for e in reversed(rows) if e["code"] != "REVIEW"))
    return dict(
        key=key,
        sample=sample,
        item=s["item"],
        date=s["date"],
        style=style,
        original=s["style"],
        status=STATUS[s["state"]],
        state=s["state"],
        story="".join(lines),
        steps=rows,
        turns=n,
        switches=codes.count("DECLINE") + codes.count("TIMEOUT"),
    )


def book(db, default, preview=None):
    raw = db.execute(
        "SELECT oid,data FROM fd_orders ORDER BY rowid DESC LIMIT 60"
    ).fetchall()
    orders = [page(snapshot(json.loads(data)), oid, preview) for oid, data in raw]
    examples = json.loads(
        Path(__file__).with_name("diary_samples.json").read_text(encoding="utf-8")
    )
    return dict(
        style=default,
        styles=STYLES,
        diaries=orders,
        samples=[
            page(s, "sample-" + str(i), preview, True) for i, s in enumerate(examples)
        ],
    )
