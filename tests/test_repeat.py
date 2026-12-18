"""Consecutive orders through the in-process portal, with no listener or model."""

import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

if __package__:
    from .test_mobile import BRIEF, C, F, host, join, run_locally
else:
    from test_mobile import BRIEF, C, F, host, join, run_locally


def plan(brief, request):
    return dict(
        brief=brief, request=request, preview=host("preview", {"brief": brief}),
        payOK=True, meetOK=True, placeOK=True,
    )


def act(send, action, order=None, **fields):
    o = order if order is not None else send()["order"]
    return send("action", dict(
        oid=o["id"], rev=o["rev"], action=action, confirm=True, **fields
    ))


class RepeatOrderTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        for replacement in (
            patch.object(C, "DB", Path(tmp.name) / "repeat.sqlite3"),
            patch.object(C.llm, "READY", False),
            patch.object(F, "kick", side_effect=run_locally),
            patch.object(F, "pair", {}),
            patch.object(F, "mobile", {}),
        ):
            replacement.start()
            self.addCleanup(replacement.stop)
        C.setup()
        self.phone = join()
        self.first = plan(BRIEF, "first")
        self.second = plan("帮我带一份牛肉面", "second")

    def mobile(self, path="state", body=None):
        return F.portal("/api/" + path, body or {}, "", False, self.phone)

    def peer(self, path="state", body=None):
        return F.portal("/api/" + path, body or {}, self.token, False)

    def settle(self):
        self.mobile("publish", self.first)
        self.token = join("peer")
        act(self.peer, "propose")
        act(self.mobile, "lock")
        act(self.peer, "deliver")
        old = act(self.mobile, "pay")["order"]
        self.assertEqual(old["state"], "rate")
        return old

    def test_both_can_rate_later_without_moving_the_new_order_or_its_hold(self):
        old = self.settle()
        paid = old["deal"]["points"]
        ledger = host("trust/escrow")["orders"][0]
        placed = self.mobile("publish", self.second)["order"]
        # A lost response can trigger a retry from the other buyer device.
        new = host("publish", self.second)["order"]
        self.assertEqual(new["id"], placed["id"])
        self.assertNotEqual(new["id"], old["id"])
        self.assertEqual(new["state"], "options")
        self.assertEqual(host("history")["orders"], [new, old])
        held = self.second["preview"]["points"]
        escrow = host("trust/escrow")
        self.assertEqual(escrow["main"]["locked"], held)
        self.assertEqual(escrow["main"]["avail"], 100 - paid - held)
        self.assertEqual(escrow["orders"][1], ledger)
        self.assertEqual(len(escrow["orders"][0]["events"]), 1)

        self.assertEqual(self.peer()["order"]["id"], old["id"])
        with self.assertRaises(ValueError):
            self.peer("detail", {"oid": new["id"]})
        with self.assertRaises(ValueError):
            act(self.peer, "propose", new)
        with self.assertRaises(ValueError):
            act(host, "pay", old)
        act(self.peer, "rate", stars=4, note="好找")
        pending = self.mobile("detail", {"oid": old["id"]})
        self.assertEqual(pending["ratings"], {})
        act(self.mobile, "rate", pending, stars=5, note="准时")
        C.setup()
        done = host("detail", {"oid": old["id"]})
        self.assertEqual(done["state"], "done")
        self.assertEqual(done["ratings"], {
            C.buyer: {"stars": 5, "note": "准时"},
            old["chosen"]: {"stars": 4, "note": "好找"},
        })
        self.assertEqual(self.mobile()["order"], new)
        self.assertEqual(host("history")["orders"], [new, done])
        self.assertEqual(host("trust/escrow")["orders"], escrow["orders"])
        self.assertEqual(self.peer()["available"], 100 + paid)
        cancelled = act(host, "cancel")["order"]
        # Even after the next hold is released, replaying the original
        # request must not start a third order.
        self.mobile("publish", self.first)
        self.assertEqual(host("history")["orders"], [cancelled, done])
        self.assertEqual(self.mobile()["available"], 100 - paid)

    def test_pair_rotation_keeps_the_first_review_and_revokes_the_old_session(self):
        old = self.settle()
        act(self.peer, "rate", stars=4)
        host("publish", self.second)
        new = host()["order"]
        self.assertEqual(self.peer()["order"]["ratings"][old["chosen"]]["stars"], 4)
        token = join("peer")
        with self.assertRaises(ValueError):
            self.peer()
        self.token = token
        self.assertEqual(self.peer()["order"]["id"], new["id"])
        pending = host("detail", {"oid": old["id"]})
        self.assertEqual(pending["state"], "rate")
        self.assertEqual(pending["ratings"], {})
        act(host, "rate", pending, stars=5)
        done = host("detail", {"oid": old["id"]})
        self.assertEqual(done["state"], "done")
        self.assertEqual(done["ratings"][old["chosen"]]["stars"], 4)
        self.assertEqual(host()["order"], new)
        act(self.peer, "propose")
        self.assertEqual(host()["order"]["state"], "review")

    def test_unsettled_order_blocks_another_publish_at_each_stage(self):
        def blocked(stage):
            with self.subTest(stage=stage):
                current = host()["order"]
                self.assertEqual(current["state"], stage)
                before = host("trust/escrow")["orders"]
                with self.assertRaises(ValueError):
                    self.mobile("publish", self.second)
                self.assertEqual(host("history")["orders"], [current])
                self.assertEqual(host("trust/escrow")["orders"], before)

        # Pause matching so the talk stage is observable without a race.
        with patch.object(F, "kick") as start:
            host("publish", self.first)
            job = start.call_args.args[0]
            blocked("talk")
        run_locally(job)
        blocked("options")
        self.token = join("peer")
        act(self.peer, "propose")
        blocked("review")
        act(self.mobile, "lock")
        blocked("delivery")
        act(self.peer, "deliver")
        blocked("receipt")
        act(self.mobile, "dispute")
        blocked("dispute")


if __name__ == "__main__":
    unittest.main()
