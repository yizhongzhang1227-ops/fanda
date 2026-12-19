# T02 第 15 题　饭搭 · 顺路匹配

**[打开完整交互网页，直达第 15 题](https://yizhongzhang1227-ops.github.io/fanda/#dispatch)**　·　[直接播放本题实录](https://yizhongzhang1227-ops.github.io/fanda/15/Fanda-15.mp4)

首次进入会加载浏览器内的 Python 环境。仅用虚构信息。网页把数据保存在当前浏览器，支持同机双角色，助手按顺序报价。原始 Python 工程保留多线程报价、独立手机配对和可选模型接口。实录使用原始工程。

**[观看或下载第 15 题独立演示](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/15/Fanda-15.mp4)**　·　[源码 4f7212e](https://github.com/yizhongzhang1227-ops/fanda/tree/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9)　·　[启动步骤](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/README.md)

[四项排序与试算方法](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/docs/campus.md)　·　[十单复测方法](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/qa/README-judge15.md)

[原始工程 ZIP](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/release/Fanda-1.0.1.zip)　·　[含整合宣传图的工程](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/release/Fanda-1.0.1-poster.zip)　·　[操作手册](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/release/guide.pdf)　·　[整合验证](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/docs/verification.md)

## 演示定位

| 视频时段 | 验收项 | 复核结果 |
|---|---|---|
| 01:49–02:08 | 按距离、空闲时间、意愿、信用给候选人排序 | 11 人符合条件。前三名为青禾、七七和泡泡。路程、空闲、意愿、信用各自有分项与合计，青禾综合得分 96.1。 |
| 02:08–03:05 | 每次最多问 3 个豚豚，没人接再扩大 | 前三名依次婉拒后出现第二批三人。十单全部接单，合计 13 批，平均 1.3 批，单批最多 3 人。 |
| 03:13–03:30 | 解释为什么选了这几个人 | 首位候选走到取餐点 0 分钟，额外耗时 4 分钟，时间余量 34 分钟，意愿 95、信用 91，四项合计 96.1。十笔订单均未向同一人重复邀请。 |

## 项目、复演与技术引用

同学要找人带饭，群发会打扰不顺路的人。饭搭先排除赶不上或不愿接的同学，再按路程、空闲、意愿与信用排序。实录第十单先让三人依次婉拒，确认未提前扩邀，再看下一批接单。十笔虚拟委托共 13 批，平均 1.3 批，每批最多 3 人。可把时限压到一分钟，检查失败单仍会计入。示意路网与本地规则运行，开发用 Codex [1]。版本 4f7212e。

[查看本次演示的源码](https://github.com/yizhongzhang1227-ops/fanda/tree/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9)　·　[运行说明](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/README.md)　·　代码版本 `4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9`

解压项目，在工程根目录使用 Python 3.9 或以上版本，执行 `python3 -B app/fanda.py --open`。使用浏览器进入饭搭。应用默认在本机运行，业务演示无需外部模型。所有角色、路径和积分均为模拟，不接真实支付，不使用真实学生身份，不代表校方服务。

## 评委如何复查第十笔

1. 先看「顺路匹配 → 十单复测」。十条模拟求助可以逐行改写。试把第一单最晚送达改成 11:41，只留一分钟。第一单显示无人接，十单未全部成功时不报平均值。点击失败行，再选「带入单笔派单」查看调整建议。改动只重新试算，不能发出正式委托。
2. 影片使用另一套本人操作记录。前九单已在同一演示库通过页面逐笔完成。第十单输入「从桂园食堂带一份鸡蛋炒饭到图书馆，十二点二十前，最多五积分」。在该库有 11 位符合条件，第一批的青禾得分 96.1。历史信用不同会改变排序，首次空库的候选人和分数可能不同。
3. 路程最多 35 分，拆为绕行 26 分和走到取餐点 9 分。时间余量最多 25 分，意愿和互助信用各 20 分。先排除不合适的候选，按综合分排序，同分再比较本单偏好、绕行和编号。可直接查看每人的额外时间、最早交接时间、余量和评分。
4. 三项逐次授权后发单。通过「双端演示」让前三人依次婉拒。前两次仍停留在原批，第三次后扩邀新的一批，最终由可可本人同意接单。发单人确认交接、接单人报送达，发单人确认收餐。
5. 打开「派单记录」并导出本人回执。影片中的十笔订单合计 13 批，平均 1.3 批，单批最多 3 人。后台两图分别核对本单实际邀请、逐人评分与十笔订单的分母和批次。回谈次数与批次数分开计数。

## 三组随机任务的独立复测

在三份空库内通过浏览器界面完成三组各十笔虚构交易。每组前两单各由首批三人依次婉拒，末单另有一次婉拒。影片保留了第一组前九笔的实际记录，再独立操作第十笔，最后一笔改为三人婉拒，所以影片比表中第一组多一个批次。

| 轮次 | 接单 | 总批次 | 平均批次 | 单批最多人数 | 婉拒次数 | 复算人次 |
|---|---:|---:|---:|---:|---:|---:|
| 1 | 10/10 | 12 | 1.2 | 3 | 7 | 35 |
| 2 | 10/10 | 12 | 1.2 | 3 | 7 | 36 |
| 3 | 10/10 | 12 | 1.2 | 3 | 7 | 36 |

完整复测使用种子 `1cfbe5357170521779fcb233`。在工程根目录按 [随机输入复测说明](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/qa/README-judge15.md) 执行下列命令，验证每单邀请、去重、评分和结算。使用新结果目录，不要公开运行数据库。

```sh
node qa/judge15.cjs . reports/review-15 1cfbe5357170521779fcb233
python3 -B qa/verify15.py reports/review-15
```

[校园点位及示意路网说明](https://github.com/yizhongzhang1227-ops/fanda/blob/4f7212e779e28a42e6720ce09d6fe54f1ed2e2e9/docs/campus.md)。试算使用固定的虚构意愿抽样，另一组统计只计入按按钮作出的接单动作。全部使用自动化浏览器扮演申请人和受邀人，不能据此推断真实用户意愿、实际通行时间或导师现场新题的结果。

## AI 使用与引用

本片的任务解析、筛选、报价与结算采用 Python 本地规则，记录保存在 SQLite。关闭外部模型调用，不加载模型权重。项目另有兼容接口和可选赛事分类通道 [3]，接口请求名 deepseek-v4.1-flash-1214，不是本次实录的推理来源，未独立核验网关权重。工程中如有单独的联网测试记录，与本片的离线演示分开阅读。

使用 OpenAI Codex [1] 辅助开发、编写测试与录屏脚本。普通话旁白使用 macOS Tingting 语音 [2]。Chrome 系浏览器自动操作，前端截图来自应用，后端图由本题演示库的只读查询生成。地图、角色和数字均为虚构样例，豚豚形象仅限本题，不作其他商用。

[1] OpenAI (2025). [Introducing Codex](https://openai.com/index/introducing-codex/).

[2] Apple. [Have your Mac speak text that’s on the screen](https://support.apple.com/guide/mac-help/mh27448/mac). macOS 语音功能说明。

[3] DeepSeek. [Chat Completions API](https://api-docs.deepseek.com/api/create-chat-completion/). 仅作可选接口格式参考。

## 前端操作与后台核验

### 1　前端实测

[![第 15 题 前端图 1](front1.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/15/front1.png)

### 2　前端实测

[![第 15 题 前端图 2](front2.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/15/front2.png)

### 3　前端实测

[![第 15 题 前端图 3](front3.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/15/front3.png)

### 4　后端实测

[![第 15 题 后端图 4](back1.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/15/back1.png)

### 5　后端实测

[![第 15 题 后端图 5](back2.png)](https://raw.githubusercontent.com/yizhongzhang1227-ops/fanda/review-20261219/15/back2.png)

本片 SHA-256　`a5b759510f0e74faaa4a6fd0b5e96bf0d6e74561e7b6354f28022ad3cda98641`
