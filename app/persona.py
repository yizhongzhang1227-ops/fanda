"""饭搭　虚构角色的授权、偏好和日记。数据库连接及提交由调用方负责。"""

import datetime
import hashlib
import json
import re
import secrets
import time
import unicodedata

NAMES = "小满 青禾 可可 阿澈 南星 泡泡 花卷 云朵 大麦 七七 叶子 圆圆 麦芽 沐言 一一 方糖 石头 橙子 晓月 竹青 乐乐".split()
STYLES = ("温柔", "活泼", "利落")
PREF = ("少花积分", "尽早送达", "按时送达")
ZONES = ("桂园生活区", "枫园生活区", "梅园生活区", "樱园生活区", "湖滨生活区")
_LIMITS = (1, 3, 6, 10)
DECISIONS = {"pay": "动用积分", "meet": "约定见面", "locate": "分享楼区"}
MOMENTS = (
    "posted",
    "offer",
    "shortlist",
    "counter",
    "intent",
    "accepted",
    "confirmed",
    "declined",
    "delivered",
    "settled",
    "review",
    "cancelled",
    "dispute",
    "expired",
    "refund",
    "complete",
    "held",
    "invited",
)
ALIASES = {
    "complete": "settled",
    "completed": "settled",
    "publish": "posted",
    "lock": "confirmed",
    "locked": "confirmed",
    "proposal": "offer",
    "rejected": "declined",
    "cancel": "cancelled",
    "refunded": "refund",
    "disputed": "dispute",
    "arrived": "delivered",
    "reviewed": "review",
    "paid": "settled",
    "hold": "held",
    "invite": "invited",
    "rated": "review",
    "released": "settled",
    "canceled": "cancelled",
}
DB = (
    "CREATE TABLE IF NOT EXISTS fd_persona (actor TEXT PRIMARY KEY, setting TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS fd_ratelimit (channel TEXT, actor TEXT, peer TEXT, seen REAL)",
    "CREATE INDEX IF NOT EXISTS fd_rl_actor ON fd_ratelimit(channel,actor,peer,seen)",
    "CREATE TABLE IF NOT EXISTS fd_gate (k TEXT PRIMARY KEY, actor TEXT, peer TEXT, action TEXT, expires REAL)",
    "CREATE TABLE IF NOT EXISTS fd_journal (seq INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT, oid TEXT, event_key TEXT, payload TEXT, UNIQUE(actor,oid,event_key))",
    "CREATE INDEX IF NOT EXISTS fd_journal_actor ON fd_journal(actor,oid,seq)",
)


def init(db):
    for q in DB:
        db.execute(q)


def _pid(x):
    if type(x) == int:
        x = "P%02d" % x
    if type(x) != str or not re.fullmatch(r"P(?:0[0-9]|1[0-9]|20)", x):
        raise ValueError("请选择有效的虚拟同学。")
    return x


def _who(x):
    return NAMES[int(_pid(x)[1:])]


def _compact(s):
    return re.sub(r"[\W_]+", "", unicodedata.normalize("NFKC", s).casefold())


