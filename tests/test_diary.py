"""Generate the three shipped examples by running the real, offline order engine."""

import json
import unittest
from unittest.mock import patch
import test_orders as orders
import diary

C = orders.C
PATH = "/api/persona/diary"
SAMPLES = orders.ROOT / "app/diary_samples.json"


def flow(test, i):
    with C.session() as db:
        C.persona.handle(db, "/api/persona/settings", {"style": diary.STYLES[i]}, "P00")
    test.plan.update(
        item=["加蛋热干面", "番茄牛肉粉", "桂花米糕"][i],
        target=725 + i * 4,
        pickup="lake" if i == 0 else "cafeteria",
        pref="尽早送达" if i == 0 else "按时送达",
    )
    o = test.create()
    if i == 1:
        o = test.match(test.act(o, "pass", o["chosen"]))
    peer = o["chosen"]
    o = test.act(o, "propose", peer)
    o = test.act(o, "lock")
    o = test.act(o, "deliver", peer)
    if i == 2:
        o = test.act(o, "dispute", reason="餐品不符")
        return test.act(o, "resolve_refund")
    return test.act(o, "pay")


def examples():
    items = []
    for i in range(3):
        t = orders.OrderTest()
        t.setUp()
        try:
            with patch.object(C, "nowtime", return_value="11:40:00") as clock:
                import itertools

                ticks = itertools.count(0, 1)
                clock.side_effect = lambda: (
                    "11:%02d:%02d" % divmod(40 * 60 + next(ticks) * 25, 60)
                )
                s = diary.snapshot(flow(t, i))
                s["date"] = "演示时钟"
                items.append(s)
        finally:
            t.doCleanups()
    return items


class DiaryTest(unittest.TestCase):
    def setUp(self):
        self.t = orders.OrderTest()
        self.t.setUp()
        self.addCleanup(self.t.doCleanups)

    def get(self, **d):
        with C.session(False) as db:
            return C.persona.handle(db, PATH, dict(book=True, **d), "P00")

    def test_examples_reproducible_and_isolated(self):
        self.assertEqual(json.loads(SAMPLES.read_text()), examples())
        self.assertFalse(self.get()["diaries"])
        self.assertEqual(len(self.get()["samples"]), 3)
        for d in self.get()["samples"]:
            for e in d["steps"]:
                self.assertRegex(e["at"], r"^11:[0-5]\d:[0-5]\d$")
        self.assertEqual(self.t.balance(), 100)

    def test_order_facts_and_voices(self):
        for i in range(3):
            self.t.setUp()
            o = flow(self.t, i)
            d = self.get()["diaries"][0]
            self.assertEqual(d["style"], diary.STYLES[i])
            self.assertEqual(d["switches"], int(i == 1))
            self.assertEqual(
                d["turns"], sum(m["type"] == "COUNTER" for m in o["messages"])
            )
            for e in d["steps"]:
                m = o["messages"][e["no"] - 1]
                self.assertEqual(m["type"], e["code"])
                self.assertEqual(m["time"], e["at"])
                for field in ("when", "points", "returned"):
                    if field in e:
                        self.assertEqual(e[field], m["data"][field])
                if e["talk"]:
                    self.assertEqual(m["data"]["say"], e["text"])
                    if e["code"] != "INTENT":
                        self.assertEqual(m["voice"], diary.STYLES[i])
            self.assertEqual(d["steps"][-1]["code"], "CANCEL" if i == 2 else "SETTLED")
            if i == 2:
                self.assertNotIn("结清", d["story"])
                self.assertIn("退回", d["story"])

    def test_switch_does_not_rewrite_order(self):
        flow(self.t, 0)
        orig = self.get()["diaries"][0]
        with C.session() as db:
            C.persona.handle(db, "/api/persona/settings", {"style": "利落"}, "P00")
        C.setup()
        self.assertEqual(self.get()["diaries"][0], orig)
        versions = [self.get(style=s)["diaries"][0] for s in diary.STYLES]
        self.assertEqual(len({d["story"] for d in versions}), 3)
        for d in versions:
            self.assertEqual(
                [e["fact"] for e in d["steps"]], [e["fact"] for e in orig["steps"]]
            )
        self.assertEqual(self.get()["style"], "利落")

    def test_before_consent_and_withdrawal(self):
        o = self.t.create()
        d = self.get()["diaries"][0]
        self.assertIn("等待对方", d["status"])
        self.assertNotIn("双方确认", d["story"])
        self.t.act(o, "cancel")
        self.assertIn("退回", self.get()["diaries"][0]["story"])

    def test_conversation_and_serial_orders(self):
        first = flow(self.t, 0)
        second = flow(self.t, 1)
        C.setup()
        d2, d1 = self.get()["diaries"]
        self.assertEqual([d2["key"], d1["key"]], [second["id"], first["id"]])
        self.assertEqual([d2["style"], d1["style"]], ["活泼", "温柔"])
        self.assertEqual(
            [r["phrasing"] for r in d1["steps"] if r["code"] == "COUNTER"],
            ["COUNTER", "repeat"],
        )
        self.assertIn("从 4 积分谈到了 3 积分", d1["story"])
        self.assertEqual(d2["switches"], 1)

    def test_invitation_timeout_not_order_expiry(self):
        o = self.t.create()
        with (
            patch.object(C, "stamp", return_value=o["offerExpires"] + 1),
            C.session() as db,
        ):
            C.expire(db)
        d = self.get()["diaries"][0]
        self.assertEqual(d["switches"], 1)
        self.assertEqual(d["state"], "talk")
        self.assertNotIn("退回", d["story"])

    def test_no_receipt_on_referee_award(self):
        o = self.t.create()
        peer = o["chosen"]
        o = self.t.act(o, "propose", peer)
        o = self.t.act(o, "lock")
        o = self.t.act(o, "dispute")
        self.assertEqual(self.get()["diaries"][0]["state"], "dispute")
        self.t.act(o, "resolve_pay")
        d = self.get()["diaries"][0]
        self.assertIn("复核裁定放款", d["story"])
        self.assertNotIn("RECEIPT", [e["code"] for e in d["steps"]])

    def test_expiry(self):
        o = self.t.create()
        with patch.object(C, "stamp", return_value=o["expires"] + 1), C.session() as db:
            C.expire(db)
        self.assertEqual(self.get()["diaries"][0]["status"], "超时退回")

    def test_only_owner_and_no_free_text(self):
        o = flow(self.t, 1)
        with C.session() as db:
            for m in o["messages"]:
                m["data"]["say"] = "测试隐私"
            C.save(db, o)
            self.assertFalse(
                C.persona.handle(db, PATH, {"book": True}, o["chosen"])["samples"]
            )
        s = json.dumps(self.get(), ensure_ascii=False)
        for bit in [
            "测试隐私",
            "P00",
            "minPoints",
            "willing",
            "fromName",
            "replyTo",
            "FD-A2A",
            "rejected",
            "pool",
        ]:
            self.assertNotIn(bit, s)


if __name__ == "__main__":
    SAMPLES.write_text(
        json.dumps(examples(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
