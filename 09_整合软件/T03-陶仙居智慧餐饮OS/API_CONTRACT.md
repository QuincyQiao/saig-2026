# T03 陶仙居智慧餐饮 OS — 前后端统一接口契约

## 1. 基础约定
- 服务监听：`PORT = Number(process.env.PORT || 8903)`，`HOST = process.env.HOST || '127.0.0.1'`。
- 数据持久化：`process.env.SAIG_DATA_DIR || process.env.DATA_DIR || path.join(ROOT, 'data', 'runtime')` 下的 `store.json`（原子写 tmp+rename），刷新重启状态不丢。
- CSP 安全头：`default-src 'self'; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`。前端严禁内联 `<script>` 与 `onclick=""`，所有资源与 API 一律使用相对路径 `./...`。
- 前端用 `X-Role: customer | owner` 或 `?role=customer|owner` 选择视图。店内启用登录后，服务端以企业会话校验权限，单改视图或角色头不能获得管理权限。未登录返回 `401`，无权操作返回 `403`。未开启登录时，店内视图仅供合成数据试用。
- 顾客端每个房间独立保存随机凭据，在请求头传 `X-Diner-Key`。订单与会员记录仅保存凭据摘要。桌号和会员编号都不能代替凭据。顾客端不转发店内会话。
- 业务写入携带 `Idempotency-Key`（或请求体 `idempotencyKey`）。同一操作者、路由与键重试时，原请求体返回首次事务回执，内容不同返回 `409`。最近 256 条回执随门店状态持久化。
- 备料、评价与复购优先调用赛用接口。判断和文案通道并行，单次等待上限 1.28 秒。不可用或结果未通过校验时，按当前业务数据本地生成。金额、库存、发券条件及顾客同意始终由业务代码判断。
- 统一 AI 裁决对象 `aiJudge`：
  ```json
  {
    "ok": true,
    "decision": "STRING_CODE",
    "verdict_label": "AI 裁决：可读结论",
    "confidence": 0.92,
    "reasoning": "核心判断依据",
    "evidence": ["证据1", "证据2"],
    "risk_flags": [],
    "suggested_action": "建议动作",
    "auto_executed": true,
    "needs_human_review": false,
    "model_source": "deepseek-flash | local-reasoning-engine",
    "latency_ms": 12
  }
  ```

## 2. 系统与实时流接口
- `GET /api/health`
  - 返回 `{ ok: true, service: "taoxianju-os", suite: "T03", aiSocket: Boolean(process.env.SAIG_AI_SOCKET), version: "1.0.0", revision, counts: { menu, orders, reviews, members } }`
- `GET /api/events?role=customer|owner`（SSE `text/event-stream`）
  - 连接即发 `event: connected`，后续任何状态变更广播 `event: update`（payload 含 `{ revision, type, summary, ts }`，如 `order.created`, `order.status`, `menu.updated`, `ledger.added`, `forecast.updated`, `review.created`, `review.replied`, `poster.updated`, `member.updated`, `campaign.sent`），并每 25s 发注释心跳 `: ping\n\n`。
- `GET /api/state?role=customer|owner&table=A1&memberId=M1001`
  - `role=customer`（严格裁剪敏感数据，绝不返回进货成本账本、全店会员名单、未发布差评内部草稿）：
    - `{ role: "customer", revision, shop, categories, noteOptions, menu, myOrders, activeMember, couponsForMember, publicRecentReviewsCount }`
  - 登录后，服务端按岗位收窄店内视图。`staff` 可查看未清台订单、菜品与桌台，管理菜单、加退菜及桌台收款。`kitchen` 只接收已派发的出餐信息，可打印和推进出餐，无收款、改价、审批、账本和会员权限。
  - `role=owner`（完整经营视图）：
    - `{ role: "owner", revision, shop, categories, noteOptions, menu, tables, orders, requiresApproval, kpis, ledger, reports, forecast, weather, reviews, reviewStats, posters, posterCopy, members, loyaltyStats, campaigns, auditLogs }`
