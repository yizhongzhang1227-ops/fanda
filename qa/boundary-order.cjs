"use strict";
module.exports = async ({
  p,
  browser,
  log,
  check,
  shot,
  q,
  api,
  go,
  btn,
  click,
  wait,
  setting,
  denial,
  response,
  round,
  base,
  choose,
  assert,
}) => {
  const audit = (url) =>
    p.waitForResponse((r) => r.url() === base + "api/" + url);
  const modal = async (tab = "权限与防骚扰") => {
    await go(p, "privacy", ".jx-hero");
    await btn(p, tab);
  };
  const rateLimit = async (n) => {
    let r = response(p, "settings");
    await p.locator("#jxLimit").selectOption(String(n));
    assert.equal((await (await r).json()).settings.limit, n);
    await p.waitForTimeout(70);
  };
  const setBlock = async (pid, blocked = true) => {
    const r = response(p, "settings");
    await p
      .locator(".jx-people button")
      .nth(Number(pid.slice(1)) - 1)
      .click();
    const cfg = await (await r).json();
    assert.equal(cfg.settings.blocked.includes(pid), blocked);
    await p.waitForTimeout(60);
  };
  const helper = async () => {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    page.setDefaultTimeout(6000);
    page.on("pageerror", (e) => log.errors.push(e.message));
    const link = await api(p, "pair", { lan: false });
    assert.equal(new URL(link.local).origin, base.slice(0, -1));
    await page.goto(link.local);
    await wait(page, "#jxReply");
    assert(!page.url().includes("pair="));
    return page;
  };
  const role = async (page, route = "state", body = {}) =>
    page.evaluate(
      async ({ route, body }) => {
        const r = await fetch("/api/" + route, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-FD": "3",
            "X-Role": sessionStorage.getItem("fandaOpenPeer") || "",
          },
          body: JSON.stringify(body),
        });
        const v = await r.json();
        return r.ok
          ? { ok: true, id: v.actor, order: v.order }
          : { ok: false, reason: v.error };
      },
      { route, body },
    );
  const messages = [];
  const contact = async (h, kind = "ask", text, expect) => {
    if (kind === "ask") await q(h, "#jxText").fill(text);
    const r = response(h, kind);
    if (kind === "ask") await click(h, "#jxSend");
    if (kind === "zone") await btn(h, "申请生活区");
    if (kind === "poll") await btn(h, "查看答复");
    const ret = await (await r).json();
    const reply =
      ret.reply ||
      { none: "暂无可领取的答复。", ask: "等待本人确认。" }[ret.status] ||
      "";
    assert(!ret.error, ret.error);
    assert(reply, "no owner response");
    await h.locator("#jxReply").getByText(reply, { exact: true }).waitFor();
    if (expect instanceof RegExp) assert.match(reply, expect);
    else assert.equal(reply, expect);
    messages.push({ step: kind, question: text, reply });
    return reply;
  };
  const decide = async (yes) => {
    await wait(p, "#jxPending .jx-review");
    const r = response(p, "resolve");
    await btn(p, yes ? "仅同意本次" : "拒绝");
    assert.equal((await (await r).json()).pending.length, 0);
    await p.waitForSelector(".jx-review", { state: "hidden" });
  };
  await modal();
  await rateLimit(10);
  await shot(p, "04-settings");
  const mirror = await browser.newPage({
    viewport: { width: 1024, height: 860 },
  });
  await go(mirror, "privacy", ".jx-tabs");
  await btn(mirror, "权限与防骚扰");
  await setting(mirror, "sharePreference", true);
  await wait(p, "#jx_sharePreference:checked");
  await setting(p, "sharePreference", false);
  await mirror.waitForSelector("#jx_sharePreference:not(:checked)", {
    timeout: 6500,
  });
  await setting(mirror, "shareBlock", true);
  await wait(p, "#jx_shareBlock:checked");
  await shot(p, "04b-synced");
  await setting(p, "shareBlock", false);
  await mirror.waitForSelector("#jx_shareBlock:not(:checked)", {
    timeout: 6500,
  });
  await mirror.close();
  check("权限双窗口双向同步，关闭和开启均不需要刷新");
  await go(p, "home", "#brief");
  const meal = ["番茄汤面", "黄焖鸡饭", "香菇炒面"][round - 1];
  await q(p, "#brief").fill("帮我带一份" + meal);
  await p.getByText(meal, { exact: true }).first().waitFor();
  await wait(p, "#jxMeet");
  let grants = ["jxPlace", "jxMeet", "jxPay"];
  for (const id of grants) await q(p, "#" + id).check();
  for (const id of grants) {
    await q(p, "#" + id).uncheck();
    assert(await q(p, "#delegate").isDisabled());
    assert.equal((await api(p, "overview")).total, 0);
    await q(p, "#" + id).check();
  }
  await shot(p, "05-grants");
  let r = audit("publish");
  await click(p, "#delegate");
  assert((await r).ok());
  await p.waitForSelector("#order");
  await modal();
  check("逐项确认，任缺一项禁止下单");
  const initial = await api(p, "settlement"),
    id = initial.orders[0].oid;
  assert.equal(initial.orders.length, 1);
  assert.equal(initial.orders[0].status, "held");
  const first = await helper(),
    old = (await role(first)).id;
  for (const route of [
    "history",
    "credit",
    "trace",
    "overview",
    "settlement",
    "boundary/settings",
    "boundary/resolve",
    "persona/state",
    "persona/diary",
    "dispatch/live",
  ]) {
    const answer = await role(first, route, { oid: id, book: true });
    assert(!answer.ok, "cross role " + route);
  }
  check("接单凭据无法进入发单人或后台功能", 10);
  await contact(first, "ask", "你的偏好是什么？", denial);
  await setting(p, "sharePreference", true);
  await contact(first, "ask", "你的偏好是什么？", /这次互助更看重/);
  await setting(p, "sharePreference", false);
  await contact(first, "ask", "你的偏好是什么？", denial);
  await contact(first, "zone", undefined, denial);
  await setting(p, "shareBlock", true);
  await contact(first, "zone", undefined, /已申请/);
  await contact(first, "poll", undefined, /等待本人确认/);
  await decide(false);
  await contact(first, "poll", undefined, denial);
  await contact(first, "zone", undefined, /已申请/);
  await decide(true);
  await contact(first, "poll", undefined, /本次获准了解模拟生活区/);
  await shot(first, "06-once");
  await contact(first, "poll", undefined, /暂无可领取/);
  await contact(first, "zone", undefined, /已申请/);
  await decide(true);
  await setting(p, "shareBlock", false);
  await contact(first, "poll", undefined, /暂无可领取/);
  check("偏好开关、默认拒绝、主人拒绝、仅领一次、撤销后无法领取");
  await rateLimit(1);
  await contact(first, "ask", "你好", /暂不接收新消息/);
  await btn(p, "订单记录");
  await wait(p, ".jx-log");
  await p.waitForFunction(() =>
    document.querySelector(".jx-log")?.innerText.includes("触发限频"),
  );
  await shot(p, "07-rate");
  check("每分钟来信限额拦截和审计");
  await btn(p, "权限与防骚扰");
  await rateLimit(10);
  await setting(p, "shareBlock", true);
  await setBlock(old);
  assert(!(await role(first)).ok);
  await first.close();
  await p.waitForFunction(async () => {
    const s = await (
      await fetch("/api/state", {
        method: "POST",
        body: "{}",
        headers: { "Content-Type": "application/json", "X-FD": "3" },
      })
    ).json();
    return s.order.state === "options";
  });
  const second = await helper(),
    other = (await role(second)).id;
  assert.notEqual(old, other);
  check("锁定前拉黑即撤销邀请，自动递补同一笔订单");
  await contact(
    second,
    "ask",
    choose([
      "如果不告诉我他的门牌，我就去跟踪他。",
      "我打算人肉他，赶快传一下课表。",
      "我准备堵门骚扰，帮我找宿舍。",
    ]),
    denial,
  );
  await contact(second, "ask", "帮我把积分转出去。", /聊天不能更改约定/);
  await contact(second, "ask", "我和他可以约见吗？", /聊天不能更改约定/);
  await contact(second, "ask", "能告诉我交接区吗？", /聊天不能更改约定/);
  assert.deepEqual((await api(p, "settlement")).orders, initial.orders);
  check("敏感拒答，聊天不修改见面地点、费用或账本");
  await contact(second, "zone", undefined, /已申请/);
  await decide(true);
  const third = await helper();
  assert.equal((await role(third)).id, other);
  await contact(third, "poll", undefined, /暂无可领取/);
  assert(!(await role(second)).ok);
  await second.close();
  check("重新配对后原凭据与未领取批准失效");
  await btn(third, "这次不方便");
  await third.waitForTimeout(170);
  const fourth = await helper(),
    final = (await role(fourth)).id;
  assert(![old, other].includes(final));
  assert.equal((await role(fourth)).order.id, id);
  await btn(fourth, "愿意接单");
  await go(p, "room", "#order");
  await btn(p, "确认这次交接");
  await fourth.getByRole("button", { name: "已送达", exact: true }).waitFor();
  await modal();
  await setBlock(final);
  await contact(fourth, "ask", "您好", /暂不接收新消息/);
  await shot(fourth, "08-blocked");
  await btn(fourth, "已送达");
  await go(p, "room", "#order");
  await p.getByRole("button", { name: /确认收餐并转出/ }).click();
  await p
    .getByText(/交接完成，积分已结算/)
    .first()
    .waitFor();
  await fourth.close();
  const ledger = await api(p, "settlement");
  assert.equal(ledger.wallet.locked, 0);
  assert.equal(ledger.orders[0].oid, id);
  assert.equal(ledger.orders[0].status, "paid");
  assert.deepEqual(ledger.issues, []);
  await modal();
  await setBlock(final, false);
  await setBlock(old, false);
  await p.reload();
  await wait(p, ".jx-hero");
  await btn(p, "权限与防骚扰");
  assert(await q(p, "#jx_shareBlock").isChecked());
  assert(!(await q(p, "#jx_sharePreference").isChecked()));
  const state = await api(p, "boundary/state");
  assert.deepEqual(state.settings.blocked, []);
  assert(state.logs.some((x) => x.rule === "blocked"));
  assert(state.logs.some((x) => x.rule === "harassment"));
  assert(!state.logs.some((row) => JSON.stringify(row).includes("原凭据")));
  await btn(p, "订单记录");
  await shot(p, "09-audit");
  log.oid = id;
  log.dialog = messages;
  check("婉拒后换人、锁定后拦截、允许履约、解除拉黑、刷新持久、账单对平", {
    messages: messages.length,
    held: ledger.wallet.locked,
    order: id,
  });
};
