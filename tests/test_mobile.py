"""Offline buyer and helper acceptance checks, using only temporary data and loopback."""

import json
import os
import sys
import tempfile
import unittest
from http.client import HTTPConnection
from pathlib import Path
from unittest.mock import patch
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "app"))
with tempfile.TemporaryDirectory() as initial:
    with patch.dict(
        os.environ,
        FD3_DATA=initial,
        FD3_PORT="18215",
        FANDA_MODEL="",
        FANDA_API_KEY="",
        FANDA_API_URL="",
    ):
        import fanda as F
        import core as C


BRIEF = "帮我带一份加蛋热干面"
PRIVATE_FIELDS = {
    "pool", "messages", "asked", "offers", "request", "run", "rejected", "batch",
    "minPoints", "maxDetour", "willing", "freeStart", "freeEnd", "advisory",
    "replyTo", "say", "shortlist", "offer", "counter", "intent",
}


def host(path="state", body=None):
    return F.portal("/api/" + path, body or {}, "", False)


def join(path="mobile", lan=False):
    endpoint = "mobile/" if path == "mobile" else ""
    invite = host(endpoint + "pair", {"lan": lan})
    body = {"key": urlsplit(invite["local"]).fragment.removeprefix("pair=")}
    return host(endpoint + "join", body)["token"]


def run_locally(o):
    if o.get("state") == "talk" and o.get("run"):
        C.run_job(o["id"], o["run"])


class MobileOrderTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        for replacement in (
            patch.object(C, "DB", Path(tmp.name) / "demo.sqlite3"),
            patch.object(F, "kick", side_effect=run_locally),
            patch.object(C.llm, "READY", False),
        ):
            replacement.start()
            self.addCleanup(replacement.stop)
        C.setup()
        self.addCleanup(host, "mobile/revoke")
        self.addCleanup(host, "revoke")
        self.phone = join()

    def mobile(self, path="state", body=None):
        return F.portal("/api/" + path, body or {}, "", False, self.phone)

    def peer(self, path="state", body=None):
        return F.portal("/api/" + path, body or {}, self.helper, False)

    def assert_public(self, data):
        if isinstance(data, dict):
            self.assertFalse(PRIVATE_FIELDS.intersection(data))
            self.assertNotIn(
                data.get("type"),
                ("shortlist", "offer", "counter", "intent", "invited", "declined"),
            )
            for val in data.values():
                self.assert_public(val)
        elif isinstance(data, (tuple, list)):
            for val in data:
                self.assert_public(val)
        elif isinstance(data, str):
            self.assertNotIn("FD-A2A/", data)
            self.assertNotIn("内部协商示例", data)

    def plan(self, brief=BRIEF):
        preview = self.mobile("preview", {"brief": brief})
        self.assert_public(preview)
        return dict(
            brief=brief, preview=preview, payOK=True, meetOK=True, placeOK=True
        )

    def publish(self):
        result = self.mobile("publish", self.plan())
        self.assert_public(result)
        self.assertEqual(result["order"]["state"], "talk")
        o = self.mobile()["order"]
        self.assertEqual(o["state"], "options")
        return o

    def act(self, send, action, **fields):
        state = send()
        o = state["order"]
        body = dict(
            oid=o["id"], rev=o["rev"], actor=state["actor"], action=action, confirm=True
        )
        result = send("action", {**body, **fields})
        self.assert_public(result)
        return result

    def assert_views(self, o):
        for send in (host, self.mobile):
            state = send()
            detail = send("detail", {"oid": o["id"]})
            history = send("history")
            diary = send("persona/diary")
            self.assert_public([state, detail, history, diary])
            self.assertEqual(state["order"], o)
            self.assertEqual(detail, o)
            self.assertEqual(history["orders"][0], o)
            self.assertEqual(diary["diaries"][0]["key"], o["id"])

    def test_full_mobile_order(self):
        o = self.publish()
        self.assertIsNone(o["chosen"])
        self.assertIsNone(o["deal"])
        self.helper = join("peer")
        self.assert_views(o)
        with C.session(False) as db:
            internal = C.last(db)
        self.assertTrue(internal["messages"])
        peer = self.peer()
        self.assert_public(peer)
        self.assertEqual(peer["actor"], internal["chosen"])
        deal = peer["order"]["deal"]
        self.assertEqual(set(deal), {"points", "when", "dest", "place"})
        self.assertEqual(deal, internal["deal"])
        self.assertEqual(peer["order"]["task"]["points"], deal["points"])
        self.assertNotIn("pref", peer["order"]["task"])
        self.act(self.peer, "propose")
        review = self.mobile()["order"]
        self.assertEqual(review["state"], "review")
        self.assertEqual((review["chosen"], review["deal"]), (peer["actor"], deal))
        self.assert_views(review)
        self.act(self.mobile, "lock")
        self.act(self.peer, "deliver")
        self.act(self.mobile, "pay")
        self.act(self.peer, "rate", stars=5, note="好找")
        self.assertNotIn(peer["actor"], self.mobile()["order"]["ratings"])
        self.act(self.mobile, "rate", stars=5, note="准时")
        done = self.mobile()["order"]
        self.assertEqual(done["state"], "done")
        self.assertEqual(self.mobile()["available"], 100 - deal["points"])
        self.assertEqual(self.peer()["available"], 100 + deal["points"])
        self.assert_views(done)
        with self.assertRaises(ValueError):
            host("pair", {"lan": False})

    def test_preview_and_consent(self):
        plan = self.plan()
        preview = plan["preview"]
        self.assertEqual(preview["item"], "加蛋热干面")
        self.assertEqual(preview["points"], 6)
        self.assertEqual(preview["pref"], "少花积分")
        self.assertIsNone(host()["order"])
        self.assertEqual(host()["available"], 100)
        for change in (
            {"payOK": False}, {"meetOK": False}, {"placeOK": False},
            {"preview": {}}, {"preview": dict(preview, points=5)},
            {"brief": "帮我带饭团"},
        ):
            with self.subTest(change=change), self.assertRaises(ValueError):
                self.mobile("publish", {**plan, **change})
        self.mobile("persona/settings", dict(preference="尽早送达", taste="不辣"))
        with self.assertRaises(ValueError):
            self.mobile("publish", plan)
        self.assertIsNone(host()["order"])
        self.assertEqual(host()["available"], 100)
        plan = self.plan("帮我从桂园食堂带一份热干面，送到图书馆，12点20前，最多5积分")
        p = plan["preview"]
        self.assertEqual((p["pickup"], p["dest"]), ("cafeteria", "library"))
        self.assertEqual((p["points"], p["deadline"]), (5, 740))
        self.assertEqual(p["pref"], "尽早送达")
        self.assertIn("不辣", p["item"])
        # A retry after a lost response must not create a second hold.
        plan["request"] = "demo-retry"
        placed = host("publish", plan)
        retried = self.mobile("publish", plan)
        self.assert_public([placed, retried])
        self.assertEqual(placed["order"]["id"], retried["order"]["id"])
        self.assertEqual(host()["available"], 95)
        with C.session(False) as db:
            task = C.last(db)["task"]
        for k in ("pickup", "dest", "item", "points", "deadline", "pref"):
            self.assertEqual(task[k], p[k])

    def test_draft_and_legacy_records(self):
        ts = C.stamp() * 1000
        private = {"messages": ["内部协商示例"], "offers": {"P01": 5}}
        # Old clients used to store a complete, unfiltered form in fd_drafts.
        with C.session() as db:
            C.putdraft(db, "main", dict(stamp=ts, value=dict(private, brief="面")))
        self.assert_public(host())
        self.assert_public(self.mobile())
        self.mobile("draft", dict(stamp=ts + 1, value=dict(private, brief=BRIEF)))
        self.mobile("draft", dict(stamp=ts, value={"brief": "旧稿"}))
        C.setup()
        self.assertEqual(self.mobile()["draft"]["value"], {"brief": BRIEF})
        o = self.publish()
        self.assertIsNone(self.mobile()["draft"])
        self.mobile("draft", dict(stamp=ts + 2, value={"brief": "迟到的草稿"}))
        self.assertIsNone(host()["draft"])
        legacy = C.encode(dict(type="offer", item="内部协商示例", points=4))
        with C.session() as db:
            db.execute(
                "INSERT INTO fd_journal(actor,oid,event_key,payload) VALUES(?,?,?,?)",
                ("P00", o["id"], "legacy", legacy),
            )
        C.setup()
        self.assert_views(o)

    def test_capability_lifecycle(self):
        old = self.phone
        invitation = host("mobile/pair")
        self.assertIn("/mobile#pair=", invitation["url"])
        with self.assertRaises(ValueError):
            self.mobile()
        body = {"key": invitation["url"].split("#pair=")[1]}
        self.phone = host("mobile/join", body)["token"]
        self.assertNotEqual(self.phone, old)
        with self.assertRaises(ValueError):
            host("mobile/join", body)
        state = self.mobile()
        self.assertEqual(set(state["mobile"]), {"actor", "expires", "joined", "lan"})
        self.assertTrue(state["mobile"]["joined"])
        F.mobile["expires"] = 0
        with self.assertRaises(ValueError):
            self.mobile()
        self.assertIsNone(host()["mobile"])

    def test_pair_binds_only_current_invitation(self):
        with self.assertRaises(ValueError):
            host("pair", {"lan": False})
        o = self.publish()
        with C.session(False) as db:
            first = C.last(db)["chosen"]
        with self.assertRaises(ValueError):
            self.act(host, "propose", actor=first)
        with self.assertRaises(ValueError):
            host("pair", {"actor": first, "lan": False})
        invitation = host("pair", {"lan": False})
        self.assertNotIn("actor", invitation)
        code = {"key": invitation["local"].split("#pair=")[1]}
        self.helper = host("join", code)["token"]
        with self.assertRaises(ValueError):
            host("join", code)
        self.assertEqual(self.peer()["actor"], first)
        status = host()["pair"]
        self.assertEqual(set(status), {"joined", "lan", "expires", "oid"})
        self.assertEqual(status["oid"], o["id"])
        self.assertTrue(status["joined"])
        self.assertNotIn("pair", self.mobile())
        self.act(self.peer, "pass")
        self.assertIsNone(host()["pair"])
        self.assertIsNone(self.peer()["order"])
        new = self.mobile()["order"]
        self.assertEqual(new["state"], "options")
        self.assertIsNone(new["chosen"])
        self.assertIsNone(new["deal"])
        self.assert_views(new)
        self.helper = join("peer")
        self.assertNotEqual(self.peer()["actor"], first)
        self.assertEqual(self.mobile()["available"], 94)
        self.act(self.mobile, "cancel")
        self.assertEqual(host()["available"], 100)

    def test_role_permissions_and_fixed_deal(self):
        for name in ("pair", "revoke", "mobile/revoke", "mobile/pair"):
            with self.subTest(name=name), self.assertRaises(ValueError):
                self.mobile(name)
        self.publish()
        self.helper = join("peer")
        peer = self.peer()["actor"]
        deal = self.peer()["order"]["deal"]
        for send in (host, self.mobile, self.peer):
            for name in ("people", "plan", "map/rank"):
                with self.subTest(name=name, send=send), self.assertRaises(ValueError):
                    send(name)
        with self.assertRaises(ValueError):
            self.peer("mobile/revoke")
        with self.assertRaises(ValueError):
            self.mobile("persona/settings", {"actor": peer, "style": "温柔"})
        for send in (host, self.mobile):
            for action in ("pass", "propose", "manual", "retry"):
                with self.subTest(action=action, send=send), self.assertRaises(ValueError):
                    self.act(send, action)
            with self.assertRaises(ValueError):
                self.act(send, "propose", actor=peer)
        for edit in (
            {"confirm": False}, {"actor": "P00"}, {"points": deal["points"] + 1},
            {"at": C.llm.minutes(deal["when"]) + 1}, {"dest": "museum"},
        ):
            with self.subTest(edit=edit), self.assertRaises(ValueError):
                self.act(self.peer, "propose", **edit)
        self.act(self.peer, "propose")
        for send in (host, self.mobile):
            with self.assertRaises(ValueError):
                self.act(send, "reject")
            with self.assertRaises(ValueError):
                self.act(send, "lock", points=deal["points"] + 1)
        with self.assertRaises(ValueError):
            self.act(self.peer, "lock")
        self.act(self.mobile, "lock")
        for send in (host, self.mobile):
            with self.assertRaises(ValueError):
                self.act(send, "deliver", actor=peer)
        self.act(self.peer, "deliver")
        with self.assertRaises(ValueError):
            self.act(self.peer, "pay")
        self.act(self.mobile, "dispute")
        for send in (self.peer, self.mobile):
            for action in ("resolve_pay", "resolve_refund"):
                with self.assertRaises(ValueError):
                    self.act(send, action)
        self.assertEqual(self.mobile()["available"], 94)
        self.act(host, "resolve_refund")
        self.assertEqual(self.mobile()["available"], 100)
        host("mobile/revoke")
        with self.assertRaises(ValueError):
            self.mobile()

    def test_lan_roles_share_one_listener(self):
        # Bind a local ephemeral test server. No LAN or remote connection.
        with patch.object(F, "lanip", return_value="127.0.0.1"), patch.object(
            F, "PORT", -1
        ):
            self.phone = join(lan=True)
            self.assertIsNotNone(F.phone)
            self.publish()
            self.helper = join("peer", lan=True)
            server = F.phone
            addr, port = server.server_address

            def post(path, headers):
                c = HTTPConnection(addr, port, timeout=3)
                hdr = {
                    "Content-Type": "application/json",
                    "X-FD": "3",
                    "Origin": "http://%s:%d" % (addr, port),
                }
                c.request("POST", "/api/" + path, "{}", {**hdr, **headers})
                r = c.getresponse()
                v = json.loads(r.read())
                c.close()
                return r.status, v

            buyer = post("state", {"X-Mobile": self.phone})[1]
            peer = post("state", {"X-Role": self.helper})[1]
            self.assert_public([buyer, peer])
            self.assertEqual(buyer["actor"], "P00")
            self.assertEqual(peer["actor"], self.peer()["actor"])
            self.assertNotEqual(post("state", {})[0], 200)
            self.assertNotEqual(post("mobile/pair", {"X-Mobile": self.phone})[0], 200)
            self.assertNotEqual(
                post("state", {"X-Mobile": self.phone, "X-Role": self.helper})[0], 200
            )
            self.assertNotEqual(post("state", {"X-Mobile": self.helper})[0], 200)
            self.assertNotEqual(post("state", {"X-Role": self.phone})[0], 200)
            host("revoke")
            self.assertIs(F.phone, server)
            self.assertEqual(post("state", {"X-Mobile": self.phone})[0], 200)
            host("mobile/revoke")
            self.assertIsNone(F.phone)
            self.assertEqual(server.socket.fileno(), -1)


if __name__ == "__main__":
    unittest.main()
