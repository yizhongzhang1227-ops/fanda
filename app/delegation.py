"""Interpret a short meal request locally. Publish only the reviewed snapshot."""

import re
import unicodedata

import core as C
import persona

START = 11 * 60 + 35
NUM = r"[0-9零〇一二三四五六七八九十两]+"
CLOCK = re.compile(
    rf"(?:今天)?(?:最晚在?|最迟在?|不晚于|务必在|截止到?|请在)?\s*(下午|今晚|傍晚|晚上|中午|上午)?\s*"
    rf"({NUM})\s*(?::([0-9]{{2}})(?![0-9:])|[点时]\s*(整|半|一刻钟?|三刻钟?|{NUM})?\s*分?)"
    r"\s*(?:以前|之前|前)?(?:送达|到达|送到(?=[,。!?\s]|$)|到(?=[,。!?\s]|$))?"
)
RELATIVE = re.compile(
    rf"(?:最晚|不超过|在)?\s*(半小时|[一三]刻钟|{NUM}\s*(?:分钟|小时))\s*(?:以内|内)"
    r"(?:送达|到达|送到(?=[,。!?\s]|$)|到(?=[,。!?\s]|$))?"
)
COST = re.compile(
    rf"(?:酬谢|报酬|跑腿费|费用|预算)?(?:最多|不超过|至多|给我|给|上限|用|愿付|只花)?\s*({NUM})\s*(?:个)?积分(?:以内)?"
)


def number(s):
    """Only unambiguous nonnegative integer forms, never a suffix of a longer amount."""
    if s.isascii() and s.isdigit():
        return int(s)
    digits = "零一二三四五六七八九"
    s = s.replace("两", "二").replace("〇", "零")
    if re.fullmatch("[一二三四五六七八九]?十[一二三四五六七八九]?", s):
        hi, lo = s.split("十")
        return 10 * digits.index(hi or "一") + digits.index(lo or "零")
    C.ok(re.fullmatch("[零一二三四五六七八九]{1,2}", s), "请用整数写明时间和积分。")
    return int("".join(str(digits.index(x)) for x in s))


def timing(text, default):
    C.ok(
        not re.search(
            r"明天|明早|明晚|明中午|明日|后天|昨天|次日|隔天|下周|星期|周[一二三四五六日天]|[0-9一二三四五六七八九十]月[0-9一二三四五六七八九十]+[号日]",
            text,
        ),
        "仅支持当天的校园演示，请明确当天送达时间。",
    )
    C.ok(
        not re.search(
            rf"[0-9][.][0-9]|[-+负/−]\s*{NUM}\s*(?:分钟|小时|点|时|:)|{NUM}点{NUM}分钟",
            text,
        ),
        "请明确送达时间，例如 12:20 前或 20 分钟内。",
    )
    C.ok(
        not re.search(rf"{NUM}[点时]\s*{NUM}\s*[份盒碗杯个]", text),
        "请把时刻与数量分开，例如 12 点前，带 5 份。",
    )
    for match in CLOCK.finditer(text):
        C.ok(
            not re.match(r"\s*(?:以后|之后|后|左右|过)", text[match.end() :]),
            "请给出明确的最晚交接时间，不支持最早或大约时刻。",
        )
    times = CLOCK.findall(text)
    durations = RELATIVE.findall(text)
    C.ok(len(times) + len(durations) <= 1, "请只说一个最晚送达时间。")
    deadline = default
    if durations:
        duration = durations[0]
        fixed = {"半小时": 30, "一刻钟": 15, "三刻钟": 45}
        offset = (
            fixed[duration]
            if duration in fixed
            else number(duration[:-2].strip())
            * (60 if duration.endswith("小时") else 1)
        )
        deadline = START + offset
        text = RELATIVE.sub(" ", text)
    elif times:
        period, hour, colon, minute = times[0]
        h = number(hour)
        minute = minute.removesuffix("钟")
        special = {"整": 0, "半": 30, "一刻": 15, "三刻": 45, "": 0}
        m = (
            int(colon)
            if colon
            else special[minute]
            if minute in special
            else number(minute)
        )
        C.ok(0 <= h < 24 and 0 <= m < 60, "请用当天有效的小时和分钟。")
        C.ok(
            not (period in ("晚上", "今晚", "傍晚") and h == 12),
            "仅支持当天交接，请用 24 小时制明确时间。",
        )
        if (period in ("下午", "晚上", "今晚", "傍晚") and 0 < h < 12) or (
            period == "中午" and 0 < h < 11
        ):
            h += 12
        C.ok(not (period == "上午" and h >= 12), "请明确当天的送达时间。")
        deadline = h * 60 + m
        text = CLOCK.sub(" ", text)
    C.ok(START < deadline < 1440, "演示从 11:35 开始，请使用当天更晚的时间。")
    C.ok(
        not re.search(
            r":|最晚|分钟|小时|以内|刻钟|积分|[0-9]前|(?:[0-9零〇一二三四五六七八九十两]+)[点时分刻]",
            text,
        ),
        "请明确送达时间和积分，例如 12:20 前、最多 5 积分。",
    )
    return text, deadline


TRIM = re.compile(
    r"^(?:(?:麻烦(?:你)?|请(?:你)?|我要|把|点(?=[一两二三四五六七八九十0-9]?[杯份碗盒])|能不能|谁能|豚豚|帮忙|帮我|给我|我?想(?:要|吃|喝)?|来|捎|带|买|拿(?!铁)|取|要|一份|一碗|一杯|一盒|份|碗|杯|个|的)[，\s]*)+"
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
    C.ok(
        not re.search(rf"(?:[-+负./−]|点|{NUM}\s*[到至~])\s*{NUM}\s*(?:个)?积分", text),
        "积分须为单个正整数。",
    )
    prices = COST.findall(text)
    C.ok(len(prices) <= 1, "请只说一个积分上限。")
    if prices:
        pts = number(prices[0])
        C.ok(
            1 <= pts <= s["points"],
            "本次积分需在 1 到 %s 以内。如需提高上限，请在「我的助手」中修改。"
            % s["points"],
        )
        text = COST.sub("", text)
    text, deadline = timing(text, s["deadline"])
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
    text = re.sub(r"^(?:(?:今天|中午|午餐|午饭|晚餐|晚饭|下午|早上)，?)+", "", text)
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
