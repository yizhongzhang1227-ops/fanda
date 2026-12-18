"""饭搭 · 武汉大学文理学部示意步行网与顺路匹配。
地点名称有公开依据。图形、边权和时间均为演示假设，不提供导航。
Python 3.9+，无第三方依赖。仅给已授权的模拟候选排序，不接入定位。
"""

import hashlib
import heapq
from functools import lru_cache
from time import perf_counter

# 画布上的示意布局坐标，并非经纬度。
_POINTS = [
    ("cafeteria", "桂园食堂", "food", 125, 193),
    ("residence", "梅园宿舍区", "dorm", 559, 398),
    ("gui", "桂园宿舍区", "dorm", 107, 311),
    ("mei", "梅园食堂", "food", 540, 286),
    ("library", "图书馆总馆", "study", 354, 402),
    ("museum", "万林艺术博物馆", "study", 349, 282),
    ("field", "九一二操场", "sport", 562, 169),
    ("gate", "正门牌坊", "gate", 172, 462),
    ("oldlib", "老图书馆", "study", 382, 78),
    ("cherry", "樱花大道", "park", 328, 181),
    ("lake", "湖滨食堂", "food", 716, 83),
    ("hubin", "湖滨宿舍区", "dorm", 746, 202),
]
_EDGES = [
    ("gui", "cafeteria", 2),
    ("cafeteria", "cherry", 4),
    ("cafeteria", "museum", 5),
    ("gui", "museum", 5),
    ("gate", "gui", 6),
    ("gate", "library", 5),
    ("gui", "library", 6),
    ("museum", "library", 3),
    ("museum", "cherry", 3),
    ("cherry", "oldlib", 3),
    ("cherry", "field", 4),
    ("oldlib", "field", 5),
    ("museum", "mei", 4),
    ("library", "residence", 4),
    ("library", "mei", 5),
    ("mei", "residence", 2),
    ("mei", "field", 3),
    ("field", "lake", 5),
    ("field", "hubin", 6),
    ("hubin", "lake", 2),
    ("mei", "hubin", 6),
    ("residence", "hubin", 7),
]
_GRAPH = {i: {} for i, *_ in _POINTS}
_NAME = {i: s for i, s, *_ in _POINTS}
for _a, _b, _m in _EDGES:
    _GRAPH[_a][_b] = _GRAPH[_b][_a] = _m


def spots():
    return [dict(id=i, name=s, kind=k, x=x, y=y) for i, s, k, x, y in _POINTS]


@lru_cache(maxsize=144)
def _walk(start, end):
    queue = [(0, (start,))]
    seen = set()
    while queue:
        minutes, path = heapq.heappop(queue)
        pos = path[-1]
        if pos == end:
            return minutes, path
        if pos in seen:
            continue
        seen.add(pos)
        for nxt, m in _GRAPH[pos].items():
            if nxt not in seen:
                heapq.heappush(queue, (minutes + m, path + (nxt,)))
    raise ValueError("未找到步行路径")


def route(start, end):
    if (
        not isinstance(start, str)
        or not isinstance(end, str)
        or start not in _GRAPH
        or end not in _GRAPH
    ):
        raise ValueError("请选择图中已有的校园地点")
    m, path = _walk(start, end)
    return dict(minutes=m, path=list(path))


def _num(x, lo, hi, name):
    if type(x) not in (float, int) or not lo <= x <= hi or x != int(x):
        raise ValueError(f"{name}须为 {lo} 到 {hi} 的整数")
    return int(x)


def _task(data):
    if not isinstance(data, dict):
        raise ValueError("请填写求助单")
    a, b = data.get("pickup"), data.get("dest")
    route(a, b)
    now = _num(data.get("now"), 0, 1439, "出发时刻")
    deadline = _num(data.get("deadline"), 0, 1439, "交接截止")
    if deadline <= now:
        raise ValueError("交接时间需晚于出发时间，演示仅支持同一天")
    points = _num(data.get("points"), 1, 50, "积分预算")
    return dict(pickup=a, dest=b, now=now, deadline=deadline, points=points)


def _clock(n):
    return f"{n // 60:02}:{n % 60:02}" if 0 <= n <= 1439 else "次日"


