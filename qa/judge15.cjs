"use strict";
const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto"),
  { spawn } = require("node:child_process");
const root = path.resolve(process.argv[2] || process.cwd()),
  out = path.resolve(process.argv[3] || "run"),
  seed = process.argv[4] || crypto.randomBytes(12).toString("hex");
fs.mkdirSync(out, { recursive: true });
const spots = {
  cafeteria: "桂园食堂",
  residence: "梅园宿舍区",
  gui: "桂园宿舍区",
  mei: "梅园食堂",
  library: "图书馆总馆",
  museum: "万林艺术博物馆",
  field: "九一二操场",
  gate: "正门牌坊",
  oldlib: "老图书馆",
  cherry: "樱花大道",
  lake: "湖滨食堂",
  hubin: "湖滨宿舍区",
};
const meals =
  "三鲜豆皮 牛肉粉 少糖豆浆 香菇鸡肉饭 热干面 排骨藕汤 鸡蛋炒饭 不辣酸辣粉 紫菜包饭 绿豆汤 桂花米糕 番茄鸡蛋面 鲜肉小笼包 桂花糊米酒 菜包 玉米饼 鸡丝凉面 豆沙包 糯米鸡 芝麻烧饼 粢饭团 面窝 南瓜粥 蛋黄烧麦 干豆角焖面 虾仁砂锅粥 莲子汤 芋泥馒头 蛋包饭 红烧茄子饭".split(
    " ",
  );
