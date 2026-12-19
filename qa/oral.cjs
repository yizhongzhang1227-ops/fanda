"use strict";
const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  { spawn } = require("node:child_process");
const root = path.resolve(process.argv[2] || "."),
  out = path.resolve(process.argv[3] || "oral"),
  inputs = require("./briefs.json");
fs.mkdirSync(out, { recursive: true });
async function run(b, n) {
  const port = 20253 + n,
    base = "http://127.0.0.1:" + port + "/",
    dir = path.join(out, "run" + n);
  const db = path.join(dir, "private");
  fs.mkdirSync(dir);
  fs.mkdirSync(db, { mode: 0o700 });
  const proc = spawn(
    process.env.QA_PYTHON || "python3",
    ["-B", "app/fanda.py"],
    {
      cwd: root,
      env: {
        ...process.env,
        FD3_PORT: String(port),
        FD3_DATA: db,
        JIEXIAN_OFFLINE: "1",
        JIEXIAN_URL: "",
        JIEXIAN_KEY: "",
        FANDA_API_KEY: "",
        FANDA_MODEL: "",
        FANDA_API_URL: "",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  for (const s of [proc.stdout, proc.stderr])
    s.on("data", (d) => fs.appendFileSync(path.join(db, "server.log"), d));
  const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
  p.setDefaultTimeout(6000);
  const q = (s) => p.locator(s).first(),
    clock = (m) =>
      String(Math.floor(m / 60)).padStart(2, "0") +
      ":" +
      String(m % 60).padStart(2, "0");
  const log = {
    started: new Date().toISOString(),
    round: n,
    accepted: [],
    rejected: [],
    passed: false,
  };
  try {
    await p.waitForTimeout(600);
    if (proc.exitCode !== null) throw Error("startup failed");
    await p.goto(base + "#dispatch");
    await q("#d-go").waitFor();
    await p.getByRole("button", { name: "一句话填单" }).click();
    for (const j of inputs.bad.keys()) {
      const brief = inputs.bad[(j + 5 * (n - 1)) % inputs.bad.length];
      await q("#d-text").fill(brief);
      const response = p.waitForResponse((r) =>
        r.url().endsWith("/api/dispatch/parse"),
      );
      await q("#d-parse").click();
      const r = await response;
      assert.equal(r.status(), 400);
      const data = await r.json();
      await p.waitForFunction(
        (t) => document.querySelector("#d-err")?.textContent === t,
        data.error,
      );
      log.rejected.push({ brief, message: data.error });
      if (j === 0) await p.screenshot({ path: path.join(dir, "invalid.png") });
    }
    for (const j of inputs.ok.keys()) {
      if (j) await p.getByRole("button", { name: "一句话填单" }).click();
      const [brief, item, dest, deadline, points] =
        inputs.ok[(j + 5 * (n - 1)) % inputs.ok.length];
      await q("#d-text").fill(brief);
      const response = p.waitForResponse((r) =>
        r.url().endsWith("/api/dispatch/parse"),
      );
      await q("#d-parse").click();
      const r = await response;
      assert.equal(r.status(), 200);
      await q("#modal").waitFor({ state: "hidden" });
      await q("#d-preview .d-lead").waitFor();
      for (const [field, t] of Object.entries({
        item,
        dest,
        deadline: clock(deadline),
        points: String(points),
      }))
        assert.equal(await q("#d-form [name=" + field + "]").inputValue(), t);
      log.accepted.push({
        brief,
        item,
        dest,
        deadline: clock(deadline),
        points,
      });
      if (j === 0)
        await p.screenshot({
          path: path.join(dir, "parsed.png"),
          fullPage: true,
        });
    }
    await p.goto(base + "#overview");
    await q(".ws-empty").waitFor();
    log.passed = true;
  } catch (e) {
    console.error(n, e.stack);
    log.error = e.message;
    await p.screenshot({ path: path.join(db, "failure.png") });
  } finally {
    log.finished = new Date().toISOString();
    fs.writeFileSync(path.join(dir, "oral.json"), JSON.stringify(log, null, 2));
    console.log(n, log.accepted.length, log.rejected.length, log.passed);
    await p.close();
    proc.kill("SIGTERM");
  }
  return log.passed;
}
(async () => {
  const b = await chromium.launch({
    executablePath:
      process.env.QA_CHROME ||
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
  });
  try {
    const ok = await Promise.all([1, 2, 3].map((n) => run(b, n)));
    if (!ok.every(Boolean)) process.exitCode = 1;
  } finally {
    await b.close();
  }
})();
