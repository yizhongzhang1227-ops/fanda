const { chromium } = require("playwright"),
  fs = require("fs"),
  path = require("path"),
  assert = require("node:assert/strict"),
  crypto = require("crypto"),
  { spawn, execFileSync } = require("child_process");
const project = path.resolve(process.argv[2] || "."),
  out = path.resolve(process.argv[3] || "reports/judge-13-14-" + Date.now()),
  count = +(process.env.N || 3);
const sleep = (ms) => new Promise((a) => setTimeout(a, ms));
const meals = [
  "南瓜小米粥",
  "照烧鸡腿饭",
  "葱油拌面",
  "香菇汤面",
  "红糖糍粑",
  "香辣牛肉粉",
  "番茄蛋炒饭",
  "荠菜馄饨",
  "海鲜粥",
  "虾仁蒸饺",
  "鲜菇鸡汤",
  "玉米排骨饭",
  "手撕鸡饭",
  "笋丁蒸包",
  "糖醋里脊",
  "绿豆糕",
  "芋泥麻薯",
  "冬瓜丸子汤",
  "黑椒牛肉饭",
  "豆腐脑",
  "小笼包",
  "清炒藕片",
  "燕麦酸奶",
  "银耳羹",
  "清汤抄手",
  "蛋包饭",
  "小炒肉饭",
  "卤肉饭",
  "三鲜豆皮",
  "糯米鸡",
  "豌豆黄",
  "山药粥",
  "香酥鸡排",
  "桂花酒酿",
  "芹菜猪肉饺",
  "排骨焖饭",
  "红豆米糕",
];
function takeMeal() {
  return meals.splice(crypto.randomInt(meals.length), 1)[0];
}