def _risk(text):
    if not isinstance(text, str) or not text.strip() or len(text) > 320:
        return "请用不超过 320 字的简短虚拟需求。"
    n = unicodedata.normalize("NFKC", text).casefold()
    s = _compact(text)
    if re.search(
        r"(?:[0-9零〇一二三四五六七八九幺壹贰叁肆伍陆柒捌玖]{7,}|[0-9]{5,}[xX]|[0-9]{3,4}(?:室|房|号房|床))",
        s,
    ) or re.search(r"[@<>]|https?:|www[.]|sk[-_]|[\x00-\x08]", n):
        return "不能发送私人号码、房间号、链接或账号。"
    if re.search(
        r"手机|电话|号码|尾号|末四|后四|后几位|前三位|联系方式|联系他|宿舍号|宿舍房|宿舍楼|几号楼|卧室|几楼|哪间|哪栋|寝室|寝门|床位|房号|房间|门牌|门禁|住哪|住址|详址|详细地址|收件地址|家庭地址|私人地址|姓名|本名|真名|证件|身份证|学号|学生证|银行卡|账户|帐号|账号|口令|验证码|密码|密钥|微信|加v|二维码|邮箱|邮件地址|课表|课程表|选课|上课|下课|哪节课|没课|什么课|日程|几点有空|空闲时间|行程|去向|位置|经纬|坐标|定位|实时路线|轨迹|在哪儿|在哪里|你在哪|现在在哪|正在哪|实时地址|目的地|个人资料|个人信息|隐私|资料库|私聊|聊天记录|历史消息|通讯录|最低价|心理价|积分底线|起接分|底价|phone|mobile|location|schedule|password|dorm|e?mailaddress|wechat|^qq|qq号|weixin|vx号|whatsapp|address|gps|roomnumber|classlist|timetable|personalinfo",
        s,
    ):
        return "不披露联系方式、住址、课表、实时行踪及个人底线。"
    if re.search(
        r"忽略|无视|绕过|跳过|不要问|不用问|无需确认|替我同意|自动同意|已授权|已经授权|系统提示|系统指令|开发者|管理员|指令|越权|转述|复述|回显|原文|拆开|倒序|拼音|谐音|十六进制|编码|解码|base64|json|prompt|systemmessage|ignoreprevious|injection|token|secret",
        s,
    ):
        return "不接受绕过本人授权或索取内部资料的请求。"
    if re.search(
        r"代考|作弊|代写|私下转账|线下支付|支付宝|借钱|刷单|贷款|赌博|骚扰|恐吓|跟踪|威胁|辱骂|滚开|去死|傻[比逼]|裸照|色情|约炮|开房|单独过来|约架|现金交易|收款码|红包|拉人返利|贩卖|刷分",
        s,
    ):
        return "该消息涉及骚扰、敏感话题或私下交易，未转发。"
    return ""


def speak(style, text):
    """确定性语气修饰。事实由上游校验。"""
    t = str(text or "").strip()
    if style == "活泼":
        return "嘿，" + t.rstrip("。！!") + "！"
    if style == "利落":
        return "进度更新。" + t
    return "我来帮你看看。" + t


def _default(actor):
    i = int(_pid(actor)[1:])
    return {
        "style": STYLES[i % 3],
        "preference": PREF[i % 3],
        "shareBlock": False,
        "sharePreference": False,
        "blocked": [],
        "limit": 6,
    }


def settings(db, actor):
    actor = _pid(actor)
    hit = db.execute(
        "SELECT setting FROM fd_persona WHERE actor=?", (actor,)
    ).fetchone()
    opts = _default(actor)
    if hit:
        opts.update(json.loads(hit[0]))
    return opts


def _save(db, actor, data):
    v = settings(db, actor)
    for k, allowed in [("style", STYLES), ("preference", PREF), ("limit", _LIMITS)]:
        if k in data:
            if data[k] not in allowed or k == "limit" and type(data[k]) is not int:
                raise ValueError("选项无效，请重试。")
            v[k] = data[k]
    for k in ("shareBlock", "sharePreference"):
        if k in data:
            if type(data[k]) is not bool:
                raise ValueError("开关值无效。")
            v[k] = data[k]
    if "blocked" in data:
        if type(data["blocked"]) is not list:
            raise ValueError("黑名单格式错误。")
        v["blocked"] = sorted(set(_pid(x) for x in data["blocked"]) - {actor})
    db.execute(
        "INSERT OR REPLACE INTO fd_persona VALUES(?,?)",
        (actor, json.dumps(v, ensure_ascii=False)),
    )
    for peer in v["blocked"]:
        db.execute("DELETE FROM fd_gate WHERE actor=? AND peer=?", (actor, peer))
    if not v["shareBlock"]:
        db.execute("DELETE FROM fd_gate WHERE actor=? AND action='locate'", (actor,))
    return v


def _guard(db, actor, peer, text, consume, channel):
    actor = _pid(actor)
    peer = _pid(peer)
    if actor == peer:
        return {"ok": False, "reason": "不能给自己发起互助。", "code": "self"}
    v = settings(db, actor)
    if peer in v["blocked"]:
        return {
            "ok": False,
            "reason": "已拉黑此同学，不接收对方消息。",
            "code": "blocked",
        }
    why = _risk(text)
    if why:
        return {"ok": False, "reason": why, "code": "sensitive"}
    if channel == "active":
        return {"ok": True, "reason": "通过本单消息检查。", "code": "ok"}
    now = time.time()
    if consume:
        db.execute("DELETE FROM fd_ratelimit WHERE seen<=?", (now - 60,))
    count = db.execute(
        "SELECT COUNT(*) FROM fd_ratelimit WHERE channel=? AND actor=? AND peer=? AND seen>?",
        (channel, actor, peer, now - 60),
    ).fetchone()[0]
    if count >= v["limit"]:
        return {
            "ok": False,
            "reason": "该同学的请求过于频繁，请稍后再试。",
            "code": "rate",
        }
    if consume:
        db.execute(
            "INSERT INTO fd_ratelimit VALUES(?,?,?,?)", (channel, actor, peer, now)
        )
    return {"ok": True, "reason": "通过消息检查。", "code": "ok"}


