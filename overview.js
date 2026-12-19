/* All owner data below is read from a single committed SQLite snapshot. */
const Workspace = (() => {
  let model,
    generation = 0,
    filter = "all",
    query = "",
    refreshed = 0,
    busy = false;
  const badge = {
    paid: "已放款",
    refunded: "已退回",
    held: "担保中",
    dispute: "争议中",
  };
  const shortcuts = [
    ["home", "发起互助", "一句话下单"],
    ["privacy", "授权与隐私", "界限与防骚扰"],
    ["dispatch", "顺路匹配", "排序与递补"],
    ["escrow", "积分担保", "流水与争议"],
    ["credit", "互助信用", "互评与履约"],
    ["diary", "豚豚日记", "回谈与分享"],
  ];
  const action = (label, page, kind = "") =>
    `<a class="ws-action ${kind}" href="#${page}">${label} <span>↗</span></a>`;
  const shortcut = ([k, title, hint]) =>
    `<a href="#${k}"><i>${glyph(k)}</i><span><b>${title}</b><small>${hint}</small></span></a>`;
  function intro(v) {
    let o = v.latest,
      w = v.wallet,
      activeNow = inService(o),
      due = o?.state === "rate" && !o.ratings.P00;
    let title = activeNow
      ? o.task.item
      : due
        ? "这单还满意吗？"
        : "今天，谁顺路？";
    let status = activeNow
      ? S.status[o.state] + " · " + o.task.fromName + " → " + o.task.toName
      : due
        ? "已结算。给搭子留个评价，或直接开新单。"
        : "告诉豚豚想吃什么，它会帮你找搭子、商量时间和积分。";
    const left = v.approvals ? link("有生活区申请待确认", "privacy", "sm") : "";
    return `<div class="ws-banner">
      <div class="ws-hero"><div class="ws-scene"></div><div class="ws-pitch">
      <div class="ws-tag"><span></span> 武汉大学 · 校园互助　 /　 ${esc(v.voice)}型豚豚</div>
      <h1>${esc(title)}</h1><p>${esc(status)}</p>
      <div class="ws-flex">${action(activeNow ? "处理订单" : due ? "去评价" : "发起互助", activeNow || due ? "room" : o?.state === "rate" ? "new" : "home", "main")}${left || action(activeNow ? "查看路线" : due ? "新开订单" : mobileOwner ? "查看订单" : "双端演示", activeNow ? "map" : due ? "new" : mobileOwner ? "room" : "demo")}</div>
      </div></div>
      <section class="ws-wallet"><div class="ws-flex"><b>我的账户</b><a href="#escrow">查看流水　→</a></div>
      <div class="ws-count"><strong>${w.avail}</strong><span>可用积分</span></div>
      <div class="ws-meter"><i style="width:${Math.min(100, (100 * w.today) / w.daycap)}%"></i></div>
      <div class="ws-flex"><span>今日已用 ${w.today} / ${w.daycap}</span><span>冻结 ${w.locked} 分</span></div>
      <div class="ws-metrics"><a href="#room"><strong>${v.total}</strong>累计委托</a><a href="#credit"><strong>${v.reviews}</strong>待我评价</a><a href="#credit"><strong>${v.score}</strong>互助信用</a></div>
      </section></div>`;
  }
  function rows() {
    const list = $("wsRows");
    if (!list || !model) return;
    const found = model.orders.filter(
      (x) =>
        (filter === "all" ||
          x.status === filter ||
          (filter === "due" && x.state === "rate" && !x.mine)) &&
        [x.oid, x.item, x.start, x.end].some((t) =>
          t.toLowerCase().includes(query.toLowerCase()),
        ),
    );
    if (!found.length) {
      list.innerHTML = model.orders.length
        ? '<div class="ws-empty">没有符合条件的记录。<button onclick="Workspace.clear()">清除筛选</button></div>'
        : `<div class="ws-empty">${glyph("room")}<div><b>还没有互助订单</b><small>发单后，可在这里核对授权、派单、积分和日记。</small></div>${action("发起第一单", "home")}</div>`;
      return;
    }
    list.innerHTML = found
      .map(
        (x) => `<div class="ws-order">
      <div><b>${esc(x.item)}</b><small>${esc(x.oid)}</small></div>
      <div>${esc(x.start)} → ${esc(x.end)}<small>${esc(x.time)} · 第 ${x.rounds} 批</small></div>
      <div>${esc(x.state === "rate" && x.mine ? "已评价" : S.status[x.state])}<small>${esc(badge[x.status] || "待核")} · ${x.amount} 分</small></div>
      <div><button data-trace="${esc(x.oid)}">核对全程</button><button data-book="${esc(x.oid)}">日记</button></div>
    </div>`,
      )
      .join("");
  }
  async function trace(oid) {
    const v = await api("/api/trace", { oid });
    if (page !== "overview") return;
    const ok = Object.values(v.checks).every(Boolean);
    modal(
      "核对全程",
      `<section class="ws-trace"><b>${esc(v.item)}　·　${esc(v.status)}</b><small>${esc(v.oid)}</small>
    <div class="ws-flags">${Object.entries(v.checks)
      .map(
        ([k, x]) =>
          `<span class="${x ? "" : "warn"}">${x ? "✓" : "!"} ${esc(k)}</span>`,
      )
      .join("")}</div>
    ${ok ? "" : "<p>有记录待复核，请核实订单后再继续。</p>"}
    <dl>${[
      ["本人授权", v.grants.join(" → ") || "无授权记录"],
      [
        "邀请批次",
        v.batches.map((n, i) => `第 ${i + 1} 批 ${n} 人`).join("、") ||
          "未邀请",
      ],
      ["助手协商", v.turns + " 轮回谈"],
      [
        "积分担保",
        `最初冻结 ${v.cap} · 仍冻结 ${v.held} · 放款 ${v.paid} · 退回 ${v.returned}`,
      ],
      ["互助信用", v.feedback],
      [v.style + "型日记", v.story],
    ]
      .map(([k, t]) => `<dt>${esc(k)}</dt><dd>${esc(t)}</dd>`)
      .join("")}</dl>
    <div class="ws-ledger"><b>我的积分流水</b>${v.ledger.map((x) => `<div><span>${esc(x.time.slice(-8))}　${esc(x.event)}</span><span>可用 ${signed(x.available)} · 冻结 ${signed(x.frozen)}</span></div>`).join("")}</div>
    <div class="fd-actions"><button class="fd-btn primary" id="wsExport">保存核对记录</button><button class="fd-btn" id="wsDiary">本单日记</button></div></section>`,
    );
    $("wsDiary").onclick = () => {
      closeM();
      DiaryUI.openOrder(oid);
    };
    $("wsExport").onclick = () => {
      const file = new Blob([JSON.stringify(v, null, 2)], {
          type: "application/json",
        }),
        a = document.createElement("a");
      a.href = URL.createObjectURL(file);
      a.download = "饭搭-本机核对-" + oid + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast("核对记录包含本单信息，仅供本人保存。");
    };
  }
  const signed = (n) => (n > 0 ? "+" + n : n);
  function clear() {
    query = "";
    filter = "all";
    $("wsQuery").value = "";
    $("wsFilter").value = "all";
    rows();
  }
  function display() {
    const host = $("ws");
    if (!host) return;
    $("wsIntro").innerHTML = intro(model);
    $("wsUpdated").textContent =
      "更新于 " + new Date().toTimeString().slice(0, 8);
    rows();
  }
  async function refresh(force = false) {
    const host = $("ws");
    if (!host || busy || (!force && Date.now() - refreshed < 8000)) return;
    const id = generation;
    busy = true;
    try {
      const result = await api("/api/overview");
      if (id !== generation || !host.isConnected) return;
      if (JSON.stringify(result) !== JSON.stringify(model)) {
        model = result;
        display();
      }
      refreshed = Date.now();
      $("wsUpdated").textContent =
        "更新于 " + new Date().toTimeString().slice(0, 8);
    } catch (e) {
      if (host.isConnected)
        $("wsUpdated").textContent = "连接中断，上次记录可能已过期";
      if (force) error(e);
    } finally {
      if (id === generation) busy = false;
    }
  }
  async function mount() {
    generation++;
    model = null;
    busy = false;
    target.innerHTML = `<div id="ws" class="ws"><div id="wsIntro"><h1>正在读取委托…</h1></div>
    <nav class="ws-quick" aria-label="互助功能">${shortcuts.map((x) => (mobileOwner && x[0] === "dispatch" ? shortcut(["map", "取餐路线", "查看校园地图"]) : shortcut(x))).join("")}</nav>
    <section class="ws-card"><div class="ws-controls"><div><h2>订单追踪</h2><small>最近 60 单　·　<span id="wsUpdated"></span></small></div>
    <div class="ws-fields"><input id="wsQuery" type="search" maxlength="55" aria-label="搜索订单" placeholder="搜索单号、餐品或地点">
    <select id="wsFilter" aria-label="筛选状态"><option value="all">全部状态</option><option value="held">担保中</option><option value="due">待我评价</option><option value="paid">已放款</option><option value="refunded">已退回</option><option value="dispute">争议中</option></select>
    <button id="wsRefresh">刷新</button></div></div>
    <div id="wsRows"></div><small id="offline" hidden>尚未连接服务，当前展示上次读取的记录。</small></section></div>`;
    $("wsQuery").value = query;
    $("wsFilter").value = filter;
    $("wsQuery").oninput = (e) => {
      query = e.target.value.trim();
      rows();
    };
    $("wsFilter").onchange = (e) => {
      filter = e.target.value;
      rows();
    };
    $("wsRows").onclick = (e) => {
      let x = e.target.dataset;
      if (x.trace) trace(x.trace).catch(error);
      if (x.book) DiaryUI.openOrder(x.book);
    };
    $("wsRefresh").onclick = () => refresh(true);
    await refresh(true);
  }
  return { mount, refresh, trace, clear };
})();
