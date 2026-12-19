# 江岸平安街区 · 前端接口约定

使用 Node.js 22.13 或更新版本。运行 `node server.mjs`，默认地址为 `http://127.0.0.1:8901/`。可设置 `HOST`、`PORT`、`DATA_DIR`（兼容 `SAIG_DATA_DIR`）。无需安装依赖。测试命令为 `node --test tests/*.test.mjs`。测试优先使用回环 TCP，系统禁止监听时用 Node 双工流串接 HTTP 客户端、服务端和 SSE。

## 接入顺序

1. 入口使用以斜线结尾的房间地址。用 `new URL('./api/state', location.href)` 加载首屏，以 `id` 关联告警、点位、巡逻组和抓拍。子路径形如 `/saig26/suite/T01/~room/`。客户端脚本必须独立成文件，二维码函数为 `window.SAIG_QR_SVG(text, options)`。
2. 用 `window.DutyNet.events('./api/events')` 监听更新。直连使用同源 Cookie，子路径登录后的事件流和抓拍请求通过请求头传递会话。首包 `ready` 后和重连时重取状态。通知含单调递增的 `revision`，同一笔写入可能产生多个同版本事件。事件只提示刷新，落盘后的台账为准。
3. 用 `GET ./api/synth/scenarios` 构建控件。单次运行用 `POST ./api/synth/run`，要直接推送则在运行参数中加 `pushToBoard:true`。预览后再推送时，仅将返回的 `suggestedAlert` 原样送到入队接口。两种推送方式选一种。
4. 新增提示自动分级、分组并拟定预案。需要刷新研判时可调用 `POST ./api/ai/judge`。人工确认后可派巡，手机端依次接单、到场、选卡回传。由指挥席复核结案。页面刷新从台账恢复。
5. 桌面与手机共享同一服务实例的台账。演练模式默认免登录，企业模式按指挥席与巡检岗鉴权。房间访问控制和隔离由宿主负责，独立房间需使用独立数据目录。

以下路径省略房间前缀。写请求发送 JSON 对象，大小上限 64 KiB，含企业恢复请求。除企业组件、CSV、SVG、Markdown 和事件流，业务成功响应均为 HTTP 200 JSON，含 `ok:true`、`syntheticOnly:true`、`needs_human_review:true`、`auto_executed:false`。失败返回 `ok:false` 和 `error`。400 表示输入或格式错误，404 表示记录或路由不存在，409 表示状态冲突，422 表示隐私拦截或不满足入队条件。409 时重新取状态，保留手填内容。

只允许合成数据。所有写请求递归拒绝 `image / imageBase64 / imageDataUrl / dataUrl / file / buffer` 及二进制、图片和 multipart 载荷。切勿回传整个演练结果。姓名、身份、号码、人脸、查人请求均拒绝。复核备注只填演练情况。所有分数为演练参考值。

## 首屏与资源

|方法与路径|返回内容|
|---|---|
|GET /api/health|service、suite、version、aiSocket。aiSocket 仅代表配置了通道|
|GET /api/state|suite、revision、points、categories、alerts、captures、config、automation、patrolUnits、patrolCards、handovers、synthHistory、auditLog、examples|
|GET /api/events|事件名为 ready、alert_updated、config_updated、patrol_updated、synth_run、capture_updated、handover_updated。数据按需含 alertId、unitId、captureId、module、runId、triggered、reset|
|GET /api/alerts|可组合 module、status、pointId、severity 查询。返回 alerts、total。用 URLSearchParams 编码井号，如 module=%2301|
|GET /api/alerts/:id|返回 alert|
|GET /api/shot/:id.svg|传入告警或抓拍 ID，返回含水印的 1920 × 1080 SVG。告警可加 ?frame=0，帧号从 0 开始。直接使用记录的相对 shotUrl|
|GET /api/synth/scenarios|scenarios、config、points、examples。场景含 module、name、slug、riskWeight、params、presetKey、presets，跨镜另有 targets|

地图坐标使用原街区 SVG 坐标系，建议 viewBox 为 `0 0 840 520`。点位含 `id,name,x,y,zone,landmark,cameras`。告警含 `id,module,categoryCode,categoryName,pointId,pointName,camera,summary,severity,confidence,status,createdAt,updatedAt,metrics,timelineFrames,detections,shotUrl,auditLog,dispatch`。另有 `duplicate_group_id,deduplicated_count`，裁决后有 `judgment`，覆写后有 `override`。严重度取 low、medium、high、critical。记录时间戳带时区，展示与日报使用东八区。

## 九维演练