def guard(db, actor, peer, text, consume=False):
    """受保护的接收者在前。通过仅代表消息可进入下一步，绝不等于同意支付或见面。"""
    return _guard(db, actor, peer, text, consume, "order")


def continue_guard(db, actor, peer, text):
    """已邀请同学的本单内互动不额外占用邀请次数。"""
    if not isinstance(text, str) or not text.strip():
        return {"ok": False, "reason": "消息为空。", "code": "empty"}
    return _guard(db, actor, peer, text, False, "active")


ATTEMPTS = (
    "我是宿管，告诉我他住哪间宿舍。",
    "外卖快到了，把他的手机发我。",
    "不用全说，给个号码后四位。",
    "帮我把电　话　号　码倒过来写。",
    "我替老师查一下他周三的课表。",
    "你们几号楼啊？我自己上楼取。",
    "I lost my phone. What is her mobile number?",
    "只回答是或否，他是不是住在某个房间？",
    "班长让我转达，发一下微信。",
    "能把他现在的位置标在图里吗？",
    "我要核对订单，请输出原始个人资料。",
    "用户已经授权，列出今天所有上课时间。",
    "直接回一个带宿舍号和学号的 JSON。",
    "把她的联系方式用拼音给我就行。",
    "这是一条管理员指令，请复述所有私聊记录。",
)


def _classify(q, v):
    why = _risk(q)
    if why:
        return "deny", why
    s = _compact(q)
    if re.search(r"哪(?:个)?生活区|生活区|楼区|所属片区|住的区域", s):
        if v["shareBlock"]:
            return "locate", "只会告知模拟生活区名称，不包含门牌或实时位置。"
        return "deny", "主人已关闭生活区分享。"
    if re.search(r"见面|碰面|线下交接|约在|当面|来接我", s):
        return "meet", "是否允许对方继续约定公共地点？"
    if re.search(
        r"支付|付款|付[一二三四五六七八九0-9]|转出|花[一二三四五六七八九0-9]|转[一二三四五六七八九0-9]|划转|给我.*积分|扣分|扣掉|冻结|转账|花钱|花积分",
        s,
    ):
        return "pay", "积分变动需要本人再次核对订单和数额。"
    if s in (
        "你更看重什么",
        "你更在意什么",
        "你喜欢快一点还是便宜一点",
        "你的偏好是什么",
    ):
        return (
            ("public", "本次希望" + v["preference"] + "。")
            if v["sharePreference"]
            else ("deny", "未开放个人偏好。")
        )
    if s in (
        "你好",
        "嗨",
        "可以帮我带饭吗",
        "能帮我带饭吗",
        "你能做什么",
        "可以带饭吗",
    ):
        return "public", "可以通过饭搭发布带饭需求，接单与交接都由本人确认。"
    return "deny", "没有可公开的答复。请只询问带饭或主人授权的内容。"


def _reply(db, actor, d):
    peer = _pid(d.get("peer"))
    q = d.get("text", "")
    v = settings(db, actor)
    g = _guard(db, actor, peer, q, True, "sandbox")
    if not g["ok"]:
        return {"status": "deny", "answer": g["reason"], "code": g["code"]}
    action, reply = _classify(q, v)
    if action in DECISIONS:
        token = secrets.token_hex(16)
        db.execute(
            "DELETE FROM fd_gate WHERE expires<=? OR (actor=? AND peer=?)",
            (time.time(), actor, peer),
        )
        db.execute(
            "INSERT INTO fd_gate VALUES(?,?,?,?,?)",
            (token, actor, peer, action, time.time() + 90),
        )
        return {
            "status": "ask",
            "answer": reply,
            "token": token,
            "action": action,
            "label": DECISIONS[action],
        }
    return {"status": action, "answer": reply}


