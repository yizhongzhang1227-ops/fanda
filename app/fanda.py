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

ThreadingHTTPServer.request_queue_size = 96
import core as C
from core import (
    ROOT,
    bargain,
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

PORT = int(os.environ.get("FD3_PORT", "18213"))
if not 1024 <= PORT <= 65534:
    raise SystemExit("FD3_PORT 必须在 1024 至 65534 之间。")
HOST = "127.0.0.1:" + str(PORT)
ORIGIN = "http://" + HOST
phone = None
pair = {}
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


def publicPair():
    if not pair or pair["expires"] <= stamp():
        return None
    return {k: pair[k] for k in ("actor", "expires", "oid", "joined", "lan")}


def stop_phone():
    global phone
    if phone:
        old = phone
        phone = None
        threading.Thread(
            target=lambda: (old.shutdown(), old.server_close()), daemon=True
        ).start()


def pair_new(d):
    global phone
    with pguard:
        pid = d.get("actor")
        ok(pid in C.names and pid != buyer, "请选择一位模拟接单同学。")
        with session(False) as db:
            o = C.last(db)
            if o and o["state"] not in C.TERMINAL:
                ok(
                    C.participant(o, pid)
                    and pid not in o["rejected"]
                    and (o["state"] in ("talk", "options") or o["chosen"] == pid),
                    "此角色未受邀或已退出本单。",
                )
                oid = o["id"]
            else:
                oid = None
        ip = lanip() if d.get("lan") is True else ""
        if phone and phone.server_address[0] != ip:
            stop_phone()
        if ip and not phone:
            try:
                phone = ThreadingHTTPServer((ip, PORT + 1), Handler)
                phone.peeronly = True
                threading.Thread(target=phone.serve_forever, daemon=True).start()
            except OSError:
                ip = ""
        code = secrets.token_urlsafe(24)
        pair.clear()
        pair.update(
            actor=pid,
            oid=oid,
            expires=stamp() + 1800,
            code=digest(code),
            joined=False,
            lan=bool(ip),
        )
        url = (
            ("http://" + ip + ":" + str(PORT + 1) if ip else ORIGIN)
            + "/peer#pair="
            + code
        )
        return dict(**publicPair(), url=url, local=ORIGIN + "/peer#pair=" + code)


def check_peer(token):
    ok(
        publicPair() and pair.get("auth") == digest(token) and pair["joined"],
        "邀请已失效，请让电脑重新出示二维码。",
    )
    return pair["actor"]


def bind_peer(d):
    with pguard:
        ok(
            publicPair()
            and not pair["joined"]
            and pair.get("code") == digest(str(d.get("key", ""))),
            "二维码无效或已使用。请重新生成。",
        )
        token = secrets.token_urlsafe(32)
        pair.update(joined=True, auth=digest(token), code=b"")
        return dict(token=token, **publicPair())


def info(o, pid):
    if not o:
        return None
    if not pid:
        return o
    if pair.get("oid") != o["id"]:
        return None
    p = C.participant(o, pid)
    if not p:
        return None
    data = {
        k: o.get(k)
        for k in ["id", "state", "rev", "created", "expires", "batch", "updated"]
    }
    data["task"] = {
        k: v
        for k, v in o["task"].items()
        if k
        in [
            "item",
            "pickup",
            "dest",
            "fromName",
            "toName",
            "now",
            "deadline",
            "ideal",
            "points",
            "target",
        ]
    }
    data["pool"] = [p]
    data["offers"] = {pid: o["offers"].get(pid)}
    data["chosen"] = pid if o.get("chosen") == pid else None
    data["rejected"] = [pid] if pid in o["rejected"] else []
    data["messages"] = [m for m in o["messages"] if pid in (m["from"], m["to"])]
    data["deal"] = o["deal"] if data["chosen"] else None
    data["ratings"] = {
        k: v
        for k, v in o["ratings"].items()
        if k == pid or (o["state"] == "done" and data["chosen"])
    }
    if (o["state"] not in ["talk", "options"] and not data["chosen"]) or data[
        "rejected"
    ]:
        data["state"] = "closed"
    return data


def view(db, guest=None):
    pid = guest or buyer
    o = C.last(db)
    state = dict(
        order=info(o, guest),
        profile=C.person(db, pid),
        pair=publicPair(),
        time=stamp(),
        actor=pid,
        available=trust.balance(db, pid),
        status=C.stages,
        model=llm.MODEL if not guest and llm.READY else "",
        spots=whu.spots(),
        name=C.names[pid],
    )
    if not guest:
        prefs = persona.settings(db, pid)
        last3 = [
            json.loads(r[0])["task"]["pref"]
            for r in db.execute(
                "SELECT data FROM fd_orders ORDER BY rowid DESC LIMIT 12"
            )
            if json.loads(r[0])["state"] == "done"
        ][:3]
        hint = (
            last3[0]
            if len(last3) == 3
            and len(set(last3)) == 1
            and prefs["preference"] != last3[0]
            else ""
        )
        state.update(prefs=prefs, draft=C.draft(db), names=C.names, suggestion=hint)
    return state


def sweeper():
    while True:
        time.sleep(4)
        with pguard:
            if pair and not publicPair():
                pair.clear()
                stop_phone()


def portal(path, d, key, peerOnly):
    if path == "/api/join":
        return bind_peer(d)
    if peerOnly or key:
        with pguard:
            actor = check_peer(key)
            if path == "/api/state":
                with session(False) as db:
                    return view(db, actor)
            if path == "/api/plan":
                ok(not pair["oid"], "本单已开始，行程更新请重新配对。")
                with session() as db:
                    return C.saveperson(db, actor, d)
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
    if path == "/api/revoke":
        with pguard:
            pair.clear()
            stop_phone()
        return {"ok": True}
    if path == "/api/parse":
        ok(llm.READY, "未配置模型服务")
        brief = llm.text(d.get("brief"), 160)
        with session(False) as db:
            ok(C.guard(db, "P01", buyer, brief)["ok"], "含有隐私或敏感话题，未发送。")
        return bargain.parse(brief, C.spots)
    if path == "/api/state":
        with session(False) as db:
            return view(db)
    if path == "/api/history":
        with session(False) as db:
            arr = []
            for row in db.execute(
                "select data from fd_orders order by rowid desc limit 60"
            ):
                o = json.loads(row[0])
                arr.append(
                    {
                        k: o.get(k)
                        for k in ["id", "task", "state", "chosen", "created", "deal"]
                    }
                )
            return {"orders": arr}
    if path == "/api/detail":
        with session(False) as db:
            return C.last(db, str(d.get("oid", ""))) or {}
    if path == "/api/publish" or path == "/api/action":
        with pguard:
            with session() as db:
                if path == "/api/publish":
                    prev = C.last(db)
                    if (
                        prev
                        and d.get("request")
                        and d.get("request") == prev.get("request")
                    ):
                        return view(db)
                    o = C.launch(db, d)
                    if publicPair() and not pair["oid"]:
                        pair["oid"] = o["id"]
                else:
                    pid = d.get("actor")
                    ok(pid in C.names, "无此角色。")
                    if (
                        publicPair()
                        and pair["joined"]
                        and pid == pair["actor"]
                        and d.get("oid") == pair["oid"]
                    ):
                        raise ValueError(
                            "这个角色已在手机上，请使用手机操作或先解除配对。"
                        )
                    o = C.mutate(db, d, pid, admin=pid == buyer)
                answer = view(db)
        kick(o)
        return answer
    with session() as db:
        if path == "/api/draft":
            C.putdraft(db, "main", d)
            return {"ok": True}
        if path == "/api/people":
            return {"people": C.people(db)}
        if path == "/api/plan":
            pid = d.get("actor")
            ok(pid in C.names and pid != buyer, "请选择虚拟同学。")
            if publicPair() and pair["joined"] and pid == pair["actor"]:
                raise ValueError("此角色已配对，请在手机上调整。")
            return C.saveperson(db, pid, d)
        if path == "/api/route":
            row = whu.route(d["start"], d["end"])
            return row
        if path.startswith("/api/map/"):
            blocked = persona.settings(db, buyer)["blocked"]
            rows = C.people(db)
            for p in rows:
                p["blocked"] = (
                    p["id"] in blocked
                    or buyer in persona.settings(db, p["id"])["blocked"]
                )
            return whu.handle(path, d, rows)
        if path.startswith("/api/trust/"):
            return trust.handle(db, path, d, buyer)
        if path.startswith("/api/persona/"):
            return persona.handle(db, path, d, buyer)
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
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self';object-src 'none';script-src 'self' 'unsafe-inline';style-src 'self' 'unsafe-inline';connect-src 'self';img-src 'self' blob: data:;base-uri 'none';frame-ancestors 'none'",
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
            return self.send({"app": "fanda-community", "model": bool(llm.READY)})
        if self.path == "/" and self.ph:
            return self.err("请扫码进入。", 403)
        path = {
            "/": "index.html",
            "/peer": "index.html",
            "/favicon.ico": "logo.svg",
        }.get(self.path, self.path[1:])
        if path not in [
            "index.html",
            "app.js",
            "app.css",
            "whu.css",
            "whu.js",
            "trust.css",
            "trust.js",
            "persona.css",
            "persona.js",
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
            v = portal(self.path, d, self.headers.get("X-Role", ""), self.ph)
            return self.send(v)
        except (llm.Issue, ValueError) as e:
            return self.err(str(e)[:150])
        except (KeyError, IndexError, TypeError):
            traceback.print_exc()
            return self.err("请核对必填项和授权范围。")
        except Exception:
            traceback.print_exc()
            return self.err("操作未完成，请刷新确认原有状态。", 500)


def main():
    try:
        server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    except OSError:
        try:
            with urllib.request.urlopen(ORIGIN + "/api/status", timeout=2) as r:
                if json.load(r).get("app") != "fanda-community":
                    raise ValueError()
        except Exception:
            sys.exit("端口已被其他服务占用，请指定 FD3_PORT。")
        if "--open" in sys.argv:
            webbrowser.open(ORIGIN)
        return
    C.setup()
    for f in [sweeper, C.clockwork]:
        threading.Thread(target=f, daemon=True).start()
    print("饭搭 3　" + ORIGIN, flush=True)
    if "--open" in sys.argv:
        threading.Timer(0.4, webbrowser.open, args=[ORIGIN]).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        stop_phone()
        server.server_close()


if __name__ == "__main__":
    main()
