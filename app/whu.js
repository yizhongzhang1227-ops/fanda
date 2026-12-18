/* 饭搭 · 武大文理学部示意图。用自绘符号表示公开地点，时间为虚构演示参数。 */
(() => {
  "use strict";
  const spots = [
      { id: "cafeteria", name: "桂园食堂", kind: "food", x: 125, y: 193 },
      { id: "residence", name: "梅园宿舍区", kind: "dorm", x: 559, y: 398 },
      { id: "gui", name: "桂园宿舍区", kind: "dorm", x: 107, y: 311 },
      { id: "mei", name: "梅园食堂", kind: "food", x: 540, y: 286 },
      { id: "library", name: "图书馆总馆", kind: "study", x: 354, y: 402 },
      { id: "museum", name: "万林艺术博物馆", kind: "study", x: 349, y: 282 },
      { id: "field", name: "九一二操场", kind: "sport", x: 562, y: 169 },
      { id: "gate", name: "正门牌坊", kind: "gate", x: 172, y: 462 },
      { id: "oldlib", name: "老图书馆", kind: "study", x: 382, y: 78 },
      { id: "cherry", name: "樱花大道", kind: "park", x: 328, y: 181 },
      { id: "lake", name: "湖滨食堂", kind: "food", x: 716, y: 83 },
      { id: "hubin", name: "湖滨宿舍区", kind: "dorm", x: 746, y: 202 },
    ],
    edges = [
      ["gui", "cafeteria", 2],
      ["cafeteria", "cherry", 4],
      ["cafeteria", "museum", 5],
      ["gui", "museum", 5],
      ["gate", "gui", 6],
      ["gate", "library", 5],
      ["gui", "library", 6],
      ["museum", "library", 3],
      ["museum", "cherry", 3],
      ["cherry", "oldlib", 3],
      ["cherry", "field", 4],
      ["oldlib", "field", 5],
      ["museum", "mei", 4],
      ["library", "residence", 4],
      ["library", "mei", 5],
      ["mei", "residence", 2],
      ["mei", "field", 3],
      ["field", "lake", 5],
      ["field", "hubin", 6],
      ["hubin", "lake", 2],
      ["mei", "hubin", 6],
      ["residence", "hubin", 7],
    ];
  const by = Object.fromEntries(spots.map((x) => [x.id, x]));
  const name = (id) => by[id]?.name || "未选取";
  const el = (v) =>
    typeof v === "string"
      ? document.getElementById(v) || document.querySelector(v)
      : v;
  const esc = (v) =>
    String(v ?? "").replace(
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
  const hh = (n) =>
    n < 0 || n >= 1440
      ? "次日"
      : String(Math.floor(n / 60)).padStart(2, "0") +
        ":" +
        String(n % 60).padStart(2, "0");
  const mm = (v) => {
    let [h, m] = v.split(":").map(Number);
    return h * 60 + m;
  };
  const green = "#155c44",
    gold = "#ffbf55";
  function tree(x, y, r, c, s) {
    return `<g transform="translate(${x} ${y}) scale(${r})"><ellipse cx="2" cy="6" rx="10" ry="6" fill="#355e4921"/><circle cy="-1" r="10" fill="${c}"/><circle cx="-2" cy="-4" r="7" fill="${s}"/></g>`;
  }
  function grove(x, y, n, seed, pink = false, rad = 35) {
    let out = "",
      h = seed;
    function rand() {
      h = (h * 48271) % 2147483647;
      return h / 2147483647;
    }
    for (let i = 0; i < n; i++) {
      let a = rand() * 6.28,
        r = rand() * rad;
      out += tree(
        (x + Math.cos(a) * r).toFixed(1),
        (y + Math.sin(a) * r * 0.63).toFixed(1),
        (0.45 + rand() * 0.69).toFixed(2),
        pink ? "#e9a6a3" : rand() > 0.55 ? "#8abc8c" : "#96b678",
        pink ? "#ffd1c7" : rand() > 0.4 ? "#b2d49e" : "#acc681",
      );
    }
    return out;
  }
  function mass(x, y, w, h, a = 0, roof = "#e5d4b7") {
    return `<g transform="translate(${x} ${y}) rotate(${a})"><rect x="3" y="5" width="${w}" height="${h}" rx="3" fill="#93aa8750"/><rect y="3" width="${w}" height="${h}" rx="3" fill="#bcaf8f"/><rect width="${w}" height="${h}" rx="3" fill="${roof}" stroke="#b7ab8f" stroke-width=".65"/><path d="M2 1l5 ${h / 2 - 1}h${w - 15}l6 -${h / 2 - 1}M2 ${h - 2}l5 -${h / 2 - 2}M${w - 8} ${h / 2}l6 ${h / 2 - 2}" stroke="#ad9b8366" fill="none" stroke-width=".7"/></g>`;
  }
  function facade(x, y, w, kind) {
    let house = kind === "gate",
      museum = kind === "museum";
    if (museum)
      return `<g transform="translate(${x} ${y})"><path fill="#99a5a5" d="M-35 -20L-33 -4L30 0L36 -19Z"/><path d="M-32 -10L11 -7L34 -12L28 -3H-26Z" fill="#486c76"/><path fill="#f9f9f3" stroke="#c9d5d2" d="M-42 -23L11 -16L38 -29L26 -38L-28 -34Z"/><path d="M-42 -23L-33 -11L11 -8L11 -16Z" fill="#c5d1cc"/><path d="M11 -16L11 -8L36 -18L38 -29Z" fill="#9fb7b8"/></g>`;
    return `<g transform="translate(${x} ${y}) scale(${w / 100})"><ellipse cx="1" cy="1" rx="54" ry="7" fill="#46765733"/><path d="M-46 0h92v-3H-46Z" fill="#ae9c7d"/><path d="M-41 -3v-24h82v24h-9v-14H19v14h-8v-21h-22v21h-8v-14h-13v14Z" fill="#ebddbb" stroke="#b8a482" stroke-width=".8"/>${house ? "" : '<path d="M-31 -16h11v12h-11zM-9 -20H9V-3H-9ZM20 -16h11v12H20Z" fill="#496b61"/>'}<path d="M-50 -37 Q-27 -30 -16 -41H16Q24 -29 50 -37L43 -25H-43Z" fill="#4a8b72" stroke="#2b6c57" stroke-width="1.2"/><path d="M-51 -35Q-33 -28 -10 -32Q28 -29 51 -36L44 -29H-45Z" fill="#236049"/><rect x="-18" y="-36" width="36" height="10" fill="#285642" rx="1"/><path d="M-13 -31h26" stroke="#e8c071" stroke-width="3" stroke-dasharray="4 2"/>${house ? "" : '<rect x="-18" y="-51" width="36" height="12" fill="#e1c793"/><path d="M-25 -50Q-4 -56 -5 -61H5Q4 -56 25 -50L20 -45H-20Z" fill="#386b54"/>'}</g>`;
  }
  function landscape() {
    let out = `<rect width="860" height="530" fill="#e6ecd5"/><g fill="#d3e5c4"><path d="M-5 433Q127 364 295 443L309 530H0Z"/><path d="M-10 0H338L275 92Q194 71 102 147L-10 152Z"/><path d="M604 368Q730 289 884 263V530H583Z"/><path d="M392 186Q437 83 504 49L688 0H224Z"/></g>
 <path d="M562 -10 Q575 27 663 24 Q724 22 746 50Q781 78 777 103Q771 154 860 137V-10Z" fill="#abd7db" stroke="#f6f9dc" stroke-width="5"/>
 <g stroke="#e9f5ec" stroke-width="2" fill="none"><path d="M753 25q6 -4 12 0t12 0m13 27q7 -4 14 0t14 0M806 114q6 -4 12 0t12 0M696 12h14"/></g>
 <path d="M231 217 Q244 193 269 215L285 269Q273 284 257 286Q214 259 231 217Z" fill="#a9d7d9" stroke="#fbf8dc" stroke-width="4"/>
 <g fill="none" stroke="#faf9ed" stroke-linejoin="round"><path d="M-10 151Q48 160 109 183M-10 273L169 289L275 381L302 410M68 -10L54 87L118 190M218 -2L216 125L271 169M7 440L93 383L176 460L258 540M340 407L420 463L607 460Q651 436 705 401T870 385M750 197Q790 214 875 214M761 30Q735 78 721 76M393 74L449 -10" stroke-width="6"/>
 <path d="M-10 505Q93 464 180 497T390 526L641 501L870 525" stroke-width="16"/></g>
 <g fill="none" stroke="#a4c190" stroke-width="1.1" opacity=".7"><path d="M627 401q48 -63 136 -57q58 -10 75 -74M639 416q48 -63 139 -55q61 -13 81 -60M694 431q48 -57 95 -55q51 0 73 -35M718 452q48 -60 102 -54q31 0 48 -24M746 458q48 -48 91 -43q17 0 30 -15M776 475q28 -36 98 -40"/></g>
 <g transform="translate(528 111)"><rect width="66" height="92" rx="32" fill="#d88868" stroke="#f5d6a6" stroke-width="3"/><rect x="3" y="3" width="60" height="86" rx="29" fill="none" stroke="#fcbaa0"/><rect x="9" y="10" width="48" height="72" rx="22" fill="#8fbe87" stroke="#fffde0"/><path d="M11 46h44" stroke="#dff1cb"/><circle cx="33" cy="46" r="9" fill="none" stroke="#dff1cb"/></g>`;
    for (let [x, y, n, s, p, r] of [
      [29, 81, 9, 135, false, 24],
      [49, 273, 12, 54, false, 31],
      [28, 425, 15, 52, false, 59],
      [271, 58, 12, 729, false, 49],
      [513, 46, 13, 87, false, 45],
      [820, 290, 16, 95, false, 53],
      [722, 446, 25, 14, false, 77],
      [367, 168, 8, 366, true, 31],
      [294, 160, 12, 91, true, 36],
      [428, 182, 10, 82, true, 37],
      [603, 338, 10, 97, false, 28],
      [397, 481, 10, 22, false, 31],
      [227, 348, 8, 73, false, 36],
      [466, 265, 7, 66, false, 34],
      [243, 314, 6, 39, false, 18],
    ])
      out += grove(x, y, n, s, p, r);
    for (let [x, y, w, h, d, c] of [
      [63, 115, 54, 19, -11],
      [107, 113, 47, 22, -11],
      [85, 157, 69, 23, -2, "#e4b77f"],
      [42, 213, 42, 16, 4],
      [127, 244, 43, 14, -11],
      [51, 269, 41, 13, -10],
      [41, 290, 43, 14, -10],
      [126, 282, 46, 13, -10],
      [128, 302, 48, 13, -10],
      [51, 368, 53, 15, 7],
      [203, 57, 32, 13, 11],
      [223, 85, 47, 19, -14],
      [242, 419, 43, 18, -16],
      [480, 361, 58, 20, -7],
      [504, 390, 38, 13, -7],
      [579, 369, 44, 17, 4],
      [475, 90, 32, 19, -8],
      [592, 95, 39, 14, -11],
      [570, 239, 43, 22, -8, "#e8bd87"],
      [497, 259, 39, 15, -7, "#edc583"],
      [685, 53, 47, 20, 5, "#efc68b"],
      [699, 159, 60, 15, -3],
      [699, 178, 59, 13, -3],
      [777, 184, 50, 18, -3],
      [722, 255, 52, 15, 6],
      [672, 264, 42, 14, 5],
      [205, 390, 54, 15, -8],
      [285, 435, 30, 13, -7],
      [425, 396, 29, 12, 13],
    ])
      out += mass(x, y, w, h, d, c);

    out += `<g text-anchor="middle" fill="#63856c" font-size="16" font-weight="600"><text x="780" y="402" transform="rotate(-18 780 402)" letter-spacing="6">珞珈山</text><text x="819" y="91" fill="#41777c" letter-spacing="5">东湖</text><text x="450" y="502" fill="#8b906e" letter-spacing="5">八一路</text></g><g transform="translate(29 34)"><circle r="20" fill="#fff" opacity=".85"/><path d="M0 -13L-6 6L0 3L6 6Z" fill="#285d47"/><path d="M0 -13L0 3L6 6Z" fill="#f0b552"/><text x="0" y="16" font-size="10" font-weight="700" text-anchor="middle" fill="#164b35">N</text></g>`;
    return out;
  }
  const base = landscape();
  const bend = {
    "gui:library": [154, 363, 245, 390],
    "museum:gui": [268, 296, 171, 323],
    "cafeteria:museum": [193, 178, 205, 284],
    "gate:library": [223, 466, 307, 454],
    "library:residence": [424, 438, 477, 419],
    "residence:hubin": [682, 362, 679, 256],
    "oldlib:field": [488, 42, 493, 108],
    "lake:hubin": [774, 134, 715, 143],
    "cherry:field": [432, 189, 484, 166],
    "cherry:oldlib": [341, 124, 391, 128],
    "gate:gui": [91, 433, 133, 354],
    "mei:hubin": [653, 309, 659, 213],
    "field:lake": [625, 162, 673, 118],
    "cafeteria:cherry": [207, 190, 232, 161],
    "library:mei": [460, 380, 487, 352],
  };
  function segment(a, b) {
    let p = by[a],
      q = by[b],
      c = bend[a + ":" + b],
      rev = bend[b + ":" + a];
    if (!c && rev) c = [rev[2], rev[3], rev[0], rev[1]];
    return `M${p.x},${p.y} ${c ? "C" + c.join(",") + "," : "L"}${q.x},${q.y}`;
  }
  function path(ids) {
    return ids
      .slice(1)
      .map((i, j) => segment(ids[j], i))
      .join(" ");
  }
  const roads = edges.map(([a, b]) => segment(a, b)).join(" ");
  function walkRoute(a, b) {
    if (!spots.some((x) => x.id === a) || !spots.some((x) => x.id === b))
      return { minutes: 0, path: [] };
    let todo = [{ minutes: 0, path: [a] }],
      seen = new Set();
    while (todo.length) {
      todo.sort(
        (x, y) =>
          x.minutes - y.minutes ||
          (x.path.join("/") < y.path.join("/") ? -1 : 1),
      );
      const item = todo.shift(),
        node = item.path[item.path.length - 1];
      if (node === b) return item;
      if (seen.has(node)) continue;
      seen.add(node);
      for (const [from, to, m] of edges)
        if (from === node || to === node) {
          const next = from === node ? to : from;
          if (!seen.has(next))
            todo.push({
              minutes: item.minutes + m,
              path: item.path.concat(next),
            });
        }
    }
    return { minutes: 0, path: [] };
  }
  function draw(container, config = {}) {
    let elmt = el(container);
    if (!elmt) return;
    let {
      path: ids = [],
      basePath: home = [],
      pickup,
      dest,
      start,
      end,
    } = config;
    if (!Array.isArray(config.path) && pickup && dest)
      ids = walkRoute(pickup, dest).path;
    ids = Array.isArray(ids)
      ? ids.filter((i) => typeof i === "string" && by[i])
      : [];
    home = Array.isArray(home)
      ? home.filter((i) => typeof i === "string" && by[i])
      : [];
    let route = path(ids),
      direct = path(home);
    let title =
      pickup && dest
        ? esc(name(pickup) + "到" + name(dest))
        : "武汉大学文理学部";
    let body = `<svg class="wm-map" viewBox="0 0 860 530" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${title}，示意路线不用于导航"><title>${title}</title>${base}
 <g stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="${roads}" stroke="#c7d2b6" stroke-width="13"/><path d="${roads}" stroke="#fffdf4" stroke-width="10"/>
 ${direct ? `<path d="${direct}" stroke="#797b94" stroke-width="10" stroke-dasharray="5 12"/>` : ""}
 ${route ? `<path d="${route}" stroke="#ffffff" stroke-width="11"/><path d="${route}" stroke="#157a54" stroke-width="7"/>` : ""}
 </g>`;
    for (let [a, b] of ids.slice(0, -1).map((q, j) => [q, ids[j + 1]])) {
      let c = bend[a + ":" + b] || bend[b + ":" + a],
        p = by[a],
        q = by[b];
      let x = c ? (p.x + q.x + 3 * (c[0] + c[2])) / 8 : (p.x + q.x) / 2,
        y = c ? (p.y + q.y + 3 * (c[1] + c[3])) / 8 : (p.y + q.y) / 2;
      body += `<path d="M-6 -7L5 0L-6 7Z" fill="#fffde3" transform="translate(${x} ${y}) rotate(${(Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI})"/>`;
    }
    body +=
      facade(172, 451, 80, "gate") +
      facade(386, 270, 62, "museum") +
      facade(382, 68, 74, "oldlib") +
      facade(312, 392, 72, "library");
    for (let s of spots) {
      let tag =
        s.id === pickup
          ? "取"
          : s.id === dest
            ? "送"
            : s.id === start
              ? "起"
              : s.id === end
                ? "终"
                : "";
      let bg = tag === "取" ? gold : tag === "送" ? green : "#344d54",
        on = ids.includes(s.id);
      let width = s.name.length * 18.5 + 15,
        dLabel = tag ? 23 : 13;
      body += `<g transform="translate(${s.x} ${s.y})" text-anchor="middle" font-family="-apple-system, 'PingFang SC', 'Microsoft Yahei',sans-serif"><title>${s.name}</title>
      ${tag ? `<circle r="21" fill="#fafaf6"/><circle r="18" fill="${bg}"/><text y="6.5" font-weight="800" font-size="19" fill="${tag === "取" ? "#4f350b" : "white"}">${tag}</text>` : `<circle r="7" fill="${on ? "#168354" : "#779080"}" stroke="#fffdf1" stroke-width="3"/>`}
      <rect x="${-width / 2}" y="${dLabel - 1}" width="${width}" height="28" rx="8" fill="${tag ? "#fffdf3" : "#f7f9ed"}" fill-opacity=".96"/>
      <text y="${dLabel + 19}" font-weight="${tag ? "750" : "550"}" font-size="18" fill="${tag ? "#164932" : "#395848"}">${s.name}</text></g>`;
    }
    body += "</svg>";
    elmt.innerHTML = `<div class="wm-atlas">${body}<div class="wm-caption"><span>武汉大学文理学部</span><span>示意图 · 不可导航</span><button class="wm-zoom" type="button" aria-label="放大武汉大学示意图">放大 ↗</button></div></div>`;
    const z = elmt.querySelector(".wm-zoom");
    z.onclick = () => {
      const d = document.createElement("dialog");
      d.className = "wm-expanded";
      d.innerHTML =
        '<div class="wm-caption"><b>武汉大学文理学部</b><span>校内示意图 · 不作导航</span><button class="wm-zoom" type="button">关闭 ×</button></div><div class="wm-viewport">' +
        body +
        '</div><div class="wm-caption">绿色实线为带餐路线，灰色虚线为原行程，窄屏可左右滑动。</div>';
      document.body.append(d);
      d.querySelector("button").onclick = () => d.close();
      d.onclick = (e) => {
        if (e.target === d) d.close();
      };
      d.onclose = () => d.remove();
      d.showModal();
    };
  }

  const store = "fanda.oss.whu.lab.v1";
  function readStore() {
    try {
      return JSON.parse(localStorage.getItem(store) || "null");
    } catch {
      return null;
    }
  }
  function makeSelect(key, val, foods = false, attrs = "") {
    return `<select data-key="${key}" ${attrs}>${spots
      .filter((p) => !foods || p.kind === "food")
      .map(
        (s) =>
          `<option value="${s.id}" ${s.id === val ? "selected" : ""}>${s.name}</option>`,
      )
      .join("")}</select>`;
  }
  function lineForm(task, n = null) {
    let caseNo = n === null ? "" : `第 ${n + 1} 条`;
    return `<label>取餐点${makeSelect("pickup", task.pickup, true, `aria-label="${caseNo}取餐点"`)}</label>
 <label>交接点${makeSelect("dest", task.dest, false, `aria-label="${caseNo}交接点"`)}</label>
 <label>现在<input aria-label="${caseNo}现在" type="time" data-key="now" value="${hh(task.now)}" required></label>
 <label>最晚交接<input aria-label="${caseNo}最晚交接" type="time" data-key="deadline" value="${hh(task.deadline)}" required></label>
 <label>积分上限<input aria-label="${caseNo}积分上限" type="number" min="1" max="50" step="1" data-key="points" value="${Number(task.points) || 5}" required></label>`;
  }
  function readTask(box) {
    let d = {};
    for (let f of box.querySelectorAll("[data-key]")) {
      if (!f.checkValidity()) {
        f.reportValidity();
        throw Error("请补全地点、时间和积分");
      }
      d[f.dataset.key] =
        f.type === "time"
          ? mm(f.value)
          : f.type === "number"
            ? +f.value
            : f.value;
    }
    if (d.pickup === d.dest) throw Error("请选两个不同的地点");
    if (d.deadline <= d.now) throw Error("请将交接截止时间设在出发之后");
    return d;
  }
  function placePath(path) {
    return path.map((id) => name(id)).join(" → ");
  }
  function scoreBar(scores) {
    return [
      ["distance", "路程", 35],
      ["time", "时间", 25],
      ["willing", "意愿", 20],
      ["credit", "信用", 20],
    ]
      .map(
        ([k, label, m]) =>
          `<div><span>${label}</span><strong>${scores[k]}<small> / ${m}</small></strong><i><em style="width:${(scores[k] * 100) / m}%"></em></i></div>`,
      )
      .join("");
  }
  function showRank(area, state) {
    const { eligible: rows, excluded: no, task: t } = state.result;
    let total = rows.length + no.length,
      r = state.round,
      crew = rows.slice(r * 3, r * 3 + 3),
      focus = crew[state.focus] || crew[0];
    let route = state.result.orderPath,
      path = focus?.path || route.path;
    if (state.baseOnly && focus) path = [];
    area.innerHTML = `<div class="wm-grid"><section class="wm-sheet"><div class="wm-spread"><div><h3>${focus ? esc(focus.name) + "的路线" : "任务路线"}</h3><p>${name(t.pickup)} → ${name(t.dest)}　·　示例步行 ${route.minutes} 分钟</p></div>
 ${focus ? `<div class="wm-toggle"><button data-v="join" class="${state.baseOnly ? "" : "wm-sel"}">顺路带餐</button><button data-v="solo" class="${state.baseOnly ? "wm-sel" : ""}">原行程</button></div>` : ""}</div>
 <div data-mount></div>
 <div class="wm-legend"><span><i></i>带餐步行</span><span><i></i>原行程</span><span>重叠路段优先显示带餐路线</span></div>
 ${
   focus
     ? `<div class="wm-metrics"><div>原行程<strong>${focus.base}<small> 分钟</small></strong></div><div>带餐后全程<strong>${focus.total}<small> 分钟</small></strong></div><div>额外用时<strong>+${focus.detour}<small> 分钟</small></strong></div></div>
 <div class="wm-line">${state.baseOnly ? "原行程" : "带餐后"}　${placePath(state.baseOnly ? focus.basePath : focus.path)}</div>
 <p>带餐后需步行 ${focus.walk} 分钟，另计取餐 2 分钟、交接 1 分钟。以最早交接时刻估算。</p>`
     : "<p>本轮没有符合条件的同学。请查看下方筛除原因，再调整时间或积分。</p>"
 }
 </section><section class="wm-sheet"><div class="wm-spread"><h3>${!rows.length ? "无人匹配" : !crew.length ? "本单无人接单" : "第 " + (r + 1) + " 轮 · " + crew.length + " 位候选"}</h3><span class="wm-chip">${total} 人中 ${rows.length} 人合适</span></div>
 <p>仅模拟排序与响应，不向真实同学发消息。</p>
 <div class="wm-candidates">${crew.map((c, i) => `<button data-candidate="${i}" aria-pressed="${i === state.focus}"><span class="wm-who"><b>${esc(c.name[0])}</b><span><strong>${esc(c.name)}</strong><small>最早 ${hh(c.eta)} 交接　·　多用 ${c.detour} 分钟</small></span></span><strong class="wm-points">${c.score.toFixed(1)}<small> 分</small></strong></button>`).join("")}</div>
 ${
   focus
     ? `<div class="wm-score">${scoreBar(focus.scores)}</div><p class="wm-reason">${esc(focus.reason)}</p>
 <div class="wm-roll"><button data-v="decline" ${state.accepted ? "disabled" : ""}>整轮婉拒${rows.length > 3 * r + 3 ? "，问下一批" : ""}</button><button class="wm-go" data-v="accept" ${state.accepted ? "disabled" : ""}>${esc(focus.name)}模拟接单</button></div>`
     : '<div class="wm-empty">候选已经用完。没有重复打扰此前拒绝的同学。</div>'
 }
 <div class="wm-trace">${state.trace.length ? state.trace.map((s) => "<div>" + esc(s) + "</div>").join("") : "点击候选查看为什么推荐，再模拟接单或婉拒。"}</div></section></div>
 <details class="wm-notes"><summary>筛除 ${no.length} 位 · 查看原因与计分方式</summary>
 <p>先检查时段、积分底线、额外用时、接单意愿和交接时限。路程分中，少绕路占 26 分，离取餐点近占 9 分。时间余量最多计 20 分钟，满分 25。意愿、信用各占 20。分数相同优先额外耗时较短的同学，再按编号排序。</p>
 <div class="wm-rejects">${no.map((q) => `<div><b>${esc(q.name)}</b>　${esc(q.reason)}</div>`).join("") || "无"}</div></details>`;
    draw(area.querySelector("[data-mount]"), {
      path,
      basePath: focus?.basePath || [],
      pickup: state.baseOnly && focus ? "" : t.pickup,
      dest: state.baseOnly && focus ? "" : t.dest,
      start: focus?.start,
      end: focus?.end,
    });
    if (state.save) state.save(state);
    const rerender = () => showRank(area, state);
    for (const b of area.querySelectorAll("[data-candidate]"))
      b.onclick = () => {
        state.focus = +b.dataset.candidate;
        state.baseOnly = false;
        rerender();
      };
    for (const b of area.querySelectorAll("[data-v]"))
      b.onclick = () => {
        const action = b.dataset.v;
        if (["decline", "accept"].includes(action) && state.accepted) return;
        if (action === "decline") {
          state.trace.push(
            "第 " +
              (r + 1) +
              " 轮　" +
              crew.map((c) => c.name).join("、") +
              " 全部婉拒",
          );
          state.focus = 0;
          state.baseOnly = false;
          state.round++;
        }
        if (action === "accept") {
          state.accepted = focus.id;
          state.trace.push(
            "第 " +
              (r + 1) +
              " 轮　" +
              focus.name +
              " 模拟接单，本单停止邀请。",
          );
        }
        if (action === "solo" || action === "join")
          state.baseOnly = action === "solo";
        rerender();
      };
  }
  function results(area, t) {
    let all = t.success === t.cases.length;
    area.innerHTML = `<div class="wm-sheet"><div class="wm-spread"><h3>十单模拟结果</h3><button data-export>下载结果 JSON</button></div>
 <div class="wm-metrics"><div>模拟有人接<strong>${t.success}<small> / ${t.cases.length} 单</small></strong></div><div>成功单平均轮数<strong>${t.meanRounds == null ? "—" : t.meanRounds.toFixed(2)}<small> 轮</small></strong></div><div>单轮邀请最多<strong>${t.maxGroup}<small> 人</small></strong></div></div>
 <p class="wm-reason">${!all ? "存在未接单的求助，整组未达标。" : t.passTarget ? "本组模拟达到平均三轮内有人接。" : "平均轮次超过三轮。"} 排序与意愿模拟耗时 ${t.elapsedMs} ms，不含网络及本人回复时间。</p>
 <div class="wm-batchlist">${t.cases.map((s, i) => `<details><summary><b>${String(i + 1).padStart(2, "0")}</b><span>${name(s.task.pickup)} → ${name(s.task.dest)}<small>${hh(s.task.now)} 到 ${hh(s.task.deadline)}　·　${s.task.points} 积分　·　${s.eligible} 位可选</small></span><span>${s.taker ? "第 " + s.count + " 轮 · " + esc(s.taker) : "无人接单"}</span></summary>${s.rounds.map((g, k) => `<p>第 ${k + 1} 轮　${g.map((m) => esc(m.name) + " " + (m.accept ? "愿接" : "婉拒") + "（" + m.draw + " / " + m.willing + "）").join("，")}</p>`).join("") || "<p>没有符合硬性条件的候选。</p>"}</details>`).join("")}</div>
 <p>括号中为抽样值和意愿。每人从 0 至 99 取一个可复现的示例值，低于意愿即模拟愿接。同轮多人愿接时，采用排序最高者。与真实订单相互独立。</p></div>`;
    area.querySelector("[data-export]").onclick = () => {
      const a = document.createElement("a");
      a.download = "饭搭-虚拟求助复测.json";
      a.href = URL.createObjectURL(
        new Blob(
          [JSON.stringify({ type: "模拟意愿，不代表真实履约", ...t }, null, 2)],
          { type: "application/json" },
        ),
      );
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
  }
  async function lab(container, api) {
    const root = el(container);
    if (!root) return;
    const mount = document.createElement("div");
    mount.className = "wm-lab";
    root.replaceChildren(mount);
    let state = {
      round: 0,
      focus: 0,
      result: null,
      trace: [],
      accepted: null,
      baseOnly: false,
    };
    mount.innerHTML = '<div class="wm-sheet">正在准备武汉大学示意路网…</div>';
    try {
      const { examples } = await api("/api/map/spots", {}),
        previous = readStore() || {};
      let single = previous.single || examples[0],
        cases = previous.cases?.length === 10 ? previous.cases : examples;
      let replay = previous.replay;
      function save() {
        try {
          localStorage.setItem(
            store,
            JSON.stringify({ single, cases, page, replay }),
          );
        } catch {}
      }
      function persist(x) {
        replay = {
          trace: x.trace,
          accepted: x.accepted,
          round: x.round,
          focus: x.focus,
          baseOnly: x.baseOnly,
          signature: JSON.stringify([
            x.result.task,
            x.result.eligible.map((y) => [y.id, y.score, y.path]),
          ]),
        };
        save();
      }
      let page = 0,
        seq = 0;
      mount.innerHTML = `<div class="wm-spread wm-title"><div><h2>武汉大学顺路匹配</h2><p>文理学部 12 个地点　·　虚拟同学　·　步行耗时为演示值</p></div><div class="wm-toggle"><button data-tab="0" class="wm-sel">单次试派</button><button data-tab="1">十单复测</button></div></div><div data-stage></div>`;
      const body = mount.querySelector("[data-stage]");
      const show = async (mode) => {
        const current = ++seq;
        page = mode;
        save();
        mount
          .querySelectorAll("[data-tab]")
          .forEach((b) =>
            b.classList.toggle("wm-sel", +b.dataset.tab === page),
          );
        body.innerHTML = page
          ? `<div class="wm-sheet"><div class="wm-spread"><div><h3>按现场题目改写十条求助</h3><p>使用虚构画像按意愿模拟回复。仅演示评分与轮次，不生成订单或扣分。</p></div><button data-reset>恢复示例</button></div>
   <details class="wm-batchform"><summary>编辑十条求助</summary>${cases.map((c, n) => `<div class="wm-fields"><b>${n + 1}</b>${lineForm(c, n)}</div>`).join("")}</details>
   <div class="wm-spread"><small>逐轮最多邀请三位，无人愿接才扩大。</small><button data-run class="wm-go">运行十单测试</button></div><div data-error></div></div><div data-display></div>`
          : `<div class="wm-sheet"><div class="wm-fields">${lineForm(single)}<button data-run class="wm-go">计算顺路人选</button></div><div data-error></div></div><div data-display></div>`;
        const area = body.querySelector("[data-display]"),
          error = body.querySelector("[data-error]"),
          go = body.querySelector("[data-run]");
        if (page)
          body.querySelector("[data-reset]").onclick = () => {
            cases = examples;
            save();
            show(1);
          };
        const read = () => {
          if (page)
            cases = Array.from(body.querySelectorAll(".wm-fields"), readTask);
          else single = readTask(body.querySelector(".wm-fields"));
          save();
        };
        let turn = 0;
        body.addEventListener("input", onChange);
        function onChange(ev) {
          if (current !== seq) {
            body.removeEventListener("input", onChange);
            return;
          }
          if (ev.target.hasAttribute("data-key")) {
            turn++;
            go.disabled = false;
            error.textContent = "";
            area.innerHTML =
              '<p class="wm-prompt">参数已变更，请重新运行。</p>';
            try {
              read();
            } catch (e) {
              error.textContent = e.message;
            }
          }
        }
        function abandon() {
          body.removeEventListener("input", onChange);
        }
        body._stop?.();
        body._stop = abandon;
        async function run() {
          const id = ++turn;
          go.disabled = true;
          error.textContent = "";
          try {
            read();
            area.innerHTML = '<p class="wm-prompt">正在检查可行路线…</p>';
            let res = page
              ? await api("/api/map/test", { cases })
              : await api("/api/map/rank", { task: single });
            if (current !== seq || turn !== id) return;
            if (page) results(area, res);
            else {
              state = {
                round: 0,
                focus: 0,
                trace: [],
                accepted: null,
                baseOnly: false,
                result: res,
                save: persist,
              };
              if (
                replay &&
                replay.signature ===
                  JSON.stringify([
                    res.task,
                    res.eligible.map((y) => [y.id, y.score, y.path]),
                  ]) &&
                Array.isArray(replay.trace) &&
                Number.isInteger(replay.round) &&
                replay.round >= 0 &&
                replay.round <= Math.ceil(res.eligible.length / 3) &&
                [0, 1, 2].includes(replay.focus)
              ) {
                for (const k of [
                  "trace",
                  "accepted",
                  "round",
                  "focus",
                  "baseOnly",
                ])
                  state[k] = replay[k];
              }
              showRank(area, state);
            }
          } catch (e) {
            error.textContent = e.message || "请核对输入";
            area.replaceChildren();
          } finally {
            go.disabled = false;
          }
        }
        go.onclick = () => {
          if (!page) replay = null;
          run();
        };
        await run();
      };
      mount
        .querySelectorAll("[data-tab]")
        .forEach((b) => (b.onclick = () => show(+b.dataset.tab)));
      await show(previous.page === 1 ? 1 : 0);
    } catch (e) {
      mount.textContent = "暂时无法加载路网。" + (e.message || "请重试");
    }
  }
  window.WhuMap = { draw, lab, spots, name, route: walkRoute };
})();
