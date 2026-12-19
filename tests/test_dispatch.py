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

    def api(self, route, **data):
        return app.portal('/api/dispatch/' + route, data, '', False)

    def test_sandbox_never_spends_or_invites(self):
        cases = self.api('examples')['cases']
        r = self.api('test', cases=cases)
        self.assertEqual(r['success'], 10)
        self.assertTrue(r['passed'])
        self.assertLessEqual(r['mean'], 3)
        for case in r['items']:
            ids = [p['id'] for group in case['groups'] for p in group['people']]
            self.assertEqual(len(set(ids)), len(ids))
            self.assertLessEqual(max(len(g['people']) for g in case['groups']), 3)
        with C.session(False) as db:
            self.assertIsNone(C.last(db))
            self.assertEqual(C.trust.balance(db, C.buyer), 100)
            self.assertEqual(db.execute('select count(*) from fd_ratelimit').fetchone()[0], 0)

    def test_unmatched_not_counted_as_success(self):
        cases = self.api('examples')['cases']
        cases[3]['deadline'] = cases[3]['now']+1
        r = self.api('test', cases=cases)
        self.assertFalse(r['passed'])
        self.assertIsNone(r['mean'])
        self.assertEqual(r['success'], 9)
        self.assertEqual(len(r['items'][3]['excluded']), 20)
        self.assertFalse(r['items'][3]['groups'])

    def test_forced_decline_and_role(self):
        case = self.api('examples')['cases'][0]
        r = self.api('test', cases=[case], stress=True)['items'][0]
        self.assertGreaterEqual(len(r['groups']), 2)
        self.assertEqual({p['status'] for p in r['groups'][0]['people']}, {'模拟婉拒'})
        with self.assertRaises(ValueError):
            app.buyer_portal('/api/dispatch/live', {}, requester=True)
        with self.assertRaises(ValueError):
            app.portal('/api/dispatch/live', {}, 'not-a-peer', True)

    def test_trace_uses_real_actions(self):
        o = self.run_match(self.order())
        self.assertIsNone(self.api('live')['items'][0]['winner'])
        o = self.run_match(self.act(o, 'pass'))
        self.act(o, 'propose')
        C.setup()
        live = self.api('live')
        self.assertEqual(live['items'][0]['winner'], C.names[o['chosen']])
        self.assertIn('已婉拒', [p['status'] for p in live['items'][0]['groups'][0]['people']])
        self.assertFalse(live['passed'])

    def test_input_validation_and_auth(self):
        case = self.api('examples')['cases'][0]
        for change in [dict(dest=case['pickup']), dict(item="我的手机号"), dict(now=-1),
                       dict(points=True), dict(deadline=1500), dict(pickup='x')]:
            with self.assertRaises(ValueError):
                self.api('test', cases=[dict(case, **change)])
        for body in [dict(case=case, request='x'), dict(case=dict(case, points=8), request='y',
                     payOK=True, meetOK=True, placeOK=True)]:
            with self.assertRaises(ValueError):
                app.portal('/api/publish', body, '', False)
        self.assertFalse(self.api('live')['items'])

    def test_ten_end_to_end_with_paired_roles(self):
        from test_mobile import host, join, run_locally
        from test_repeat import act
        examples = self.api('examples')['cases']
        with patch.object(app, 'kick', side_effect=run_locally), patch.object(app, 'pair', {}):
            for i, case in enumerate(examples):
                # Intentionally vary actual actions. The response model is not used here.
                data = dict(case=dict(case, points=min(6, case['points'])),
                            request='trial-'+str(i), payOK=True, meetOK=True, placeOK=True)
                o = host('publish', data)['order']
                self.assertEqual(o['id'], host('publish', data)['order']['id'])
                for j in range(4 if i in (0,4) else 1):
                    token = join("peer")
                    def peer(path="state", body=None):
                        return app.portal("/api/"+path, body or {}, token, False)
                    if i in (0,4) and j < 3:
                        act(peer, 'pass')
                        continue
                    act(peer, 'propose')
                    act(host, 'lock')
                    act(peer, 'deliver')
                    self.assertEqual(act(host, 'pay')['order']['state'], 'rate')
            live = self.api('live')
            self.assertEqual((10,12,1.2,3), (live['success'],live['rounds'],live['mean'],live['maxGroup']))
            self.assertTrue(live['passed'])
            self.assertFalse(host('settlement')['issues'])
            for record in live['items']:
                with C.session(False) as db:
                    o = C.last(db, record['oid'])
                    sent = [e['to'] for e in o['messages'] if e['type']=='INVITE']
                    self.assertEqual(sent, [p['id'] for g in record['groups'] for p in g['people']])
                    self.assertEqual(len(set(sent)), len(sent))

    def test_each_factor_affects_score(self):
        with C.session(False) as db:
            t = self.api('examples')['cases'][0]
            p = C.person(db,'P01')
            v = C.whu.evaluate(p,t)
            for key,diff in [('credit',dict(credit=30)), ('willing',dict(willing=20)),
                             ('distance',dict(start='gui')), ('time',dict(freeEnd=725))]:
                alt = C.whu.evaluate(dict(p, **diff), t)
                self.assertTrue(alt['eligible'])
                self.assertLess(alt['scores'][key], v['scores'][key])

    def test_alternative_requires_manual_recheck(self):
        t = dict(self.api('examples')['cases'][0], deadline=701)
        r = self.api('test', cases=[t])['items'][0]
        self.assertFalse(r['winner'])
        self.assertEqual(r['task']['deadline'], 701)
        self.assertTrue(r['alternatives'])
        suggested = dict(t, deadline=r['alternatives'][0]['deadline'])
        self.assertTrue(self.api('test', cases=[suggested])['items'][0]['eligible'])
        self.assertFalse(self.api('live')['items'])
