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
        '</div><div class="wm-caption">绿色实线为取餐路线，窄屏可左右滑动。</div>';
      document.body.append(d);
      d.querySelector("button").onclick = () => d.close();
      d.onclick = (e) => {
        if (e.target === d) d.close();
      };
      d.onclose = () => d.remove();
      d.showModal();
    };
  }
  window.WhuMap = { draw, spots, name, route: walkRoute };
})();
