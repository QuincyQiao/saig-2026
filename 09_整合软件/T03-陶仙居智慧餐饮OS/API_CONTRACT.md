# T03 陶仙居智慧餐饮 OS — 前后端统一接口契约

## 1. 基础约定
- 服务监听：`PORT = Number(process.env.PORT || 8903)`，`HOST = process.env.HOST || '127.0.0.1'`。
- 数据持久化：`process.env.SAIG_DATA_DIR || path.join(ROOT, 'data', 'runtime')` 下的 `store.json`（原子写 tmp+rename），刷新重启状态不丢。
- CSP 安全头：`default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`。前端严禁内联 `<script>` 与 `onclick=""`，所有资源与 API 一律使用相对路径 `./...`。
- 角色隔离：请求头 `X-Role: customer | owner` 或查询参数 `?role=customer|owner`（缺省为 `customer`；店长接口必须显式 `owner`，否则返回 HTTP `403`）。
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
  - `role=owner`（完整经营视图）：
    - `{ role: "owner", revision, shop, categories, noteOptions, menu, orders, kpis, ledger, reports, forecast, weather, reviews, reviewStats, posters, posterCopy, members, loyaltyStats, campaigns, auditLogs }`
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
  - 请求 `{ tableNo, diningType: "dine_in"|"takeout", items: [{ itemId, qty }], notes?: string[], dietaryAvoid?: string[], memberId?: string, couponId?: string }`
  - 校验售罄与价格一致性（金额完全由服务端按当前菜单实时计算，若核销会员券则校验归属、门槛与未使用状态）。
  - **自动联动**：
    1. 入库新订单并推送后厨队列；
    2. 自动写入 `#18` 当日营业流水（按实收）并立即按 BOM 配方重算明日备料建议；
    3. 若关联了 `memberId`，自动增加消费积分（1元=1分）、更新最近到店时间、达标每满100分自动赠「满20减5老客回馈券」、核销已选优惠券、实时重算 `#21` 复购率；
    4. 广播 SSE `order.created`。
  - 返回 `{ ok: true, order, ticket, revision, memberUpdate?, forecastDelta }`
- `PATCH /api/orders/:id/status`（仅 `owner`）
  - 请求 `{ status: "preparing" | "ready" | "completed" }` -> 更新后厨进度并广播 SSE，顾客端实时同步。
- `PATCH /api/menu/:id`（仅 `owner`）
  - 请求 `{ priceCents?, soldOut?, desc?, name?, allergens? }`
  - 红线守卫校验 `name`/`desc`：命中极限词/功效词/假评价返回 `422` `{ ok: false, error, hits, cleanSuggestion }`。
  - 更新后立即联动刷新 `#17` 菜单与 `#20` 海报/菜单图实价，广播 SSE `menu.updated`。

## 4. #18 语音记账与销量驱动备料（仅 `owner`）
- `POST /api/ledger/voice`（仅 `owner`）
  - 请求 `{ transcript, date?, previewOnly?: boolean }`
  - 纠偏噪声错字（如“鱼子炸江面”→“招牌鱼籽炸酱面”、“鲜面调”→“手工碱面/鲜面条”），解析多笔收入/进货支出；检测单价异常波动（如高于参考单价 12%+ 触发预警）；生成 `aiJudge`。
  - 若 `previewOnly` 为 false 则写入店主专属台账、更新日报/周报与备料模型并广播 SSE。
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
- `GET /api/posters`（需 `owner`，也可供公开展示脱敏成品列表）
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
- `POST /api/members/join`（顾客一步入会，顾客/店长均可）
  - 请求 `{ nickname, favoriteDish?, tasteNote?, birthdayMonth?, consent: boolean, consentChannel?: "wechat"|"sms"|"none" }`
  - 自动生成脱敏虚拟号 `模拟号-XXXX`、赠 20 迎新积分；若当月生日自动发「满25减8 生日鱼籽面专属券」；记录明确授权时间戳；广播 SSE `member.updated`。
- `POST /api/members/:id/consent`（顾客一步退订或重开授权，顾客/店长均可）
  - 请求 `{ consent: boolean, consentChannel?: "wechat"|"sms"|"none", reason? }`
  - `consent: false` 立即生效（一步退订），写入审计日志并禁止后续一切触达消息，广播 SSE `member.updated`。
- `POST /api/loyalty/recommend`（仅 `owner`）
  - 请求 `{ segment?: "all"|"vip"|"birthday"|"sleeping"|"new" }`
  - AI 评估各老客分层、推荐触达时机、券面额与合规文案，显式剔除未授权/已退订会员并说明原因，返回 `plan` 与 `aiJudge`。
- `POST /api/loyalty/send`（仅 `owner`）
  - 请求 `{ memberIds: string[], templateId?, message, grantCoupon?: { title, minSpend, discountAmount } }`
  - **绝对红线**：
    - 校验文案是否含极限词/功效词/假评价（违规返回 `422`）；
    - 对每个 `memberId` 严格检查 `member.consent === true && member.status === 'active'`：若包含未同意/已退订会员，当全部目标均未授权时直接返回 `403` `{ ok: false, error: "未经顾客同意严禁发送任何消息", blockedMembers }`；混合批量时严格拦截未授权名单写入 `blockedMembers` 审计，绝不发出！
  - 成功发送记录入 `campaigns` 与 `auditLogs` 并广播 SSE `campaign.sent`。
- `POST /api/loyalty/redeem`（顾客/店长均可）
  - 请求 `{ memberId, couponId, orderAmountYuan }` -> 校验归属、状态、门槛并核销，返回核销后实付金额。