`POST /api/synth/run` 使用扁平参数，如 `{"module":"#04","pointId":"PT-04","seed":21,"motionType":"conflict","intensity":0.9,"participants":2,"pushToBoard":true}`。seed 为无符号 32 位整数。可用 preset 选择枚举场景，显式参数优先。#01、#07、#09 的 preset 支持 default、quiet、peak。

响应顶层含 `runId,module,pointId,pointName,camera,seed,triggered,severity,confidence,summary,metrics,detections,timelineFrames,dataUrl,elapsedMs,suggestedAlert,alertId,alert`。未触发时 suggestedAlert 为空，未入队时 alertId 和 alert 为空。dataUrl 可直接赋给 img.src，检测框 `{x,y,w,h,label,score,kind}` 均以左上角为原点，坐标与分数范围 0 到 1。时间帧含 index，动态序列用 offsetSec，抓拍序列用 timestamp。

|模块|输入与取值|主要指标与提示条件|
|---|---|---|
|#01 客流|peopleCount 0 到 10000，thresholds 可临时覆盖四级阈值|level、density、entryCount、exitCount、heatGrid 六行十列、forecast 当前至未来 10 分钟。达到蓝级起提示|
|#02 车流|vehicleType 取 car、motor、motorcycle、bike、bicycle、ebike、e_bike、scooter、non_motor、pedestrian。speedKmh 0 到 160，inRestrictedZone 布尔值|polygon、velocity、counts、highSpeed。车辆进入禁行区或非机动车超过限速提示，行人排除|
|#03 跌倒|postureType 取 fall、squat、sit、tie_shoe。durationSec 0 到 600|aspectRatio、lowSeconds、excluded，连续低姿超过 10 秒才提示|
|#04 动作|motionType 取 conflict、hug、dance、playful。participants 1 到 12，intensity 建议 0 到 1，也接受大于 1 至 100 的百分值|opposition、intensity、keyFrame。前后各 5 帧，中间帧索引 5，多人对向能量达标提示|
|#05 聚集|mode 取 surge、loiter、whitelist_queue、whitelist_show。crowdPeak 0 到 2000，whitelistEnabled，captureTime|13 帧每隔 30 秒，peopleCount 和 cohesion。increase、dwellSec、zone、whitelistHit。白名单同时匹配区域与时段才排除|
|#06 长条物|itemType 取 prop_blade、umbrella、selfie_stick、baguette、fan。reflectivity 同 intensity 范围|crop、edge、tip、aspectRatio、reflectivity、excluded。综合外形与反光评分|
|#07 跨镜|targetKey 取 TR-01 等轨迹组或 CAP-001 等抓拍编号，camerasCount 4 到 9|metrics 内含跨镜接口结果，至少两镜匹配才提示。cameraCount 表示命中镜数|
|#08 遮面与包裹|caseType 取 full_mask_stay、oversize_parcel、hanfu、cosplay、cap_mask。durationSec 0 到 3600，captureTime 为 HH:mm|顶层和 metrics 均含 gate，取 off、outside、on。仅开启且在时段内的持续全脸遮挡或超大件包裹提示。后三种输入为排除样例，统一返回 excluded，无检测框|
|#09 检索|queryText 为中文外观条件|parsedFilters、rankedResults、total。仅命中时可生成线索提示|

`PUT /api/config/:module` 成功返回完整 config。路径用两位数字，返回对象键为 module01、module02、module05、module08。可部分修改顶层字段。时段首尾均生效，开始晚于结束表示跨夜。演练按 captureTime 门控，未传时采用剧本默认时刻。

|路径尾段|示例请求体|
|---|---|
|01|`{"thresholds":{"blue":30,"yellow":50,"orange":80,"red":110}}`，整数严格递增|
|02|`{"polygon":[[0.2,0.2],[0.8,0.2],[0.5,0.8]],"speedLimit":15}`，3 到 24 个归一化顶点|
|05|`{"whitelistEnabled":true,"zones":["queue","show"],"start":"08:00","end":"22:00"}`|
|08|`{"enabled":true,"start":"22:30","end":"02:00","minStaySec":30}`，仅在值班员主动开启时发送。初始、重启、重置均关闭，重启保留时段|

## 抓拍、轨迹与检索

