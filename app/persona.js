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
  const face = (s) => DiaryUI.face(s);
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
    const opts = options
      .map(
        ([id, name]) =>
          `<option value="${E(id)}" ${id === value ? "selected" : ""}>${E(name)}</option>`,
      )
      .join("");
    return `<label class="pp-field" for="pp-${key}">${label}
      <select name="${key}" id="pp-${key}">${opts}</select></label>`;
  }
  function toggle(key, name, desc, checked, disabled = false) {
    return `<label class="pp-toggle" for="pp-${key}">
      <span><strong>${E(name)}</strong><small>${E(desc)}</small></span>
      <input type="checkbox" role="switch" class="pp-switch" name="${key}" id="pp-${key}" ${checked ? "checked" : ""} ${disabled ? "disabled" : ""}>
    </label>`;
  }
  function profile(v) {
    const a = v.settings,
      places = v.spots.map((p) => [p.id, p.name]),
      model = window.fandaModelName,
      modelHint = model
        ? `${model === "deepseek-v4.1-flash-1214" ? "SAIG · DeepSeek V4.1 Flash 1214 · " : ""}${model} [1]。授权发单后，仅发送虚拟时间、积分及本轮条件。异常时改用本地规则。关闭后仅本地协商。`
        : "未连接模型服务，当前仅在本机协商。已保存的偏好保持不变。";
    return (
      title("我的助手", "记住平时的习惯，下次只管说想吃什么。") +
      `<form class="pp-prefs" novalidate>
        <fieldset class="pp-form-body">
          <div class="pp-settings">
            <section class="pp-section">
              <h3>常用设置</h3>
              <div class="pp-fields pp-gap">
                ${select("取餐点", "pickup", places, a.pickup)}
                ${select("公共交接点", "dest", places, a.dest)}
                ${select(
                  "口味偏好",
                  "taste",
                  v.tastes.map((s) => [s, s || "无特别要求"]),
                  a.taste,
                )}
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
              <h3>豚豚性格</h3>
              <div class="pp-tone-grid pp-gap" role="group" aria-label="豚豚性格">
                ${v.styles
                  .map(
                    (
                      s,
                      i,
                    ) => `<button type="button" class="pp-tone" data-pp="style/${i}" ${mode(a.style === s)}>
                  <span style="background:${theme(s).bg}">${face(s)}</span>${E(s)}
                </button>`,
                  )
                  .join("")}
              </div>
              <div class="pp-note" aria-live="polite"><small>语气示例</small><p data-pp-blurb>${E(theme(a.style).blurb)}</p></div>
              ${toggle("useModel", "委托与派单协商", modelHint, !!model && a.useModel, !model)}
              ${model ? '<p class="pp-muted">[1] 模型和发送范围见项目说明「模型与数据范围」。</p>' : ""}
            </section>
          </div>
          <details class="pp-section pp-advanced">
            <summary>隐私授权与屏蔽名单</summary>
            <div class="pp-settings">
              <section>
                ${toggle("shareBlock", "允许询问生活区", "仅在单独授权后可告知模拟区域「" + v.zone + "」，不提供具体住址。", a.shareBlock)}
                ${toggle("sharePreference", "允许询问优先项", "可向其他助手说明你的优先项，不公开积分上限。", a.sharePreference)}
                ${select(
                  "同一人每分钟最多邀请",
                  "limit",
                  v.limits.map((n) => [n, n + " 次"]),
                  a.limit,
                )}
              </section>
              <section class="pp-blocks">
                <h4>屏蔽名单</h4>
                <p class="pp-muted">勾选后保存，助手会避开这些虚拟同学。</p>
                <div class="pp-block-grid pp-gap">${v.peers
                  .map(
                    (p) =>
                      `<label><input type="checkbox" name="blocked" value="${E(p.id)}" ${a.blocked.includes(p.id) ? "checked" : ""}>${E(p.name)}</label>`,
                  )
                  .join("")}</div>
              </section>
            </div>
          </details>
          <div data-pp-error class="pp-alert" role="alert" hidden></div>
          <div class="pp-submit">
            <span role="status" data-pp-status>偏好保存在本机，下次委托时生效。</span>
            <button type="submit" data-pp="save" class="pp-main">保存偏好</button>
          </div>
        </fieldset>
      </form>`
    );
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
    if (
      !Number.isInteger(deadline) ||
      deadline < v.minDeadline ||
      deadline > v.maxDeadline
    )
      fail(
        "deadline",
        `最晚送达时间须在当天 ${clock(v.minDeadline)} 至 ${clock(v.maxDeadline)} 之间。`,
      );
    if (!Number.isInteger(points) || points < 1 || points > v.maxPoints)
      fail("points", `积分上限须为 1 到 ${v.maxPoints} 的整数。`);
    if (!Number.isInteger(ideal) || ideal < 1 || ideal > points)
      fail("ideal", "理想积分须为正整数，不能超过积分上限。");
    const picked = (key) =>
      Number(
        form
          .querySelector(`[data-pp^="${key}/"][aria-pressed="true"]`)
          .dataset.pp.split("/")[1],
      );
    return {
      pickup: value("pickup"),
      dest: value("dest"),
      taste: value("taste"),
      deadline,
      ideal,
      points,
      style: v.styles[picked("style")],
      preference: v.prefs[picked("pref")],
      useModel: window.fandaModelName ? data.has("useModel") : v.settings.useModel,
      shareBlock: data.has("shareBlock"),
      sharePreference: data.has("sharePreference"),
      limit: Number(value("limit")),
      blocked: data.getAll("blocked"),
    };
  }

  async function mount(container, api, kind = "privacy", actor = "P00") {
    if (typeof container === "string")
      container = document.querySelector(container);
    if (!container) return;
    const root = document.createElement("div");
    root.className = "ffp";
    container.replaceChildren(root);
    const $ = (s) => root.querySelector(s);
    const get = (p, d = {}) => api("/api/persona/" + p, d);
    let state,
      busy = false;
    root.innerHTML = '<div class="pp-empty">正在读取本机记录…</div>';
    function render() {
      root.innerHTML = profile(state);
    }
    function error(msg) {
      if (!$("[data-pp-error]"))
        root.innerHTML =
          '<div class="pp-alert" role="alert" data-pp-error></div>';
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
      state = await get("state");
      render();
    } catch (err) {
      error(err.message);
      return;
    }
    {
      root.addEventListener("input", changed);
      root.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (busy) return;
        const form = e.target,
          fields = $("fieldset");
        try {
          busy = true;
          const input = readForm(form, state);
          // Do not replace unchanged settings that the owner updated on another device.
          const patch = Object.fromEntries(
            Object.entries(input).filter(
              ([k, x]) =>
                JSON.stringify(x) !== JSON.stringify(state.settings[k]),
            ),
          );
          const advanced = $("details").open;
          fields.disabled = true;
          $("[data-pp-error]").hidden = true;
          $("[data-pp-status]").textContent = "正在保存…";
          const v = await get("settings", patch);
          state = v;
          render();
          $("details").open = advanced;
          $("[data-pp-status]").textContent = "已保存到本机，下次委托时生效。";
          window.dispatchEvent(
            new CustomEvent("preferences-saved", { detail: v.settings }),
          );
          root.dispatchEvent(
            new CustomEvent("persona-updated", {
              bubbles: true,
              detail: v.settings,
            }),
          );
        } catch (err) {
          $("[data-pp-status]").textContent = "尚未保存";
          error(err.message);
        } finally {
          busy = false;
          fields.disabled = false;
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
    });
  }
  window.PersonaUI = { mount, face, png };
})();
