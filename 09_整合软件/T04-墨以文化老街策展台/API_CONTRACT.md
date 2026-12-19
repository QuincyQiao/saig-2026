# 墨以文化 · 汉口老街数字策展与文创工坊

T04　｜　Node.js ≥ 22.14　｜　原生 ES 模块，无需安装 npm 包

## 启动与请求约定

- 启动用 `node server.mjs`。默认 `HOST=127.0.0.1`、`PORT=8904`。`createServer({dataDir, heartbeatMs})` 返回尚未监听的 Node HTTP Server。测试用 `SAIG_AI_OFFLINE=1 node --test tests/*.test.mjs`。
- 所有路径相对于当前房间。下文的 `/api/...` 在前端写成 `new URL('./api/...', location.href)`，不要从域名根目录拼。静态资源、响应字段 `image`、`src`、`svgUrl`、`posterUrl`、`downloadUrl` 也是相对路径。`/saig26/suite/T04/~<room>/` 与 `/saig26/run/T04/~<room>/` 的同名房间共享数据。若网关已去前缀，每个房间应使用独立的进程和数据目录。
- POST、PATCH 发送 UTF-8 JSON 对象，通常限 64 KiB，自查限 12 MiB。成功返回 HTTP 200 和 `{ok:true,...}`，下文省略公共 `ok`。失败返回 `{ok:false,error:string}`。400 输入错误，403 权限或保护规则，404 记录不存在，405 非只读静态请求，409 冲突、已满或重复，413 超限，416 音频范围错误，422 业务校验失败，500 存储或服务异常。二进制和 SSE 成功时没有 JSON 包装。时间戳为 ISO 8601，`dateText` 是活动展示时间。
- 前端始终显式传角色，使用 `X-T04-Role: curator` 或 `X-T04-Role: visitor`，也支持 `?role=curator|visitor` 及写请求体 `role`。任一位置出现 visitor、无效角色或冲突时按游客处理。下文 **公开** 可由游客访问，其余 **策展**。游客请求私有端点返回 403。访客列表和凭证接口按白名单组装响应。
- 仅在未开启商用模式且未配置 `T04_CURATOR_TOKEN` 时使用演示角色。此时未声明角色的活动、SSE、问答日志请求默认游客，其余业务接口默认策展。演示模式允许访问企业管理接口，仅用于隔离的演示数据。
- 正式使用请配置 `ENTERPRISE_ADMIN_PIN` 并启用 `ENTERPRISE_LOCK=1`。向 `POST /api/enterprise/login` 提交 `{id:"admin",pin}`，后续携带会话 Cookie 或使用 `Authorization: Bearer <凭据>`。凭据可用登录返回的 token、`ENTERPRISE_API_TOKEN` 或兼容的 `T04_CURATOR_TOKEN`。锁权后仅策展会话或有效管理凭据可访问策展接口，声明角色不能代替登录。不要把凭据放在 URL、静态脚本或游客二维码中。
- 企业接口以 `/api/enterprise/` 为前缀。`GET session` 查询身份，`POST logout` 注销。`GET backup` 导出当前房间业务快照，含报名和受控文件，应妥善保管。`POST restore` 提交 `{backup}` 恢复，限 32 MiB。`POST go-live` 提交 `{confirm:true,keepCatalog:true}` 清空业务记录并保留自定义点位，传 false 可一并清空自定义点位。恢复和清空前自动备份，账号与密钥不随业务快照迁移。
- 静态 GET / HEAD 仅开放 `public/` 内 HTML、CSS、JS、SVG、WebP、PNG、JPEG、MP3、JSON 及 `samples/` 图片。MP3 支持单段 `Range: bytes=起点-终点` 和 206。上传的原件、导出件、运行目录与代码不在静态目录。用户文本和模型文本按纯文本渲染，上传的 SVG 仅作附件下载。
- 数据目录依次取 `T04_DATA_DIR`、`DATA_DIR`，默认 `data/runtime`，只读时使用系统临时目录下按路径区分的目录。临时盘可能被系统回收。单进程管理一个目录。首次启动自动生成两条全流程示例，示例均为演示数据。`workspace.json`、`craft-projects.json`、`activities.json` 和 `registrations/<activityId>.json` 按文件替换，`qa-log.jsonl`、`compliance-ledger.jsonl`、`judge-audit.jsonl` 逐行追加。`vault/` 保存受控文件，下载时复算摘要。

