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
  home: "发起互助",
  room: "我的订单",
  map: "顺路匹配",
  privacy: "隐私授权",
  escrow: "积分担保",
  credit: "互助信用",
  diary: "互助日记",
  personality: "我的助手",
};
let S = null,
  page = "",
  seq = 0,
  token = guest ? sessionStorage.getItem("fandaOpenPeer") || "" : "",
  roomFocus = null,
  prevRev = "",
  timer,
  posting = false,
  lastMini,
  liveLink = null,
  checking = false,
  draftTimer,
  cachedDraft = null;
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
  stats = (pairs) =>
    '<div class="fd-stats">' +
    pairs
      .map(
        ([label, val]) =>
          `<div><small>${esc(label)}</small><b>${esc(val)}</b></div>`,
      )
      .join("") +
    "</div>",
  choices = (arr, v, fun) =>
    `<div class="fd-choice">${arr.map(([key, title]) => `<button class="${key === v ? "active" : ""}" type="button" onclick="${esc(fun + "(" + JSON.stringify(key) + ")")}">${esc(title)}</button>`).join("")}</div>`,
  check = (id, s) =>
    `<label class="fd-check"><input type="checkbox" id="${id}"><span>${esc(s)}</span></label>`,
  fld = (label, key, value, type = "text", attr = "") =>
    `<label class="fd-cell">${esc(label)}<input id="${key}" type="${type}" value="${esc(value)}" ${attr}></label>`,
  sel = (label, id, options, value, attr = "") =>
    `<label class="fd-cell">${esc(label)}<select id="${id}" ${attr}>${options.map(([k, v]) => `<option value="${esc(k)}" ${String(k) === String(value) ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label>`;
const spotName = (k) => S.spots.find((x) => x.id === k)?.name || "",
  spotsList = () => S.spots.map((x) => [x.id, x.name]);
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
function download(d, n) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(d, null, 2)], { type: "application/json" }),
  );
  a.download = n + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function api(path, body = {}) {
  const headers = { "Content-Type": "application/json", "X-FD": "3" };
  if (token) headers["X-Role"] = token;
  if (mobileOwner && path !== "/api/mobile/join") {
    if (!ownerToken) throw Error("手机发单码已失效，请从电脑重新扫码。");
    headers["X-Mobile"] = ownerToken;
  }
  let r = await fetch(path, {
    method: "POST",
    headers,
    body: JSON.stringify(body || {}),
    cache: "no-store",
    signal: AbortSignal.timeout(path === "/api/parse" ? 28000 : 10000),
  });
  let v = await r.json();
  if (!r.ok || v?.error) throw Error(v.error || "未完成，请稍后再试。");
  return v;
}
function header() {
  if (mobileHeader()) return;
  let o = S.order,
    nav = Object.entries(titles).filter(
      (x) => x[0] !== "home" && x[0] !== "personality",
    );
  $("top").innerHTML =
    `<div class="fd-inner"><a class="fd-brand" href="${guest ? "#peer" : "#home"}"><img src="/logo.svg" alt=""><span>饭搭<small>${guest ? "接单人 · " + esc(S.name) : "武汉大学 · 校园互助"}</small></span></a>
 ${guest ? chip("独立接单端") : '<nav class="fd-nav">' + [["home", "发起互助"], ...nav].map(([key, v]) => `<a class="${page === key ? "on" : ""}" href="#${key}">${v}${key === "room" && active(o) ? " •" : ""}</a>`).join("") + "</nav>"}
 <div class="fd-side"><span class="fd-balance"><i>分</i>${S.available}</span>${guest ? "" : link("我的助手", "personality", "sm") + btn(S.mobile?.joined ? "发单已连接" : "手机发单", "phoneDialog()", "sm") + btn(S.pair?.joined ? "接单已连接" : "双端扫码", "pairing()", "primary sm")}</div></div>`;
}
function mountErr(e) {
  if (mobileOwner) {
    $("top").innerHTML = "";
    $("dock").hidden = true;
    target.innerHTML = `<section class="fd-core fd-card fd-slim"><h2>手机发单</h2><p class="fd-desc">${esc(e.message)}</p><p class="fd-desc">在电脑端选择「手机发单」→「生成手机发单码」，用同一网络的手机相机扫码。</p>${btn("重试", "location.reload()", "primary")}</section>`;
    return;
  }
  target.innerHTML = `<section class="fd-card fd-core fd-slim"><h2>${guest ? "请重新扫码连接" : "暂时没有连接到本机服务"}</h2><p class="fd-desc">${esc(e.message)}。${guest ? "请电脑端重新生成邀请。" : "请确认“启动饭搭”正在运行。"}</p>${btn("重新连接", "location.reload()")}</section>`;
}
function menuCards() {
  return `<div class="fd-kit">${[
    ["privacy", "授权", "隐私授权", "谁可以联系我"],
    ["escrow", "积分", "积分担保", "查冻结与退回"],
    ["credit", "信用", "互助信用", "看履约与互评"],
    ["map", "路线", "顺路匹配", "估算额外用时"],
    ["diary", "日记", "互助日记", "回看一次协商"],
    ["personality", "我的", "助手偏好", "性格与模拟行程"],
  ]
    .map(
      ([key, n, t, s]) =>
        `<a href="#${key}"><span>${n}</span><b>${t}</b><small>${s}</small></a>`,
    )
    .join("")}</div>`;
}
function segnav() {
  if (compact()) return mobileManage();
  return `<div class="fd-tabs">${[
    ["personality", "偏好与行程"],
    ["privacy", "隐私与授权"],
    ["diary", "日记与分享"],
  ]
    .map(([k, v]) => link(v, k, "sm " + (page === k ? "current" : "")))
    .join("")}</div>`;
}
document.addEventListener("persona-updated", (e) => {
  if (e.detail?.preference && S && !guest) {
    S.prefs = e.detail;
    const old = loadLS(draftKey);
    if (old?.value) {
      old.value.pref = e.detail.preference;
      old.value.dirtyPref = false;
      old.stamp = Date.now();
      saveLS(draftKey, old);
      api("/api/draft", old).catch(() => {});
    }
  }
});
async function render() {
  const n = ++seq;
  try {
    let fresh = await api("/api/state");
    if (n !== seq) return;
    S = fresh;
    page = guest
      ? "room"
      : location.hash.slice(1) || (active(S.order) ? "room" : "home");
    if (!titles[page]) page = "home";
    document.title = "饭搭 · " + (guest ? "接单端" : titles[page]);
    header();
    if (page === "home") home();
    else if (page === "room") room();
    else {
      const sub = `<div id="sub${n}"></div>`;
      target.innerHTML =
        (active(S.order)
          ? `<div class="fd-core fd-prompt fd-btw"><span>${esc(S.order.task.item)} · ${esc(S.status[S.order.state])}</span>${link("回到当前订单 →", "room", "sm")}</div>`
          : "") +
        (["privacy", "personality", "diary"].includes(page) ||
        (compact() && page === "credit")
          ? segnav()
          : "") +
        (page === "personality" && !mobileOwner
          ? `<div class="fd-core fd-card fd-btw" style="margin-bottom:14px"><div><h2>20 位虚拟同学的行程</h2><p class="fd-desc">设置出发地、目的地、空闲时间、可接受的绕路和最低积分。</p></div>${btn("编辑模拟行程", "plans()", "primary")}</div>`
          : "") +
        sub;
      let el = $("sub" + n);
      if (page === "map") await WhuMap.lab(el, api);
      else if (page === "credit" || page === "escrow")
        await TrustUI.mount(el, api, page, S.actor);
      else await PersonaUI.mount(el, api, page, S.actor);
    }
  } catch (e) {
    if (n === seq) mountErr(e);
  }
}
window.addEventListener("hashchange", async () => {
  if (!guest && !mobileOwner && location.hash === "#phone") {
    history.replaceState(null, "", location.pathname + "#home");
    await render();
    if (S) await phoneDialog();
    return;
  }
  if (!guest) {
    closeM();
    roomFocus = null;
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
        mountErr(e);
        return;
      }
    if (!token) {
      mountErr(new Error("需要同一网络下的临时邀请"));
      return;
    }
  }
  if (!S) await render();
  setInterval(async () => {
    if (
      checking ||
      posting ||
      document.hidden ||
      !S ||
      (page !== "room" &&
        !S.pair &&
        !S.mobile &&
        !mobileOwner &&
        !$("mobilePairArea"))
    )
      return;
    const n = seq;
    checking = true;
    try {
      let z = await api("/api/state");
      if (n !== seq || posting) return;
      const changed =
        z.order?.id !== S.order?.id ||
        z.order?.rev !== S.order?.rev ||
        z.pair?.joined !== S.pair?.joined ||
        z.pair?.actor !== S.pair?.actor ||
        z.mobile?.joined !== S.mobile?.joined ||
        z.mobile?.expires !== S.mobile?.expires;
      if (changed) {
        S = z;
        header();
        if (page === "room") room();
        if (page === "home" && (active(S.order) || !$("formArea"))) home();
        if ($("ownerNote") && z.mobile?.joined)
          $("ownerNote").textContent =
            "发单端已连接。你可以关闭二维码，开始使用。";
        if ($("connectNote") && z.pair?.joined)
          $("connectNote").textContent = "接单已连接，接单人由手机操作。";
      } else if ($("left") && z.order)
        $("left").textContent = countDown(z.order, z.time);
    } catch (e) {
      if (
        (guest || mobileOwner) &&
        /失效|过期|重新|未绑定|登录/.test(e.message)
      ) {
        S = null;
        closeM();
        mountErr(e);
      }
    } finally {
      checking = false;
    }
  }, 1400);
}
const countDown = (o, s) => {
  let secs = Math.max(0, o.expires - s);
  return Math.floor(secs / 60) + " 分 " + pad(secs % 60) + " 秒";
};
async function pairing(pid) {
  try {
    let s = await api("/api/state");
    S = s;
    let o = s.order;
    let list = active(o)
      ? o.pool.filter(
          (p) =>
            !o.rejected.includes(p.id) &&
            (["options", "talk"].includes(o.state) || o.chosen === p.id),
        )
      : Object.entries(S.names)
          .slice(1)
          .map(([id, name]) => ({ id, name }));
    const activeText = s.pair
      ? (s.pair.joined ? "已连接 " : "等待扫码 ") + nameOf(s.pair.actor)
      : "未配对";
    modal(
      "邀请手机当接单人",
      `<div class="fd-prompt">${activeText}　·　仅限同一局域网的虚构角色。电脑保留小满的决定权。</div>
 ${
   list.length
     ? sel(
         "选择接单同学",
         "qrwho",
         list.map((p) => [p.id, p.name + "　" + p.id]),
         pid || s.pair?.actor || o?.chosen || list[0].id,
       )
     : "<p>本轮没有可邀请的同学。</p>"
 }
 <p class="fd-desc">${active(o) ? "配对后这位同学的接单、送达和评价由手机完成。" : "发单前可在手机设置顺路行程。仍按正常规则筛选，未匹配时请改邀入选角色。"}每张码只可绑定一次，有效 30 分钟。请勿公开转发。</p>
 <div class="fd-actions">${s.pair ? btn("解除配对", "revoke()", "danger sm") : ""}${list.length ? btn("本机双窗口", "makePair(false)", "sm") + btn("开启局域网并生成二维码", "makePair(true)", "primary") : ""}</div><div id="qrcodeArea"></div>`,
    );
  } catch (e) {
    error(e);
  }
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
    let v = await api("/api/pair", { actor: $("qrwho").value, lan });
    liveLink = v;
    $("qrcodeArea").innerHTML =
      `<div class="fd-sep"></div><p class="fd-desc" id="connectNote">${v.lan ? "在同一 Wi-Fi 下用手机相机扫码。网络隔离时，可在本机新开接单窗口。" : "使用本机接单窗口。" + (lan ? "未检测到可用的局域网接口。" : "")}</p><div id="matrix" class="qr"></div><div class="fd-btw">${chip("仅 " + nameOf(v.actor) + " 一位")}<a id="peerLink" class="fd-link primary" href="${esc(v.local)}" target="_blank" rel="noopener">打开接单窗口 ↗</a></div>`;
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
let roster = [];
async function plans() {
  try {
    roster = (await api("/api/people")).people;
    modal(
      "模拟同学的顺路偏好",
      sel(
        "选择同学",
        "roster",
        roster.map((v) => [
          v.id,
          v.name + "　" + spotName(v.start) + " → " + spotName(v.end),
        ]),
        "P01",
        'onchange="planPanel(this.value)"',
      ) + '<div id="rosterData"></div>',
    );
    planPanel("P01");
  } catch (e) {
    error(e);
  }
}
function planPanel(id) {
  $("rosterData").innerHTML = planForm(roster.find((p) => p.id === id));
}
function planForm(p) {
  return `<div class="fd-fields">${sel("原本从哪里出发", "pstart", spotsList(), p.start)}${sel("原本去哪里", "pend", spotsList(), p.end)}
 ${fld("有空开始", "pbegin", tm(p.freeStart), "time")}${fld("有空结束", "pendAt", tm(Math.min(p.freeEnd, 1439)), "time")}
 ${fld("最低积分", "pmin", p.minPoints, "number", "min=1 max=50")}${fld("最多多花几分钟", "pextra", p.maxDetour, "number", "min=0 max=90")}
 ${fld("接单意愿 0–100", "pwill", p.willing, "number", "min=0 max=100")}${sel(
   "回复性格",
   "pstyle",
   ["温柔", "活泼", "利落"].map((v) => [v, v]),
   p.style,
 )}</div>
 <p class="fd-desc">只使用虚拟行程，不读取真实定位。修改后对下一次匹配生效。</p>
 <div class="fd-actions">${btn("保存 " + p.name + " 的行程", "savePlan('" + p.id + "')", "primary")}</div>`;
}
async function savePlan(id) {
  try {
    let v = await api("/api/plan", {
      actor: id,
      start: $("pstart").value,
      end: $("pend").value,
      freeStart: mins($("pbegin").value),
      freeEnd: mins($("pendAt").value),
      minPoints: +$("pmin").value,
      maxDetour: +$("pextra").value,
      willing: +$("pwill").value,
      style: $("pstyle").value,
    });
    if (!guest) closeM();
    await render();
    toast(v.name + "的模拟行程已保存。");
  } catch (e) {
    error(e);
  }
}

const examples = [
  "帮我从桂园食堂带一份加蛋热干面到梅园宿舍区，中午12:20前到，最多6积分。",
  "帮我从梅园食堂带一杯豆浆到图书馆总馆，12:30前到，给5积分。",
  "下午5:50前从湖滨食堂带一份炒饭到湖滨宿舍区，8积分。",
];
const draftKey = mobileOwner ? "fanda.oss.mobile.compose" : "fanda.oss.compose";
let form,
  stage = "intro",
  recentParse = 0;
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
function initForm() {
  let draft = loadLS(draftKey);
  if (S.draft && (!draft || draft.stamp < S.draft.stamp)) draft = S.draft;
  const defaults = {
    brief: examples[0],
    item: "加蛋热干面",
    pickup: "cafeteria",
    dest: "residence",
    target: "12:05",
    deadline: "12:20",
    now: "11:40",
    ideal: 4,
    points: 6,
    rounds: 3,
    timeout: 900,
    mode: "local",
    pref: S.prefs.preference,
    step: "intro",
    origin: "",
  };
  form = { ...defaults, ...draft?.value };
  if (!S.model) form.mode = "local";
  if (!form.dirtyPref) form.pref = S.prefs.preference;
  stage = form.step === "edit" ? "edit" : "intro";
}
function storeForm() {
  if (!form) return;
  for (let k of [
    "brief",
    "item",
    "pickup",
    "dest",
    "target",
    "deadline",
    "now",
    "ideal",
    "points",
    "rounds",
    "timeout",
  ])
    if ($(k)) form[k] = $(k).value;
  form.step = stage;
  let v = (cachedDraft = { stamp: Date.now(), value: { ...form } }),
    ok = saveLS(draftKey, v);
  if ($("draftStatus"))
    $("draftStatus").textContent = ok ? "草稿已保存" : "正在同步";
  clearTimeout(draftTimer);
  draftTimer = setTimeout(async () => {
    try {
      await api("/api/draft", v);
      if ($("draftStatus") && v === cachedDraft)
        $("draftStatus").textContent = "已存浏览器与本机";
    } catch {
      if (!ok) toast("保存失败，请重试", true);
    }
  }, 250);
}
function changeForm(k, v) {
  storeForm();
  form[k] = v;
  if (k === "pref") form.dirtyPref = true;
  home(false);
  storeForm();
}
function sample(i) {
  $("brief").value = examples[i];
  storeForm();
}
async function applyPref() {
  if (!S.suggestion) return;
  try {
    const v = await api("/api/persona/settings", { preference: S.suggestion });
    S.prefs = v.settings;
    form.pref = S.suggestion;
    S.suggestion = "";
    form.dirtyPref = false;
    storeForm();
    home(false);
    toast("已记住你的偏好。");
  } catch (e) {
    error(e);
  }
}
function givePrefs() {
  return choices(
    ["少花积分", "尽早送达", "按时送达"].map((v) => [v, v]),
    form.pref,
    "setPref",
  );
}
function setPref(v) {
  changeForm("pref", v);
}
function setMode(v) {
  if (v === "model" && !S.model)
    return toast("本机未配置模型服务，当前可用本地版。", true);
  changeForm("mode", v);
}
function home(read = true) {
  if (read) initForm();
  let o = S.order;
  if (active(o)) {
    target.innerHTML = `<div class="fd-core fd-hero"><div><section class="fd-card fd-form"><div class="fd-line">${chip("进行中 · " + S.status[o.state])}${chip("小满 / 需求方", "amber")}</div><h1>${esc(o.task.item)}</h1>${ticket(o)}<p class="fd-desc">先完成这笔互助，再发下一单。当前订单持续保存在本机。</p><div class="fd-actions">${link("回到订单 →", "room", "primary")}</div></section>${menuCards()}</div>${art()}</div>`;
    return;
  }
  let head = `<div class="fd-line">${chip("武汉大学 · 文理学部")}<small id="draftStatus">${S.draft ? "已恢复本机草稿" : "仅用虚拟积分"}</small></div>`;
  if (compact() && stage === "intro") target.innerHTML = phoneCompose();
  else
    target.innerHTML = `<div class="fd-core"><div class="fd-hero"><div><section class="fd-card fd-form" id="formArea">${head}
 ${
   stage === "intro"
     ? `<h1>今天，谁顺路帮我带饭？</h1>
 <p class="fd-desc">${esc(speak(S.prefs.style))}告诉我吃什么、从哪儿取、送到哪里。</p>
 <textarea id="brief" maxlength="160" aria-label="一句话互助需求" placeholder="例：从桂园食堂带一份热干面到梅园宿舍区，12:20 前到，最多 6 积分。">${esc(form.brief)}</textarea>
 <div class="fd-row">${["桂园热干面", "梅园豆浆", "湖滨炒饭"].map((t, i) => btn(t, "sample(" + i + ")", "sm")).join("")}</div>
 <div class="fd-sep"></div><div class="fd-btw"><h3>你更看重什么？</h3><small>小满的助手 · ${S.prefs.style}</small></div>
 ${givePrefs()}${S.suggestion ? '<div class="fd-prompt">最近完成的三笔都选择了“' + esc(S.suggestion) + "”。 " + btn("以后默认这样选", "applyPref()", "sm") + "</div>" : ""}<h3>让助手怎样协商？</h3>${choices(
   [
     ["model", "可选模型"],
     ["local", "本地规则"],
   ],
   form.mode,
   "setMode",
 )}
 <div class="fd-prompt">${form.mode === "model" ? "整理时，将这句虚构需求发给模型服务。你确认后才会邀请同学、协商条件。" : "完全在本机按规则提出方案，不调用外部服务。"} 不要输入个人信息。</div>
 <div class="fd-btw"><small>${form.mode === "model" ? esc(S.model) : "本机运算 · 无外部请求"}</small>${btn("整理任务卡 →", "parseTask()", "primary lg", "parseBtn")}</div>`
     : editHTML()
 }
 </section>${stage === "intro" ? menuCards() : ""}</div>${stage === "intro" ? art() : `<aside><div class="fd-card"><div class="fd-btw"><h2>取餐路线</h2>${chip("步行估算")}</div><p class="fd-desc" id="walkText">正在计算…</p><div id="editMap"></div><div class="fd-prompt" id="previewRoute"></div><small>示意路网，不读取实时定位。额外用时包含取餐 2 分钟、交接 1 分钟。</small></div><div class="fd-card"><h3>这一单怎样保护你？</h3><p class="fd-desc">用起接积分和空闲时间先筛选。每轮最多邀请三位同学。双方确认最终条件后才出发，确认收餐后才放款。</p>${link("核对隐私设置", "privacy", "sm")}</div></aside>`}</div></div>`;
  $("formArea").addEventListener("input", (e) => {
    if (e.target.type === "checkbox") return;
    storeForm();
    if (stage === "edit") {
      for (let el of $("formArea").querySelectorAll("input[type=checkbox]"))
        el.checked = false;
      drawPreview();
    }
  });
  if (stage === "edit") {
    optimizeEdit();
    drawPreview();
  }
}
function art() {
  return '<aside><button class="fd-poster" onclick="poster()" aria-label="放大饭搭宣传图"><img src="/assets/poster.svg" alt="谁顺路，帮我带个饭？饭搭宣传图，AI 生成"></button></aside>';
}
function speak(s) {
  return (
    {
      温柔: "慢慢说，我来替你问。",
      活泼: "今天的带饭搭子，交给我来找！",
      利落: "一句话发起互助。",
    }[s] || "我帮你问。"
  );
}
function editHTML() {
  return `<div class="fd-btw"><h2>核对任务卡</h2>${btn("← 改原句", "editBack()", "plain sm")}</div>
 <p class="fd-desc">${esc(form.origin)} · ${esc(form.pref)} · ${form.mode === "model" ? "模型协商" : "规则协商"}</p>
 ${fld("餐品与口味", "item", form.item, "text", 'maxlength="35"')}
 <div class="fd-fields">${sel("取餐地点", "pickup", spotsList(), form.pickup)}${sel("公共交接点", "dest", spotsList(), form.dest)}</div>
 <div class="fd-fields triple">${fld("模拟出发时间", "now", form.now, "time")}${fld("希望送达", "target", form.target, "time")}${fld("最晚送达", "deadline", form.deadline, "time")}
 ${fld("理想积分", "ideal", form.ideal, "number", "min=1 max=50")}${fld("预算上限", "points", form.points, "number", "min=1 max=50")}${sel(
   "最多回谈",
   "rounds",
   [
     [1, "1 轮"],
     [2, "2 轮"],
     [3, "3 轮"],
   ],
   form.rounds,
 )}</div>
 <div class="fd-btw">${sel(
   "双方未确认时自动退回",
   "timeout",
   [
     [900, "15 分钟"],
     [1800, "30 分钟"],
     [60, "1 分钟"],
     [30, "30 秒 · 本地快测"],
   ],
   form.timeout,
 )}<small>按实际等待时间计时</small></div>
 <div class="fd-sep"></div><h3>这次授权</h3>
 ${check("placeOK", "同意向本轮受邀者透露取餐与公共交接地点。")}${check("meetOK", "允许助手协商见面条件，最终见面仍由本人确认。")}${check("payOK", "同意冻结本单预算上限。收餐后按成交积分放款，差额退回。")}
 <div class="fd-btw"><small id="cap"></small>${btn("本人授权并发起互助", "publishTask()", "primary", "pubBtn")}</div>`;
}
function editBack() {
  storeForm();
  stage = "intro";
  home(false);
  storeForm();
}
let routeNum = 0;
function payload() {
  const t = { ...form };
  for (let k of ["now", "target", "deadline"]) t[k] = mins(t[k]);
  for (let k of ["points", "ideal", "rounds", "timeout"]) t[k] = +t[k];
  return t;
}
async function drawPreview() {
  let n = ++routeNum,
    t = payload();
  $("cap").textContent = "将冻结 " + t.points + " 积分 · 余额 " + S.available;
  try {
    let path = await api("/api/route", { start: t.pickup, end: t.dest });
    if (n !== routeNum || !$("editMap")) return;
    $("walkText").textContent =
      spotName(t.pickup) +
      " → " +
      spotName(t.dest) +
      "　约 " +
      path.minutes +
      " 分钟";
    WhuMap.draw($("editMap"), {
      path: path.path,
      pickup: t.pickup,
      dest: t.dest,
    });
    let a = await api("/api/map/rank", { task: t });
    if (n === routeNum && $("previewRoute"))
      $("previewRoute").textContent =
        "初步符合时间和路线的有 " +
        a.eligible.length +
        " 人。发单时再按授权和打扰频率核对。";
  } catch (e) {
    if ($("previewRoute"))
      $("previewRoute").textContent = "请核对起止地点、时间与积分。";
  }
}
function localParse(text) {
  let t = text
    .replaceAll("：", ":")
    .replace(/([一二三四五六七八九十两])(?=积分)/g, (x) =>
      String(x === "两" ? 2 : "零一二三四五六七八九十".indexOf(x)),
    );
  let ns = spotsList()
    .map(([k, v]) => [k, t.indexOf(v)])
    .filter((x) => x[1] >= 0)
    .sort((a, b) => a[1] - b[1]);
  let m = t.match(
      /(下午|晚上|傍晚|中午|今晚)?\s*(\d{1,2})(?:[:点时])(\d{1,2}|半)?/,
    ),
    h = m ? +m[2] : 0;
  if (m?.[1] && m[1] !== "中午" && h < 12) h += 12;
  let fee = t.match(/(\d+)\s*(?:个)?积分/),
    w = m ? pad(h) + ":" + pad(m[3] === "半" ? 30 : +(m[3] || 0)) : "";
  let item =
    (t.match(
      /(?:[帮给]我)?(?:带|取|捎|买)(?:一份|一杯|一碗)?([^，,。！？]+?)(?=到|送至|拿去|[，,。！？]|$)/,
    ) || [])[1] || "";
  return {
    pickup: ns[0]?.[0] || "",
    dest: ns[1]?.[0] || "",
    item,
    points: fee ? +fee[1] : "",
    when: w,
  };
}
async function parseTask() {
  const click = ++recentParse;
  storeForm();
  let brief = form.brief.trim();
  if (
    !brief ||
    /[\d -]{9,}|@|身份证|电话|手机号|微信|宿舍号|课表|寝室|https?:/i.test(brief)
  )
    return toast("只使用虚构餐品与校内公共地点，请去掉私人信息。", true);
  let result = localParse(brief),
    origin = "本地提取，请核对";
  let b = $("parseBtn");
  b.disabled = true;
  b.textContent = "正在整理…";
  if (form.mode === "model") {
    try {
      let v = await api("/api/parse", { brief });
      for (let k in result) if (v[k] !== "" && v[k] != null) result[k] = v[k];
      origin = "模型提取";
    } catch {
      origin = "模型暂不可用，已按本地规则整理";
      form.mode = "local";
    }
  }
  if (!document.contains(b) || click !== recentParse) return;
  if (brief !== $("brief").value.trim()) {
    b.disabled = false;
    b.textContent = "整理任务卡 →";
    return toast("原句有更新，请重新整理。");
  }
  let deadline = mins(result.when) ?? 740;
  Object.assign(form, {
    origin,
    item: result.item,
    pickup: result.pickup || "cafeteria",
    dest: result.dest || "residence",
    deadline: tm(deadline),
    target: tm(Math.max(0, deadline - 15)),
    now: tm(Math.max(0, deadline - 40)),
    points: result.points || "",
    ideal: result.points ? Math.max(1, result.points - 2) : "",
  });
  if (!result.pickup || !result.dest || !result.when)
    form.origin += "，缺失的时间或地点用了示例值";
  stage = "edit";
  home(false);
  storeForm();
  window.scrollTo(0, 0);
}
async function publishTask() {
  storeForm();
  if (posting) return;
  let t = payload();
  if (!t.item.trim() || !t.ideal || t.ideal > t.points || t.points > 50)
    return toast("餐品必填，积分应满足 1 ≤ 理想值 ≤ 上限 ≤ 50。", true);
  if (
    t.now == null ||
    t.deadline == null ||
    t.target == null ||
    t.now >= t.deadline ||
    t.target < t.now ||
    t.target > t.deadline
  )
    return toast("请按出发、期望、最晚的先后顺序设置时间。", true);
  for (let k of ["meetOK", "payOK", "placeOK"])
    if (!(t[k] = $(k).checked)) return toast("请核对并逐项勾选授权。", true);
  posting = true;
  $("pubBtn").disabled = true;
  clearTimeout(draftTimer);
  try {
    t.request = Date.now().toString(36) + Math.random().toString(36).slice(2);
    delete t.brief;
    S = await api("/api/publish", t);
    try {
      localStorage.removeItem(draftKey);
    } catch {}
    cachedDraft = null;
    form = null;
    go("room");
  } catch (e) {
    error(e);
    if ($("pubBtn")) $("pubBtn").disabled = false;
  } finally {
    posting = false;
  }
}

const roleLabel = (v) => nameOf(v) || "饭搭";
function ticket(o) {
  let t = o.task;
  return `<div class="fd-route"><strong>${esc(t.fromName)} → ${esc(t.toName)}</strong><br><small>模拟 ${tm(t.now)} 出发　·　最晚 ${tm(t.deadline)} 交接</small></div>${stats(
    [
      ["期望送达", tm(t.target)],
      ["理想积分", t.ideal],
      ["预算上限", t.points],
    ],
  )}`;
}
function activePeer(o) {
  return S.pair?.joined && S.pair.oid === o.id ? S.pair.actor : null;
}
function drawFocus(i) {
  let o = S.order;
  if (!o) return;
  let p = o.pool.find((x) => x.id === i) || o.pool[0];
  if (!p || !$("liveMap")) return;
  roomFocus = p.id;
  WhuMap.draw($("liveMap"), {
    start: p.start,
    end: p.end,
    path: p.path,
    basePath: p.basePath,
    pickup: o.task.pickup,
    dest: o.task.dest,
  });
  $("mapLabel").textContent =
    p.name + " · " + spotName(p.start) + " → " + spotName(p.end);
  $("mapDesc").textContent = p.reason;
  $("mapStats").innerHTML = stats([
    ["原本行程", p.base + " 分钟"],
    ["增加用时", "+" + p.detour + " 分钟"],
    ["最早交接", tm(p.eta)],
  ]);
  for (let n of document.querySelectorAll("[data-map-id]"))
    n.classList.toggle("primary", n.dataset.mapId === p.id);
}
function routeBox(o) {
  return o.pool.length
    ? `<section class="fd-card"><div class="fd-btw"><h2>谁更顺路？</h2>${chip("武大 · 估算")}</div><p class="fd-desc" id="mapLabel"></p>
 <div class="fd-row">${o.pool.map((p) => `<button class="fd-btn sm" data-map-id="${p.id}" onclick="drawFocus('${p.id}')">${p.name}</button>`).join("")}</div>
 <div id="liveMap" style="margin-top:10px"></div><div id="mapStats"></div><p id="mapDesc" class="fd-desc"></p><small>模拟行程，非实时定位。耗时包含取餐和交接。</small></section>`
    : "";
}
const stages = ["发起", "协商", "确认", "交接", "互评"];
const idx = {
  talk: 1,
  options: 1,
  review: 2,
  delivery: 3,
  receipt: 3,
  rate: 4,
  done: 4,
};
function progress(o) {
  return `<div class="fd-steps">${stages.map((x, i) => `<span class="${idx[o.state] >= i ? "cur" : ""}"><b>${idx[o.state] > i || o.state === "done" ? "✓" : i + 1}</b>${x}</span>`).join("")}</div>`;
}
const eventLabels = {
  PUBLISH: "授权发单",
  INVITE: "邀请",
  OFFER: "独立报价",
  COUNTER: "回谈",
  INTENT: "答复",
  SHORTLIST: "比较方案",
  PROPOSED: "本人提议",
  LOCK: "本人确认",
  DROPOFF: "确认送达",
  DECLINE: "未接受",
  SETTLED: "放款",
  REVIEW: "评价",
  CANCEL: "退款",
  DISPUTE: "争议",
  RECEIPT: "收餐",
  RULING: "人工复核",
};
function chat(o, full = false) {
  const list = o.messages.filter(
    (m) => m.data.say && (!guest || [m.from, m.to].includes(S.actor)),
  );
  return `<div class="fd-chat">${
    list
      .map((m) => {
        const t = m.data;
        let sender = nameOf(m.from);
        let pov = m.from === S.actor;
        return `<div class="${pov ? "mine" : ""}"><span class="fd-medal" data-i="${(Number(m.from.slice(-2)) || 0) % 3}">${sender.slice(-2)}</span>
  <div><small>${esc(sender)} → ${esc(nameOf(m.to))}　·　${m.round ? "第 " + m.round + " 轮 " : ""}${eventLabels[m.type] || ""}</small>
  <p>${esc(t.say)}${t.points && t.when ? "<b>" + esc(t.when) + "　 /　" + t.points + " 积分</b>" : ""}</p>
  <small>${m.time}　${esc(m.source.startsWith("model:") ? "模型服务" : m.source)}</small></div></div>`;
      })
      .join("") || "<small>等待助手回复…</small>"
  }</div>`;
}
function messages(o) {
  return `<section class="fd-card" id="feed"><div class="fd-btw"><h2>助手对话</h2>${btn("消息记录 " + o.messages.length, "wire()", "sm")}</div>${chat(o)}</section>`;
}
function wire() {
  let o = S.order;
  modal(
    "FD-A2A 3.0 · 本单记录",
    `<p class="fd-desc">${o.messages.length} 条本单记录，最新消息在前。${guest ? "仅显示分配给这个角色的消息。" : "消息中的 source 表示模型服务、规则或本人动作。"}</p>${btn("导出 JSON", "download(S.order.messages,S.order.id)", "primary sm")}<pre>${esc(
      [...o.messages]
        .reverse()
        .map((x) => JSON.stringify(x, null, 2))
        .join("\n"),
    )}</pre>`,
  );
}
function candidates(o) {
  let pool = [...o.pool].sort(
    (a, b) => (b.id === o.chosen) - (a.id === o.chosen),
  );
  if (!pool.length)
    return '<p class="fd-prompt warm">本轮没有符合要求的同学，撤回后可修改条件再试。</p>';
  return pool
    .map((p) => {
      let v = o.offers[p.id],
        gone = o.rejected.includes(p.id),
        connected = activePeer(o) === p.id;
      let lead = p.id === o.chosen;
      return `<div class="fd-friend"><div class="fd-btw"><div class="fd-row"><span class="fd-medal" data-i="${Number(p.id.slice(-2)) % 3}">${p.name}</span><div><b>${v ? esc(v.when) + " 到　" + v.points + " 积分" : "最早 " + tm(p.eta) + " 到"}</b>
  <div><small>额外 ${p.detour} 分钟　·　${p.score} 匹配分</small></div></div></div>
  ${gone ? chip("已婉拒") : connected ? chip("手机操作", "amber") : lead ? chip("助手推荐", "amber") : chip(p.style)}</div>
  ${v ? '<p class="fd-desc">' + esc(v.say) + "</p>" : ""}
  ${
    gone
      ? ""
      : `<div class="fd-actions">${!guest ? btn("查看路线", "showPersonRoute('" + p.id + "')", "plain sm") : ""}
   ${!guest && !mobileOwner && !connected ? btn("扫码接单", "pairing('" + p.id + "')", "sm") : ""}
   ${o.state !== "options" ? "" : mobileOwner ? (connected ? chip("对方已连接") : "<small>等接单人确认</small>") : connected && !guest ? "<small>等手机本人确认</small>" : btn(guest ? "核对并接单" : "切换到" + p.name + "本人", "reviewOffer('" + p.id + "')", lead || guest ? "primary sm" : "sm")}
  </div>`
  }</div>`;
    })
    .join("");
}
const actB = (label, kind, pid = "P00", cls = "primary") =>
  btn(label, "act('" + kind + "','" + pid + "')", cls);
function conversations() {
  let o = S.order;
  modal(
    "助手协商原文",
    `<div class="fd-prompt">${esc(o.task.item)} · ${esc(o.task.fromName)} → ${esc(o.task.toName)}</div>` +
      chat({
        ...o,
        messages: o.messages.filter((m) =>
          ["OFFER", "SHORTLIST", "COUNTER", "INTENT"].includes(m.type),
        ),
      }),
  );
}
function scorecard(o) {
  let m = o.messages,
    model = m.filter((x) => x.source.startsWith("model:")).length,
    answered = m.filter((x) => x.type === "OFFER").length,
    counter = m.filter((x) => x.type === "COUNTER").length;
  const receipt = m.find((x) => x.type === "SETTLED");
  const n = m.filter(
    (x) => x.source.includes("规则") || x.source.includes("校验"),
  ).length;
  return `<div class="fd-prompt"><div class="fd-btw"><b>${o.state === "done" ? "这单助手做了什么" : "协商进度"}</b>${answered ? btn("看协商过程", "conversations()", "sm") : ""}</div>
 <div class="fd-small">${answered} 份报价　·　${counter} 次回谈　·　${model} 条模型回复${n ? "　·　" + n + " 条规则回复" : ""}</div>
 ${receipt ? "已按约放款，退回差额 " + (o.task.points - o.deal.points) + " 积分。" : ""}</div>`;
}
function statusCard(o) {
  const t = o.task,
    d = o.deal,
    peer = o.chosen,
    phone = activePeer(o) === peer && peer,
    mayAct = guest || (!mobileOwner && !phone);
  let h = guest
    ? `<div class="fd-prompt"><b>${esc(t.fromName)} → ${esc(t.toName)}</b><br>最晚 ${tm(t.deadline)}，最多 ${t.points} 积分。</div>`
    : "";
  if (["options", "talk"].includes(o.state)) {
    let n = o.messages.filter(
      (x) => x.batch === o.batch && x.type === "OFFER",
    ).length;
    h += `<div class="fd-btw"><h2>${o.state === "talk" ? "助手正在协商" : guest ? "有人邀请你顺路带饭" : "请接单方本人核对"}</h2>${chip("第 " + o.batch + " 批")}</div>`;
    if (o.state === "talk")
      h += `<div class="fd-prompt"><span class="fd-spin"></span>已收到 ${n} 份意向。${guest ? "请等候回谈完成。" : "最多回谈 " + t.rounds + " 轮，条件一致即可提前结束。"}<br><small>刷新可继续，收餐之前不放款。</small></div>`;
    if (!guest && o.state === "options")
      h += `<p class="fd-desc">${o.count} 人通过筛选，已邀请 ${o.pool.length} 人。意向需要本人核对。${mobileOwner ? "接单人从电脑邀请页扫码或直接在电脑上确认。" : "可扫码交给另一部设备，或切换角色演示。"}</p>`;
    if (o.issue) h += '<div class="fd-prompt warm">' + esc(o.issue) + "</div>";
    h += scorecard(o) + candidates(o);
    if (!guest)
      h += `<div class="fd-actions">${btn("撤回并退回积分", "confirmAction('cancel')", "plain sm")}${o.state === "talk" ? actB("转本人协商", "manual", "P00", "sm") : !o.rejected.length && o.pool.length ? actB("再谈一轮", "retry", "P00", "sm") : ""}</div>`;
  } else if (o.state === "closed")
    h =
      '<h2>本次邀请已结束</h2><p class="fd-desc">其他同学已接单，或你已拒绝。无需继续操作。</p>';
  else if (o.state === "cancelled" || o.state === "expired")
    h = `<h2>${S.status[o.state]}</h2><p class="fd-desc">冻结的 ${t.points} 积分已退回小满。</p>${guest ? "" : link("再发一单", "home", "primary")}`;
  else if (d) {
    h = `<div class="fd-btw"><h2>小满 × ${esc(nameOf(peer))}</h2>${chip(S.status[o.state], "amber")}</div><div class="fd-prompt"><b>${esc(d.place)}　·　${d.when} 前　·　${d.points} 积分</b></div>`;
    switch (o.state) {
      case "review":
        h += guest
          ? "<p>你已提交意向。等小满确认后再出发。</p>"
          : `<p>${esc(nameOf(peer))}本人已核对以上条件。小满，请确认预算、时间和公开见面地点。</p><div class="fd-actions">${actB("不接受，换人", "reject", "P00", "")}${btn("小满本人确认见面与积分", "confirmAction('lock')", "primary")}</div>`;
        break;
      case "delivery":
        h += `<p>双方条件已锁定。${mayAct ? "请接单人确认已经交付。" : "等待接单方确认送达。"}</p><div class="fd-actions">${mayAct ? actB(nameOf(peer) + "本人已送达", "deliver", peer) : ""}</div>`;
        break;
      case "receipt":
        h += guest
          ? "<p>送达已记录，等待小满本人确认收餐。</p>"
          : `<p>请核对餐品。确认后放款 ${d.points} 分，退回差额 ${t.points - d.points} 分。</p><div class="fd-actions">${btn("还没收到", "toast('未放款，积分仍处于冻结状态。')")}${btn("本人确认收餐并放款", "confirmAction('pay')", "primary")}</div>`;
        break;
      case "dispute":
        h +=
          "<p>积分仍冻结，双方都无法直接结算。由本机模拟裁判查看记录后决定。</p>" +
          (guest || mobileOwner
            ? ""
            : `<div class="fd-actions">${btn("裁定退回", "confirmAction('resolve_refund')")}${btn("裁定按约放款", "confirmAction('resolve_pay')", "primary")}</div>`);
        break;
      case "rate":
      case "done":
        h +=
          scorecard(o) +
          stats([
            ["授权冻结", t.points + " 分"],
            ["实际放款", d.points + " 分"],
            ["差额已退", t.points - d.points + " 分"],
          ]);
        h +=
          '<div class="fd-sep"></div>' +
          [buyerID, peer]
            .filter((w) => !guest || w === S.actor || o.state === "done")
            .map((w) => {
              let v = o.ratings[w];
              return `<div class="fd-hist fd-btw"><div><b>${nameOf(w)}的评价</b>${v ? '　<span style="color:#a25c07">' + "★".repeat(v.stars) + "</span><br>" + esc(v.note) : ""}</div>${v ? chip("已评价") : (w === phone || (mobileOwner && w !== buyerID)) && !guest ? chip("等待接单人评价", "amber") : btn("以" + nameOf(w) + "身份评价", "rate('" + w + "')", "sm primary")}</div>`;
            })
            .join("");
        if (o.state === "done" && !guest)
          h += `<div class="fd-actions">${link("再发一单", "home")}${link("查看本单日记 →", "diary", "primary")}</div>`;
        break;
    }
    if (["delivery", "receipt"].includes(o.state))
      h +=
        '<div class="fd-actions">' +
        btn("有争议，转人工", "confirmAction('dispute')", "danger sm") +
        "</div>";
  }
  return `<div class="fd-card">${progress(o)}${h}</div>`;
}
const buyerID = "P00";
function room() {
  let o = S.order,
    prev = $("feed")?.querySelector(".fd-chat");
  let scroll =
    prev && prev.scrollHeight - prev.scrollTop - prev.clientHeight > 35
      ? prev.scrollTop
      : null;
  if (!o) {
    target.innerHTML = guest
      ? `<div class="fd-core fd-slim"><section class="fd-card"><h2>你好，${S.name}。</h2><p class="fd-desc">${S.pair?.oid ? "本单尚未邀请到你。请等候下一批或请电脑端重新选人扫码。" : "当前等待小满发单。预设条件符合时，这里会自动收到邀请。"}</p>${S.pair?.oid ? "" : planForm(S.profile)}</section></div>`
      : `<div class="fd-core fd-slim"><section class="fd-card fd-btw"><h2>还没有互助单</h2>${link("去发一单", "home", "primary")}</section>${histBox()}</div>`;
    if (!guest) fillHistory();
    return;
  }
  let t = o.task;
  target.innerHTML = `<div class="fd-core"><div class="fd-where"><div><small>${esc(o.id)}　 /　 ${guest ? "接单方 · " + S.name : esc(t.pref) + "　/　" + esc(t.mode === "model" ? "模型服务" : "本地规则")}</small><br><b>${esc(t.item)}</b>　<em>${esc(S.status[o.state] || "邀请结束")}</em></div>
 <div class="fd-row">${["talk", "options", "review"].includes(o.state) ? `<small>未确认退回倒计时　<b id="left" style="font-size:16px;color:#ffce70">${countDown(o, S.time)}</b></small>` : ""}${!guest && !mobileOwner && active(o) ? btn("邀请手机", "pairing()", "sm") : ""}</div></div>
 <div class="fd-grid"><div>${statusCard(o)}${messages(o)}</div>
 <aside><div class="fd-card"><div class="fd-btw"><h2>原始委托</h2>${chip(active(o) && o.state !== "rate" ? "已冻结 " + t.points + " 积分" : "已处理")}</div>${ticket(o)}<p class="fd-desc">${guest ? "手机只可操作分配到的虚拟角色。" : "小满 · " + t.style + "的助手　 /　 " + o.asked.length + " 位已受邀"}</p></div>
 ${routeBox(o)}${guest ? "" : histBox()}</aside></div></div>`;
  if (o.pool.length)
    drawFocus(
      o.pool.some((p) => p.id === roomFocus)
        ? roomFocus
        : o.chosen || o.pool[0].id,
    );
  let live = $("feed").querySelector(".fd-chat");
  live.scrollTop = scroll === null ? live.scrollHeight : scroll;
  if (!guest) fillHistory();
}
function confirmAction(kind) {
  let o = S.order;
  const t = {
    lock: "同意与" + nameOf(o.chosen) + "按约见面？",
    pay: "确认已收到餐品并放款？",
    cancel: "撤回并退回全部冻结积分？",
    dispute: "暂停结算并发起争议？",
    resolve_pay: "模拟裁判已复核，按约放款？",
    resolve_refund: "模拟裁判已复核，全部退款？",
  };
  modal(
    t[kind],
    `<div class="fd-prompt">${esc(o.task.item)}　 /　 ${esc(o.task.toName)}　 /　 ${o.deal?.when || tm(o.task.deadline)}　 /　 ${o.deal?.points ?? o.task.points} 积分</div><p class="fd-desc">${kind === "dispute" ? "积分将继续冻结，等待模拟裁判处理。" : "仅虚拟积分，按本人确认的条件处理。"}</p><div class="fd-actions">${btn("返回", "closeM()")}${actB("确认操作", kind, S.actor)}</div>`,
  );
}
function reviewOffer(pid) {
  const o = S.order,
    p = o.pool.find((x) => x.id === pid),
    v = o.offers[pid],
    t = o.task,
    key = "fanda.oss.confirm." + o.id + "." + o.batch + pid;
  const cached = loadLS(key);
  modal(
    "接单方 · " + nameOf(pid) + "本人",
    `<div class="fd-prompt">${esc(t.item)}　 /　 ${esc(t.fromName)} → ${esc(t.toName)}</div>
 <p class="fd-desc">你最早 ${tm(p.eta)} 可以交接，最晚 ${tm(p.latest)}。接受 ${p.minPoints}–${t.points} 积分，超出范围的提议不能发送。</p>
 <div class="fd-fields">${fld("约定交接时间", "offerAt", cached?.at || v?.when || tm(p.eta), "time")}${fld("希望获得的积分", "offerAmt", cached?.amt ?? v?.points ?? t.points, "number", "min=1 max=50")}</div>
 ${check("ownerOK", "我本人愿意接单，确认以上时间、积分和公共交接地点。")}
 <div class="fd-actions">${actB("这单不方便", "pass", pid, "")}${btn("本人提交提议", "sendOffer('" + pid + "')", "primary")}</div>`,
  );
  const store = () => {
    saveLS(key, { at: $("offerAt").value, amt: $("offerAmt").value });
    $("ownerOK").checked = false;
  };
  $("offerAt").oninput = store;
  $("offerAmt").oninput = store;
}
function sendOffer(pid) {
  if (!$("ownerOK").checked)
    return error(new Error("请先核对见面条件和积分并勾选。"));
  act("propose", pid, {
    at: mins($("offerAt").value),
    points: +$("offerAmt").value,
  });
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
async function act(action, actor = "P00", extra = {}) {
  if (posting) return;
  posting = true;
  try {
    let o = S.order;
    let z = await api("/api/action", {
      oid: o.id,
      rev: o.rev,
      action,
      actor,
      confirm: true,
      ...extra,
    });
    closeM();
    S = z;
    roomFocus = null;
    header();
    room();
    window.scrollTo(0, 0);
  } catch (e) {
    error(e);
  } finally {
    posting = false;
  }
}
function histBox() {
  return `<section class="fd-card"><div class="fd-btw"><h2>本机记录</h2></div><div id="history"></div></section>`;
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
let oldOrder;
async function detailsOf(id) {
  try {
    let o = (oldOrder = await api("/api/detail", { oid: id }));
    modal(
      "订单回看 · " + o.task.item,
      ticket(o) +
        chat(o) +
        `<div class="fd-actions">${btn("导出消息", "download(oldOrder.messages,oldOrder.id)")}</div>`,
    );
  } catch (e) {
    error(e);
  }
}

init();
