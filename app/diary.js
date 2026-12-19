/* Owner diary. Session navigation stores only an opaque order key. */
window.DiaryUI = (() => {
  const selectedKey = "fanda.diary.selected";
  function remember(key) {
    try {
      sessionStorage.setItem(selectedKey, key);
    } catch {}
  }
  function openOrder(key) {
    remember(key);
    go("diary");
  }
  const face = (style) =>
    `<svg viewBox="-110 -62 188 126" aria-hidden="true">${DiaryArt.dolphin(2, -1, 1, -6, { 温柔: "#7ed8cd", 活泼: "#ffbe54", 利落: "#91beea" }[style], "#173b43", false, style)}</svg>`;
  const name = (e) =>
    e.code === "INTENT"
      ? "对方豚豚 " + e.partner
      : e.code === "SHORTLIST"
        ? "我选的方案 · 搭子 " + e.partner
        : e.code === "COUNTER"
          ? "我的豚豚"
          : e.title;
  const tag = (e) => (e.turn ? "第 " + e.turn + " 轮" : "");
  const textRow = (
    e,
  ) => `<li class="jr-line ${e.code === "INTENT" ? "reply" : ""} ${e.talk ? "talk" : ""}">
    <time>${esc(e.at.slice(0, 5))}</time><i></i>
    <div><small>${esc(name(e))}　${e.talk ? esc(e.speaker) + "　" + tag(e) : ""}</small>
    <p>${esc(e.text)} ${e.fact ? `<b>${esc(e.fact)}</b>` : ""}</p></div></li>`;
  const pick = (d, x) =>
    `<button data-entry="${esc(x.key)}" aria-pressed="${x.key === d.key}">${esc(x.style)} · ${{ rate: x.switches ? "婉拒递补" : "顺利收餐", cancelled: "复核退回" }[x.state]}</button>`;
  function check(d) {
    modal(
      "逐条核对",
      `<p class="fd-desc">${esc(d.item)} · ${d.sample ? "模拟样例" : esc(d.key)} · 发单时为${esc(d.original)}型</p>
      <p class="fd-desc">序号来自订单消息，省略未入选的提议和私人内容。左列为记录时间，右列为约定条件或结算结果。</p>
      <div class="jr-proof">${d.steps.map((e) => `<div><code>#${String(e.no).padStart(2, "0")}<br>${esc(e.at)}</code><span>${esc(e.title)} ${tag(e)}<small>${esc(e.code)} ${e.partner ? "· 搭子 " + e.partner : ""}</small></span><b>${esc(e.fact || "—")}</b></div>`).join("")}</div>`,
    );
  }
  function paint(book, d) {
    const sample = d.sample,
      mode = d.style !== d.original;
    return `<div class="jr-head"><div><h1>豚豚日记</h1><span>小满的饭搭手记</span></div>
      <div class="jr-switch"><button data-set="mine" aria-pressed="${!sample}">我的订单 ${book.diaries.length}</button><button data-set="sample" aria-pressed="${sample}">三篇样例</button></div></div>
      <div class="jr-pick">${sample ? book.samples.map((x) => pick(d, x)).join("") : `<select id="jr-orders" aria-label="切换订单">${book.diaries.map((x) => `<option value="${esc(x.key)}" ${x.key === d.key ? "selected" : ""}>${esc(x.item + " · " + x.status + " · " + x.key.slice(-5))}</option>`).join("")}</select><small>最近 30 单 · 左侧为记录时间，交接采用模拟时钟</small>`}</div>
      <div class="jr-grid" data-tone="${d.style}"><article>
      <div class="jr-label"><span>${sample ? "样例 0" + (Number(d.key.slice(-1)) + 1) + "　/　模拟订单" : esc(d.date) + "　/　" + esc(d.key.slice(-5))}</span><button data-proof>逐条核对 ↗</button></div>
      <div class="jr-name"><h2>${esc(d.item)}</h2><span>${esc(d.status)}</span></div>
      <div class="jr-story"><div>${face(d.style)}</div><div><strong>${d.style}型豚豚 · ${mode ? "语气预览" : "原始语气"}</strong><p>${esc(d.story)}</p></div></div>
      <div class="jr-voices"><div class="jr-switch" aria-label="日记语气">${book.styles.map((s) => `<button data-tonepick="${s}" aria-pressed="${s === d.style}">${s}</button>`).join("")}</div>
      <button data-save ${book.style === d.style ? "disabled" : ""}>${book.style === d.style ? "✓ 已设为默认" : "设为下单默认"}</button></div>
      <small class="jr-info">${mode ? "仅预览我的语气，订单原为" + d.original + "型。" : "切换语气可对照同一单。"}默认设置从下一单生效。</small>
      <button class="jr-jump" data-jump>查看分享图 ↓</button>
      <div class="jr-sub"><h3>这一趟怎么谈的</h3><small>${d.turns} 轮回谈 · ${d.switches} 次婉拒或超时</small></div>
      <ol>${d.steps.map(textRow).join("")}</ol>
      <div class="jr-info">按订单消息还原 · 左侧为本机记录时间，交接时间使用校园模拟时钟</div>
      </article>
      <aside><div class="jr-picture">${DiaryArt.art(d)}</div>
      <div class="jr-controls"><button data-png>保存分享图 ↓</button><button data-share>分享图片 ↗</button></div>
      <small class="jr-info">匿名 PNG · 1080 × 1440<br>图中隐藏餐品、姓名、位置、单号、时间和积分。</small>
      </aside></div>`;
  }
  async function mount(root, api) {
    let book,
      d,
      key = "",
      preview,
      generation = 0,
      blob;
    try {
      key = sessionStorage.getItem(selectedKey) || "";
    } catch {}
    root.className = "jr";
    async function load() {
      const id = ++generation;
      const v = await api("/api/persona/diary", { book: true, style: preview });
      if (id !== generation || !root.isConnected) return;
      book = v;
      d =
        [...v.diaries, ...v.samples].find((x) => x.key === key) ||
        v.diaries[0] ||
        v.samples[0];
      key = d.key;
      root.innerHTML = paint(v, d);
      blob = PersonaUI.png(DiaryArt.art(d)).catch(() => null);
    }
    function select(k) {
      key = k;
      remember(k);
      preview = undefined;
      return load().catch(error);
    }
    root.onchange = (e) => {
      if (e.target.id === "jr-orders") select(e.target.value);
    };
    root.onclick = async (e) => {
      const b = e.target.closest("button");
      if (!b || !d) return;
      let action = b.dataset;
      if (action.entry) return select(action.entry);
      if (action.set) {
        if (action.set === "mine" && !book.diaries.length) {
          modal(
            "还没有委托",
            '<p class="fd-desc">三篇样例可以直接体验。自己发一单后，日记会跟着订单一起更新。</p><div class="fd-actions"><a class="fd-link primary" href="#home">去发单</a></div>',
          );
          return;
        }
        return select(
          (action.set === "mine" ? book.diaries : book.samples)[0].key,
        );
      }
      if ("jump" in action) {
        root.querySelector("aside").scrollIntoView({ block: "center" });
        return;
      }
      if ("proof" in action) return check(d);
      b.disabled = true;
      try {
        if (action.tonepick) {
          preview = action.tonepick;
          await load();
          return;
        }
        if ("save" in action) {
          let v = await api("/api/persona/settings", { style: d.style });
          window.dispatchEvent(
            new CustomEvent("preferences-saved", { detail: v.settings }),
          );
          toast(v.settings.style + "型已保存，下一单生效。");
          await load();
          return;
        }
        const style = d.style,
          fileData = await blob;
        if (!fileData) throw Error("图片生成失败，请刷新重试。");
        const filename = "饭搭-豚豚日记-" + style + ".png";
        if (
          "share" in action &&
          navigator.share &&
          navigator.canShare &&
          typeof File === "function"
        ) {
          const files = [new File([fileData], filename, { type: "image/png" })];
          if (navigator.canShare({ files })) {
            try {
              await navigator.share({ files });
              return;
            } catch (err) {
              if (err.name === "AbortError") return;
            }
          }
        }
        const a = document.createElement("a");
        a.href = URL.createObjectURL(fileData);
        a.download = filename;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 15000);
        toast(
          "share" in action
            ? "当前浏览器不支持系统分享，已改为下载图片。"
            : "已生成匿名 PNG。",
        );
      } catch (err) {
        error(err);
      } finally {
        b.disabled = false;
      }
    };
    root.refreshBook = load;
    await load();
  }
  return { mount, openOrder, face };
})();
