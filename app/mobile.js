"use strict";
const mobileOwner = location.pathname === "/mobile";
const phoneMedia = window.matchMedia("(max-width: 760px)");
const compact = () => mobileOwner || phoneMedia.matches;
const glyphs = {
  home: "M3 10 12 3 21 10V20H15V14H9V20H3Z",
  room: "M7 5H5V21H19V5H17 M9 3H15V7H9Z M8 11H16 M8 15H13",
  map: "M3 5 9 3 15 5 21 3V19L15 21 9 19 3 21Z M9 3V19 M15 5V21",
  escrow:
    "M20 7H5A2 2 0 0 1 5 3H17V7 M3 5V19A2 2 0 0 0 5 21H20V7 M21 12H15V16H21Z",
  personality: "M16 7A4 4 0 1 1 8 7A4 4 0 0 1 16 7 M4 21V19A8 6 0 0 1 20 19V21",
  privacy: "M12 2 4 5V11Q4 18 12 22Q20 18 20 11V5Z M8 11L11 14 16 9",
  diary: "M4 3H19V21H4Z M8 3V21 M11 8H16 M11 12H15",
  credit: "M12 2 15 8 22 9 17 14 18 21 12 18 6 21 7 14 2 9 9 8Z",
  phone: "M6 2 H18 V22 H6 Z M11 18H13",
};
function glyph(k) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${glyphs[k === "dispatch" ? "map" : k]}"/></svg>`;
}
function mobileNav() {
  let nav = $("dock");
  nav.hidden = guest;
  if (guest) return;
  nav.innerHTML = [
    ["home", "带饭"],
    ["room", "订单"],
    mobileOwner ? ["map", "路线"] : ["dispatch", "匹配"],
    ["escrow", "积分"],
    ["personality", "我的"],
  ]
    .map(([k, s]) => {
      const now =
        page === k ||
        (k === "personality" && ["privacy", "credit", "diary"].includes(page));
      return `<a href="#${k}" ${now ? 'aria-current="page"' : ""}>${glyph(k)}<span>${s}</span>${k === "room" && active(S.order) ? "<i></i>" : ""}</a>`;
    })
    .join("");
}
function mobileHeader() {
  document.body.classList.toggle("is-phone", compact());
  document.body.classList.toggle("is-peer", guest);
  document.body.dataset.tab = page;
  mobileNav();
  if (!compact()) return false;
  const who = guest
    ? "接单人 · " + S.name
    : mobileOwner
      ? "小满 · 发单端"
      : "校园互助";
  $("top").innerHTML =
    `<div class="m-head"><a href="${guest ? "#peer" : "#overview"}" class="m-brand" aria-label="饭搭总览"><img src="/logo.svg" width="34" height="34" alt="">饭搭</a>
 <span class="m-who${mobileOwner ? " is-owner" : ""}">${esc(who)}</span>
 ${appearancePicker()}
 <span class="m-credit">${glyph("escrow")} ${S.available} 分</span>
 ${!guest && !mobileOwner ? btn("配对", "chooseDevice()", "sm") : ""}</div>`;
  return true;
}
function chooseDevice() {
  modal(
    "连接另一部设备",
    `<p class="fd-desc">用电脑生成临时二维码，两个角色分别绑定。</p><div class="fd-actions">${btn("发单手机", "phoneDialog()", "primary")}${btn("接单手机", "pairing()")}${link("双端演示", "demo")}</div>`,
  );
}
async function phoneDialog() {
  if (guest || mobileOwner) return;
  try {
    let current = (await api("/api/state")).mobile;
    modal(
      "手机发单",
      `<div class="fd-prompt">${current?.joined ? "发单手机已连接。重新生成将替换原设备。" : "用手机扮演小满，电脑和手机将共用同一个虚拟账户。"}</div>
  <p class="fd-desc">手机和电脑连接同一可信 Wi-Fi。扫码后可发起互助、同意交接与放款、查看本机订单和修改个人偏好。请勿转发二维码。</p>
  <p class="fd-desc">这个码仅用于发单，一次领取、30 分钟有效。接单人请在发单后使用「双端演示」。</p>
  <div class="fd-actions">${current ? btn("解除发单手机", "removePhone()", "danger sm") : ""}${btn("本机预览", "makePhone(false)", "sm")}${btn("生成手机发单码", "makePhone(true)", "primary", "mobileQR")}</div><div id="mobilePairArea"></div>${demoMode() ? "" : `<div class="fd-sep"></div>${link("一部手机和电脑演示全流程 →", "demo", "sm")}`}`,
    );
  } catch (e) {
    error(e);
  }
}
async function makePhone(lan) {
  try {
    const j = await api("/api/mobile/pair", { lan });
    if (!$("mobilePairArea")) return;
    $("mobilePairArea").innerHTML =
      `<div class="fd-sep"></div><div class="qr" id="requestQR"></div>
  <p class="fd-desc" id="ownerNote">${j.lan ? "用手机相机扫码，在浏览器中打开。" : lan ? "未找到可用的局域网地址。可打开本机预览。" : "打开窄屏窗口，在电脑上体验发单端。"}</p>
  <div class="fd-btw">${chip("发单人 · 小满")}<a class="fd-link sm" id="openOwner" target="_blank" rel="noopener" href="${esc(j.local)}">本机打开发单端 ↗</a></div>`;
    if (j.lan) {
      const code = qrcode(0, "M");
      code.addData(j.url);
      code.make();
      $("requestQR").innerHTML = code.createSvgTag({
        cellSize: 6,
        margin: 24,
        scalable: true,
      });
    }
    let a = $("openOwner");
    a.onclick = (e) => {
      e.preventDefault();
      window.open(j.local, "_blank", "popup,width=404,height=844,noopener");
    };
    S.mobile = j;
    header();
  } catch (e) {
    error(e);
  }
}
async function removePhone() {
  try {
    await api("/api/mobile/revoke");
    closeM();
    await render();
    toast("发单手机已断开。");
  } catch (e) {
    error(e);
  }
}
function mobileHero() {
  return `<div class="m-hero"><div><small>武汉大学　·　文理学部</small><h1>顺路，带份饭</h1><p>报个菜名，剩下交给豚豚。</p></div><button type="button" aria-label="查看饭搭宣传图" onclick="poster()"><img alt="" src="/assets/poster.svg"></button></div>`;
}
function mobileLinks(keys) {
  return keys
    .map(
      (k) =>
        `<a href="#${k}" class="${page === k ? "selected" : ""}">${glyph(k)}<span>${esc(titles[k])}</span></a>`,
    )
    .join("");
}
async function beginMobile() {
  let key = new URLSearchParams(location.hash.slice(1)).get("pair");
  if (key) {
    try {
      let j = await api("/api/mobile/join", { key });
      ownerToken = j.token;
      sessionStorage.setItem("fanda.open.mobileToken", ownerToken);
    } finally {
      history.replaceState(null, "", "/mobile");
    }
  }
  if (!ownerToken)
    throw Error("请使用电脑上的“手机发单”生成专属二维码，再用手机相机扫描");
}
phoneMedia.addEventListener("change", () => {
  if (S && !mobileOwner) {
    if (page === "dispatch" || page === "overview") return header();
    if (
      ["demo", "privacy", "room"].includes(page) ||
      (page === "home" && $("brief"))
    ) {
      header();
      return;
    }
    if (["personality", "diary", "escrow", "credit"].includes(page)) {
      header();
      const old = target.querySelector(".fd-tabs,.m-links");
      if (old)
        old.outerHTML = subnav(
          page === "escrow"
            ? ["escrow", "credit"]
            : ["personality", "privacy", "diary", "credit"],
        );
      return;
    }
    if (page === "home" && $("brief")) saveDraft();
    render();
  }
});