## 前端串联

```js
const base = new URL('./', location.href)
async function post(path, body, role = 'curator') {
  const response = await fetch(new URL(path, base), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-T04-Role': role },
    body: JSON.stringify(body)
  })
  const data = await response.json()
  if (!response.ok) throw Error(data.error)
  return data
}
const { project } = await post('api/craft/generate', { buildingId: 'bagong' })
const inspection = await post('api/compliance/inspect', {
  craftProjectId: project.id, variant: 'flat', product: 'postcard'
})
if (inspection.code !== 'LABEL_REQUIRED' || !inspection.visible || inspection.protected)
  throw Error('请核对作品原件')
const asset = await post('api/compliance/stamp', {
  inspectionId: inspection.id, approvedForEvent: true
})
const { activity } = await post('api/events/activities', {
  title: '洞庭街的红砖与拱窗', dateText: '周六 14:00',
  buildingIds: [project.buildingId], approvedAssetIds: [asset.id], capacity: 18
})
const entry = new URL(activity.registrationPath, base)
const qr = new URL('api/qr', base)
qr.searchParams.set('text', entry.href)
```

`entry` 是游客手机入口，`qr` 是该入口的二维码图片地址。网站反代需保留外部域名、协议及房间路径，独立局域网演示需从手机可达的主机地址进入。`127.0.0.1` 只在本机可达。直接下载印刷稿或 CSV 时，使用带角色的 fetch 并将 Blob 存盘。

## 通用与实时流

| 方法与路径 | 角色 | 请求与成功响应 |
| --- | --- | --- |
| GET `/api/health` | 公开 | `{service,suite:"T04",version,aiSocket:boolean}`。aiSocket 仅表示环境变量存在 |
| GET `/api/qr?text=...` | 公开 | URL 编码后的非空文本，原文最多 213 个 UTF-8 字节。返回本地 SVG，M 级纠错 |
| GET `/api/workspace` | 公开 | `{workspace}`，公开字段 `revision,buildingId,activityId,updatedAt`，策展多 `craftProjectId,assetId` |
| POST `/api/workspace/focus` | 策展 | `{buildingId?,activityId?}` 至少一个，显式 null 清空，返回 `{workspace}` |
| POST `/api/workspace/reset` | 策展 | `{confirm:true}` 重建当前房间示例，清除该房间项目、活动、报名、提醒、原件缓存、台账、问答，保留审计，版本递增，返回 `{workspace}` |
| GET `/api/events?role=visitor` 或 `?role=curator` | 公开 | `text/event-stream`，事件名见下表，data 每次是一行 JSON |

| 事件 | 策展载荷 | 游客载荷 |
| --- | --- | --- |
| `connected`、`workspace_updated` | 当前 workspace 本体 | 只有四个公开字段 |
| `heartbeat` | `{revision,at}`，默认 15 秒 | 相同 |
| `qa_logged` | `{revision,id,unverified}` | 不发送 |
| `craft_created` | `{revision,craftProjectId}` | 不发送 |
| `compliance_updated` | `{revision,assetId,code,approvedForEvent}` | 不发送 |
| `activity_updated`、`registration_created`、`checkin_updated` | `{revision,activityId,remaining}` | 相同，无姓名、联系方式、票码或名单 |
| `judge_updated` | `{revision,audit_id,stage}` | 不发送 |

每次落盘后推送领域事件及 `workspace_updated`。重连按 connected.revision 重新拉取，不依赖历史重放。活动通知只提示数据已变动。策展端按活动重取列表，游客端按当前活动和本机保存的凭证重取本人状态。网关对 SSE 应关闭响应缓冲。示例中的 `ticketCode` 来自本人报名响应。

