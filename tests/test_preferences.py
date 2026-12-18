"""Offline preference, privacy, recovery and diary checks against temporary SQLite."""

import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "app"))
with tempfile.TemporaryDirectory() as root:
    with patch.dict(
        os.environ, FD3_DATA=root, FANDA_MODEL="", FANDA_API_URL="", FANDA_API_KEY=""
    ):
        import fanda as app
        import persona


class TestProfile(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        db = patch.object(app.C, "DB", Path(tmp.name) / "prefs.sqlite3")
        db.start()
        self.addCleanup(db.stop)
        app.C.setup()

    def api(self, path, **data):
        return app.portal("/api/" + path, data, "", False)

    def save(self, **data):
        return self.api("persona/settings", **data)["settings"]

    def state(self):
        return self.api("persona/state")["settings"]

    def test_defaults_then_migrate_legacy_db(self):
        initial = self.state()
        self.assertEqual(
            initial,
            dict(
                pickup="cafeteria",
                dest="residence",
                taste="",
                deadline=750,
                ideal=4,
                points=6,
                preference="少花积分",
                style="温柔",
                useModel=False,
                sharePreference=False,
                shareBlock=False,
                limit=6,
                blocked=[],
            ),
        )
        old = dict(
            preference="按时送达",
            style="利落",
            shareBlock=True,
            sharePreference=True,
            blocked=["P03"],
            limit=3,
        )
        with app.C.session() as db:
            stored = db.execute(
                'SELECT setting FROM fd_persona WHERE actor="P00"'
            ).fetchone()
            self.assertEqual(json.loads(stored[0]), initial)
            db.execute(
                'UPDATE fd_persona SET setting=? WHERE actor="P00"', (json.dumps(old),)
            )
        app.C.setup()
        app.C.setup()
        self.assertEqual(self.state(), {**initial, **old})
        with app.C.session(False) as db:
            stored = db.execute(
                'SELECT setting FROM fd_persona WHERE actor="P00"'
            ).fetchone()
            self.assertEqual(json.loads(stored[0]), self.state())

    def test_persistence_preview_and_override(self):
        state = self.save(
            pickup="lake",
            dest="gate",
            deadline=805,
            ideal=5,
            points=9,
            taste="不加香菜",
            preference="尽早送达",
            style="活泼",
            useModel=True,
            shareBlock=True,
            sharePreference=True,
            limit=1,
            blocked=["P02", "P03", "P02"],
        )
        self.assertEqual(state["blocked"], ["P02", "P03"])
        app.C.setup()
        self.assertEqual(state, self.state())
        self.assertEqual(state, self.api("state")["prefs"])
        p = self.api("preview", brief="帮我带一碗牛肉粉")
        self.assertEqual(
            p,
            dict(
                item="牛肉粉，不加香菜",
                pickup="lake",
                dest="gate",
                deadline=805,
                ideal=5,
                points=9,
                pref="尽早送达",
                mode="local",
            ),
        )
        p = self.api("preview", brief="帮我带一碗牛肉粉，不辣，12:15前送到，3积分")
        self.assertIn("不辣", p["item"])
        self.assertNotIn("香菜", p["item"])
        self.assertEqual((p["points"], p["ideal"], p["deadline"]), (3, 3, 735))
        self.assertEqual(state, self.state())
        with app.C.session(False) as db:
            self.assertEqual(persona.guard(db, "P00", "P03", "你好")["code"], "blocked")
            self.assertFalse(persona.settings(db, "P03")["sharePreference"])
        for name in persona.TASTES:
            self.assertEqual(self.save(taste=name)["taste"], name)
        self.save(deadline=696, ideal=1, points=1)
        self.save(deadline=1439, ideal=20, points=20)

    def test_reject_bad_updates_atomically(self):
        original = self.state()
        for invalid in (
            dict(style=42),
            dict(preference="其它"),
            dict(taste="文本"),
            dict(taste=[]),
            dict(useModel=1),
            dict(shareBlock=None),
            dict(sharePreference="true"),
            dict(actor="P01"),
            dict(blocked="P05"),
            dict(blocked=["P01", "P33"]),
            dict(pickup=""),
            dict(dest=["lake"]),
            dict(dest="cafeteria"),
            dict(limit=True),
            dict(deadline=695),
            dict(deadline=1440),
            dict(deadline="12:30"),
            dict(ideal=True),
            dict(ideal=5.2),
            dict(ideal=7),
            dict(ideal=0),
            dict(points=21),
            dict(points=2),
            dict(points=0),
            dict(points=False),
        ):
            with self.subTest(invalid=invalid):
                with self.assertRaises(ValueError):
                    self.save(**{"style": "活泼", "shareBlock": True, **invalid})
                self.assertEqual(original, self.state())

    def test_diary_reads_actual_outcomes_only(self):
        self.assertFalse(self.api("persona/diary")["diaries"])
        with app.C.session() as db:

            def record(kind, **fields):
                return persona.record(
                    db, "P00", "task1", dict(type=kind, id=kind, at="11:37", **fields)
                )

            self.assertTrue(record("posted", item="牛肉粉", points=17, when=811))
            self.assertFalse(record("posted"))
            for hidden in (
                "offer",
                "shortlist",
                "counter",
                "intent",
                "declined",
                "accepted",
                "invited",
            ):
                self.assertFalse(record(hidden, choice="keep", points=13))
                # A legacy row may include private fields.
                db.execute(
                    "INSERT INTO fd_journal(actor,oid,event_key,payload) VALUES(?,?,?,?)",
                    (
                        "P00",
                        "task1",
                        hidden,
                        json.dumps(
                            dict(
                                type=hidden,
                                peer="P01",
                                when="12:46",
                                points=13,
                                choice="counter",
                                detail="私有",
                            )
                        ),
                    ),
                )
            self.assertTrue(
                record("confirmed", points=4, when="12:00", peer="P01", choice="keep")
            )
            self.assertTrue(record("delivered", points=17))
            self.assertTrue(record("settled", points=4))
            self.assertTrue(record("review", stars=5))
        for st in persona.STYLES:
            result = self.api("persona/diary", style=st)
            d = result["diaries"][0]
            self.assertEqual(d["style"], st)
            self.assertEqual(d["result"], "已结算")
            self.assertEqual(d["terms"], "4 积分")
            self.assertEqual(
                [x["type"] for x in d["rows"]],
                ["posted", "confirmed", "delivered", "settled", "review"],
            )
            self.assertEqual(d["rows"][0]["terms"], "")
            self.assertIn("12:00", d["rows"][1]["terms"])
            text = json.dumps(result, ensure_ascii=False)
            for private in [
                "17 积分",
                "13 积分",
                "12:46",
                "13:31",
                "P01",
                "青禾",
                "协商",
                "还价",
                "选择",
                "报价",
                "候选",
                "私有",
                "counts",
                "tags",
                "offer",
                "shortlist",
                "counter",
                "intent",
                "declined",
                "accepted",
                "invited",
                "peers",
                "choice",
            ]:
                self.assertNotIn(private, text)
        self.assertEqual(self.state()["style"], "温柔")


if __name__ == "__main__":
    unittest.main(verbosity=2)