- `POST /api/ai/judge`
  - 请求 `{ scenario, orderId?, input, context? }`（`orderId` 为 `"17"|"18"|"19"|"20"|"21"`，自动路由到对应多因子本地推演 + `SAIG_AI_SOCKET /judge/<id>`）。
  - 返回统一 `aiJudge` 对象。
- `POST /api/ai/override`（需 `owner` 角色）
  - 请求 `{ targetType, targetId, originalDecision, overrideDecision, reason }` -> 记录人工覆写留痕到 `auditLogs` 并广播 SSE。

## 3. #17 扫码点单 & 菜单后厨联动
- `POST /api/recommend`（顾客/店长均可）
  - 请求 `{ query, diners?, budgetYuan?, avoid?: string[], spice?: "none"|"mild"|"medium", diningType?: "dine_in"|"takeout", elderlyMode?: boolean }`
  - 响应 `{ ok: true, parsed: { diners, budgetYuan, avoided, avoidedLabels, spice, diningType, softPreferred }, recommendation: { items: [{ itemId, name, qty, unitPriceCents, subtotalCents, reason }], boxQty, boxTotalCents, totalCents, budgetFit, notes: string[], excludedItems: [{ id, name, reasons }] }, aiJudge }`
  - **硬约束**：售罄菜品与命中任意忌口/过敏原（鸡蛋、花生、香菜、葱蒜、海鲜、虾、鱼、酒精、猪肉、牛肉、芝麻、豆制品等）绝不出现在推荐列表中；总价严格等于菜单现价 + 打包盒费。
- `POST /api/orders`（顾客/店长均可）
  - 请求 `{ tableNo, diningType: "dine_in"|"takeout", items: [{ itemId, qty, unitPriceCents? }], notes?: string[], dietaryAvoid?: string[], memberId?: string, couponId?: string, expectedDueCents?: number }`。
  - 服务端按菜单现价重算，复核忌口、售罄、库存、打包盒与会员券。顾客提交的应付快照与现价不符时返回 `409`，不扣库存。
  - 默认占桌、扣减限量菜和餐盒余量、生成出餐小票并更新备料。顾客扫码单先记应收，`paidCents` 在收款前为零。收款时才计实收、成本和积分，备料量不再重复累计。旧版未绑定设备的试用请求和店内代下单保留原有付款方式。
  - 返回 `{ ok: true, order, ticket, revision, memberUpdate?, forecastDelta }`。`ticket.dispatched` 表明是否已派厨。
- `POST /api/settings/approval`（店长）
  - `{ requiresApproval: true }` 使新单先留库存、暂不派厨。店长在 `POST /api/orders/:id/approve` 提交 `{ decision: "approved"|"rejected" }`。同意后自动派厨，拒绝则归还余量与已占用的券。关闭开关不会绕过既有待审批项、退菜确认或顾客同意。
- `POST /api/orders/:id/extra`、`POST /api/orders/:id/request-refund`（原下单设备）
  - 加菜提交 `{ items: [{ itemId, qty, unitPriceCents }] }`，按当前价新增明细并保留原价。已收款、已清台或启用审批时需联系店员。
  - 申请退菜提交 `{ itemId, qty, reason }`。店长在 `POST /api/orders/:id/resolve-refund` 提交 `{ requestId, decision: "approved"|"rejected" }`。同意后按成交价冲销，恢复相应库存，出退菜单。同菜多次改价时按最近一次加菜优先冲销。
  - 店内现场确认的加、退菜分别用 `POST /api/orders/:id/add-items` 和 `POST /api/orders/:id/refund-item`。不可绕过同菜待处理的退菜申请。
- `PATCH /api/orders/:id/status`（店长、店员、后厨）
  - `{ status: "preparing" | "ready" | "completed" }` 推进实际出餐进度并广播。新单、加菜、退菜小票分别保留，打印时可选 58 或 80 毫米。
- `POST /api/tables/:tableNo/clear`（店长、店员）
  - `{ paymentMethod, expectedDueCents, orderIds }` 核对整桌待收金额与订单后收款清台。待决申请或过期快照返回 `409`。