```js
const stream = new EventSource(new URL('api/events?role=visitor', base))
async function refreshTicket() {
  const path = 'api/events/activities/' + activityId + '/ticket/' + encodeURIComponent(ticketCode)
  const response = await fetch(new URL(path + '?role=visitor', base))
  if (response.ok) renderTicket(await response.json())
}
for (const type of ['checkin_updated', 'activity_updated']) {
  stream.addEventListener(type, event => {
    if (JSON.parse(event.data).activityId === activityId) refreshTicket()
  })
}
stream.addEventListener('connected', refreshTicket)
```

## 23　老街史料导览

| 方法与路径 | 角色 | 请求与成功响应 |
| --- | --- | --- |
| GET `/api/heritage/buildings` | 公开 | `{meta,buildings:Building[]}` |
| POST `/api/heritage/buildings` | 策展 | `{id?,name,summary?,address?,year?,aliases?,sources}` 返回 `{building}`。名称和说明可传中文字符串或 `{zh,en}` |
| PATCH `/api/heritage/buildings/:id` | 策展 | 提交修改字段和完整 sources，返回 `{building}`。内置档案的修改只在本房间覆盖 |
| DELETE `/api/heritage/buildings/:id` | 策展 | 删除自定义点位或撤销内置档案的修改。活动引用中的新增点位返回 409 |
| GET `/api/heritage/sources` | 公开 | `{meta,sources:Source[]}`，按建筑展开，引用按 buildingId + id + page 定位 |
| POST `/api/heritage/ask` | 公开 | `{question:string,buildingId?,lang?}`，问题 1 至 240 字符。lang 为 zh、en，省略自动识别。返回下述 Answer |
| GET `/api/heritage/qa-log` | 策展 | `{entries:[{id,at,lang,buildingIds,question,unverified,guardReason,model_source}]}`。question 为建筑与意图摘要或占位文本，不存原问题 |

- 新增和修改均须提供至少一条 `sources:[{doc,label,factSummary,factSummaryEn?}]`，缺失或不完整返回 422。策展人负责核对文献原文和摘录。自定义记录保存在当前数据目录的 `custom-buildings.json`，问答只从文献摘录中取材。
- Building 含 `id,order,category,district,name:{zh,en},aliases,year,street,address,price,hours,summary,sources,tags,lon,lat,nearby,followUps`。说明字段按 zh/en 取用，price/hours 的 raw 为 null 表示未载。部分记录有 `builder,architect,metro,duration`。`image,imageCaption` 标注自有街景或设计参考与建筑实景的区别。`motif:{name,shape,palette,description}` 提供母题、造型、三色卡和原貌依据。
- Source 含 `id,kind,doc,label,checkedAt,page?,factSummary,factSummaryEn,archiveHost?,documentPath?`。公开材料用文献名和归档字段溯源，不会自动联网。Answer 中另有建筑名及编号。
- Answer 含 `lang,answer,matchedBuildings:[{id,name,nameEn,page}],sources,unverified,guardReason,intents?,followUps,meta,audio,model_source`。未知、野史、错误年代及未记载字段返回 200，`unverified:true,sources:[],matchedBuildings:[]` 且明确写出“暂无确切资料”。成功时从本地档案抽取带出处答案。`/work/23` 只对可核实问题排序已有出处、跟进问题，不接受模型任意改写史实。
- `Building.audio.zh/en` 与 `Answer.audio` 元素均为 `{src,text}`。这是预录导览片段提示，未匹配时为空数组。旧录音中存在与修订档案不同的年代，不要直接按文件顺序播放。完整索引位于 `audio/manifest.json`。

## 22　建筑纹样工坊

以下均为策展接口。`P` 代表 `/api/craft/projects/:id`。

