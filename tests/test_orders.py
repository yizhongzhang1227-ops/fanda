"""Local acceptance tests for the order engine. No live database or model service."""

import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "app"))
with tempfile.TemporaryDirectory() as initial:
    with patch.dict(
        os.environ,
        FD3_DATA=initial,
        FANDA_MODEL="",
        FANDA_API_KEY="",
        FANDA_API_URL="",
    ):
        import core as C


class OrderTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        p = patch.object(C, "DB", Path(tmp.name) / "demo.db")
        p.start()
        self.addCleanup(p.stop)
        C.setup()
        self.plan = dict(
            item="加蛋热干面",
            pickup="cafeteria",
            dest="residence",
            now=700,
            deadline=740,
            target=725,
            ideal=4,
            points=6,
            rounds=3,
            timeout=900,
            mode="local",
            pref="尽早送达",
            payOK=True,
            meetOK=True,
            placeOK=True,
        )

    def last(self):
        with C.session(False) as db:
            return C.last(db)

    def balance(self, who="P00"):
        with C.session(False) as db:
            return C.trust.balance(db, who)

    def match(self, o):
        self.assertEqual(o["state"], "talk")
        C.run_job(o["id"], o["run"])
        result = self.last()
        self.assertEqual(result["state"], "options")
        self.assertIn(result["chosen"], result["asked"])
        self.assertTrue(result["deal"])
        return result

    def create(self):
        with C.session() as db:
            o = C.launch(db, self.plan)
        return self.match(o)

    def act(self, o, what, actor="P00", **params):
        with C.session() as db:
            body = dict(oid=o["id"], rev=o["rev"], action=what, confirm=True)
            return C.mutate(db, {**body, **params}, actor, admin=actor == "P00")

    def test_order(self):
        o = self.create()
        self.assertEqual((self.balance(), len(o["pool"])), (94, 3))
        peer = o["chosen"]
        deal = o["deal"]
        for stage, actor, action in (
            ("review", peer, "propose"),
            ("delivery", "P00", "lock"),
        ):
            with self.assertRaises(ValueError):
                self.act(o, action, actor, confirm=False)
            o = self.act(o, action, actor)
            self.assertEqual((o["state"], o["deal"]), (stage, deal))
        C.setup()
        self.assertEqual(self.last(), o)
        stale = self.act(o, "deliver", peer)
        with self.assertRaises(ValueError):
            self.act(stale, "pay", confirm=False)
        o = self.act(stale, "pay")
        with self.assertRaises(ValueError):
            self.act(stale, "pay")
        # Each participant may submit from the version at settlement.
        self.act(o, "rate", stars=5, note="准时")
        with self.assertRaises(ValueError):
            self.act(o, "rate", stars=3, note="重复")
        self.act(o, "rate", peer, stars=4, note="好找")
        C.setup()
        self.assertEqual(self.last()["state"], "done")
        self.assertEqual(self.balance(), 100 - deal["points"])
        self.assertEqual(self.balance(peer), 100 + deal["points"])
        with C.session(False) as db:
            for actor in ("P00", peer):
                diaries = C.persona.handle(db, "/api/persona/diary", {}, actor)
                self.assertEqual(len(diaries["diaries"]), 1)
                rows = diaries["diaries"][0]["rows"]
                self.assertTrue({"confirmed", "settled"} <= {r["type"] for r in rows})
                self.assertFalse(
                    {"offer", "counter", "intent", "shortlist", "declined", "invited"}
                    & {r["type"] for r in rows}
                )

    def test_authorization(self):
        for flag in ("payOK", "placeOK", "meetOK"):
            with self.assertRaises(ValueError), C.session() as db:
                C.launch(db, {**self.plan, flag: False})
        self.assertEqual(self.balance(), 100)
        self.assertIsNone(self.last())
        with C.session() as db:
            o = C.launch(db, self.plan)
        with self.assertRaises(ValueError):
            self.act(o, "manual")
        o = self.match(o)
        peer = o["chosen"]
        other = next(p for p in o["asked"] if p != peer)
        self.assertIsNone(C.public_order(o, other))
        for action in ("pass", "propose"):
            with self.assertRaises(ValueError):
                self.act(o, action, other)
        with self.assertRaises(ValueError):
            self.act(o, "retry")
        with C.session() as db:
            C.persona.handle(db, "/api/persona/settings", {"blocked": [peer]}, "P00")
        with self.assertRaises(ValueError):
            self.act(o, "propose", peer)
        self.act(o, "cancel")
        self.assertEqual(self.balance(), 100)

    def test_invitation_timeout_advances_and_order_timeout_refunds(self):
        o = self.create()
        first = o["chosen"]
        with C.session() as db:
            o["offerExpires"] = C.stamp() - 2
            C.save(db, o)
        with self.assertRaises(ValueError):
            self.act(o, "propose", first)
        with C.session() as db:
            resumed = C.expire(db)
        o = self.match(resumed)
        self.assertNotEqual(o["chosen"], first)
        self.assertIsNone(C.public_order(o, first))
        self.assertEqual(self.balance(), 94)
        with C.session() as db:
            o["expires"] = C.stamp() - 2
            C.save(db, o)
            C.expire(db)
            C.expire(db)
        self.assertEqual(self.last()["state"], "expired")
        self.assertEqual(self.balance(), 100)

    def test_decline_exhausts_each_group_once(self):
        o = self.create()
        initial = set(o["asked"])
        declined = set()
        while o["state"] == "options":
            self.assertLessEqual(len(o["pool"]), 3)
            pid = o["chosen"]
            self.assertNotIn(pid, declined)
            self.assertLess(len(declined), len(C.names) - 1)
            declined.add(pid)
            pending = self.act(o, "pass", pid)
            if pending["state"] == "cancelled":
                break
            o = self.match(pending)
            self.assertIsNone(C.public_order(o, pid))
            self.assertEqual(self.balance(), 94)
            if declined == initial:
                self.assertEqual(o["batch"], 2)
                self.assertFalse(initial & {x["id"] for x in o["pool"]})
        final = self.last()
        self.assertEqual(final["state"], "cancelled")
        self.assertGreater(len(declined), len(initial))
        self.assertEqual(len(final["asked"]), len(declined))
        self.assertEqual(self.balance(), 100)

    def test_restart_pending_job_and_ignore_late_result(self):
        with C.session() as db:
            initial = C.launch(db, self.plan)
        C.setup()
        pending = self.last()
        self.assertEqual(initial["id"], pending["id"])
        self.assertEqual(initial["messages"], pending["messages"])
        result = self.match(pending)
        C.run_job(initial["id"], initial["run"])
        self.assertEqual(self.last(), result)
        self.assertEqual(self.balance(), 94)
        followup = self.act(result, "pass", result["chosen"])
        self.act(followup, "cancel")
        C.run_job(followup["id"], followup["run"])
        self.assertEqual(self.last()["state"], "cancelled")
        self.assertEqual(self.balance(), 100)

    def test_privacy(self):
        with C.session(False) as db:
            checks = C.persona.handle(db, "/api/persona/test", {}, "P00")
            self.assertEqual(checks["total"], 15)
            self.assertEqual(checks["passed"], 15)

    def test_route_and_ten_requests(self):
        self.assertEqual(C.whu.route("cafeteria", "residence")["minutes"], 11)
        with C.session(False) as db:
            people = C.people(db)
            self.assertEqual(len(people), 20)
            result = C.whu.handle("/api/map/test", {}, people)
            self.assertEqual(len(result["cases"]), 10)
            self.assertTrue(result["passTarget"])
            self.assertLessEqual(result["maxGroup"], 3)
            self.assertLessEqual(result["meanRounds"], 3)

    def test_read_only_report(self):
        prior = self.create()
        self.act(prior, "cancel")
        o = self.create()
        out = C.DB.parent / "本机快照"
        before = C.DB.read_bytes()
        cmd = [sys.executable, "-B", str(ROOT / "tools" / "report.py"), "--out", str(out)]
        subprocess.run(cmd + ["--db", str(C.DB)], check=True, capture_output=True)
        self.assertEqual(C.DB.read_bytes(), before)
        order = (out / "api.html").read_text(encoding="utf-8")
        ledger = (out / "ledger.html").read_text(encoding="utf-8")
        for page in (order, ledger):
            self.assertIn(o["id"], page)
            self.assertNotIn(prior["id"], page)
            self.assertNotIn("200 OK", page)
        self.assertIn("用户接口不下发助手协商过程", order)
        self.assertIn("options", order)
        self.assertIn("COUNTER", order)
        self.assertIn("held", ledger)
        self.assertIn("平衡", ledger)
        missing = C.DB.parent / "missing.sqlite3"
        failed = subprocess.run(cmd + ["--db", str(missing)], capture_output=True)
        self.assertNotEqual(failed.returncode, 0)
        self.assertFalse(missing.exists())


if __name__ == "__main__":
    unittest.main()
