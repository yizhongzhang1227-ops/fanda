/* Original vector illustration for the T02 diary only. Share cards use a closed vocabulary. */
window.DiaryArt = (() => {
  const inks = {
    温柔: [
      "#103e3b",
      "#fff2cf",
      "#f5b89a",
      "#9bcfbb",
      "#328a7d",
      "#176057",
      "#e46442",
      "#fff8e5",
    ],
    活泼: [
      "#512838",
      "#ffedbe",
      "#ffb345",
      "#ef8b57",
      "#ca4b42",
      "#85374a",
      "#f64f2b",
      "#fff7db",
    ],
    利落: [
      "#182e56",
      "#edf3fb",
      "#d2d8f6",
      "#93bedd",
      "#5275b1",
      "#273d75",
      "#ea774a",
      "#fff9e8",
    ],
  };
  function dolphin(x, y, scale, angle, color, ink, other, style) {
    const eye =
      style === "温柔"
        ? '<path d="M31 -5 q5 -8 11 0" fill="none" stroke-width="3"/>'
        : '<ellipse cx="37" cy="-6" rx="4" ry="6" stroke="none"/><circle cx="38" cy="-8" r="1.4" fill="white" stroke="none"/>';
    const hat =
      style === "活泼"
        ? '<path d="M-9 -40Q4 -71 30 -57L40 -41L60 -40Q38 -29 -9 -40Z" fill="#ffc249"/><circle cx="9" cy="-58" r="4" fill="#ed633b"/>'
        : style === "利落"
          ? '<g stroke-width="3" fill="none"><path d="M12 -10L25 -9M50 -9L61 -8"/><rect x="24" y="-17" width="27" height="22" rx="8"/></g>'
          : "";
    return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale} ${Math.abs(scale)})" stroke="${ink}" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">
    <path d="M-52 10 Q-78 9 -90 -12 Q-95 7 -82 19 Q-96 22 -101 37 Q-68 41 -52 20" fill="${color}"/>
    <path d="M-65 17 C-39 -3 -41 -29 -15 -39 L-16 -54 Q-3 -55 7 -43 C39 -50 63 -27 62 -6 C70 4 57 27 33 32 C-7 44 -30 17 -65 22Z" fill="${color}"/>
    <path d="M-44 19 Q-1 9 19 16 Q40 24 60 5 Q55 23 32 30 Q9 37 -10 29 Q-26 22 -44 19" fill="#fff8de" stroke="none"/>
    <path d="M-8 6 Q-37 15 -25 28 Q-6 30 6 15" fill="${color}"/>
    <path d="M-9 -31 Q4 -38 17 -34" stroke="white" opacity=".7" stroke-width="5" fill="none"/>
    <g fill="${ink}">${eye}</g><ellipse cx="27" cy="5" rx="8" ry="4.5" fill="#ff9781" stroke="none"/>
    <path d="M48 7 Q53 10 60 4" stroke-width="2.4" fill="none"/>
    ${other ? "" : hat}
    ${other ? "" : `<path d="M-27 -11 Q-9 -14 2 -22 L8 -10 Q-12 3 -28 3Z" fill="#ee6038"/><path d="M-24 -9 q-18 -11 -34 -7 l6 7 -9 7 Q-42 -5 -24 1Z" fill="#ffbd3e"/>`}</g>`;
  }
  function art(d) {
    const style = Object.hasOwn(inks, d.style) ? d.style : "温柔";
    const [ink, bg, sky, mist, water, deep, hot, paper] = inks[style];
    const done = ["rate", "done"].includes(d.state),
      back = ["expired", "cancelled"].includes(d.state);
    const end = done
      ? "已结算"
      : back
        ? "已退回"
        : d.state === "dispute"
          ? "复核中"
          : "进行中";
    const title = done
      ? {
          温柔: "一份顺路的心意",
          活泼: "今天，搭上啦！",
          利落: "顺路，已结算",
        }[style]
      : back
        ? {
            温柔: "下次再顺路吧",
            活泼: "下回再搭一程！",
            利落: "委托结束，已退回",
          }[style]
        : d.state === "dispute"
          ? "等一个答复"
          : "顺路的故事还在写";
    const sub = done
      ? d.switches
        ? "绕了个弯，还是找到了顺路的伙伴。"
        : "两只豚豚，替我们把小事记在心上。"
      : back
        ? "这一回，冻结的积分都退回啦。"
        : d.state === "dispute"
          ? "暂停结算，等待复核。"
          : "这趟互助还在继续，下一页待续。";
    const stamps = [
      "发起委托",
      ...(d.turns ? ["商量条件"] : []),
      ...(d.steps.some((e) => e.code === "LOCK") ? ["双方确认"] : []),
      end,
    ];
    const trees = Array.from(
      { length: 24 },
      (_, j) =>
        `<circle cx="${j * 24}" cy="${331 + 7 * Math.sin(j * 2)}" r="${14 + ((j * 13) % 11)}" fill="${water}"/>`,
    ).join("");
    const rails = Array.from(
      { length: 8 },
      (_, j) => `<path d="M${j * 80 - 40} 0l40 -24 40 24 M${j * 80} -24v24"/>`,
    ).join("");
    const birds = [0, 1, 2]
      .map(
        (i) =>
          `<path d="M0 0q7 -3 14 4q4 -8 13 -8" transform="translate(${97 + i * 27} ${242 - (i % 2) * 21}) scale(${1 - i * 0.19})" stroke="${ink}" fill="none" stroke-width="2.8" stroke-linecap="round"/>`,
      )
      .join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1440" viewBox="0 0 540 720" role="img" aria-label="饭搭豚豚日记匿名分享图" font-family="PingFang SC,Microsoft YaHei,sans-serif">
    <defs><linearGradient id="fdsky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${bg}"/><stop offset="1" stop-color="${sky}"/></linearGradient>
    <pattern id="dots16" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".85" fill="${ink}" opacity=".17"/></pattern></defs>
    <rect width="540" height="720" fill="${paper}"/><path fill="url(#fdsky)" d="M0 0H540V480H0Z"/>
    <g fill="${ink}"><g transform="translate(31 28)"><rect width="32" height="32" rx="10" fill="${ink}"/><path d="M11 10V8h10v2M6 15H26 M8 19h16l-2 6H10Z" stroke="${paper}" stroke-width="2.5" fill="none" stroke-linejoin="round"/></g>
    <text x="73" y="52" font-size="21" font-weight="800">饭搭</text><text x="125" y="51" font-size="14" font-weight="650" letter-spacing="2">FANDA</text>
    <text x="508" y="51" font-size="16" text-anchor="end" font-weight="600" letter-spacing="2">豚豚日记  /  ${style}</text>
    <path d="M32 76H508" stroke="${ink}" opacity=".42"/>
    <text x="270" y="148" text-anchor="middle" font-weight="900" font-size="47" letter-spacing="1">${title}</text>
    <text x="270" y="187" text-anchor="middle" font-size="18" letter-spacing="1">${sub}</text></g>
    <circle cx="362" cy="300" r="86" fill="${style === "利落" ? "#fffdf0" : hot}" opacity=".9"/>
    ${birds}
    <g fill="${paper}"><path d="M-20 260h84q23 -23 47 0h65l-29 6H-20Zm291 -4h65q19 -19 39 0h130l-44 5H287Z"/><path d="M384 224h48q25 -25 55 0h66v5H401Z"/></g>
    <path d="M0 284 Q67 237 147 290T305 296Q433 272 540 246V360H0" fill="${mist}"/>
    <g transform="translate(0 322)" stroke="${deep}" fill="none" stroke-width="3">${rails}<path d="M0 0H540M0 -24H540M0 5H540"/><path d="M80 7v35M240 7v35M400 7v35" stroke-width="12"/></g>${trees}
    <path d="M0 346 Q123 312 243 354 T540 336V500H0" fill="${mist}"/>
    <path d="M0 400 Q107 339 264 394T540 373V505H0" fill="${water}"/>
    <path d="M0 400 Q107 339 264 394T540 373V505H0" fill="url(#dots16)"/>
    <g stroke="${paper}" stroke-width="5" stroke-linecap="round"><path d="M26 362h33m15 0h52m336 -6h53M46 430h42m343 -12h54M80 448h53m167 -20h33"/></g>
    ${dolphin(189, 357, 1.31, -13, "#7ed8cd", ink, false, style)}
    ${dolphin(365, 389, -1.02, 15, "#91beea", ink, true, style)}
    <g transform="translate(285 303) rotate(8)" stroke="${ink}" stroke-width="3.6" stroke-linejoin="round"><path d="M-13 -11v-11q13 -9 26 0v11" stroke-width="5" fill="none"/><rect x="-35" y="-13" width="70" height="45" rx="11" fill="#ffbd42"/><rect x="-39" y="-16" width="78" height="17" rx="6" fill="#fff6db"/><path d="M-6 -16H6V32H-6Z" fill="#ed633b"/></g>
    <path d="M30 452Q94 415 153 449T295 450T443 455Q490 476 540 423V526H0V431Z" fill="${deep}"/>
    <path d="M0 478 Q53 440 137 481T294 480T434 481Q486 495 540 461V540H0Z" fill="${paper}"/>
    <g font-size="18" fill="${ink}" text-anchor="middle" font-weight="700">
    <path d="M75 546H465" fill="none" stroke="${water}" stroke-dasharray="5 6" stroke-width="2"/>
    ${stamps.map((label, i) => `<g transform="translate(${75 + (390 * i) / (stamps.length - 1)} 546)"><circle r="11" fill="${i === stamps.length - 1 ? hot : deep}"/><circle r="4" fill="${paper}"/><text y="42">${label}</text></g>`).join("")}
    </g><path d="M32 620H508" stroke="${ink}" opacity=".4" stroke-dasharray="5 5"/>
    <g fill="${ink}"><text x="32" y="660" font-size="20" font-weight="700">一顿饭，一段顺路的故事。</text>
    <text x="32" y="690" font-size="14">校园互助  ·  ${d.sample ? "模拟样例" : "虚拟订单"}  ·  匿名分享</text>
    <g transform="translate(460 659) rotate(-12)" text-anchor="middle" fill="none" stroke="${hot}"><circle r="41" stroke-width="2"/><circle r="35" stroke-dasharray="2 2"/><text y="-6" font-size="12" stroke="none" fill="${hot}" font-weight="700">FANDA</text><path d="M-24 0H24"/><text y="21" font-size="17" fill="${hot}" stroke="none" font-weight="800">顺路</text></g></g></svg>`;
  }
  return { art, dolphin };
})();
