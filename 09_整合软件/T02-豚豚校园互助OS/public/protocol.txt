# T02 豚豚校园 · Agent 自主互助开放协议规范（T02 Campus A2A v1.0）

> 适用范围：SAIG 2026 T02 豚豚校园互助 OS（串联 `#15 需求匹配 → #12 隐私守卫 → #11 A2A 自动议价 → #13 担保结算 → #14 双盲信用 → #16 豚豚日记`）
> 安全红线：仅限虚构同学（`p01`–`p24`）与校园虚拟积分（单笔硬顶 `1–50` 整数积分），严禁真实支付、真实学生个人身份与私密门牌信息进入协议消息体。

---

## 一、统一信封格式（JSON Schema 2020-12）

所有跨代理交互消息均由服务端受控状态机生成并附带规范化 JSON 的 `SHA-256` 完整性摘要；客户端禁止伪造或直接注入信封。相对房间根路径请求 `GET ./api/protocol`，读取 `schema` 字段。

```json
{
  "protocol_version": "1.0",
  "message_id": "550e8400-e29b-41d4-a716-446655440000",
  "trace_id": "a7b1c2d3-e4f5-4678-9abc-def012345678",
  "nonce": "11223344-5566-4777-8888-99aabbccddee",
  "order_id": "O-7bd120ba-f131-4533-8da7-9c558d739acc",
  "seq": 1,
  "from_agent": "p01",
  "to_agent": "p02",
  "timestamp": "2026-12-19T03:30:00.000Z",
  "type": "task.request",
  "payload": {
    "round": 1,
    "category": "带饭",
    "item": "热干面",
    "budget": 8,
    "mode": "max",
    "deadline": "12:30",
    "persona": "sun",
    "text": "能帮忙带一份热干面吗？十二点半前，最多 8 积分。"
  },
  "signature": "sha256:a0c851cd4833d241a9d9e03b31f31de62d90510988bc3b8517bf1eb4df63b12e"
}
```

### 字段说明

| 字段 | 类型 / 约束 | 说明 |
|---|---|---|
| `protocol_version` | `"1.0"` | 固定协议版本号 |
| `message_id` | UUID v4 | 单条消息全局唯一 ID |
| `trace_id` | UUID v4 | 同一互助单全生命周期链路追踪 ID |
| `nonce` | UUID v4 | 防重放随机串 |
| `order_id` | `^[A-Za-z0-9_-]{1,60}$` | 所属互助单号 |
| `seq` | 正整数（严格递增） | 单内顺序号，从 1 连续递增 |
| `from_agent` / `to_agent` | `^p(0[1-9]\|1[0-9]\|2[0-4])$` | 发送方与接收方虚拟豚豚 ID（强制 `from_agent !== to_agent`） |
| `timestamp` | ISO-8601 UTC 字符串 | 服务端统一签发时间 |
| `type` | 枚举（12 种消息类型） | 对应六大业务阶段的状态跃迁事件 |
| `payload` | 严格对象（`additionalProperties: false`） | 仅允许当前消息类型声明的脱敏业务字段 |
| `signature` | `^sha256:[a-f0-9]{64}$` | 对除 `signature` 外的全部字段按字典序规范序列化后计算 `SHA-256` |

---

## 二、12 种标准消息类型与载荷定义

| 阶段 | 消息 `type` | 方向 | `payload` 必填字段 | 业务与红线约束 |
|---|---|---|---|---|
| **#15 匹配派单** | `task.request` | 发单豚豚 → 候选豚豚 | `round`(1–8), `category`, `item`, `budget`(1–50), `mode`(`fixed`\|`max`), `deadline`(`HH:mm`), `persona`(`sun`\|`care`\|`save`), `text` | 每轮严格 `≤ 3` 只候选豚豚，绝不附带具体宿舍号/手机号 |
| **#12 隐私授权** | `privacy.decision` | 发单人 → 候选豚豚 | `action`(`spend`\|`meet`\|`location`), `approved`(boolean), `display`(脱敏说明) | 在原委托外新索取积分、见面或位置，以及楼栋信息，需要本人逐次确认。已选定的公共交接点、时限与预算以发单时提交的本单条款为准。 |
| **#11 自动议价** | `task.quote` | 候选豚豚 → 发单豚豚 | `points`(1–50), `eligible`(boolean), `persona`, `text` | 候选豚豚按性格与同学预设阈值自动筛选并报价 |
| **#11 议价还价** | `task.counter` | 双方代理交替 | `points`(1–50), `persona`, `text` | 以 `from_agent` 确定出价方。固定价只核对条款，最高预算模式可在限额内逐次让步。 |
| **#11 接单响应** | `task.accept` | 接单豚豚 → 发单豚豚 | `points`(1–50), `time`(`HH:mm`), `meeting`(校内公共区), `persona`, `text` | 双方预设都满足且撤销期已过，或接单人亲自核对同意。仅此事件不能放款。 |
| **#11 成交约定** | `owner.confirm` | 发单豚豚 → 接单豚豚 | `points`(1–50), `time`(`HH:mm`), `meeting`, `persona`, `text` | `pilot.automatic` 标明按预授权成交或本人拍板。后者须发单人再次确认价格、地点和时间。冻结差额退回原账户。 |
| **#13 送达回报** | `delivery.report` | 接单豚豚 → 发单豚豚 | `text` | 仅标记为「已回报待核验」，**尚未放款，日记绝不可写成已送达** |
| **#13 确认放款** | `delivery.confirm` | 发单人 → 接单豚豚 | `points`(1–50) | 发单人确认收货，复式账本从冻结池划转至接单人可用积分 |
| **#13 超时退回** | `escrow.refund` | 发单豚豚 → 当前候选或接单豚豚 | `points`(1–50) | 成交前撤销、无人接单超时或未履约超时退回剩余冻结额。已报送达和争议中的订单等待本人核对。 |
| **#13 争议冻结** | `escrow.dispute` | 提起方 → 另一方 | `text` | 任一当事人提出争议，冻结停止流转，建议不影响余额。 |
| **#13 仲裁分账** | `escrow.settle` | 发单豚豚 → 接单豚豚 | `refund`(0–50), `release`(0–50) | 由管家核对当前争议并确认后产生。`refund + release === deal.points`，不重复计入成交前退回的差额。 |
| **#14 双盲揭示** | `review.reveal` | 双方互发 | `stars`(1–5) | 仅双方均提交互评后同时揭示，未齐前服务端严格隔离防抓包偷看 |

