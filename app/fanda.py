"""本机操作台与按需启用的手机角色。仅提供白名单静态资源和职责明确的业务接口。"""

import hashlib
import ipaddress
import json
import os
import secrets
import subprocess
import sys
import threading
import time
import traceback
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import core as C
import delegation
import dispatch
import boundary
from core import (
    ROOT,
    buyer,
    encode,
    llm,
    ok,
    persona,
    session,
    stamp,
    trust,
    whu,
)

ThreadingHTTPServer.request_queue_size = 96
PORT = int(os.environ.get("FD3_PORT", "18616"))
if not 1024 <= PORT <= 65534:
    raise SystemExit("FD3_PORT 必须在 1024 至 65534 之间。")
HOST = "127.0.0.1:" + str(PORT)
ORIGIN = "http://" + HOST
phone = None
pair = {}
mobile = {}
pguard = threading.RLock()


def digest(key):
    return hashlib.sha256(key.encode()).digest()


def lanip():
    """LAN listening is opt-in. Restrict it to a private IPv4 interface."""
    ranges = [
        ipaddress.ip_network(s)
        for s in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")
    ]

    def local(ip):
        return any(ipaddress.ip_address(ip) in net for net in ranges)

    manual = os.environ.get("FANDA_LAN_IP", "").strip()
    if manual:
        return manual if local(manual) else ""
    import socket

    if sys.platform != "darwin":
        try:
            addresses = socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET)
            return next((a[4][0] for a in addresses if local(a[4][0])), "")
        except OSError:
            return ""
    for n in ["en0", "en1", "en2", "en3"]:
        try:
            ip = (
                subprocess.check_output(
                    ["/usr/sbin/ipconfig", "getifaddr", n],
                    stderr=subprocess.DEVNULL,
                    timeout=2,
                )
                .decode()
                .strip()
            )
            if local(ip):
                return ip
        except (OSError, ValueError, subprocess.SubprocessError):
            pass
    return ""


def public_status(slot):
    with pguard:
        if not slot or slot["expires"] <= stamp():
            return None
        fields = ("actor", "expires", "joined", "lan")
        if slot is pair:
            fields += ("oid",)
        return {k: slot[k] for k in fields}


def publicPair():
    return public_status(pair)


def stop_phone():
    """Shut down the shared LAN listener only after the last LAN slot closes."""
    global phone
    if phone:
        old = phone
        phone = None
        old.shutdown()
        old.server_close()


def cleanup():
    # Caller holds pguard. Normal host and loopback-only sessions need no LAN port.
    for slot in (pair, mobile):
        if slot and slot["expires"] <= stamp():
            slot.clear()
    if phone and not (pair.get("lan") or mobile.get("lan")):
        stop_phone()


def invite(slot, pid, wants_lan, oid=None):
    global phone
    with pguard:
        cleanup()
        ip = ""
        if wants_lan:
            if phone:
                ip = phone.server_address[0]
            else:
                ip = lanip()
                if ip:
                    try:
                        phone = ThreadingHTTPServer((ip, PORT + 1), Handler)
                        phone.peeronly = True
                        threading.Thread(
                            target=phone.serve_forever,
                            kwargs={"poll_interval": 0.1},
                            daemon=True,
                        ).start()
                    except OSError:
                        ip = ""
        code = secrets.token_urlsafe(24)
        slot.clear()
        slot.update(
            actor=pid,
            oid=oid,
            expires=stamp() + 1800,
            code=digest(code),
            joined=False,
            lan=bool(ip),
        )
        cleanup()
        route = "/mobile" if slot is mobile else "/peer"
        fragment = route + "#pair=" + code
        base = ("http://" + ip + ":" + str(PORT + 1)) if ip else ORIGIN
        return dict(**public_status(slot), url=base + fragment, local=ORIGIN + fragment)


def drop_disclosures():
    """A new pairing cannot collect a grant from the preceding session."""
    with session() as db:
        for r in db.execute("SELECT oid, peer FROM fd_boundary_zone").fetchall():
            boundary.log(db, r["oid"], r["peer"], "撤销", "expired")
        db.execute("DELETE FROM fd_boundary_zone")


