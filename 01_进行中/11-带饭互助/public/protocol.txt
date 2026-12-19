# 豚豚互助消息协议 v1.0

这是校园带饭使用的应用层 JSON 协议。主叫豚豚 `home` 与 72 个独立规则实例 `p01` 至 `p72` 通过本地消息队列协作。两台设备可独立操作发单端和接单端，电脑可同步展示。单人演示时可在电脑上左右分角色操作。所有身份、路线、时刻和积分均为虚拟数据。

完整的 [JSON Schema 2020-12](./A2A.schema.json) 与服务端 `GET /api/schema` 一致。每个类型对应一个 `oneOf` 分支，字段全部必填且禁止额外属性。HTTP 使用 UTF-8 JSON，消息时间为 UTC，约定的校园时间采用同一天的 24 小时制 HH:mm。

## 信封与有效样例

```json
{
  "message_id": "134bd737-d785-4b59-b1db-80270a857d64",
  "trace_id": "d9f9e0e0-5c8c-417f-9fb3-d1ee40d73c84",
  "protocol_version": "1.0",
  "msg_type": "TaskProposal",
  "from_agent": "home",
  "to_agent": "p01",
  "timestamp": "2026-12-18T02:57:59.860Z",
  "payload": {
    "meal": "黑椒牛柳饭",
    "deadline": "12:15",
    "budget": 8,
    "remarks": [],
    "heavy": false,
    "meters": 100,
    "earliest": "10:37"
  },
  "nonce": "27fac893-15df-4e8f-b5b6-a12e7fe329b2",
  "ack_required": false,
  "signature": "sha256:da3f30d34e903fd656c77c4c68316d669916a7227c2fe2dcabb2c07950552ecc"
}
```

- 每单共用一个 `trace_id`。每条消息分别生成 UUID 格式的 `message_id` 和随机 `nonce`。按 `messages` 数组顺序消费，同毫秒也保序。接收端按同一追踪号下的消息 ID 和 nonce 去重。
- `protocol_version` 固定为 `1.0`。每条消息用 `from_agent` 和 `to_agent` 指定唯一路径。只在主叫和候选间交换。同步写入本地队列，`ack_required` 固定为 false，HTTP 200 表示命令已处理。主人选择的作用范围由本单的交接约定限定。
- 计算 `signature` 时删去该字段，递归按键名升序排列对象，数组保序，基本值用 JS 的 JSON.stringify 编码。紧凑拼接后取 UTF-8 的 SHA-256，前缀为 `sha256:`，后接小写十六进制。可直接导入 `protocol.mjs` 的 `digest`、`validate`。摘要仅检测内容变化，无身份认证能力。

## 消息顺序与载荷

下表中“主”指主叫，“候”指单个候选，“接”指已接单者。所有积分取 1 至 50 的整数。餐食、备注、位置和评语都取 Schema 中的固定词表。

| msg_type | 方向 | payload 与条件 |
|---|---|---|
| TaskProposal | 主 → 候 | meal 餐食、deadline 截止、budget 预算、remarks 最多三项、heavy 重物标志、meters 模拟路程、earliest 最早可达。不传取餐点、楼栋、接头点或原话。 |
| RuleFilterResult | 候 → 主 | pass 布尔值。reasons 为空才通过，逐项检查最远距离、可达时间与空闲结束、最低积分、是否接重物。 |
| OwnerConsentRequest | 主 ↔ 候 | decision 为 ask 时只询问通过者。校园互助仅向匹配到的空闲设备发出 ask，演示可模拟多方询问。候选主人点 accept 或 decline。首位接单后，主叫向其他待回复者发 closed。规则变更导致不再符合时也发 closed。接单方取餐前放弃发 withdraw（接 → 主），发单方换人发 release（主 → 接）。 |
| OfferNegotiate | 接 → 主 | units 在接单下限与预算之间，arrival 在最早可达与截止之间，zone 为楼外公共区。接单请求携带的方案必须在发单约定内。 |
| MutualConfirm | 主 ↔ 接 | 附相同 units、arrival、zone，以及 role 和 step。requester 从主叫发出，helper 从接单方发出。start 表示发单时约定与本次接单方案一致，两条消息记录两方选择的生效，均不要求再次点击。settle 仅由发单方点「确认收餐」时发出一次。带饭方点「我已送达」即完成交接操作。 |
| RouteShare | 主 → 接 | 接单生效后仅向接单者发送 pickup、destination、point。虚拟楼栋偶数用正门长椅，奇数用侧门雨棚。 |
| StatusSync | 主 ↔ 接/候 | status 与 units。接单时冻结约定积分，产生 frozen。接单方依次点 picked、delivered。发单方确认收餐时，主叫在同一次更新中自动结算并发出 settled。放弃、换人或撤单时主叫发 unfrozen 退回冻结积分。撤单时主叫向接单方或全部待回复候选发 cancelled。 |
| MutualReview | 主 ↔ 接 | role、stars（1 至 5 整数）、comment 固定短评。结算后每方一次，收齐即完成。 |

