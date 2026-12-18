"""Independent repeatable acceptance checks. No real people, money, gateway, or disk database."""

import sqlite3
import sys
import unittest
from fractions import Fraction
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "app"))
import trust as t


class TestTrust(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.execute("BEGIN IMMEDIATE")
        t.init(self.db)
        self.actor = "P00"
        self.peer = "P01"
        self.oid = "FD3-O1"
        self.lab = lambda **d: t.handle(self.db, "/api/trust/lab", d, self.actor)

    def tearDown(self):
        self.assertTrue(self.db.in_transaction, "module must not commit")
        self.db.rollback()
        self.assertEqual(
            self.db.execute(
                "SELECT count(*) FROM sqlite_master WHERE name LIKE 'tr_%'"
            ).fetchone()[0],
            0,
        )
        self.db.close()

    def audit(self):
        for row in self.db.execute("select pid,avail,locked from tr_wallet"):
            pid, av, locked = row
            self.assertEqual(
                locked,
                self.db.execute(
                    "select coalesce(sum(cap),0) from tr_deal where payer=? and status in ('held','accepted','dispute')",
                    (pid,),
                ).fetchone()[0],
            )
            before = 0 if pid.endswith("-R") else 100
            la = 0
            for da, dl, aa, al in self.db.execute(
                "select delta_a,delta_l,after_a,after_l from tr_ledger where who=? order by id",
                (pid,),
            ):
                before += da
                la += dl
                self.assertEqual((before, la), (aa, al))
            self.assertEqual((before, la), (av, locked))
        self.assertFalse(
            self.db.execute(
                "select oid from tr_ledger group by oid having sum(delta_l+delta_a)<>0"
            ).fetchall()
        )

    def test_release(self):
        db = self.db
        oid = self.oid
        t.hold(db, oid, self.actor, 8)
        t.hold(db, oid, self.actor, 8)
        self.assertEqual(t.balance(db, self.actor), 92)
        with self.assertRaises(ValueError):
            t.release(db, oid, self.actor)
        with self.assertRaises(ValueError):
            t.release(db, oid, self.peer, 9)
        t.release(db, oid, self.peer, 5)
        t.release(db, oid, self.peer, 5)
        self.assertEqual([t.balance(db, k) for k in [self.actor, self.peer]], [95, 105])
        with self.assertRaises(ValueError):
            t.refund(db, oid)
        with self.assertRaises(ValueError):
            t.release(db, oid, self.peer, 4)
        self.assertEqual(db.execute("select count(*) from tr_ledger").fetchone()[0], 4)
        self.audit()

    def test_dispute(self):
        db = self.db
        for i in (0, 1):
            oid = "FD3-D" + str(i)
            t.hold(db, oid, self.actor, 8)
            t.dispute(db, oid)
            t.dispute(db, oid)
            self.assertEqual(t.balance(db, self.actor), 92)
            if not i:
                t.refund(db, oid)
                t.refund(db, oid)
                with self.assertRaises(ValueError):
                    t.release(db, oid, self.peer)
            else:
                t.release(db, oid, self.peer)
            self.audit()
        self.assertEqual(t.balance(db, self.peer), 108)

    def test_limits(self):
        db = self.db
        for x in (0, False, 1.0, 51, -2, "2"):
            with self.assertRaises(ValueError):
                t.hold(db, self.oid, self.actor, x)
        self.assertEqual(
            t.handle(db, "/api/trust/escrow", {}, self.actor)["main"]["onecap"], 50
        )
        t.handle(db, "/api/trust/limits", {"onecap": 9, "daycap": 12}, self.actor)
        with self.assertRaises(ValueError):
            t.hold(db, self.oid, self.actor, 10)
        t.hold(db, "FD3-A", self.actor, 9)
        with self.assertRaises(ValueError):
            t.hold(db, "FD3-B", self.actor, 4)
        t.release(db, "FD3-A", self.peer, 7)
        t.hold(db, "FD3-B", self.actor, 5)
        t.refund(db, "FD3-B")
        self.assertEqual(
            t.handle(db, "/api/trust/escrow", {}, self.actor)["main"]["today"], 7
        )
        t.init(db)
        self.assertEqual(t.balance(db, self.actor), 93)
        self.audit()

    def test_daily_reset_and_no_negative(self):
        t.handle(self.db, "/api/trust/limits", dict(onecap=50, daycap=80), self.actor)
        with patch("trust._now", return_value=t._start() - 10):
            t.hold(self.db, "FD3-T1", self.actor, 50)
        t.hold(self.db, "FD3-T2", self.actor, 50)
        with self.assertRaises(ValueError):
            t.hold(self.db, "FD3-T3", self.actor, 1)
        self.audit()

    def test_review(self):
        db = self.db
        self.assertEqual(t.credit(db, self.actor), 70)
        t.hold(db, self.oid, self.actor, 5)
        with self.assertRaises(ValueError):
            t.rate(db, self.oid, self.actor, self.peer, 5)
        t.release(db, self.oid, self.peer, 5)
        t.rate(db, self.oid, self.actor, self.peer, 5, "准时")
        t.rate(db, self.oid, self.actor, self.peer, 5, "准时")
        t.rate(db, self.oid, self.peer, self.actor, 4)
        for args in [
            ("P03", self.actor, 4),
            (self.actor, self.peer, 1),
            (self.actor, self.peer, 0),
            (self.actor, self.peer, True),
        ]:
            with self.assertRaises(ValueError):
                t.rate(db, self.oid, *args)
        self.assertEqual(t.credit(db, self.peer), 100)
        self.assertEqual(t.credit(db, self.actor), 73)
        t.hold(db, "FD3-F", self.actor, 5)
        t.dispute(db, "FD3-F")
        t.refund(db, "FD3-F", self.peer)
        self.assertEqual(t.credit(db, self.peer), 65)
        self.audit()

    def test_main_antiabuse(self):
        for i in range(3):
            oid = "FD3-X" + str(i)
            t.hold(self.db, oid, self.actor, 5)
            t.release(self.db, oid, self.peer)
            t.rate(self.db, oid, self.actor, self.peer, 5)
            t.rate(self.db, oid, self.peer, self.actor, 5)
        self.assertEqual(t.credit(self.db, self.peer), 70)
        self.assertEqual(t.credit(self.db, self.actor), 70)
        self.assertEqual(
            t.handle(self.db, "/api/trust/credit", {}, self.actor)["own"]["skip"], 3
        )
        self.audit()

    def test_samples(self):
        db = self.db
        t.init(db)
        data = t.handle(db, "/api/trust/credit", {}, self.actor)
        rows = data["records"]
        self.assertEqual(len(rows), 220)
        risk = {
            f: {r["oid"] for r in rows if f in r["flags"]}
            for f in ("pair", "rush", "ring")
        }
        self.assertEqual(
            risk,
            dict(
                pair={"S211", "S212", "S213"},
                ring={"S214", "S215", "S216"},
                rush={"S217", "S218", "S219", "S220"},
            ),
        )
        for who in t.IDS:
            completed = [
                r["done"] for r in rows if not r["flags"] and r["payee"] == who
            ]
            votes = [
                r["a"] if r["payee"] == who else r["b"]
                for r in rows
                if not r["flags"] and r["done"] and who in (r["payer"], r["payee"])
            ]
            expected = int(
                Fraction(70 * sum(completed), len(completed))
                + Fraction(6 * sum(votes), len(votes))
                + Fraction(1, 2)
            )
            self.assertEqual(data["scores"][who]["score"], expected)
        self.assertEqual(data["scores"]["P00"]["score"], 90)
        altered = rows[-10:]
        for i, r in enumerate(altered):
            r["at"] = i * 700000
        self.assertFalse(t.flag(altered))

    def test_lab(self):
        self.lab(action="limits", onecap=10, daycap=15)
        with self.assertRaises(ValueError):
            self.lab(action="hold", cap=11, points=4)
        row = self.lab(action="hold", cap=8, points=6)["examples"][0]
        oid = row["oid"]
        with self.assertRaises(ValueError):
            t.refund(self.db, oid)
        with patch("trust._now", return_value=row["created"] + 61):
            c = self.lab(action="expire", oid=oid)
            self.assertEqual(c["lab"]["avail"], 100)
            self.assertEqual(c["examples"][0]["status"], "refunded")
        for action in ("timeout", "refund", "award", "confirm"):
            row = self.lab(action="hold", cap=8, points=4)["examples"][0]
            oid = row["oid"]
            if action != "timeout":
                self.lab(action="accept", oid=oid)
            if action in ("refund", "award"):
                self.lab(action="dispute", oid=oid)
            c = self.lab(action=action, oid=oid)
            self.assertEqual(c["sum"], 100)
            self.assertEqual(c["main"]["avail"], 100)
            self.audit()
        self.assertEqual(c["peer"], 8)
        self.assertEqual(c["lab"]["today"], 8)
        self.assertEqual(c["lab"]["remaining"], 7)
        t.init(self.db)
        self.assertEqual(
            t.handle(self.db, "/api/trust/escrow", {}, self.actor)["lab"]["avail"], 92
        )

    def test_review_isolation(self):
        vote = lambda who, score: t.handle(
            self.db,
            "/api/trust/review",
            dict(who=who, stars=score, note="收到"),
            self.actor,
        )
        vote("P00", 4)
        v = vote("P10", 5)
        self.assertEqual(len(v["trial"]), 2)
        self.assertEqual(t.credit(self.db, self.actor), 70)
        with self.assertRaises(ValueError):
            vote("P00", 5)
        self.assertFalse(vote("reset", 4)["trial"])


if __name__ == "__main__":
    unittest.main()
