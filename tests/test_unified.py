"""Six modules, one real SQLite transaction path. No live services or private fixtures."""

import json
import os
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier
from unittest.mock import patch

with patch.dict(os.environ, JIEXIAN_OFFLINE="1"):
    from test_mobile import C, F, BRIEF, join, host, run_locally
    from test_repeat import act, plan

import boundary


class SuiteFlow(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        for item in (
            patch.object(C, "DB", Path(temp.name) / "suite.sqlite3"),
            patch.object(C.llm, "READY", False),
            patch.object(boundary.model, "MODEL", ""),
            patch.object(boundary, "history", {}),
            patch.object(F, "kick", side_effect=run_locally),
            patch.object(F, "mobile", {}),
            patch.object(F, "pair", {}),
        ):
            item.start()
            self.addCleanup(item.stop)
        C.setup()
        self.mobile = join()

    def owner(self, path="state", body=None):
        return F.portal("/api/" + path, body or {}, "", False, self.mobile)

    def pair(self):
        key = join("peer")

        def send(path="state", body=None):
            return F.portal("/api/" + path, body or {}, key, False)

        return send

    def begin(self):
        self.owner("persona/settings", {"style": "利落"})
        self.owner("boundary/settings", {"fields": {"shareBlock": True}})
        draft = plan(BRIEF, "request-A")
        self.oid = self.owner("publish", draft)["order"]["id"]
        self.assertEqual(host("publish", draft)["order"]["id"], self.oid)
        return self.pair()

    def consent(self, peer):
        self.assertTrue(peer("boundary/zone", {"oid": self.oid})["waiting"])
        prompt = self.owner("boundary/state")["pending"][0]
        self.assertEqual((prompt["oid"], prompt["peer"]), (self.oid, peer()["actor"]))
        return dict(oid=self.oid, nonce=prompt["nonce"], allow=True)

    def accept(self, peer):
        act(peer, "propose")
        act(self.owner, "lock")

    def diary(self):
        return self.owner("persona/diary", {"book": True})["diaries"][0]

    def statement(self, status):
        data = host("settlement")
        self.assertEqual(data["issues"], [])
        self.assertEqual(len(data["orders"]), 1)
        row = data["orders"][0]
        self.assertEqual(row["oid"], self.oid)
        self.assertEqual(row["status"], status)
        self.assertTrue(row["ok"])
        self.assertEqual(sum(x["delta_a"] + x["delta_l"] for x in row["events"]), 0)
        self.assertEqual(data["wallet"]["locked"], row["held"])
        self.assertEqual(data["wallet"]["avail"], 100 - row["paid"] - row["held"])
        return row

    def race(self, *actions):
        """Release all clients at the same revision, capturing only expected rejections."""
        gate = Barrier(len(actions))

        def run(task):
            gate.wait(timeout=5)
            try:
                return task()
            except ValueError:
                return None

        with ThreadPoolExecutor(max_workers=len(actions)) as executor:
            return list(executor.map(run, actions))

    def test_simultaneous_quotes_and_stable_order(self):
        from threading import get_ident, Lock

        entry = Barrier(3, timeout=3)
        seen = set()
        mutex = Lock()
        original = C.bargain.Actor.propose

        def capture(actor, t):
            with mutex:
                seen.add(get_ident())
            entry.wait()
            return original(actor, t)

        with patch.object(C.bargain.Actor, "propose", capture):
            self.begin()
        self.assertEqual(len(seen), 3)
        with C.session(False) as db:
            m = C.last(db)["messages"]
        self.assertEqual(
            [e["from"] for e in m if e["type"] == "OFFER"],
            [e["to"] for e in m if e["type"] == "INVITE"],
        )

    def test_trace_and_overview_scope(self):
        peer = self.begin()
        for path in ("trace", "overview"):
            with self.assertRaises(ValueError):
                peer(path, {"oid": self.oid})
        self.assertTrue(all(self.owner("trace", {"oid": self.oid})["checks"].values()))
        board = self.owner("overview")
        self.assertEqual(board["total"], 1)
        self.assertEqual(board["orders"][0]["oid"], self.oid)
        for secret in (
            "minPoints",
            "fd_profile",
            "messages",
            "freeStart",
            "willing",
            "request-A",
        ):
            self.assertNotIn(secret, json.dumps(board))
        with C.session() as db:
            db.execute("DELETE FROM fd_boundary WHERE rule='consent'")
        self.assertFalse(host("trace", {"oid": self.oid})["checks"]["授权记录"])

    def test_repair_invalidates_previous_disclosure(self):
        peer = self.begin()
        self.owner("boundary/resolve", self.consent(peer))
        host("revoke")
        replacement = self.pair()
        self.assertEqual(
            replacement("boundary/poll", {"oid": self.oid})["status"], "none"
        )

    def test_block_before_lock_reassigns(self):
        peer = self.begin()
        act(peer, "propose")
        pid = peer()["actor"]
        self.owner("persona/settings", {"blocked": [pid]})
        with self.assertRaises(ValueError):
            peer()
        self.assertNotEqual(self.pair()()["actor"], pid)
        self.assertEqual(host("dispatch/live")["items"][0]["winner"], None)
        self.assertIn("REASSIGN", [r["code"] for r in self.diary()["steps"]])
        self.assertEqual(len(self.statement("held")["events"]), 1)

    def test_block_after_lock_preserves_fulfilment(self):
        peer = self.begin()
        self.accept(peer)
        self.owner("boundary/settings", {"fields": {"blocked": [peer()["actor"]]}})
        self.assertIn(
            "暂不接收", peer("boundary/ask", {"oid": self.oid, "text": "你好"})["reply"]
        )
        act(peer, "deliver")
        act(host, "pay")
        self.statement("paid")

    def test_key_conflict_rejected_after_restart(self):
        for key in ["", "a" * 51, False, ["123"]]:
            with self.assertRaises(ValueError):
                host("publish", plan(BRIEF, key))
        req = plan(BRIEF, "x1")
        oid = host("publish", req)["order"]["id"]
        act(host, "cancel")
        C.setup()
        with self.assertRaises(ValueError):
            host("publish", plan("帮我带一份米饭", "x1"))
        self.assertEqual(host("publish", req)["replayedOrder"], oid)
        self.assertEqual(len(host("history")["orders"]), 1)

    def test_late_draft_does_not_resurrect(self):
        self.begin()
        stale = dict(stamp=C.stamp() * 1000 + 27, value={"brief": "旧草稿"})
        host(
            "draft",
            dict(stale, baseOrder=self.oid, next=True, value={"brief": "下一单"}),
        )
        act(host, "cancel")
        self.assertTrue(host("draft", dict(stale, stamp=stale["stamp"] + 1))["stale"])
        C.setup()
        self.assertEqual(host()["draft"]["value"]["brief"], "下一单")

    def test_one_order_all_six_modules(self):
        first = self.begin()
        self.assertEqual(len(self.statement("held")["events"]), 1)
        old = self.consent(first)
        act(first, "pass")
        self.assertFalse(self.owner("boundary/state")["pending"])
        with self.assertRaises(ValueError):
            self.owner("boundary/resolve", old)
        peer = self.pair()
        with self.assertRaises(ValueError):
            first("boundary/poll", {"oid": self.oid})
        pid = peer()["actor"]
        answer = self.consent(peer)
        self.owner("boundary/resolve", answer)
        self.assertIn("桂园生活区", peer("boundary/poll", {"oid": self.oid})["reply"])
        self.assertEqual(peer("boundary/poll", {"oid": self.oid})["status"], "none")
        self.accept(peer)
        act(peer, "deliver")
        act(self.owner, "pay")
        trace = host("dispatch/live")["items"][0]
        self.assertEqual((trace["oid"], trace["winner"]), (self.oid, C.names[pid]))
        self.assertIn("已婉拒", [p["status"] for p in trace["groups"][0]["people"]])
        amount = self.statement("paid")["paid"]
        act(peer, "rate", stars=3, note="演示评语")
        C.setup()
        # The owner cannot infer the private first review from the diary either.
        self.assertIsNone(self.owner("credit")["live"]["history"][0]["received"])
        self.assertNotIn("REVIEW", [r["code"] for r in self.diary()["steps"]])
        act(self.owner, "rate", stars=5)
        C.setup()
        self.assertEqual(self.owner("detail", dict(oid=self.oid))["state"], "done")
        self.assertEqual(self.owner("credit")["live"]["history"][0]["received"], 3)
        self.assertEqual(peer()["myCredit"]["score"], 100)
        with C.session(False) as db:
            self.assertEqual(C.person(db, pid)["credit"], 100)
            self.assertEqual(C.trust.balance(db, pid), 100 + amount)
            self.assertEqual(db.execute("PRAGMA integrity_check").fetchone()[0], "ok")
        self.assertEqual(host("dispatch/live")["items"][0]["groups"], trace["groups"])
        self.assertEqual(
            [
                r["rule"]
                for r in self.owner("boundary/state")["logs"]
                if r["scope"] == "order" and r["decision"] == "订单"
            ][::-1],
            ["consent", "lock", "pay"],
        )
        diary = self.diary()
        self.assertEqual(
            (diary["key"], diary["switches"], diary["style"]), (self.oid, 1, "利落")
        )
        self.assertEqual(
            [e["code"] for e in diary["steps"]][-4:],
            ["DROPOFF", "RECEIPT", "SETTLED", "REVIEW"],
        )
        self.assertEqual(diary["steps"][-2]["points"], amount)
        for private in [
            "桂园生活区",
            answer["nonce"],
            "演示评语",
            "minPoints",
            "blocked",
        ]:
            self.assertNotIn(private, json.dumps(diary, ensure_ascii=False))

    def test_concurrent_redemption_discloses_zone_once(self):
        peer = self.begin()
        self.owner("boundary/resolve", self.consent(peer))
        poll = lambda: peer("boundary/poll", dict(oid=self.oid))
        replies = self.race(poll, poll, poll, poll)
        self.assertEqual(
            sorted(x["status"] for x in replies), ["done", "none", "none", "none"]
        )
        self.assertEqual(sum("桂园生活区" in x.get("reply", "") for x in replies), 1)
        self.assertEqual(self.diary()["state"], "options")
        self.assertEqual(len(self.statement("held")["events"]), 1)

    def test_concurrent_receipts_single_release(self):
        peer = self.begin()
        self.accept(peer)
        receipt = act(peer, "deliver")["order"]
        replies = self.race(
            lambda: act(host, "pay", receipt), lambda: act(self.owner, "pay", receipt)
        )
        self.assertEqual(sum(x is not None for x in replies), 1)
        events = [e["event"] for e in self.statement("paid")["events"]]
        self.assertEqual(events.count("收到积分"), 1)
        self.assertEqual(events.count("解冻放款"), 1)
        self.assertEqual([x["code"] for x in self.diary()["steps"]].count("SETTLED"), 1)
        self.assertEqual(len(self.owner("credit")["live"]["history"]), 1)

    def test_concurrent_publish_freezes_only_once(self):
        draft = plan(BRIEF, "same-request")
        replies = self.race(
            lambda: host("publish", draft), lambda: self.owner("publish", draft)
        )
        ids = {x["order"]["id"] for x in replies}
        self.assertEqual(len(ids), 1)
        self.oid = ids.pop()
        self.assertEqual(len(self.statement("held")["events"]), 1)
        self.assertEqual(len(host("dispatch/live")["items"]), 1)
        self.assertEqual(len(self.owner("persona/diary", {"book": True})["diaries"]), 1)
        self.assertEqual(len(self.owner("boundary/state")["logs"]), 1)

    def test_failed_commit_rolls_back_all_views(self):
        peer = self.begin()
        self.accept(peer)
        act(peer, "deliver")
        before = self.statement("held")
        previous = self.diary()
        logs = self.owner("boundary/state")["logs"]
        # Inject a disk failure AFTER the ledger transfer but BEFORE order persistence.
        with patch.object(C, "save", side_effect=OSError("simulated failure")):
            with self.assertRaises(OSError):
                act(self.owner, "pay")
        C.setup()
        self.assertEqual(self.statement("held"), before)
        self.assertEqual(self.diary(), previous)
        self.assertEqual(self.owner("boundary/state")["logs"], logs)
        self.assertFalse(self.owner("credit")["live"]["history"])
        act(self.owner, "pay")
        self.statement("paid")

    def test_dispatch_entry_obeys_all_consents_and_caps(self):
        draft = dict(
            case=dict(host("dispatch/examples")["cases"][0], points=6),
            request="dispatch-A",
            payOK=True,
            meetOK=True,
            placeOK=True,
        )
        for flag in ("payOK", "meetOK", "placeOK"):
            with self.subTest(flag=flag), self.assertRaises(ValueError):
                host("publish", dict(draft, **{flag: False}))
        with self.assertRaises(ValueError):
            self.owner("publish", draft)
        host("trust/limits", dict(onecap=4, daycap=100))
        with self.assertRaises(ValueError):
            host("publish", draft)
        self.assertFalse(host("settlement")["orders"])
        self.assertFalse(host("dispatch/live")["items"])
        self.assertFalse(host("boundary/state")["logs"])
        self.assertFalse(host("persona/diary", {"book": True})["diaries"])
        draft["case"]["points"] = 4
        self.oid = host("publish", draft)["order"]["id"]
        self.assertEqual(self.diary()["key"], self.oid)
        self.assertEqual(self.statement("held")["held"], 4)
        self.assertEqual(host("boundary/state")["logs"][0]["rule"], "consent")

    def test_expired_after_reopen_no_stale_zone_or_payment(self):
        peer = self.begin()
        ticket = self.consent(peer)
        with C.session(False) as db:
            expiry = C.last(db)["expires"]
        with patch.object(C, "stamp", return_value=expiry + 1):
            C.setup()
            C.setup()
        with self.assertRaises(ValueError):
            self.owner("boundary/resolve", ticket)
        with self.assertRaises(ValueError):
            peer("boundary/poll", dict(oid=self.oid))
        row = self.statement("refunded")
        self.assertEqual(row["cap"], row["returned"])
        self.assertEqual(len(row["events"]), 2)
        self.assertFalse(host("credit")["live"]["history"])
        self.assertIsNone(host("dispatch/live")["items"][0]["winner"])
        self.assertEqual(self.diary()["state"], "expired")
        self.assertEqual(host("boundary/state")["pending"], [])

    def test_appeal_held_then_refund_only_for_verified_ruling(self):
        peer = self.begin()
        pid = peer()["actor"]
        self.accept(peer)
        act(peer, "deliver")
        act(self.owner, "dispute", reason="餐品不符")
        self.statement("dispute")
        for send in (peer, self.owner):
            with self.assertRaises(ValueError):
                act(send, "resolve_refund", basis="核实接单人未履约")
        act(host, "resolve_refund", basis="核实接单人未履约")
        C.setup()
        self.assertEqual(self.statement("refunded")["paid"], 0)
        self.assertEqual(self.owner("credit")["live"]["history"][0]["done"], False)
        with C.session(False) as db:
            self.assertEqual(C.person(db, pid)["credit"], 21)
        self.assertEqual(
            [x["code"] for x in self.diary()["steps"]][-3:],
            ["DISPUTE", "RULING", "CANCEL"],
        )
        self.assertNotIn("SETTLED", [x["code"] for x in self.diary()["steps"]])

    def test_no_operator_views_for_helper(self):
        peer = self.begin()
        for path in (
            "dispatch/live",
            "settlement",
            "boundary/state",
            "credit",
            "persona/diary",
            "history",
            "trust/limits",
        ):
            with self.subTest(path=path), self.assertRaises(ValueError):
                peer(path, dict(oid=self.oid, book=True))
        with self.assertRaises(ValueError):
            self.owner("dispatch/live")
        self.assertEqual(len(self.statement("held")["events"]), 1)

    def test_sandbox_and_sample_views_cannot_change_current_order(self):
        peer = self.begin()
        self.accept(peer)
        before = (
            self.diary(),
            self.statement("held"),
            host("dispatch/live"),
            self.owner("boundary/state")["logs"],
            host("credit")["live"],
        )
        examples = host("dispatch/examples")["cases"]
        self.assertEqual(host("dispatch/test", dict(cases=examples))["success"], 10)
        host("credit", {"change": {"id": "S211", "stars": 4}})
        host("boundary/test", dict(index=0))
        other = self.owner("persona/diary", dict(book=True, style="活泼"))
        self.assertEqual(len(other["samples"]), 3)
        self.assertEqual(self.owner()["prefs"]["style"], "利落")
        self.assertEqual(
            before,
            (
                self.diary(),
                self.statement("held"),
                host("dispatch/live"),
                self.owner("boundary/state")["logs"],
                host("credit")["live"],
            ),
        )


if __name__ == "__main__":
    unittest.main()