| 方法与路径 | 请求与成功响应 |
| --- | --- |
| POST `/api/craft/generate` | `{buildingId?,theme?,notes?}`，主题或建筑至少一项，主题最多 64 字符，备注最多 120。返回 `{project}` |
| GET `/api/craft/projects` | `{projects:Project[]}` |
| GET `P` | `{project}` |
| PATCH `P` | 传需修改的 buildingId、theme 或 notes，创建带 previousId 的新项目并保留送审版本，返回 `{project}` |
| GET `P/svg/:variant` | 同源图案 SVG 预览 |
| GET `P/print/:product?variant=flat&format=pdf` | SVG 或 PDF 附件，默认 line 和 svg。PDF 具有 MediaBox、TrimBox、BleedBox |
| GET `P/provenance.csv` | 来源、许可、用途与素材名称，UTF-8 BOM |
| POST `P/render-png` | `{variant?,product?,implicit?:boolean}` 返回 PNG 字节，长边 1200 px，始终保留可视角标，implicit 默认 false。印刷使用矢量稿 |

Project 含 `id,previousId?,createdAt,buildingId,theme,notes,motif,palette,seed,sources,label,model_source,variants,products,provenance`。variants 元素 `{id,index,name,svgUrl}`，依次为 `line` 线稿版画、`flat` 扁平几何、`seal` 纹样印章，也可使用数字 0、1、2。provenance 元素 `{material,source,license,use}`。`/work/22` 可提供三色卡及节奏，矢量结构由受控几何生成。自由主题不冒用建筑出处。

| product | 成品 widthMm × heightMm | 单边 bleedMm | 含出血 fullWidthMm × fullHeightMm |
| --- | --- | --- | --- |
| postcard 明信片 | 148 × 100 | 3 | 154 × 106 |
| tote 帆布袋 | 340 × 380 | 5 | 350 × 390 |
| magnet 冰箱贴 | 70 × 50 | 3 | 76 × 56 |

## 25　原字节自查与版权台账

以下均为策展接口。选取一个来源，不得混用。

- `{base64,fileName?,source?,license?,declaration?}`，可直接传 Base64 或图片 data URL。支持 PNG、JPEG、UTF-8 SVG。兼容 image、imageBase64、fileBase64、dataUrl 作为 base64 的替代字段。建议原件不超过 8 MiB。
- `{sampleName:"江岸-07.png"}`。样本列表可由批量接口取得，公开静态预览用 `samples/` 加编码后的文件名。
- `{craftProjectId,variant?,product?,implicit?}`。服务端直接渲染同版文件。默认 line、postcard、仅显式角标。
- 已存原件可传 `{inspectionId}` 复用受控文件和原申报。`assetId` 是同义字段。复用时仅可补充原登记中缺少的来源、许可和声明。登记名 `name`、素材来源 `source`、许可 `license`、声明 `declaration` 可随首次送检传入。

| 方法与路径 | 请求与成功响应 |
| --- | --- |
| POST `/api/compliance/inspect` | 来源对象与可选 `approvedForEvent`。检测、登记原件，直接返回 LedgerRow |
| POST `/api/compliance/stamp` | 来源对象及 `{producer?,record?,placement?,approvedForEvent?}`。仅追加新块，校验读回成功才登记，直接返回副本 LedgerRow |
| GET `/api/compliance/vault/:id/download` | 按台账编号下载对应版本的原始字节，文件类型依格式决定 |
| POST `/api/compliance/batch-samples` | `{}` 返回 `{rows,total,scored,correct,accuracy}`，accuracy 为 0 至 1。rows 每项含 sampleName、检测结果、`expected:{visible,implicit}` 和 correct。只计分，不写台账 |
| GET `/api/compliance/ledger` | `{ledger:LedgerRow[]}`，按登记顺序 |
| GET `/api/compliance/ledger.csv` | UTF-8 BOM，公式前缀转义，含 SHA-256、原件摘要、登记来源、七字段与审批结果 |

LedgerRow 结构如下。

```json
{
  "id":"asset-…","at":"…","action":"stamp","parentId":"asset-…",
  "meta":{"name":"红砖窗影","source":"墨以文化 · AI辅助生成","license":"自有程序图形","declaration":""},
  "origin":{"craftProjectId":"craft-…","buildingId":"bagong","variant":"flat","product":"postcard"},
  "format":"PNG","width":1200,"height":826,"bytes":12345,
  "sha256":"…","originalSha256":"…","visible":true,"box":{"side":"右下","x":865,"y":712,"width":168,"height":37},
  "implicit":true,"protected":true,"complete":true,
  "record":{"Label":"1","ContentProducer":"墨以文化","ProduceID":"asset-…","ReservedCode1":"","ContentPropagator":"","PropagateID":"","ReservedCode2":""},
  "code":"COMPLIANT_PASS","classification":{"code":"COMPLIANT_PASS","risk_level":"LOW","risk_flags":[]},
  "approvedForEvent":true,"downloadUrl":"api/compliance/vault/asset-…/download"
}
```

