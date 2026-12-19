"""No credential or live service is needed to verify the routing and consent boundary."""
import json
import os
from pathlib import Path
import runpy
import sqlite3
import sys
import unittest
from unittest.mock import patch

APP = Path(__file__).resolve().parents[1] / "app"
sys.path.insert(0, str(APP))
import saig
import persona


class SAIGTests(unittest.TestCase):
    def routes(self, **config):
        with patch.dict(os.environ, config, clear=True), patch.object(
            saig, "available", return_value=True
        ):
            return tuple(
                runpy.run_path(str(APP / name))
                for name in ("llm.py", "boundary_model.py")
            )

    def test_default_event_routes(self):
        a, b = self.routes()
        self.assertTrue(a["READY"] and a["BRIDGE"])
        self.assertEqual(b["MODE"], "bridge")
        self.assertEqual(a["MODEL"], "deepseek-v4.1-flash-1214")
        self.assertEqual(a["MODEL"], b["MODEL"])

    def test_explicit_api_and_user_model_win(self):
        url = "http://127.0.0.1:22222/v1/chat/completions"
        a, b = self.routes(FANDA_API_URL=url, JIEXIAN_URL=url)
        self.assertFalse(a["BRIDGE"])
        self.assertEqual(b["MODE"], "api")
        self.assertEqual((a["MODEL"], b["MODEL"]), (saig.DEFAULT,) * 2)
        a, b = self.routes(
            FANDA_API_URL=url, JIEXIAN_URL=url,
            FANDA_MODEL="custom-chat", JIEXIAN_MODEL="custom-review",
        )
        self.assertEqual((a["MODEL"], b["MODEL"]), ("custom-chat", "custom-review"))

    def test_offline_and_absent_route(self):
        a, b = self.routes(FANDA_OFFLINE="1")
        self.assertFalse(a["READY"])
        self.assertEqual(b["MODE"], "local")
        a, b = self.routes(FANDA_MODEL="", JIEXIAN_OFFLINE="1")
        self.assertFalse(a["READY"])
        self.assertEqual(b["MODE"], "local")
        with patch.dict(os.environ, {}, clear=True), patch.object(saig, "available", return_value=False):
            self.assertFalse(runpy.run_path(str(APP / "llm.py"))["READY"])
            self.assertEqual(runpy.run_path(str(APP / "boundary_model.py"))["MODE"], "local")

    def test_preference_survives_restart(self):
        with patch.object(persona.llm, "READY", True):
            db = sqlite3.connect(":memory:")
            self.addCleanup(db.close)
            persona.init(db)
            user = persona.settings(db, "P00")
            self.assertTrue(user["useModel"])
            self.assertFalse(user["shareBlock"] or user["sharePreference"])
            persona._save(db, "P00", {"useModel": False})
            persona.init(db)
            self.assertFalse(persona.settings(db, "P00")["useModel"])

    def test_output_identity_check(self):
        with patch.object(saig, "available", return_value=True), patch.object(
            saig.subprocess, "run"
        ) as call:
            call.return_value.stdout = json.dumps({"model": "other", "answer": "{}"})
            with self.assertRaises(ValueError):
                saig.complete({"model": saig.DEFAULT}, timeout=1)
            self.assertEqual(json.loads(call.call_args.kwargs["input"])["model"], saig.DEFAULT)
