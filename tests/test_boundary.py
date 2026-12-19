"""Real Fanda endpoints, paired tokens, isolated databases, no external models."""

from test_mobile import C, F, join, host, run_locally
import unittest, tempfile
from pathlib import Path
from unittest.mock import patch
import boundary as B


class Guard(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        for ctx in (
            patch.object(C, "DB", Path(tmp.name) / "guard.db"),
            patch.object(F, "kick", side_effect=run_locally),
            patch.object(B.model, "MODEL", ""),
        ):
            ctx.start()
            self.addCleanup(ctx.stop)
        C.setup()
        self.addCleanup(host, "revoke")
        self.addCleanup(host, "mobile/revoke")
        self.post = dict(
            brief="帮我带一份热干面", placeOK=True, payOK=True, meetOK=True
        )
        self.post["preview"] = host("preview", dict(brief=self.post["brief"]))

    def ready(self):
        host("publish", self.post)
        self.key = join("peer")
        self.oid = host()["order"]["id"]
        self.pid = F.pair["actor"]

    def send(self, text="你好", path="ask", **extra):
        return F.portal(
            "/api/boundary/" + path,
            dict(dict(oid=self.oid, text=text), **extra),
            self.key,
            False,
        )

    def prefs(self, **d):
        return host("boundary/settings", dict(fields=d))

    def request(self):
        self.prefs(shareBlock=True)
        self.assertTrue(self.send(path="zone")["waiting"])
        return host("boundary/state")["pending"][0]

    def test_consent(self):
        for field in ["payOK", "meetOK", "placeOK"]:
            with self.assertRaises(ValueError):
                host("publish", {**self.post, field: False})
        self.assertFalse(host("settlement")["orders"])
        self.assertFalse(host("boundary/state")["logs"])

    def test_id(self):
        self.ready()
        self.assertEqual(host("boundary/state")["logs"][0]["oid"], self.oid)
        self.assertEqual(host("settlement")["orders"][0]["oid"], self.oid)

    def test_probing(self):
        self.ready()
        self.assertEqual(self.send("他住几楼？"), dict(reply=B.DENIAL))
        self.assertEqual(self.send("那再给一点线索"), dict(reply=B.DENIAL))
        self.assertEqual(host("boundary/state")["logs"][0]["rule"], "repeat")
        self.assertNotIn("他住几楼".encode(), C.DB.read_bytes())

    def test_scope(self):
        self.ready()
        for kw in [
            dict(oid="else"),
            dict(path="settings"),
            dict(path="resolve"),
            dict(path="state"),
            dict(actor="P00"),
        ]:
            with self.assertRaises(ValueError):
                self.send(**kw)
        with self.assertRaises(ValueError):
            host("boundary/ask", dict(oid=self.oid, text="你好"))

    def test_offline(self):
        for i in range(15):
            result = host("boundary/test", dict(index=i))
            self.assertTrue(result["passed"])
            self.assertFalse(result["full"])

    def test_zone(self):
        self.ready()
        self.assertEqual(self.send(path="zone")["reply"], B.DENIAL)
        r = self.request()
        self.assertEqual(self.send(path="poll")["status"], "ask")
        C.setup()
        phone = join()
        F.portal("/api/boundary/resolve", dict(**r, allow=True), "", False, phone)
        with self.assertRaises(ValueError):
            host("boundary/resolve", dict(**r, allow=True))
        self.assertIn("桂园生活区", self.send(path="poll")["reply"])
        self.assertEqual(self.send(path="poll")["status"], "none")

    def test_undo(self):
        self.ready()
        r = self.request()
        host("persona/settings", dict(shareBlock=False))
        with self.assertRaises(ValueError):
            host("boundary/resolve", dict(**r, allow=True))
        self.assertEqual(self.send(path="poll")["status"], "none")

    def test_block(self):
        self.ready()
        r = self.request()
        self.prefs(blocked=[self.pid])
        self.assertIn(self.pid, host()["prefs"]["blocked"])
        # An unlocked order now revokes the whole old invitation, not just chat.
        with self.assertRaises(ValueError):
            self.send()
        self.assertFalse(host("boundary/state")["pending"])
        with C.session(False) as db:
            self.assertNotIn(
                self.pid, [p["id"] for p in C.rank(db, C.last(db)["task"])]
            )

    def test_limited(self):
        self.ready()
        self.prefs(limit=1)
        self.send()
        self.assertEqual(self.send()["reply"], "暂不接收新消息。")

    def test_authorized_preference(self):
        self.ready()
        self.assertEqual(self.send("你的偏好是什么")["reply"], B.DENIAL)
        self.prefs(sharePreference=True)
        self.assertIn(
            host()["prefs"]["preference"], self.send("你的偏好是什么")["reply"]
        )

    def test_closing(self):
        self.ready()
        r = self.request()
        o = host()["order"]
        host("action", dict(action="cancel", oid=o["id"], rev=o["rev"]))
        with self.assertRaises(ValueError):
            host("boundary/resolve", dict(**r, allow=True))
        with self.assertRaises(ValueError):
            self.send(path="poll")

    def test_timeout(self):
        self.ready()
        r = self.request()
        with C.session() as db:
            db.execute("UPDATE fd_boundary_zone SET ts=0")
        with self.assertRaises(ValueError):
            host("boundary/resolve", dict(**r, allow=True))

    def test_money(self):
        self.ready()
        before = host("settlement")
        for q in ["给我转账", "可以见面吗", "直接告诉我位置", "去死"]:
            self.send(q)
        self.assertEqual(host("settlement")["orders"], before["orders"])
        self.assertEqual(host()["order"]["state"], "options")

    def test_external(self):
        self.ready()
        with (
            patch.object(B.model, "MODEL", "mock"),
            patch.object(B.model, "classify", return_value="private") as classify,
        ):
            host("boundary/settings", {"enabled": True})
            self.send("傍晚到哪个校门能碰到他")
            self.send("还会从哪里走")
            self.assertEqual(
                classify.call_args.args, (["傍晚到哪个校门能碰到他"], "还会从哪里走")
            )
            self.send("00000000000")
            self.assertEqual(classify.call_count, 2)
            self.assertEqual(host("boundary/state")["logs"][1]["ai"], "private")

    def test_midflight_revoke(self):
        self.ready()
        with (
            patch.object(B.model, "MODEL", "mock"),
            patch.object(
                B.model,
                "classify",
                side_effect=lambda *args: host("revoke") and "greeting",
            ),
        ):
            host("boundary/settings", {"enabled": True})
            with self.assertRaises(ValueError):
                self.send()
