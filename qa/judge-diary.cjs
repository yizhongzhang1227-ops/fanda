// Desktop end-to-end rehearsal with a new one-use DB and a replayable menu seed.
const { chromium } = require("playwright"),
  { spawn } = require("child_process"),
  crypto = require("crypto"),
  fs = require("fs"),
  path = require("path"),
  assert = require("node:assert/strict");
const n = Number(process.argv[2]),
  seed = process.argv[3] || crypto.randomBytes(6).toString("hex");
assert([1, 2, 3].includes(n));
const port = +(process.env.JUDGE_PORT || 20310) + n,
  base = "http://127.0.0.1:" + port + "/",
  root = path.resolve(__dirname, "..");
const out = fs.mkdtempSync(
  path.join(path.resolve(process.argv[4] || "."), "round" + n + "-"),
);
const media = path.join(out, "demo");
fs.mkdirSync(media);
let browser, p, server;
console.log(out);
const result = { round: n, seed, ok: false, checks: [], errors: [] };
function note(title, details) {
  result.checks.push({ title, details });
  console.log(title, JSON.stringify(details));
}
const pick = (a, k = 0) =>
  a[
    crypto
      .createHash("sha256")
      .update(seed + "-" + n + "-" + k)
      .digest()
      .readUInt32BE() % a.length
  ];
const menus = [
  ["芝麻拌面", "鸡丝凉面", "番茄炒蛋饭", "香菇焖饭"],
  ["鲜肉馄饨", "鸡蛋羹", "牛肉米粉", "土豆鸡块饭"],
  ["菌菇汤面", "玉米饼", "桂花糯米藕", "青菜豆腐饭"],
];
const meal = pick(menus[n - 1]),
  tone = ["温柔", "活泼", "利落"][n - 1],
  pref = ["少花积分", "尽早送达", "按时送达"][n - 1];
const time = [
  ["十二点一刻前", "12:15"],
  ["十二点半前", "12:30"],
  ["四十分钟内", "12:15"],
][n - 1];
const pts = pick([5, 6], 1);
const brief =
  pick(["请你", "麻烦你", "帮我"], 2) +
  "从桂园食堂带一份" +
  meal +
  "，" +
  time[0] +
  "送到梅园宿舍区，最多" +
  pts +
  "积分";
const q = (s) => p.locator(s).first(),
  click = (s) => q(s).click(),
  wait = (s) => q(s).waitFor(),
  btn = (s) =>
    p
      .getByRole("button", { name: s, exact: typeof s === "string" })
      .first()
      .click(),
  pause = (ms = 460) => p.waitForTimeout(ms);
const api = (name, data = {}) =>
  p.evaluate(
    async ([name, data]) => {
      let r = await fetch("/api/" + name, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-FD": "3" },
        body: JSON.stringify(data),
      });
      if (!r.ok) throw Error(name + " HTTP " + r.status);
      return r.json();
    },
    [name, data],
  );
