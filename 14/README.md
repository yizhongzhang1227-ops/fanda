# T02 第 14 题　饭搭 · 互评信用

**[打开完整交互网页，直达第 14 题](https://yizhongzhang1227-ops.github.io/fanda/#credit)**　·　[直接播放本题实录](https://yizhongzhang1227-ops.github.io/fanda/14/Fanda-14.mp4)

首次进入会加载浏览器内的 Python 环境。仅用虚构信息。网页把数据保存在当前浏览器，支持同机双角色，助手按顺序报价。原始 Python 工程保留多线程报价、独立手机配对和可选模型接口。实录使用原始工程。

**[观看或下载第 14 题独立演示](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/14/Fanda-14.mp4)**　·　[源码 4f7212e](https://github.com/yizhongzhang1227-ops/fanda/tree/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9)　·　[启动步骤](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/README.md)

[一页信用规则](guide.pdf)

[原始工程 ZIP](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/release/Fanda-1.0.1.zip)　·　[含整合宣传图的工程](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/release/Fanda-1.0.1-poster.zip)　·　[操作手册](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/release/guide.pdf)　·　[整合验证](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/docs/verification.md)

## 演示定位

| 视频时段 | 验收项 | 复核结果 |
|---|---|---|
| 01:12–02:17 | 完成后双方互评 | 第一方提交后发单人仍为 70 分，不可见对方打分。双评后详情显示两条评价，后台同单两行的评分方向相反。 |
| 00:55–02:25 | 算出履约率和信用分，规则对所有人公开 | 无有效接单记录按初始履约率 70% 得 49 分，收到 4 星得 24 分，合计 73。试算页列出有效履约记录和评价数量。 |
| 02:25–03:16 | 识别刷分（同两人反复互评等） | 初始 10 笔暂缓。重复组的单笔修改使总数降至 7，集中组降至 6。循环组展示三人互助闭环。还原后两套信用分 42 项核对一致。 |

## 项目、复演与技术引用

饭搭互评信用｜为了让双方独立评价，放款后两人各自打分，双评前互不可见。演示中发单人收到四星后，信用由 70 变为 73。评委可打开「互助信用」复算 220 笔模拟订单，分别改动重复互评、循环互评和集中好评中的一条记录，观察整组暂缓数变化。命中仅提示复核，信用限互助场景使用。离线规则计算，Codex 辅助开发 [1]，版本 4f7212e。

## 版本与启动

饭搭 Fanda 1.0.1，选手 SAIG-047，T02。演示使用[固定版本源码](https://github.com/yizhongzhang1227-ops/fanda/tree/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9)。下载后完整解压，在工程根目录执行 `python3 -B app/fanda.py --open`。应用仅需 Python 3.9 以上标准库和现代浏览器。建议使用新数据目录。演示为一台电脑上操作两位虚拟角色，交易与测试互相隔离。

## 互评与信用如何计算

放款后双方各打 1 至 5 星，每人每单限一次。第一份评价写入 SQLite，双评前不公开对方星级和评语。补评按原订单编号和版本绑定，不改变另一笔冻结。

**信用规则一页说明**　见同目录 [guide.pdf](guide.pdf)。履约分为有效履约率乘 70，互评分为收到的有效平均星级乘 6。用未截断的值相加，最后四舍五入。缺少有效接单记录时按 70% 起算，无星级按 3.5 星起算，初值 70。已放款为完成，只有人工明确认定接单人未履约才计失败。取消与普通退款不进分母。

## 现场复演

1. 进入「互助信用」查看小满初值 70，再查看计分规则。在「双端演示」委托香菇蒸饺。双方确认交接、完成送达与本人收餐。
2. 接单人先给发单人 4 星。回到小满的信用页，仍是 70 分，无法看到另一方打分。小满给出 5 星，刷新验证草稿恢复，提交后打开详情。双方互见评分，发单人按 49 + 4 × 6 得 73 分。
3. 进入「样本复算」切换虚构角色，查看有效履约单数、应履约单数、收到星数及各分项。220 笔模拟订单与实操订单分离。命中异常的整组订单暂缓计入履约与星级，重叠去重，不直接认定违规。
4. 「异常识别」列出三类。S211–S213 为同两人 7 天内 3 笔互给五星。S214–S216 为 24 小时内三人循环互给五星。S217–S220 为同一接单人 10 分钟内收到 4 位不同发单人的五星。分别把一条五星改四星，每次从原始样本开始，暂缓总数由 10 降至 7、7、6，恢复后重回 10。
5. 比对后台评分方向与时间。用 tools/check_credit.py 在同一组异常标记上独立复算信用，两组数据各 21 人，逐人核对 42/42。此项验证的是计分算式，异常识别另用样本变化核验。

## 证据与限制

五图依次展示接单人先评价、双评后分数、异常分组、同单两行评分与两组信用复算。后台材料直接只读查询 tr_rating、tr_deal 和 tr_examples。评分均为虚构示例，信用仅限饭搭互助使用，不对外提供真实个人信用查询。

## 三轮专项复测

- 第1轮 · 芋泥麻薯先由接单方打2星，发单人跨单补评4星，随机修改三类异常样本。发单人信用预期与实际均为61分。两组信用核对 42/42，三类样本改分后暂缓数分别为 7、7、6，恢复均回到 10。
- 第2轮 · 豌豆黄先由接单方打5星，发单人跨单补评4星，随机修改三类异常样本。发单人信用预期与实际均为79分。两组信用核对 42/42，三类样本改分后暂缓数分别为 7、7、6，恢复均回到 10。
- 第3轮 · 玉米排骨饭先由接单方打4星，发单人跨单补评1星，随机修改三类异常样本。发单人信用预期与实际均为73分。两组信用核对 42/42，三类样本改分后暂缓数分别为 7、7、6，恢复均回到 10。

上述三轮使用不同的隔离库，菜单、限额、评分和被修改的样本来自随机实测。它们与独立演示片的订单分开。首轮演练发现公开信用规则与实际排序次序不一致，已修订为总分优先，同分再比偏好、绕行和编号。测试脚本曾误取前一标签响应，修正等待条件后重新执行。交付版本另有三轮浏览器回归记录，见源码 evidence/run-1.json 至 run-3.json。

## 技术、模型与来源

Python 标准库、SQLite 事务、JavaScript 浏览器界面。实际演示使用本地规则，关闭可选协商模型及隐私分类服务，无外部推理调用或权重加载。开发与测试由 OpenAI Codex [1] 辅助，不将工具介绍当作本次使用某个底层模型的证据。旁白采用 macOS 系统普通话 Tingting [2]，用 Playwright [3] 记录本机浏览器操作，FFmpeg [4] 合成带字幕的影片。交易、界面、样例与只读查询取自本项目；画面中的公开代码记录用于核对版本。

[1] OpenAI (2025). [Introducing Codex](https://openai.com/index/introducing-codex/).

[2] Apple (2026 年查阅). [Change the voice your Mac uses to speak text](https://support.apple.com/guide/mac-help/change-the-voice-your-mac-uses-to-speak-text-mchlp2290/mac). macOS 27.2.1，say，Tingting。

[3] Microsoft (2026 年查阅). [Playwright documentation](https://playwright.dev/docs/intro). Playwright 1.62.1。

[4] FFmpeg Developers (2026 年查阅). [FFmpeg documentation](https://ffmpeg.org/documentation.html). FFmpeg 9.0。

## 前端操作与后台核验

### 1　前端实测

[![第 14 题 前端图 1](front1.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/14/front1.png)

### 2　前端实测

[![第 14 题 前端图 2](front2.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/14/front2.png)

### 3　前端实测

[![第 14 题 前端图 3](front3.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/14/front3.png)

### 4　后端实测

[![第 14 题 后端图 4](back1.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/14/back1.png)

### 5　后端实测

[![第 14 题 后端图 5](back2.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/14/back2.png)

本片 SHA-256　`75a89fcebb3b1c6c26edd73a00a8913f2c2b0dc4d2633e57e04ce37e3c5869a2`
