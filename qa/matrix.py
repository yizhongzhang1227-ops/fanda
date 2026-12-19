"""End-to-end transition matrix using in-process paired endpoints and temporary databases."""

from pathlib import Path
from collections import Counter
from unittest.mock import patch
import sys

sys.path.insert(0, str(Path.cwd() / "tests"))
from test_unified import SuiteFlow, C, host, BRIEF, act, plan

counts = Counter()
scenarios = [
    "cancel",
    "timeout",
    "review_timeout",
    "appeal_pay",
    "appeal_refund",
    "nonperformance",
    "normal",
    "decline",
    "decline3",
    "timer_retry",
]
for batch in range(12):
    t = SuiteFlow()
    t.setUp()
    try:
        cases = host("dispatch/examples")["cases"]
        for i, case in enumerate(cases):
            scenario = scenarios[(i + batch) % 10]
            style = ["温柔", "利落", "活泼"][(i + batch) % 3]
            t.owner("persona/settings", dict(style=style))
            draft = dict(
                case=dict(case, points=min(6, case["points"])),
                request=f"case-{i}",
                placeOK=True,
                payOK=True,
                meetOK=True,
            )
            o = host("publish", draft)["order"]
            assert o["id"] == host("publish", draft)["order"]["id"]
            t.oid = o["id"]

            def expire(ts):
                with patch.object(C, "stamp", return_value=ts + 1):
                    C.setup()

            peer = t.pair()
            old = peer()["actor"]
            if scenario == "cancel":
                act(host, "cancel")
            elif scenario == "timeout":
                expire(o["expires"])
            elif scenario == "review_timeout":
                act(peer, "propose")
                expire(o["expires"])
            else:
                if scenario in ("decline", "decline3"):
                    for _ in range(1 if scenario == "decline" else 3):
                        act(peer, "pass")
                        peer = t.pair()
                    assert peer()["actor"] != old
                if scenario == "timer_retry":
                    with C.session(False) as db:
                        now = C.last(db)["offerExpires"]
                    with patch.object(C, "stamp", return_value=now + 1):
                        with C.session() as db:
                            resume = C.expire(db)
                        if resume:
                            C.run_job(resume["id"], resume["run"])
                    peer = t.pair()
                    assert peer()["actor"] != old
                t.accept(peer)
                if scenario in ("appeal_pay", "appeal_refund", "nonperformance"):
                    if i % 2:
                        act(peer, "deliver")
                    act(host if batch % 2 else peer, "dispute")
                    if scenario == "appeal_pay":
                        act(host, "resolve_pay")
                    else:
                        act(
                            host,
                            "resolve_refund",
                            basis="核实接单人未履约"
                            if scenario == "nonperformance"
                            else "双方协商一致",
                        )
                else:
                    act(peer, "deliver")
                    act(host, "pay")
                if host()["order"]["state"] == "rate":
                    r1, r2 = (peer, host) if i % 2 else (host, peer)
                    act(r1, "rate", stars=5)
                    act(r2, "rate", stars=4)
            C.setup()
            ledger = host("settlement")
            o = host()["order"]
            diary = t.diary()
            assert not ledger["issues"], ledger["issues"]
            assert ledger["orders"][0]["oid"] == o["id"] == diary["key"] == t.oid
            assert diary["style"] == style
            assert diary["state"] == o["state"]
            assert ledger["wallet"]["locked"] == 0
            assert len(ledger["orders"]) == i + 1
            assert not host("boundary/state")["pending"]
            with C.session(False) as db:
                assert (
                    db.execute("select count(*) from fd_receipts").fetchone()[0]
                    == i + 1
                )
                assert (
                    db.execute(
                        "select sum(avail+locked) - count(*)*100 from tr_wallet"
                    ).fetchone()[0]
                    == 0
                )
                assert db.execute("pragma integrity_check").fetchone()[0] == "ok"
                assert (
                    db.execute("select count(*) from tr_rating").fetchone()[0]
                    == sum(r["status"] == "paid" for r in ledger["orders"]) * 2
                )
            trace = host("trace", {"oid": t.oid})
            assert all(trace["checks"].values()), (scenario, trace["checks"])
            assert trace["held"] == 0
            counts[scenario] += 1
    finally:
        t.doCleanups()
print(dict(counts))
