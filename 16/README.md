# T02 第 16 题　饭搭 · 豚豚日记

**[打开完整交互网页，直达第 16 题](https://yizhongzhang1227-ops.github.io/fanda/#diary)**　·　[直接播放本题实录](https://yizhongzhang1227-ops.github.io/fanda/16/Fanda-16.mp4)

首次进入会加载浏览器内的 Python 环境。仅用虚构信息。网页把数据保存在当前浏览器，支持同机双角色，助手按顺序报价。原始 Python 工程保留多线程报价、独立手机配对和可选模型接口。实录使用原始工程。

**[观看或下载第 16 题独立演示](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/16/Fanda-16.mp4)**　·　[源码 4f7212e](https://github.com/yizhongzhang1227-ops/fanda/tree/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9)　·　[启动步骤](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/README.md)

[三篇日记样例与三张匿名图](https://github.com/yizhongzhang1227-ops/fanda/tree/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/examples)　·　[本片导出的匿名图](diary.png)

[原始工程 ZIP](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/release/Fanda-1.0.1.zip)　·　[含整合宣传图的工程](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/release/Fanda-1.0.1-poster.zip)　·　[操作手册](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/release/guide.pdf)　·　[整合验证](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/docs/verification.md)

## 演示定位

| 视频时段 | 验收项 | 复核结果 |
|---|---|---|
| 00:59–02:18 | 主人设定豚豚性格，豚豚说话风格前后一致 | 原单是活泼型。三次切换改变叙述方式和插画，婉拒、回谈、交接时间及积分保持一致。 |
| 01:15–01:53 | 两只豚豚商量的过程整理成“豚豚日记”给主人看 | 同一订单的日记保留两位临时搭子、回谈及婉拒经过。逐条核对按原单序号展示事件、条件和结算。 |
| 02:18–02:33 | 日记可一键分享成图片 | 浏览器导出 1080 × 1440 活泼型匿名分享图。图中仅保留概括、阶段及插画，未显示餐品、时间、地点、姓名、订单号或积分数。 |

## 项目、复演与技术引用

[可复现代码 · 4f7212e](https://github.com/yizhongzhang1227-ops/fanda/tree/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9)　·　饭搭 1.0.1　·　武汉市青年卡 · 豚豚

第一位搭子婉拒后，下一位怎么谈妥的？饭搭按同一笔虚拟订单的真实事件写成豚豚日记。先在「我的助手」选活泼，再从本单日记切换温柔、利落，时间与积分不变。点击逐条核对可追溯原单，另能保存匿名分享图。附三篇样例。日记使用本地句式和矢量绘图，Codex [1] 辅助开发。仅供本题模拟演示，版本 4f7212e。

## 运行方式

完整下载并解压上述版本，使用 Python 3.9 或更高版本。在项目目录运行 `python3 -B app/fanda.py --open`，或者在 Mac 双击启动脚本。应用默认在本机端口 18616 运行，保持服务窗口打开。使用虚构人物、校园示意点位和虚拟积分。全部视频操作在同一台电脑的浏览器中完成。

## 跟着一份菌菇汤面复演

1. 在「我的助手」选择活泼型，保存并刷新。打开「双端演示」，发起「帮我带一份菌菇汤面」。授权公开点位、询问见面意愿和冻结积分。
2. 第一位搭子点击「这次不方便」，递补后由第二位点击愿意接单。发单人确认交接，接单人报告送达，最后发单人确认收餐。
3. 打开「本单日记」，点击「逐条核对」，按序号核对第一位婉拒、第二位回复和双方本人确认。屏幕左侧为记录时钟，约定的交接时间采用模拟校园时钟。
4. 在同一笔单上预览三种性格。温柔型会解释缘由，活泼型多用短句回应，利落型直接说明动作。对方自己的语气、交接时刻和积分保持原样。修改默认设置只影响下一单。
5. 点击「保存分享图」获取 1080 × 1440 的 PNG。匿名图片仅使用概括和进度，不带双方姓名、餐品、时间、地点、单号或积分明细。本片实测本机下载，没有代为向他人发送，也未验证手机原生分享。

## 三篇独立样例

| 情境 | 完整日记 | 匿名分享图 |
|---|---|---|
| 温柔 · 两轮谈妥 | [查看日记](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/examples/sample-0.png) | [查看分享图](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/examples/card-0.png) |
| 活泼 · 婉拒后递补 | [查看日记](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/examples/sample-1.png) | [查看分享图](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/examples/card-1.png) |
| 利落 · 复核后退回 | [查看日记](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/examples/sample-2.png) | [查看分享图](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/examples/card-2.png) |

## 前后端证据

- 前端三图依次展示主人保存性格、两位搭子的回谈顺序、原单语气及分享预览。
- 两幅后台图来自同一订单数据库的只读查询。按 fd_orders.data 中的事件序号复核交涉和日记，再与 tr_deal 中的冻结、放款与退差核对。日记仅提取入选方案，原始编号可能不连续。

## 该题三轮测试

以下订单分别来自新建的隔离测试库。用于视频的复演另开一笔虚构订单，单号不会和下表相同。

| 场景 | 观察结果 |
|---|---|
| 温柔型 · 请你从桂园食堂带一份番茄炒蛋饭，十二点一刻前送到梅园宿舍区，最多5积分 | FD3-C6D2DF0640 实际回谈 1 轮，日记 10 条，三种预览的条件一致，各导出 1080 × 1440 PNG，原单性格不变。 |
| 活泼型 · 麻烦你从桂园食堂带一份牛肉米粉，十二点半前送到梅园宿舍区，最多5积分 | FD3-84587A0B8D 实际回谈 2 轮，日记 14 条，三种预览的条件一致，各导出 1080 × 1440 PNG，原单性格不变。 |
| 利落型 · 麻烦你从桂园食堂带一份玉米饼，四十分钟内送到梅园宿舍区，最多5积分 | FD3-F84A7CCDFA 实际回谈 5 轮，日记 22 条，三种预览的条件一致，各导出 1080 × 1440 PNG，原单性格不变。 |

## 技术、AI 与限制

记录来自本机 Python 服务与 SQLite 事件。日记使用事件映射和预设中文句式，匿名图片使用 SVG、Canvas。没有调用外部大模型生成日记，也没有把全部内部聊天交给第三方。图中的豚豚由本题矢量绘图代码绘制，形象仅用于本题，不得另作商用。

OpenAI Codex [1] 辅助开发与编排实测。普通话旁白使用 Apple macOS 27.2.1 的 Tingting 系统语音 [2]，Playwright 1.62.1 驱动 Chromium 浏览器录制，使用 FFmpeg 编码与合成字幕 [3]。

## 参考资料

[1] OpenAI (2025). [Introducing Codex](https://openai.com/index/introducing-codex/).

[2] Apple. [Change the voice your Mac uses to speak text](https://support.apple.com/guide/mac-help/change-the-voice-your-mac-uses-to-speak-text-mchlp2290/mac).

[3] Microsoft. [Playwright Page API](https://playwright.dev/docs/api/class-page). FFmpeg Project. [FFmpeg Documentation](https://ffmpeg.org/ffmpeg.html).

## 前端操作与后台核验

### 1　前端实测

[![第 16 题 前端图 1](front1.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/16/front1.png)

### 2　前端实测

[![第 16 题 前端图 2](front2.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/16/front2.png)

### 3　前端实测

[![第 16 题 前端图 3](front3.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/16/front3.png)

### 4　后端实测

[![第 16 题 后端图 4](back1.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/16/back1.png)

### 5　后端实测

[![第 16 题 后端图 5](back2.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/16/back2.png)

本片 SHA-256　`2db0766af98b45192a8cbbb3c87f073de7508b224ade8563a0687168bace42ad`
