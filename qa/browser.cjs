// Run in an isolated database. Requires Node >= 18 and Playwright (Chromium or installed Chrome).
// node qa/browser.cjs [project root] [parent directory for a new run]
"use strict";
const { chromium } = require("playwright");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const assert = require("node:assert/strict");
const path = require("node:path");
const net = require("node:net");
const { setTimeout: pause } = require("node:timers/promises");
const root = path.resolve(process.argv[2] || path.join(__dirname, ".."));
const output = path.resolve(
  process.argv[3] || path.join(root, "reports", "qa"),
);
const port = +(process.env.QA_PORT || 19678);
const base = "http://127.0.0.1:" + port + "/";
const origin = new URL(base).origin;
assert(Number.isInteger(port) && port >= 1024 && port <= 65534);
assert(
  fs.existsSync(path.join(root, "app/fanda.py")),
  "Specify the Fanda project root",
);
fs.mkdirSync(output, { recursive: true });
const run = fs.mkdtempSync(path.join(output, "fanda-"));
const db = path.join(run, "local-only");
fs.mkdirSync(db, { mode: 0o700 });
const artifacts = path.join(run, "screens");
fs.mkdirSync(artifacts);
const report = {
  passed: false,
  started: new Date().toISOString(),
  offline: true,
  steps: [],
  widths: [],
  errors: [],
};
console.log("Run folder:", run);
const log = (name, result) => {
  report.steps.push({ name, result });
  console.log(name, JSON.stringify(result));
};
let server,
  browser,
  stage = "start",
  current;
async function until(fn, message, budget = 8000) {
  const end = Date.now() + budget;
  do {
    const v = await fn();
    if (v) return v;
    await pause(90);
  } while (Date.now() < end);
  throw Error(message);
}
async function boot() {
  // Do not use a port already serving someone's real workspace.
  await new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once("error", reject);
    s.listen(port, "127.0.0.1", () => s.close(resolve));
  });
  const env = {
    ...process.env,
    FD3_DATA: db,
    FD3_PORT: String(port),
    FANDA_MODEL: "",
    FANDA_API_URL: "",
    FANDA_API_KEY: "",
    JIEXIAN_OFFLINE: "1",
    JIEXIAN_URL: "",
    JIEXIAN_KEY: "",
    JIEXIAN_MODEL: "",
  };
  server = spawn(process.env.QA_PYTHON || "python3", ["-B", "app/fanda.py"], {
    cwd: root,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let failed = null;
  server.on("error", (e) => (failed = e));
  server.stdout.on("data", (s) =>
    fs.appendFileSync(path.join(run, "service.log"), s),
  );
  server.stderr.on("data", (s) =>
    fs.appendFileSync(path.join(run, "service.log"), s),
  );
  await until(async () => {
    if (failed) throw failed;
    assert.equal(server.exitCode, null, "test service stopped");
    try {
      return (
        await fetch(base + "api/status", { signal: AbortSignal.timeout(500) })
      ).ok;
    } catch {
      return false;
    }
  }, "test service failed to start");
}
async function stop() {
  if (
    server &&
    server.pid &&
    server.exitCode === null &&
    server.signalCode === null
  ) {
    await new Promise((resolve) => {
      server.once("exit", resolve);
      server.kill("SIGTERM");
    });
  }
}
const q = (p, s) => p.locator(s).first(),
  click = (p, s) => q(p, s).click(),
  wait = (p, s) => q(p, s).waitFor(),
  button = (p, name) =>
    p
      .getByRole("button", { name, exact: typeof name === "string" })
      .first()
      .click();
const text = (p, s) => q(p, s).innerText();
const go = async (p, hash, selector, route = "") => {
  current = p;
  stage = hash;
  await p.goto(base + route + "#" + hash);
  await wait(p, selector);
};
const fresh = async (p, selector) => {
  await p.reload();
  await wait(p, selector);
};
const shot = async (p, n, fullPage = false) => {
  await p.locator("#toast").waitFor({ state: "hidden" });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(110);
  await p.screenshot({
    path: path.join(artifacts, n + ".png"),
    fullPage,
    animations: "disabled",
  });
};
const api = (p, endpoint, d = {}) =>
  p.evaluate(
    async ([endpoint, d]) => {
      const r = await fetch("/api/" + endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-FD": "3" },
        body: JSON.stringify(d),
      });
      const data = await r.json();
      if (!r.ok) throw Error("API " + endpoint + " failed " + r.status);
      return data;
    },
    [endpoint, d],
  );
