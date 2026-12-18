# 饭搭 FD-A2A 3.0 消息协议

本项目采用中心化协调服务。小满为 P00，P01 至 P20 为不同虚拟参与者。模拟行程和选择在本地处理。匿名候选先经过本人规则约束，每位入围者再使用各自的模型上下文。也可用本地规则运行。所有协商仅为建议。协议为项目自定义 JSON，不宣称兼容跨平台 A2A 标准。

## 读取与关联事件

主界面点“消息记录”可下载按发生次序排列的 UTF-8 JSON 数组。请使用页面内导出的模拟记录。下面是一个格式示例，时间和单号仅用于解释。

```json
{
  "id":"FD3-DEMO-006",
  "v":"FD-A2A/3.0",
  "order":"FD3-DEMO",
  "batch":1,
  "round":0,
  "type":"OFFER",
  "ts":1797566400000,
  "time":"12:00:00",
  "from":"P01",
  "to":"P00",
  "replyTo":"FD3-DEMO-003",
  "source":"本地规则",
  "data":{"points":6,"when":"12:00","say":"我可以早点到，先听听你的想法。","advisory":true}
}
```

- id 在单内有序且唯一，消费者按 id 去重。order 是订单主键。batch 为邀请批次，round 为该批回谈轮数，0 表示尚未进入还价或非还价操作。
- from、to 可为虚拟角色 ID，也可为 router 或裁判。replyTo 是最近一条两端方向相反的消息编号，首条或没有反向来信时为 null。精确业务顺序以数组顺序和状态为准。
- ts 是记录时的 Unix 毫秒值，time 是本机时钟。data.when 是模拟日内的交接条件，HH:mm。points 为整数虚拟积分。PUBLISH 表示授权冻结上限，OFFER 表示意向，SETTLED 表示实际转分。最终条件以 LOCK 为准。
- source 区分人工操作、本机规则、账本、已配置的模型服务或规则回退。模型请求不返回可用凭据，也没有支付操作权限。

## 顺序与约束

|事件|关键内容|后续处理|
|---|---|---|
|PUBLISH|item、when、points、consent|核对三项本人授权，同一事务冻结上限|
|SCREEN|candidates、eligible、invited|本机评估，单批至多三人，无候选不扣分|
|INVITE|餐品、取餐点、公共交接点、最迟、期望时间、当前出价|候选只单独读取自己的来信|
|OFFER|when、points、say|每位独立提议，受可达时间和个人起接分限制|
|SHORTLIST|when、points、say|小满的助手比较有效提议并选出回谈对象|
|COUNTER、INTENT|when、points、say、choice|答复选择 counter 或 keep。采纳对方方案可提前结束，否则至多三轮|
|DECLINE、PROPOSED|本人拒绝或提交最终条件|邀请均未接受才换下一批，已邀请者不重复进入|
|LOCK、DROPOFF|经小满确认的最终条件、接单方报告送达|只有双方本人能确认，先送达再收餐|
|RECEIPT、SETTLED|用户确认、实际积分、returned|放款与退差同一事务处理。争议裁定放款可直接发生 SETTLED|
|DISPUTE、RULING、CANCEL|暂停、人工复核、退款|未完成双方确认时超时可退回，争议不得自动放款|
|REVIEW|stars、say|每人每单一次，双方互评后归档|

## 接入本机演示

页面向同源接口 POST JSON，使用 X-FD 请求头，值为 3。电脑入口使用 127.0.0.1。手机通过临时码领取订单限定角色。无需将模型密钥带入接口请求。

- /api/state 返回当前角色，可用积分，当前订单及按角色过滤的消息。只对发单端开放 /api/history 和 /api/detail。每次读到更新时以最新 rev 为准。
- /api/publish 接受本人已核对的虚构任务、三个授权布尔值、时间和积分范围。时间用当日分钟数。任务示例见下方。程序里的 task() 会校验每个字段并拒绝越界条件。
- /api/action 需要 oid、当前 rev、actor、action 及与当前状态匹配的参数。过期版本会拒绝处理。propose 附 at、points 和 confirm，lock 与 pay 需 confirm=true。送达用 deliver，互评用 rate 并附 stars 和 note。手机不能执行小满的动作。
- 已发单的后台协商不依赖浏览器页面。页面约每 1.4 秒获取最新进度。网络异常的步骤会标为规则回退。服务中断时保留已有意向，重启后由本人决定是否重谈。

```json
{"item":"加蛋热干面","pickup":"cafeteria","dest":"residence","now":700,"target":725,"deadline":740,"ideal":4,"points":6,"mode":"local","rounds":3,"pref":"尽早送达","timeout":900,"placeOK":true,"payOK":true,"meetOK":true,"request":"DEMO-ONE"}
```

## 读取已结算的一笔订单

在本机导出已确认收餐的模拟单，另存为 events.json。

```python
import json
from pathlib import Path
events = json.loads(Path("events.json").read_text(encoding="utf-8"))
seen = set()
for row in events:
    if row["v"] != "FD-A2A/3.0" or row["id"] in seen:
        continue
    seen.add(row["id"])
    if row["type"] in {"OFFER", "COUNTER", "INTENT", "LOCK", "SETTLED"}:
        print(row["from"], row["to"], row["type"], row["data"]["points"])
assert sum(row["type"] == "SETTLED" for row in events) == 1
```
