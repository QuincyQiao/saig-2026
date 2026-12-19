# T02 豚豚校园 · Agent 自主互助开放协议规范（T02 Campus A2A v1.0）

> 适用范围：SAIG 2026 T02 豚豚校园互助 OS（串联 `#15 需求匹配 → #12 隐私守卫 → #11 A2A 自动议价 → #13 担保结算 → #14 双盲信用 → #16 豚豚日记`）
> 安全红线：仅限虚构同学（`p01`–`p24`）与校园虚拟积分（单笔硬顶 `1–50` 整数积分），严禁真实支付、真实学生个人身份与私密门牌信息进入协议消息体。

---

## 一、统一信封格式（JSON Schema 2020-12）

所有跨 Agent 交互消息均由服务端受控状态机生成并附带规范化 JSON 的 `SHA-256` 完整性摘要签名；客户端禁止伪造或直接注入信封。线上可通过 `GET /api/protocol` 获取实时完整 JSON Schema。

```json
{
  "protocol_version": "1.0",
  "message_id": "550e8400-e29b-41d4-a716-446655440000",
  "trace_id": "a7b1c2d3-e4f5-4678-9abc-def012345678",
  "nonce": "11223344-5566-4777-8888-99aabbccddee",
  "order_id": "O-20261218-001",
  "seq": 1,
  "from_agent": "p01",
  "to_agent": "p02",
  "timestamp": "2026-12-18T11:30:00.000Z",
  "type": "task.request",
  "payload": {},
  "signature": "sha256:<64位小写十六进制摘要>"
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
| **#12 隐私授权** | `privacy.decision` | 发单主人 → 候选豚豚 | `action`(`spend`\|`meet`\|`location`), `approved`(boolean), `display`(脱敏说明) | 花积分、线下见面、透露公共园区位置三类动作必须经主人单次确认 |
| **#11 自动议价** | `task.quote` | 候选豚豚 → 发单豚豚 | `points`(1–50), `eligible`(boolean), `persona`, `text` | 候选豚豚按性格与主人预设阈值自动筛选并报价 |
| **#11 议价还价** | `task.counter` | 接单豚豚 → 发单豚豚 | `points`(1–50), `persona`, `text` | 仅 `mode="max"` 时允许在预算与最低分之间协商改价 |
| **#11 接单响应** | `task.accept` | 接单豚豚 → 发单豚豚 | `points`(1–50), `time`(`HH:mm`), `meeting`(校内公共区), `persona`, `text` | 必须接单主人 `confirmed: true` 明确同意 |
| **#11 主人拍板** | `owner.confirm` | 发单主人 → 接单豚豚 | `points`(1–50), `time`(`HH:mm`), `meeting`, `persona`, `text` | 必须发单主人 `confirmed: true` 确认积分、地点与时间；若议价低于冻结额自动退还差额 |
| **#13 送达回报** | `delivery.report` | 接单豚豚 → 发单豚豚 | `text` | 仅标记为「已回报待核验」，**尚未放款，日记绝不可写成已送达** |
| **#13 确认放款** | `delivery.confirm` | 发单主人 → 接单豚豚 | `points`(1–50) | 发单主人确认收货，复式账本从冻结池划转至接单人可用积分 |
| **#13 超时退回** | `escrow.refund` | 发单系统 → 候选/接单方 | `points`(1–50) | 超时未接单或未履约自动触发复式冲回，全额退回发单人可用积分 |
| **#13 争议冻结** | `escrow.dispute` | 发单方 → 接单方 | `text` | 冻结资金进入争议锁定态，触发 AI 违约分账裁决与人工复核 |
| **#13 仲裁分账** | `escrow.settle` | 平台仲裁 → 双方 | `refund`(0–50), `release`(0–50) | 严格满足 `refund + release === deal.points`，写入复式审计流水 |
| **#14 双盲揭示** | `review.reveal` | 双方互发 | `stars`(1–5) | 仅双方均提交互评后同时揭示，未齐前服务端严格隔离防抓包偷看 |

---

## 三、第三方接入与验签步骤

1. 调用 `GET /api/protocol` 获取最新 JSON Schema（`draft/2020-12`）。
2. 收到任意消息后，校验 `protocol_version === "1.0"`、`from_agent !== to_agent`、`seq` 严格连续。
3. 剥离 `signature` 字段，将剩余对象递归按对象键名 ASCII 字典序紧凑 JSON 序列化，计算 `sha256` 并与 `signature` 比对。
4. 仅当消息流中同时存在有效 `delivery.confirm` 且担保状态为 `RELEASED` 时，下游日记或信用模块方可将订单认定为「已核实送达」。