def evaluate(person, task):
    """时间均为当日分钟。eta 为最早交接完成时刻。detour 含固定取餐与交接时间。"""
    t = _task(task)
    st, en = person["start"], person["end"]
    p, d = t["pickup"], t["dest"]
    source, leg1, leg2, leg3 = (
        route(a, b) for a, b in [(st, en), (st, p), (p, d), (d, en)]
    )
    base = source["minutes"]
    walk = leg1["minutes"] + leg2["minutes"] + leg3["minutes"]
    extra = walk - base
    detour = extra + 3
    free_start = _num(person["freeStart"], 0, 1439, "空闲开始")
    free_end = _num(person["freeEnd"], 1, 1440, "空闲结束")
    limit = _num(person["maxDetour"], 0, 1440, "额外时间上限")
    minimum = _num(person["minPoints"], 0, 50, "起接积分")
    willing = _num(person["willing"], 0, 100, "意愿")
    credit = _num(person["credit"], 0, 100, "信用")
    depart = max(t["now"], free_start)
    eta = depart + leg1["minutes"] + 2 + leg2["minutes"] + 1
    finish = eta + leg3["minutes"]
    latest = min(free_end - 1, free_end - leg3["minutes"], t["deadline"])
    slack = latest - eta
    problems = []
    if not willing:
        problems.append("未开启接单意愿")
    if minimum > t["points"]:
        problems.append("积分低于本人要求")
    if depart >= free_end:
        problems.append("出发时已不在空闲窗口")
    elif finish > free_end or eta >= free_end:
        problems.append("完成全部路程会超出空闲时间")
    if eta > t["deadline"]:
        problems.append(f"预计超时 {eta - t['deadline']} 分钟")
    if detour > limit:
        problems.append(f"额外用时超限 {detour - limit} 分钟")
    # 路程相同，优先增加时间更少、离取餐点更近的人。归一化系数是演示选择。
    dist = round(26 * max(0, 1 - extra / 24) + 9 * max(0, 1 - leg1["minutes"] / 18), 1)
    timing = round(25 * min(1, max(0, slack) / 20), 1)
    scores = dict(
        distance=dist,
        time=timing,
        willing=round(0.2 * willing, 1),
        credit=round(0.2 * credit, 1),
    )
    score = round(sum(scores.values()), 1)
    eligible = not problems
    reason = (
        "，".join(problems)
        if problems
        else (
            f"走到取餐点 {leg1['minutes']} 分钟，全程多用 {detour} 分钟。"
            f"最早 {_clock(eta)} 交接，余量 {slack} 分钟。意愿 {willing}，信用 {credit}。"
        )
    )
    return dict(
        eligible=eligible,
        score=score if eligible else 0,
        reason=reason,
        detour=detour,
        extraWalk=extra,
        eta=eta,
        latest=latest,
        path=leg1["path"] + leg2["path"][1:] + leg3["path"][1:],
        base=base,
        basePath=source["path"],
        walk=walk,
        total=walk + 3,
        pickupMinutes=leg1["minutes"],
        deliveryMinutes=leg2["minutes"],
        tailMinutes=leg3["minutes"],
        depart=depart,
        finish=finish,
        slack=slack,
        distance=leg1["minutes"],
        scores=scores,
        problems=problems,
    )


def ranked(people, task):
    """本地虚构同学的可解释评分与剔除原因。绝不将某人的资料写入他人的邀请。"""
    t = _task(task)
    yes, no, seen = [], [], set()
    for u in people:
        ident = u["id"]
        if ident in seen or ident in ("P00", "owner") or u.get("blocked"):
            continue
        seen.add(ident)
        f = evaluate(u, t)
        if not f["eligible"]:
            no.append(dict(name=u["name"], id=ident, reason=f["reason"]))
            continue
        yes.append(
            dict(
                **f,
                id=ident,
                name=u["name"],
                start=u["start"],
                end=u["end"],
                willing=u["willing"],
                credit=u["credit"],
            )
        )
    yes.sort(key=lambda x: (-x["score"], x["detour"], str(x["id"])))
    return yes, no


def _example(i=0):
    pairs = [
        ("cafeteria", "residence"),
        ("mei", "library"),
        ("lake", "hubin"),
        ("cafeteria", "gate"),
        ("mei", "museum"),
        ("cafeteria", "gui"),
        ("lake", "field"),
        ("mei", "oldlib"),
        ("cafeteria", "cherry"),
        ("mei", "residence"),
    ]
    a, b = pairs[i % 10]
    return dict(
        pickup=a,
        dest=b,
        now=700 + i * 2,
        deadline=735 + i * 2,
        points=(5, 6, 8, 7, 5)[i % 5],
    )


def _run(people, t, idx):
    yes, no = ranked(people, t)
    rounds = []
    taker = None
    for j in range(0, len(yes), 3):
        group = yes[j : j + 3]
        trace = []
        for u in group:
            # 只给模拟验收使用的可重复意愿抽样，不在真实订单替人接单。
            line = "|".join(
                map(
                    str,
                    [
                        idx,
                        u["id"],
                        t["pickup"],
                        t["dest"],
                        t["now"],
                        t["deadline"],
                        t["points"],
                    ],
                )
            )
            roll = (
                int.from_bytes(hashlib.sha256(line.encode()).digest()[:4], "big") % 100
            )
            ok = roll < u["willing"]
            trace.append(
                {
                    "id": u["id"],
                    "name": u["name"],
                    "draw": roll,
                    "willing": u["willing"],
                    "accept": ok,
                }
            )
            if ok and not taker:
                taker = u["name"]
        rounds.append(trace)
        if taker:
            break
    return dict(
        task=t, eligible=len(yes), rounds=rounds, taker=taker, count=len(rounds)
    )


def handle(path, data, people):
    if data is None:
        data = {}
    if not isinstance(data, dict):
        raise ValueError("请传入 JSON 对象")
    roster = list(people)
    if path == "/api/map/spots":
        return {"spots": spots(), "examples": [_example(i) for i in range(10)]}
    if path == "/api/map/rank":
        t = _task(data.get("task", data or _example()))
        yes, no = ranked(roster, t)
        return dict(
            task=t, eligible=yes, excluded=no, orderPath=route(t["pickup"], t["dest"])
        )
    if path == "/api/map/test":
        cases = data.get("cases", [_example(i) for i in range(10)])
        if not isinstance(cases, list) or not 1 <= len(cases) <= 10:
            raise ValueError("一次测试限定 1 到 10 条求助")
        ts = perf_counter()
        items = [_run(roster, _task(t), j) for j, t in enumerate(cases)]
        elapsed = round(1000 * (perf_counter() - ts), 2)
        successes = [r for r in items if r["taker"]]
        return dict(
            cases=items,
            elapsedMs=elapsed,
            success=len(successes),
            maxGroup=max((len(g) for r in items for g in r["rounds"]), default=0),
            meanRounds=round(sum(r["count"] for r in successes) / len(successes), 2)
            if successes
            else None,
            passTarget=len(successes) == len(items)
            and sum(r["count"] for r in successes) <= 3 * len(items),
        )
    raise ValueError("未知的地图接口")
