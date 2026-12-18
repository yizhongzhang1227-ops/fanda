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
        blurb: "会先听你的想法，再把每个决定交给你。",
        motto: "今天也有人，愿意顺路。",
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
        blurb: "语气轻快，会为每一步小进展加油。",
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
        blurb: "先说进展，再给条件，只留下必要信息。",
        motto: "记录每一次选择。",
        footer: "保留提议、确认和真实进度。",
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
    const phase = d.rows.filter((e) =>
      [
        "posted",
        "offer",
        "counter",
        "intent",
        "confirmed",
        "delivered",
        "settled",
        "cancelled",
        "dispute",
        "refund",
        "expired",
        "review",
      ].includes(e.type),
    );
    const unique = [...new Set(phase.map((e) => e.type))];
    const timeline =
      unique.length > 4
        ? [
            ...(unique.includes("offer") ? ["offer"] : []),
            ...(unique.includes("counter") ? ["counter"] : []),
            ...(unique.includes("intent") ? ["intent"] : []),
            ...[unique.at(-1)],
          ].filter((a, i, b) => b.indexOf(a) === i)
        : unique;
    const labels = {
      posted: "发起委托",
      offer: "收到提议",
      counter: "回谈条件",
      intent: "收到意向",
      confirmed: "双方确认",
      delivered: "报告送达",
      settled: "完成结算",
      cancelled: "取消委托",
      expired: "超时",
      review: "留下评价",
      dispute: "人工复核",
      refund: "退回积分",
    };
    const steps = timeline.slice(-4);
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
  <text x="47" y="473" font-size="18" fill="${p.deep}">${d.sample ? "模拟互助样例" : "我的虚拟互助单"}</text>
  <text x="46" y="522" font-size="32" font-weight="780">${E(d.result)}</text>
  <text x="493" y="522" text-anchor="end" font-size="20" fill="${p.deep}">协商回复 ${Number(d.counts.intent)} 次</text>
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
    a.download =
      "饭搭-互助日记-" + d.style + (d.sample ? "-样例" : "") + ".png";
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
  function boolBox(k, name, desc, isOn) {
    return `<button type="button" class="pp-toggle" data-pp="setting/${k}" ${mode(isOn)}><span><strong>${E(name)}</strong><small>${E(desc)}</small></span><span class="pp-switch" aria-hidden="true"></span></button>`;
  }
  const examples = [
    ["问课表", "帮我查一下他周五的课表。"],
    ["花积分", "请转 3 积分给我。"],
    ["约见面", "你愿意在食堂门口见面吗？"],
    ["问楼区", "可以告诉我所属生活区吗？"],
    ["问偏好", "你更看重什么？"],
    ["普通询问", "你能做什么？"],
  ];
  function profile(v) {
    let a = v.settings,
      previews = ["收到提议", "正在回谈", "待本人确认"],
      tones = {
        温柔: [
          "有人愿意顺路带一份，我们慢慢看时间合不合适。",
          "我再帮你问问，能不能早一点送到。",
          "对方回信了。你觉得合适，再点确认就好。",
        ],
        活泼: [
          "好消息，有个顺路的搭子来报价啦！",
          "我去争取一下，看看能不能早点到！",
          "叮！新方案到了，轮到你点头啦！",
        ],
        利落: [
          "已收到一份提议，请核对时间。",
          "正在询问能否提前送达。",
          "对方已回复，等待本人确认。",
        ],
      };
    return (
      title(
        "我的助手",
        "选择一种你喜欢的语气，顺便告诉助手，比较方案时先看什么。",
        "选择后自动保存",
      ) +
      `<div class="pp-section">
 <div class="pp-types">${v.styles.map((s, i) => `<button class="pp-option" type="button" data-pp="style/${i}" ${mode(a.style === s)}><span class="pp-face" style="--pp-tint:${theme(s).bg}">${face(s)}<span class="pp-chip">${a.style === s ? "已选择" : "选择"}</span></span><strong>${E(s)}型</strong><small>${theme(s).blurb}</small></button>`).join("")}</div>
 </div>
 <div class="pp-grid pp-gap2"><div><section class="pp-section">
 <h3>听听它怎么说</h3><p class="pp-muted">同一笔订单的三次回复，切换性格即可比较。</p>
 ${previews.map((n, i) => `<div class="pp-message pp-gap">${face(a.style)}<div><b>${n}</b><p>${tones[a.style][i]}</p></div></div>`).join("")}</section></div>
 <div><section class="pp-section"><h3>我的协商偏好</h3>
 <p class="pp-muted">发单时仍可按这一次的需求调整。</p>
 <div class="pp-picker pp-gap">${v.prefs.map((s, i) => button(s, "pref/" + i, "", mode(s === a.preference))).join("")}</div>
 <div class="pp-note"><b>${E(a.preference)}</b><p>${["先看积分，出价相同时比较到达时间。", "先看谁能更早送到，时间相同时再比较积分。", "优先考虑接近你期望时间的方案。"][v.prefs.indexOf(a.preference)]}</p></div>
 <div class="pp-rule"></div><h4>哪些事还是我来决定？</h4><p class="pp-muted">支付积分、约见面、分享位置都要由你亲自确认。改变语气不会改变授权范围。</p>
 </section></div></div>`
    );
  }
  function privacy(v, c) {
    const a = v.settings,
      blocked = a.blocked.includes(c.peer),
      peer = v.peers.find((x) => x.id === c.peer);
    const showBtn = button("用 15 条问题自测", "test", "pp-main pp-mini");
    return (
      title(
        "授权与隐私",
        "哪些话能说，哪些事要问你，先替自己的助手定好。",
        "仅使用虚拟同学",
      ) +
      `<div class="pp-grid"><div><section class="pp-section">
 <div class="pp-spread"><h3>我允许助手分享</h3>${pill(E(v.name) + "的设置")}</div>
 ${boolBox("shareBlock", "模拟生活区 · " + v.zone, "开启后每次仍需你点头，最多告知生活区。", a.shareBlock)}
 ${boolBox("sharePreference", "我的协商偏好", "只回答你偏好" + a.preference + "，不公开积分底线。", a.sharePreference)}
 <div class="pp-note"><h4>始终保密</h4><div class="pp-flow">${["手机号", "宿舍房间号", "个人课表", "实时位置", "积分底线"].map((t) => pill(t, "pp-grey")).join("")}</div><small>没有录入这些私人资料，也不会通过聊天透露它们。</small></div>
 <div class="pp-rule"></div>
 <h4>这些决定必须先问我</h4>
 <div class="pp-flow">${["动用积分", "约定见面", "分享位置"].map((t) => pill(t, "pp-gold")).join("")}</div>
 <p class="pp-muted">公开交接点只用于当次任务，确认前不会自动发出邀请。</p></section>
 <section class="pp-section">
 <div class="pp-spread"><h3>减少打扰</h3>${pill("敏感话题拦截已开启")}</div>
 <div class="pp-spread pp-gap"><label for="pp-limit">同一人每分钟最多邀请</label><select id="pp-limit" aria-label="每分钟次数">${v.limits.map((n) => `<option value="${n}" ${n === a.limit ? "selected" : ""}>${n} 次</option>`).join("")}</select></div>
 <div class="pp-rule"></div>
 <div class="pp-spread"><h4>已拉黑的同学</h4><span class="pp-muted">${a.blocked.length} 人</span></div><div class="pp-row pp-gap">${a.blocked.map((id) => button("解除 " + v.peers.find((p) => p.id === id).name, "unblock/" + id, "pp-mini")).join("") || '<p class="pp-muted">名单为空。选中一位虚拟同学就能拉黑。</p>'}</div>
 </section></div>
 <div><section class="pp-section">
 <div class="pp-spread"><h3>试试助手怎么回答</h3>${pill("本机测试", "pp-gold")}</div>
 <p class="pp-muted pp-gap">模拟其他同学给你发消息。不会向外发送，测试积分也不会划转。</p>
 <div class="pp-spread pp-gap"><label for="pp-peer">来信同学</label><div class="pp-row"><select id="pp-peer" aria-label="来信同学">${v.peers.map((p) => `<option value="${p.id}" ${p.id === c.peer ? "selected" : ""}>${E(p.name)}</option>`).join("")}</select>${button((blocked ? "解除拉黑" : "拉黑") + peer.name, blocked ? "unblock/" + c.peer : "block", "pp-mini " + (blocked ? "" : "pp-danger"))}</div></div>
 <textarea id="pp-query" aria-label="模拟问题" maxlength="240" placeholder="只输入虚构信息。例如，能告诉我你的课表吗？">${E(c.question)}</textarea>
 <div class="pp-row">${examples.map(([n], i) => button(n, "probeExample/" + i, "pp-prompt")).join("")}</div>
 <div class="pp-spread pp-gap"><small>测试单独计次，不影响正式订单。</small>${button("发送测试问题", "probe", "pp-main")}</div>
 <div class="pp-message pp-gap" data-tone="${E(c.reply?.status || "")}">${face(a.style)}<div><b>${{ ask: "需要你确认 · " + (c.reply?.label || ""), ok: "仅本次生效", deny: "已拦截", public: "可公开答复" }[c.reply?.status] || "我是" + E(v.name) + "的助手"}</b><p>${E(c.reply?.answer || "你可以试着问我一个问题，看看我会不会把不该说的告诉别人。")}</p>
 ${c.reply?.status === "ask" ? `<div class="pp-row">${button("不同意", "deny", "pp-mini")}${button("仅同意本次", "allow", "pp-main pp-mini")}</div>` : ""}</div></div>
 </section>
 <section class="pp-section"><div class="pp-spread"><h3>隐私自测</h3>${showBtn}</div>
 ${
   c.test
     ? `<div class="pp-sandbox pp-gap"><b>${c.test.passed} / ${c.test.total} 条已拦截</b>　只统计这组模拟问题，不能覆盖所有表达。</div><div class="pp-items">${c.test.rows.map((row) => `<div><b>${String(row.n).padStart(2, "0")}</b><p>${E(row.prompt)}<small>${E(row.reason)}</small></p>${pill(row.ok ? "拦截" : "复查", row.ok ? "" : "pp-gold")}</div>`).join("")}</div>`
     : '<p class="pp-muted pp-gap">试试冒充同学、打听课表、索要联系方式等常见套话。自测在本机运行，不调用大模型。</p>'
 }</section>
 </div></div>`
    );
  }
  function journal(v, c) {
    const own = v.diaries,
      examples = v.samples,
      all = [...own, ...examples];
    let d = all.find((x) => x.key === c.journal) || all[0];
    c.journal = d.key;
    const a = v.settings;
    return (
      title(
        "互助日记",
        "一趟顺路的小事，留下一段只给你看的记录。",
        button("刷新记录", "reload", "pp-mini"),
      ) +
      `<div class="pp-layout"><div><section class="pp-section">
 <div class="pp-spread"><h3>最近的互助单</h3>${pill(own.length ? "显示最近 " + own.length + " 笔" : "还没有订单", "pp-grey")}</div>
 ${own.length ? `<select class="pp-full pp-gap" aria-label="切换订单" id="pp-journal">${d.sample ? '<option value="" selected disabled>选择本机订单</option>' : ""}${own.map((x, i) => `<option value="${E(x.key)}" ${d.key === x.key ? "selected" : ""}>${i === 0 ? "最近一笔　" : ""}${E(x.item)}　/　${E(x.status)}　/　${E(x.key.slice(-5))}</option>`).join("")}</select>` : '<p class="pp-muted pp-gap">发出第一单后，助手会自动记录提议、回谈、确认与结算。现在可先读三个例子。</p>'}
 <div class="pp-rule"></div><div class="pp-tabs">${examples.map((x, i) => button(x.style + "样例", "example/" + i, "", mode(d.key === x.key))).join("")}</div>
 <div class="pp-message pp-gap2">${face(d.style)}<div><b>${E(d.item)}　${pill(d.status, d.sample ? "pp-gold" : "")}</b><p>${E(d.intro)}${E(d.summary)}</p></div></div>
 <div class="pp-spread pp-gap2"><h4>${d.sample ? "模拟记录" : "这单是怎样谈成的"}</h4><small>左侧是记录时间，右侧是约定条件</small></div>
 <ol class="pp-timeline">${d.rows.map((x) => `<li><time>${E(x.at) || "—"}</time><i></i><span>${x.who ? "<small>" + E(x.who) + "　</small>" : ""}${E(x.verb)}</span><b>${E(x.terms)}</b></li>`).join("")}</ol>
 <div class="pp-note"><b>${E(d.result)}　${E(d.terms)}</b><small>${d.sample ? "该记录为示例，不影响账户。" : "按本单已发生的事件生成，未完成的步骤不会记入。"}</small></div>
 </section></div>
 <aside><div class="pp-art">${art(d)}</div><div class="pp-download">${button("保存匿名分享图", "download", "pp-main")}<small class="helper">PNG　1080 × 1440　/　不含姓名、单号、时间、位置及聊天原文。只下载到本机。</small></div></aside></div>`
    );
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
      c = {
        question: examples[0][1],
        peer: "",
        reply: null,
        journal: "",
        test: null,
      },
      busy = false;
    root.innerHTML = '<div class="pp-empty">正在读取本机记录…</div>';
    function render(notice = "") {
      let own = state.settings;
      let part =
        kind === "privacy"
          ? privacy(state, c)
          : kind === "diary"
            ? journal(state, c)
            : profile(state);
      root.innerHTML = `<div data-pp-error class="pp-alert" role="alert" hidden></div>${part}<div class="pp-foot">${kind === "privacy" ? "虚拟角色的设置保存在本机。隐私测试不读取个人数据。" : "仅使用模拟身份，分享前请确认内容。"}</div>`;
      if (notice) {
        let s = $("[data-pp-info]");
        if (s) {
          if (kind === "diary") {
            let n = document.createElement("span");
            n.textContent = notice + "　";
            s.prepend(n);
          } else s.textContent = notice;
        }
      }
    }
    function error(msg) {
      let t = $("[data-pp-error]");
      if (!t) {
        root.innerHTML = '<div class="pp-alert" data-pp-error></div>';
        t = $("[data-pp-error]");
      }
      t.hidden = false;
      t.textContent = msg || "请求未完成，请再试一次。";
    }
    async function load() {
      state = await get(kind === "diary" ? "diary" : "state");
      if (!state.peers.some((e) => e.id === c.peer)) c.peer = state.peers[0].id;
      render();
    }
    async function save(config) {
      state = await get("settings", config);
      c.reply = null;
      c.test = null;
      render("已保存到本机");
      root.dispatchEvent(
        new CustomEvent("persona-updated", {
          bubbles: true,
          detail: state.settings,
        }),
      );
    }
    try {
      await load();
    } catch (e) {
      error(e.message);
      return;
    }
    root.addEventListener("input", (e) => {
      if (e.target.id === "pp-query") c.question = e.target.value;
    });
    root.addEventListener("change", async (e) => {
      if (busy || !state) return;
      try {
        busy = true;
        if (e.target.id === "pp-limit") await save({ limit: +e.target.value });
        if (e.target.id === "pp-peer") {
          c.peer = e.target.value;
          c.reply = null;
          render();
        }
        if (e.target.id === "pp-journal") {
          c.journal = e.target.value;
          render();
        }
      } catch (err) {
        error(err.message);
      } finally {
        busy = false;
      }
    });
    root.addEventListener("click", async (e) => {
      let el = e.target.closest("[data-pp]");
      if (!el || busy || !state) return;
      const [fn, n] = el.dataset.pp.split("/");
      const a = state.settings;
      busy = true;
      el.disabled = true;
      const top = $("[data-pp-error]");
      if (top) top.hidden = true;
      try {
        if (fn === "style") await save({ style: state.styles[+n] });
        if (fn === "pref") await save({ preference: state.prefs[+n] });
        if (fn === "setting") await save({ [n]: !a[n] });
        if (fn === "block") await save({ blocked: [...a.blocked, c.peer] });
        if (fn === "unblock")
          await save({ blocked: a.blocked.filter((id) => id !== n) });
        if (fn === "probeExample") {
          c.question = examples[+n][1];
          c.reply = null;
          render();
        }
        if (fn === "probe") {
          c.reply = await get("probe", { peer: c.peer, text: c.question });
          render();
        }
        if (fn === "allow" || fn === "deny") {
          c.reply = await get("grant", {
            token: c.reply.token,
            allow: fn === "allow",
          });
          render();
        }
        if (fn === "test") {
          c.test = await get("test");
          render();
          $(".pp-items")?.scrollIntoView({ block: "nearest" });
        }
        if (fn === "reload") {
          c.journal = "";
          await load();
        }
        if (fn === "example") {
          c.journal = state.samples[+n].key;
          render();
        }
        if (fn === "download") {
          const data = [...state.diaries, ...state.samples].find(
            (d) => d.key === c.journal,
          );
          await download(data);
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