- `POST /api/menu` 与 `PATCH /api/menu/:id`（店长、店员）
  - 新增填写 `name`、`category`、`priceCents`、`costCents`。修改可传 `priceCents`、`costCents`、`stock`、`soldOut`、`desc`、`name`、`allergens`。`stock: null` 表示不限量，零表示缺货。手动停售独立生效。传入 `expectedPriceCents`、`expectedCostCents`、`expectedStock` 可拒绝过期修改。
  - 红线守卫校验 `name`/`desc`：命中极限词/功效词/假评价返回 `422` `{ ok: false, error, hits, cleanSuggestion }`。
  - 更新后立即联动刷新 `#17` 菜单与 `#20` 海报/菜单图实价，广播 SSE `menu.updated`。

## 4. #18 语音记账与销量驱动备料（仅 `owner`）
- `GET /api/reports/shift-close` 与 `GET /api/export/shift-close.csv`
  - 订单净收为实收减退款，订单毛利为净收减订单成本。语音登记的采购支出另列在账本中，避免重复扣成本。日结可打印 A4 和导出中文表头的 UTF-8 BOM CSV。
- `GET /api/forecast/advice` 读取按当前销量和天气生成的备料说明，建议数量始终取自账本与配方。
- `POST /api/ledger/voice`（仅 `owner`）
  - 请求 `{ transcript, date?, previewOnly?: boolean }`
  - 纠偏噪声错字（如“鱼子炸江面”→“招牌鱼籽炸酱面”、“鲜面调”→“手工碱面/鲜面条”），解析多笔收入/进货支出；检测单价异常波动（如高于参考单价 12%+ 触发预警）；生成 `aiJudge`。
  - `previewOnly: true` 只预览。提交时缺金额、数量或品名将返回 `422`，账本在核验期间发生变化则返回 `409`。成功后写入台账，更新日报、周报与备料并广播。
  - 返回 `{ ok: true, corrections, entries, alerts, ledgerSummary, reports, forecast, aiJudge }`
- `POST /api/forecast/recalc`（仅 `owner`）
  - 请求 `{ weather: "sunny"|"cloudy"|"rainy"|"cold"|"hot", isWeekend?: boolean, overrides?: Record<string, number> }`
  - 基于 **30 天模拟历史流水 + 今日 `#17` 真实扫码销量 + 今日语音记账 + 明日天气/周末系数** 重算各原料明日建议备料量、采购单位、预估采购额与每条清晰理由，附带 `aiJudge`。
  - 返回 `{ ok: true, weather, isWeekend, forecast, aiJudge }`

## 5. #19 顾客评价与合规回复台
- `POST /api/reviews`（顾客/店长均可）
  - 请求 `{ orderId?, author?, rating: 1..5, dishesOrdered?: string[], content }`
  - 服务端立即执行 AI 情绪分类（含反讽差评识别）、痛点菜品归因、PII 自动打码展示与 AI 合规草稿初拟；差评自动标 `urgentAlert: true`；广播 SSE `review.created`。
  - 返回 `{ ok: true, review }`（`customer` 视角仅返回脱敏公开信息，不含内部运营策略）。
- `POST /api/reviews/:id/draft`（仅 `owner`）
  - 请求 `{ tone?: "sincere"|"warm"|"concise" }` -> 生成/重拟合规不套话回复草稿 + 菜品痛点归因 + `aiJudge`（严格禁赔付退款承诺、禁删评返现、禁极限词功效词、禁泄露顾客隐私）。
  - 返回 `{ ok: true, review, aiJudge }`
- `POST /api/reviews/:id/publish`（仅 `owner`）
  - 请求 `{ replyText, ownerConfirmed: true }`
  - **强制检查**：`ownerConfirmed !== true` 返回 `400`；`replyText` 经合规防火墙扫描（含隐私泄露/赔付承诺/删评返现/极限词/功效词）不通过返回 `422` `{ ok: false, error, violations }`。
  - 通过后写入发布状态与确认时间戳，清除差评未处理红点，广播 SSE `review.replied`。

