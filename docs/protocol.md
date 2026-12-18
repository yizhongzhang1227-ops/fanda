# 饭搭 FD-A2A 3.0 消息协议

本项目采用中心化协调服务。小满为 P00，P01 至 P20 为不同虚拟参与者。模拟行程和选择在本地处理。匿名候选先经过本人规则约束，每位入围者再使用各自的模型上下文。也可用本地规则运行。条件由双方助手在各自授权内确定，接单和交接须本人同意。协议为项目自定义 JSON，不宣称兼容跨平台 A2A 标准。

## 读取与关联事件

协议数据保存在本机 SQLite 的 fd_orders.data 内部 messages 数组中。用户页、日记和订单接口只提供结果。以下是虚构格式示例。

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
|DECLINE、TIMEOUT|婉拒或单次邀请到期|豚豚继续处理本批其他可行对象，本批用尽后自动扩大范围|
|PROPOSED|接单人同意本单的固定条件|同意后才向发单人显示唯一结果|
|LOCK、DROPOFF|经小满确认的最终条件、接单方报告送达|只有双方本人能确认，先送达再收餐|
|RECEIPT、SETTLED|用户确认、实际积分、returned|放款与退差同一事务处理。争议裁定放款可直接发生 SETTLED|
|DISPUTE、RULING、CANCEL|暂停、人工复核、退款|未完成双方确认时超时可退回，争议不得自动放款|
|REVIEW|stars、say|每人每单一次，双方互评后归档|

## 客户端可见内容

同源 JSON POST 带 X-FD 请求头，值为 3。发单手机与接单手机单独绑定，分别使用 X-Mobile 与 X-Role。配对码只能领取一次，发单人不能指定要邀请的角色。演示时可在同一电脑打开角色独立的两个窗口。

|阶段|发单人|本次接单人|
|---|---|---|
|talk|已委托，可撤回|尚未邀请本人|
|options|等待对方确认，不显示人选和条件|仅自己的固定结果、额外用时及同意或婉拒|
|review|查看单个结果，确认交接或撤回|等发单人确认|
|delivery、receipt|等候、确认收餐或提出争议|确认送达或提出争议|
|rate、done|仅本人评价，双评后互见|仅本人评价，双评后互见|

1. /api/persona/settings 将习惯与授权范围保存至 fd_persona。/api/preview 按本人设置补齐 brief。默认示意时间 11:35，默认最迟 12:30。个人侧可设积分上限，原句不能提高上限。
2. /api/publish 在同一事务中重新生成并校验预览快照。输入或偏好改变导致预览不一致时，须重新核对。本人点一次授权按钮，明示公共点位、见面意向与积分冻结，三项必须同时为真。相同 request 重发不会重复冻结同一单。下例按出厂设置生成。

```json
{"brief":"帮我带一份热干面","preview":{"item":"热干面","pickup":"cafeteria","dest":"residence","deadline":750,"points":6,"pref":"少花积分","ideal":4,"mode":"local"},"payOK":true,"placeOK":true,"meetOK":true,"request":"DEMO-ONE"}
```

3. /api/state、/api/history 和 /api/detail 使用同一订单字段白名单。用户不接收完整行程、候选列表、原始消息和中间提议。手机接单人不能访问发单人的历史、偏好或预算上限。
4. /api/action 以 oid、rev 和角色身份校验。接单端的 propose 只确认助手已确定的条件，pass 表示婉拒。发单端用 lock 同意、cancel 撤回。只有对应的接单者能 deliver。发单人用 pay 确认收餐。propose、lock、pay 都须 confirm 为真。没有用户改价或手工换人的动作。
5. 首次联系每批最多三位助手。本批按可行性和偏好得出一个安排，一次只问一个人的意愿。单次邀请最长 90 秒，未完成双方确认的委托最长 15 分钟。单次超时和婉拒自动递补。整单超时或无法再匹配会退还冻结积分。服务重启会重新接续未完成的后台工作。
6. 评价 rate 含 stars 和可选的 note。双方基于同一个结算版本同时提交评价时允许另一方的独立评价，每人只能提交一次。其他过期动作均拒绝。争议冻结后仅本机模拟裁判可操作。

## 离线核验

使用 README 中的 tools/report.py 命令生成只读快照。报告从同一 SQLite 事务中读取协议事件与账本，不经过日常用户接口。仅限本机开发核验，不随成品提供任何历史订单或登录信息。
