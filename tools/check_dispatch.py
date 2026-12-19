"""Evaluate synthetic routes without accessing user data. Run from the checkout."""
import os
import sys
import tempfile
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "app"))


def main():
    with tempfile.TemporaryDirectory() as home:
        os.environ.update(FD3_DATA=home, FANDA_MODEL="", FANDA_API_URL="", FANDA_API_KEY="")
        import core as C
        import dispatch
        C.setup()
        with C.session(False) as db:
            roster = C.people(db)
            for minutes in (35, 15):
                counts = Counter()
                for a in ("cafeteria", "lake", "mei"):
                    for b in C.spots:
                        if b == a:
                            continue
                        for now in (695, 730, 1030):
                            case = dict(item="豆浆", pickup=a, dest=b, points=5,
                                        now=now, deadline=now+minutes)
                            r = dispatch.trial(db, case, roster, suggest=True)
                            if r["winner"]:
                                counts["模拟接单"] += 1
                            elif r["eligible"]:
                                counts["候选均婉拒"] += 1
                            else:
                                counts["无符合者"] += 1
                                if r["alternatives"]:
                                    counts["无符合者且可建议改动"] += 1
                            assert all(1 <= len(g["people"]) <= 3 for g in r["groups"])
                print(minutes, "分钟 / 99 条", dict(counts))


if __name__ == "__main__":
    main()
