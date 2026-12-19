import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from test_repeat import act, plan
from test_mobile import BRIEF, C, F, host, join, run_locally


class SettlementTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        for m in (patch.object(C, "DB", Path(tmp.name) / "check.db"),
                  patch.object(C.llm, "READY", False), patch.object(F, "kick", side_effect=run_locally),
                  patch.object(F, "mobile", {}), patch.object(F, "pair", {})):
            m.start()
            self.addCleanup(m.stop)
        C.setup()

    def check(self, status):
        report = host("settlement")
        self.assertEqual(report["issues"], [])
        row = report["orders"][0]
        self.assertEqual(row["status"], status)
        self.assertEqual(row["cap"], row["held"] + row["returned"] + row["paid"])
        return row

    def start(self):
        host("publish", plan(BRIEF, "case"))
        self.check("held")
        token = join("peer")
        def peer(path="state", body=None):
            return F.portal("/api/" + path, body or {}, token, False)
        with self.assertRaises(ValueError):
            peer("settlement")
        act(peer, "propose")
        act(host, "lock")
        act(peer, "deliver")
        return peer

    def test_pay_retry_and_tamper(self):
        self.start()
        o = host()["order"]
        act(host, "pay")
        with self.assertRaises(ValueError):
            act(host, "pay", o)
        C.setup()
        row = self.check("paid")
        self.assertEqual([s["step"] for s in row["steps"]][-3:], ["报告送达","确认收餐","完成结算"])
        self.assertEqual(row["paid"], o["deal"]["points"])
        self.assertIsNone(row["events"][-1]["after_a"])
        with C.session() as db:
            db.execute("UPDATE tr_ledger SET after_a=999 WHERE id=1")
        self.assertTrue(host("settlement")["issues"])

    def test_dispute_refund(self):
        peer = self.start()
        act(peer, "dispute", reason="送达待核实")
        C.setup()
        self.assertEqual(self.check("dispute")["case"]["reason"], "送达待核实")
        with self.assertRaises(ValueError):
            act(host, "pay")
        act(host, "resolve_refund", basis="双方确认未交付")
        self.assertEqual(self.check("refunded")["case"]["outcome"], "退款")

    def test_dispute_pay(self):
        self.start()
        act(host, "dispute", reason="餐品不符")
        with self.assertRaises(ValueError):
            act(host, "resolve_pay", basis="双方确认未交付")
        act(host, "resolve_pay", basis="双方协商一致")
        self.assertEqual(self.check("paid")["case"]["outcome"], "放款")

    def test_expiry_without_browser(self):
        host("publish", dict(plan(BRIEF, "ttl"), waitSeconds=30))
        row = self.check("held")
        self.assertEqual(row["expires"] - row["created"], 30)
        with patch("time.time", return_value=row["expires"]+1):
            C.setup()
            C.setup()
            self.assertEqual(len(self.check("refunded")["events"]), 2)

    def test_lab_expiry_after_restart(self):
        lab = host("trust/lab", dict(action="hold", cap=8, points=5))
        with patch("time.time", return_value=lab["examples"][0]["created"]+61):
            C.setup()
            C.setup()
            self.assertEqual(host("trust/escrow")["lab"]["avail"], 100)
            self.assertEqual(host("settlement")["orders"], [])

    def test_limits_stop_publish(self):
        p = plan(BRIEF, "limits")
        for a,b in ((1,100),(50,1)):
            host("trust/limits",dict(onecap=a, daycap=b))
            with self.assertRaises(ValueError):
                host("publish", p)
        self.assertEqual(host("settlement")["orders"], [])
