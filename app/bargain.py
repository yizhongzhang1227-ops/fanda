"""私人助手只交换可行的结构化方案。原始档案、授权、评估和排序保留在本机。"""

import re
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

from llm import BAD, CLOCK, MODEL, clock, minutes, model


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
    """仅用于本机授权邀请。模型请求另行白名单组装。"""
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


def terms(v):
    return {"points": v["points"], "when": v["when"]}


def low_time(t, p):
    return max(t["now"], int(p["eta"]), int(p["freeStart"]))


def high_time(t, p):
    return min(t["deadline"], p["freeEnd"] - 1, p.get("latest", 1440))


def checked(v, p, t):
    """所有报价和回价均应用同一套双边硬约束。"""
    tm = v.get("when", "")
    if not isinstance(tm, str) or not CLOCK.fullmatch(tm):
        raise ValueError("交接时间无效")
    scalar(minutes(tm), low_time(t, p), high_time(t, p))
    scalar(v.get("points"), p["minPoints"], t["points"])
    return {**terms(v), "say": msg(v["say"])}


def preference(t, at, price):
    if t["pref"] == "少花积分":
        return (price, at)
    if t["pref"] == "尽早送达":
        return (at, price)
    return (abs(at - t["target"]), price)


def priority(t, p, offer=None):
    """先按四项适配分排序。同分时按主人偏好、绕行及编号决胜。"""
    at = low_time(t, p)
    price = p["minPoints"]
    if offer is not None:
        at, price = minutes(offer["when"]), offer["points"]
    elif t["pref"] == "按时送达":
        at = min(high_time(t, p), max(at, t["target"]))
    return (-p["score"], *preference(t, at, price), p["detour"], p["id"])


def quote_rules(t, p):
    # 顺路程度和接单意愿共同决定助手愿意在授权范围内做多少让步。
    low = low_time(t, p)
    high = high_time(t, p)
    target = min(high, max(low, t["target"]))
    effort = p["detour"] / max(1, p["maxDetour"])
    if p["willing"] >= 90 and effort <= 0.6:
        price, at = p["minPoints"], target
    elif p["willing"] < 65 or effort > 0.8:
        price, at = t["points"], low
    else:
        price, at = max(p["minPoints"], t["ideal"]), (target + low) // 2
    return checked({**option(price, at), "say": "这份条件在我能安排的范围里。"}, p, t)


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
        if self.online:
            try:
                return check(model(role, info)), "model:" + MODEL
            except Exception:
                # 只有模型边界允许降级，事务、权限和规则异常由订单层处理。
                self.online = False
                return local(), "模型不可用或越界，已切换本地规则"
        return local(), "本地规则"

    def propose(self, t):
        p = self.p
        draft = quote_rules(t, p)
        return self.call(
            '你是顺路带饭方的私人助手。基于本机拟定的条件和对方请求，独立拟一份提议。只返回 {"when":"HH:mm","points":整数,"say":"简短建议"}，不能代人同意。',
            {
                "我的初步方案": terms(draft),
                "对方请求": option(t["ideal"], t["target"]),
            },
            lambda v: checked(v, p, t),
            lambda draft=draft: draft,
        )

    def respond(self, t, orig, counter, r):
        p = self.p
        checked(counter, p, t)

        def local():
            willing = (
                p["willing"] >= 80
                or counter["points"] >= orig["points"]
                or r >= 2
                and p["willing"] >= 60
            )
            return {
                "choice": "counter" if willing else "keep",
                "say": "这份调整可行，等待本人确认。"
                if willing
                else "我先保留上一份提议。",
            }

        def check(v):
            if v.get("choice") not in ("counter", "keep"):
                raise ValueError
            return {"choice": v["choice"], "say": msg(v["say"])}

        a, m = self.call(
            '你是带饭方的助手。两份方案均可行，选 counter 采用调整或 keep 保留原方案。只返回 {"choice":"counter","say":"简短回复"}。不代人同意。',
            {
                "轮次": r,
                "原提议": terms(orig),
                "对方回信": terms(counter),
                "本机建议": local()["choice"],
            },
            check,
            local,
        )
        agreed = counter if a["choice"] == "counter" else orig
        return {**terms(agreed), **a}, m


def run(t, persons, emit, live, cached=None):
    online = t["mode"] == "model"
    buyer = Actor({}, online, live)
    offers = {}
    helpers = {p["id"]: Actor(p, online, live) for p in persons}
    pending = []
    for p in persons:
        pid = p["id"]
        if cached and pid in cached:
            try:
                offers[pid] = checked(cached[pid], p, t)
                continue
            except (TypeError, KeyError, ValueError):
                pass
        pending.append(pid)

    # One actor per candidate. No database handle crosses a thread boundary.
    # Write in invitation order so reply timing never affects ranking or the audit trail.
    if pending:
        if len(pending) > 3:
            raise ValueError("每批最多三位候选。")
        ready = Barrier(len(pending), timeout=5)

        def quote(pid):
            ready.wait()
            return helpers[pid].propose(t)

        with ThreadPoolExecutor(
            max_workers=len(pending), thread_name_prefix="fanda-quote"
        ) as pool:
            replies = {pid: pool.submit(quote, pid) for pid in pending}
            for pid, future in replies.items():
                d, src = future.result()
                if not live():
                    raise InterruptedError
                offers[pid] = d
                emit("OFFER", pid, "P00", d, src, 0)

    p = min(persons, key=lambda x: priority(t, x, offers[x["id"]]))
    peer = p["id"]
    current = offers[peer]
    other = helpers[peer]
    emit(
        "SHORTLIST",
        "P00",
        peer,
        {**current, "say": "先按四项匹配分排序，同分时优先考虑本单偏好。"},
        "本机排序",
        0,
    )
    prev = None
    for r in range(1, t["rounds"] + 1):
        w, a = minutes(current["when"]), current["points"]

        def fallback(a=a, r=r, w=w):
            best_time = low_time(t, p)
            if t["pref"] == "按时送达":
                best_time = min(high_time(t, p), max(best_time, t["target"]))
            best_price = max(p["minPoints"], min(t["ideal"], a - 1))
            if r == 2:
                best_price = max(p["minPoints"], a - 1)
            if r == 3:
                best_price, best_time = a, w
            return {
                **option(best_price, best_time),
                "say": "再确认一下这份条件是否可行。",
            }

        def validate(v, current=current):
            proposal = checked(v, p, t)
            if priority(t, p, proposal) > priority(t, p, current):
                raise ValueError("调整偏离主人目标")
            return proposal

        draft = validate(fallback())
        counter, src = buyer.call(
            '你是求助方的助手。尝试争取本机建议的条件，也可以保留来信条件。只给 {"points":整数,"when":"HH:mm","say":"简短回信"}，不能代人同意。',
            {
                "本轮": r,
                "上轮回谈": prev,
                "对方提议": terms(current),
                "本机建议": terms(draft),
            },
            validate,
            lambda draft=draft: draft,
        )
        emit("COUNTER", "P00", peer, counter, src, r)
        response, src = other.respond(t, current, counter, r)
        emit("INTENT", peer, "P00", response, src, r)
        current = response
        prev = terms(counter)
        if response["choice"] == "counter" or prev == terms(response):
            break
    return peer, current