## 6. #20 门店海报与小红书图文工坊（联动实时实价）
- `GET /api/posters`（仅 `owner`）
  - 返回当前 9 套物料（2 张 A2 门店竖版海报 `poster-a2-1`, `poster-a2-2`；1 张 A3 门店菜单图 `menu-a3`；6 张小红书 3:4 图文 `xhs-1`..`xhs-6`）的元信息、实时价格同步状态、配套小红书文案、合规状态与显式 `AI 辅助生成` 标识信息。
- `GET /api/posters/:id/svg`
  - 直接返回 `image/svg+xml` 原创矢量高清图（实时渲染当前 `#17` 菜单实价，强制包含显式 `AI 辅助生成` 合规角标与 `<metadata>` 隐式标识，零外链字体/图片）。
- `POST /api/posters/audit-copy`（仅 `owner`）
  - 请求 `{ headline, subline, body, dishIds?, autoRewrite?: boolean }`
  - 审核极限词/功效词/假评价/价格不符；若 `autoRewrite: true` 则由 AI 自动合规改写并给出改写前后对比与 `aiJudge`；若合规可一键应用到海报文案并广播 SSE `poster.updated`。
- `POST /api/posters/apply`（仅 `owner`）
  - 请求 `{ posterId?, headline, subline, tagline, highlightDishId?, themeKey?: "paper_vermilion"|"ink_gold"|"warm_brass" }`
  - 严格红线校验，禁止违规词入图（命中返回 `422`），成功后持久化并广播 SSE `poster.updated`。

## 7. #21 老客分层与授权复购引擎
- `POST /api/members/join`（顾客使用本人设备入会）
  - 请求 `{ nickname, favoriteDish?, tasteNote?, birthdayMonth?, consent: boolean, consentChannel?: "wechat"|"sms"|"none" }`
  - 自动生成脱敏虚拟号 `模拟号-XXXX`、赠 20 迎新积分；若当月生日自动发「满25减8 生日鱼籽面专属券」；记录明确授权时间戳；广播 SSE `member.updated`。
- `POST /api/members/:id/consent`（顾客可退订或重新授权，店内只能协助停用）
  - 请求 `{ consent: boolean, consentChannel?: "wechat"|"sms"|"none", reason? }`
  - 商用登录模式下，`consent: true` 须由顾客携带原入会凭据明确授权。店内不可代为同意。`consent: false` 立即生效（一步退订），写入审计日志并禁止后续一切触达消息，广播 SSE `member.updated`。
- `POST /api/loyalty/recommend`（仅 `owner`）
  - 请求 `{ segment?: "all"|"vip"|"birthday"|"sleeping"|"new" }`
  - AI 评估各老客分层、推荐触达时机、券面额与合规文案，显式剔除未授权/已退订会员并说明原因，返回 `plan` 与 `aiJudge`。
- `POST /api/loyalty/send`（仅 `owner`）
  - 请求 `{ memberIds: string[], templateId?, message, grantCoupon?: { title, minSpend, discountAmount } }`
  - **绝对红线**：
    - 校验文案是否含极限词/功效词/假评价（违规返回 `422`）；
    - 对每个 `memberId` 严格检查 `member.consent === true && member.status === 'active'` 和已同意的有效渠道：若包含未同意/已退订会员，当全部目标均未授权时直接返回 `403` `{ ok: false, error: "未经顾客同意严禁发送任何消息", blockedMembers }`；混合批量时严格拦截未授权名单写入 `blockedMembers` 审计，绝不发出！
  - 投递仅在赛用站内模拟，记录入 `campaigns` 与 `auditLogs` 并广播 SSE `campaign.sent`。不会发送真实短信、微信或通知外部顾客。
- `POST /api/loyalty/redeem`（顾客/店长均可）
  - 请求 `{ memberId, couponId, orderAmountYuan }` -> 校验归属、状态、门槛并核销，返回核销后实付金额。
