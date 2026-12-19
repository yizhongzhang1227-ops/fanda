"""Offline dispatch checks. All users and requests are fictitious."""
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'app'))
with tempfile.TemporaryDirectory() as home, patch.dict(os.environ, FD3_DATA=home, FANDA_MODEL=''):
    import fanda as app
    import core as C
    import delegation


class Dispatch(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        db = patch.object(C, 'DB', Path(tmp.name) / 'dispatch.db')
        db.start()
        self.addCleanup(db.stop)
        C.setup()

    def order(self):
        with C.session() as db:
            text = '来一份牛肉粉'
            return delegation.publish(db, dict(brief=text, preview=delegation.preview(db, text),
                                               payOK=True, placeOK=True, meetOK=True))

    def run_match(self, o):
        C.run_job(o['id'], o['run'])
        with C.session(False) as db:
            return C.last(db)

    def act(self, o, action):
        with C.session() as db:
            return C.mutate(db, dict(oid=o['id'], rev=o['rev'], action=action, confirm=True), o['chosen'])

    def test_rank_and_privacy(self):
        o = self.order()
        with C.session(False) as db:
            rows = C.rank(db, o['task'])
            self.assertGreater(len(rows), 3)
            self.assertEqual(o['asked'], [p['id'] for p in rows[:3]])
            self.assertEqual([p['score'] for p in rows], sorted([p['score'] for p in rows], reverse=True))
            for p in rows:
                self.assertAlmostEqual(sum(p['scores'].values()), p['score'])
                self.assertEqual(set(p['scores']), {'distance','time','credit','willing'})
        o = self.run_match(o)
        self.assertNotIn('dispatch', C.public_order(o, o['chosen']))
        self.assertNotIn('dispatch', C.public_order(o, C.buyer))

    def test_requeue_only_after_three_then_stop(self):
        o = self.order()
        for i in range(3):
            o = self.run_match(o)
            self.assertEqual(o['batch'], 1)
            self.assertEqual(len(o['asked']), 3)
            o = self.act(o, 'pass')
        self.assertEqual(o['batch'], 2)
        self.assertEqual(len(set(o['asked'])), len(o['asked']))
        self.assertEqual([len(x['people']) for x in o['dispatch']], [3,min(3,len(o['asked'])-3)])
        o = self.run_match(o)
        self.assertEqual(self.act(o, 'propose')['state'], 'review')
        self.assertEqual(self.run_match(o)['batch'], 2)

    def test_exhaustion_no_empty_round(self):
        o = self.order()
        while o['state'] == 'talk':
            o = self.act(self.run_match(o), 'pass')
        self.assertEqual(o['state'], 'cancelled')
        self.assertEqual(o['batch'], len(o['dispatch']))
        self.assertEqual(len(set(o['asked'])), len(o['asked']))
        self.assertEqual(len(o['asked']), sum(len(x['people']) for x in o['dispatch']))
        with C.session(False) as db:
            self.assertEqual(C.trust.balance(db, C.buyer), 100)

    def test_timeout_stays_in_batch(self):
        o = self.run_match(self.order())
        with C.session() as db:
            o['offerExpires'] = 0
            C.save(db, o)
            retry = C.expire(db)
        other = self.run_match(retry)
        self.assertNotEqual(other['chosen'], o['chosen'])
        self.assertEqual(o['asked'], other['asked'])