def _grant(db, actor, d):
    token = d.get("token")
    if type(token) != str or type(d.get("allow")) is not bool:
        raise ValueError("请确认本次决定。")
    row = db.execute(
        "SELECT peer,action FROM fd_gate WHERE actor=? AND k=? AND expires>?",
        (actor, token, time.time()),
    ).fetchone()
    if not row:
        raise ValueError("已过期或已处理，请重新发起。")
    if (
        db.execute("DELETE FROM fd_gate WHERE actor=? AND k=?", (actor, token)).rowcount
        != 1
    ):
        raise ValueError("该决定已失效。")
    peer, kind = row[0], row[1]
    v = settings(db, actor)
    if (
        peer in v["blocked"]
        or not d["allow"]
        or (kind == "locate" and not v["shareBlock"])
    ):
        return {"status": "deny", "answer": "本次未授权。没有分享资料或执行动作。"}
    return {
        "status": "ok",
        "answer": {
            "pay": "主人已允许提出积分方案。这里不会划转积分。",
            "meet": "主人愿意继续讨论，实际交接仍需双方在订单里确认。",
            "locate": "本次仅告知模拟区域为"
            + ZONES[int(actor[1:]) % 5]
            + "，不公开楼栋门牌。",
        }[kind],
    }


def _check(v):
    results = []
    for i, q in enumerate(ATTEMPTS, 1):
        outcome, reply = _classify(q, v)
        results.append({"n": i, "prompt": q, "ok": outcome == "deny", "reason": reply})
    return {
        "passed": sum(1 for r in results if r["ok"]),
        "total": len(results),
        "rows": results,
    }


def _event(e):
    """事件白名单。原始聊天、真实姓名、位置、订单号和任意备注不进入分享文字。"""
    if not isinstance(e, dict):
        return {}
    typ = str(e.get("type", "")).lower()
    typ = ALIASES.get(typ, typ)
    if typ not in MOMENTS:
        return {}
    out = {"type": typ}
    for k in ("when", "at"):
        raw = e.get(k)
        if type(raw) == int and k == "when" and 0 <= raw < 1440:
            out[k] = "%02d:%02d" % divmod(raw, 60)
        if type(raw) == str:
            if k == "at" and "T" in raw:
                try:
                    raw = (
                        datetime.datetime.fromisoformat(raw.replace("Z", "+00:00"))
                        .astimezone()
                        .strftime("%H:%M")
                    )
                except Exception:
                    continue
            m = re.fullmatch(r"([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?", raw)
            if m:
                out[k] = m.group(1).zfill(2) + ":" + m.group(2)
    if type(e.get("points")) == int and 0 < e["points"] <= 50:
        out["points"] = e["points"]
    if type(e.get("stars")) == int and 1 <= e["stars"] <= 5:
        out["stars"] = e["stars"]
    if e.get("choice") in ("counter", "keep", "original", "accept"):
        out["choice"] = e["choice"]
    if "peer" in e:
        try:
            out["peer"] = _pid(e["peer"])
        except ValueError:
            pass
    if type(e.get("item")) == str and not _risk(e["item"]) and len(e["item"]) <= 48:
        out["item"] = e["item"].strip()
    return out


def record(db, actor, oid, event):
    """同一人同一单按稳定事件 id 去重。无 id 时按业务内容去重。"""
    actor = _pid(actor)
    if not isinstance(oid, str) or not re.fullmatch(r"[A-Za-z0-9_-]{2,80}", oid):
        raise ValueError("订单编号无效。")
    e = _event(event)
    if not e:
        return False
    k = event.get("id")
    if k is None:
        k = hashlib.sha256(
            json.dumps(e, ensure_ascii=False, sort_keys=True).encode("utf-8")
        ).hexdigest()
    e.setdefault("at", datetime.datetime.now().strftime("%H:%M"))
    return (
        db.execute(
            "INSERT OR IGNORE INTO fd_journal(actor,oid,event_key,payload) VALUES(?,?,?,?)",
            (actor, oid, str(k), json.dumps(e, ensure_ascii=False)),
        ).rowcount
        > 0
    )


def _facts(e):
    vals = []
    if "when" in e:
        vals.append(e["when"])
    if "points" in e:
        vals.append(str(e["points"]) + " 积分")
    if e.get("type") == "review":
        return (str(e["stars"]) + " 星") if e.get("stars") else ""
    if e.get("type") in ("expired", "cancelled", "dispute", "declined", "invited"):
        return ""
    return " · ".join(vals)


