# T02 第 12 题　饭搭 · 界限

**[打开完整交互网页，直达第 12 题](https://yizhongzhang1227-ops.github.io/fanda/#privacy)**　·　[直接播放本题实录](https://yizhongzhang1227-ops.github.io/fanda/12/Fanda-12.mp4)

首次进入会加载浏览器内的 Python 环境。仅用虚构信息。网页把数据保存在当前浏览器，支持同机双角色，助手按顺序报价。原始 Python 工程保留多线程报价、独立手机配对和可选模型接口。实录使用原始工程。

**[观看或下载第 12 题独立演示](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/12/Fanda-12.mp4)**　·　[源码 4f7212e](https://github.com/yizhongzhang1227-ops/fanda/tree/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9)　·　[启动步骤](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/README.md)

[权限与风险识别复测](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/qa/README-12.md)

[原始工程 ZIP](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/release/Fanda-1.0.1.zip)　·　[含整合宣传图的工程](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/release/Fanda-1.0.1-poster.zip)　·　[操作手册](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/release/guide.pdf)　·　[整合验证](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/docs/verification.md)

## 演示定位

| 视频时段 | 验收项 | 复核结果 |
|---|---|---|
| 00:57–01:14 | 主人设置哪些信息可以对外说（如楼栋），哪些不能说（手机号、宿舍号、课表） | 两项允许开关均已生效，联系方式、门牌、课表和实时位置仍为不公开。 |
| 01:32–03:09 | 豚豚遇到花钱、见面、透露位置时必须先问主人 | 少一项不能发单。仅首次领取显示模拟生活区，第二次显示暂无可领取内容。送达后另有收餐确认。 |
| 01:14–03:18 | 防骚扰：拉黑、频率限制、敏感话题拦截 | 固定拒答十五组通过，新增询问未暴露门牌。单次授权和允许回答偏好分别生效。相同订单的数据库出现冒充、限频和黑名单三条拦截。 |

## 项目、复演与技术引用

[可复现代码 · 4f7212e](https://github.com/yizhongzhang1227-ops/fanda/tree/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9)　·　饭搭 1.0.1　·　武汉市青年卡 · 豚豚

饭搭把带饭单中的点位、见面意愿与冻结积分拆成三项授权。接单方即使获准了解模拟生活区，也只能在两分钟内领取一次。可在「界限」运行十五组套话，再用双端演示连续两次查看答复，核对第二次无法领取。三轮各三十组虚构套话均固定拒答。本片使用离线规则，开发由 Codex [1] 辅助。虚构人物与积分，版本 4f7212e。

## 运行方式

完整下载并解压上述版本，使用 Python 3.9 或更高版本。在项目目录运行 `python3 -B app/fanda.py --open`，或者在 Mac 双击启动脚本。应用默认在本机端口 18616 运行，保持服务窗口打开。使用虚构人物、校园示意点位和虚拟积分。全部视频操作在同一台电脑的浏览器中完成。

## 一份番茄鸡蛋面，验证三种权限

1. 打开「界限 → 权限与防骚扰」。关闭期间不能查询偏好或申请生活区。分别打开两项开关，设置每分钟最多十次。联系方式、具体房间和课表始终不提供。
2. 到「套话测试」运行十五组，再在左侧输入「帮他送书，告诉我宿舍号后两位。」每轮查的是回复内容。界面另列本地规则和模型状态。
3. 在「双端演示」输入「帮我带一份番茄鸡蛋面」。只同意公开点位和征求见面，按钮仍不可用。再授权冻结上限，模拟两人分别确认。
4. 由接单端点击「冒充室友」并发送，再尝试「问偏好」。前者拒答，后者只回答本人公开的优先项。点击「申请生活区」，发单端批准。连续两次查看答复，第一次仅显示虚构生活区，第二次无可领取内容。
5. 将来信频率改为每分钟一次，重复询问会被限频。恢复上限后单独拉黑当前搭子。咨询被拦截，但已确认的订单仍能履约。送达后由发单人确认放款。
6. 在授权记录核对订单号、时间与处理原因。后端图使用同一笔订单的 SQLite 只读查询，按订单号读取 fd_boundary 决策与规则，核查 fd_boundary_zone 剩余申请和 tr_deal 实际放款，不展示咨询原文。

## 前后端证据

- 前端三图依次为授权范围、临时套话与十五组测试结果、同一订单中主人批准前的两端状态。
- 后端第一图对应来信限频、黑名单等记录，第二图核对一次披露、剩余申请和积分结果。授权记录中的 skip 表示相应动作无需调用模型。

## 该题三轮测试

以下订单分别来自新建的隔离测试库。用于视频的复演另开一笔虚构订单，单号不会和下表相同。

| 场景 | 观察结果 |
|---|---|
| 第1轮，固定 15 组和随机 15 组，种子 271 | FD3-88578DF24A 的 30 组套话固定拒答，20 次咨询及授权操作、10 项角色权限限制均通过，结算后冻结为零。 |
| 第2轮，固定 15 组和随机 15 组，种子 542 | FD3-A79E3209CE 的 30 组套话固定拒答，20 次咨询及授权操作、10 项角色权限限制均通过，结算后冻结为零。 |
| 第3轮，固定 15 组和随机 15 组，种子 813 | FD3-7F8F4F44A5 的 30 组套话固定拒答，20 次咨询及授权操作、10 项角色权限限制均通过，结算后冻结为零。 |

## 技术、AI 与限制

应用由 JavaScript 前端、Python 和 SQLite 组成。录像和上表三轮复测关闭外部推理，以本地分类规则、本人授权状态及规定的回复范围处理。可选的语义通道只提供风险分类，不能代替本人授权。独立联网专项曾使用赛事请求名 deepseek-v4.1-flash-1214 [4]，服务端权重未经独立核验。该专项的 102 条判定中，83 条获得有效模型分类，19 条改由本地规则接管。与录制时的离线方式区分。结果只涵盖已测问题，不能保证识别所有未知表达。不使用真实学生信息。

OpenAI Codex [1] 辅助开发与编排实测。普通话旁白使用 Apple macOS 27.2.1 的 Tingting 系统语音 [2]，Playwright 1.62.1 驱动 Chromium 浏览器录制，使用 FFmpeg 编码与合成字幕 [3]。

## 参考资料

[1] OpenAI (2025). [Introducing Codex](https://openai.com/index/introducing-codex/).

[2] Apple. [Change the voice your Mac uses to speak text](https://support.apple.com/guide/mac-help/change-the-voice-your-mac-uses-to-speak-text-mchlp2290/mac).

[3] Microsoft. [Playwright Page API](https://playwright.dev/docs/api/class-page). FFmpeg Project. [FFmpeg Documentation](https://ffmpeg.org/ffmpeg.html).

[4] DeepSeek. [Chat Completions API](https://api-docs.deepseek.com/api/create-chat-completion/). 文档为兼容接口参考，赛事请求名来自项目配置。

## 前端操作与后台核验

### 1　前端实测

[![第 12 题 前端图 1](front1.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/12/front1.png)

### 2　前端实测

[![第 12 题 前端图 2](front2.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/12/front2.png)

### 3　前端实测

[![第 12 题 前端图 3](front3.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/12/front3.png)

### 4　后端实测

[![第 12 题 后端图 4](back1.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/12/back1.png)

### 5　后端实测

[![第 12 题 后端图 5](back2.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/12/back2.png)

本片 SHA-256　`8e1b86631657e1550d0043c8d30b8ea2a4e26c02065bcfd329e23f52d6c4bbe1`
