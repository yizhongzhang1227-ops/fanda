"use strict";
// Shared by the order page, paired demo and requester's phone.
let statement13,
  labOpen = false,
  stmtSeq = 0,
  selectedBill = "",
  billFilter = "";
const billLabels = {
  held: "担保中",
  dispute: "待复核",
  paid: "已放款",
  refunded: "已退回",
};
const num13 = (n) => (n > 0 ? "+" + n : n === 0 ? "—" : String(n));
function fundLine(o) {
  const paid = ["rate", "done"].includes(o.state),
    back = ["cancelled", "expired"].includes(o.state);
  const cap = o.task.points,
    actual = o.deal?.points;
  const text = guest
    ? paid
      ? "已到账"
      : back
        ? "订单已退回"
        : o.state === "dispute"
          ? "等待复核"
          : "交付后待确认"
    : paid
      ? `已付 ${actual} 分 · 退回 ${cap - actual} 分`
      : back
        ? `已退回 ${cap} 分`
        : `冻结 ${cap} 分 · ` +
          (o.state === "dispute"
            ? "等待复核"
            : actual && o.state !== "review"
              ? `收餐后退 ${cap - actual} 分`
              : "超时全退");
  return `<div class="ft-line"><span>${glyph("escrow")} ${esc(text)}</span>${guest ? "" : "<a href=\"#escrow\" onclick=\"selectedBill='';billFilter=''\">查看账单 ›</a>"}</div>`;
}
function casePicker(k) {
  if (k === "cancel") return "";
  const dispute = k === "dispute";
  const options = dispute
    ? ["未收到餐品", "餐品不符", "交接异常", "送达待核实"]
    : [
        k === "resolve_pay" ? "双方确认已交付" : "双方确认未交付",
        ...(k === "resolve_refund" ? ["核实接单人未履约"] : []),
        "双方协商一致",
        "人工核实",
      ];
  return `<label class="ft-select">${dispute ? "争议原因" : "裁定依据"}<select id="caseValue" required><option value="">请选择</option>${options.map((x) => `<option value="${x}">${x === "核实接单人未履约" ? x + "（影响其履约率）" : x}</option>`).join("")}</select></label>`;
}
function submitCase(kind, oid, rev, peer = false) {
  if (S.order?.id !== oid || S.order.rev !== rev)
    return toast("订单已变化，请重新核对。", true);
  const field = $("caseValue");
  if (field && !field.reportValidity()) return;
  const extra = field
    ? { [kind === "dispute" ? "reason" : "basis"]: field.value }
    : {};
  return peer ? duoAct(kind, extra) : act(kind, S.actor, extra);
}
function peerCase() {
  modal(
    "接单人申请复核",
    casePicker("dispute") +
      btn(
        "提交复核",
        `submitCase('dispute','${S.order.id}',${S.order.rev},true)`,
        "primary",
        "confirmButton",
      ),
  );
}
async function loadAccount() {
  const count = ++stmtSeq;
  try {
    const data = await api("/api/settlement");
    if (count !== stmtSeq || page !== "escrow" || labOpen) return;
    if (
      data.orders[0]?.oid !== statement13?.orders[0]?.oid ||
      data.orders[0]?.status !== statement13?.orders[0]?.status
    ) {
      selectedBill = "";
      billFilter = "";
    }
    statement13 = data;
    drawAccount();
  } catch (e) {
    if (page === "escrow" && !labOpen) mountErr(e);
  }
}
async function openLab() {
  labOpen = true;
  target.innerHTML =
    '<div class="ft-head"><h2>独立演练</h2><button class="fd-btn" onclick="render()">回到饭搭账单</button></div><div id="lab13"></div>';
  await TrustUI.mount($("lab13"), api, "escrow", S.actor);
}
function limits13() {
  const w = statement13.wallet;
  modal(
    "设置担保限额",
    `<p class="fd-desc">修改后对新订单生效。每日按北京时间零点重算，已退回的积分不占用额度。</p>
    <form id="limits13"><label class="ft-select">单笔上限 · 1–50 分<input type="number" id="cap13" min="1" max="50" required value="${w.onecap}"></label>
    <label class="ft-select">每日上限 · 1–500 分<input type="number" id="day13" min="1" max="500" required value="${w.daycap}"></label>
    <button class="fd-btn primary" type="submit">保存限额</button></form>`,
  );
  $("limits13").onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api("/api/trust/limits", {
        onecap: +$("cap13").value,
        daycap: +$("day13").value,
      });
      closeM();
      await loadAccount();
      toast("新订单将使用更新后的限额");
    } catch (e) {
      error(e);
    }
  };
}
function chooseBill(i) {
  selectedBill = statement13.orders[i].oid;
  drawAccount();
  if (compact()) $("ftDetail").scrollIntoView({ block: "start" });
}
function drawAccount() {
  const { wallet: w, orders, issues } = statement13,
    bad = issues.length > 0;
  const options = orders.filter((o) => !billFilter || o.status === billFilter);
  const order = options.find((x) => x.oid === selectedBill) || options[0];
  const ratio = Math.min(100, (100 * w.today) / w.daycap);
  target.innerHTML = `<section class="ft-wrap"><div class="ft-head">
  <div><h1>积分担保</h1><p>${esc(S.name)}的饭搭账户 · 仅使用虚拟积分</p></div>
  <div class="ft-act">${btn("结算演练", "openLab()", "sm")}${btn("设置限额", "limits13()", "sm")}${link(inService(S.order) ? "继续订单" : "发起互助", inService(S.order) ? "room" : "new", "primary sm")}</div></div>
  <div class="ft-summary">
   <div class="ft-purse"><div><span>可用积分</span><b>${w.avail}</b></div>
    <div><span>担保冻结</span><b>${w.locked}</b></div>
    <svg viewBox="0 0 120 116" aria-hidden="true"><g transform="rotate(12 60 55)" stroke="#ffe39c" stroke-width="3.4" stroke-linejoin="round" fill="#135942"><rect x="15" y="30" width="87" height="64" rx="13"/><path d="M24 30L74 9Q81 7 82 15L86 30" fill="#ffca54"/><path d="M17 39h83"/><rect x="72" y="50" width="36" height="24" rx="9" fill="#ffca54"/><circle cx="83" cy="62" r="4" fill="#135942" stroke="none"/></g></svg>
   </div>
   <div class="ft-card ft-limits"><div class="ft-row"><b>今日已用</b><strong>${w.today} / ${w.daycap} 分</strong></div>
    <div class="ft-track"><div style="width:${ratio}%"></div></div>
    <div class="ft-row"><span>单笔上限 ${w.onecap} 分</span><span>今日剩余 ${w.remaining} 分</span></div></div>
  </div>
  <div class="ft-check ${bad ? "bad" : ""}"><span>${bad ? esc(issues.join(" · ")) : orders.length ? `✓　${orders.length} 笔订单已核对，流水与账户余额一致` : "还没有订单，发单后会自动记账"}</span><div><button onclick="flow13()">结算规则</button><button onclick="loadAccount()">重新对账</button></div></div>
  <div class="ft-grid"><section class="ft-card ft-list"><div class="ft-row"><h2>订单账单</h2>
   <select aria-label="筛选账单" onchange="billFilter=this.value;selectedBill='';drawAccount()">
   ${Object.entries({ "": "全部状态", ...billLabels })
     .map(
       ([k, v]) =>
         `<option value="${k}" ${k === billFilter ? "selected" : ""}>${v}</option>`,
     )
     .join("")}</select></div>
   <div class="ft-scroll">${options.map((o) => `<button class="ft-bill ${o === order ? "selected" : ""}" onclick="chooseBill(${orders.indexOf(o)})"><div><b>${esc(o.item)}</b><small>${o.time}</small></div><div><strong>${o.paid || o.held || o.returned} 分</strong><small>${billLabels[o.status]}</small></div></button>`).join("") || "<p>暂无匹配订单</p>"}</div>
  </section><section id="ftDetail" class="ft-card">${order ? detail13(order) : empty13()}</section></div></section>`;
}
function empty13() {
  return `<div class="ft-empty"><img src="./logo.svg" width="62" alt=""><h2>从一份热干面开始</h2><p>发单时先冻结预算，确认收餐后按约放款。<br>超时未接单会自动退回，有争议可申请人工复核。</p>${link(inService(S.order) ? "查看订单" : "去带饭", inService(S.order) ? "room" : "new", "primary")} ${mobileOwner ? "" : link("双端演示", "demo")}</div>`;
}
function detail13(o) {
  const c = o.case,
    frozen = o.held > 0,
    live = o.oid === S.order?.id;
  const labels = [
    ["授权冻结", o.cap],
    [frozen ? "仍在冻结" : "实际放款", o.held || o.paid],
    ["已退回", o.returned],
  ];
  return `<div class="ft-row"><div><h2>${esc(o.item)}</h2><small>${esc(o.oid)}　·　${esc(S.status[o.stage])}</small></div><span class="ft-status ${frozen ? "hold" : ""}">${billLabels[o.status]}</span></div>
  <div class="ft-values">${labels.map(([l, n]) => `<div>${l}<strong>${n} 分</strong></div>`).join("")}</div>
  ${
    c
      ? `<div class="ft-case"><b>${esc(nameOf(c.by) || "当事人")}发起复核 · ${esc(c.reason)}</b>
    <p>${c.closed ? `${when(c.closed)}　${esc(c.basis)} · 裁定${esc(c.outcome)}` : `${when(c.opened || o.created)}　暂停结算，约定 ${o.agreed} 分。由电脑端模拟裁判处理。`}</p>
    ${!c.closed && live && !mobileOwner ? btn("按约放款", "confirmExtra('resolve_pay')", "primary sm") + btn("全额退回", "confirmExtra('resolve_refund')", "sm") : ""}</div>`
      : ""
  }
  ${o.reason ? `<p>${esc(o.reason)}</p>` : ""}
  ${frozen && !c ? `<p>${["delivery", "receipt"].includes(o.stage) ? `收餐后付 ${o.agreed} 分，差额 ${o.cap - o.agreed} 分原路退回。` : `${when(o.expires)} 前未完成双方确认，将全额退回。`}</p>` : ""}
  <details class="ft-history" ${c && !c.closed ? "open" : ""}><summary>核对交接记录 · ${o.steps.length} 个节点</summary><div>${o.steps.map((m) => `<span>${esc(m.step)}<small>${esc(m.at)}</small></span>`).join("")}</div></details>
  <div class="ft-row"><h3>积分流水</h3><button class="ft-text" onclick="download13(${statement13.orders.indexOf(o)})">导出明细 ↓</button></div>
  <div class="ft-table"><div><span>事件 / 时间</span><span>可用变动</span><span>冻结变动</span><span>可用余额</span></div>
    ${o.events.map((e) => `<div><span><b>${esc(e.event)}</b><small>${esc(e.name)} · ${e.time.slice(-8)}</small></span><span>${num13(e.delta_a)}</span><span>${num13(e.delta_l)}</span><span>${e.after_a ?? "保密"}</span></div>`).join("")}</div>
  <div class="ft-row ft-end"><small>${o.ok ? "✓ 本单收支平衡" : "请检查本单流水"} · 各行显示对应人的积分</small>${live ? link("查看订单", "room", "sm") : ""}</div>`;
}
function download13(i) {
  const o = statement13.orders[i];
  const rows = [
    [
      "订单号",
      "流水号",
      "时间",
      "角色",
      "事件",
      "可用变动",
      "冻结变动",
      "可用余额",
      "冻结余额",
    ],
    ...o.events.map((e) => [
      o.oid,
      e.id,
      e.time,
      e.name,
      e.event,
      e.delta_a,
      e.delta_l,
      e.after_a,
      e.after_l,
    ]),
  ];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\ufeff" + rows.map((r) => r.join(",")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
  );
  a.download = o.oid + "-账单.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
function flow13() {
  modal(
    "一笔饭搭订单怎么结算",
    `<div class="ft-flow"><b>发单授权 → 冻结预算</b>
  <p>等待接单 → 双方确认 → 送达 → 本人确认收餐 → 放款并退差额</p>
  <p>撤回或超时未确认 → 退回全部冻结积分</p>
  <p>双方确认后有争议 → 保持冻结 → 电脑端人工裁定 → 全退或按约放款</p>
  <small>单笔默认 50 分，每日默认 100 分。以发单日计算占用，退回部分释放额度。结算演练和带饭订单分账。</small></div>`,
  );
}
