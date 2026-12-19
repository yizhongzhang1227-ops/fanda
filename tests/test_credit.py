import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from test_mobile import BRIEF, C, F, host, join, run_locally
from test_repeat import act, plan
import trust


class TestCredit(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        for m in (patch.object(C, "DB", Path(tmp.name) / "ratings.db"),
                  patch.object(C.llm, "READY", False), patch.object(F, "kick", side_effect=run_locally),
                  patch.object(F, "mobile", {}), patch.object(F, "pair", {})):
            m.start()
            self.addCleanup(m.stop)
        C.setup()

    def start(self):
        host("publish", plan(BRIEF, "rating"))
        token = join("peer")
        self.peer = lambda path="state", body=None: F.portal("/api/"+path, body or {}, token, False)
        act(self.peer, "propose")
        act(host, "lock")
        act(self.peer, "deliver")
        return self.peer()["actor"]

    def test_blind_both_directions_and_reopen(self):
        pid = self.start()
        act(host, "pay")
        act(self.peer, "rate", stars=1, note="有点慢")
        C.setup()
        live = host("credit")["live"]
        self.assertEqual(live["score"]["score"], 70)
        self.assertIsNone(live["history"][0]["received"])
        self.assertEqual(host("trust/credit")["own"]["count"], 0)
        self.assertFalse(host()["order"]["ratings"])
        act(host, "rate", stars=5)
        C.setup()
        final = host("credit")["live"]
        self.assertEqual(final["score"]["score"], 55)
        self.assertEqual(final["history"][0]["received"], 1)
        with C.session() as db:
            self.assertEqual(C.trust.credit(db, pid), 100)
        with self.assertRaises(ValueError):
            self.peer("credit")

    def test_owner_first(self):
        pid = self.start()
        act(host, "pay")
        act(host, "rate", stars=1)
        with C.session() as db:
            self.assertEqual(trust.credit(db, pid), 91)
        self.assertTrue(host("credit")["live"]["history"][0]["submitted"])
        act(self.peer, "rate", stars=4)
        with C.session() as db:
            self.assertEqual(trust.credit(db, pid), 76)

    def test_only_explicit_fault_affects_delivery(self):
        pid = self.start()
        act(host, "dispute")
        with self.assertRaises(ValueError):
            act(host, "resolve_pay", basis="核实接单人未履约")
        act(host, "resolve_refund", basis="核实接单人未履约")
        with C.session() as db:
            self.assertEqual(trust.credit(db, pid), 21)
        self.assertEqual(host("credit")["live"]["score"]["score"], 70)

    def test_neutral_refund(self):
        pid = self.start()
        act(host, "dispute")
        act(host, "resolve_refund", basis="双方协商一致")
        self.assertEqual(host("credit")["live"]["history"], [])
        with C.session() as db:
            self.assertEqual(trust.credit(db, pid), 70)

    def test_replay_only_synthetic(self):
        base = host("credit")
        self.assertEqual(base["sample"]["flagged"], 10)
        for oid, count in [("S211",7), ("S214",7), ("S217",6)]:
            report = host("credit", dict(change=dict(id=oid, stars=4)))
            self.assertEqual(report["sample"]["flagged"], count)
            self.assertEqual(report["live"], base["live"])
        for key, val in [("FD3-X",4),("S211",0),("S211",True),("S999",4)]:
            with self.assertRaises(ValueError):
                host("credit",dict(change=dict(id=key,stars=val)))
        self.assertEqual(host("credit"), base)

    def test_windows_are_inclusive_and_deduplicate(self):
        rows = [dict(oid=str(i), at=sec, payer=str(x), payee=str(y), a=5, b=5, done=1)
                for i,(sec,x,y) in enumerate([(0,0,1),(1,1,0),(604800,0,1)])]
        self.assertEqual(len(trust.flag(rows)), 3)
        rows[-1]["at"] += 1
        self.assertFalse(trust.flag(rows))
        for i in range(5):
            rows.append(dict(oid=str(i+3),at=700000+i,payer="0",payee="1",a=5,b=5,done=1))
        self.assertFalse(any("rush" in v for v in trust.flag(rows).values()))

    def test_helper_private_receipt_and_match_weight(self):
        pid = self.start()
        act(host, "pay")
        act(host, "rate", stars=5)
        self.assertEqual(self.peer()["myCredit"]["count"], 0)
        act(self.peer, "rate", stars=4)
        self.assertNotIn("myCredit", host())
        summary = self.peer()["myCredit"]
        self.assertEqual((summary["score"], summary["count"]), (100, 1))
        self.assertNotIn("history", summary)
        with C.session() as db:
            person = C.person(db, pid)
            self.assertEqual(person["credit"], 100)
            task = C.last(db)["task"]
            self.assertEqual(C.whu.evaluate(person, task)["score"] -
                             C.whu.evaluate(dict(person, credit=0), task)["score"], 20)
