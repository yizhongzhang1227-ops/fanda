"""Offline acceptance tests. Use a fresh data directory and no model service."""

import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "app"))
with (
    tempfile.TemporaryDirectory() as initial,
    patch.dict(
        os.environ,
        {
            "FD3_DATA": initial,
            "FANDA_MODEL": "",
            "FANDA_API_KEY": "",
            "FANDA_API_URL": "",
        },
    ),
):
    import core as C
    import fanda as F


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

    def state(self):
        with C.session(False) as db:
            return F.view(db)

    def create(self):
        with C.session() as db:
            o = C.launch(db, self.plan)
        C.run_job(o["id"], o["run"])
        return self.state()["order"]

    def act(self, o, what, actor="P00", **params):
        with C.session() as db:
            return C.mutate(
                db,
                dict(oid=o["id"], rev=o["rev"], action=what, confirm=True, **params),
                actor,
                admin=actor == "P00",
            )

    def test_order(self):
        o = self.create()
        self.assertEqual((self.state()["available"], len(o["pool"])), (94, 3))
        peer = o["chosen"]
        v = o["offers"][peer]
        o = self.act(
            o, "propose", peer, points=v["points"], at=C.llm.minutes(v["when"])
        )
        o = self.act(o, "lock")
        o = self.act(o, "deliver", peer)
        stale = o
        o = self.act(o, "pay")
        with self.assertRaises(ValueError):
            self.act(stale, "pay")
        o = self.act(o, "rate", stars=5, note="准时")
        o = self.act(o, "rate", peer, stars=4, note="好找")
        C.setup()
        self.assertEqual(
            (self.state()["order"]["state"], self.state()["available"]),
            ("done", 100 - v["points"]),
        )
        with C.session(False) as db:
            self.assertEqual(C.trust.balance(db, peer), 100 + v["points"])
            self.assertEqual(
                len(C.persona.handle(db, "/api/persona/diary", {}, "P00")["diaries"]), 1
            )

    def test_authorization(self):
        for flag in ("payOK", "placeOK", "meetOK"):
            with self.assertRaises(ValueError), C.session() as db:
                C.launch(db, {**self.plan, flag: False})
        self.assertEqual(self.state()["available"], 100)

    def test_timeout(self):
        o = self.create()
        with C.session() as db:
            o["expires"] = C.stamp() - 2
            C.save(db, o)
            C.expire(db)
        self.assertEqual(self.state()["order"]["state"], "expired")
        self.assertEqual(self.state()["available"], 100)

    def test_decline(self):
        o = self.create()
        first = o["asked"][:]
        for pid in first:
            o = self.act(o, "pass", pid)
        self.assertEqual(o["batch"], 2)
        self.assertLessEqual(len(o["pool"]), 3)
        self.assertFalse(set(first) & {x["id"] for x in o["pool"]})

    def test_privacy(self):
        with C.session(False) as db:
            checks = C.persona.handle(db, "/api/persona/test", {}, "P00")
            self.assertEqual(checks["total"], 15)
            self.assertEqual(checks["passed"], 15)

    def test_route_and_ten_requests(self):
        self.assertEqual(C.whu.route("cafeteria", "residence")["minutes"], 11)
        with C.session(False) as db:
            r = C.whu.handle("/api/map/test", {}, C.people(db))
            self.assertTrue(r["passTarget"])
            self.assertLessEqual(r["maxGroup"], 3)