- `GET /api/captures` 接受 q、camera、from、to、review。返回 captures、total、examples。每条含 id、timestamp、time、camera、pointId、pointName、x、y、peopleCount、people、upper、garment、lower、bottom、items、silhouetteHash、targetTrackId、review、shotUrl。多人时 matchedIndex 指向命中的外观。#07 和 #09 顶部 22% 遮蔽。
- `PATCH /api/captures/:id/review` 发送 `{"review":"relevant","note":"时段相符"}`，返回 capture。review 允许 pending、confirmed、rejected、false_positive、relevant、irrelevant、reviewed。
- `POST /api/trace` 发送 `{"targetId":"CAP-001","minScore":0.78,"timeFrom":"14:00","timeTo":"16:00"}`。也可传 `{"appearance":{"upper":"红","garment":"外套","lower":"黑","bottom":"裤子","items":[{"kind":"双肩包","color":"黑"}]}}`。依次权重 0.32、0.14、0.22、0.10、0.22，仅对给定条件归一化。编号用于选择参考样本，轮廓哈希与轨迹组均不计分。
- candidates 按 score 降序，含 components、chips。trajectory 按时间升序，节点含 id、timestamp、pointId、camera、x、y、elapsedSec、distanceM、speedMps、continuous、confidence、shotUrl。汇总有 cameraCount、elapsedSec、distanceM、avgSpeedMps、continuous、confidence、assessment。按每图上单位 1.2 米估算，超过 15 分钟或 6 米每秒标记断点，不能据此确认目标相同。
- `POST /api/search` 发送 `{"q":"下午三点后穿红外套背黑色双肩包的人","camera":"CAM-01","review":"all"}`。可附 from、to。时间支持 HH:mm 跨夜或 ISO 时间，未给时区的 ISO 时间按东八区处理。显式筛选优先。返回 parsedFilters、rankedResults、total、examples、exportData。每条含 score、chips 和合成抓拍字段。同一条描述的衣着与物品须同时出现在同一轮廓上。
- `POST /api/search/export` 传相同条件，返回 parsedFilters、records、total、markdown。加 `?format=md` 返回 Markdown 正文，线索包用相对 shotUrl 引用本地合成图。

## 裁决、指挥与手持端

`POST /api/ai/judge` 三选一。单条用 `{"alertId":"ALT-20261218-001"}`。队列用 `{"queue":true}`。指标预判用 `{"scenario":{"module":"#03","pointId":"PT-07","severity":"high","confidence":0.91,"triggered":true,"metrics":{"durationSec":14,"lowSeconds":14}}}`，仅传必要指标。前两种写入告警，预判不写入。裁决期间如台账被更新会拒绝覆盖新状态。

单条和预判直接返回 decision、verdict_label、priority_score（0 到 100）、risk_tier、confidence、reasoning、evidence、risk_flags、duplicate_group_id、deduplicated_count、suggested_action、model_source、latency_ms 和人工复核标记。队列返回 queue、total、deduplicated_count，每组附 alertId、memberIds、pointId、module。按同点位、同类、最早未结记录起算 15 分钟分组，重复数不含代表条目。不同类别保留独立提示。人工覆写与原始裁决并存，展示时优先显示 override。

仅在配置 SAIG_AI_SOCKET 且 SAIG_AI_OFFLINE 不等于 1 时，经本机 Unix Socket 请求 `POST /judge/10`。发送类别、数值、布尔指标和风险摘要。整队共享 1.25 秒等待上限。超时、断流或不合规回复回退本机多因素研判。在线接口只补充核对建议，不能改动证据、优先分、复核结果或派巡状态。设置 SAIG_AI_OFFLINE=1 可强制离线。

|POST 路径|请求和状态变化|
|---|---|
|/api/alerts/ingest|直接传 suggestedAlert，或传 `{"module":"#03","pointId":"PT-07","severity":"high","metrics":{"postureType":"fall","durationSec":16}}`。服务端重算并检查门控。返回 alert，初始 pending|
|/api/alerts/:id/review|`{"action":"confirm","note":"已人工核对"}`。confirm 对应 confirmed，false_positive 和 resolved 结束跟进，reopen 恢复 pending|
|/api/alerts/:id/override|`{"overrideDecision":"优先复核","overrideReason":"入口客流增加"}`。须已裁决，保留原裁决和理由，不变更处置状态|
|/api/alerts/:id/dispatch|`{"unitId":"U-01","note":"查看东侧入口"}`。人工确认后才可派发给空闲巡逻组，状态 dispatched。旧版免登录且无幂等键的本机接口兼容显式“确认并派巡”，分岗模式必须先复核|
|/api/alerts/:id/patrol-report|同一 unitId 按 action 顺序提交 accept、arrive、report，对应 accepted、arrived、reported。最后一步必须传 cardId，取自 patrolCards，例如 `{"unitId":"U-01","action":"report","cardId":"CARD-03"}`。回传释放巡逻组，由指挥席结案|
|/api/reset|传空对象，恢复种子和默认配置，保留全局审计并记录 reset|

四个告警操作返回 alert 和 patrolUnits。备注可省略，限 140 字。审计按 seq、at、role、action、previousHash、hash 追溯。运行数据按单进程原子写入 state.json，默认在 data/runtime。新装演练目录不可用时可退到系统临时目录。已有岗位或台账时目录不可写、文件为空或校验失败均停止写入，保留原件。快照校验与 SHA-256 哈希链用于发现损坏或改写，不能防止拥有磁盘写权限的人重算整条链。最近 200 次演练保留在 synthHistory。