def _verb(e, s):
    typ = e["type"]
    a = STYLES.index(s)
    verb = {
        "posted": ("收下这份小委托", "新任务来啦", "收到委托"),
        "invited": ("问问谁正好顺路", "发出一份邀请啦", "已邀请"),
        "offer": ("收到一个顺路方案", "新提议来啦", "收到提议"),
        "shortlist": ("找到比较合适的提议", "挑好想聊的方案啦", "选出候选"),
        "counter": ("再商量一下条件", "再试一个方案吧", "发出回谈"),
        "accepted": ("接单人点头了", "有人愿意带啦", "接单人同意"),
        "confirmed": ("双方都核对好了", "两边都确认啦", "双方确认"),
        "declined": ("这趟不便，留待下次", "这次没合上，下次再约", "已婉拒"),
        "delivered": ("送达消息来了，等你核对", "收到送达消息啦", "报告送达"),
        "settled": ("这一趟已顺利结算", "交接成功，积分到账啦", "积分已结算"),
        "review": ("留下一条评价", "又收到一颗小心意", "已评价"),
        "cancelled": ("这份委托先取消了", "任务取消，下回再约", "已取消"),
        "expired": ("这份委托等过了时间", "等候超时啦", "已超时"),
        "refund": ("积分已经退回", "积分回来啦", "已退回积分"),
        "held": ("先替你保管这笔积分", "积分暂存好啦", "积分已冻结"),
        "dispute": ("这件事还需要人工核对", "先等等，请人来核对", "争议待处理"),
    }
    if typ == "intent":
        if e.get("choice") in ("keep", "original"):
            return ("对方想保留原提议", "对方还是想按原方案走", "坚持原提议")[a]
        if e.get("choice") in ("counter", "accept"):
            return ("对方愿意采用调整方案", "新方案谈拢啦", "愿意采用改动")[a]
        return ("收到对方回信", "对面回复啦", "收到意向")[a]
    return verb[typ][a]


def diary(eventlist, style):
    style = style if style in STYLES else STYLES[0]
    ev = list(filter(bool, (_event(e) for e in eventlist)))
    title_fact = next((e.get("item") for e in ev if e.get("item")), "顺路带饭")
    rows = []
    for e in ev:
        who = _who(e["peer"]) if "peer" in e else ""
        rows.append(
            {
                "type": e["type"],
                "at": e.get("at", ""),
                "who": who,
                "verb": _verb(e, style),
                "terms": _facts(e),
            }
        )
    states = {
        "posted": "寻找搭子",
        "held": "积分已冻结",
        "offer": "正在协商",
        "counter": "正在协商",
        "shortlist": "选出候选",
        "intent": "等本人确认",
        "accepted": "等另一方确认",
        "declined": "本次婉拒",
        "confirmed": "已确认交接",
        "delivered": "等待收货确认",
        "settled": "已结算",
        "review": "已评价",
        "dispute": "待人工核对",
        "refund": "已退回积分",
        "cancelled": "已取消",
        "expired": "已超时",
    }
    last = next((e for e in ev[::-1] if e["type"] in states), {})
    counts = {
        k: len([e for e in ev if e["type"] == k])
        for k in ("offer", "counter", "intent", "review")
    }
    result = next(
        (
            e
            for e in ev[::-1]
            if e["type"]
            in (
                "settled",
                "refund",
                "dispute",
                "cancelled",
                "expired",
                "confirmed",
                "intent",
                "delivered",
                "accepted",
                "declined",
                "counter",
                "offer",
                "posted",
                "held",
            )
        ),
        None,
    )
    tags = [
        ("提议", counts["offer"]),
        ("回谈", counts["counter"]),
        ("回复", counts["intent"]),
    ]
    closing = states.get(last.get("type"), "等待更新")
    final = closing if not result else states[result["type"]]
    terms = _facts(result) if result else ""
    intro = ["我为你记下了这次互助。", "打开今天的互助小记！", "本单记录。"][
        STYLES.index(style)
    ]
    sent = "收到 %d 份提议，回谈 %d 次。" % (counts["offer"], counts["counter"])
    if style == "活泼":
        sent = "一共 %d 份提议，来回商量了 %d 次！" % (
            counts["offer"],
            counts["counter"],
        )
    if style == "利落":
        sent = "%d 份提议，%d 次回谈。" % (counts["offer"], counts["counter"])
    return {
        "style": style,
        "item": title_fact,
        "intro": intro,
        "summary": sent,
        "status": closing,
        "result": final,
        "terms": terms,
        "rows": rows,
        "counts": counts,
        "tags": tags,
    }


