/* 饭搭  •  local simulation only */
(function () {
  "use strict";
  const html = (x) =>
    String(x ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const sign = (x) =>
    x > 0 ? "+" + x : x === 0 ? "—" : String(x).replace("-", "−");
  const titles = {
    held: "等接单",
    accepted: "待确认收货",
    dispute: "等待人工",
    paid: "已放款",
    refunded: "已退回",
  };
  const masks = {
    pair: "两人重复互评",
    ring: "三人循环互评",
    rush: "短时集中好评",
  };
  const guide = {
    pair: "同一对同学，不限发单方向，7 天内至少 3 单互给五星。",
    ring: "3 位不同同学在 24 小时内形成 A → B → C → A 的互助环，3 单均互给五星。",
    rush: "同一位接单者在 10 分钟内收到至少 4 位不同发单人的五星评价。",
  };
  const ico = (id) =>
    `<svg width="19" height="19" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${{ shield: '<path d="M12 2L3 6v6q0 7 9 10 9-3 9-10V6z"/><path d="M8 12l3 3 5-6"/>', star: '<path d="m12 3 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 3"/>', back: '<path d="M20 12H4m6-6-6 6 6 6"/>', coin: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0"/>' }[id] || ""}</svg>`;
  function money(v) {
    return `<strong>${v}</strong> <small>分</small>`;
  }
  function stat(k, v, h) {
    return `<div><span>${k}</span><b>${v}</b>${h ? `<small>${h}</small>` : ""}</div>`;
  }
  function bt(s, t, cls = "", attr = "") {
    return `<button type="button" class="fdtr-btn ${cls}" data-fdt="${s}" ${attr}>${t}</button>`;
  }
  function num(id, k, v, min, max) {
    return `<label>${k}<input type="number" data-field="${id}" inputmode="numeric" min="${min}" max="${max}" step="1" value="${html(v)}" required></label>`;
  }
  function section(title, body, tail = "", cls = "") {
    return `<section class="fdtr-card ${cls}"><div class="fdtr-row"><h3>${title}</h3>${tail}</div>${body}</section>`;
  }
  function pill(s, k = "") {
    return `<span class="fdtr-pill ${k}">${s}</span>`;
  }
  function flow(step) {
    const path = [
      ["held", "冻结上限"],
      ["accepted", "接单确认"],
      ["paid", "确认放款"],
    ];
    if (step === "dispute") path[2] = ["dispute", "转人工复核"];
    if (step === "refunded") {
      path[1] = ["return", "取消或裁定"];
      path[2] = ["refunded", "全额退回"];
    }
    const at = path.findIndex((v) => v[0] === step);
    return `<div class="fdtr-flow">${path.map(([k, n], j) => `<div class="${j < at ? "past" : j === at ? "now" : ""}"><b>${j < at ? "✓" : j + 1}</b>${n}</div>`).join("")}</div>`;
  }
  function statusText(rec) {
    return rec.status === "held" && rec.oid.startsWith("FD3-")
      ? "待结算"
      : titles[rec.status];
  }
  function journal(rec) {
    return `<div class="fdtr-sub"><span>${html(rec.oid)}</span>${pill(statusText(rec))}${pill(rec.ok ? "借贷平衡" : "需核查", rec.ok ? "" : "gold")}</div>
 <div class="fdtr-ledger"><table><thead><tr><th>时间</th><th>动作</th><th>角色</th><th>可用变化</th><th>冻结变化</th><th>结余 / 冻结</th></tr></thead><tbody>
 ${rec.events.map((e) => `<tr><td class="fdtr-mono" title="${e.time}">${e.time.slice(6)}</td><td>${html(e.event)}</td><td>${html(e.name)}</td><td>${sign(e.delta_a)}</td><td>${sign(e.delta_l)}</td><td>${e.after_a == null ? "仅本人" : e.after_a + " / " + e.after_l}</td></tr>`).join("")}
 </tbody></table></div>`;
  }
  function ledger(orders) {
    return orders.length
      ? journal(orders[0]) +
          orders
            .slice(1)
            .map(
              (o) =>
                `<details><summary>${o.time}　${html(o.oid)}　${statusText(o)}</summary>${journal(o)}</details>`,
            )
            .join("")
      : '<p class="fdtr-note">还没有流水。冻结首笔积分后，这里会显示每一步的余额变化。</p>';
  }
  function homeWallet(w, isLab, d) {
    let amount = w.avail + w.locked,
      perc = Math.max(0, Math.min(100, (w.today / w.daycap) * 100));
    return `<div class="fdtr-top">
 <div class="fdtr-row"><h3>${ico("coin")} ${isLab ? "发单方演练账户" : html(d.name) + "的互助账户"}</h3><span>虚拟积分</span></div>
 <div class="fdtr-data">${stat("可用", w.avail)}${stat("冻结中", w.locked)}${stat(isLab ? "对方已收到" : "本人合计", isLab ? d.peer : amount)}</div>
 <div class="fdtr-row fdtr-meter"><span>今日已占用 ${w.today} / ${w.daycap}</span><span>本单最多 ${Math.min(w.avail, w.remaining, w.onecap)} 分</span></div>
 <div class="fdtr-bar"><span style="width:${perc}%"></span></div>
 <div class="fdtr-tagline">${isLab ? `${ico("shield")} 双方总额　${w.avail} + ${w.locked} + ${d.peer} = ${d.sum} 分` : `${ico("shield")} 仅确认收货或争议裁定后转分`}</div></div>`;
  }
  function tips() {
    return `<details class="fdtr-explain"><summary>查看状态流转与退回规则</summary><div class="fdtr-stack">
<p><b>正常交接</b>　授权下单 → 冻结上限 → 接单 → 本人确认收货 → 放款并退差额。</p>
<p><b>无人接单</b>　演练等待 60 秒后自动退回，也可以模拟时间到期。离开页面后首次返回会补做过期检查。</p>
<p><b>争议</b>　接单后申请复核 → 原额持续冻结 → 人工裁定退回或放款。不能提前自动转分。</p></div></details>`;
  }
  function scoreData(s) {
    const rate = s.due
      ? s.ok + " / " + s.due + " 单履约"
      : "无责任单，按 70% 折算";
    const avg = s.count
      ? s.total + " 颗星 / " + s.count + " 次"
      : "未收评价，按 3.5 星";
    return `<div class="fdtr-formula"><div><small>履约贡献</small><b>${s.a}</b><em>${rate}</em></div><span>＋</span><div><small>评价贡献</small><b>${s.b}</b><em>${avg}</em></div><span>≈</span><div><small>信用分</small><b>${s.score}</b><em>四舍五入</em></div></div>`;
  }
  function scoreRules() {
    return `<div class="fdtr-copy"><strong>信用分 = 四舍五入（70 × 履约率 + 6 × 平均星级）</strong><p>履约率只看本人接单。分母为放款成功的订单数加人工明确判定本人未履约的单数，分子为其中放款成功的单数。未接单退回、无责取消、待处理争议不计入分母。</p><p>星级为已完成互助中本人收到的评价均值，发单和接单都计，每单每方仅能评价一次。没有责任单按 70% 折算，没有收到评价按 3.5 星折算。新用户为 70 分。</p><p>命中下方任一复核条件时，相关订单暂不进入双方履约与评分统计，重叠记录不会重复扣除。显示值经过简写，最终信用按未截断的数值计算。</p></div>`;
  }
  async function mount(container, api, kind, actor) {
    const localId = typeof actor === "string" ? actor : actor?.id;
    const scope = "fanda.open.trust:" + String(localId || "me") + ":" + kind;
    const root = document.createElement("div");
    root.className = "fdtr";
    root.innerHTML = '<p class="fdtr-note">正在读取本机记录…</p>';
    container.replaceChildren(root);
    let state,
      working = false,
      loop,
      remaining,
      focus = "P00",
      risk = "pair",
      scopeView = location.pathname === "/mobile" ? "mine" : "lab",
      page = 0,
      selected = "all",
      viewer = "P00",
      draft = {};
    try {
      draft = JSON.parse(localStorage.getItem(scope) || "{}") || {};
    } catch {}
    let stash = () => {
      try {
        localStorage.setItem(scope, JSON.stringify(draft));
      } catch {}
    };
    function field(id) {
      return root.querySelector('[data-field="' + id + '"]');
    }
    function tell(txt, bad = false) {
      let toast = root.querySelector("[data-msg]");
      if (toast) {
        toast.innerText = txt;
        toast.className = "fdtr-message" + (bad ? " err" : "");
        toast.hidden = false;
      }
    }
    function render() {
      clearInterval(loop);
      const lab = scopeView === "lab";
      root.innerHTML = `<div class="fdtr-row fdtr-heading"><div><h2>${kind === "credit" ? "互助信用" : "积分担保"}</h2><small>${kind === "credit" ? "信用仅限校内互助使用，不向外部提供。" : "全程只使用虚拟积分，不接入真实支付。"}</small></div>
  <div class="fdtr-tabs">${bt("labview", kind === "credit" ? "样本检验" : "结算演练", lab ? "active" : "")}${bt("mineview", kind === "credit" ? "我的信用" : "我的账户", lab ? "" : "active")}${bt("refresh", "刷新")}</div></div>
  <div data-msg role="status" hidden></div>${kind === "credit" ? creditPage(lab) : escrowPage(lab)}`;
      if (lab && kind === "escrow" && state.examples[0]?.status === "held") {
        let sec = state.examples[0].remaining;
        const end = Date.now() + sec * 1000;
        function update() {
          if (!root.isConnected) {
            clearInterval(loop);
            return;
          }
          remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
          let clock = root.querySelector("[data-sec]");
          if (clock) clock.textContent = remaining;
          if (!working && remaining <= 0) {
            clearInterval(loop);
            doLab("expire");
          }
        }
        loop = setInterval(update, 500);
        if (sec === 0) setTimeout(update, 50);
      }
    }
    function limits(w, lab) {
      return section(
        "积分限额",
        `<div class="fdtr-inputs">${num("onecap", "单笔上限", draft[scopeView + "onecap"] ?? w.onecap, 1, 50)}${num("daycap", "每日上限", draft[scopeView + "daycap"] ?? w.daycap, 1, 500)}</div>
  <div class="fdtr-row">${bt("savecaps", "保存限额", "fill")}${bt("restorecaps", "使用默认值", "ghost")}</div>
  <p class="fdtr-note">单笔 1–50，每日 1–500。按北京时间下单日计算，冻结占额度，退回即恢复。修改只影响新订单。</p>`,
        pill(lab ? "仅演练" : "仅本人", lab ? "gold" : ""),
      );
    }
    function actionCard(o) {
      let body = "",
        status = o?.status;
      let frozen = o && ["held", "accepted", "dispute"].includes(status);
      if (!frozen) {
        let v = draft.labcap ?? 8,
          p = draft.labpoints ?? 5;
        body = `<div class="fdtr-inputs">${num("cap", "冻结上限", v, 1, 50)}${num("points", "约定报酬", p, 1, 50)}</div>
   <p class="fdtr-note" data-calc>按上限冻结，放款时将差额退回发单方。</p><div class="fdtr-row">${bt("hold", "授权并冻结", "fill")}${bt("new", "换一组账户", "ghost")}</div>`;
      } else {
        const info = `<div class="fdtr-sub">${pill("冻结 " + o.cap + " 分")}${pill("约定 " + o.proposal + " 分")}${pill("差额 " + (o.cap - o.proposal) + " 分")}</div>`;
        if (status === "held")
          body =
            info +
            `<p class="fdtr-note">还剩 <b data-sec>${o.remaining}</b> 秒。无人接单时，全额解冻退回。</p><div class="fdtr-actions">${bt("accept", "模拟本人接单", "fill")}${bt("timeout", "模拟超时未接")}</div>`;
        if (status === "accepted")
          body =
            info +
            `<p class="fdtr-note">确认收货后放款。发生争议可提交人工复核。</p><div class="fdtr-actions">${bt("confirm", "确认收货并放款", "fill")}${bt("dispute", "申请争议复核")}</div>`;
        if (status === "dispute")
          body =
            info +
            `<p class="fdtr-note">冻结不变。请切换至模拟裁判，选择一项人工裁定。</p><div class="fdtr-actions">${bt("refund", "裁定全额退回", "fill")}${bt("award", "裁定按约放款")}</div>`;
      }
      return section(
        "独立演练单",
        flow(status) + body + tips(),
        pill(
          status ? titles[status] : "待下单",
          status === "dispute" ? "gold" : "",
        ),
      );
    }
    function escrowPage(lab) {
      const w = lab ? state.lab : state.main,
        o = state.examples[0];
      return `<p class="fdtr-tip">${lab ? "演练双方使用独立账户，所有模拟事件与首页订单分开记账。" : "仅展示本人的主单积分。接单、收餐和裁定请回到原订单操作。"}</p>
  <div class="fdtr-grid"><div class="fdtr-stack">${homeWallet(w, lab, state)}${limits(w, lab)}</div>
  <div class="fdtr-stack">${lab ? actionCard(o) : ""}${section(lab ? "演练流水" : "我的订单流水", ledger(lab ? state.examples : state.orders), pill((lab ? state.examples : state.orders).length + " 单"))}</div></div>`;
    }
    function trialPage() {
      let r = state.trial[viewer],
        p = viewer === "P00" ? "P10" : "P00",
        after = state.after[p],
        before = state.scores[p];
      return section(
        "完成后，双方分别评价",
        `<div class="fdtr-tabs fdtr-voter">${bt("user:P00", "小满评叶子", viewer === "P00" ? "active" : "")}${bt("user:P10", "叶子评小满", viewer === "P10" ? "active" : "")}</div>
  <div class="fdtr-note">模拟单 221 已完成。两位本人分别评分，仅用于下方试算。</div>
  ${
    r
      ? `<div class="fdtr-done">${"★".repeat(r.stars)}<p>${html(r.note || "已提交本次星级。")}</p></div>`
      : `<label class="fdtr-sel">互助体验<select data-field="stars">${[5, 4, 3, 2, 1].map((v) => `<option value="${v}" ${Number(draft[viewer + "stars"] ?? 5) === v ? "selected" : ""}>${"★".repeat(v)}　${v} 星</option>`).join("")}</select></label>
     <input data-field="comment" aria-label="演练单评语" placeholder="选填评语，不填个人信息" maxlength="120" value="${html(draft[viewer + "comment"] ?? "")}">`
  }
  <div class="fdtr-actions">${r ? bt("user:" + p, "换另一方查看", "fill") : bt("vote", "本人提交评价", "fill")}${bt("resetvote", "重做本单", "ghost")}</div>
  <div class="fdtr-test">${state.names[p]}的信用　<b>${before.score} → ${after.score}</b>　<small>含模拟单 221</small></div>${scoreData(after)}`,
        pill("双向 " + Object.keys(state.trial).length + "/2"),
      );
    }
    function fraudCard() {
      let hit = state.records.filter((r) => r.flags.includes(risk));
      return section(
        "异常互评复核",
        `<div class="fdtr-tabs fdtr-flags">${Object.keys(masks)
          .map((f) => bt("risk:" + f, masks[f], risk === f ? "active" : ""))
          .join("")}</div>
  <p class="fdtr-note">${guide[risk]} 下列 ${hit.length} 单暂缓计入，需人工核实。</p>
  <div class="fdtr-group">${hit.map((r) => `<div><time>${r.time}</time><span>${state.names[r.payer]}　→　${state.names[r.payee]}</span> <small>${r.oid}</small></div>`).join("")}</div>`,
        pill(
          "3 类 · " +
            state.records.filter((r) => r.flags.length).length +
            " 单",
          "gold",
        ),
      );
    }
    function recordsCard() {
      let list = state.records.filter((r) =>
        selected === "mine"
          ? [r.payer, r.payee].includes(focus)
          : selected === "flag"
            ? r.flags.length
            : selected === "fail"
              ? !r.done
              : true,
      );
      const n = 12,
        max = Math.max(0, Math.ceil(list.length / n) - 1);
      page = Math.max(0, Math.min(page, max));
      return section(
        "订单样本",
        `<div class="fdtr-ledger"><table><thead><tr><th>编号</th><th>时间</th><th>发单人</th><th>接单者</th><th>给接单者</th><th>给发单人</th><th>计分状态</th></tr></thead>
  <tbody>${list
    .slice(page * n, page * n + n)
    .map(
      (r) =>
        `<tr><td>${r.oid}</td><td class="fdtr-mono">${r.time}</td><td>${state.names[r.payer]}</td><td>${state.names[r.payee]}</td><td>${r.a ? r.a + " 星" : "—"}</td><td>${r.b ? r.b + " 星" : "—"}</td><td>${r.flags.length ? pill(r.flags.map((k) => masks[k]).join("、"), "gold") : r.done ? "已完成" : "接单未履约"}</td></tr>`,
    )
    .join("")}</tbody></table></div>
  <div class="fdtr-row fdtr-pages"><small>共 ${list.length} 单，第 ${page + 1} / ${max + 1} 页</small><div class="fdtr-actions">${bt("prev", "上一页", "", page ? "" : "disabled")}${bt("next", "下一页", "", page < max ? "" : "disabled")}</div></div>`,
        `<div class="fdtr-tabs">${Object.entries({
          all: "全部",
          mine: state.names[focus] + "参与",
          flag: "待复核",
          fail: "未履约",
        })
          .map(([k, l]) => bt("filter:" + k, l, k === selected ? "active" : ""))
          .join("")}</div>`,
      );
    }
    function creditPage(lab) {
      const n = lab ? state.names[focus] : state.name,
        w = lab ? state.scores[focus] : state.own;
      const selector = lab
        ? `<select data-field="who" aria-label="切换虚拟同学">${Object.entries(
            state.names,
          )
            .map(
              ([k, v]) =>
                `<option value="${k}" ${k === focus ? "selected" : ""}>${v}　${k}</option>`,
            )
            .join("")}</select>`
        : pill("仅本人");
      const top = `<div class="fdtr-top"><div class="fdtr-row"><h3>${ico("star")} ${html(n)} · ${lab ? "样本信用" : "互助信用"}</h3>${selector}</div>
  <div class="fdtr-data">${stat("信用分", w.score)}${stat("履约率", w.due ? w.percent + "%" : "—")}${stat("平均星级", w.count ? w.avg : "—")}</div>
  <div class="fdtr-tagline">${ico("shield")} ${w.ok} 单履约　 ${w.count} 条评价　 ${w.skip} 单待复核</div></div>`;
      return `<p class="fdtr-tip">${lab ? "220 条虚构订单用于复算与刷分识别，互评练习另计，不改变主订单信用。" : "只计本机已确认的互助记录，未接单退回不影响信用。"}</p>
  <div class="fdtr-grid"><div class="fdtr-stack">${top}${section("如何算到 " + w.score + " 分", scoreData(w) + `<details class="fdtr-explain"><summary>信用规则全文</summary>${scoreRules()}</details>`)}</div>
  ${lab ? trialPage() : section("公开规则", scoreRules())}</div>
  ${
    lab
      ? `<div class="fdtr-mt">${fraudCard()}</div><div class="fdtr-mt" data-table>${recordsCard()}</div>`
      : `<div class="fdtr-mt">${section(
          "触发复核的三种情形",
          Object.keys(masks)
            .map(
              (f) => `<p class="fdtr-note"><b>${masks[f]}</b>　${guide[f]}</p>`,
            )
            .join(""),
        )}</div>`
  }`;
    }
    async function send(path, body, msg) {
      if (working) return;
      working = true;
      root.setAttribute("aria-busy", "true");
      try {
        let v = await api("/api/trust/" + path, body || {});
        if (!v || v.error) throw Error(v?.error || "未收到数据。");
        if (!root.isConnected) return;
        state = v;
        if (body?.action === "limits")
          for (let k of ["onecap", "daycap"]) delete draft[scopeView + k];
        if (body?.action === "new")
          for (let k of ["onecap", "daycap", "cap", "points"])
            delete draft["lab" + k];
        if (body?.who === "reset")
          for (let u of ["P00", "P10"])
            for (let k of ["stars", "comment"]) delete draft[u + k];
        stash();
        render();
        if (msg) tell(msg);
      } catch (e) {
        if (!state)
          root.innerHTML = `<div class="fdtr-message err" data-msg></div>${bt("refresh", "重试")}`;
        tell(e.message || "暂时无法完成，请重试。", true);
      } finally {
        working = false;
        root.removeAttribute("aria-busy");
      }
    }
    function doLab(action, d = {}) {
      return send(
        "lab",
        { action, oid: state.examples[0]?.oid, ...d },
        action === "new" ? "已切换至新的模拟账户，历史主单不变。" : "",
      );
    }
    function change(el) {
      const id = el.dataset.field;
      if (!id) return;
      if (id === "who") {
        focus = el.value;
        page = 0;
        render();
        return;
      }
      draft[(id === "stars" || id === "comment" ? viewer : scopeView) + id] =
        el.value;
      stash();
    }
    root.addEventListener("input", (ev) => {
      if (ev.target.dataset.field !== "who") change(ev.target);
    });
    root.addEventListener("change", (ev) => change(ev.target));
    root.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-fdt]");
      if (!b || working) return;
      const [act, arg] = b.dataset.fdt.split(":");
      if (act === "refresh") return send(kind);
      if (["labview", "mineview"].includes(act)) {
        scopeView = act === "labview" ? "lab" : "mine";
        render();
        return;
      }
      if (act === "hold")
        return doLab("hold", {
          cap: Number(field("cap").value),
          points: Number(field("points").value),
        });
      if (
        [
          "new",
          "timeout",
          "accept",
          "dispute",
          "confirm",
          "award",
          "refund",
        ].includes(act)
      )
        return doLab(act);
      if (["savecaps", "restorecaps"].includes(act)) {
        let params = {
          action: "limits",
          onecap: act === "savecaps" ? Number(field("onecap").value) : 50,
          daycap: act === "savecaps" ? Number(field("daycap").value) : 100,
        };
        return send(
          scopeView === "lab" ? "lab" : "limits",
          params,
          "已保存，下一笔订单生效。",
        );
      }
      if (act === "vote")
        return send(
          "review",
          {
            who: viewer,
            stars: Number(field("stars").value),
            note: field("comment").value,
          },
          "评价已计入演练单。",
        );
      if (act === "resetvote") {
        viewer = "P00";
        return send("review", { who: "reset" }, "演练单 221 已重新开始。");
      }
      if (act === "user") {
        viewer = arg;
        render();
        return;
      }
      if (act === "risk") {
        risk = arg;
        render();
        return;
      }
      if (["next", "prev", "filter"].includes(act)) {
        if (act === "filter") {
          selected = arg;
          page = 0;
        } else page += act === "next" ? 1 : -1;
        root.querySelector("[data-table]").innerHTML = recordsCard();
      }
    });
    await send(kind);
  }
  window.TrustUI = { mount };
})();
