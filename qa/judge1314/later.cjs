const fs = require("fs"),
  path = require("path"),
  assert = require("node:assert/strict"),
  crypto = require("crypto"),
  { execFileSync } = require("child_process");
module.exports = async ({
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
}) => {
  const low = crypto.randomInt(1, 6),
    max = crypto.randomInt(10, 30),
    day = crypto.randomInt(41, 88);
  await caps(low, day);
  await order(1, false, "超过单笔上限");
  await caps(max, low);
  await order(2, false, "超过今日上限");
  await caps(max, day);
  const before = await stat();
  assert.equal(before.wallet.locked, 0);
  assert.equal(before.wallet.avail, 100);
  await shot("13-限额保存");
  log("13-限额拒单及恢复", { low, max, day });
  const normal = await order(3);
  await accepted();
  await arrive();
  await q("#duoOwner")
    .getByText(/确认收餐并转出/)
    .click();
  await wait("#duoPeerRate");
  const paid = (await stat()).orders[0];
  assert.equal(paid.status, "paid");
  assert(paid.paid > 0 && paid.returned > 0);
  assert.equal(paid.paid + paid.returned, normal.cap);
  assert.equal(paid.oid, normal.oid);
  const peerStars = crypto.randomInt(2, 6),
    selfStars = crypto.randomInt(1, 6);
  await click("#duoPeerRate");
  await vote(peerStars, "配合及时");
  const pre = (await api("credit")).live;
  assert.equal(pre.history[0].received, null);
  assert.equal(pre.score.score, 70);
  await go("credit", "#creditScore");
  assert.equal(await read("#creditScore"), "70");
  assert(!(await read(".cr-order")).includes("配合及时"));
  await shot("14-双盲未公开");
  log("13-本人收餐放款退差", {
    oid: paid.oid,
    cap: paid.cap,
    paid: paid.paid,
    returned: paid.returned,
  });
  const active = await order(4);
  await go("credit", "#creditScore");
  await click('[data-do="detail:' + paid.oid + '"]');
  await wait("#starRow");
  await click('[data-star="' + selfStars + '"]');
  await q("#note").fill("按时取餐");
  await fresh("#creditScore");
  await click('[data-do="detail:' + paid.oid + '"]');
  await wait("#starRow");
  assert.equal(await q("#note").inputValue(), "按时取餐");
  assert.equal(await q("#stars").inputValue(), String(selfStars));
  await btn("提交评价");
  await hide("#modal");
  await wait("#creditScore");
  const expected = 49 + peerStars * 6;
  await check(async () => +(await read("#creditScore")) === expected);
  const history = (await api("credit")).live.history;
  assert.equal(history[0].received, peerStars);
  assert.equal(history[0].given, selfStars);
  assert.equal((await stat()).wallet.locked, active.cap);
  await shot("14-补评复算");
  await click('[data-do="detail:' + paid.oid + '"]');
  await wait(".finished");
  assert((await read("#modal")).includes("配合及时"));
  assert((await read("#modal")).includes("按时取餐"));
  await p.keyboard.press("Escape");
  log("14-双盲、刷新恢复、跨单补评、旧单详情、确认不动新单冻结", {
    oid: paid.oid,
    selfStars,
    peerStars,
    expected,
    actual: expected,
  });
  await go("room", "#order");
  await btn("撤回委托");
  await click("#confirmButton");
  await check(async () => (await api("state")).order.state === "cancelled");
  const cancel = (await stat()).orders[0];
  assert.equal(cancel.oid, active.oid);
  assert.equal(cancel.returned, active.cap);
  log("13-撤回全退", { oid: active.oid, returned: cancel.returned });
  for (const [i, helper, refund] of [
    [5, true, false],
    [6, false, true],
  ]) {
    const h = await order(i);
    await accepted();
    if (!helper) await arrive();
    if (helper)
      await q("#duoHelper").getByText("申请复核", { exact: true }).click();
    else await q("#duoOwner").getByText("遇到问题", { exact: true }).click();
    const reason = helper
      ? "交接异常"
      : ["餐品不符", "未收到餐品", "送达待核实"][n - 1];
    await q("#caseValue").selectOption(reason);
    await click("#confirmButton");
    await check(async () => (await api("state")).order.state === "dispute");
    await go("escrow", ".ft-case");
    await fresh(".ft-case");
    let x = (await stat()).orders[0];
    assert.equal(x.held, h.cap);
    assert.equal(x.paid, 0);
    assert.equal(x.status, "dispute");
    await q('[aria-label="筛选账单"]').selectOption("dispute");
    await wait(".ft-case");
    assert.equal(await p.locator(".ft-bill").count(), 1);
    await shot("13-争议冻结-" + i);
    await btn(refund ? "全额退回" : "按约放款");
    await wait("#caseValue");
    await click("#confirmButton");
    assert(await q("#caseValue").isVisible());
    const basis = refund ? "核实接单人未履约" : "双方确认已交付";
    await q("#caseValue").selectOption(basis);
    await click("#confirmButton");
    await check(
      async () =>
        (await api("settlement")).orders[0].status ===
        (refund ? "refunded" : "paid"),
    );
    await fresh(".ft-case");
    x = (await stat()).orders[0];
    assert.equal(x.oid, h.oid);
    assert.equal(x.held, 0);
    assert.equal(x.paid + x.returned, h.cap);
    assert.equal(x.case.basis, basis);
    assert.equal(x.case.by === "P00", !helper);
    if (helper) {
      assert(!x.steps.some((s) => s.step === "确认收餐"));
      assert(x.paid > 0);
    }
    if (refund) {
      assert.equal(x.paid, 0);
      assert.equal(x.returned, h.cap);
      assert.equal(
        (await api("credit")).live.history.find((r) => r.oid === h.oid).done,
        false,
      );
    }
    await btn("重新对账");
    await wait(".ft-check");
    assert(!(await q(".ft-check").getAttribute("class")).includes("bad"));
    await shot("13-争议裁定-" + i);
    log(helper ? "13-接单人争议裁定放款" : "13-发单人争议裁定退回并计未履约", {
      oid: x.oid,
      reason,
      basis,
      paid: x.paid,
      returned: x.returned,
    });
  }
  const final = await stat(),
    filters = {};
  for (const [k, status] of [
    ["held", "担保中"],
    ["paid", "已放款"],
    ["refunded", "已退回"],
    ["dispute", "待复核"],
    ["", "全部状态"],
  ]) {
    await q('[aria-label="筛选账单"]').selectOption(k);
    const count = await p.locator(".ft-bill").count();
    assert.equal(
      count,
      final.orders.filter((x) => !k || x.status === k).length,
    );
    filters[status] = count;
  }

  await p.locator(".ft-bill").filter({ hasText: menu[3] }).click();
  await wait(".ft-history");
  await click(".ft-history summary");
  const download = p.waitForEvent("download");
  await btn("导出明细 ↓");
  const f = await download;
  assert(f.suggestedFilename().includes(paid.oid));
  const filePath = path.join(root, "statement.csv");
  await f.saveAs(filePath);
  const lines = fs
    .readFileSync(filePath, "utf8")
    .trim()
    .split(/\r?\n/)
    .slice(1);
  assert.equal(lines.length, paid.events.length);
  assert(lines.every((s) => s.startsWith(paid.oid + ",")));
  await shot("13-筛选导出");
  log("13-账单五种筛选、重对与CSV", {
    filters,
    rows: lines.length,
    oid: paid.oid,
    issues: final.issues,
  });
  const output = execFileSync(
    "python3",
    [
      "-B",
      "tools/check_credit.py",
      "--db",
      path.join(db, "campus.sqlite3"),
      "--out",
      path.join(root, "credit-check.html"),
    ],
    { cwd: project, encoding: "utf8" },
  );
  assert(output.includes("42 / 42"));
  await p.route("file://**", (r) => r.continue());
  await p.goto("file://" + path.join(root, "credit-check.html"));
  await wait(".cards");
  await shot("14-后端复算");
  log("14-21个角色实际与模拟独立复算", { checks: 42, passed: 42 });
};