---

## 三、接收消息和核对完整性

1. 调用 `GET ./api/protocol` 获取最新 JSON Schema（`draft/2020-12`）。
2. 收到任意消息后，校验 `protocol_version === "1.0"`、`from_agent !== to_agent`、全量消息的 `seq` 从 1 开始连续递增，单个参与者看到的消息序号可有间隔。
3. 剥离 `signature` 字段，将剩余对象递归按对象键名 ASCII 字典序紧凑 JSON 序列化，计算 `sha256` 并与 `signature` 比对。
4. 仅当消息流中同时存在有效 `delivery.confirm` 且担保状态为 `RELEASED` 时，下游日记或信用模块方可将订单认定为「已核实送达」。
5. `signature` 是公开算法产生的摘要。它用于检出意外改动，不能证明身份。身份由服务器校验登录凭证或一次性扫码换取的设备凭证。学生只能核对授权范围内的消息子集，允许因角色过滤出现序号间隔。核对全链时再检查连续性。

## 四、设备接力

演示房间由发起设备生成一串 32 至 90 位的安全随机字符作为 `X-Relay`，字符集为字母、数字、下划线和连字符。先向 `POST ./api/relay/open` 提交空对象登记，再向 `POST ./api/relay/pair` 提交两名不同虚拟同学的编号，例如 `{"requester":"p01","helper":"p02"}`。返回的两张邀请只在五分钟内各使用一次。把对应票据放在邀请链接的片段中。各手机从本机链接读取票据，调用 `POST ./api/relay/claim`，提交 `role`、`actor`、`ticket` 三个字段。成功后去除网址片段，只在本机保存返回的 `token`，以后作为 `X-Relay` 发送。值班员分发邀请后，已接力的角色只能在本人手机上签署。营业账号使用登录会话，邀请由有权限的值班员生成。

## 五、事前委托和本人确认

以下路径均相对于所在房间的 `./api/`。生产启动入口要求设备绑定或已登录的营业账号。`role`、`actor` 要与凭证一致。也可用 `X-Role`、`X-Actor` 请求头指定本人身份。登录会话沿用同源凭据。扫码设备只使用属于自己的 `X-Relay` 凭证，不把凭证放进查询参数。客户端在同一次提交的重试中复用 `Idempotency-Key`，键长 8 至 120 位，字符限字母、数字、下划线、连字符和点。换内容时使用新键。

1. 默认在双方条件内自动成交。可选调用 `PUT preferences`。发单人设置 `autoBudget`，接单人设置 `autoThreshold`。任一人关闭自动时传 `requireManual: true`。在途订单只接受更严格的边界。
2. 发单人调用 `POST orders`，传入 `text`、`budget`、`mode`、`deadline`、`deliveryDay`、`pilot: true` 和本人核对后的 `freezeConfirmed: true`。账本此时只记录冻结。每轮最多三名候选。学生页在发布前显示地点、截止时间和积分，发布时传入相同的 `publicHandoff` 公共点名称。服务端只向 `pilot.target` 分享本单的公共交接点并开始议价，不会代签额外请求。
3. 没有提供 `publicHandoff`、涉及楼栋或额外提出请求时，仍由本人逐项决定花积分、交接、位置。也可在同一张已展示三项明细的确认单上提交 `POST orders/{id}/consent`，传入 `target`、`actions: ["spend","meet","location"]`、`confirmed: true`、`budget`、`meeting`、`time`。拒绝或更换伙伴后，原授权不能沿用。已发布公共点的订单主动换人时，在 `POST orders/{id}/match/expand` 再提交原 `publicHandoff`、`deliveryDay`、`time` 和 `budget`，只对新一轮入选者生效。
4. 从 `GET events` 订阅本人可见的进度。三轮或五轮协商的每一条报价都由服务端检查。进入 `grace` 后，以 `undoUntil` 为准留出三秒。任一方可提交 `POST orders/{id}/undo` 撤销，或 `POST orders/{id}/pause` 转为人工审批。暂停、超出任一方委托范围、要求本人审批时，先由接单人 `accept`，再由发单人 `owner-confirm`。每次都要核对当前条款。单笔始终不超过 50 分，也不得超过已冻结预算。
5. 未接单按邀约时限退回。已成交且有交接日期时，过了约定时间才开始计算未履约的宽限期。接单人 `deliver` 后，发单人核对实物，调用 `confirm-delivery`，带上 `confirmed: true`、当前 `points` 和 `reportedAt`。如有争议则调用 `dispute`。管家确认分配时须提交当次 `judgmentId`、决定和理由。
6. 两人分别调用 `review`。异常组先调用 `credit/clusters/{id}/preview` 获取建议，再由管家在 `adjudicate` 确认同一 `previewId` 和申诉文本。日记取自 `GET orders/{id}/diary`。管家可从 `GET export/ledger.csv` 下载带 UTF-8 BOM 的复式流水。