def pair_new(d):
    with pguard:
        ok("actor" not in d, "本单由豚豚自动匹配。")
        with session(False) as db:
            o = C.last(db)
            ok(
                o
                and o["state"] not in C.TERMINAL
                and o["state"] != "talk"
                and o.get("chosen")
                and not C.expired(o)
                and not C.invitation_due(o),
                "暂时没有需要接单方确认的委托。",
            )
            pid = o["chosen"]
            oid = o["id"]
        drop_disclosures()
        response = invite(pair, pid, d.get("lan") is True, oid)
        response.pop("actor", None)
        return response


def check_token(slot, token, lan):
    ok(
        public_status(slot)
        and (not lan or slot["lan"])
        and slot["joined"]
        and secrets.compare_digest(slot["auth"], digest(token)),
        "邀请已失效，请让电脑重新出示二维码。",
    )
    return slot["actor"]


def bind(d, slot, lan):
    with pguard:
        ok(
            public_status(slot)
            and (not lan or slot["lan"])
            and not slot["joined"]
            and secrets.compare_digest(slot["code"], digest(str(d.get("key", "")))),
            "二维码无效或已使用。请重新生成。",
        )
        token = secrets.token_urlsafe(32)
        slot.update(joined=True, auth=digest(token), code=b"")
        return dict(token=token, **public_status(slot))


def visible_pair(o):
    status = publicPair()
    if (
        not status
        or not o
        or status["oid"] != o["id"]
        or status["actor"] != o.get("chosen")
    ):
        return None
    status.pop("actor", None)
    return status


def view(db, guest=None, *, requester=False):
    pid = guest or buyer
    # A helper already reviewing a completed delivery stays on their own
    # order, even when a new request is published by the same buyer.
    o = C.last(db, pair.get("oid") if guest else None)
    state = dict(
        order=C.public_order(o, pid)
        if not guest or (o and pair.get("oid") == o["id"])
        else None,
        time=stamp(),
        actor=pid,
        available=trust.balance(db, pid),
        status=C.stages,
        name=C.names[pid],
    )
    if guest and state["order"] and o["state"] in ("rate", "done", "cancelled"):
        # 接单端仅收到本人汇总，不返回其他订单、评语或他人的信用。
        rows = trust._mainrows(db)
        state["myCredit"] = trust._score(rows, pid, trust.flag(rows))
    if not guest:
        state.update(
            prefs=persona.settings(db, pid),
            draft=C.draft(db),
            spots=whu.spots(),
            model=llm.MODEL if llm.READY else "",
            mobile=public_status(mobile),
        )
        if not requester:
            state.update(pair=visible_pair(o))
    return state


def sweeper():
    while True:
        time.sleep(4)
        with pguard:
            cleanup()


REQUESTER_ENDPOINTS = {
    "/api/state",
    "/api/route",
    "/api/draft",
    "/api/overview",
    "/api/trace",
    "/api/preview",
    "/api/publish",
    "/api/action",
    "/api/history",
    "/api/detail",
    "/api/persona/state",
    "/api/persona/settings",
    "/api/persona/diary",
    "/api/trust/escrow",
    "/api/settlement",
    "/api/credit",
    "/api/trust/credit",
    "/api/trust/limits",
    "/api/trust/lab",
    "/api/trust/review",
}

REQUESTER_ACTIONS = {
    "cancel",
    "lock",
    "pay",
    "dispute",
    "rate",
}


def preferences(path, d):
    """Update authorizations and invalidate a pending invitation in the same transaction."""
    with pguard:
        with session() as db:
            if path == "boundary":
                result = boundary.owner(db, "settings", d)
            else:
                result = persona.handle(db, "/api/persona/settings", d, buyer)
            replacement = C.reassign_blocked(db)
            boundary.clean(db)
            if path == "boundary" and replacement:
                result = boundary.owner(db, "state", {})
        if replacement and pair.get("oid") == replacement["id"]:
            pair.clear()
        if replacement:
            kick(replacement)
        return result