async function run(n, browser) {
  const port = +(process.env.PORT || 20231) + n - 1,
    url = "http://127.0.0.1:" + port + "/",
    root = path.join(out, "round-" + n),
    db = path.join(root, "private"),
    shots = path.join(root, "screens");
  assert(!fs.existsSync(db), "new output directory required");
  fs.mkdirSync(db, { recursive: true, mode: 0o700 });
  fs.mkdirSync(shots, { recursive: true });
  const menu = Array.from({ length: 7 }, takeMeal),
    report = {
      round: n,
      start: new Date(),
      menu,
      flavor: ["native", "light", "dark"][n - 1],
      checks: [],
      errors: [],
      pass: false,
    };
  await new Promise((resolve, reject) => {
    const probe = require("node:net").createServer();
    probe.on("error", reject);
    probe.listen(port, "127.0.0.1", () => probe.close(resolve));
  });
  const app = spawn("python3", ["-B", "app/fanda.py"], {
    cwd: project,
    env: {
      ...process.env,
      FD3_PORT: String(port),
      FD3_DATA: db,
      JIEXIAN_OFFLINE: "1",
      FANDA_MODEL: "",
      FANDA_API_KEY: "",
      FANDA_API_URL: "",
    },
  });
  app.stdout.on("data", (d) =>
    fs.appendFileSync(path.join(db, "service.log"), d),
  );
  app.stderr.on("data", (d) =>
    fs.appendFileSync(path.join(db, "service.log"), d),
  );
  const p = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  p.setDefaultTimeout(5500);
  await p.route("**/*", (r) =>
    r.request().url().startsWith(url) ? r.continue() : r.abort(),
  );
  p.on("pageerror", (e) => report.errors.push(e.message));
  const flush = () =>
      fs.writeFileSync(
        path.join(root, "report.json"),
        JSON.stringify(report, null, 2),
      ),
    log = (test, result) => {
      report.checks.push({ test, result, time: new Date() });
      flush();
      console.log(n, test, JSON.stringify(result));
    };
  const q = (s) => p.locator(s).first(),
    click = (s) => q(s).click(),
    wait = (s) => q(s).waitFor(),
    hide = (s) => q(s).waitFor({ state: "hidden" }),
    btn = (t) =>
      p
        .getByRole("button", { name: t, exact: typeof t === "string" })
        .first()
        .click(),
    read = (s) => q(s).innerText();
  const api = (name) =>
    p.evaluate(
      async (key) =>
        await (
          await fetch("/api/" + key, {
            method: "POST",
            headers: { "Content-type": "application/json", "X-FD": "3" },
            body: "{}",
          })
        ).json(),
      name,
    );
  const check = async (fn, ms = 6500) => {
    let stop = Date.now() + ms;
    while (Date.now() < stop) {
      if (await fn()) return;
      await sleep(90);
    }
    throw new Error("predicate failed " + fn);
  };
  const go = async (k, s) => {
    await p.goto(url + "#" + k);
    await wait(s);
  };
  const fresh = async (s) => {
    await p.reload();
    await wait(s);
  };
  const shot = async (name) => {
    await sleep(120);
    await p.screenshot({
      path: path.join(shots, name + ".png"),
      fullPage: true,
    });
  };
  const reply = async (k, fn) => {
    let wait = p.waitForResponse((r) => r.url() === url + "api/" + k);
    await fn();
    return (await wait).json();
  };
  const stat = async () => {
    let x = await api("settlement");
    assert.deepEqual(x.issues, []);
    assert(x.orders.every((o) => o.ok));
    assert.equal(
      x.wallet.avail +
        x.wallet.locked +
        x.orders.reduce((sum, o) => sum + o.paid, 0),
      100,
    );
    return x;
  };
  async function order(i, fast = false, denied = "") {
    await go("new", "#brief");
    const item = menu[i];
    await q("#brief").fill("帮我带一份" + item);
    await q(".itemline")
      .getByText(item, { exact: true })
      .or(q(".itemline").filter({ hasText: item }))
      .first()
      .waitFor();
    if (fast) await q("#fastExpiry").check();
    for (let key of ["Pay", "Place", "Meet"]) await q("#jx" + key).check();
    const res = await reply("publish", () => click("#delegate"));
    if (denied) {
      assert(res.error?.includes(denied), JSON.stringify(res.error));
      await check(async () => (await q("#toast").innerText()).includes(denied));
      await shot("拒绝-" + denied);
      return;
    }
    assert(!res.error, res.error);
    await wait("#order");
    const o = (await stat()).orders[0];
    assert.equal(o.status, "held");
    assert.equal(o.item, item);
    assert.equal(o.held, o.cap);
    return o;
  }
  async function caps(one, day) {
    await go("escrow", ".ft-wrap");
    await btn("设置限额");
    for (const [id, v] of [
      ["#cap13", one],
      ["#day13", day],
    ])
      await q(id).fill(String(v));
    await btn("保存限额");
    await hide("#limits13");
    await fresh(".ft-limits");
    const x = await stat();
    assert.equal(x.wallet.onecap, one);
    assert.equal(x.wallet.daycap, day);
  }
  async function accepted() {
    await go("demo", "#duoLocal");
    await click("#duoLocal");
    await click("#duoAccept");
    await btn("确认这次交接");
    await wait("#duoDeliver");
  }
  async function arrive() {
    await click("#duoDeliver");
    await q("#duoOwner")
      .getByText(/确认收餐并转出/)
      .waitFor();
  }
  async function vote(stars, note) {
    await click('[data-star="' + stars + '"]');
    await q("#note").fill(note);
    await btn("提交评价");
    await hide("#modal");
  }
  async function credit() {
    await go("credit", "#creditScore");
    const d = await api("credit");
    assert.equal(d.sample.rows.length, 220);
    const liveScore = d.live.score.score;
    await click('[data-do="tab:rules"]');
    await wait(".cr-rules");
    const txt = await read(".cr-rules");
    assert(txt.includes("70 × 履约率 + 6 × 平均星级"));
    assert(txt.includes("先比较综合分"));
    await shot("14-公开规则");
    await click('[data-do="tab:risk"]');
    await wait(".cr-cases");
    const risks = {};
    for (const [kind, label, vanish] of [
      ["pair", "重复互评", 3],
      ["ring", "循环互评", 3],
      ["rush", "短时集中好评", 4],
    ]) {
      await reply("credit", () => click('[data-do="risk:' + kind + '"]'));
      await sleep(120);
      await wait('[data-do="risk:' + kind + '"][aria-pressed=true]');
      await check(async () =>
        (await read(".cr")).includes(label + " · 命中依据"),
      );
      const choices = p.locator('[data-do^="try:"]'),
        length = await choices.count();
      assert.equal(length, vanish);
      const option = choices.nth(crypto.randomInt(length)),
        id = (await option.getAttribute("data-do")).split(":")[1];
      const trial = await reply("credit", () => option.click());
      await wait('[data-do="reset"]');
      assert.equal(trial.sample.flagged, 10 - vanish);
      assert.equal(trial.live.score.score, liveScore);
      assert.equal(trial.sample.rows.find((x) => x.oid === id).a, 4);
      assert((await read(".cr-hint")).includes(id));
      await shot("14-" + kind);
      const restored = await reply("credit", () => click('[data-do="reset"]'));
      await hide('[data-do="reset"]');
      assert.equal(restored.sample.flagged, 10);
      risks[label] = {
        sample: id,
        prior: length,
        changeTo4: trial.sample.flagged,
        reset: 10,
      };
    }
    await click('[data-do="tab:sample"]');
    await wait("#cr-person");
    const pid = "P" + String(crypto.randomInt(1, 21)).padStart(2, "0");
    const x = await reply("credit", () => q("#cr-person").selectOption(pid));
    const rows = x.sample.rows.filter((r) => !r.flags.length),
      del = rows.filter((r) => r.payee === pid),
      success = del.filter((r) => r.done);
    const stars = rows
      .filter((r) => r.payer === pid || r.payee === pid)
      .map((r) => (r.payee === pid ? r.a : r.b))
      .filter((r) => r !== null);
    const score = Math.round(
      (del.length ? (70 * success.length) / del.length : 49) +
        (stars.length
          ? (6 * stars.reduce((a, b) => a + b, 0)) / stars.length
          : 21),
    );
    assert.equal(x.sample.score.score, score);
    await check(async () => +(await read("#creditScore")) === score);
    for (const [k, n] of [
      ["flag", 10],
      ["fail", x.sample.rows.filter((r) => !r.done).length],
      ["all", 220],
    ]) {
      await reply("credit", () => q("#cr-filter").selectOption(k));
      await sleep(100);
      await p
        .getByText("· " + n + " 单", { exact: true })
        .first()
        .waitFor();
    }
    await click('[data-do="page:8"]');
    assert((await read(".cr-pages")).includes("2 / 28"));
    await click('[data-do="page:-8"]');
    assert((await read(".cr-pages")).includes("1 / 28"));
    await shot("14-样本复算");
    log("14-公开规则、220 单试算、切人、过滤、翻页、3类异常修改与恢复", {
      risks,
      pid,
      score,
    });
  }
  async function lab() {
    await go("escrow", ".ft-wrap");
    const before = await stat();
    await btn("结算规则");
    await wait(".ft-flow");
    await shot("13-结算规则");
    await p.keyboard.press("Escape");
    await btn("结算演练");
    await wait('#lab13 [data-fdt="hold"]');
    const labClick = async (a) => {
      const res = await reply("trust/lab", () =>
        click('#lab13 [data-fdt="' + a + '"]'),
      );
      assert(!res.error, res.error);
      await hide('#lab13 [aria-busy="true"]');
      return res;
    };
    const cap = crypto.randomInt(9, 14),
      points = crypto.randomInt(2, 6);
    for (const [field, v] of [
      ["onecap", 20],
      ["daycap", 100],
    ])
      await q('#lab13 [data-field="' + field + '"]').fill(String(v));
    await labClick("savecaps");
    await labClick("restorecaps");
    const outcomes = {};
    for (const finish of ["timeout", "confirm", "refund", "award"]) {
      await q('#lab13 [data-field="cap"]').fill(String(cap));
      await q('#lab13 [data-field="points"]').fill(String(points));
      let z = await labClick("hold");
      assert.equal(z.lab.locked, cap);
      if (finish !== "timeout") await labClick("accept");
      if (["refund", "award"].includes(finish)) await labClick("dispute");
      z = await labClick(finish);
      assert.equal(z.sum, 100);
      assert.equal(z.lab.locked, 0);
      assert.equal(
        z.examples[0].paid,
        ["award", "confirm"].includes(finish) ? points : 0,
      );
      outcomes[finish] = z.examples[0].status;
    }
    await shot("13-独立结算演练");
    const reset = await labClick("new");
    assert.equal(reset.examples.length, 0);
    await click('[data-fdt="mineview"]');
    await wait('[data-fdt="savecaps"]');
    await btn("回到饭搭账单");
    await wait(".ft-wrap");
    assert.deepEqual((await stat()).wallet, before.wallet);
    log("13-结算演练及主账隔离", { cap, points, outcomes });
  }
  try {
    await check(
      async () =>
        app.exitCode === null &&
        (await fetch(url + "api/status")
          .then((r) => r.ok)
          .catch(() => false)),
      4500,
    );
    await go("overview", ".ws-hero");
    await p.getByRole("combobox", { name: "外观" }).selectOption(report.flavor);
    {
      const first = await order(0, true);
      let begin = Date.now();
      await go("escrow", ".ft-status");
      assert.equal(await read(".ft-status"), "担保中");
      await shot("13-真实超时前");
      await credit();
      await go("overview", ".ws-hero");
      await check(
        async () => (await api("state")).order.state === "expired",
        39000,
      );
      const elapsed = (Date.now() - begin) / 1000;
      await go("escrow", ".ft-status");
      await fresh(".ft-status");
      let x = await stat();
      assert.equal(x.wallet.avail, 100);
      assert.equal(x.orders[0].returned, 6);
      assert.equal(await read(".ft-status"), "已退回");
      await shot("13-真实超时后");
      log("13-未确认真实30秒到期自动退回", {
        oid: first.oid,
        elapsed,
        refund: x.orders[0].returned,
      });
    }
    await lab();
    await require("./later.cjs")({
      n,
      p,
      api,
      stat,
      check,
      btn,
      q,
      click,
      shot,
      wait,
      hide,
      go,
      fresh,
      order,
      caps,
      accepted,
      arrive,
      vote,
      log,
      reply,
      read,
      menu,
      root,
      project,
      db,
    });
    assert.deepEqual(report.errors, []);
    report.pass = true;
  } catch (err) {
    console.error(
      n,
      err.stack,
      (await read("body").catch(() => "")).slice(-650),
    );
    report.failure = err.stack;
    await shot("FAIL").catch(() => {});
  } finally {
    report.end = new Date();
    flush();
    await p.close();
    app.kill("SIGTERM");
  }
  return report.pass;
}
(async () => {
  const browser = await chromium.launch({
    executablePath:
      process.env.QA_CHROME ||
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
  });
  try {
    const ok = await Promise.all(
      Array.from({ length: count }, (_, i) => run(i + 1, browser)),
    );
    if (!ok.every(Boolean)) process.exitCode = 1;
    console.log(ok);
  } finally {
    await browser.close();
  }
})();