## 异常、回退与规则重筛

v1.0 以增量枚举扩展异常流程，消息类型仍为 8 种，旧消息全部有效。方向由检查器强制，反向伪造会被拒绝。

| 场景 | 允许阶段 | 消息序列 | 结果 |
|---|---|---|---|
| 接单方放弃 | negotiating、share、freeze、pickup | 接 → 主 withdraw；如已冻结，主 → 接 unfrozen；规则变化时补发 RuleFilterResult；主 → 其余通过者 ask | 回到 matching，撤销已共享位置，放弃者不可再接 |
| 发单方换人 | 同上 | 主 → 接 release；unfrozen；ask 重派 | 同上 |
| 发单方撤单 | matching 至 pickup | 主 → 接单方或每位待回复候选 cancelled；如已冻结再发 unfrozen | cancelled 终态，自动归档 |
| 主人改规则 | 任意 | 结果变化的候选 → 主 RuleFilterResult；matching 阶段新通过者补发 ask，不再符合者 closed | 已接单者的进行中协商不受影响 |

取餐后（delivery、settle）不可撤单，只能完成交接。重置进行中的单时，服务端先按撤单流程收尾并归档，已结算未互评的单按完成归档。

## 接入与状态检查

`GET /api/health` 返回虚拟智能体总数（含主叫，不表示真人在线数），`GET /api/campus` 提供虚拟档案和词表。`POST /api/preview` 接收 `{"text":"…"}`，只解析，不写单。日常互助和评委演示分别保存，不共享订单或设备凭据。

### 校园互助与自动推送

本地以当前服务为根路径，网站以同一虚拟校园 `/saig26/run/11/~Campus11Live2026/` 为根路径。任何一端都无需另一端的链接。以下请求均在此根路径下。

1. `POST api/live-session` 接收 `{role}`，值为 requester、helper 或 resume。设备首次使用时获得随机 liveKey，保存在本浏览器，用请求头 `X-Live-Key` 传递。接单时服务端绑定空闲的虚拟同学档案及其规则，首次加入优先选取与待派订单相符的虚拟路线，有进行中订单时禁止切换角色。
2. 空闲发单端先调用 `POST api/live-preview`，传入 `{text}` 核对任务卡，不保存订单。`POST api/live-validate` 可用相同设备凭证校验单条消息。`POST api/live-screen` 接收 `{revision,text,handoff}`，handoff 为 fixed 或 budget。整理原话后，服务端先按距离、时段、负重与积分筛选。若有空闲的匹配者，仅向模型提供他们的匿名指标，否则对符合条件的候选提前排序。前端按距离、信用和时间取最多 24 个候选，使用临时编号请求模型排序，再还原为本次候选 ID。这一步不发单。
3. `POST api/live-send` 接收 `{revision,text,handoff,mode,cloud,plans,mandate}`。mode 为 self，cloud 表示是否由模型整理，plans 为最多 24 项的 `{id,units,arrival}` 数组。服务端重新校验并优先使用模型排序，在可接单的设备中选一位。模型无有效方案时按距离、信用和时间选择。返回状态，不生成邀请链接。
4. 各端用 `GET api/live-state?since=revision:0&wait=1&visible=1` 保持接收，服务端有变化时立即响应，无变化时约 10 秒返回 `{"unchanged":true}`，客户端接续请求。只向目标设备下发邀请。32 秒未续联且无有效通知订阅时视为离线。无人合适时保留订单，新人上线即重试。婉拒、超时 60 秒或离线自动换人，原设备无权再接该单。等待接单超过 15 分钟自动撤销。
5. 由接单人主动授权后台通知。先取 `GET api/live-key` 的 publicKey，再通过浏览器订阅。向 `POST api/live-notify` 提交 `{subscription:{endpoint,auth,p256dh}}`，subscription 为 null 时关闭。切换到发单端、上游返回 404 或 410 时停止推送。保存订阅和签名密钥供重启后使用。客户端隐藏后发 `POST api/live-away`，已订阅的设备仍可接单。推送使用 VAPID 和 aes128gcm，载荷仅有类型和随机回执号，锁屏不展示订单详情。
6. `POST api/live-action` 使用下表的 action 与 revision，接单时须逐项匹配 suggestion。双方的权限由服务端检查，接单前不下发具体地点。结算只执行一次，双方可基于同一结算版本各评价一次。`POST api/live-reset` 接收 `{revision}`，在结算或结束后返回空闲状态。发单人可用 `GET api/live-history` 和 `GET api/live-protocol-log.json?trace=…` 查本人记录。