let serial = 0;
function choose(a) {
  return a[
    crypto
      .createHash("sha256")
      .update(seed + "#" + serial++)
      .digest()
      .readUInt32BE(0) % a.length
  ];
}
function draw(a) {
  return a.splice(a.indexOf(choose(a)), 1)[0];
}
function clock(m) {
  return (
    String(Math.floor(m / 60)).padStart(2, "0") +
    ":" +
    String(m % 60).padStart(2, "0")
  );
}
function cases() {
  const route = {
    cafeteria: [
      "residence",
      "gui",
      "library",
      "museum",
      "field",
      "oldlib",
      "cherry",
    ],
    mei: [
      "residence",
      "library",
      "museum",
      "field",
      "oldlib",
      "cherry",
      "hubin",
    ],
    lake: ["hubin", "field", "residence"],
  };
  const starts = ["lake", "lake", "cafeteria", "mei", "cafeteria", "mei"];
  return [
    "cafeteria",
    "mei",
    draw(starts),
    draw(starts),
    draw(starts),
    draw(starts),
    draw(starts),
    draw(starts),
    "cafeteria",
    "mei",
  ].map((pickup, i) => {
    const dest = draw(route[pickup]);
    const now =
      i === 0 ? 695 : choose([690, 695, 697, 702, 706, 711, 715, 719, 721]);
    const deadline = now + choose([35, 37, 41, 43, 45, 47, 49, 50, 54, 57]);
    const points = choose([4, 5, 6]),
      item = draw(meals);
    return {
      item,
      pickup,
      dest,
      now,
      deadline,
      points,
      brief:
        "从" +
        spots[pickup] +
        "带一份" +
        item +
        "到" +
        spots[dest] +
        "，" +
        clock(deadline) +
        "前，最多" +
        points +
        "积分",
    };
  });
}
const plans = [cases(), cases(), cases()];
fs.writeFileSync(
  path.join(out, "plans.json"),
  JSON.stringify({ seed, spots, plans }, null, 2),
);
async function run(b, no) {
  const dir = path.join(out, "run" + no),
    port = 20250 + no;
  const db = path.join(dir, "private"),
    base = "http://127.0.0.1:" + port + "/";
  fs.mkdirSync(dir);
  fs.mkdirSync(db, { mode: 0o700 });
  const result = {
    no,
    seed,
    started: new Date().toISOString(),
    orders: [],
    planned: plans[no - 1],
    errors: [],
    passed: false,
  };
  const save = () =>
    fs.writeFileSync(
      path.join(dir, "result.json"),
      JSON.stringify(result, null, 2),
    );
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
  for (let stream of [proc.stdout, proc.stderr])
    stream.on("data", (d) => fs.appendFileSync(path.join(db, "server.log"), d));
  const p = await b.newPage({ viewport: { width: 1480, height: 1040 } });
  p.setDefaultTimeout(6200);
  const q = (s) => p.locator(s).first(),
    click = (s) => q(s).click(),
    btn = (s) =>
      p
        .getByRole("button", { name: s, exact: typeof s === "string" })
        .first()
        .click(),
    wait = (s) => q(s).waitFor();
  async function go(h, s) {
    await p.goto(base + "#" + h);
    await wait(s);
  }
  const shot = async (name) => {
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({
      path: path.join(dir, name + ".png"),
      animations: "disabled",
      fullPage: true,
    });
  };
  async function read(route, payload = {}) {
    return await p.evaluate(
      async ([r, d]) => {
        const resp = await fetch("/api/" + r, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-FD": "3" },
          body: JSON.stringify(d),
        });
        if (!resp.ok) throw Error("read " + r);
        return await resp.json();
      },
      [route, payload],
    );
  }
  async function download(label, name) {
    const dl = p.waitForEvent("download");
    await btn(label);
    const file = await dl,
      filePath = path.join(dir, name + ".json");
    await file.saveAs(filePath);
    return JSON.parse(fs.readFileSync(filePath));
  }
  const pick = async (r, t) => {
    for (const k of ["item", "pickup", "dest", "now", "deadline", "points"]) {
      const input = r.locator("[name=" + k + "]");
      if (["pickup", "dest"].includes(k)) await input.selectOption(t[k]);
      else
        await input.fill(
          ["now", "deadline"].includes(k) ? clock(t[k]) : String(t[k]),
        );
    }
  };
  p.on("pageerror", (e) => result.errors.push(e.message));
  try {
    for (let tries = 0; tries < 70; tries++) {
      if (proc.exitCode !== null) throw Error("service exit " + proc.exitCode);
      if (
        fs.existsSync(path.join(db, "server.log")) &&
        fs
          .readFileSync(path.join(db, "server.log"), "utf8")
          .includes(base.slice(0, -1))
      )
        break;
      await p.waitForTimeout(100);
    }
    await go("ten", "#d-run");
    for (const [i, t] of result.planned.entries())
      await pick(p.locator(".d-row").nth(i), t);
    await click("#d-run");
    await wait("#d-res9 button");
    const trial = await download("导出模拟记录", "trial");
    assert.equal(trial.total, 10);
    result.trial = { success: trial.success, mean: trial.mean };
    await shot("01-trial");
    await q(".d-row [name=deadline]").fill("11:36");
    await click("#d-run");
    await wait("#d-res0 .d-fail");
    const short = await download("导出模拟记录", "short");
    assert.equal(short.items[0].winner, null);
    assert.equal(short.mean, null);
    assert.equal(short.passed, false);
    assert.equal((await read("dispatch/live")).total, 0);
    result.impossible = {
      success: short.success,
      first: short.items[0].winner,
      mean: short.mean,
    };
    await shot("02-infeasible");
    await click("#d-res0 button");
    await btn("带入单笔派单");
    await wait("#d-preview .d-option");
    await shot("03-change");
    await click("#d-preview .d-option");
    await wait("#d-go");
    assert.equal((await read("dispatch/live")).total, 0);
    for (const [i, x] of result.planned.entries()) {
      const label = String(i + 1).padStart(2, "0");
      if (i === 0) {
        await btn("一句话填单");
        await q("#d-text").fill(x.brief);
        await click("#d-parse");
        await q("#modal").waitFor({ state: "hidden" });
      } else {
        await go("ten", "#d-res" + i + " button");
        await click("#d-res" + i + " button");
        await btn("带入单笔派单");
      }
      await wait("#d-go");
      assert.equal(await q("#d-form [name=item]").inputValue(), x.item);
      if (i === 0) {
        await click("#d-stress");
        await wait(".d-batch:nth-of-type(3)");
        await btn("回到预览");
        await wait("#d-go");
      }
      const actualPreview = await p
        .locator("#d-preview .d-person .d-who b")
        .allTextContents();
      await click("#d-go");
      await q("#jxMeet").check();
      await q("#jxPay").check();
      assert(await q("#d-confirm").isDisabled());
      await q("#jxPlace").check();
      await click("#d-confirm");
      await wait(".d-order.picked");
      const o = (await read("state")).order;
      for (let field of ["item", "pickup", "dest", "now", "deadline", "points"])
        assert.equal(
          o.task[field],
          x[field],
          field + " " + o.task[field] + " vs " + x[field],
        );
      let snapshot = (await read("dispatch/live")).items[0];
      assert.equal(snapshot.oid, o.id);
      assert.deepEqual(
        snapshot.groups[0].people.map((v) => v.name),
        actualPreview,
      );
      if (i === 0) await shot("04-first-batch");
      await go("demo", "#duoLocal");
      const declines = i === 0 || i === 1 ? 3 : i === 9 ? 1 : 0;
      for (let n = 0; n < declines; n++) {
        await click("#duoLocal");
        await click("#duoPass");
        await wait("#duoLocal");
        let current = (await read("dispatch/live")).items[0];
        assert.equal(current.groups.length, n === 2 ? 2 : 1);
        assert(!current.winner);
      }
      await click("#duoLocal");
      await click("#duoAccept");
      await btn("确认这次交接");
      await wait("#duoDeliver");
      if (i === 0) await shot("05-handoff");
      await click("#duoDeliver");
      await q("#duoOwner")
        .getByText(/确认收餐并转出/)
        .click();
      await wait("#duoPeerRate");
      if (i === 0) {
        await click("#duoPeerRate");
        await click('[data-star="4"]');
        await btn("提交评价");
        await q("#modal").waitFor({ state: "hidden" });
        assert.equal((await read("credit")).live.history[0].received, null);
        await go("credit", "#creditScore");
        await btn("去评价");
        await click('[data-star="5"]');
        await btn("提交评价");
        await q("#modal").waitFor({ state: "hidden" });
        assert.equal((await read("credit")).live.history[0].received, 4);
      }
      const x1 = (await read("dispatch/live")).items[0];
      assert.equal(x1.oid, o.id);
      assert(x1.winner);
      assert.equal(x1.groups.length, Math.floor(declines / 3) + 1);
      const g = x1.groups.flatMap((k) => k.people),
        ids = g.map((v) => v.id);
      assert.equal(new Set(ids).size, ids.length);
      assert.equal(g.filter((c) => c.status === "已婉拒").length, declines);
      assert.equal(g.filter((c) => c.status === "本人已接").length, 1);
      for (const batch of x1.groups) {
        assert(batch.people.length <= 3);
        let before = 100;
        for (const c of batch.people) {
          assert(c.score <= before);
          before = c.score;
          assert(
            Math.abs(
              Object.values(c.scores).reduce((x, v) => x + v, 0) - c.score,
            ) < 0.001,
          );
          assert(
            c.reason.includes("意愿") &&
              c.reason.includes("信用") &&
              c.reason.includes("分钟"),
          );
          assert(c.eta <= x.deadline);
        }
      }
      const money = await read("settlement");
      assert.deepEqual(money.issues, []);
      assert.equal(money.wallet.locked, 0);
      const bill = money.orders[0];
      assert.equal(bill.oid, o.id);
      assert.equal(bill.status, "paid");
      assert.equal(bill.paid + bill.returned, x.points);
      const trace = await read("trace", { oid: o.id });
      assert(Object.values(trace.checks).every(Boolean));
      result.orders.push({
        i: i + 1,
        oid: o.id,
        brief: x.brief,
        item: x.item,
        winner: x1.winner,
        groups: x1.groups.map((k) => k.people.length),
        declines,
        charged: bill.paid,
        returned: bill.returned,
        creditChecked: i === 0,
        agreed: (await read("state")).order.deal.when,
        checks: trace.checks,
        status: bill.status,
      });
      save();
      console.log("done", no, label, x.item, x1.groups.length);
      await go("audit", ".d-order.picked");
      await shot("receipt-" + label);
    }
    await p.reload();
    await wait(".d-order.picked");
    assert.equal(await p.locator(".d-order").count(), 10);
    const live = await download("导出本人回执", "live");
    assert.equal(live.total, 10);
    assert.equal(live.maxGroup, 3);
    assert.equal(live.success, 10);
    assert(live.mean <= 3);
    assert(live.passed);
    assert.deepEqual(
      live.items.map((o) => o.oid),
      result.orders.map((o) => o.oid).reverse(),
    );
    await shot("06-live");
    result.summary = {
      total: live.total,
      success: live.success,
      maxGroup: live.maxGroup,
      mean: live.mean,
      rounds: live.rounds,
    };
    await go("overview", "[data-trace]");
    await shot("07-overview");
    await go("escrow", ".ft-status");
    await shot("08-escrow");
    assert.deepEqual(result.errors, []);
    result.passed = true;
  } catch (e) {
    console.error(no, e.stack);
    result.errors.push(e.message);
    await shot("failure");
    fs.writeFileSync(path.join(db, "failure.txt"), await q("body").innerText());
  } finally {
    result.finished = new Date().toISOString();
    save();
    await p.close();
    proc.kill("SIGTERM");
  }
  return result;
}
(async () => {
  console.log("seed", seed);
  const b = await chromium.launch({
    executablePath:
      process.env.QA_CHROME ||
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
  });
  try {
    const rows = await Promise.all([1, 2, 3].map((n) => run(b, n)));
    if (!rows.every((r) => r.passed)) process.exitCode = 1;
  } finally {
    await b.close();
  }
})();
