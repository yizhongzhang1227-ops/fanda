"""Interpret a short meal request locally. Publish only the reviewed snapshot."""

import re
import unicodedata

import core as C
import persona

START = 11 * 60 + 35
TIME = re.compile(
    r"(下午|今晚|傍晚|晚上|中午|上午)?\s*(\d{1,2})\s*[:点时]\s*(半|\d{1,2})?\s*(?:分)?\s*(?:以?前|之?前)?(?:送到|送达|到达|到(?=[,。!？\s]|$))?"
)
COST = re.compile(
    r"(?:最多|不超过|至多|给|上限|预算|用|愿付|只花)?\s*(\d{1,3}|[一二三四五六七八九十两])\s*(?:个)?积分"
)
TRIM = re.compile(
    r"^(?:(?:麻烦(?:你)?|请(?:你)?|能不能|谁能|豚豚|帮忙|帮我|给我|我?想(?:要|吃|喝)?|来|捎|带|买|取|要|一份|一碗|一杯|一盒|份|碗|杯|个|的)\s*)+"
)
FLAVOR = re.compile("辣|香菜|清淡|糖|冰|口味|忌口|不加|不要|正常做|按原味")


def preview(db, brief):
    s = persona.settings(db, C.buyer)
    text = unicodedata.normalize("NFKC", C.llm.text(brief, 160))
    C.ok(text, "告诉豚豚你想吃什么。")
    why = persona._risk(text)
    C.ok(not why, why)
    text = re.sub(r"(?<!老)(?:武大)?图书馆(?!总馆)", "图书馆总馆", text)
    text = re.sub(r"(梅园|桂园|湖滨)宿舍(?!区)", r"\1宿舍区", text)
    pts = s["points"]
    prices = COST.findall(text)
    C.ok(len(prices) <= 1, "请只说一个积分上限。")
    if prices:
        value = prices[0]
        pts = (
            int(value)
            if value.isdigit()
            else "零一二三四五六七八九十".index(value.replace("两", "二"))
        )
        C.ok(
            1 <= pts <= s["points"],
            "本次积分需在 1 到 %s 以内。如需提高上限，请在「我的助手」中修改。"
            % s["points"],
        )
        text = COST.sub("", text)
    deadline = s["deadline"]
    times = TIME.findall(text)
    C.ok(len(times) <= 1, "请只说一个最晚送达时间。")
    if times:
        period, hour, minute = times[0]
        h, m = int(hour), 30 if minute == "半" else int(minute or 0)
        if period in ("下午", "晚上", "今晚", "傍晚", "中午") and h < 12:
            h += 12
        C.ok(
            h <= 23 and 0 <= m < 60 and START < h * 60 + m,
            "演示从 11:35 开始，请使用当天更晚的时间。",
        )
        deadline = h * 60 + m
        text = TIME.sub("", text)
    pick, dest = s["pickup"], s["dest"]
    named = sorted(
        (text.find(label), key, label)
        for key, label in C.spots.items()
        if label in text
    )
    C.ok(len(named) <= 2, "一单只支持一个取餐点和一个公共交接点。")
    assigned = {}
    for i, (pos, key, label) in enumerate(named):
        before = text[:pos].rstrip()
        if (
            before.endswith(("去", "到"))
            and label.endswith("食堂")
            and not before.endswith(("送到", "拿到", "带到"))
        ):
            role = "pickup"
        elif before.endswith(("送到", "拿到", "带到", "送至", "到", "去", "送往")):
            role = "dest"
        elif before.endswith(("从", "在", "去取", "到店")):
            role = "pickup"
        elif len(named) == 1:
            role = "pickup" if label.endswith("食堂") else "dest"
        elif i == 1:
            role = "dest" if "pickup" in assigned else "pickup"
        else:
            role = "pickup"
        C.ok(role not in assigned, "请再说明从哪里取，送到哪里。")
        assigned[role] = key
    pick, dest = assigned.get("pickup", pick), assigned.get("dest", dest)
    C.ok(pick != dest, "取餐点和交接点相同，请换一个地点。")
    for _, key, label in named:
        text = re.sub(
            r"(?:从|在|送到|带到|拿到|送往|送至|到|去)?\s*"
            + re.escape(label)
            + r"(?:门口|旁边)?",
            " ",
            text,
        )
    text = re.sub(r"[,，。、!！?？\s]+", "，", text).strip("，")
    text = re.sub(r"^(?:今天|中午|午餐|午饭|晚餐|晚饭|下午|早上)，?", "", text)
    item = TRIM.sub(
        "",
        text.replace("帮我，", "帮我")
        .replace("带，", "带")
        .replace("，的", "，")
        .strip("，"),
    ).strip("，")
    item = re.sub(
        r"(?:可以吗|行吗|谢谢|吧|吗|呀|啦|哦|就好|送达|送到|前到|，)+$", "", item
    ).strip("，")
    C.ok(
        item
        and not re.search(
            r"送到|送至|(?:食堂|宿舍区|[号栋]楼)|\d+[:点时]|积分|(?:从|到).+园", item
        ),
        "请填写餐品。地点可从「我的助手」里选择武汉大学的公共点位。",
    )
    # Avoid adding a savoury preference to drinks or sugar/ice preferences to hot food.
    drinks = re.search(
        r"豆浆|咖啡|美式|拿铁|果汁|奶茶|饮料|酸奶|可乐|牛奶|柠檬茶|绿茶|红茶|纯净水|矿泉水",
        item,
    )
    applicable = bool(drinks) == (s.get("taste") in ("少糖", "去冰"))
    if s.get("taste") and applicable and not FLAVOR.search(item):
        item += "，" + s["taste"]
    item = C.check_item(item)
    return dict(
        item=item,
        pickup=pick,
        dest=dest,
        deadline=deadline,
        points=pts,
        pref=s["preference"],
        ideal=min(pts, s["ideal"]),
        mode="model" if s.get("useModel") and C.llm.READY else "local",
    )


def publish(db, d):
    current = preview(db, d.get("brief"))
    C.ok(d.get("preview") == current, "需求或偏好已更新，请核对新委托再授权。")
    ttl = d.get("waitSeconds", 900)
    C.ok(type(ttl) is int and ttl in (30, 900), "等待时长须选 30 秒或 15 分钟。")
    return C.launch(
        db,
        dict(
            current,
            now=START,
            timeout=ttl,
            rounds=3,
            target=max(START, current["deadline"] - 15),
            request=d.get("request"),
            payOK=d.get("payOK"),
            placeOK=d.get("placeOK"),
            meetOK=d.get("meetOK"),
        ),
    )