7. 空闲接单端可发 `POST api/live-test`，由服务端在 15 秒后发出测试。浏览器通过 `POST api/live-receipt` 提交 `{receipt,event}`。accepted 表示服务受理，shown 表示浏览器请求展示成功，opened 表示点击通知。前两项均不能证明人已看到通知。
8. 暂无可接单设备时保留邀约，等待实际接单设备上线。正式入口不提供模拟取送和代评。旧版内嵌演练使用的 `simulation` 不进入履约统计。

网站的 Google 和 Firefox 提醒可由独立发送端转交。仅允许受信发送端取走已签名的加密帧和对应推送地址，不传递原始订单、签名私钥或接单凭据。待发送内容只在内存中短暂保存。未配置发送端时由服务端直接向浏览器推送服务发送。

### 双端接力与设备凭证

从房间的 `./api/` 开始构造地址。除了校园收件箱专用的 `live-` 接口，正式服务下列命令须带对应的设备凭证。接力中，电脑只读，两部手机各自签署本人的操作。

1. 原设备生成随机 UUID，作为 `X-Room-Key` 保存到本机。向 `open` 发送空对象登记。换设备时使用邀请，不要转发原设备凭证。
2. 用 `GET state` 获取 `revision`，据此向 `pair` 发送 `{revision}`。响应包含只读 `deviceKey` 和 `tickets.requester`、`tickets.helper`。邀请放入网址片段，每张限 10 分钟、一次兑换。原设备可凭 `X-Device-Key` 和当前版本请求 `POST refresh-invites`，使未使用的旧码失效。
3. 两端各自 `POST join`，传入 `{ticket}`。加入后立即去掉网址片段，后续请求使用 `X-Device-Key` 传递本端 `deviceKey`。接单者先设条件，发单者核对后发出委托。换人时原接单凭证失效，新伙伴需另行授权。

### 单机调用示例

下例供独立的空房间使用。将代码保存为 `.mjs`，用 Node.js 22 运行。设置 `ROOM_API` 为房间内以 `/api/` 结尾的地址，`ROOM_KEY` 为本机生成并妥善保存的 UUID。脚本停在核对步骤，只有本人键入“同意”才会创建一张要求人工审批的样例单。校园收件箱不使用这把凭证。

```js
import {randomUUID} from 'node:crypto'
import {createInterface} from 'node:readline/promises'
const base = process.env.ROOM_API, key = process.env.ROOM_KEY
if (!base?.endsWith('/api/') || !key) throw Error('请指定空房间地址与原设备凭证')
async function call(path, body, requesterKey='') {
  const r = await fetch(new URL(path,base), {
    method: body ? 'POST' : 'GET',
    headers: {'Content-Type':'application/json','X-Room-Key':key,'X-Requester-Key':requesterKey},
    body: body && JSON.stringify(body)
  })
  const data = await r.json()
  if (!r.ok) throw Error(data.error)
  return data
}
await call('open',{})
const {revision}=await call('state')
const text='北苑一食堂带份黑椒牛柳饭到桂园4栋，12:15 前到，愿付 8 积分。'
const {meal,pickup,destination,deadline,budget}=await call('preview',{text})
const terms={meal,pickup,destination,deadline,budget,point:'正门长椅'}
console.log(terms)
const prompt=createInterface({input:process.stdin,output:process.stdout})
const choice=await prompt.question('同意在上述公共地点交接，成交时冻结至多 8 虚拟积分，并保留人工审批吗？')
prompt.close()
if (choice.trim()==='同意') {
  const mandate={...terms,id:randomUUID(),cap:8,manual:true,style:'save',consent:true}
  const order=await call('send',{revision,text,handoff:'budget',mode:'demo',cloud:false,plans:[],mandate})
  const first=order.messages[0]
  if(first)console.log(first.msg_type,await call('validate',first,order.requesterKey))
  // 后续操作仅在原设备上携带 requesterKey，不能发送给对方。
}
```

后续每次 `POST /api/action` 都带上最新 `revision`。下表列出其余请求字段。发单时确定本单约束，接单一次生效。服务端在同一次状态更新中校验候选、积分、送达时间和余额，任一不符不写入路线、不冻结积分。冲突或字段非法返回 HTTP 400 和 `{"error":"原因"}`，不改变状态。刷新状态后核对，避免自动重放确认。

