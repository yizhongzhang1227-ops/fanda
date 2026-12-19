# T02 第 11 题　饭搭 · A2A 互助单

**[打开完整交互网页，直达第 11 题](https://yizhongzhang1227-ops.github.io/fanda/#demo)**　·　[直接播放本题实录](https://yizhongzhang1227-ops.github.io/fanda/11/Fanda-11.mp4)

首次进入会加载浏览器内的 Python 环境。仅用虚构信息。网页把数据保存在当前浏览器，支持同机双角色，助手按顺序报价。原始 Python 工程保留多线程报价、独立手机配对和可选模型接口。实录使用原始工程。

**[观看或下载第 11 题独立演示](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/11/Fanda-11.mp4)**　·　[源码 4f7212e](https://github.com/yizhongzhang1227-ops/fanda/tree/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9)　·　[启动步骤](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/README.md)

[FD-A2A 消息协议与 JSON 示例](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/docs/protocol.md)

[原始工程 ZIP](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/release/Fanda-1.0.1.zip)　·　[含整合宣传图的工程](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/release/Fanda-1.0.1-poster.zip)　·　[操作手册](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/release/guide.pdf)　·　[整合验证](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/docs/verification.md)

## 演示定位

| 视频时段 | 验收项 | 复核结果 |
|---|---|---|
| 01:06–01:22 | 我的豚豚把一句话拆成任务卡（要什么、送到哪、几点前、愿意付多少跑腿费） | 任务卡显示鲜虾馄饨、梅园食堂到图书馆总馆、12:20、5 积分上限。三项授权勾选后可提交。 |
| 01:22–01:46 | 按协议发给附近同学的豚豚；对方豚豚按主人预设规则先筛，再问主人愿不愿意接 | 原单继续匹配。后台快照可见三位候选收到独立邀请并各自报价，递补者点头后仍等待发单人确认。 |
| 01:37–02:21 | 双方豚豚确认价格、时间、地点，完成后互评 | 双方确认 11:43 在图书馆总馆交接。实际支付 3 积分、退差 2 积分。双方提交后四星与五星评价同时展示。 |
| 00:42–00:58 | 写一份豚豚之间的消息格式（JSON）文档，可参考开放的 A2A 协议 | 报价样例展示消息编号、订单号、发送方、接收方、回复关联、时间与积分。149–158 秒还可核对同构的实际报价消息。 |

## 项目、复演与技术引用

同学在图书馆想请人带饭，最怕四处询问，还不知道谁真正愿意接。饭搭把一句话拆成餐品、地点、时限和积分。看双端实录，首位婉拒后沿用原单递补，双方本人确认才交接，收餐后转出 3 积分、退差 2 积分，最后互评。可按同一单号查三位助手的报价和账本。单机模拟 20 位同学，运行用本地规则及 SQLite，开发用 Codex [1]。版本 4f7212e。

[查看本次演示的源码](https://github.com/yizhongzhang1227-ops/fanda/tree/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9)　·　[运行说明](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/README.md)　·　代码版本 `4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9`

解压项目，在工程根目录使用 Python 3.9 或以上版本，执行 `python3 -B app/fanda.py --open`。使用浏览器进入饭搭。应用默认在本机运行，业务演示无需外部模型。所有角色、路径和积分均为模拟，不接真实支付，不使用真实学生身份，不代表校方服务。

## 按同一单号验收

1. 打开「双端演示」。填入「从梅园食堂带一份鲜虾馄饨到图书馆，十二点二十前，最多五积分」。检查任务卡中的餐品、取餐点、图书馆总馆、12:20 和 5 积分上限。模拟钟从 11:35 开始。
2. 逐项选择公开交接点、征求见面意愿和冻结积分。缺一项，页面不能发单。服务器保存本次授权后才开始匹配。候选人的路线、时间窗、意愿、信用和积分条件在本机核对，最多三位候选助手并发提出建议。
3. 在右侧点「用电脑接单」，先婉拒一次，再连接递补者。接单人点击愿意接单后，发单人仍需本人确认。片中双方约定 11:43 在图书馆总馆交接，报酬 3 积分。时间和报酬取决于当次的模拟档案。
4. 点「已送达」，积分仍冻结。本人确认收餐后，3 积分转给接单人，2 积分差额退回。接单人给四星，发单人给五星。单方评价期间对方不可见，双评后可互看。
5. 点「本单日记」复查回谈。在后端第一图核对三个报价的发信方与订单号，在第二图核对交接、积分流水和两条评价。用工程内 [tools/report.py](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/tools/report.py) 也可生成本机订单与积分报告。

## 消息与复现

[FD-A2A 3.0 消息格式、JSON 示例、状态流转及权限表](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/docs/protocol.md) 随交付工程提供。v 为协议版本，id 在同一订单内唯一，order 关联整单，replyTo 指向前序消息。OFFER 和 INTENT 只能建议条件，PROPOSED、LOCK、RECEIPT 由本人操作。SETTLED 后方可互评。

这是同一台电脑内的两种角色视角。发单助手和候选助手通过本机服务交换结构化消息，同批报价使用不同工作线程。未部署跨平台智能体网络。并发校验可在 [tests/test_unified.py](https://github.com/yizhongzhang1227-ops/fanda/tree/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/tests/test_unified.py) 中查找 test_simultaneous_quotes_and_stable_order。

## 三轮独立复测

每轮另使用全新空库，演练首批三人全部婉拒、再递补、双方确认、交接、付款、互评、刷新和服务重启。下表中的订单与影片的单次婉拒案例分开运行。额外配对使用两个独立的触控浏览器会话，不代表实体手机验证。

| 轮次 | 虚拟订单号 | 婉拒次数 | 接单批次 | 放款积分 | 双评后信用分 |
|---|---|---:|---:|---:|---:|
| 1 | FD3-007A844B41 | 3 | 2 | 3 | 73 |
| 2 | FD3-645F58B279 | 3 | 2 | 3 | 73 |
| 3 | FD3-DF44FBF875 | 3 | 2 | 3 | 73 |

按 [浏览器复测说明](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/qa/README.md) 配置 Node 和 Playwright 后，在工程目录执行 `node qa/browser.cjs`。另可用 `python3 -B qa/check.py` 重跑离线业务检查。

## AI 使用与引用

本片的任务解析、筛选、报价与结算采用 Python 本地规则，记录保存在 SQLite。关闭外部模型调用，不加载模型权重。项目另有兼容接口和可选赛事分类通道 [3]，接口请求名 deepseek-v4.1-flash-1214，不是本次实录的推理来源，未独立核验网关权重。工程中如有单独的联网测试记录，与本片的离线演示分开阅读。

使用 OpenAI Codex [1] 辅助开发、编写测试与录屏脚本。普通话旁白使用 macOS Tingting 语音 [2]。Chrome 系浏览器自动操作，前端截图来自应用，后端图由本题演示库的只读查询生成。地图、角色和数字均为虚构样例，豚豚形象仅限本题，不作其他商用。

[1] OpenAI (2025). [Introducing Codex](https://openai.com/index/introducing-codex/).

[2] Apple. [Have your Mac speak text that’s on the screen](https://support.apple.com/guide/mac-help/mh27448/mac). macOS 语音功能说明。

[3] DeepSeek. [Chat Completions API](https://api-docs.deepseek.com/api/create-chat-completion/). 仅作可选接口格式参考。

## 前端操作与后台核验

### 1　前端实测

[![第 11 题 前端图 1](front1.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/11/front1.png)

### 2　前端实测

[![第 11 题 前端图 2](front2.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/11/front2.png)

### 3　前端实测

[![第 11 题 前端图 3](front3.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/11/front3.png)

### 4　后端实测

[![第 11 题 后端图 4](back1.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/11/back1.png)

### 5　后端实测

[![第 11 题 后端图 5](back2.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/11/back2.png)

本片 SHA-256　`699b0d20cc188b9511e8bb6a1a8ebb59378481193329570a9aa3844a17901100`
