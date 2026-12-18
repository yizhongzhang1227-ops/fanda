/* 饭搭 · 个人偏好与匿名日记 */
(function () {
  "use strict";
  const E = (x) =>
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
      ),
    themes = {
      温柔: {
        bg: "#fff4db",
        sky: "#fce5b6",
        deep: "#13543d",
        pale: "#dae5b2",
        hill: "#87b989",
        main: "#55bd98",
        dark: "#2f9073",
        hat: "#e87344",
        cheek: "#f1997b",
        line: "#123c33",
        ink: "#144731",
        blurb: "交接已经安排好了，我会替你留意进展。",
        motto: "今天的饭搭小记。",
        footer: "慢慢来，我们一起把小事办好。",
      },
      活泼: {
        bg: "#fff1db",
        sky: "#ffd79e",
        deep: "#84411e",
        pale: "#f6cf86",
        hill: "#bf8356",
        main: "#ffbc49",
        dark: "#e18a28",
        hat: "#456fc4",
        cheek: "#ef8663",
        line: "#573b23",
        ink: "#76391e",
        blurb: "叮！交接安排好啦，有新进展我来告诉你！",
        motto: "叮！今天的顺路小事。",
        footer: "一餐一段路，今天也有新故事！",
      },
      利落: {
        bg: "#e6f1f7",
        sky: "#bddff1",
        deep: "#234966",
        pale: "#b2d3cf",
        hill: "#72a897",
        main: "#74b9dd",
        dark: "#4b8db8",
        hat: "#3c608a",
        cheek: "#fea488",
        line: "#203e57",
        ink: "#234666",
        blurb: "已安排交接。后续进度会同步更新。",
        motto: "我的互助记录。",
        footer: "记下这次委托的进展。",
      },
    };
  const theme = (s) => themes[s] || themes.温柔;
  let idNum = 0;
  function bento(s) {
    const v = theme(s);
    const accent =
      s === "温柔" ? "#ffae36" : s === "活泼" ? "#e36937" : "#355371";
    return `<g stroke-linejoin="round" stroke-linecap="round">
 <ellipse cx="107" cy="161" rx="73" ry="10" fill="${v.deep}" opacity=".16"/>
 <path d="M80 54V38Q80 26 92 26H124Q136 26 136 38V54" fill="none" stroke="${v.deep}" stroke-width="9"/>
 <rect x="31" y="58" width="154" height="96" rx="24" fill="${v.deep}"/>
 <rect x="31" y="53" width="154" height="92" rx="24" fill="${v.main}"/>
 <rect x="22" y="45" width="172" height="39" rx="16" fill="${v.deep}"/>
 <rect x="22" y="40" width="172" height="36" rx="16" fill="${v.pale}"/>
 <path d="M49 53H83" stroke="#ffffff" opacity=".75" stroke-width="7"/>
 <rect x="94" y="40" width="28" height="105" fill="${accent}"/>
 <circle cx="108" cy="95" r="24" fill="#fffdf3"/>
 <path d="M97 96L105 103L120 87" stroke="${v.deep}" stroke-width="7" fill="none"/>
 <path d="M158 37Q158 13 181 12Q181 32 158 37" fill="${v.deep}"/>
 </g>`;
  }
  function face(s = "温柔") {
    return `<svg viewBox="0 0 216 182" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${bento(s)}</svg>`;
  }
  function art(d) {
    const p = theme(d.style),
      s = d.style,
      id = "ffpgrad" + ++idNum;
    const labels = {
      posted: "发起委托",
      held: "暂存积分",
      confirmed: "安排交接",
      delivered: "餐品送达",
      settled: "完成结算",
      cancelled: "取消委托",
      expired: "委托超时",
      review: "记录评价",
      dispute: "复核中",
      refund: "退回积分",
    };
    const milestones = d.rows.map((e) => e.type).filter((k) => labels[k]);
    const steps = [...new Set(milestones)].slice(-4);
    const dots = steps
      .map((k, i) => {
        let x = steps.length === 1 ? 270 : 80 + (380 / (steps.length - 1)) * i;
        return `<g transform="translate(${x},0)"><circle cy="572" r="7" fill="${p.deep}"/><circle cy="572" r="2.6" fill="white"/><text y="608" fill="${p.ink}" font-size="17" text-anchor="middle" font-weight="600">${E(labels[k])}</text></g>`;
      })
      .join("");
    const trees = [
      [28, 314, 0.92],
      [91, 299, 0.65],
      [441, 308, 0.76],
      [505, 322, 1.15],
      [387, 337, 0.59],
      [155, 338, 0.68],
    ]
      .map(
        ([x, y, k]) =>
          `<g transform="translate(${x} ${y}) scale(${k})"><rect x="-3" y="-8" width="6" height="54" rx="2" fill="${p.deep}"/><path d="M-31 5Q-42 -7 -27 -27Q-31 -47 -11 -50Q0 -78 18 -54Q38 -51 31 -32Q51 -5 29 7Q-2 20 -31 5" fill="${p.hill}"/><g fill="#fff9d4" opacity=".62"><circle cx="-21" cy="-21" r="2"/><circle cy="-45" r="4"/><circle cx="14" cy="-28" r="3"/></g></g>`,
      )
      .join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440" viewBox="0 0 540 720" role="img" aria-label="互助日记匿名分享图" font-family="PingFang SC,Microsoft YaHei,sans-serif" fill="${p.ink}">
  <defs><linearGradient id="${id}" x1="0%" y1="0%" x2="0%" y2="100%"><stop stop-color="${p.bg}"/><stop offset="100%" stop-color="${p.sky}"/></linearGradient></defs>
  <rect width="540" height="720" fill="${p.bg}"/><rect x="0" y="0" width="540" height="455" fill="url(#${id})"/>
  <circle cx="428" cy="235" r="77" fill="#fff9da" opacity=".8"/><g fill="white" opacity=".81"><path d="M-22 223Q-8 192 24 205Q47 157 98 197Q130 187 159 220Z"/><path d="M319 251Q332 221 352 232Q387 190 432 229Q470 215 491 253Z"/></g>
  <path d="M-3 288Q118 187 244 266T544 268V449H-3Z" fill="${p.pale}"/>
  <path d="M-3 321Q58 264 125 288T257 294T399 282T544 306V453H-3Z" fill="${p.hill}" opacity=".6"/>
  <g transform="translate(140 222)"><path d="M10 66H246V143H10Z" fill="#fff5da"/><path d="M-4 68L24 45H228L258 68Z" fill="${p.deep}"/><rect x="86" y="24" width="82" height="110" fill="#f7d297"/><path d="M71 32Q95 29 118 5H136Q157 29 184 32L173 40H80Z" fill="${p.deep}"/><rect x="115" y="0" width="24" height="5" rx="2" fill="${p.deep}"/>
  ${Array.from({ length: 10 }, (_, i) => `<rect x="${23 + i * 22}" y="76" width="10" height="41" fill="${p.deep}" opacity=".6" rx="2"/>`).join("")}<circle cx="127" cy="55" r="10" fill="white"/><path d="M127 48V55L133 58" stroke="${p.deep}" stroke-width="2" fill="none"/></g>
  ${trees}
  <path d="M0 354Q38 333 143 344T391 348Q469 329 540 353V466H0Z" fill="${p.hill}"/><path d="M0 408Q187 342 540 422V487H0Z" fill="${p.pale}"/>
  <path d="M296 367C349 395 68 397 211 459" stroke="#fff2cc" stroke-width="25" fill="none"/>
  <g transform="translate(54 238) rotate(-6 94 76) scale(.96)">${bento(s)}</g><g transform="translate(486 232) scale(-.94 .94) rotate(-9 100 80)">${bento(s === "活泼" ? "温柔" : "活泼")}</g>
  <g transform="translate(233 342)"><path d="M17 19V4Q37 -20 57 4V19" stroke="#ae6936" stroke-width="5" fill="none"/><path d="M6 14H68L74 68H0Z" fill="#ffb536"/><path d="M68 14L82 21L88 61L74 68Z" fill="#ea873a"/><path d="M37 56L22 43Q20 28 37 35Q54 28 52 43Z" fill="#fff7d6"/></g>
  <text x="34" y="48" font-size="21" font-weight="750" letter-spacing="2">饭搭　/　互助日记</text>
  <rect x="368" y="22" width="140" height="37" rx="19" fill="${p.deep}"/><text x="438" y="47" text-anchor="middle" font-size="16" fill="#fffdf3" font-weight="600">${E(s)}型助手</text>
  <text x="32" y="116" font-size="38" font-weight="800" letter-spacing="-1">${E(p.motto)}</text>
  <text x="34" y="156" font-size="21">${E(d.summary)}</text>
  <rect x="21" y="436" width="498" height="218" rx="22" fill="#fffdf7"/>
  <text x="47" y="473" font-size="18" fill="${p.deep}">我的虚拟互助单</text>
  <text x="46" y="522" font-size="32" font-weight="780">${E(d.result)}</text>
  ${steps.length > 1 ? `<line x1="80" x2="460" y1="572" y2="572" stroke="${p.hill}" stroke-width="3" stroke-dasharray="4 4"/>` : ""}${dots}
  <text x="28" y="690" font-size="15" font-weight="600">${E(p.footer)}</text>
  <text x="512" y="690" text-anchor="end" font-size="14">AI 辅助生成 · 模拟日记</text>
 </svg>`;
  }
  async function png(svg) {
    let img = new Image(),
      src = URL.createObjectURL(
        new Blob([svg], { type: "image/svg+xml;charset=utf-8" }),
      );
    try {
      img.src = src;
      await img.decode();
      let c = document.createElement("canvas");
      c.width = 1080;
      c.height = 1440;
      c.getContext("2d").drawImage(img, 0, 0, 1080, 1440);
      return await new Promise((ok, no) =>
        c.toBlob(
          (v) => (v ? ok(v) : no(Error("生成失败，请重试。"))),
          "image/png",
        ),
      );
    } finally {
      URL.revokeObjectURL(src);
    }
  }
  async function download(d) {
    let file = await png(art(d));
    let u = URL.createObjectURL(file),
      a = document.createElement("a");
    a.href = u;
    a.download = "饭搭-互助日记-" + d.style + ".png";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 10000);
  }

  const pill = (t, c = "") => `<span class="pp-notch ${c}">${E(t)}</span>`;
  const button = (label, action, cl = "", opt = "") =>
    `<button type="button" data-pp="${action}" class="${cl}" ${opt}>${E(label)}</button>`;
  const mode = (v) => `aria-pressed="${!!v}"`;
  function title(h, p, right = "") {
    return `<div class="pp-title"><div><h2>${h}</h2><p>${p}</p></div><div class="pp-save" role="status" data-pp-info>${right}</div></div>`;
  }
  const clock = (minutes) =>
    [Math.floor(minutes / 60), minutes % 60]
      .map((n) => String(n).padStart(2, "0"))
      .join(":");
  function select(label, key, options, value) {
    const opts = options.map(([id, name]) =>
      `<option value="${E(id)}" ${id === value ? "selected" : ""}>${E(name)}</option>`,
    ).join("");
    return `<label class="pp-field" for="pp-${key}">${label}
      <select name="${key}" id="pp-${key}">${opts}</select></label>`;
  }
  function toggle(key, name, desc, checked) {
    return `<label class="pp-toggle" for="pp-${key}">
      <span><strong>${E(name)}</strong><small>${E(desc)}</small></span>
      <input type="checkbox" role="switch" class="pp-switch" name="${key}" id="pp-${key}" ${checked ? "checked" : ""}>
    </label>`;
  }
  function profile(v) {
    const a = v.settings,
      places = v.spots.map((p) => [p.id, p.name]),
      modelHint = window.fandaHasModel === true
        ? "默认在本机处理。开启后，仅将模拟时间、积分、轮次和本机建议发给模型服务。服务不可用时自动回到本地。"
        : "当前未配置模型，使用本地规则。开启并配置服务后，仅向模型发送模拟时间、积分、轮次和本机建议。";
    return title("我的助手", "记住平时的习惯，下次只管说想吃什么。") +
      `<form class="pp-prefs" novalidate>
        <fieldset class="pp-form-body">
          <div class="pp-settings">
            <section class="pp-section">
              <h3>常用设置</h3>
              <div class="pp-fields pp-gap">
                ${select("取餐点", "pickup", places, a.pickup)}
                ${select("公共交接点", "dest", places, a.dest)}
                ${select("口味偏好", "taste", v.tastes.map((s) => [s, s || "无特别要求"]), a.taste)}
                <label class="pp-field" for="pp-deadline">最晚送达
                  <input id="pp-deadline" name="deadline" type="time" required value="${clock(a.deadline)}" min="${clock(v.minDeadline)}" max="${clock(v.maxDeadline)}">
                </label>
                <label class="pp-field" for="pp-ideal">理想积分
                  <input id="pp-ideal" name="ideal" type="number" inputmode="numeric" required min="1" max="${v.maxPoints}" value="${a.ideal}">
                </label>
                <label class="pp-field" for="pp-points">积分上限
                  <input id="pp-points" name="points" type="number" inputmode="numeric" required min="1" max="${v.maxPoints}" value="${a.points}">
                </label>
              </div>
              <p class="pp-muted pp-gap">演示从 11:35 开始，当天送达。每单可用 1 至 ${v.maxPoints} 积分。临时口味以当次要求为准。</p>
              <div class="pp-rule"></div>
              <h4>优先考虑</h4>
              <div class="pp-picker pp-gap" role="group" aria-label="优先考虑">
                ${v.prefs.map((s, i) => button(s, "pref/" + i, "", mode(s === a.preference))).join("")}
              </div>
            </section>
            <section class="pp-section">
              <h3>助手语气</h3>
              <div class="pp-tone-grid pp-gap" role="group" aria-label="助手语气">
                ${v.styles.map((s, i) => `<button type="button" class="pp-tone" data-pp="style/${i}" ${mode(a.style === s)}>
                  <span style="background:${theme(s).bg}">${face(s)}</span>${E(s)}
                </button>`).join("")}
              </div>
              <div class="pp-note" aria-live="polite"><small>语气示例</small><p data-pp-blurb>${E(theme(a.style).blurb)}</p></div>
              ${toggle("useModel", "使用可选模型", modelHint, a.useModel)}
            </section>
          </div>
          <details class="pp-section pp-advanced">
            <summary>隐私授权与屏蔽名单</summary>
            <div class="pp-settings">
              <section>
                ${toggle("shareBlock", "允许询问生活区", "仅在单独授权后可告知模拟区域「" + v.zone + "」，不提供具体住址。", a.shareBlock)}
                ${toggle("sharePreference", "允许询问优先项", "可向其他助手说明你的优先项，不公开积分上限。", a.sharePreference)}
                ${select("同一人每分钟最多邀请", "limit", v.limits.map((n) => [n, n + " 次"]), a.limit)}
              </section>
              <section class="pp-blocks">
                <h4>屏蔽名单</h4>
                <p class="pp-muted">勾选后保存，助手会避开这些虚拟同学。</p>
                <div class="pp-block-grid pp-gap">${v.peers.map((p) =>
                  `<label><input type="checkbox" name="blocked" value="${E(p.id)}" ${a.blocked.includes(p.id) ? "checked" : ""}>${E(p.name)}</label>`,
                ).join("")}</div>
              </section>
            </div>
          </details>
          <div data-pp-error class="pp-alert" role="alert" hidden></div>
          <div class="pp-submit">
            <span role="status" data-pp-status>偏好保存在本机，下次委托时生效。</span>
            <button type="submit" data-pp="save" class="pp-main">保存偏好</button>
          </div>
        </fieldset>
      </form>`;
  }

  function readForm(form, v) {
    const data = new FormData(form),
      value = (k) => data.get(k),
      minutes = String(value("deadline")).split(":").map(Number),
      deadline = minutes[0] * 60 + minutes[1],
      ideal = Number(value("ideal")),
      points = Number(value("points"));
    function fail(key, msg) {
      form.elements.namedItem(key)?.focus();
      throw Error(msg);
    }
    if (value("pickup") === value("dest"))
      fail("dest", "取餐点和公共交接点不能相同。");
    if (!Number.isInteger(deadline) || deadline < v.minDeadline || deadline > v.maxDeadline)
      fail("deadline", `最晚送达时间须在当天 ${clock(v.minDeadline)} 至 ${clock(v.maxDeadline)} 之间。`);
    if (!Number.isInteger(points) || points < 1 || points > v.maxPoints)
      fail("points", `积分上限须为 1 到 ${v.maxPoints} 的整数。`);
    if (!Number.isInteger(ideal) || ideal < 1 || ideal > points)
      fail("ideal", "理想积分须为正整数，不能超过积分上限。");
    const picked = (key) => Number(
      form.querySelector(`[data-pp^="${key}/"][aria-pressed="true"]`).dataset.pp.split("/")[1],
    );
    return {
      pickup: value("pickup"),
      dest: value("dest"),
      taste: value("taste"),
      deadline, ideal, points,
      style: v.styles[picked("style")],
      preference: v.prefs[picked("pref")],
      useModel: data.has("useModel"),
      shareBlock: data.has("shareBlock"),
      sharePreference: data.has("sharePreference"),
      limit: Number(value("limit")),
      blocked: data.getAll("blocked"),
    };
  }

  function journal(v, key) {
    const d = v.diaries.find((x) => x.key === key) || v.diaries[0];
    const head = title(
      "互助日记",
      "只记录委托进展与结果。",
      button("刷新记录", "reload", "pp-mini"),
    );
    if (!d) return head + `<section class="pp-section pp-first">
        ${face(v.style)}<h3>还没有互助记录</h3>
        <p class="pp-muted">第一次委托后，助手会在这里记下进展。</p>
        <a href="#home">去委托</a>
      </section>`;
    return head + `<div class="pp-layout"><section class="pp-section">
      <h3>最近的委托</h3>
      <select class="pp-full pp-gap" aria-label="切换委托" id="pp-journal">
        ${v.diaries.map((x) =>
          `<option value="${E(x.key)}" ${x.key === d.key ? "selected" : ""}>${E(x.item)}　/　${E(x.status)}　/　${E(x.key.slice(-5))}</option>`,
        ).join("")}
      </select>
      <div class="pp-message pp-gap2">${face(d.style)}
        <div><b>${E(d.item)}　${pill(d.status)}</b><p>${E(d.summary)}${d.terms ? " · " + E(d.terms) : ""}</p></div>
      </div>
      <h4 class="pp-gap2">委托进展</h4>
      <ol class="pp-timeline">${d.rows.map((x) =>
        `<li><time>${E(x.at) || "—"}</time><i></i><span>${E(x.verb)}</span><b>${E(x.terms)}</b></li>`,
      ).join("")}</ol>
      <div class="pp-rule"></div>
      <h4>日记风格</h4>
      <div class="pp-tabs pp-gap" role="group" aria-label="日记风格">
        ${v.styles.map((s, i) => button(s, "theme/" + i, "", mode(d.style === s))).join("")}
      </div>
    </section>
    <aside><div class="pp-art">${art(d)}</div>
      <div class="pp-download">${button("保存匿名分享图", "download", "pp-main")}
        <small>PNG　1080 × 1440　/　仅下载到本机。分享图省略姓名、餐品、单号、积分数、时间和地点。</small>
      </div>
    </aside></div>`;
  }

  async function mount(container, api, kind = "privacy", actor = "P00") {
    if (typeof container === "string") container = document.querySelector(container);
    if (!container) return;
    const root = document.createElement("div");
    root.className = "ffp";
    container.replaceChildren(root);
    const $ = (s) => root.querySelector(s);
    const get = (p, d = {}) => api("/api/persona/" + p, d);
    const isDiary = kind === "diary";
    let state, key = "", busy = false;
    root.innerHTML = '<div class="pp-empty">正在读取本机记录…</div>';

    function render() {
      if (!isDiary) {
        root.innerHTML = profile(state);
        return;
      }
      root.innerHTML =
        '<div data-pp-error class="pp-alert" role="alert" hidden></div>' +
        journal(state, key);
      key = $("#pp-journal")?.value || "";
    }
    function error(msg) {
      if (!$("[data-pp-error]"))
        root.innerHTML = '<div class="pp-alert" role="alert" data-pp-error></div>';
      const alert = $("[data-pp-error]");
      alert.hidden = false;
      alert.textContent = msg || "请求未完成，请再试一次。";
      alert.scrollIntoView({ block: "nearest" });
    }
    function changed() {
      $("[data-pp-error]").hidden = true;
      $("[data-pp-status]").textContent = "有修改尚未保存";
    }
    try {
      state = await get(isDiary ? "diary" : "state");
      render();
    } catch (err) {
      error(err.message);
      return;
    }
    if (!isDiary) {
      root.addEventListener("input", changed);
      root.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (busy) return;
        const form = e.target, fields = $("fieldset");
        try {
          busy = true;
          const input = readForm(form, state);
          // Do not replace unchanged settings that the owner updated on another device.
          const patch = Object.fromEntries(Object.entries(input).filter(([k, x]) =>
            JSON.stringify(x) !== JSON.stringify(state.settings[k]),
          ));
          const advanced = $("details").open;
          fields.disabled = true;
          $("[data-pp-error]").hidden = true;
          $("[data-pp-status]").textContent = "正在保存…";
          const v = await get("settings", patch);
          state = v;
          render();
          $("details").open = advanced;
          $("[data-pp-status]").textContent = "已保存到本机，下次委托时生效。";
          window.dispatchEvent(new CustomEvent("preferences-saved", { detail: v.settings }));
          root.dispatchEvent(new CustomEvent("persona-updated", { bubbles: true, detail: v.settings }));
        } catch (err) {
          $("[data-pp-status]").textContent = "尚未保存";
          error(err.message);
        } finally {
          busy = false;
          fields.disabled = false;
        }
      });
    } else {
      root.addEventListener("change", (e) => {
        if (e.target.id === "pp-journal") {
          key = e.target.value;
          render();
        }
      });
    }
    root.addEventListener("click", async (e) => {
      const el = e.target.closest("[data-pp]");
      if (!el || busy) return;
      const [fn, n] = el.dataset.pp.split("/");
      if (fn === "save") return;
      if (fn === "style" || fn === "pref") {
        for (const option of el.parentElement.querySelectorAll("button"))
          option.setAttribute("aria-pressed", String(option === el));
        if (fn === "style")
          $("[data-pp-blurb]").textContent = theme(state.styles[+n]).blurb;
        changed();
        return;
      }
      busy = true;
      el.disabled = true;
      try {
        if (fn === "reload" || fn === "theme") {
          const style = fn === "theme" ? state.styles[+n] : state.style;
          state = await get("diary", { style });
          if (fn === "reload") key = "";
          render();
        } else if (fn === "download") {
          await download(state.diaries.find((d) => d.key === key));
          el.textContent = "已生成分享图　·　再次保存";
        }
      } catch (err) {
        error(err.message);
      } finally {
        busy = false;
        el.disabled = false;
      }
    });
  }
  window.PersonaUI = { mount, face, art, png };
})();