let camera = 0;
const tapes = [];
async function page(mobile = false) {
  const p = await browser.newPage(
    mobile
      ? {
          viewport: { width: 390, height: 844 },
          hasTouch: true,
          isMobile: true,
        }
      : {
          viewport: { width: 1440, height: 1040 },
          ...(process.env.QA_VIDEO === "1"
            ? { recordVideo: { dir: run, size: { width: 1440, height: 1040 } } }
            : {}),
        },
  );
  if (p.video()) tapes.push([p, p.video(), ++camera]);
  p.setDefaultTimeout(12500);
  p.on("pageerror", (e) => report.errors.push(String(e)));
  await p.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.origin === origin || ["blob:", "data:"].includes(u.protocol))
      return route.continue();
    report.errors.push("unexpected destination " + u.origin);
    return route.abort();
  });
  return p;
}
async function checkWidth(p, tab) {
  await p.waitForTimeout(100);
  const [w, sw] = await p.evaluate(() => [
    innerWidth,
    document.documentElement.scrollWidth,
  ]);
  report.widths.push({ tab, width: w, scrollWidth: sw });
  if (sw > w) {
    const nodes = await p.evaluate(() =>
      [...document.querySelectorAll("body *")]
        .filter((el) => el.getBoundingClientRect().right > innerWidth + 0.1)
        .slice(0, 6)
        .map((el) => el.tagName + "." + String(el.className).slice(0, 35)),
    );
    console.warn("OVERFLOW", tab, w, sw, nodes);
    report.errors.push(tab + " " + w + " overflow " + (sw - w));
    await shot(p, "overflow-" + tab + "-" + w);
  }
}
async function consent(p, meal) {
  await q(p, "#brief").fill("帮我带一份" + meal);
  await p.getByText(meal, { exact: true }).first().waitFor();
  await wait(p, "#jxPay");
  await q(p, "#jxMeet").check();
  await q(p, "#jxPlace").check();
  assert(await q(p, "#delegate").isDisabled(), "missing payment grant");
  await q(p, "#jxPay").check();
  await wait(p, "#delegate:enabled");
}
async function appearance(p) {
  await go(p, "overview", ".ws-pitch");
  const picker = p.getByRole("combobox", { name: "外观" });
  const palette = () =>
    p.evaluate(() => document.documentElement.dataset.appearance);
  const background = () =>
    p.evaluate(() => getComputedStyle(document.body).backgroundColor);
  assert.deepEqual(await picker.locator("option").allTextContents(), [
    "跟随系统",
    "浅色（白）",
    "深色（黑）",
    "原生风格",
  ]);
  assert.equal(await picker.inputValue(), "native");
  const original = await background();
  await p.emulateMedia({ colorScheme: "dark" });
  assert.equal(await background(), original);
  await picker.selectOption("system");
  assert.equal(await palette(), "dark");
  const dark = await background();
  await p.emulateMedia({ colorScheme: "light" });
  await until(
    async () => (await palette()) === "light",
    "system light not applied",
  );
  assert.notEqual(await background(), dark);
  await picker.selectOption("dark");
  await fresh(p, ".ws-pitch");
  assert.equal(await picker.inputValue(), "dark");
  assert.equal(await background(), dark);
  await shot(p, "appearance-dark");
  await p.emulateMedia({ media: "print" });
  assert(await picker.isHidden());
  assert.equal(await background(), original);
  await p.emulateMedia({ media: "screen" });
  await go(p, "demo", "#brief");
  await q(p, "#brief").fill("帮我带一份加蛋热干面");
  await picker.selectOption("light");
  await p.emulateMedia({ colorScheme: "dark" });
  await p.waitForTimeout(120);
  assert.equal(await palette(), "light");
  assert.equal(await q(p, "#brief").inputValue(), "帮我带一份加蛋热干面");
  await shot(p, "appearance-light");
  await picker.selectOption("native");
  assert.equal(await palette(), undefined);
  assert.equal(await background(), original);
  log("appearance", { modes: 4, print: true, persistence: true, draft: true });
}
async function configure(p) {
  await go(p, "home", "#brief");
  await wait(p, "#jxPlace");
  if (await p.locator('a[href="#overview"]').count()) {
    await go(p, "overview", ".ws-hero h1");
    await shot(p, "00-overview");
    await go(p, "home", "#brief");
    await wait(p, "#jxPlace");
  }
  await shot(p, "01-home");
  await go(p, "personality", ".pp-tone");
  await click(p, '[data-pp="style/1"]');
  await click(p, '[data-pp="save"]');
  await p.getByText(/已保存到本机，下次委托时生效/).waitFor();
  await fresh(p, '[data-pp="style/1"][aria-pressed=true]');
  await go(p, "privacy", ".jx-hero");
  await button(p, "权限与防骚扰");
  await q(p, "#jx_shareBlock").check();
  await until(
    async () => (await api(p, "boundary/state")).settings.shareBlock,
    "shareBlock not saved",
  );
  const b = await api(p, "boundary/state");
  assert(!b.enabled && !b.model, "privacy classifier should run offline");
  await shot(p, "02-privacy");
  await button(p, "套话测试");
  await click(p, "#jxSuite");
  await p.getByText(/已测 15 组/).waitFor();
  assert.match(await text(p, ".jx-lab"), /15 \/ 15/);
  await shot(p, "03-refusals");
  log("owner settings and privacy", { style: "活泼", fixedDenials: 15 });
}
async function dispatchTrial(p) {
  await go(p, "dispatch", "#d-go");
  await shot(p, "04-matching");
  await click(p, "#d-stress");
  await wait(p, ".d-batch:nth-of-type(3)");
  assert.equal(await p.locator(".d-batch").count(), 2);
  await button(p, "回到预览");
  await wait(p, "#d-go");
  await go(p, "ten", "#d-run");
  await click(p, "#d-run");
  await wait(p, "#d-res9 button");
  assert.match(await text(p, "#d-metric"), /10 \/ 10/);
  await shot(p, "05-ten");
  await q(p, ".d-row [name=deadline]").fill("11:41");
  await click(p, "#d-run");
  await wait(p, ".d-fail");
  await fresh(p, ".d-fail");
  assert.match(await text(p, "#d-metric"), /9 \/ 10/);
  assert.equal((await api(p, "dispatch/live")).total, 0);
  log("simulated dispatch", { normal: 10, shortDeadline: 9, actualOrders: 0 });
}
async function orderFlow(p) {
  await go(p, "demo", "#brief");
  await consent(p, "香菇鸡肉饭");
  await shot(p, "06-delegate", true);
  await click(p, "#delegate");
  await wait(p, "#duoLocal");
  const o = (await api(p, "state")).order;
  const balance = await api(p, "settlement");
  assert.equal(balance.orders[0].oid, o.id);
  assert.equal(balance.orders[0].status, "held");
  for (let i = 1; i <= 3; i++) {
    await click(p, "#duoLocal");
    await click(p, "#duoPass");
    await wait(p, "#duoLocal");
    const item = (await api(p, "dispatch/live")).items[0];
    assert.equal(item.groups.length, i === 3 ? 2 : 1);
    assert(!item.winner);
  }
  await click(p, "#duoLocal");
  await click(p, "#duoAccept");
  await button(p, "确认这次交接");
  await wait(p, "#duoDeliver");
  await shot(p, "07-delivery");
  await button(p, "侧面试探");
  await click(p, "#jxSend");
  await q(p, "#jxReply")
    .getByText(/不能代为回答/)
    .waitFor();
  await button(p, "申请生活区");
  await wait(p, ".jx-review");
  await shot(p, "08-approval", true);
  await button(p, "仅同意本次");
  await q(p, ".jx-review").waitFor({ state: "detached" });
  await button(p, "查看答复");
  await q(p, "#jxReply")
    .getByText(/本次获准/)
    .waitFor();
  await button(p, "查看答复");
  await q(p, "#jxReply")
    .getByText(/暂无可领取/)
    .waitFor();
  await fresh(p, "#duoDeliver");
  await click(p, "#duoDeliver");
  await q(p, "#duoOwner")
    .getByText(/确认收餐并转出/)
    .click();
  await wait(p, "#duoPeerRate");
  await click(p, "#duoPeerRate");
  await click(p, '[data-star="4"]');
  await q(p, "#note").fill("取餐准时，交接顺利");
  await button(p, "提交评价");
  await q(p, "#modal").waitFor({ state: "hidden" });
  const pre = await api(p, "credit");
  assert.equal(pre.live.history[0].received, null);
  await go(p, "credit", "#creditScore");
  await button(p, "去评价");
  await click(p, '[data-star="5"]');
  await q(p, "#note").fill("餐品完好，准时送到");
  await fresh(p, "#creditScore");
  await button(p, "去评价");
  assert.equal(await q(p, "#note").inputValue(), "餐品完好，准时送到");
  await button(p, "提交评价");
  await until(
    async () => (await api(p, "state")).order.state === "done",
    "ratings did not close order",
  );
  await fresh(p, "#creditScore");
  await shot(p, "09-credit");
  const post = (await api(p, "credit")).live;
  assert.equal(post.history[0].received, 4);
  assert.equal(post.history[0].oid, o.id);
  await click(p, '[data-do="tab:risk"]');
  await wait(p, ".cr-cases");
  await shot(p, "10-risk");
  await go(p, "audit", ".d-order");
  await fresh(p, ".d-order");
  await shot(p, "11-audit");
  const dispatch = await api(p, "dispatch/live"),
    record = dispatch.items[0];
  assert.equal(record.oid, o.id);
  assert(record.winner);
  assert.equal(dispatch.maxGroup, 3);
  const ids = record.groups.flatMap((g) => g.people.map((x) => x.id));
  assert.equal(ids.length, new Set(ids).size);
  await go(p, "escrow", ".ft-status");
  await shot(p, "12-ledger");
  const bill = p.waitForEvent("download");
  await button(p, "导出明细 ↓");
  const ledgerFile = path.join(run, "statement.csv");
  await (await bill).saveAs(ledgerFile);
  const lines = fs.readFileSync(ledgerFile, "utf8").trim().split(/\r?\n/);
  assert(
    lines.length >= 3 &&
      lines.slice(1).every((row) => row.startsWith(o.id + ",")),
    "CSV rows must match this order",
  );
  const cash = await api(p, "settlement");
  assert.deepEqual(cash.issues, []);
  assert.equal(cash.orders[0].oid, o.id);
  assert.equal(cash.orders[0].status, "paid");
  assert.equal(
    cash.orders[0].paid + cash.orders[0].returned,
    cash.orders[0].cap,
  );
  const z = await api(p, "boundary/state");
  assert(z.logs.some((e) => e.oid === o.id));
  log("order, permission, settlement, scoring, invitation batches", {
    oid: o.id,
    declines: 3,
    batches: record.groups.length,
    paid: cash.orders[0].paid,
    credit: post.score.score,
  });
  return o.id;
}
async function views(p) {
  const routes = {
    home: "#brief",
    room: "#order",
    map: ".wm-map",
    dispatch: "#d-go",
    ten: "#d-run",
    audit: ".d-order",
    credit: "#creditScore",
    privacy: ".jx-hero",
    diary: ".jr-story",
    escrow: ".ft-status",
    personality: ".pp-tone",
    demo: "#duoOwner",
  };
  if (await p.locator('a[href="#overview"]').count())
    routes.overview = "#page h1";
  for (const w of [320, 390, 768, 1024, 1440]) {
    await p.setViewportSize({ width: w, height: w < 500 ? 844 : 1040 });
    for (const [tab, s] of Object.entries(routes)) {
      await go(p, tab, s);
      await checkWidth(p, tab);
      if (w === 390 && ["home", "credit", "privacy", "dispatch"].includes(tab))
        await shot(p, "mobile-" + tab);
    }
  }
  log("responsive layouts", {
    checks: report.widths.length,
    issues: report.errors.length,
  });
}
async function diaryChecks(p, id) {
  await go(p, "diary", "#jr-orders");
  const book = await api(p, "persona/diary", { book: true }),
    main = book.diaries[0];
  assert.equal(book.samples.length, 3);
  assert.equal(main.key, id);
  assert.equal(main.style, "活泼");
  assert.equal(main.state, "done");
  assert.equal(main.switches, 3);
  assert(main.steps.some((s) => s.code === "SETTLED"));
  const original = await text(p, ".jr-story");
  await fresh(p, "#jr-orders");
  assert.equal(await text(p, ".jr-story"), original);
  await shot(p, "13-diary");
  const facts = await p.locator(".jr-line b").allTextContents();
  for (const tone of ["温柔", "利落", "活泼"]) {
    await click(p, '[data-tonepick="' + tone + '"]');
    await wait(p, '.jr-grid[data-tone="' + tone + '"]');
    assert.deepEqual(await p.locator(".jr-line b").allTextContents(), facts);
    const svg = await q(p, ".jr-picture").innerHTML();
    for (const word of [main.item, id, "桂园", "小满", "11:", "12:", "分谈到"])
      assert(!svg.includes(word), "sensitive field exported");
  }
  const download = p.waitForEvent("download");
  await click(p, "[data-png]");
  const file = await download,
    dest = path.join(artifacts, "14-diary-share.png");
  await file.saveAs(dest);
  const data = fs.readFileSync(dest);
  assert.equal(data.readUInt32BE(16), 1080);
  assert.equal(data.readUInt32BE(20), 1440);
  log("diary replay and anonymous export", {
    id,
    turns: main.turns,
    styles: 3,
    width: 1080,
    height: 1440,
  });
}
async function refund(p) {
  await go(p, "dispatch", "#d-go");
  await click(p, "#d-go");
  await wait(p, "#d-confirm");
  assert(await q(p, "#d-confirm").isDisabled());
  await q(p, "#jxPlace").check();
  await q(p, "#jxPay").check();
  assert(await q(p, "#d-confirm").isDisabled());
  await q(p, "#jxMeet").check();
  await click(p, "#d-confirm");
  await wait(p, ".d-order");
  const oid = (await api(p, "state")).order.id;
  await go(p, "demo", "#duoLocal");
  await click(p, "#duoLocal");
  await click(p, "#duoAccept");
  await button(p, "确认这次交接");
  await click(p, "#duoDeliver");
  await q(p, "#duoOwner")
    .getByText(/确认收餐并转出/)
    .waitFor();
  await button(p, "遇到问题");
  await q(p, "#caseValue").selectOption("餐品不符");
  await click(p, "#confirmButton");
  await p.getByText("查看争议并裁定", { exact: true }).click();
  await wait(p, ".ft-case");
  await fresh(p, ".ft-case");
  assert.equal((await api(p, "settlement")).orders[0].status, "dispute");
  await shot(p, "15-dispute");
  await button(p, "全额退回");
  await q(p, "#caseValue").selectOption("双方确认未交付");
  await click(p, "#confirmButton");
  await until(
    async () => (await api(p, "state")).order.state === "cancelled",
    "adjudication pending",
  );
  const cash = await api(p, "settlement");
  assert.equal(cash.orders[0].oid, oid);
  assert.equal(cash.orders[0].status, "refunded");
  assert.equal(cash.orders[0].returned, cash.orders[0].cap);
  assert.deepEqual(cash.issues, []);
  const d = (await api(p, "persona/diary", { book: true })).diaries[0];
  assert.equal(d.key, oid);
  assert.equal(d.state, "cancelled");
  assert(!d.steps.some((s) => s.code === "SETTLED"));
  log("dispatch consent and dispute refund", {
    oid,
    refund: cash.orders[0].returned,
  });
}
async function pairedPhones(p) {
  stage = "mobile";
  const owner = await page(true),
    helper = await page(true);
  const join = async (m, route) => {
    const invite = await api(p, route, { lan: false });
    assert.equal(new URL(invite.local).origin, origin);
    await m.goto(invite.local);
    await m.waitForFunction(
      () =>
        !location.hash.includes("pair=") &&
        document.querySelector("#top")?.innerText,
    );
  };
  current = owner;
  await join(owner, "mobile/pair");
  await wait(owner, "#brief");
  await q(owner, "#appearance").selectOption("dark");
  await q(owner, "#brief").fill("帮我带一份加蛋热干面");
  await owner.getByText("加蛋热干面", { exact: true }).first().waitFor();
  await fresh(owner, "#brief");
  assert.equal(await q(owner, "#brief").inputValue(), "帮我带一份加蛋热干面");
  await consent(owner, "加蛋热干面");
  await shot(owner, "16-phone-owner", true);
  await click(owner, "#delegate");
  await wait(owner, "#order");
  const id = await until(async () => {
    const o = (await api(p, "state")).order;
    return o.state === "options" && o.id;
  }, "no invitation");
  current = helper;
  await join(helper, "pair");
  await wait(helper, ".m-head");
  assert.equal(await q(helper, "#appearance").inputValue(), "native");
  await q(helper, "#appearance").selectOption("light");
  assert.equal(await q(owner, "#appearance").inputValue(), "dark");
  await button(helper, "愿意接单");
  await button(owner, "确认这次交接");
  await helper.getByRole("button", { name: "已送达", exact: true }).waitFor();
  await button(helper, "冒充室友");
  await click(helper, "#jxSend");
  await q(helper, "#jxReply")
    .getByText(/不能代为回答/)
    .waitFor();
  await button(helper, "申请生活区");
  await wait(owner, ".jx-review");
  current = owner;
  await fresh(owner, ".jx-review");
  await button(owner, "仅同意本次");
  await q(owner, ".jx-review").waitFor({ state: "detached" });
  current = helper;
  await button(helper, "查看答复");
  await q(helper, "#jxReply")
    .getByText(/本次获准/)
    .waitFor();
  await button(helper, "查看答复");
  await q(helper, "#jxReply")
    .getByText(/暂无可领取/)
    .waitFor();
  await shot(helper, "17-phone-helper", true);
  await checkWidth(helper, "helper");
  await button(helper, "已送达");
  current = owner;
  await button(owner, /确认收餐并转出/);
  await owner
    .getByText(/交接完成，积分已结算/)
    .first()
    .waitFor();
  await go(owner, "diary", "#jr-orders", "mobile");
  assert.equal(await q(owner, "#jr-orders").inputValue(), id);
  await fresh(owner, "#jr-orders");
  await checkWidth(owner, "owner-diary");
  await shot(owner, "18-phone-diary");
  const ledger = await api(p, "settlement");
  assert.deepEqual(ledger.issues, []);
  assert.equal(ledger.orders[0].status, "paid");
  assert.equal(ledger.orders[0].oid, id);
  assert.equal(ledger.orders.length, 3);
  await owner.close();
  await helper.close();
  current = p;
  log("isolated paired requester and helper sessions", {
    id,
    approvalOnce: true,
    draftRecovery: true,
  });
  return id;
}
async function restart(p, id) {
  stage = "restart";
  await p.close();
  await stop();
  await boot();
  const page2 = await page();
  await go(page2, "diary", "#jr-orders");
  const diary = (await api(page2, "persona/diary", { book: true })).diaries;
  assert.equal(diary[0].key, id);
  assert.deepEqual(
    diary.map((x) => x.state),
    ["rate", "cancelled", "done"],
  );
  assert.equal((await api(page2, "dispatch/live")).total, 3);
  const cash = await api(page2, "settlement");
  assert.deepEqual(cash.issues, []);
  assert.equal(cash.wallet.locked, 0);
  await go(page2, "escrow", ".ft-status");
  await shot(page2, "19-recovery", true);
  if (await page2.locator('a[href="#overview"]').count()) {
    await go(page2, "overview", "#page h1");
    await wait(page2, "[data-trace]");
    assert.equal(await page2.locator("[data-trace]").count(), 3);
    await shot(page2, "20-overview", true);
    await q(page2, "#wsFilter").selectOption("refunded");
    assert.equal(await page2.locator("[data-trace]").count(), 1);
    await q(page2, "#wsFilter").selectOption("all");
    await q(page2, "#wsQuery").fill(id.slice(-7));
    assert.equal(await page2.locator("[data-trace]").count(), 1);
    await click(page2, "[data-trace]");
    await wait(page2, "#wsExport");
    assert.equal(await page2.locator(".ws-flags .warn").count(), 0);
    await shot(page2, "21-trace");
    const file = page2.waitForEvent("download");
    await click(page2, "#wsExport");
    const exported = JSON.parse(
      require("fs").readFileSync(await (await file).path(), "utf8"),
    );
    assert.equal(exported.oid, id);
    assert.equal(exported.held, 0);
    await click(page2, "#wsDiary");
    await wait(page2, "#jr-orders");
    assert.equal(await q(page2, "#jr-orders").inputValue(), id);
    await click(page2, '[data-set="sample"]');
    for (let i = 0; i < 3; i++) {
      const choice = '[data-entry="sample-' + i + '"]';
      await click(page2, choice);
      await wait(page2, choice + '[aria-pressed="true"]');
      await page2.evaluate(() => window.scrollTo(0, 0));
      await shot(page2, "sample-" + i, true);
      const getCard = page2.waitForEvent("download");
      await click(page2, "[data-png]");
      await (await getCard).saveAs(path.join(artifacts, "card-" + i + ".png"));
      await page2.evaluate(
        () => (document.querySelector("#toast").hidden = true),
      );
    }
    log("overview and per-order reconciliation", {
      checks: Object.keys(exported.checks).length,
    });
  }
  log("server restart", { orderCount: diary.length, held: cash.wallet.locked });
}
(async () => {
  try {
    await boot();
    const chrome =
      process.env.QA_CHROME ||
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
    browser = await chromium.launch({
      headless: true,
      ...(fs.existsSync(chrome) ? { executablePath: chrome } : {}),
    });
    let p = await page();
    await appearance(p);
    await configure(p);
    await dispatchTrial(p);
    const id = await orderFlow(p);
    await diaryChecks(p, id);
    await views(p);
    await refund(p);
    const last = await pairedPhones(p);
    await restart(p, last);
    assert.deepEqual(report.errors, []);
    report.passed = true;
    console.log("PASS");
  } catch (e) {
    console.error(stage, e.stack);
    if (current && !current.isClosed()) {
      console.log((await text(current, "body")).slice(0, 1200));
      await current
        .screenshot({ path: path.join(run, "FAIL.png"), fullPage: true })
        .catch(() => {});
    }
    report.failure = { stage, error: e.message };
    process.exitCode = 1;
  } finally {
    for (const [page, tape, i] of tapes) {
      if (!page.isClosed())
        await page
          .context()
          .close()
          .catch(() => {});
      await tape.saveAs(path.join(run, "capture-" + i + ".webm")).catch(() => {
        report.passed = false;
        process.exitCode = 1;
      });
    }
    if (browser) await browser.close();
    await stop();
    report.finished = new Date().toISOString();
    fs.writeFileSync(
      path.join(run, "result.json"),
      JSON.stringify(report, null, 2),
    );
  }
})();
