"""Offline pairing tests: fictitious data, local rules and loopback sockets only."""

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
    import fanda as F
    import core as C


def host(path, body=None):
    return F.portal("/api/" + path, body or {}, "", False)


def join(path="mobile", **kw):
    endpoint = "mobile/" if path == "mobile" else ""
    invite = host(endpoint + "pair", kw)
    body = {"key": urlsplit(invite["local"]).fragment.removeprefix("pair=")}
    return host(endpoint + "join", body)["token"]


class MobileOrderTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.fresh = patch.object(C, "DB", Path(tmp.name) / "demo.sqlite3")
        self.fresh.start()
        self.addCleanup(self.fresh.stop)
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
            pref="尽早送达",
            mode="local",
            payOK=True,
            meetOK=True,
            placeOK=True,
        )
        # Keep the negotiation deterministic and synchronous for small isolated tests.
        self.kicker = patch.object(
            F,
            "kick",
            side_effect=lambda o: (
                C.run_job(o["id"], o["run"])
                if o.get("state") == "talk" and o.get("run")
                else None
            ),
        )
        self.kicker.start()
        self.addCleanup(self.kicker.stop)
        self.phone = join()

    def tearDown(self):
        host("mobile/revoke")
        host("revoke")

    def mobile(self, path="state", body=None):
        return F.portal("/api/" + path, body or {}, "", False, self.phone)

    def peer(self, path="state", body=None):
        return F.portal("/api/" + path, body or {}, self.helper, False)

    def act(self, send, action, **fields):
        state = send("state")
        o = state["order"]
        return send(
            "action",
            dict(
                oid=o["id"],
                rev=o["rev"],
                actor=state["actor"],
                action=action,
                confirm=True,
                **fields,
            ),
        )

    def test_full_mobile_order(self):
        self.mobile("publish", self.plan)
        o = self.mobile()["order"]
        self.assertEqual(o["state"], "options")
        self.assertNotIn("minPoints", o["pool"][0])
        self.assertNotIn("freeStart", o["pool"][0])
        self.assertNotIn("run", o)
        self.assertEqual(o, self.mobile("detail", {"oid": o["id"]}))
        self.helper = join("peer", actor=o["chosen"])
        self.assertEqual(len(self.peer()["order"]["pool"]), 1)
        val = o["offers"][o["chosen"]]
        self.act(
            self.peer, "propose", points=val["points"], at=C.llm.minutes(val["when"])
        )
        self.act(self.mobile, "lock")
        self.act(self.peer, "deliver")
        self.act(self.mobile, "pay")
        self.act(self.peer, "rate", stars=5, note="好找")
        self.act(self.mobile, "rate", stars=5, note="准时")
        self.assertEqual(self.mobile()["order"]["state"], "done")
        self.assertEqual(self.mobile()["available"], 100 - val["points"])
        self.assertEqual(self.peer()["available"], 100 + val["points"])
        self.assertEqual(self.mobile("history")["orders"][0]["id"], o["id"])
        self.assertEqual(self.mobile("persona/diary")["diaries"][0]["key"], o["id"])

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
        self.assertIsNone(host("state")["mobile"])

    def test_mobile_permissions(self):
        for name in (
            "pair",
            "revoke",
            "mobile/revoke",
            "mobile/pair",
            "people",
            "plan",
        ):
            with self.subTest(name=name), self.assertRaises(ValueError):
                self.mobile(name)
        self.mobile("publish", self.plan)
        peer = self.mobile()["order"]["chosen"]
        self.helper = join("peer", actor=peer)
        with self.assertRaises(ValueError):
            self.peer("mobile/revoke")
        with self.assertRaises(ValueError):
            self.mobile("persona/settings", {"actor": peer, "style": "温柔"})
        for action in ("pass", "propose", "deliver", "resolve_pay", "resolve_refund"):
            with self.subTest(action=action), self.assertRaises(ValueError):
                self.act(self.mobile, action)
        self.assertTrue(self.mobile()["mobile"]["joined"])
        self.assertTrue(self.mobile()["pair"]["joined"])
        host("mobile/revoke")
        with self.assertRaises(ValueError):
            self.mobile()
        self.assertEqual(self.peer()["actor"], peer)

    def test_lan_roles_share_one_listener(self):
        # Bind a local ephemeral test server. No LAN or remote connection.
        with (
            patch.object(F, "lanip", return_value="127.0.0.1"),
            patch.object(F, "PORT", -1),
        ):
            self.phone = join(lan=True)
            self.assertIsNotNone(F.phone)
            self.helper = join("peer", lan=True, actor="P01")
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

            self.assertEqual(post("state", {"X-Mobile": self.phone})[1]["actor"], "P00")
            self.assertEqual(post("state", {"X-Role": self.helper})[1]["actor"], "P01")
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