- `origin` 也可能是 `{sampleName}` 或 `{upload:true}`。`original` 为补标前检测信息。无标识时 record 或 box 可能为 null。`visible:null` 表示当前解码无法判定。`sources,ai_signals,non_ai_signals,copyright_flags,conclusion,compliance_conclusion` 提供证据。角标检测依赖像素笔画或 SVG 文本特征，不能代替逐字 OCR 或权属核验。
- placement 支持 PNG `iTXt`（默认）、`tEXt`、`zTXt`，JPEG `COM`（默认）、`APP1`（XMP），SVG `metadata`。record 可填写示例中的七个字符串字段，默认 Label 为 1，ContentProducer 默认墨以文化，ProduceID 默认新编号。Label 接受 1、2、3。已检出标识、凭证或生成者信息时只读，重复补标、去标和覆盖请求均 403 并写入审计。
- `COMPLIANT_PASS` 表示检测到显式角标和完整隐式记录。`ORIGINAL_VERIFIED` 表示未检出 AI 信号，仍须核实原创来源。`LABEL_REQUIRED` 表示待补标或字段待复核。`HIGH_RISK_BLOCKED` 为命中版权红线。仅前两类经来源、许可及检测状态校验后可显式设置 `approvedForEvent:true`。已经双标的原件可再次 inspect 并授权入库。缺显式标识时追加隐式字段不会改变画面，也不会自动通过。活动绑定的是已过审行的 id，不能使用项目编号代替。

## 24　活动、报名与核销

`A` 代表 `/api/events/activities/:id`。

| 方法与路径 | 角色 | 请求与成功响应 |
| --- | --- | --- |
| GET `/api/events/activities?ticketCode=MY-XXXX` | 公开 | `{activities:Activity[]}`。可省略票码，游客仅在匹配的活动中多一个 ticket |
| GET `A` | 公开 | `{activity}`，同样支持 ticketCode |
| POST `/api/events/activities` | 策展 | `{title,location?,dateText?,capacity?,audience?,buildingIds?:string[],approvedAssetIds?:string[]}`，返回 `{activity}`。兼容 theme、venue、date 或 startAt。capacity 为 1 至 200 的整数，默认 24 |
| PATCH `A` | 策展 | 传需修改的活动字段，重新生成计划，返回 `{activity}`。已有报名后不可改主题、换路线或将容量调低到已报名人数以下 |
| GET `A/poster.svg` | 公开 | 杂志版 SVG，含建筑纹样、活动主题、时间地点、用途声明、AI 标识和当前房间报名码 |
| POST `A/register` | 公开 | `{name,contact?,consent:true}`，昵称 1 至 32 字符，可选联系方式不超过 64 字符。允许 nickname、phone、agreePurpose 作为对应别名。返回 Ticket 加 `remaining,confirmation,qrData,qrSvg` |
| GET `A/ticket/:code` | 公开 | 限本活动的本人票码，返回 Ticket 加 `reminders:[{at,message}]`。跨活动返回 404 |
| POST `A/checkin` | 策展 | `{ticketCode}`，支持 code 或扫码结果 qrData。返回 Ticket 加 `alreadyCheckedIn,reminders`，重复核销不重复计数 |
| POST `A/reminders` | 策展 | `{kind:"before24h"或"before2h"}`，默认 before24h。返回 `{reminder:{id,activityId,at,kind,count,message,channel:"ticket"}}` |
| GET `A/registrations.csv` | 策展 | 本场签到表，UTF-8 BOM，防公式注入。仅限本活动签到核验与提醒 |
| GET `A/summary` | 策展 | `{summary:{activityId,title,dateText,location,registered,checkedIn,remaining,attendanceRate,reminderCount,assets,route,recap,next}}`。到场率为已核销人数除以报名人数，零报名取 0 |

