# Fanda 1.0.1 · Local campus assistance

[Chinese guide](README.md) · [Protocol](docs/protocol.md) · [Architecture](docs/architecture.md) · [Recovery](docs/ops.md)

From the extracted project root, run `python3 -B app/fanda.py --open` with Python 3.9+ and a modern browser. Open [Overview](http://127.0.0.1:18616/#overview) or the [two-role demo](http://127.0.0.1:18616/#demo). The interface is in Chinese. Run `python3 -B qa/check.py` for isolated offline checks. With the service running, use `python3 -B tools/ops.py health`.

One requester coordinates with 20 simulated helpers through a single Python service and a local SQLite database. Proposals are advisory. Both people confirm before handoff. The owner checks delivery before releasing virtual points or requests a review. Ratings remain blind until both submit. The diary summarizes the order and exports an anonymous PNG. Fresh desktop installations with a configured endpoint or SAIG adapter default to DeepSeek V4.1 Flash 1214 (deepseek-v4.1-flash-1214) for proposals. Saved choices persist. Message risk classification requires separate consent. Set FANDA_OFFLINE=1 before launch for local rules only. The public web demo always uses local rules.

Use only fictional information and a trusted demonstration network. The host is the operator. This build has no production identity service, real payments, public TLS endpoint or tenant isolation. The illustrated porpoise characters are reserved for this challenge and may not be used commercially.
