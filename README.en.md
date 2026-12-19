# Fanda · Campus matching and dispatch (T02 #15)

Run `python3 -B app/fanda.py --open` and open [Dispatch](http://127.0.0.1:18315/#dispatch). The operator can edit ten fictional requests, inspect weighted scores, simulate declines, or publish an order to the paired roles. Each batch has at most three distinct helpers. The offline simulation and confirmed orders have separate reports. See the [Chinese guide](第15题-一页说明.pdf).

## Credit module

Open [Credit](http://127.0.0.1:18315/#credit) after starting Fanda. Each side rates a paid order once. Both ratings remain sealed until both parties submit. The score uses 70 times the fulfillment ratio plus 6 times the mean stars received. The demonstration isolates 220 synthetic orders from live local data. No AI model runs in the scoring engine. See the [rules](第14题-信用规则.pdf).

# Fanda · Personal assistants

[中文](README.md) · [Protocol](docs/protocol.md) · [Campus map](docs/campus.md) · [MIT](LICENSE)

Fanda is a local campus meal pickup demo. A request such as “帮我带一份热干面” uses preferences stored in SQLite. Individual assistants check route, availability, effort, credit and point limits in the background. A participant sees only the relevant outcome.

[Demo walkthrough](手机与导师演示.md) · [New order on mobile](手机新开订单入口.png) · [Screenshots](五张实测截图/)

![Requester and helper views in the same local demo](docs/dual-demo.png)

Run `python3 -B app/fanda.py --open` with Python 3.9+ and open [the desktop dashboard](http://127.0.0.1:18315/). The UI is in Chinese. Keep the server running. The default build works offline.

1. Save preferences in 我的助手, including pickup, public meeting point, taste, latest arrival, virtual point ceiling and priority.
2. Open [the desktop demo](http://127.0.0.1:18315/index.html#demo). Pair the requester phone and select 带饭 → ＋ 新开订单 on the phone. Enter the meal. Review the generated summary and authorize sharing public stops, requesting a meeting and holding the maximum virtual points.
3. When the invitation arrives, click 用电脑接单 on the right side of the desktop demo, or use a separate QR code for the helper. The helper may accept or decline. A decline or a missed invitation triggers automatic rematching. Each invitation has a separate helper identity.
4. The requester confirms the single arrangement. The helper reports delivery, then the requester confirms receipt to release the agreed points. The unused balance is refunded. Both participants can review one another. Once the requester confirms receipt, they can start a new order without waiting for both reviews. A dispute pauses settlement.
5. To use the requester view on your phone, use 手机发单. The two roles require different one-time codes. Use a trusted local network only. The LAN port uses HTTP and opens on demand. Pairing expires after 30 minutes and is reset on restart.

The demo uses fictitious participants, virtual points and an illustrative Wuhan University walking graph. It has no campus affiliation or live tracking. The custom message format coordinates agents inside one local service.

The default port is 18315. FD3_PORT and FD3_DATA override the port and data directory. Persistent records use the FandaPersonal/dispatch15 directory under Application Support on macOS, Local AppData on Windows, or fanda-personal under the XDG data home on Linux.

Optionally set FANDA_API_URL, FANDA_MODEL and the provider’s FANDA_API_KEY in the server environment, restart and opt in under 我的助手. The model receives structured time and point proposals. Local constraints apply even when a model is enabled. A failed model response falls back to local processing. Never publish credentials or local databases.

Run `python3 -B -m unittest discover -s tests -v` to test using temporary data. Use `python3 tools/report.py --db /path/to/campus.sqlite3` to produce private read-only snapshots. The QR library includes its [upstream license](app/assets/QR-LICENSE.txt).
