# Fanda · Personal assistants

[中文](README.md) · [Protocol](docs/protocol.md) · [Campus map](docs/campus.md) · [MIT](LICENSE)

Fanda is a local campus meal pickup demo. A request such as “帮我带一份热干面” uses preferences stored in SQLite. Individual assistants check route, availability, effort, credit and point limits in the background. A participant sees only the relevant outcome.

Run `python3 -B app/fanda.py --open` with Python 3.9+ and open [the desktop dashboard](http://127.0.0.1:18215/). The UI is in Chinese. Keep the server running. The default build works offline.

1. Save preferences in 我的助手, including pickup, public meeting point, taste, latest arrival, virtual point ceiling and priority.
2. Enter the meal in 帮我带饭. Review the generated summary and authorize sharing public stops, requesting a meeting and holding the maximum virtual points.
3. When the selected helper needs to respond, open 接单演示 on the desktop and choose a second local window or a dedicated QR code. The helper may accept or decline. A decline or a missed invitation triggers automatic rematching. Each invitation has a separate helper identity.
4. The requester confirms the single arrangement. The helper reports delivery, then the requester confirms receipt to release the agreed points. The unused balance is refunded. Both participants can review one another. A dispute pauses settlement.
5. To use the requester view on your phone, use 手机发单. The two roles require different one-time codes. Use a trusted local network only. The LAN port uses HTTP and opens on demand. Pairing expires after 30 minutes and is reset on restart.

The demo uses fictitious participants, virtual points and an illustrative Wuhan University walking graph. It has no campus affiliation or live tracking. The custom message format coordinates agents inside one local service.

The default port is 18215. FD3_PORT and FD3_DATA override the port and data directory. Persistent records use the FandaPersonal directory under Application Support on macOS, Local AppData on Windows, or fanda-personal under the XDG data home on Linux.

Optionally set FANDA_API_URL, FANDA_MODEL and the provider’s FANDA_API_KEY in the server environment, restart and opt in under 我的助手. The model receives structured time and point proposals. Local constraints apply even when a model is enabled. A failed model response falls back to local processing. Never publish credentials or local databases.

Run `python3 -B -m unittest discover -s tests -v` to test using temporary data. Use `python3 tools/report.py --db /path/to/campus.sqlite3` to produce private read-only snapshots. The QR library includes its [upstream license](app/assets/QR-LICENSE.txt).
