const { chromium } = require("playwright"),
  { spawn, execFileSync } = require("child_process"),
  fs = require("fs"),
  path = require("path"),
  assert = require("node:assert/strict");
if (process.env.QA_LAN !== "1")
  throw Error("LAN QR verification needs QA_LAN=1 on a trusted test network.");
const r = Number(process.argv[2]),
  out = fs.mkdtempSync(
    path.join(
      fs.mkdirSync("reports", { recursive: true }) || path.resolve("reports"),
      "lan" + r + "-",
    ),
  ),
  port = 20330 + r * 3,
  base = "http://127.0.0.1:" + port + "/";
let b,
  s,
  p,
  o,
  h,
  results = { round: r, steps: [], ok: false };
const log = (k, v = true) => {
  console.log(k, v);
  results.steps.push({ k, v });
};
const btn = (p, name) =>
  p
    .getByRole("button", { name, exact: typeof name === "string" })
    .first()
    .click();
const q = (p, s) => p.locator(s).first();
const root = path.resolve(process.argv[3] || ".");
console.log(out);
async function qr(p, sel) {
  let el = q(p, sel + " svg");
  await el.waitFor();
  const bitmap = await el.screenshot();
  const text = execFileSync(
    process.env.PYQA || "python3",
    [
      "-c",
      "import zxingcpp,sys,io;from PIL import Image; qr=zxingcpp.read_barcode(Image.open(io.BytesIO(sys.stdin.buffer.read())));assert qr;print(qr.text)",
    ],
    {
      input: bitmap,
      env: { ...process.env, PYTHONPATH: process.env.PYTHONPATH || "" },
    },
  )
    .toString()
    .trim();
  const u = new URL(text);
  assert.equal(u.protocol, "http:");
  assert.equal(+u.port, port + 1);
  assert(u.hash.startsWith("#pair="));
  assert(u.hostname.match(/^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/));
  return u;
}
async function pair(j, uri) {
  await j.goto(uri.href);
  await j.waitForFunction(
    () =>
      !location.hash.includes("pair=") &&
      document.querySelector("#top")?.innerText,
  );
  assert(!j.url().includes("pair="));
}
(async () => {
  s = spawn("python3", ["-B", "app/fanda.py"], {
    cwd: root,
    env: {
      ...process.env,
      FD3_PORT: String(port),
      FD3_DATA: path.join(out, "db"),
      JIEXIAN_OFFLINE: "1",
      FANDA_MODEL: "",
      FANDA_API_URL: "",
      FANDA_API_KEY: "",
    },
  });
  await new Promise((ok, no) => {
    s.stdout.once("data", ok);
    s.once("exit", () => no(Error("startup")));
  });
  b = await chromium.launch({
    headless: true,
    executablePath:
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  });
  p = await b.newPage({ viewport: { width: 1366, height: 940 } });
  const touch = {
    viewport: { width: [390, 375, 414][r - 1], height: 860 },
    isMobile: true,
    hasTouch: true,
  };
  o = await b.newPage(touch);
  h = await b.newPage(touch);
  for (const a of [p, o, h]) {
    a.setDefaultTimeout(8200);
    a.on("pageerror", (e) => (results.error = e.message));
  }
  await p.goto(base + "#overview");
  await btn(p, "手机发单");
  await p.click("#mobileQR");
  let inv = await qr(p, "#requestQR");
  assert.equal(inv.pathname, "/mobile");
  await pair(o, inv);
  await o.waitForSelector("#brief");
  log("发单码实际解码、局域网连接、清除地址片段");
  const menu = ["海苔饭团", "小米粥", "虾仁蒸饺"][r - 1];
  await q(o, "#brief").fill("帮我带一份" + menu);
  await o.getByText(menu, { exact: true }).first().waitFor();
  for (let f of ["#jxPlace", "#jxMeet", "#jxPay"]) await o.check(f);
  await o.click("#delegate");
  await o.waitForSelector("#order");
  await p.goto(base + "#room");
  await p.reload();
  await btn(p, "接单演示");
  await btn(p, "生成接单码");
  let j = await qr(p, "#matrix");
  assert.equal(j.pathname, "/peer");
  await pair(h, j);
  await btn(h, "愿意接单");
  await btn(o, "确认这次交接");
  await btn(h, "已送达");
  await btn(o, /确认收餐并转出/);
  await o.getByText("交接完成，积分已结算").first().waitFor();
  log("接单码实际解码、局域网接单与放款", menu);
  await btn(o, "本单日记");
  await o.waitForSelector("#jr-orders");
  await o.reload();
  await o.waitForSelector("#jr-orders");
  await o.click("[data-jump]");
  await o.screenshot({ path: path.join(out, "mobile.png") });
  const supported = await o.evaluate(() => [
    window.isSecureContext,
    typeof navigator.share,
  ]);
  log("安全上下文与原生分享能力", supported);
  if (supported[1] === "undefined") {
    const dl = o.waitForEvent("download");
    await o.click("[data-share]");
    const f = await dl;
    await f.saveAs(path.join(out, "fallback.png"));
    const buf = fs.readFileSync(path.join(out, "fallback.png"));
    assert.equal(buf.readUInt32BE(16), 1080);
    assert.equal(buf.readUInt32BE(20), 1440);
    log("点击分享，原生接口不可用时自动保存匿名图片");
  }
  const other = await b.newPage(touch);
  await other.goto(j.href);
  await other.waitForTimeout(650);
  assert.equal(await other.locator("#order").count(), 0);
  assert(!other.url().includes("pair="));
  log("重复领取接单码被拒");
  await p.goto(base + "#overview");
  await p.reload();
  await btn(p, "发单已连接");
  await btn(p, "解除发单手机");
  await o.reload();
  await o.waitForTimeout(650);
  assert.equal(await o.locator("#jr-orders").count(), 0);
  log("解除发单配对后不再可读");
  assert(!results.error);
  results.ok = true;
})()
  .catch(async (e) => {
    console.log("QR test failed; review the last successful step");
    for (const a of [p, o, h])
      if (a)
        console.log(
          (await a.locator("body").innerText())
            .replace(/https?:[^ \n]*/g, "[url]")
            .slice(0, 130),
        );
    process.exitCode = 1;
  })
  .finally(async () => {
    if (b) await b.close();
    if (s && !s.exitCode) s.kill();
    fs.writeFileSync(
      path.join(out, "result.json"),
      JSON.stringify(results, null, 2),
    );
  });