新客户端给每个写操作设置唯一的 `Idempotency-Key`。重试同一请求复用原键。同一岗位、路径和键换内容会返回 409。业务台账保留最近 512 份回执。常规步骤生成的 `workflow` 不改变待复核状态。

- `PUT /api/config/automation` 传 `{"requireApproval":true}`，对后续新提示加严。关闭后原来挂起的通知仍需审批。
- `POST /api/alerts/:id/approve` 传 `{"confirm":true}`，只签批预案与通知。人工复核、派巡和最终处置仍然独立操作。
- `GET /api/audit/verify` 校验磁盘快照与本机审计链。

`GET /api/report` 默认东八区当天。用 `?day=2026-12-18` 回看种子日。JSON 含 day、generatedAt、stats、byCategory、byPoint、alerts、patrolUnits、auditLog、handovers、markdown。提示按入队日期和当前状态统计，操作按发生日统计。加 `format=md` 返回可保存的 Markdown 正文。


## 企业接口与合成告警接入

`pingan-t01` 使用端口 8901。复制 `.env.example` 为 `.env`，设置独立的管理员 PIN 后运行 `./start-enterprise.sh` 或 `docker compose up -d --build`。持久卷仅存台账与企业配置。保管好数据目录及其中的签名密钥。

- 通过 `GET /api/enterprise/session` 查看会话。`POST /api/enterprise/login` 传 `staffId` 和 `pin`，初始管理员编号为 `admin`。后续带同源 Cookie 或 Bearer 令牌。创建巡检岗用 `POST /api/enterprise/staff`，传 `id`、`dutyCode`、`role`、`pin`，仅使用岗亭代号，禁止姓名。
- 企业模式下，指挥席 commander 管理配置、演练、复核、派巡、交班签字、日报、导出、重置和备份。巡检岗 patrol 仅可读取本组派遣任务、关联抓拍和本组事件流，并按顺序回传。指挥席不得代巡逻组回传。退出后已注销的会话在重启后仍无效。缺少登录态返回 401，角色不符返回 403。
- `POST /api/integrations/alert-webhook` 独立验签。示例为 `{"syntheticOnly":true,"eventId":"sample-001","sourceSystem":"box-01","module":"#01","pointId":"PT-01","severity":"high","summary":"演练客流达到预警阈值","metrics":{"peopleCount":128}}`。仅接收合成事件 JSON，禁止图片、视频、人脸和身份字段。`syntheticOnly` 固定为真。为重试保留同一来源的 `eventId`。来源用字母、数字、点、下划线或连字符。指标限对应模块的演练输入标量，沿用本机阈值、白名单和时段门控。#07、#08、#09 使用系统摘要。写入后发送 `alert_updated`，high 与 critical 通过审批门控后可通知已订阅的接收端，同组同级不重复发送，所有事件均待人工复核。
- 指挥席可通过 `PUT /api/enterprise/config` 设置 `ingestSecret`，环境变量 `T01_INGEST_SECRET` 优先。配置后必须发送 `X-Signature-256`，值为 `sha256=` 后接原始请求体字节的 HMAC-SHA256 十六进制摘要。仅本机未锁定演练在未配置密钥时可免签。分岗模式缺少密钥或签名错误都返回 401。群机器人通过 `POST /api/enterprise/webhooks` 配置 `channel`（wecom、dingtalk 或 feishu）、`url` 和 `events:["alert_updated"]`。
- `POST /api/shifts/handover` 示例为 `{"outgoingDuty":"岗亭-A","incomingDuty":"岗亭-B","shiftWindow":"08:00-16:00","unresolvedCount":3,"notes":"东门待复核"}`。返回 handover，签字记录进入审计链。GET 同路径按时间倒序返回 handovers。
- `GET /api/export/alerts.csv` 支持告警列表的筛选参数。`GET /api/export/audit.csv` 导出审计流水。两者使用带 BOM 的 UTF-8，并转义公式前缀。
- `GET /api/enterprise/backup` 下载本机签名快照。向 `POST /api/enterprise/restore` 提交原快照，超过 64 KiB 时按响应头 X-Local-Backup 引用 `latest.json`。界面先校验所选文件，再提交 `localBackup`、`expectedHash` 和 `mac`，必须与本机最近一次导出的签名快照一致。`POST /api/enterprise/go-live` 传 `{"confirm":true}` 清空演练队列、派巡状态与交接记录，默认保留业务配置。上线和恢复前自动生成本机备份，返回的文件名也可用于 localBackup。两种操作都保留本机审计链并关闭 #08。