| action | 附加字段 | 成功后 |
|---|---|---|
| dispatch | handoff 为 fixed（约定数额）或 budget（预算上限），需发单方 X-Requester-Key | matching，按本单时限和楼外公共点交接 |
| accept | id、units、arrival，如 p01、8、12:10 | 直接进入 pickup，写入方案、双方 start、路线和冻结消息 |
| decline | id | 继续 matching，改问其他同学 |
| picked / delivered | role 为 helper | delivery、settle |
| confirm | step 为 settle，role 为 requester，日常用发单方 X-Live-Key，扫码用 X-Device-Key，单机用 X-Requester-Key | 确认收餐，自动结算并进入 review |
| review | role、stars、comment | 互评后 done |
| withdraw | role 为 helper | 退回 matching 并重派 |
| rematch | role 为 requester | 退回 matching 并重派 |
| cancel | role 为 requester | cancelled，自动归档 |

兼容旧客户端时，未带 handoff 的 dispatch 仍采用旧版 accept → offer → share → freeze 流程。当前委托先核对条件，经撤销期或双方亲自确认后，接单人再回报取餐。start 只由服务端在接单时生成，不接受客户端手动确认。

`POST /api/validate` 以单个信封为请求体，验证结构、时间、方向、初筛一致性和摘要，成功返回 `{"valid":true}`。检查器不注入消息，也不执行交易。顺序与重复操作由命令状态机单独检查。

| 接口 | 说明 |
|---|---|
| `POST /api/student-rule` | `{revision,id,maxMeters,min,heavy}`：顺路距离 100–2000 m、最低积分 1–50、是否接重物。字段严格，改后立即重筛。 |
| `GET /api/history` | `{stats,records}`：归档数、完成/撤销、履约率（%）、累计互助积分、平均评分。`?status=completed` 或 `cancelled` 过滤。记录不含取餐点和楼栋。 |
| `GET /api/protocol-log.json` | 以附件下载当前单的完整消息、逐条校验报告（类型计数、追踪一致、ID/nonce 唯一、时间有序）与审计链。`?trace=` 可导出历史单。 |
| `POST /api/reset` | 只接受当前 revision。联动时仅展示端可在空闲时退出，发单端可在结算后归档，两端可在终态退出。仅单机演示可重置进行中的单或清空历史。进行中的单先收尾归档再开新单。附 `clearHistory:true` 才清空历史，清空前自动备份。 |

审计链：`seed = sha256(trace_id)`，逐条 `chain_i = sha256(chain_{i-1} + signature_i)`，以 `sha256:` 前缀输出。删、改、插、重排任何一条都会改变链头，历史记录保存同一链头以便对账。

变更订单的操作须携带最新 `revision`，同一委托原样重试按幂等键处理。服务端在同一事件循环里依次完成校验、状态迁移和落盘，同一 revision 的并发请求只有一个成功，其余返回 400。路径只按 pathname 路由，带查询串和子路径反向代理（前缀可用 `BASE_PATH` 声明，未剥离前缀也能识别）均可访问。跨站写入按 Origin 与 Host 或 `X-Forwarded-Host` 比对。双角色点击由现场演示者模拟。

### 单笔委托与自动协商

当前网页先调用 `POST api/preview` 供本人核对。正式启动时，`api/send` 与 `api/live-send` 都要求单笔 `mandate`。内嵌旧客户端可保留旧版手动流程。以下为一次确认后的虚拟示例。

```json
{"id":"e5771a83-a2eb-47ab-b6f7-bbc36dcbf951","cap":8,"manual":false,"style":"save","meal":"黑椒牛柳饭","pickup":"北苑一食堂","destination":"桂园4栋","deadline":"12:15","budget":8,"point":"正门长椅","consent":true}
```

- `id` 每单唯一。同键同内容重发返回本单进度，改变内容会被拒绝。`cap` 不得超过 1 至 50 积分范围内的总预算，`style` 可取 `save`、`care`、`sun`。`manual` 开启时仅允许报价。
- 接单人调用 `POST api/conditions` 或 `api/live-conditions`，请求为 `{"revision":"当前版本","conditions":{"min":4,"manual":false,"consent":true}}`。手机未授权时等待本人设置。单机的虚拟同学按各自预设执行。本人填写的条件只能加严。
- `negotiating` 阶段下，`talk.turns` 按发生顺序追加两端的 3 或 5 轮商议，单条含 `role`、`points`、`text`。接单方的每次正式报价仍生成 `OfferNegotiate`。本地保留发单方还价，不产生反向的同名信封。
- `talk.phase` 依次经过 `thinking`、`bargaining`。满足双方条件时进入 `grace`，双方可在 3 秒内提交 `pause` 转人工或 `undo` 撤销。超出委托范围直接进入 `approval`，双方分别提交 `approve` 才生效。上述动作均向对应的 `action` 端点提交 `revision`、`role`、`action`。
- 成交才发布路线与冻结约定积分。`talk.by` 区分 `mandate` 和 `owners`。取餐、送达、收餐及互评始终由对应本人提交。互评在双方提交后才一同出现在对方视图和协议导出中。委托单不能切换到模拟取送。