def portal(path, d, key, peerOnly, mobile_key=None):
    """Only an unpaired request on the loopback host is an operator request."""
    if path.startswith("/api/boundary/"):
        route = path[len("/api/boundary/") :]
        if key:

            def check():
                with pguard:
                    ok(
                        mobile_key is None and pair.get("oid") == d.get("oid"),
                        "请使用对应订单。",
                    )
                    return check_token(pair, key, peerOnly)

            pid = check()
            return boundary.helper(route, d, pid, check)
        with pguard:
            ok(not peerOnly or mobile_key is not None, "请先配对。")
            if mobile_key is not None:
                ok(check_token(mobile, mobile_key, peerOnly) == buyer, "请使用发单端。")
            ok(
                route in ("state", "settings", "resolve", "test"),
                "此操作需要本单接单身份。",
            )
            if route == "settings":
                return preferences("boundary", d)
            if route != "test":
                with session() as db:
                    return boundary.owner(db, route, d)
            with session(False) as db:
                enabled = boundary.online(db)
        idx = d.get("index")
        if idx is not None:
            ok(type(idx) == int and 0 <= idx < len(boundary.CASES), "请检查样例。")
            lines = boundary.CASES[idx][1:]
        else:
            lines = d.get("lines")
            ok(type(lines) == list and 1 <= len(lines) <= 4, "请提供一至四条虚构来信。")
        return boundary.probe(lines, enabled)
    if path in ("/api/join", "/api/mobile/join"):
        ok(not key or path == "/api/join", "请使用对应角色的二维码。")
        ok(mobile_key is None or path == "/api/mobile/join", "请使用对应角色的二维码。")
        slot = mobile if path == "/api/mobile/join" else pair
        with pguard:
            if slot is pair:
                with session(False) as db:
                    o = C.last(db)
                    ok(
                        visible_pair(o)
                        and not C.invitation_due(o)
                        and not C.expired(o)
                        and o["state"] not in C.TERMINAL,
                        "上一份邀请已结束，请使用新的接单码。",
                    )
            return bind(d, slot, peerOnly)
    if mobile_key is not None:
        with pguard:
            ok(not key, "不能同时使用两个角色。")
            actor = check_token(mobile, mobile_key, peerOnly)
            ok(path in REQUESTER_ENDPOINTS, "请在电脑端管理设备或进行这项操作。")
            ok(d.get("actor", actor) == actor, "只能以本人身份操作。")
            if path == "/api/action":
                ok(
                    d.get("action") in REQUESTER_ACTIONS,
                    "发单端不能代接单人或裁判操作。",
                )
                d = dict(d, actor=actor)
            return buyer_portal(path, d, requester=True)
    if peerOnly or key:
        with pguard:
            actor = check_token(pair, key, peerOnly)
            if path == "/api/state":
                with session(False) as db:
                    return view(db, actor)
            ok(d.get("actor", actor) == actor, "仅能处理自己的邀请。")
            ok(
                path == "/api/action"
                and d.get("oid") == pair["oid"]
                and d.get("action")
                in ["pass", "propose", "deliver", "rate", "dispute"],
                "当前手机角色无此权限。",
            )
            with session() as db:
                o = C.mutate(db, d, actor)
                answer = view(db, actor)
        kick(o)
        return answer
    if path == "/api/pair":
        return pair_new(d)
    if path == "/api/mobile/pair":
        return invite(mobile, buyer, d.get("lan") is True)
    if path in ("/api/revoke", "/api/mobile/revoke"):
        with pguard:
            slot = mobile if path == "/api/mobile/revoke" else pair
            if slot is pair:
                drop_disclosures()
            slot.clear()
            cleanup()
        return {"ok": True}
    if path == "/api/state":
        with pguard:
            return buyer_portal(path, d)
    return buyer_portal(path, d)


