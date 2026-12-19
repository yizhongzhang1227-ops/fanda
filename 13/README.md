# T02 第 13 题　饭搭 · 担保结算

**[打开完整交互网页，直达第 13 题](https://yizhongzhang1227-ops.github.io/fanda/#escrow)**　·　[直接播放本题实录](https://yizhongzhang1227-ops.github.io/fanda/13/Fanda-13.mp4)

首次进入会加载浏览器内的 Python 环境。仅用虚构信息。网页把数据保存在当前浏览器，支持同机双角色，助手按顺序报价。原始 Python 工程保留多线程报价、独立手机配对和可选模型接口。实录使用原始工程。

**[观看或下载第 13 题独立演示](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/13/Fanda-13.mp4)**　·　[源码 4f7212e](https://github.com/yizhongzhang1227-ops/fanda/tree/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9)　·　[启动步骤](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/README.md)

[担保状态流转图](guide.pdf)　·　[本片虚拟积分明细](ledger.csv)

[原始工程 ZIP](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/release/Fanda-1.0.1.zip)　·　[含整合宣传图的工程](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/release/Fanda-1.0.1-poster.zip)　·　[操作手册](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/release/guide.pdf)　·　[整合验证](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/docs/verification.md)

## 演示定位

| 视频时段 | 验收项 | 复核结果 |
|---|---|---|
| 01:06–01:45 | 下单时冻结跑腿费，确认收到后放款 | 发单后余额从 100 变为可用 94、冻结 6。本人确认后按约放款 3 分、退回 3 分，冻结归零。 |
| 01:55–02:59 | 超时没接单自动退回，有争议转人工 | 复核期间 6 分保持冻结。第一笔争议全额退回，下一笔无人接单也自动退回。视频省去等待，后台显示超时单实际用时和退回记录。 |
| 01:36–01:55 | 每单有完整账目流水 | 冻结、差额退回、解冻放款、收到积分共四行。各方可用与冻结变动相加为零，实际放款和退差各 3 分。 |

## 项目、复演与技术引用

饭搭担保结算｜先冻结六分，实际只花三分，少掉的三分去哪了？在双端演示里委托一份黄焖鸡米饭，发单人确认收餐后按约放款并退差。模拟裁判能处理交接争议，未确认到期自动退回。打开「积分担保」可调整单笔和每日上限，按原单号导出流水。三轮实等超时均全额退回。全程使用虚拟积分与本地规则，不接真实支付。Codex 辅助开发 [1]，版本 4f7212e。

## 版本与启动

饭搭 Fanda 1.0.1，选手 SAIG-047，T02。演示使用[固定版本源码](https://github.com/yizhongzhang1227-ops/fanda/tree/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9)。下载后完整解压，在工程根目录执行 `python3 -B app/fanda.py --open`。应用仅需 Python 3.9 以上标准库和现代浏览器。建议使用新数据目录。演示为一台电脑上操作两位虚拟角色，交易与测试互相隔离。

## 冻结和放款如何区分

发单时由本人逐一同意公开交接点、询问见面意愿和冻结积分。后端在同一事务内写入委托、请求回执、初始担保及流水。只有本人收餐确认或人工复核裁定放款时，才转出实际积分。重复请求无法重复冻结。所有角色合计，可用变动与冻结变动之和应等于零。

**状态流转图**　见同目录 [guide.pdf](guide.pdf)。单笔默认 50 分、可设 1 至 50 分，每日默认 100 分、可设 1 至 500 分。下单日按北京时间计算。冻结占用当日额度，退回部分释放额度。个人偏好还有独立的预算上限。

## 现场复演

1. 进入「积分担保」，把单笔上限设为 8 分、每日上限设为 20 分，刷新核对。也可将单笔降到 4 分，尝试提交 6 分委托，验证额度不足时不扣分。调回 8 分后继续。
2. 在「双端演示」输入「帮我带一份黄焖鸡米饭」。使用出厂地点和个人偏好，勾选三项授权。初始 100 分变成 94 可用、6 冻结。双方核对后同意，接单人报告送达，发单人亲自确认收餐。本次实录报酬 3 分，退差 3 分，可用余额为 97 分。
3. 账单中点「导出明细」，用订单号检查冻结、差额退回、解冻放款和收到积分四条流水。接单人余额不向发单人展示。
4. 第二单改用「素三鲜饺子」。报告送达后选「餐品不符」，保持冻结。刷新后由电脑端模拟裁判根据双方协商一致全额退回。第三单为「芋泥包」，启用 30 秒演示超时，双方未完成确认，系统到期全退。片中省略等待，末尾只读查询列出实际用时。
5. 打开「积分担保」重新对账。本次实录三笔结清，主账户最终可用 97 分、冻结 0 分。独立结算演练分账，不计入这三笔。

## 证据与限制

五图按顺序展示冻结、退差与导出、人工复核、同单后台流水和三笔汇总。第一张后台图由 tools/report.py 直接只读查询，第二张按订单号连接 tr_deal 和 tr_ledger，画面列出实际查询与汇总。虚构账户不涉及任何真实客户或支付资料。裁定角色由同机操作者模拟，未接独立仲裁服务。

## 三轮专项复测

- 第1轮 · 鲜菇鸡汤无人确认，芋泥麻薯本人收餐，争议由两端分别发起。自然超时30秒全退，正常单放款3分退差3分，裁定退款与放款分别通过，最终冻结为零。
- 第2轮 · 番茄蛋炒饭无人确认，豌豆黄本人收餐，争议由两端分别发起。自然超时30秒全退，正常单放款3分退差3分，裁定退款与放款分别通过，最终冻结为零。
- 第3轮 · 香酥鸡排无人确认，玉米排骨饭本人收餐，争议由两端分别发起。自然超时31秒全退，正常单放款3分退差3分，裁定退款与放款分别通过，最终冻结为零。

上述三轮使用不同的隔离库，菜单、限额、评分和被修改的样本来自随机实测。它们与独立演示片的订单分开。测试时还核对了单笔和每日限额不足的拒单结果，未发生额外扣分。交付版本另有三轮浏览器回归记录，见源码 evidence/run-1.json 至 run-3.json。

## 技术、模型与来源

Python 标准库、SQLite 事务、JavaScript 浏览器界面。实际演示使用本地规则，关闭可选协商模型及隐私分类服务，无外部推理调用或权重加载。开发与测试由 OpenAI Codex [1] 辅助，不将工具介绍当作本次使用某个底层模型的证据。旁白采用 macOS 系统普通话 Tingting [2]，用 Playwright [3] 记录本机浏览器操作，FFmpeg [4] 合成带字幕的影片。交易、界面、样例与只读查询取自本项目；画面中的公开代码记录用于核对版本。

[1] OpenAI (2025). [Introducing Codex](https://openai.com/index/introducing-codex/).

[2] Apple (2026 年查阅). [Change the voice your Mac uses to speak text](https://support.apple.com/guide/mac-help/change-the-voice-your-mac-uses-to-speak-text-mchlp2290/mac). macOS 27.2.1，say，Tingting。

[3] Microsoft (2026 年查阅). [Playwright documentation](https://playwright.dev/docs/intro). Playwright 1.62.1。

[4] FFmpeg Developers (2026 年查阅). [FFmpeg documentation](https://ffmpeg.org/documentation.html). FFmpeg 9.0。

## 前端操作与后台核验

### 1　前端实测

[![第 13 题 前端图 1](front1.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/13/front1.png)

### 2　前端实测

[![第 13 题 前端图 2](front2.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/13/front2.png)

### 3　前端实测

[![第 13 题 前端图 3](front3.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/13/front3.png)

### 4　后端实测

[![第 13 题 后端图 4](back1.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/13/back1.png)

### 5　后端实测

[![第 13 题 后端图 5](back2.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/13/back2.png)

本片 SHA-256　`af9c2e4ece6a60c2dd5f4a4335e21895a1240de58c1454f37752d037d55405fa`
