"""Isolated integration checks for the offline recovery workflow."""

import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch
from http.server import ThreadingHTTPServer

import test_orders as orders
import fanda

C = orders.C
TOOL = Path(__file__).resolve().parents[1] / "tools" / "ops.py"


class OpsTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.db = self.folder / "campus.sqlite3"
        swap = patch.object(C, "DB", self.db)
        swap.start()
        self.addCleanup(swap.stop)
        C.setup()
        self.snapshot = self.folder / "snapshot"
        self.target = self.folder / "restored"

    def cli(self, *args, env=None, fail=False):
        proc = subprocess.run(
            [sys.executable, "-B", str(TOOL), *map(str, args)],
            capture_output=True,
            text=True,
            timeout=10,
            env={**os.environ, "FD3_DATA": str(self.folder), **(env or {})},
        )
        self.assertEqual(proc.returncode, int(fail), proc.stderr + proc.stdout)
        result = json.loads(proc.stdout)
        self.assertEqual(result["ok"], not fail)
        self.assertNotIn(str(self.folder), proc.stdout)
        self.assertNotIn("FD3-", proc.stdout)
        self.assertNotIn("热干面", proc.stdout)
        self.assertFalse(proc.stderr)
        return result

    def test_health_loopback(self):
        with ThreadingHTTPServer(("127.0.0.1", 0), fanda.Handler) as server:
            th = threading.Thread(
                target=server.serve_forever, args=(0.05,), daemon=True
            )
            th.start()
            try:
                state = self.cli("health", env={"FD3_PORT": str(server.server_port)})
                self.assertEqual(state["features"], 6)
            finally:
                server.shutdown()
                th.join(timeout=1)
        self.cli("health", env={"FD3_PORT": "0"}, fail=True)

    def test_backup_with_wal_and_pending_write(self):
        # The release is committed in WAL. An uncommitted draft must not be backed up.
        test = orders.OrderTest()
        test.setUp()
        self.addCleanup(test.doCleanups)
        with patch.object(C, "DB", self.db):
            writer = sqlite3.connect(self.db)
            self.addCleanup(writer.close)
            self.assertEqual(
                writer.execute("PRAGMA journal_mode=WAL").fetchone()[0], "wal"
            )
            writer.execute("PRAGMA wal_autocheckpoint=0")
            o = test.create()
            peer = o["chosen"]
            o = test.act(o, "propose", peer)
            o = test.act(o, "lock")
            o = test.act(o, "deliver", peer)
            o = test.act(o, "pay")
            writer.execute("INSERT INTO fd_drafts VALUES ('pending',0,'{}')")
            self.assertEqual(self.cli("backup", "--out", self.snapshot)["orders"], 1)
            writer.rollback()
            self.cli("verify", self.snapshot)
            self.cli("restore", self.snapshot, "--out", self.target)
            with patch.object(C, "DB", self.target / self.db.name):
                C.setup()
                self.assertEqual(test.last(), o)
                with C.session(False) as db:
                    self.assertEqual(
                        db.execute("SELECT COUNT(*) FROM fd_drafts").fetchone()[0], 0
                    )
            self.cli("health", "--offline", env={"FD3_DATA": str(self.target)})

    def test_sandbox_balances_and_history_edits(self):
        with C.session() as db:
            C.trust.handle(
                db, "/api/trust/lab", {"action": "hold", "cap": 8, "points": 5}, "P00"
            )
        self.cli("health", "--offline")
        with C.session() as db:
            db.execute("UPDATE tr_ledger SET after_a = after_a + 1")
        self.cli("health", "--offline", fail=True)

    def test_target_is_never_overwritten(self):
        self.cli("backup", "--out", self.snapshot)
        original = (self.snapshot / self.db.name).read_bytes()
        self.cli("backup", "--out", self.snapshot, fail=True)
        self.target.mkdir()
        self.cli("restore", self.snapshot, "--out", self.target, fail=True)
        self.assertEqual(list(self.target.iterdir()), [])
        self.cli("restore", self.snapshot, "--out", self.folder, fail=True)
        self.assertEqual((self.snapshot / self.db.name).read_bytes(), original)

    def test_corruption_and_unsupported_versions(self):
        self.cli("backup", "--out", self.snapshot)
        manifest = self.snapshot / "manifest.json"
        raw = manifest.read_bytes()
        manifest.write_text('{"format":"future"}')
        self.cli("verify", self.snapshot, fail=True)
        manifest.write_bytes(raw)
        with (self.snapshot / self.db.name).open("ab") as changed:
            changed.write(b"changed")
        self.cli("verify", self.snapshot, fail=True)
        self.cli("restore", self.snapshot, "--out", self.target, fail=True)
        self.assertFalse(self.target.exists())

    def test_semantic_corruption_and_missing_database(self):
        missing = self.folder / "empty"
        self.cli("health", "--offline", env={"FD3_DATA": str(missing)}, fail=True)
        self.assertFalse(missing.exists())
        with C.session() as db:
            db.execute("UPDATE tr_wallet SET locked=1 WHERE pid='P00'")
        self.cli("health", "--offline", fail=True)
        with C.session() as db:
            db.execute("UPDATE tr_wallet SET locked=0 WHERE pid='P00'")
            db.execute("PRAGMA user_version=99")
        self.cli("health", "--offline", fail=True)