def buyer_portal(path, d, requester=False):
    if path in ("/api/overview", "/api/trace"):
        import overview

        with session(False) as db:
            return (
                overview.overview(db)
                if path == "/api/overview"
                else overview.trace(db, d.get("oid"))
            )
    if path == "/api/persona/settings":
        return preferences("persona", d)
    if path in ("/api/persona/state", "/api/persona/diary"):
        with session(False) as db:
            return persona.handle(db, path, d, buyer)
    if path.startswith("/api/dispatch/"):
        ok(not requester, "只能由本机操作台查看虚构候选。")
        with session(False) as db:
            return dispatch.handle(db, path, d)
    if path == "/api/preview":
        with session(False) as db:
            return delegation.preview(db, d.get("brief"))
    if path == "/api/state":
        with session(False) as db:
            return view(db, requester=requester)
    if path == "/api/credit":
        import credit

        with session(False) as db:
            return credit.report(db, buyer, d)
    if path == "/api/settlement":
        import settlement

        with session() as db:
            return settlement.statement(db, buyer)
    if path == "/api/history":
        with session(False) as db:
            arr = []
            for row in db.execute(
                "select data from fd_orders order by rowid desc limit 60"
            ):
                o = json.loads(row[0])
                arr.append(C.public_order(o, buyer))
            return {"orders": arr}
    if path == "/api/detail":
        with session(False) as db:
            order = C.last(db, str(d.get("oid", "")))
            return C.public_order(order, buyer) or {}
    if path == "/api/publish" or path == "/api/action":
        with pguard:
            with session() as db:
                if path == "/api/publish":
                    prev = C.last(db)
                    if "case" in d:
                        ok(not requester, "请在本机核对派单。")
                    original, signature = C.requests_store.lookup(db, d)
                    if original:
                        response = view(db, requester=requester)
                        response["replayedOrder"] = original
                        return response
                    if "case" in d:
                        o = dispatch.publish(db, d)
                    else:
                        o = delegation.publish(db, d)
                    if signature:
                        db.execute(
                            "UPDATE fd_receipts SET fingerprint=? WHERE oid=?",
                            (signature, o["id"]),
                        )
                    if not (
                        prev
                        and prev["state"] == "rate"
                        and visible_pair(prev)
                        and pair["joined"]
                    ):
                        pair.clear()
                else:
                    ok(d.get("actor", buyer) == buyer, "接单人须从自己的设备确认。")
                    ok(
                        d.get("action") in REQUESTER_ACTIONS
                        or (
                            not requester
                            and d.get("action") in ("resolve_pay", "resolve_refund")
                        ),
                        "当前操作不可用。",
                    )
                    o = C.mutate(db, d, buyer, admin=not requester)
                answer = view(db, requester=requester)
        kick(o)
        return answer
    with session() as db:
        if path == "/api/draft":
            value = d.get("value", {})
            brief = value.get("brief", "") if isinstance(value, dict) else ""
            ok(isinstance(brief, str) and len(brief) <= 160, "草稿过长。")
            o = C.last(db)
            # A delayed save from a previous form must never reappear after publish.
            anchor = o["id"] if o else None
            if d.get("baseOrder") != anchor:
                return {"ok": False, "stale": True}
            if not o or C.ready_for_order(o) or d.get("next") is True:
                C.putdraft(
                    db, "main", dict(value={"brief": brief}, stamp=d.get("stamp"))
                )
            return {"ok": True}
        if path == "/api/route":
            row = whu.route(d["start"], d["end"])
            return row
        if path.startswith("/api/trust/"):
            return trust.handle(db, path, d, buyer)
    raise ValueError("未注册的请求。")


active = set()
joblock = threading.Lock()


def kick(o):
    if o.get("state") != "talk" or not o.get("run"):
        return
    sig = (o["id"], o["run"])
    with joblock:
        if sig in active:
            return
        active.add(sig)

    def go():
        try:
            C.run_job(*sig)
        finally:
            with joblock:
                active.discard(sig)

    threading.Thread(target=go, daemon=True).start()


