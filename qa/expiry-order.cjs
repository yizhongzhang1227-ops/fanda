"use strict";
module.exports = async ({
  p,
  browser,
  check,
  shot,
  q,
  api,
  go,
  btn,
  click,
  wait,
  setting,
  response,
  round,
  base,
  assert,
}) => {
  await go(p, "privacy", ".jx-hero");
  await btn(p, "权限与防骚扰");
  await setting(p, "shareBlock", true);
  await go(p, "demo", "#brief");
  const meal = ["香菇盖浇饭", "青菜炒饭", "加蛋热干面"][round - 1];
  await p.fill("#brief", "帮我带一份" + meal);
  await p.getByText(meal, { exact: true }).first().waitFor();
  for (const id of ["#jxPay", "#jxPlace", "#jxMeet"]) await q(p, id).check();
  await click(p, "#delegate");
  await click(p, "#duoLocal");
  await click(p, "#duoAccept");
  await btn(p, "确认这次交接");
  await wait(p, "#duoDeliver");
  const r = response(p, "zone");
  await btn(p, "申请生活区");
  assert((await (await r).json()).waiting);
  await wait(p, ".jx-review");
  const start = Date.now();
  if (round !== 2) {
    const grant = response(p, "resolve");
    await btn(p, "仅同意本次");
    assert.equal((await (await grant).json()).pending.length, 0);
  }
  if (round === 3) {
    await p.reload();
    await wait(p, "#duoDeliver");
  }
  await shot(p, "01-requested");
  check("生活区领取计时开始", {
    round,
    approved: round !== 2,
    reloaded: round === 3,
  });
  await p.waitForTimeout(121000);
  const elapsed = (Date.now() - start) / 1000;
  const poll = response(p, "poll");
  await btn(p, "查看答复");
  assert.equal((await (await poll).json()).status, "none");
  await p
    .locator("#jxReply")
    .getByText(/暂无可领取/)
    .waitFor();
  const state = await api(p, "boundary/state");
  assert.equal(state.pending.length, 0);
  assert(state.logs.some((x) => x.decision === "撤销" && x.rule === "expired"));
  await shot(p, "02-expired");
  check("超过两分钟后无法领取，审计存在撤销记录", {
    elapsed,
    oid: state.order,
  });
  await click(p, "#duoDeliver");
  await q(p, "#duoOwner")
    .getByText(/确认收餐并转出/)
    .click();
  await wait(p, "#duoPeerRate");
  const ledger = await api(p, "settlement");
  assert.equal(ledger.wallet.locked, 0);
  assert.deepEqual(ledger.issues, []);
  check("授权过期不影响履约及结算", true);
};