企业群通知可通过 `POST /api/enterprise/webhooks` 配置。新报名触发 `registration_created`，首次核销触发 `checkin_updated`。仅推送活动和人数统计，推送记录见 `GET /api/enterprise/webhooks/logs`。

Activity 公开字段为 `id,title,dateText,location,capacity,remaining,buildingIds,posterUrl,registrationPath,purpose,copy,ticket?`。copy 含 `wechat,xiaohongshu,board` 三个字符串。策展端另有 `registered,checkedIn,registrations,reminders,approvedAssetIds,audience,createdAt,updatedAt,model_source,posterLabel,plan`。plan 含定位 positioning、筹备 timeline、路线 route、流程分工 routeAndRoles、物料 materials、预案 risks 和文案 copywriting。活动时间与地点按登记文本判重，当前不推算交叠时间段。

Ticket 只含 `activityId,ticketCode,checkedIn,checkedInAt,status`。状态为“待核销”或“已核销入场”。票码为随机的 `MY-XXXX`，凭码查询，请仅在对应活动的本机界面保留。registrationPath 是报名入口，qrData 是核销码，两者用途不同。策展名单每项另有 `name,contact,consent,registeredAt`。报名和提醒仅写该场目录文件，提醒记录的 codes 不会返回游客。调用 reminders 时自动为本场已同意且尚未签到者生成站内提醒，游客刷新本人票页即见。两个 kind 是模板选择，不会在后台定时发送短信、微信或邮件。不接收外部名单、营销或自由群发内容。

## 四阶段裁决与审计

| 方法与路径 | 请求与成功响应，均限策展端 |
| --- | --- |
| POST `/api/ai/judge` | `{stage,input}`，返回下述统一裁决对象 |
| POST `/api/ai/judge/:id/override` | id 为原 audit_id。传 `{decision,reason?}`，返回 `{override:{type,stage,audit_id,original_audit_id,original_decision,decision,reason,actor,at}}` |
| GET `/api/ai/judge/audits` | `{audits:[...]}`，含原裁决 judge、人工复核 override、保护拒绝 denied 三类记录 |

| stage | input 常用字段 | 业务与裁决路径 |
| --- | --- | --- |
| heritage | question、buildingId、lang | `/work/23`，`/judge/23` |
| craft | craftProjectId 或 theme、buildingId，另可传 product、widthMm、heightMm、bleedMm | `/work/22`，`/judge/22` |
| compliance | assetId 或 inspectionId，未登记的声明需复核 | 本地原字节检测，`/judge/25` |
| event | activityId 或 title、location、dateText、capacity、venueCapacity、audience、approvedAssetIds | `/work/24`，`/judge/24` |

统一裁决含 `ok,stage,type,decision,verdict_label,confidence,reasoning,evidence:string[],risk_flags:string[],suggested_action,auto_executed,needs_human_review,model_source,latency_ms,audit_id,at`。confidence 为 0 至 1。离线决策用 AUTO_ALLOW、AUTO_BLOCK、REVIEW，线上允许业务决策码。auto_executed 反映本次自动裁决落账，裁决和人工意见均不会替代实际的审批、报名或核销接口。覆写追加新记录，保留原结论，无法取消红线。

仅服务端读取 `SAIG_AI_SOCKET`，通过 Unix Socket 提交 HTTP POST。工作请求为 `{consent:true,action,input,context,schema}`，裁决请求为 `{consent:true,scenario,input,context}`。不向模型传文件字节、报名名单、联系方式、票码或客户端自定模型与系统指令。`SAIG_AI_OFFLINE=1`、未配置、超时或响应无效时采用本地引擎。硬性违规直接本地拦截。默认工作和裁决超时分别为 22000、12000 毫秒，可通过 `SAIG_AI_WORK_TIMEOUT_MS`、`SAIG_AI_TIMEOUT_MS` 调整。
