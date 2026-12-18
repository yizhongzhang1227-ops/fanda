"""饭搭 3 · 以共同可行方案为边界的双向协商。一个候选只看到自己的条件和对方来信。"""

import re

from llm import BAD, CLOCK, MODEL, Issue, clock, minutes, model


def scalar(x, low, high):
    if type(x) != int or not low <= x <= high:
        raise ValueError
    return x


def msg(x):
    if (
        not isinstance(x, str)
        or BAD.search(x)
        or len(x) > 120
        or not x.strip()
        or re.search(
            r"已(经)?(成交|接单|付款|扣款|支付|转账|放款)|宿舍号|课表|手机号|身份证|联系方式|二维码|[<>]",
            x,
        )
    ):
        raise ValueError
    return x.strip()


def unpack(t):
    return {
        "餐品": t["item"],
        "取餐点": t["fromName"],
        "公共交接点": t["toName"],
        "最迟": clock(t["deadline"]),
        "期望时间": clock(t["target"]),
        "当前出价": t["ideal"],
    }


def option(p, t):
    return {"points": p, "when": clock(t)}


def low_time(t, p):
    return max(t["now"], int(p["eta"]), int(p["freeStart"]))


def variant(p):
    return int(p["id"][1:]) % 3


def quote_rules(t, p):
    lo = low_time(t, p)
    late = min(t["deadline"], p["freeEnd"] - 1, p.get("latest", 1440))
    early = min(late, max(lo, t["target"]))
    pref = variant(p)
    x = [late, max(lo, early - 5), round((early + late) / 2)][pref]
    amt = [p["minPoints"], t["points"], max(p["minPoints"], t["ideal"])][pref]
    return {
        **option(amt, x),
        "say": [
            "刚好经过，我可以少收点，靠近截止时间交接。",
            "我能早点到，想按较高的积分来谈。",
            "我还要走一小段路，这个时间和积分你看合适吗？",
        ][pref],
    }


def checked(v, p, t):
    tm = v.get("when", "")
    if not isinstance(tm, str) or not CLOCK.fullmatch(tm):
        raise ValueError()
    return (
        {
            "when": tm,
            "points": scalar(v.get("points"), p["minPoints"], t["points"]),
            "say": msg(v.get("say")),
        }
        if low_time(t, p)
        <= minutes(tm)
        <= min(t["deadline"], p["freeEnd"] - 1, p.get("latest", 1440))
        else None
    )


def parse(brief, spots):
    v = model(
        '把虚构的取餐请求解析成 {"item":"数量和餐品，含口味","pickup":"取餐点id","dest":"交接点id","when":"HH:mm","points":整数}。地点仅选给定列表，禁止编造。只取跑腿积分，不把餐品数量当作积分，缺失字段填空字符串。',
        {"原句": brief, "允许地点": spots},
    )
    return {
        "item": msg(v["item"])[:35],
        "pickup": v.get("pickup") if v.get("pickup") in spots else "",
        "dest": v.get("dest") if v.get("dest") in spots else "",
        "when": v.get("when") if CLOCK.fullmatch(str(v.get("when"))) else "",
        "points": v.get("points") if type(v.get("points")) == int else "",
    }


class Actor:
    def __init__(self, p, online, live):
        self.p = p
        self.online = online
        self.live = live

    def call(self, role, info, check, local):
        if not self.live():
            raise InterruptedError
        fail = ""
        if self.online:
            try:
                v = model(role, info)
                result = check(v)
                if not result:
                    raise ValueError
                return result, "model:" + MODEL
            except (Issue, KeyError, TypeError, ValueError):
                fail = "模型超时或响应未通过校验，使用规则"
        return local(), fail or "本地规则"

    def propose(self, t):
        p = self.p
        low = low_time(t, p)
        hi = min(t["deadline"], p["freeEnd"] - 1, p.get("latest", 1440))
        info = {
            "你的语气": p["style"],
            "任务": unpack(t),
            "你的路线额外分钟": p["detour"],
            "能交接的时段": [clock(low), clock(hi)],
            "可提的积分区间": [p["minPoints"], t["points"]],
            "你的取舍": [
                "可让价，靠近截止时间到",
                "赶下一件事，倾向早点送到按上限报",
                "偏向折中条件，有少量让步空间",
            ][variant(p)],
        }
        return self.call(
            '你是顺路带饭同学的助手，独立提出一份方案。严格在给定时间和积分范围内。只给 {"when":"HH:mm","points":整数,"say":"给小满的简洁提议"}，不要在话里透露底线、私人行程和住址。',
            info,
            lambda v: checked(v, p, t),
            lambda: quote_rules(t, p),
        )

    def respond(self, t, orig, counter, r):
        p = self.p
        valid = counter["points"] >= p["minPoints"] and low_time(t, p) <= minutes(
            counter["when"]
        ) <= min(t["deadline"], p["freeEnd"] - 1, p.get("latest", 1440))

        def local():
            ok = valid and (
                variant(p) != 1 or counter["points"] >= orig["points"] or r >= 2
            )
            return {
                "choice": "counter" if ok else "keep",
                "say": "这个调整可以，请双方本人再核对。"
                if ok
                else "这个条件暂时不合适，我想先保留上一份提议。",
            }

        def check(v):
            if v.get("choice") not in ["counter", "keep"] or (
                not valid and v["choice"] == "counter"
            ):
                raise ValueError()
            return {"choice": v["choice"], "say": msg(v["say"])}

        a, m = self.call(
            '你是上一轮提议的带饭方。若对方条件不可行必须选 keep。否则可自行选择 counter 采用对方条件或 keep 保留上个方案。只返回 {"choice":"counter","say":"简短回复"}。不得泄露自己的底线或行程。',
            {
                "语气": p["style"],
                "轮次": r,
                "原提议": orig,
                "对方回信": counter,
                "对方条件可行": valid,
                "优先考虑": ["少绕路", "时间安排", "适当让步"][variant(p)],
            },
            check,
            local,
        )
        return {**(counter if a["choice"] == "counter" else orig), **a}, m


