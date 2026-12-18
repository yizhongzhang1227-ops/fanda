"use strict";
const $ = (id) => document.getElementById(id),
  esc = (v) =>
    String(v ?? "").replace(
      /[<>&"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
let ownerToken = mobileOwner
  ? sessionStorage.getItem("fanda.open.mobileToken") || ""
  : "";
const guest = location.pathname === "/peer",
  target = $("page"),
  term = ["expired", "done", "cancelled"],
  roleIDs =
    "小满 青禾 可可 阿澈 南星 泡泡 花卷 云朵 大麦 七七 叶子 圆圆 麦芽 沐言 一一 方糖 石头 橙子 晓月 竹青 乐乐".split(
      " ",
    ),
  nameOf = (id) =>
    /^P\d\d$/.test(id) ? roleIDs[+id.slice(1)] : id === "router" ? "饭搭" : id;
const pad = (n) => String(n).padStart(2, "0"),
  tm = (n) => pad(Math.floor(n / 60)) + ":" + pad(n % 60),
  mins = (x) =>
    /^\d\d:\d\d$/.test(x) ? +x.slice(0, 2) * 60 + +x.slice(-2) : null;
const when = (ts) =>
  new Date(ts * 1000).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
const titles = {
  home: "帮我带饭",
  room: "我的订单",
  map: "取餐路线",
  escrow: "积分账户",
  credit: "互助信用",
  diary: "互助日记",
  personality: "我的助手",
};
let S = null,
  page = "",
  seq = 0,
  token = guest ? sessionStorage.getItem("fandaOpenPeer") || "" : "",
  timer,
  posting = false,
  checking = false,
  draftTimer,
  previewTimer,
  previewId = 0,
  prepared,
  request,
  liveLink = null;
const active = (o) => o && !term.includes(o.state) && o.state !== "closed";
const go = (s) => {
  if (guest) return;
  if (location.hash === "#" + s) render();
  else location.hash = s;
};
const chip = (s, c = "") => `<span class="fd-chip ${c}">${esc(s)}</span>`,
  btn = (s, fn, c = "", id = "") =>
    `<button type="button" ${id ? 'id="' + id + '"' : ""} class="fd-btn ${c}" onclick="${esc(fn)}">${esc(s)}</button>`,
  link = (s, p, c = "") => `<a class="fd-link ${c}" href="#${p}">${esc(s)}</a>`,
  sel = (label, id, options, value, attr = "") =>
    `<label class="fd-cell">${esc(label)}<select id="${id}" ${attr}>${options.map(([k, v]) => `<option value="${esc(k)}" ${String(k) === String(value) ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label>`;
const spotName = (k) =>
  S.spots?.find((p) => p.id === k)?.name || WhuMap.name(k);
function toast(s, bad = false) {
  if ($("modal").open && bad) {
    let a = $("modal").querySelector(".fd-alert");
    if (!a) {
      a = document.createElement("div");
      a.className = "fd-alert";
      $("modal").appendChild(a);
    }
    a.textContent = s;
    a.scrollIntoView({ block: "nearest" });
    return;
  }
  $("toast").hidden = false;
  $("toast").textContent = s;
  $("toast").className = bad ? "bad" : "";
  clearTimeout(timer);
  timer = setTimeout(() => ($("toast").hidden = true), bad ? 6000 : 2800);
}
function error(e) {
  toast(e?.message || String(e), true);
}
function modal(title, body) {
  $("modal").innerHTML =
    `<div class="fd-btw"><h2>${esc(title)}</h2>${btn("关闭 ×", "closeM()", "sm")}</div>${body}`;
  if (!$("modal").open) $("modal").showModal();
  $("modal").scrollTop = 0;
}
const closeM = () => $("modal").close();
function poster() {
  modal(
    "饭搭 · 宣传图",
    '<img class="poster-h" src="/assets/poster.svg" alt="饭搭宣传图">',
  );
}
async function api(path, body = {}) {
  const headers = { "Content-Type": "application/json", "X-FD": "3" };
  if (guest && path !== "/api/join") {
    if (!token) throw Error("请重新扫码。");
    headers["X-Role"] = token;
  }
  if (mobileOwner && path !== "/api/mobile/join") {
    if (!ownerToken) throw Error("手机发单码已失效，请从电脑重新扫码。");
    headers["X-Mobile"] = ownerToken;
  }
  let r = await fetch(path, {
    method: "POST",
    headers,
    body: JSON.stringify(body || {}),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  let v = await r.json();
  if (!r.ok || v?.error) throw Error(v.error || "未完成，请稍后再试。");
  return v;
}
function mountErr(e) {
  if (mobileOwner) {
    $("top").innerHTML = "";
    $("dock").hidden = true;
    target.innerHTML = `<section class="fd-core fd-card fd-slim"><h2>手机发单</h2><p class="fd-desc">${esc(e.message)}</p><p class="fd-desc">在电脑端选择「手机发单」→「生成手机发单码」，用同一网络的手机相机扫码。</p>${btn("重试", "location.reload()", "primary")}</section>`;
    return;
  }
  target.innerHTML = `<section class="fd-card fd-core fd-slim"><h2>${guest ? "请重新扫码连接" : "暂时没有连接到本机服务"}</h2><p class="fd-desc">${esc(e.message)} ${guest ? "" : "请确认“启动饭搭”正在运行。"}</p>${btn("重新连接", "location.reload()")}</section>`;
}
const loadLS = (k) => {
  try {
    return JSON.parse(localStorage.getItem(k) || "null");
  } catch {
    return null;
  }
};
const saveLS = (k, x) => {
  try {
    localStorage.setItem(k, JSON.stringify(x));
    return true;
  } catch {
    return false;
  }
};
function art() {
  return '<aside><button class="fd-poster" onclick="poster()" aria-label="放大饭搭宣传图"><img src="/assets/poster.svg" alt="谁顺路，帮我带个饭？饭搭宣传图，AI 生成"></button></aside>';
}
async function revoke() {
  try {
    await api("/api/revoke");
    liveLink = null;
    closeM();
    await render();
    toast("已解除接单端配对。");
  } catch (e) {
    error(e);
  }
}
async function makePair(lan) {
  try {
    let v = await api("/api/pair", { lan });
    if (!$("qrcodeArea")) return;
    liveLink = v;
    $("qrcodeArea").innerHTML =
      `<div class="fd-sep"></div><p class="fd-desc" id="connectNote">${v.lan ? "在同一 Wi-Fi 下用手机相机扫码。网络隔离时，可在本机新开接单窗口。" : "使用本机接单窗口。" + (lan ? "未检测到可用的局域网接口。" : "")}</p><div id="matrix" class="qr"></div><div class="fd-btw">${chip("仅本单接单人")}<a id="peerLink" class="fd-link primary" href="${esc(v.local)}" target="_blank" rel="noopener">打开接单窗口 ↗</a></div>`;
    if (v.lan) {
      let qr = qrcode(0, "M");
      qr.addData(v.url);
      qr.make();
      $("matrix").innerHTML = qr.createSvgTag({
        cellSize: 6,
        margin: 24,
        scalable: true,
      });
    }
    S.pair = v;
    header();
  } catch (e) {
    error(e);
  }
}
function rate(pid) {
  let key = "fanda.oss.rating." + S.order.id + pid,
    c = loadLS(key);
  modal(
    nameOf(pid) + "的评价",
    `<div class="fd-fields"><div class="wide">${sel(
      "星级",
      "stars",
      [5, 4, 3, 2, 1].map((n) => [n, "★".repeat(n) + "　" + n + " 星"]),
      c?.stars || 5,
    )}</div></div><label class="fd-cell">评价<textarea id="note" maxlength="90" placeholder="只描述这次互助，不要填写私人信息">${esc(c?.note || "")}</textarea></label><div class="fd-actions">${btn("提交评价", "act('rate','" + pid + "',{stars:+$('stars').value,note:$('note').value})", "primary")}</div>`,
  );
  const save = () =>
    saveLS(key, { stars: $("stars").value, note: $("note").value });
  $("stars").onchange = save;
  $("note").oninput = save;
}
function histBox() {
  return `<section class="fd-card"><div class="fd-btw"><h2>最近的委托</h2></div><div id="history"></div></section>`;
}
async function fillHistory() {
  try {
    let el = $("history"),
      v = await api("/api/history");
    if (!el || !el.isConnected) return;
    el.innerHTML =
      v.orders
        .map(
          (o) =>
            `<div class="fd-btw fd-hist"><div><b>${esc(o.task.item)}　</b>${chip(S.status[o.state])}<br><small>${when(o.created)}　/　${esc(o.task.toName)}</small></div>${btn("回看", "detailsOf('" + o.id + "')", "sm")}</div>`,
        )
        .join("") || '<p class="fd-desc">完成第一笔后可在这里回看。</p>';
  } catch (e) {
    error(e);
  }
}
window.addEventListener("hashchange", async () => {
  if (
    (guest || mobileOwner) &&
    new URLSearchParams(location.hash.slice(1)).has("pair")
  ) {
    location.reload();
    return;
  }
  if (!guest && !mobileOwner && location.hash === "#phone") {
    history.replaceState(null, "", location.pathname + "#home");
    await render();
    if (S) await phoneDialog();
    return;
  }
  if (!guest) {
    closeM();

    window.scrollTo(0, 0);
    render();
  }
});
async function init() {
  if (mobileOwner) {
    try {
      await beginMobile();
    } catch (e) {
      mountErr(e);
      return;
    }
  }
  if (!guest && !mobileOwner && location.hash === "#phone") {
    history.replaceState(null, "", location.pathname + "#home");
    await render();
    if (S) await phoneDialog();
  }
  if (guest) {
    let key = new URLSearchParams(location.hash.slice(1)).get("pair");
    if (key)
      try {
        const j = await api("/api/join", { key });
        token = j.token;
        sessionStorage.setItem("fandaOpenPeer", token);
        history.replaceState(null, "", "/peer");
      } catch (e) {
        history.replaceState(null, "", "/peer");
        mountErr(e);
        return;
      }
    if (!token) {
      mountErr(new Error("需要同一网络下的临时邀请"));
      return;
    }
  }
  if (!S) await render();
  setInterval(sync, 1350);
  document.addEventListener("visibilitychange", sync);
}

function header() {
  if (mobileHeader()) return;
  const nav = Object.entries(titles).filter(([k]) => k !== "credit");
  $("top").innerHTML =
    `<div class="fd-inner"><a class="fd-brand" href="${guest ? "#peer" : "#home"}"><img src="/logo.svg" alt=""><span>饭搭<small>${guest ? "接单人 · " + esc(S.name) : "武汉大学 · 校园互助"}</small></span></a>
    ${guest ? chip("接单端") : `<nav class="fd-nav">${nav.map(([k, v]) => `<a class="${page === k ? "on" : ""}" href="#${k}">${v}${k === "room" && active(S.order) ? " •" : ""}</a>`).join("")}</nav>`}
    <div class="fd-side"><span class="fd-balance"><i>分</i>${S.available}</span>${guest ? "" : btn(S.mobile?.joined ? "发单已连接" : "手机发单", "phoneDialog()", "sm") + btn(S.pair?.joined ? "接单已连接" : "接单演示", "pairing()", "sm")}</div></div>`;
}
async function pairing() {
  if (guest || mobileOwner) return;
  try {
    const v = await api("/api/state");
    S = v;
    const ready = active(v.order) && v.order.state !== "talk";
    modal(
      "接单端演示",
      `<p class="fd-prompt">${v.pair?.joined ? "已连接接单设备。重新生成会断开上一次连接。" : ready ? "系统已邀请一位顺路的同学。用另一台设备或独立窗口体验这位同学的视角。" : "发单后，豚豚找到顺路的同学时，才能打开对应的接单端。"}</p>
    <p class="fd-desc">仅供虚拟角色演示。接单同学只需决定是否愿意帮忙。单次扫码有效，邀请更换后需重新配对。</p>
    <div class="fd-actions">${v.pair ? btn("解除配对", "revoke()", "sm danger") : ""}${ready ? btn("本机双窗口", "makePair(false)", "sm") + btn("生成接单码", "makePair(true)", "primary") : ""}</div><div id="qrcodeArea"></div>`,
    );
  } catch (e) {
    error(e);
  }
}
function subnav(keys) {
  return compact()
    ? `<div class="m-links">${mobileLinks(keys)}</div>`
    : `<div class="fd-tabs">${keys.map((k) => link(titles[k], k, "sm " + (page === k ? "current" : ""))).join("")}</div>`;
}
function promptOrder(o) {
  if (!active(o)) return "";
  const message =
    o.state === "review"
      ? "已找到合适的同学，等你确认交接"
      : o.state === "receipt"
        ? "餐品已送达，请核对收餐"
        : S.status[o.state];
  return `<div class="fd-core fd-prompt fd-btw" role="status"><span>${esc(o.task.item)} · ${esc(message)}</span>${link("查看订单", "room", "sm")}</div>`;
}
async function render() {
  let n = ++seq;
  try {
    let v = await api("/api/state");
    if (n !== seq) return;
    S = v;
    window.fandaHasModel = !!v.model;
    page = guest
      ? "room"
      : location.hash.slice(1) || (active(v.order) ? "room" : "home");
    if (page === "privacy") page = "personality";
    if (!Object.hasOwnProperty.call(titles, page)) page = "home";
    document.title = "饭搭 · " + (guest ? "接单端" : titles[page]);
    header();
    if (page === "home") return home();
    if (page === "room") return room();
    if (page === "map") return campus();
    const o = S.order;
    target.innerHTML =
      `<div id="ongoing">${promptOrder(o)}</div>` +
      (page === "escrow"
        ? subnav(["escrow", "credit"])
        : subnav(["personality", "diary", "credit"])) +
      `<div id="sub${n}"></div>`;
    let el = $("sub" + n);
    if (["credit", "escrow"].includes(page))
      await TrustUI.mount(el, api, page, S.actor);
    else await PersonaUI.mount(el, api, page, S.actor);
  } catch (e) {
    if (n === seq) mountErr(e);
  }
}
window.addEventListener("preferences-saved", (e) => {
  if (S && !guest) S.prefs = e.detail;
});
async function sync() {
  if (checking || posting || document.hidden || !S) return;
  let n = seq;
  checking = true;
  try {
    const v = await api("/api/state");
    if (n !== seq || posting) return;
    const newOrder =
      v.order?.id !== S.order?.id || v.order?.rev !== S.order?.rev;
    const prefs = JSON.stringify(v.prefs) !== JSON.stringify(S.prefs);
    const device =
      v.pair?.joined !== S.pair?.joined ||
      v.mobile?.joined !== S.mobile?.joined;
    const previous = S;
    S = v;
    if (device || newOrder || v.available !== previous.available) header();
    if (newOrder && $("ongoing")) $("ongoing").innerHTML = promptOrder(v.order);
    if (page === "room" && newOrder) {
      if (
        $("modal").open &&
        ($("confirmButton") ||
          ($("stars") &&
            !(
              v.order?.state === "rate" &&
              v.order.id === previous.order?.id &&
              !v.order.ratings[v.actor]
            )) ||
          ($("qrcodeArea") && !v.pair))
      )
        closeM();
      room();
    } else if (page === "home") {
      if (newOrder && (active(v.order) || active(previous.order))) home();
      else if (!active(v.order) && prefs) schedulePreview();
    } else if (page === "map" && (newOrder || prefs)) campus();
    if ($("ownerNote") && v.mobile?.joined)
      $("ownerNote").textContent = "发单端已连接。你可以关闭二维码了。";
    if ($("connectNote") && v.pair?.joined)
      $("connectNote").textContent = "接单端已连接，请在对应设备上操作。";
    if ($("left") && ["talk", "options", "review"].includes(v.order?.state))
      $("left").textContent = remaining(v.order, v.time);
    if ($("offline")) $("offline").hidden = true;
  } catch (e) {
    if (
      (guest || mobileOwner) &&
      /失效|过期|重新|未绑定|登录/.test(e.message)
    ) {
      S = null;
      closeM();
      mountErr(e);
    } else if ($("offline")) $("offline").hidden = false;
  } finally {
    checking = false;
  }
}
const draftKey = "fanda.personal.meal";
const samples = [
  "帮我带一份加蛋热干面",
  "帮我带一杯豆浆，少糖",
  "帮我带一份牛肉粉，不辣",
];
function uuid() {
  const a = new Uint32Array(3);
  crypto.getRandomValues(a);
  return Array.from(a).join("-");
}
function saveDraft() {
  if (!$("brief")) return;
  let d = { stamp: Date.now(), value: { brief: $("brief").value } };
  saveLS(draftKey, d);
  if ($("draftStatus")) $("draftStatus").textContent = "正在保存…";
  clearTimeout(draftTimer);
  draftTimer = setTimeout(async () => {
    try {
      await api("/api/draft", d);
      if ($("draftStatus")) $("draftStatus").textContent = "草稿已保存";
    } catch {
      if ($("draftStatus")) $("draftStatus").textContent = "本机服务未连接";
    }
  }, 250);
}
function fillExample(k) {
  $("brief").value = samples[k];
  saveDraft();
  schedulePreview(0);
}
function home() {
  const o = S.order;
  if (active(o)) {
    target.innerHTML = `<div class="fd-core onegrid"><section class="fd-card"><div class="fd-btw">${chip(S.status[o.state])}<small>小满的豚豚</small></div><h1>${esc(o.task.item)}</h1>${card(o.task, o.deal)}<p class="fd-desc">这份委托已经保存在本机，完成后可以再发一单。</p>${link("回到订单", "room", "primary")}</section>${compact() ? "" : art()}</div>`;
    return;
  }
  let d = loadLS(draftKey);
  if (!d || S.draft?.stamp >= d.stamp) d = S.draft;
  if (o && d?.stamp <= o.created * 1000) d = null;
  let brief = d?.value?.brief ?? samples[0];
  target.innerHTML = `<div class="fd-core onegrid"><div>${compact() ? mobileHero() : ""}
    <section id="formArea" class="fd-card fd-form request">
    <div class="fd-btw"><span class="tuntun"><img src="/logo.svg" alt="">小满的豚豚</span><small id="draftStatus">${d ? "已恢复草稿" : "使用虚拟积分"}</small></div>
    <h1>今天想吃什么？</h1><p class="fd-desc">${esc({ 温柔: "说个菜名就好。我会按你的习惯，找一位顺路的同学。", 活泼: "今天想吃点什么？找顺路搭子的事交给我！", 利落: "告诉我餐品。我按你的偏好找人。" }[S.prefs.style])}</p>
    <textarea id="brief" rows="2" maxlength="160" aria-label="一句话带饭需求" placeholder="帮我带一碗牛肉粉，少辣">${esc(brief)}</textarea>
    <div class="fd-row picks">${["加蛋热干面", "少糖豆浆", "牛肉粉"].map((n, i) => btn(n, "fillExample(" + i + ")", "sm")).join("")}</div>
    <div class="fd-btw prefHead"><h3>这次的委托</h3><a class="editPref" href="#personality">我的偏好 ›</a></div>
    <div id="preview" aria-live="polite">正在读取偏好…</div>
    <p class="notice" id="notice"></p>
    <button type="button" id="delegate" disabled class="fd-btn lg primary" onclick="delegate()">授权并交给豚豚</button>
    </section></div>${compact() ? "" : art()}</div>`;
  $("brief").oninput = () => {
    saveDraft();
    schedulePreview();
  };
  schedulePreview(0);
}
function card(t, d = null, est = null) {
  const pick = spotName(t.pickup),
    dest = spotName(t.dest);
  return `<div class="slip"><div class="sliproute"><span>${esc(pick)}</span><span class="pathline" aria-label="送到"></span><span>${esc(dest)}</span></div>
  <div class="slipinfo">
   <div><small>${d ? "交接时间" : "最晚送达"}</small><b>${esc(d?.when || tm(t.deadline))}</b></div>
   <div><small>${d ? (guest ? "本单报酬" : "本单积分") : "积分上限"}</small><b>${d?.points ?? t.points} 分</b></div>
   ${est != null ? `<div><small>额外用时</small><b>${est} 分钟</b></div>` : t.pref ? `<div><small>按你的偏好</small><b>${esc(t.pref)}</b></div>` : ""}
  </div></div>`;
}
function schedulePreview(delay = 230) {
  const id = ++previewId;
  clearTimeout(previewTimer);
  prepared = null;
  if (!$("brief")) return;
  const brief = $("brief").value;
  $("delegate").disabled = true;
  $("notice").textContent = "";
  $("preview").textContent = "正在整理本次需求…";
  previewTimer = setTimeout(async () => {
    try {
      let t = await api("/api/preview", { brief });
      if (id !== previewId || !$("brief") || $("brief").value !== brief) return;
      request = uuid();
      prepared = { brief, preview: t, request };
      $("preview").innerHTML =
        `<p class="itemline">${esc(t.item)}</p>${card(t)}`;
      $("notice").textContent =
        `同意向受邀方提供餐品与公共地点、询问见面意愿，并冻结 ${t.points} 积分。确认收餐后才会转出实际积分。` +
        (t.mode === "model" ? " 将使用已开启的模型服务。" : "");
      $("delegate").disabled = false;
    } catch (e) {
      if (id === previewId && $("preview"))
        $("preview").innerHTML =
          `<div class="fd-prompt">${esc(e.message)}</div>`;
    }
  }, delay);
}
async function delegate() {
  if (!prepared || posting || prepared.brief !== $("brief").value) return;
  posting = true;
  clearTimeout(draftTimer);
  $("delegate").disabled = true;
  $("brief").disabled = true;
  try {
    const z = await api("/api/publish", {
      ...prepared,
      placeOK: true,
      payOK: true,
      meetOK: true,
    });
    saveLS(draftKey, null);
    S = z;
    prepared = null;
    go("room");
  } catch (e) {
    if ($("brief")) {
      $("brief").disabled = false;
      schedulePreview(0);
    }
    error(e);
  } finally {
    posting = false;
  }
}

function remaining(o, now) {
  const secs = Math.max(
    0,
    ((guest && o.state === "options" ? o.offerExpires : null) || o.expires) -
      now,
  );
  return "剩余 " + Math.floor(secs / 60) + " 分 " + pad(secs % 60) + " 秒";
}
function campus() {
  const t = active(S.order) ? S.order.task : S.prefs;
  target.innerHTML = `<section class="fd-core fd-card campus"><div class="fd-btw"><h2>${active(S.order) ? "本次取餐路线" : "常用取餐路线"}</h2>
    ${active(S.order) ? link("回到订单", "room", "sm") : link("修改常用地点", "personality", "sm")}</div>
    <p class="fd-desc">${esc(spotName(t.pickup))} → ${esc(spotName(t.dest))}　·　步行约 ${WhuMap.route(t.pickup, t.dest).minutes} 分钟</p>
    <div id="road"></div><p class="fd-desc">仅显示公共取餐点和交接点。不读取定位，不展示同学的私人行程。</p></section>`;
  WhuMap.draw($("road"), t);
}
function progress(o) {
  const step = {
    talk: 0,
    options: 0,
    review: 1,
    delivery: 2,
    receipt: 3,
    dispute: 3,
    rate: 4,
    done: 4,
  }[o.state];
  if (step == null) return "";
  return `<ol class="trail">${["已委托", "确认", "带餐", "收餐", o.state === "done" ? "完成" : "互评"].map((v, i) => `<li class="${i <= step ? "past" : ""}" ${i === step ? 'aria-current="step"' : ""}>${v}</li>`).join("")}</ol>`;
}
function caption(o) {
  const other = guest ? "小满" : nameOf(o.chosen) || "同学",
    deal = o.deal,
    fee = deal?.points;
  const copy = {
    talk: [
      "豚豚正在找人",
      "我会按你保存的偏好找到顺路的同学，稍后回来就能看到结果。",
    ],
    options: guest
      ? [
          "愿意顺路带一份饭吗？",
          "你的豚豚已核对时间、路线和积分。愿意的话，请确认在公共地点交接。",
        ]
      : [
          "正在等对方确认",
          "我找到了一位顺路的同学。对方不方便或没回复，我会继续找。",
        ],
    review: guest
      ? ["已接受，等小满确认", "请等对方确认后再出发。"]
      : [
          other + " 愿意帮你带饭",
          "两边的豚豚已核对时间、积分和交接点。确认后，请按约定时间来取餐。",
        ],
    delivery: guest
      ? ["可以出发了", "双方已确认。到达交接点后，再点「已送达」。"]
      : [
          "餐品正在路上",
          other +
            " 已确认带餐。请在 " +
            deal?.when +
            " 到" +
            o.task.toName +
            "取餐。",
        ],
    receipt: guest
      ? ["已送达，等待收餐", "小满核对餐品后，积分会自动到账。"]
      : [
          "你的餐到了",
          "请先核对餐品。确认收餐后，将向 " +
            other +
            " 转出 " +
            fee +
            " 积分。",
        ],
    dispute: ["积分已暂停结算", "请等待人工复核。复核完成前不会放款。"],
    rate: [
      o.ratings[S.actor] ? "已提交评价" : "交接完成，积分已结算",
      o.ratings[S.actor]
        ? "等对方评价后，双方才能看到彼此的反馈。"
        : "这次互助感觉如何？双方提交后才能互相看到评价。",
    ],
    done: [
      "这次互助完成了",
      guest
        ? `本单已收到 ${fee} 积分。`
        : `已转出 ${fee} 积分。` +
          (o.task.points > fee
            ? `剩余 ${o.task.points - fee} 积分已退回。`
            : ""),
    ],
    cancelled: ["本次委托已结束", o.reason || "冻结的积分已经退回。"],
    expired: ["本次委托已超时", "未能在时限内完成确认，冻结的积分已全额退回。"],
  };
  return copy[o.state] || ["这次邀请已结束", "暂无需要你处理的事项。"];
}
function buttons(o) {
  const a = (txt, k, c = "primary") => btn(txt, `act('${k}','${S.actor}')`, c);
  const cancel = btn("撤回委托", "confirmExtra('cancel')", "plain");
  const issue = btn("遇到问题", "confirmExtra('dispute')", "plain");
  let actions = "";
  if (!guest && ["talk", "options", "review"].includes(o.state)) {
    actions = (o.state === "review" ? a("确认这次交接", "lock") : "") + cancel;
  } else if (guest && o.state === "options")
    actions = a("愿意接单", "propose") + a("这次不方便", "pass", "");
  else if (o.state === "delivery")
    actions = (guest ? a("已送达", "deliver") : "") + issue;
  else if (o.state === "receipt")
    actions =
      (guest ? "" : a(`确认收餐并转出 ${o.deal.points} 积分`, "pay")) + issue;
  else if (o.state === "dispute" && !guest && !mobileOwner)
    actions = `<details><summary>演示工具 · 模拟裁判</summary>${btn("按约结算", "confirmExtra('resolve_pay')") + btn("全额退回", "confirmExtra('resolve_refund')")}</details>`;
  else if (o.state === "rate" && !o.ratings[S.actor])
    actions = btn("评价这次互助", `rate('${S.actor}')`, "primary");
  else if (!guest && term.includes(o.state))
    actions = link("再发一单", "home", "primary") + link("查看日记", "diary");
  return actions ? `<div class="fd-actions actline">${actions}</div>` : "";
}
function ratings(o) {
  if (o.state !== "done") return "";
  return `<div class="finished">${Object.entries(o.ratings)
    .map(
      ([k, v]) =>
        `<p><b>${k === S.actor ? "我" : esc(nameOf(k))}</b><strong>${"★".repeat(v.stars)}</strong> ${esc(v.note)}</p>`,
    )
    .join("")}</div>`;
}
function room() {
  let o = S.order;
  if (!o) {
    target.innerHTML = `<div class="fd-core"><section class="fd-card empty"><img src="/logo.svg" width="50" alt=""><h2>${guest ? "当前没有需要你确认的邀请" : "还没有委托"}</h2><p class="fd-desc">${guest ? "这次邀请已结束。豚豚会处理后续事项。" : "告诉豚豚想吃什么，其他的交给它。"}</p>${guest ? "" : link("发起互助", "home", "primary")}</section>${guest ? "" : histBox()}</div>`;
    if (!guest) fillHistory();
    return;
  }
  let [title, body] = caption(o);
  const pending = ["talk", "options", "review"].includes(o.state);
  const switcher =
    !mobileOwner && !guest && active(o) && o.state !== "talk"
      ? `<div class="extras"><small>演示工具</small>${btn("打开接单端", "pairing()", "sm")}</div>`
      : "";
  target.innerHTML = `<div class="fd-core"><div class="ordergrid">
  <div><section id="order" class="fd-card">
   <div class="fd-btw"><span class="tuntun"><img src="/logo.svg" alt="">${esc(S.name)}的豚豚</span>
   <small id="left">${pending ? remaining(o, S.time) : when(o.created)}</small></div>
   <h1 role="status">${esc(title)}</h1><p class="fd-desc">${esc(body)}</p>
   ${progress(o)}
   <div class="fd-btw meal"><h2>${esc(o.task.item)}</h2>${chip(o.deal ? (guest ? "小满" : nameOf(o.chosen)) : S.status[o.state])}</div>
   ${card(o.task, o.deal, o.estimate)}
   ${ratings(o)}
   ${buttons(o)}
   <p class="fd-desc" id="offline" hidden>连接暂时中断，正在恢复…</p>
   <div class="footrow"><small>${!guest && pending ? `已冻结 ${o.task.points} 积分 · 超时全退` : "已保存到本机"}</small><small>${esc(o.id)}</small></div>
   </section>${switcher}</div>
   <div><section class="fd-card"><div class="fd-btw"><h3>取餐路线</h3><small>步行约 ${WhuMap.route(o.task.pickup, o.task.dest).minutes} 分钟</small></div><div id="road"></div></section>
   ${guest ? "" : histBox()}</div></div></div>`;
  WhuMap.draw($("road"), o.task);
  if (!guest) fillHistory();
}
function confirmExtra(kind) {
  const row = {
    cancel: ["撤回本次委托？", "停止寻找，全部冻结积分退回。", "确认撤回"],
    dispute: ["暂停结算？", "遇到送餐或交接问题，申请人工复核。", "申请复核"],
    resolve_pay: ["模拟裁判裁定放款？", "按双方已确认的积分结算。", "确认放款"],
    resolve_refund: [
      "模拟裁判裁定退款？",
      "已冻结的虚拟积分全部退回。",
      "确认退回",
    ],
  }[kind];
  modal(
    row[0],
    `<p class="fd-desc">${row[1]}</p>${btn(row[2], `act('${kind}','${S.actor}')`, "primary", "confirmButton")}`,
  );
}
async function act(action, actor, extra = {}) {
  if (posting || !S.order) return;
  let o = S.order;
  posting = true;
  try {
    let z = await api("/api/action", {
      oid: o.id,
      rev: o.rev,
      action,
      actor,
      confirm: true,
      ...extra,
    });
    closeM();
    if (action === "rate") saveLS("fanda.oss.rating." + o.id + actor, null);
    S = z;
    header();
    if (page === "room") room();
    window.scrollTo(0, 0);
  } catch (e) {
    error(e);
  } finally {
    posting = false;
  }
}
async function detailsOf(id) {
  try {
    let o = await api("/api/detail", { oid: id });
    modal(
      o.task.item,
      `<p class="fd-desc">${esc(S.status[o.state])}　·　${when(o.created)}</p>${card(o.task, o.deal)}${ratings(o)}`,
    );
  } catch (e) {
    error(e);
  }
}
init();
