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
2. `POST api/live-screen` 接收 `{revision,text,handoff}`，handoff 为 fixed 或 budget。DeepSeek 整理原话后，服务端先按距离、时段、负重与积分筛选。若有空闲的匹配者，仅向模型提供他们的匿名指标，否则对符合条件的候选提前排序。前端按距离、信用和时间取最多 24 个候选，使用临时编号请求模型排序，再还原为本次候选 ID。这一步不发单。
3. `POST api/live-send` 接收 `{revision,text,handoff,mode,cloud,plans}`。mode 为 self，cloud 表示是否由模型整理，plans 为最多 24 项的 `{id,units,arrival}` 数组。服务端重新校验并优先使用模型排序，在可接单的设备中选一位。模型无有效方案时按距离、信用和时间选择。返回状态，不生成邀请链接。
4. 各端用 `GET api/live-state?since=revision:0&wait=1&visible=1` 保持接收，服务端有变化时立即响应，无变化时约 10 秒返回 `{"unchanged":true}`，客户端接续请求。只向目标设备下发邀请。32 秒未续联且无有效通知订阅时视为离线。无人合适时保留订单，新人上线即重试。婉拒、超时 60 秒或离线自动换人，原设备无权再接该单。等待接单超过 15 分钟自动撤销。
5. 由接单人主动授权后台通知。先取 `GET api/live-key` 的 publicKey，再通过浏览器订阅。向 `POST api/live-notify` 提交 `{subscription:{endpoint,auth,p256dh}}`，subscription 为 null 时关闭。切换到发单端、上游返回 404 或 410 时停止推送。保存订阅和签名密钥供重启后使用。客户端隐藏后发 `POST api/live-away`，已订阅的设备仍可接单。推送使用 VAPID 和 aes128gcm，载荷仅有类型和随机回执号，锁屏不展示订单详情。
6. `POST api/live-action` 使用下表的 action 与 revision，接单时须逐项匹配 suggestion。双方的权限由服务端检查，接单前不下发具体地点。结算只执行一次，双方可基于同一结算版本各评价一次。`POST api/live-reset` 接收 `{revision}`，在结算或结束后返回空闲状态。发单人可用 `GET api/live-history` 和 `GET api/live-protocol-log.json?trace=…` 查本人记录。

7. 空闲接单端可发 `POST api/live-test`，由服务端在 15 秒后发出测试。浏览器通过 `POST api/live-receipt` 提交 `{receipt,event}`。accepted 表示服务受理，shown 表示浏览器请求展示成功，opened 表示点击通知。前两项均不能证明人已看到通知。
8. 暂无可接单设备时，发单端收到 preview，可等待自动补推，或通过 `POST api/live-practice` 提交 `{revision}` 改为演练。仅在尚未派单时允许转换。演练由虚拟同学模拟取送和评价，发单人确认后结算，归档带有 simulation 标记，排除在履约率与积分统计之外。

网站的 Google 和 Firefox 提醒可由独立发送端转交。仅允许受信发送端取走已签名的加密帧和对应推送地址，不传递原始订单、签名私钥或接单凭据。待发送内容只在内存中短暂保存。未配置发送端时由服务端直接向浏览器推送服务发送。

### 评委扫码演示

仅演示台调用所在房间的 `POST api/pair`，传入 `{revision}` 取得只读凭据及两个一次性体验码。两台设备分别调用 `POST api/join`，传入 `{ticket}`，加入后清除地址栏片段。凭据 deviceKey 仅按房间保存在当前标签页，通过 `X-Device-Key` 传递。演示端用 `api/screen`、`api/send`、`api/action`、`api/state`，扫码发单端使用 self，单机演示使用 demo。改派时只在投屏端显示新的体验码。接单端不能查看整单协议或历史。

### 单机调用示例

兼容分步发单的客户端可用 `POST /api/parse-task` 建立草稿，返回的 `requesterKey` 只在发单方会话保存。授权前，读取 `GET /api/state` 或提交操作时，只有携带 `X-Requester-Key` 的发单方视图能看到原始楼栋与取餐点。共享演示台在接单生效后展示路线。不要将私有凭据转发给候选。

启动后在空单上运行以下 Node.js 22 示例。它会新建并派发演示单，停在主人答复前。

```js
const base = 'http://127.0.0.1:8811/api/'
async function post(path, body, key='') {
  const r = await fetch(base + path, {
    method: 'POST', headers: {'Content-Type':'application/json','X-Requester-Key':key},
    body: JSON.stringify(body)
  })
  const data = await r.json()
  if (!r.ok) throw new Error(data.error)
  return data
}
const draft = await post('parse-task', {
  text: '从北苑一食堂带份黑椒牛柳饭到桂园4栋，12:15前，8积分'
})
const order = await post('action', {revision:draft.revision, action:'dispatch', handoff:'fixed'}, draft.requesterKey)
for (const m of order.messages.filter(m => m.to_agent === 'p01')) {
  console.log(m.msg_type, await post('validate', m))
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

兼容旧客户端时，未带 handoff 的 dispatch 仍采用旧版 accept → offer → share → freeze 流程。新版界面默认使用接单即取餐。start 只由服务端在接单时生成，不接受客户端手动确认。

`POST /api/validate` 以单个信封为请求体，验证结构、时间、方向、初筛一致性和摘要，成功返回 `{"valid":true}`。检查器不注入消息，也不执行交易。顺序与重复操作由命令状态机单独检查。

| 接口 | 说明 |
|---|---|
| `POST /api/student-rule` | `{revision,id,maxMeters,min,heavy}`：顺路距离 100–2000 m、最低积分 1–50、是否接重物。字段严格，改后立即重筛。 |
| `GET /api/history` | `{stats,records}`：归档数、完成/撤销、履约率（%）、累计互助积分、平均评分。`?status=completed` 或 `cancelled` 过滤。记录不含取餐点和楼栋。 |
| `GET /api/protocol-log.json` | 以附件下载当前单的完整消息、逐条校验报告（类型计数、追踪一致、ID/nonce 唯一、时间有序）与审计链。`?trace=` 可导出历史单。 |
| `POST /api/reset` | 只接受当前 revision。联动时仅展示端可在空闲时退出，发单端可在结算后归档，两端可在终态退出。仅单机演示可重置进行中的单或清空历史。进行中的单先收尾归档再开新单。附 `clearHistory:true` 才清空历史，清空前自动备份。 |

审计链：`seed = sha256(trace_id)`，逐条 `chain_i = sha256(chain_{i-1} + signature_i)`，以 `sha256:` 前缀输出。删、改、插、重排任何一条都会改变链头，历史记录保存同一链头以便对账。

所有写操作都要带最新 `revision`。服务端在同一事件循环里依次完成校验、状态迁移和落盘，同一 revision 的并发请求只有一个成功，其余返回 400。路径只按 pathname 路由，带查询串和子路径反向代理（前缀可用 `BASE_PATH` 声明，未剥离前缀也能识别）均可访问。跨站写入按 Origin 与 Host 或 `X-Forwarded-Host` 比对。双角色点击由现场演示者模拟。