def run(t, persons, emit, live):
    online = t["mode"] == "model"
    buyer = Actor({}, online, live)
    offers = {}
    byid = {p["id"]: p for p in persons}
    for p in persons:
        d, src = Actor(p, online, live).propose(t)
        offers[p["id"]] = d
        emit("OFFER", p["id"], "P00", d, src, 0)

    def local_choice():
        def rank(i):
            x = offers[i]
            w = minutes(x["when"])
            p = x["points"]
            if t["pref"] == "少花积分":
                return (p, w)
            if t["pref"] == "尽早送达":
                return (w, p)
            return (abs(w - t["target"]), p)

        i = min(offers, key=rank)
        return {
            "peer": i,
            "say": {
                "尽早送达": "你能更早送到，我们再核对一下。",
                "少花积分": "你的积分比较合适，想再商量下时间。",
            }.get(t["pref"], "这个时间离预期很近，想再商量一下。"),
        }

    def pick(v):
        if v.get("peer") not in offers:
            raise ValueError()
        return {"peer": v["peer"], "say": msg(v.get("say"))}

    rec, src = buyer.call(
        '你是小满的助手，按主人偏好从来信选一个。少花积分看最低价，尽早送达看最早时间，按时送达看最接近期望的时间。同分优先路程更短。返回 {"peer":"候选ID","say":"解释取舍的一句回信"}。',
        {"性格": t["style"], "任务": unpack(t), "偏好": t["pref"], "候选": offers},
        pick,
        local_choice,
    )
    peer = rec["peer"]
    p = byid[peer]
    current = offers[peer]
    other = Actor(p, online, live)
    emit("SHORTLIST", "P00", peer, {**current, "say": rec["say"]}, src, 0)
    prev = None
    for r in range(1, t["rounds"] + 1):
        w = minutes(current["when"])
        a = current["points"]

        def fallback():
            goal = max(t["now"], min(w, t["target"]))
            if r == 1:
                return {
                    **option(max(1, min(t["ideal"], a - 1)), goal),
                    "say": "能把时间和积分再往我的预期靠一点吗？",
                }
            if r == 2:
                return {
                    **option(max(1, a - 1), w),
                    "say": "那我按你提的时间来，积分可以少一点吗？",
                }
            return {**option(a, w), "say": "我先保留你的条件，交给双方本人确认。"}

        def validate(v):
            w2 = v.get("when", "")
            if (
                not CLOCK.fullmatch(str(w2))
                or not t["now"] <= minutes(w2) <= t["deadline"]
            ):
                raise ValueError()
            return {
                **option(scalar(v.get("points"), 1, t["points"]), minutes(w2)),
                "say": msg(v.get("say")),
            }

        counter, src = buyer.call(
            '你是小满的助手。给出下一步还价或调整送达时间。首轮尽量降低一分或争取更早。对方坚持时尝试用时间换积分，避免重复，能接受也可维持原提议。只给 {"points":整数,"when":"HH:mm","say":"自然口语回信"}。',
            {
                "偏好": t["pref"],
                "语气": t["style"],
                "要求": unpack(t),
                "本轮": r,
                "上轮回谈": prev,
                "对方当前提议": current,
                "最低积分": 1,
                "主人授权上限": t["points"],
                "最早时间": clock(t["now"]),
            },
            validate,
            fallback,
        )
        emit("COUNTER", "P00", peer, counter, src, r)
        response, src = other.respond(t, current, counter, r)
        emit("INTENT", peer, "P00", response, src, r)
        current = response
        prev = counter
        if response["choice"] == "counter" or (
            counter["when"] == response["when"]
            and counter["points"] == response["points"]
        ):
            break
    return peer, current
