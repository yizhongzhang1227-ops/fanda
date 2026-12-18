# Fanda

[中文说明](README.md) · [MIT](LICENSE)

Fanda is a local-first campus meal pickup demo. A requester and a volunteer each have an assistant. Their assistants compare time windows, walking detours and virtual credits. Both people approve the proposed terms before handoff. The requester confirms receipt before credits move.

## Run

Use Python 3.9+ and a modern browser. The Python server uses only the standard library.

```bash
git clone https://github.com/yizhongzhang1227-ops/fanda.git
cd fanda
python3 app/fanda.py --open
```

Open [the console](http://127.0.0.1:18213/) if the browser does not launch. On Windows, use `py -3` in place of `python3`. The interface is in Chinese. Stop the server with Ctrl+C.

Pick the default noodle request, keep local rules selected and review the task. Authorize the meeting, public pickup point and credit hold. Switch to a candidate or use the two-window mode. Approve the proposed terms as each person, mark the food as handed over and confirm receipt. Review the ledger and export the anonymous journal card.

## Configuration

Local rules work without an API key. To opt into a model, configure `FANDA_API_URL` (full Chat Completions endpoint), `FANDA_MODEL` and, if needed, `FANDA_API_KEY` in the server environment. Restart the server, then select the model in the interface. Only choose a trusted provider. This sends the fictional request, selected preferences, offers and public handoff details to that provider. The application uses a custom agent messaging format and centrally coordinates separate model calls.

`FD3_DATA` selects the SQLite state directory. `FD3_PORT` selects the loopback port. A one-use invite can pair a second browser on a trusted LAN using HTTP on the next port. Use `FANDA_LAN_IP` to select a private IPv4 address if automatic detection fails.

## Scope

The app simulates a single active order, 20 fictional volunteers, virtual credits and a schematic graph of 12 campus locations. It is an independent demonstration, unaffiliated with Wuhan University. Walk times are estimates. Do not use real personal data or expose the service to the public internet.

Run `python3 -m unittest discover -s tests -v` to check the local workflow. The bundled QR code generator retains its [MIT notice](app/assets/QR-LICENSE.txt).