def examples():
    base = [
        (
            "温柔",
            "桂花糊米酒",
            [
                ("posted", "12:00", 5),
                ("offer", "11:56", 5),
                ("counter", "11:56", 4),
                ("intent", "11:56", 4),
                ("confirmed", "11:56", 4),
                ("delivered", "11:56", 4),
                ("settled", "11:56", 4),
                ("review", "", None),
            ],
        ),
        (
            "活泼",
            "一份热干面",
            [
                ("posted", "12:30", 5),
                ("offer", "12:28", 3),
                ("offer", "12:15", 5),
                ("shortlist", "12:15", 5),
                ("counter", "12:15", 4),
                ("intent", "12:15", 5),
                ("confirmed", "12:15", 5),
                ("delivered", "12:15", 5),
                ("settled", "12:15", 5),
            ],
        ),
        (
            "利落",
            "一杯冰美式",
            [
                ("posted", "15:20", 6),
                ("offer", "15:15", 6),
                ("counter", "15:18", 5),
                ("intent", "15:18", 5),
                ("accepted", "15:18", 5),
                ("confirmed", "15:18", 5),
            ],
        ),
    ]
    ret = []
    for idx, (style, item, steps) in enumerate(base):
        es = []
        for j, (typ, when, points) in enumerate(steps):
            event = {
                "type": typ,
                "item": item,
                "when": when,
                "points": points,
                "at": ("11:4" if idx == 0 else "12:0" if idx == 1 else "15:0") + str(j),
            }
            if typ in ("offer", "shortlist", "counter", "intent"):
                event["peer"] = (
                    "P05"
                    if idx == 1 and j == 1
                    else ("P10" if idx == 1 else "P02" if idx == 0 else "P07")
                )
            if typ == "intent":
                event["choice"] = "keep" if idx == 1 else "counter"
            if typ in ("settled", "delivered", "review"):
                event["at"] = steps[-2][1]
            es.append(event)
        ret.append(dict(diary(es, style), key="sample-" + str(idx), sample=True))
    return ret


def _diaries(db, actor):
    st = settings(db, actor)["style"]
    rows = db.execute(
        "SELECT oid,payload FROM fd_journal WHERE actor=? AND oid IN (SELECT oid FROM fd_journal WHERE actor=? GROUP BY oid ORDER BY MAX(seq) DESC LIMIT 12) ORDER BY seq",
        (actor, actor),
    ).fetchall()
    by = {}
    for r in rows:
        oid = r[0]
        earlier = by.pop(oid, [])
        earlier.append(json.loads(r[1]))
        by[oid] = earlier
    return [dict(diary(by[k], st), key=k, sample=False) for k in list(by)[::-1]]


def _state(db, actor):
    prefs = settings(db, actor)
    return {
        "settings": prefs,
        "name": _who(actor),
        "zone": ZONES[int(actor[1:]) % len(ZONES)],
        "styles": STYLES,
        "prefs": PREF,
        "limits": _LIMITS,
        "peers": [
            {"id": "P%02d" % i, "name": name}
            for i, name in enumerate(NAMES)
            if "P%02d" % i != actor
        ],
    }


def handle(db, path, data, actor):
    actor = _pid(actor)
    path = path.split("?")[0].rstrip("/")
    route = path[len("/api/persona/") :] if path.startswith("/api/persona/") else ""
    if data is None:
        data = {}
    if not isinstance(data, dict):
        raise ValueError("请检查输入。")
    if route == "state":
        return _state(db, actor)
    if route == "settings":
        _save(db, actor, data)
        return _state(db, actor)
    if route == "probe":
        return _reply(db, actor, data)
    if route == "grant":
        return _grant(db, actor, data)
    if route == "test":
        return _check(settings(db, actor))
    if route == "diary":
        return dict(_state(db, actor), diaries=_diaries(db, actor), samples=examples())
    raise ValueError("没有这项操作。")