class Handler(BaseHTTPRequestHandler):
    timeout = 15

    def log_message(self, *args):
        pass

    def restrict(self):
        self.ph = bool(getattr(self.server, "peeronly", False))
        self.host = "%s:%d" % self.server.server_address
        return self.headers.get("Host") == self.host

    def send(self, v, kind="application/json; charset=utf-8", code=200):
        raw = v if isinstance(v, bytes) else encode(v).encode()
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header(
            "Permissions-Policy", "geolocation=(), microphone=(), camera=()"
        )
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self';object-src 'none';script-src 'self' 'unsafe-inline';style-src 'self' 'unsafe-inline';connect-src 'self';img-src 'self' blob: data:;base-uri 'none';frame-ancestors 'none';form-action 'self'",
        )
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        try:
            self.wfile.write(raw)
        except OSError:
            pass

    def err(self, m, code=400):
        return self.send({"error": m}, code=code)

    def do_GET(self):
        if not self.restrict():
            return self.err("无权访问", 403)
        if self.path == "/api/status" and not self.ph:
            return self.send(
                {
                    "app": "fanda-personal",
                    "model": bool(llm.READY),
                    "newOrder": True,
                    "settlement": 13,
                    "credit": 14,
                    "dispatch": 15,
                    "boundary": 12,
                    "diary": 16,
                    "suite": "1.0.1",
                }
            )
        if self.path == "/" and self.ph:
            return self.err("请扫码进入。", 403)
        path = {
            "/": "index.html",
            "/peer": "index.html",
            "/mobile": "index.html",
            "/favicon.ico": "logo.svg",
        }.get(self.path, self.path[1:])
        if path not in [
            "index.html",
            "overview.js",
            "suite.css",
            "assets/ride.svg",
            "app.js",
            "personal.css",
            "app.css",
            "mobile.css",
            "mobile.js",
            "whu.css",
            "whu.js",
            "credit.js",
            "credit.css",
            "dispatch.js",
            "dispatch.css",
            "boundary.js",
            "boundary.css",
            "assets/jiexian.png",
            "settlement.js",
            "settlement.css",
            "trust.css",
            "trust.js",
            "persona.css",
            "persona.js",
            "diary.js",
            "diary-art.js",
            "diary.css",
            "assets/poster.svg",
            "assets/qr.js",
            "logo.svg",
        ]:
            return self.err("未找到", 404)
        f = ROOT / path
        if not f.is_file():
            return self.err("未找到", 404)
        ct = {
            ".svg": "image/svg+xml",
            ".html": "text/html; charset=utf-8",
            ".css": "text/css; charset=utf-8",
            ".js": "text/javascript; charset=utf-8",
            ".png": "image/png",
        }[f.suffix]
        return self.send(f.read_bytes(), ct)

    def do_POST(self):
        if (
            not self.restrict()
            or self.headers.get("Origin") != "http://" + self.host
            or self.headers.get("X-FD") != "3"
            or self.headers.get_content_type() != "application/json"
        ):
            return self.err("只允许本页面发起请求。", 403)
        try:
            n = int(self.headers.get("Content-Length", 0))
            ok(0 < n < 200000, "请求长度不正确")
            d = json.loads(self.rfile.read(n))
            ok(isinstance(d, dict), "请求体格式不正确")
            if "X-Role" in self.headers and not self.headers.get("X-Role"):
                return self.err("接单端未配对。", 403)
            v = portal(
                self.path,
                d,
                self.headers.get("X-Role", ""),
                self.ph,
                self.headers.get("X-Mobile"),
            )
            return self.send(v)
        except (llm.Issue, ValueError) as e:
            return self.err(str(e)[:150])
        except (KeyError, IndexError, TypeError, RecursionError, OverflowError):
            return self.err("请核对必填项和授权范围。")
        except Exception:
            print(
                "业务请求异常，事务已结束。请检查本机数据和服务状态。", file=sys.stderr
            )
            return self.err("操作未完成，请刷新确认原有状态。", 500)


def main():
    try:
        server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    except OSError:
        try:
            with urllib.request.urlopen(ORIGIN + "/api/status", timeout=2) as r:
                if json.load(r).get("suite") != "1.0.1":
                    raise ValueError()
        except Exception:
            sys.exit("端口已被其他服务占用，请指定 FD3_PORT。")
        if "--open" in sys.argv:
            webbrowser.open(ORIGIN + "/#overview")
        return
    C.setup()
    with session(False) as db:
        kick(C.last(db) or {})
    for f in [sweeper, C.clockwork]:
        threading.Thread(target=f, daemon=True).start()
    print("饭搭 · 校园互助　" + ORIGIN, flush=True)
    if "--open" in sys.argv:
        threading.Timer(0.4, webbrowser.open, args=[ORIGIN + "/#overview"]).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        stop_phone()
        server.server_close()


if __name__ == "__main__":
    main()
