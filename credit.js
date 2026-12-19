"use strict";
const Credit = (() => {
  const tabs = {
    live: "我的信用",
    sample: "样本复算",
    risk: "异常识别",
    rules: "计分规则",
  };
  const cases = {
    pair: [
      "重复互评",
      "7 天内，同两人至少 3 单互给五星，交换角色也合并计算。",
      "P00",
    ],
    ring: [
      "循环互评",
      "24 小时内，三人形成 A → B → C → A 的互助环，三单都互给五星。",
      "P02",
    ],
    rush: [
      "短时集中好评",
      "10 分钟内，同一接单人收到至少 4 位不同发单人的五星。",
      "P05",
    ],
  };
  let tab = "live",
    pid = "P00",
    risk = "pair",
    filter = "mine",
    offset = 0,
    change = null,
    data,
    serial = 0;
  const action = (label, cmd, style = "") =>
    `<button class="cr-btn ${style}" data-do="${cmd}" type="button">${label}</button>`;
  const names = () => data.names;
  const star = (n) => (n == null ? "—" : n + " ★");
  const pill = (text, amber = false) =>
    `<span class="cr-tag ${amber ? "gold" : ""}">${text}</span>`;
  function stars(save) {
    const field = $("stars"),
      box = $("starRow");
    const draw = () => {
      box.innerHTML =
        [1, 2, 3, 4, 5]
          .map(
            (n) =>
              `<button type="button" data-star="${n}" aria-label="${n} 星" aria-pressed="${n == field.value}" class="${n <= field.value ? "lit" : ""}">★</button>`,
          )
          .join("") + `<strong>${field.value} 星</strong>`;
    };
    box.onclick = (e) => {
      if (!e.target.dataset.star) return;
      field.value = e.target.dataset.star;
      field.onchange();
      box.querySelector("[aria-pressed=true]").focus();
    };
    field.onchange = () => {
      save();
      draw();
    };
    draw();
  }
  function scorecard(x, name, synthetic) {
    const ratio = x.due ? x.percent + "%" : "暂无接单";
    const info = x.count ? x.avg + " 星" : "暂无评价";
    const row = (title, math, pts, full) =>
      `<div class="cr-part"><div class="cr-line"><b>${title}</b><strong>${pts} <small>/ ${full}</small></strong></div><div class="cr-track"><i style="width:${(100 * pts) / full}%"></i></div><small>${math}</small></div>`;
    return `<div class="cr-grid"><section class="cr-card cr-dark">
      <div class="cr-line"><strong>${name} · ${synthetic ? "虚拟样本" : "本机账户"}</strong><span class="cr-badge">${synthetic ? "独立试算" : "仅限饭搭互助"}</span></div>
      <div class="cr-metric"><div class="cr-ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="53"/><circle cx="60" cy="60" r="53" pathLength="100" stroke-dasharray="${x.score} 100"/></svg><strong id="creditScore">${x.score}</strong><span>互助信用分</span></div>
      <div class="cr-stack"><div><span>履约率</span><b>${ratio}</b></div><div><span>收到的平均评价</span><b>${info}</b></div></div></div>
      <div class="cr-line cr-bottom"><span>有效履约 <b>${x.ok}</b> 单</span><span>已计评价 <b>${x.count}</b> 条</span><span>待复核 <b>${x.skip}</b> 单</span></div>
    </section><section class="cr-card"><div class="cr-line"><h2>这 ${x.score} 分怎么算？</h2>${action("查看规则 ›", "tab:rules", "text")}</div>
      ${row("接单履约", x.due ? `履约 ${x.ok} 单 ÷ 应履约 ${x.due} 单 × 70` : "还没接过有效订单，按初始履约率 70% 计算。", x.a, 70)}
      ${row("双方互评", x.count ? `收到 ${x.total} 颗星 ÷ ${x.count} 条评价 × 6` : "还没收到有效互评，按初始值 3.5 星计算。", x.b, 30)}
      <div class="cr-sum"><span>用原始分数相加后四舍五入</span><strong>${x.a} + ${x.b} ≈ ${x.score}</strong></div>
    </section></div>`;
  }
  function personal() {
    const h = data.live.history;
    const todo = h.filter((x) => x.done && !x.submitted);
    return (
      scorecard(data.live.score, names()[data.owner], false) +
      `
      <section class="cr-card"><div class="cr-line"><h2>我的互评 <small> · ${h.length} 单</small></h2>
      ${todo.length ? pill(todo.length + " 单待我评价", true) : link("查看订单", "room", "sm")}</div>
      ${
        h.length
          ? h
              .map(
                (
                  x,
                ) => `<div class="cr-order"><div><b>${esc(x.item)}</b><small>${x.time} · ${x.peer} 接单 · ${esc(x.oid)}</small></div>
        <div>${!x.done ? pill("已核实未履约", true) : x.flags.length ? pill("待复核 · " + x.flags.map((k) => cases[k][0]).join(" / "), true) : x.received ? `我给出 ${star(x.given)}　收到 ${star(x.received)}` : x.submitted ? "已提交，等对方评价" : "已结算，可以评价"}</div>
        ${action(x.done && !x.submitted ? "去评价" : "查看详情", "detail:" + esc(x.oid), x.done && !x.submitted ? "solid" : "")}</div>`,
              )
              .join("")
          : `<div class="cr-empty"><img src="logo.svg" width="54" alt=""><div><b>从第一单带饭开始</b><small>确认收餐后，发单人和接单人各自评价。双方提交后，星级才会计入信用。</small></div>${link(active(S.order) ? "继续这单" : "发起互助", active(S.order) ? "room" : "home", "primary")}</div>`
      }
      </section><div class="cr-hint"><b>想看信用分如何变化？</b><span>用 220 单模拟记录试算，结果不会写入本机订单。</span>${action("试算样本 →", "tab:sample", "text")}</div>`
    );
  }
  function replay() {
    if (!change) return "";
    const s = data.sample;
    return `<div class="cr-hint"><b>${change.id} 发单人改为 ${change.stars} 星</b><span>全组待复核 ${s.original} → ${s.flagged} 单　·　${names()[pid]}信用 ${s.before.score} → ${s.score.score}</span>${action("还原样本", "reset", "text")}</div>`;
  }
  function table(rows) {
    if (!rows.length) return "<p>没有符合条件的样本。</p>";
    return `<div class="cr-rows"><div class="cr-row cr-label"><span>订单 / 结算时间</span><span>发单 → 接单</span><span>发单人给出</span><span>接单人给出</span><span>处理结果</span><span>试算</span></div>${rows
      .map(
        (r) => `
      <div class="cr-row ${change?.id === r.oid ? "changed" : ""}"><span><b>${r.oid}</b><small>${r.time}</small></span>
      <span>${names()[r.payer]} → ${names()[r.payee]}</span>
      <span><i>发单人给出 </i>${star(r.a)}</span><span><i>接单人给出 </i>${star(r.b)}</span>
      <span>${r.flags.length ? pill(r.flags.map((k) => cases[k][0]).join(" · "), true) : !r.done ? pill("未履约", true) : pill("有效")}</span>
      <span>${r.done ? action(r.a === 5 ? "改为 4 星" : "改为 5 星", "try:" + r.oid, "text") : "—"}</span></div>`,
      )
      .join("")}</div>`;
  }
  function sample() {
    const s = data.sample;
    const rows = s.rows
      .filter(
        (r) =>
          filter === "all" ||
          (filter === "mine" && [r.payer, r.payee].includes(pid)) ||
          (filter === "flag" && r.flags.length) ||
          (filter === "fail" && !r.done),
      )
      .reverse();
    const options = (obj, now) =>
      Object.entries(obj)
        .map(
          ([id, l]) =>
            `<option value="${id}" ${now === id ? "selected" : ""}>${l}</option>`,
        )
        .join("");
    return (
      `<div class="cr-line"><span>模拟数据 · ${s.people} 位同学，${s.rows.length} 单，${s.flagged} 单待复核</span><label>查看样本　<select id="cr-person">${options(names(), pid)}</select></label></div>` +
      replay() +
      scorecard(s.score, names()[pid], true) +
      `<section class="cr-card"><div class="cr-line"><h2>模拟订单 <small> · ${rows.length} 单</small></h2><select id="cr-filter" aria-label="筛选样本">${options({ mine: names()[pid] + "参与的订单", all: "全部模拟订单", flag: "待复核", fail: "未履约" }, filter)}</select></div>
      <p>每次只替换一单的发单人打分，服务器重新检查全部样本。点另一单会覆盖上次试算。</p>
      ${table(rows.slice(offset, offset + 8))}
      <div class="cr-pages">${offset ? action("上一页", "page:-8") : ""}<span>${1 + offset / 8} / ${Math.max(1, Math.ceil(rows.length / 8))}</span>${offset + 8 < rows.length ? action("下一页", "page:8") : ""}</div></section>`
    );
  }
  function diagram(k) {
    const pts = {
      pair: [
        [22, 30],
        [100, 30],
      ],
      ring: [
        [18, 48],
        [60, 10],
        [102, 48],
      ],
      rush: [
        [10, 9],
        [10, 51],
        [110, 9],
        [110, 51],
        [60, 30],
      ],
    }[k];
    const edges = {
      pair: [
        [0, 1, 20],
        [1, 0, 40],
      ],
      ring: [
        [0, 1],
        [1, 2],
        [2, 0],
      ],
      rush: [
        [0, 4],
        [1, 4],
        [2, 4],
        [3, 4],
      ],
    }[k];
    return `<svg viewBox="0 0 120 60" aria-hidden="true"><defs><marker id="arr${k}" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="currentColor"/></marker></defs>${edges
      .map(([a, b, z]) => {
        const [x, y] = pts[a],
          [u, v] = pts[b],
          d = Math.hypot(u - x, v - y);
        return `<path d="M${x} ${y} ${z ? "Q60 " + (z === 20 ? 0 : 60) : "L"} ${u - (13 * (u - x)) / d} ${z ?? v - (13 * (v - y)) / d}" fill="none" stroke="currentColor" stroke-width="1.7" marker-end="url(#arr${k})"/>`;
      })
      .join(
        "",
      )}${pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="8" fill="${i === pts.length - 1 ? "#f4b846" : "currentColor"}"/>`).join("")}</svg>`;
  }
  function risks() {
    const s = data.sample,
      group = s.rows.filter((r) => r.previous.includes(risk));
    return `<div class="cr-line"><b>220 单模拟记录 · ${s.flagged} 单暂缓计分</b><small>以结算时间判断，命中只表示需要复核。</small></div>
    <div class="cr-cases">${Object.entries(cases)
      .map(
        ([k, [title, desc]]) =>
          `<button data-do="risk:${k}" aria-pressed="${risk === k}"><div class="cr-line">${diagram(k)}${pill(s.rows.filter((r) => r.flags.includes(k)).length + " 单", true)}</div><b>${title}</b><span>${desc}</span></button>`,
      )
      .join("")}</div>
    ${replay()}<section class="cr-card"><div class="cr-line"><h2>${cases[risk][0]} · 命中依据</h2>${action("看个人分数 ›", "tab:sample", "text")}</div>
    <p>以下为原始命中组。试把任一发单人的五星改成四星，复查这组订单是否仍达到门槛。</p>${table(group)}</section>`;
  }
  function rules() {
    return `<section class="cr-card cr-rules"><h2>信用分 = 70 × 履约率 + 6 × 平均星级</h2>
    <p>保留原始分数计算，最后四舍五入到整数。页面分项最多显示三位小数。没有有效记录时，初始分为 70。</p>
    <h3>履约率怎么算？</h3><p>只看作为接单人的有效订单。已放款算履约，裁判退款时明确选择「核实接单人未履约」才算失败。履约率为履约单数除以履约与失败的合计，暂无记录按 70% 计算。取消、未接单超时、普通退款和未裁定争议均排除。</p>
    <h3>哪一刻计星？</h3><p>放款后双方各打 1 至 5 星，每人每单限一次。双方提交后才可互看。发单和接单两个角色收到的有效星级一起取平均，无有效评价时按 3.5 星。信用不等于可消费的担保积分。</p>
    <h3>哪些记录暂缓计入？</h3>${Object.values(cases)
      .map(([k, v]) => `<p><b>${k}</b>　${v}</p>`)
      .join("")}
    <p>按结算时间计算，包含窗口边界。整组命中订单暂时从履约与星级两项剔除，重叠只算一次。仅提示复核，不自动处罚。信用仅供饭搭互助匹配使用，无对外查询或分享。匹配先比较综合分，同分时再按本人偏好、额外用时和编号排序，信用分 × 0.2 在综合分中最多占 20 分。</p></section>`;
  }
  function paint() {
    target.innerHTML = `<article class="cr"><header class="cr-line"><div><h1>互助信用</h1><p>每一笔互评，都能查回原订单。</p></div>
      <div class="cr-tabs">${Object.entries(tabs)
        .map(([id, l]) => action(l, "tab:" + id, id === tab ? "solid" : ""))
        .join("")}</div></header>
      ${{ live: personal, sample, risk: risks, rules }[tab]()}</article>`;
    const root = target.querySelector(".cr");
    root.onclick = async (e) => {
      const el = e.target.closest("[data-do]");
      if (!el) return;
      const [k, v] = el.dataset.do.split(":");
      if (k === "detail") return detailsOf(v);
      if (k === "page") {
        offset += Number(v);
        paint();
        return;
      }
      if (k === "tab") {
        tab = v;
        offset = 0;
        if (v === "risk") {
          pid = cases[risk][2];
          change = null;
        }
        if (v === "sample") filter = "mine";
      }
      if (k === "risk") {
        risk = v;
        pid = cases[v][2];
        change = null;
      }
      if (k === "try") {
        if (filter === "flag") offset = 0;
        const r = data.sample.rows.find((x) => x.oid === v);
        change = { id: v, stars: r.a === 5 ? 4 : 5 };
      }
      if (k === "reset") {
        change = null;
        offset = 0;
      }
      await reload();
    };
    root.onchange = (e) => {
      if (e.target.id === "cr-person") {
        pid = e.target.value;
        filter = "mine";
        change = null;
      }
      if (e.target.id === "cr-filter") filter = e.target.value;
      offset = 0;
      reload();
    };
  }
  async function reload() {
    const n = ++serial;
    try {
      const value = await api("/api/credit", { sample: pid, change });
      if (n !== serial || page !== "credit") return;
      data = value;
      paint();
    } catch (e) {
      if (n === serial && page === "credit") mountErr(e);
    }
  }
  function receipt(x) {
    if (!x) return "";
    return `<div class="cr-receipt"><div class="cr-line"><b>我的互助信用　${x.score} 分</b><button class="cr-btn text" onclick="Credit.showRules()">查看规则 ›</button></div>
      <small>履约 ${x.ok} / ${x.due} 单 · ${x.count ? "平均 " + x.avg + " 星" : "暂无有效评价"} · ${x.skip} 单待复核</small>
      <p>履约 ${x.a} 分 + 互评 ${x.b} 分</p></div>`;
  }
  function mount(reset) {
    if (reset) {
      tab = "live";
      pid = "P00";
      risk = "pair";
      filter = "mine";
      offset = 0;
      change = null;
    }
    return reload();
  }
  return {
    mount,
    stars,
    receipt,
    showRules: () =>
      modal("饭搭 · 互评规则", '<div class="cr">' + rules() + "</div>"),
  };
})();
