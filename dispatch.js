/* Local operator console for simulated students. API results never travel to a paired device. */
window.FD15 = (() => {
  const key = "fanda.dispatch.15.v1";
  let draft = {},
    current,
    epoch = 0,
    busy = false,
    selected = 0;
  const el = (id) => document.getElementById(id),
    call = (method, data) => api("/api/dispatch/" + method, data);
  const read = () => {
    try {
      return JSON.parse(localStorage.getItem(key)) || {};
    } catch {
      return {};
    }
  };
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(draft));
    } catch {
      toast("浏览器未能保存本次试算，饭搭订单仍保存在本机。", true);
    }
  }
  const dataKeys = ["item", "pickup", "dest", "now", "deadline", "points"];
  function parseRow(root) {
    const result = {};
    for (const k of dataKeys) {
      let val = root.querySelector("[name=" + k + "]").value;
      if (k === "points") val = +val;
      if (["now", "deadline"].includes(k)) val = mins(val);
      result[k] = val;
    }
    return result;
  }
  function fields(c) {
    const place = (k, n) =>
      `<label>${n}<select name="${k}">${S.spots.map((s) => `<option value="${s.id}" ${c[k] === s.id ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>`;
    const inp = (k, n, kind, v, opts = "") =>
      `<label>${n}<input type="${kind}" name="${k}" required value="${esc(v)}" ${opts}></label>`;
    return (
      inp("item", "餐品", "text", c.item, 'maxlength="48"') +
      place("pickup", "取餐点") +
      place("dest", "交接点") +
      inp("now", "出发", "time", c.now == null ? "" : tm(c.now)) +
      inp(
        "deadline",
        "最晚送达",
        "time",
        c.deadline == null ? "" : tm(c.deadline),
      ) +
      inp("points", "积分上限", "number", c.points, 'min="1" max="50"')
    );
  }
  function shell(tab) {
    const tabs = [
      ["dispatch", "单笔派单"],
      ["ten", "十单复测"],
      ["audit", "派单记录"],
    ];
    target.innerHTML = `<section class="dp"><div class="d-head"><div><div class="d-kicker">FANDA　 /　 T02 · 15</div><h1>顺路匹配</h1></div>
      <nav>${tabs.map(([id, n]) => `<a class="${tab === id ? "on" : ""}" href="#${id}">${n}</a>`).join("")}</nav>
      <button class="d-guide" onclick="FD15.help()">评分与说明 ↗</button></div><div id="d-body"></div></section>`;
  }
  const path = (t) => esc(spotName(t.pickup)) + " → " + esc(spotName(t.dest));
  function help() {
    modal(
      "派单规则与现场复测",
      `<div class="dp d-help"><b>01　十单接单效率 · 35 分</b><p>在「十单复测」替换十条需求。十单全部有回应才计算平均轮数，目标不超过 3 轮。模拟用虚构意愿与固定抽样，重复同一单可复算。本人接单请看「派单记录」。</p>
    <b>02　每轮最多三人 · 25 分</b><p>筛除积分不足、路线超限、时间冲突、无意愿、被拉黑或限频的同学。每轮只询问最多三位，全部婉拒、失效或超时才扩邀。每位每单只收到一次邀请。报价协商次数不算派单轮数。</p>
    <b>03　排序理由 · 20 分</b><p>路程 35 分（绕行 26、到取餐点 9），时间余量 25 分，接单意愿与互助信用各 20 分。同分按本人偏好、额外用时、编号排序。仅使用示意步行网和虚构档案。</p>
    <b>04　说明完整 · 20 分</b><p>单笔页核对后发给饭搭，切换至双端演示，接单方可以婉拒或确认。只有接单方点击愿意接单才计入本人接单。可导出本机回执。十单模拟彼此独立，不占邀请额度、不扣积分。</p>
    <p>运行使用本地最短路、加权排序和规则协商，无需推理模型。开发与测试辅助 [1] OpenAI，2025，<a href="https://openai.com/index/introducing-codex/" target="_blank" rel="noopener">Introducing Codex</a>。</p></div>`,
    );
  }
  function person(p, i) {
    let scores = Object.values(p.scores);
    return `<article class="d-person"><div class="d-line"><div class="d-who"><span>0${i + 1}</span><b>${esc(p.name)}</b>${p.status ? `<small class="${["模拟接单", "本人已接", "待本人确认"].includes(p.status) ? "hit" : ""}">${esc(p.status)}</small>` : ""}</div><strong>${p.score.toFixed(1)}<small> / 100</small></strong></div>
    <div class="d-bar">${scores.map((v) => `<i style="width:${v}%"></i>`).join("")}</div>
    <div class="d-legend">${["路程", "空闲", "意愿", "信用"].map((k, j) => `<span>${k} <b>${scores[j]}</b></span>`).join("")}</div>
    <p>${esc(p.reason)}</p></article>`;
  }
  function groups(r, preview = false) {
    return (
      r.groups
        .map(
          (
            g,
          ) => `<div class="d-batch"><div class="d-line"><h3>第 ${g.batch} 轮${preview ? " · 优先询问" : ""}</h3><em>${g.people.length} / 3 人</em></div>
    ${g.people.map((p, i) => person(preview ? { ...p, status: "" } : p, i)).join("")}</div>`,
        )
        .join("") ||
      '<div class="d-empty">没有合适的同学。请放宽时间、调整积分或换个交接点。</div>'
    );
  }
  function more(r) {
    return `<details><summary>查看未入选原因 · ${r.excluded.length} 人</summary>${r.excluded.map((x) => `<p><b>${esc(x.name)}</b>　${esc(x.reason)}</p>`).join("") || "没有被筛出的同学。"}</details>`;
  }
  function single() {
    el("d-body").innerHTML =
      `<div class="d-split"><div><section class="d-box"><div class="d-line"><h2>这单送到哪儿？</h2><button onclick="FD15.say()">一句话填单</button></div>
    <form id="d-form"><div class="d-fields">${fields(draft.one)}</div>
    <div class="d-line d-actions"><button class="d-main" type="submit">查看匹配</button><button type="button" id="d-stress">首轮全拒演练</button></div></form>
    <div id="d-map"></div><p id="d-route"></p></section></div>
    <div><section class="d-box" id="d-preview" aria-live="polite"></section></div></div>`;
    const form = el("d-form");
    form.oninput = () => {
      draft.stress = false;
      draft.one = parseRow(form);
      save();
      ++epoch;
      map();
      el("d-preview").innerHTML =
        '<div class="d-empty">需求已变更，点「查看匹配」重新计算。</div>';
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      preview(false);
    };
    el("d-stress").onclick = () => {
      if (form.reportValidity()) preview(true);
    };
    map();
    preview(!!draft.stress, false);
  }
  function map() {
    const t = draft.one;
    WhuMap.draw(el("d-map"), t);
    const walk = WhuMap.route(t.pickup, t.dest).minutes;
    el("d-route").textContent =
      "两点步行约 " + walk + " 分钟，另计取餐和交接 3 分钟。";
  }
  async function preview(stress, scroll = true) {
    const n = ++epoch;
    draft.stress = stress;
    save();
    const box = el("d-preview");
    try {
      const r = (await call("test", { cases: [draft.one], stress })).items[0];
      if (n !== epoch) return;
      let group = r.groups[0];
      box.innerHTML = `<div class="d-lead"><div><div class="d-kicker">${stress ? "模拟 · 首轮统一婉拒" : "匹配预览 · 尚未发单"}</div><h2>${stress ? (r.winner ? "第 " + r.groups.length + " 轮 · " + esc(r.winner) + " 模拟接单" : "已询完，无人接单") : r.eligible + " 位符合条件"}</h2></div>
      ${!stress && group ? '<button class="d-go" id="d-go">发给饭搭 →</button>' : stress ? '<button onclick="FD15.preview(false)">回到预览</button>' : ""}</div>
      <p class="d-note">${stress ? "本次仅演练递补，不产生订单或积分流水。" : "从 20 位虚构同学中筛选。先问最多三人，无人接再扩大。"}</p>
      ${groups(stress ? r : { groups: r.groups.slice(0, 1) }, !stress)}
      ${!stress && group && r.eligible > group.people.length ? `<details><summary>后备候选 · ${r.eligible - group.people.length} 人，尚未询问</summary>${[...r.groups.slice(1).flatMap((g) => g.people), ...r.waiting].map((p) => `<p><b>${esc(p.name)} · ${p.score}</b>　${esc(p.reason)}</p>`).join("")}</details>` : ""}
      ${r.alternatives.length ? "<h3>可选调整</h3><p>仅重新试算。更换取餐点前，请确认有同款餐品。</p>" + r.alternatives.map((v, i) => `<button class="d-option" data-choice="${i}">${v.pickup ? "改从" + esc(spotName(v.pickup)) + "取餐" : "最晚改为 " + tm(v.deadline)} · ${v.eligible} 人符合 →</button>`).join("") : ""}
      ${more(r)}`;
      box.querySelectorAll("[data-choice]").forEach(
        (btn) =>
          (btn.onclick = () => {
            const alt = r.alternatives[+btn.dataset.choice];
            if (alt.pickup) draft.one.pickup = alt.pickup;
            else draft.one.deadline = alt.deadline;
            save();
            single();
          }),
      );
      if (scroll && innerWidth <= 760)
        box.scrollIntoView({ behavior: "smooth" });
      if (el("d-go")) el("d-go").onclick = () => confirmOrder(r.task);
    } catch (e) {
      if (n === epoch) box.textContent = e.message;
    }
  }
  function say() {
    modal(
      "一句话填写求助",
      `<div class="dp"><p>只使用虚构信息。未提及的地点、时间和积分沿用饭搭偏好。</p><textarea id="d-text" maxlength="160">从梅园食堂带一杯少糖豆浆到图书馆总馆，12:20 前到，最多 5 积分</textarea><button class="d-main" id="d-parse">填入并查看匹配</button><p id="d-err"></p></div>`,
    );
    el("d-parse").onclick = async () => {
      try {
        draft.stress = false;
        draft.one = await call("parse", { brief: el("d-text").value });
        save();
        closeM();
        single();
      } catch (e) {
        el("d-err").textContent = e.message;
      }
    };
  }
  function confirmOrder(t) {
    const id = crypto.randomUUID();
    modal(
      "核对这次委托",
      `<div class="dp"><h3>${esc(t.item)}</h3><p>${path(t)}　${tm(t.now)} 出发 · ${tm(t.deadline)} 前送到</p><p>按当前可用同学重新排序，由接单方本人确认。等待上限 15 分钟。</p>
    ${JX.consent(t)}<button class="d-main" id="d-confirm" disabled>授权并派单</button><p id="d-err"></p></div>`,
    );
    const submit = el("d-confirm");
    submit.closest(".dp").onchange = () => {
      submit.disabled = busy || !JX.authorized();
    };
    submit.onclick = async (e) => {
      if (busy || !JX.authorized()) return;
      busy = true;
      e.target.disabled = true;
      try {
        await api("/api/publish", {
          case: t,
          request: id,
          payOK: el("jxPay").checked,
          meetOK: el("jxMeet").checked,
          placeOK: el("jxPlace").checked,
        });
        closeM();
        selected = 0;
        location.hash = "audit";
      } catch (err) {
        if (el("d-err")) el("d-err").textContent = err.message;
        e.target.disabled = false;
      } finally {
        busy = false;
      }
    };
  }
  function metrics(r) {
    return `<div class="d-metrics">${[
      ["接单数", r.success + " / 10"],
      ["平均轮数", r.mean === null ? "—" : r.mean.toFixed(2)],
      ["单轮最多", r.maxGroup + " 人"],
      [
        "复测结果",
        r.total < 10 ? "未满十单" : r.passed ? "达到目标" : "未达目标",
      ],
    ]
      .map(([k, v]) => `<div><small>${k}</small><strong>${v}</strong></div>`)
      .join("")}</div>`;
  }
  function ten() {
    el("d-body").innerHTML =
      `<section class="d-box"><div class="d-line"><div><h2>十单复测</h2><p>可改任意一行。按虚构意愿独立模拟，未接单会计入失败。不会发出饭搭订单。</p></div><div class="d-line"><button onclick="FD15.reset()">恢复样例</button><button class="d-main" id="d-run" form="d-ten">复测十单</button></div></div>
    <div id="d-metric"></div><form id="d-ten">${draft.cases.map((row, i) => `<div class="d-row"><b>${pad(i + 1)}</b>${fields(row)}<span id="d-res${i}"></span></div>`).join("")}</form><div class="d-line" id="d-end"></div></section>`;
    const form = el("d-ten");
    form.oninput = () => {
      ++epoch;
      draft.cases = [...form.children].map(parseRow);
      draft.report = null;
      save();
      result();
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const n = ++epoch;
      el("d-run").disabled = true;
      try {
        const r = await call("test", { cases: draft.cases });
        if (n !== epoch) return;
        draft.report = r;
        save();
        result();
      } catch (err) {
        error(err);
      } finally {
        if (el("d-run")) el("d-run").disabled = false;
      }
    };
    result();
  }
  function result() {
    const r = (current = draft.report);
    el("d-metric").innerHTML = r ? metrics(r) : "";
    for (let i = 0; i < 10; i++) {
      const v = r?.items[i];
      el("d-res" + i).innerHTML = v
        ? `<button type="button" class="${v.winner ? "d-detail" : "d-fail"}" onclick="FD15.detail(${i})">${v.winner ? esc(v.winner) + " · " + v.groups.length + " 轮" : "无人接单"}　›</button>`
        : "待复测";
    }
    el("d-end").innerHTML = r
      ? `<p>模拟回执 · 共 ${r.rounds} 轮。点击每行结果查看候选与依据。未满十单成功时不报均值。</p><button onclick="FD15.download()">导出模拟记录</button>`
      : "<p>修改自动保存。请只填写虚构需求。</p>";
  }
  function detail(i) {
    const v = current.items[i];
    modal(
      "第 " + (i + 1) + " 单 · 模拟回执",
      `<section class="dp"><p>${path(v.task)} · ${esc(v.task.item)}</p><button class="d-main" onclick="FD15.reuse(${i})">带入单笔派单</button>${groups(v)}${more(v)}</section>`,
    );
  }
  function reset() {
    if (!confirm("恢复十条样例会替换这组试算，不影响饭搭订单。")) return;
    ++epoch;
    draft.cases = draft.defaults;
    draft.report = null;
    save();
    ten();
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(current, null, 2)], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download =
      "fanda-15-" +
      (location.hash === "#audit" ? "本人接单" : "模拟复测") +
      ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function live() {
    const n = ++epoch;
    const r = await call("live");
    if (n !== epoch || location.hash !== "#audit") return;
    current = r;
    const v = r.items[selected] || r.items[0];
    el("d-body").innerHTML =
      `<div class="d-split"><section class="d-box"><div class="d-line"><h2>最近十笔派单</h2><button onclick="FD15.live()">刷新</button></div>
    <p>仅统计饭搭订单中本人点击「愿意接单」的记录。试算、报价和超时不计为接单。</p>
    ${metrics(r)}
    ${r.items.map((o, i) => `<button class="d-order ${v === o ? "picked" : ""}" onclick="FD15.select(${i})"><b>${esc(o.task.item)} · ${esc(o.state)}</b><br>${path(o.task)}　${o.groups.length} 轮　${esc(o.winner || "未接单")}</button>`).join("")}
    <div class="d-line"><a href="#demo">双端演示 →</a>${v ? '<button onclick="FD15.download()">导出本人回执</button>' : ""}</div></section>
    <section class="d-box">${
      v
        ? `<div class="d-lead"><div><div class="d-kicker">${esc(v.oid)}</div><h2>${esc(v.task.item)} · ${esc(v.state)}</h2></div><a href="#demo">去双端演示 →</a></div>
    <p>${path(v.task)} · ${tm(v.task.deadline)} 前 · ${esc(v.task.pref)}　${esc(v.reason || "")}</p>
    ${groups(v)}`
        : '<div class="d-empty">还没有饭搭订单。<br><a href="#dispatch">试着发一单 →</a></div>'
    }</section></div>`;
  }
  async function mount() {
    const n = ++epoch;
    let tab = location.hash.slice(1);
    shell(tab);
    draft = read();
    if (!draft.defaults) {
      const { cases } = await call("examples");
      if (n !== epoch || page !== "dispatch") return;
      draft = { defaults: cases, cases, one: cases[0] };
      save();
    }
    if (tab === "audit") {
      selected = 0;
      return live();
    }
    if (tab === "ten") return ten();
    single();
  }
  return {
    mount,
    live,
    reuse(i) {
      draft.one = draft.cases[i];
      draft.stress = false;
      save();
      closeM();
      location.hash = "dispatch";
    },
    select(i) {
      selected = i;
      live();
    },
    say,
    preview,
    download,
    detail,
    help,
    reset,
  };
})();