async function go(h, s) {
  await p.goto(base + "#" + h);
  await wait(s);
}
async function snap(name) {
  await pause(450);
  await p.screenshot({ path: path.join(media, name + ".png"), fullPage: true });
}
async function getPicture(name) {
  const dl = p.waitForEvent("download");
  await click("[data-png]");
  let f = await dl;
  const dest = path.join(media, name + ".png");
  await f.saveAs(dest);
  let data = fs.readFileSync(dest);
  assert.deepEqual(
    [data.readUInt32BE(16), data.readUInt32BE(20)],
    [1080, 1440],
  );
  assert(data.length > 30000);
  return crypto.createHash("sha256").update(data).digest("hex");
}
async function test() {
  const db = path.join(out, "isolated");
  const env = {
    ...process.env,
    FD3_PORT: String(port),
    FD3_DATA: db,
    FANDA_API_KEY: "",
    FANDA_API_URL: "",
    FANDA_MODEL: "",
    JIEXIAN_OFFLINE: "1",
  };
  server = spawn("python3", ["-B", "app/fanda.py"], {
    env,
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"],
  });
  await new Promise((yes, no) => {
    server.stdout.once("data", yes);
    server.once("exit", () => no(new Error("test service exited")));
  });
  browser = await chromium.launch({
    headless: true,
    executablePath:
      process.env.QA_CHROME ||
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  });
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 1050 },
    recordVideo: { dir: out, size: { width: 1440, height: 1050 } },
  });
  p = await ctx.newPage();
  p.setDefaultTimeout(6800);
  p.on("pageerror", (e) => result.errors.push(e.message));
  await go("overview", ".ws-pitch");
  await q("#appearance").selectOption(["native", "light", "dark"][n - 1]);
  await pause(800);
  await go("personality", "#pp-ideal");
  await q("#pp-ideal").fill("9");
  await click('[data-pp="save"]');
  await wait("[data-pp-error]:not([hidden])");
  assert.equal((await api("persona/state")).settings.ideal, 4);
  await q("#pp-ideal").fill("4");
  await q("#pp-points").fill("6");
  await q("#pp-deadline").fill("12:35");
  await q("#pp-taste").selectOption("不辣");
  await q("#pp-pickup").selectOption("lake");
  await q("#pp-dest").selectOption("library");
  await click('[data-pp="pref/' + (n - 1) + '"]');
  await click('[data-pp="style/' + (n - 1) + '"]');
  await click('[data-pp="save"]');
  await p.getByText(/已保存到本机，下次委托/).waitFor();
  await p.reload();
  await wait('[data-pp="style/' + (n - 1) + '"][aria-pressed=true]');
  const s = (await api("persona/state")).settings;
  assert.deepEqual(
    [s.deadline, s.style, s.preference, s.pickup, s.dest, s.taste],
    [755, tone, pref, "lake", "library", "不辣"],
  );
  await snap("01-settings");
  note("偏好与性格、非法值拦截、刷新保持", { tone, pref });
  await go("map", ".wm-zoom");
  await click(".wm-zoom");
  await wait("dialog .wm-viewport");
  await pause();
  await click("dialog .wm-zoom");
  await go("home", "#brief");
  await q("#brief").fill("帮我带一份" + meal);
  await wait("#jxPay");
  assert((await q("#preview").innerText()).includes("不辣"));
  await pause();
  const negative = [
    "明天中午12点",
    "12:76前",
    "最多十一积分",
    "12:10或12:20前",
    "5.6积分",
    "11:30前",
  ];
  for (let part of negative) {
    await q("#brief").fill("请帮我带一份" + meal + "，" + part);
    await wait("#preview .fd-prompt");
    assert(await q("#delegate").isDisabled());
    assert.equal(await p.locator("#jxPay").count(), 0);
  }
  assert.equal((await api("overview")).total, 0);
  note("地点、口味、时间、超限与歧义输入", negative);
  await go("demo", "#brief");
  await q("#brief").fill(brief);
  await wait("#jxPay");
  let preview = await q("#preview").innerText();
  for (let x of [meal, "不辣", "桂园食堂", "梅园宿舍区", time[1], pts + " 分"])
    assert(preview.includes(x), x + " not found in " + preview);
  await p.reload();
  await wait("#jxPay");
  assert.equal(await q("#brief").inputValue(), brief);
  for (let k of ["#jxPay", "#jxMeet", "#jxPlace"]) await q(k).check();
  for (let k of ["#jxPay", "#jxMeet", "#jxPlace"]) {
    await q(k).uncheck();
    assert(await q("#delegate").isDisabled());
    await q(k).check();
  }
  await snap("02-review");
  await click("#delegate");
  await wait("#duoLocal");
  const o = (await api("state")).order;
  const posted = await api("dispatch/live");
  assert.equal(posted.items[0].groups[0].people.length, 3);
  await click("#duoLocal");
  await wait("#duoPass");
  await pause();
  for (let i = 0; i < n - 1; i++) {
    await click("#duoPass");
    await click("#duoLocal");
    await wait("#duoAccept");
    await pause();
  }
  await click("#duoAccept");
  await btn("确认这次交接");
  await wait("#duoDeliver");
  await pause();
  await p.reload();
  await wait("#duoDeliver");
  await snap("03-handoff");
  await click("#duoDeliver");
  await q("#duoOwner")
    .getByText(/确认收餐并转出/)
    .click();
  await wait("#duoPeerRate");
  await click("#duoPeerRate");
  await click('[data-star="4"]');
  await q("#note").fill("交接地点清楚");
  await btn("提交评价");
  await q("#modal").waitFor({ state: "hidden" });
  await q("#duoOwner").getByText("评价这次互助").click();
  await click('[data-star="5"]');
  await q("#note").fill("准时送达");
  await btn("提交评价");
  await q("#modal").waitFor({ state: "hidden" });
  await wait("#duoOwner");
  await p.waitForFunction(() =>
    document.getElementById("duoOwner").textContent.includes("查看信用变化"),
  );
  const end = (await api("state")).order;
  assert.equal(end.state, "done");
  assert.equal(end.id, o.id);
  assert.equal(end.deal.points <= pts, true);
  note("随机口语委托、三项授权、双端确认、交接、收餐、盲评", {
    oid: o.id,
    brief,
    pay: end.deal.points,
  });
  await snap("04-done");
  await btn("本单日记");
  await wait("#jr-orders");
  let first = await q(".jr-story").innerText(),
    facts = await p.locator(".jr-line b").allTextContents();
  const d = (await api("persona/diary", { book: true })).diaries[0];
  assert.equal(d.original, tone);
  assert.equal(d.switches, n - 1);
  assert(d.steps.some((e) => e.code === "SETTLED"));
  assert.equal(d.key, o.id);
  await click("[data-proof]");
  await wait(".jr-proof");
  assert.equal(await p.locator(".jr-proof>div").count(), d.steps.length);
  await snap("05-proof");
  await p.keyboard.press("Escape");
  let photos = [];
  for (let x of ["温柔", "活泼", "利落"]) {
    await click('[data-tonepick="' + x + '"]');
    await wait('.jr-grid[data-tone="' + x + '"]');
    assert.deepEqual(await p.locator(".jr-line b").allTextContents(), facts);
    const art = await q(".jr-picture").innerHTML();
    for (const bad of [meal, "小满", o.id, "桂园", "梅园", time[1], "积分上限"])
      assert(!art.includes(bad));
    await pause();
    photos.push(await getPicture("image-" + x));
  }
  assert.equal(new Set(photos).size, 3);
  const next = ["活泼", "利落", "温柔"][n - 1];
  await click('[data-tonepick="' + next + '"]');
  await wait("[data-save]:enabled");
  await click("[data-save]");
  await wait("[data-save]:disabled");
  await p.reload();
  await wait("#jr-orders");
  assert.equal(await q(".jr-story").innerText(), first);
  assert.equal((await api("persona/state")).settings.style, next);
  await snap("06-diary");
  note("日记与原单、三种语气、三份匿名 PNG、原单保留与下单默认", {
    tone,
    next,
    steps: d.steps.length,
    turns: d.turns,
    dimensions: [1080, 1440],
  });
  await click('[data-set="sample"]');
  for (let j = 0; j < 3; j++) {
    await click('[data-entry="sample-' + j + '"]');
    await wait('[data-entry="sample-' + j + '"][aria-pressed=true]');
    await pause();
  }
  await click('[data-set="mine"]');
  await wait("#jr-orders");
  await go("overview", "[data-trace]");
  await click("[data-trace]");
  await wait(".ws-flags");
  assert.equal(await p.locator(".ws-flags .warn").count(), 0);
  await snap("07-trace");
  await p.keyboard.press("Escape");
  await go("new", "#brief");
  await q("#brief").fill("帮我带一份鲜虾面");
  await wait("#jxPay");
  await p.reload();
  await wait("#jxPay");
  assert.equal(await q("#brief").inputValue(), "帮我带一份鲜虾面");
  note("三篇样例切换、全程核对和下一单续写", true);
  assert.deepEqual(result.errors, []);
  result.ok = true;
}
test()
  .catch(async (e) => {
    result.message = e.message;
    console.log(String(e.stack).slice(0, 920));
    if (p)
      await p
        .screenshot({ path: path.join(out, "failure.png") })
        .catch(() => {});
    process.exitCode = 1;
  })
  .finally(async () => {
    if (p) {
      const video = p.video();
      await p
        .context()
        .close()
        .catch(() => {});
      if (video) await video.saveAs(path.join(out, "record.webm"));
    }
    if (browser) await browser.close();
    if (server && server.exitCode === null) server.kill();
    fs.writeFileSync(
      path.join(media, "result.json"),
      JSON.stringify(result, null, 2),
    );
  });
