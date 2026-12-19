// 蜂鸟创意 #28 · 施工工序达标自动初审、隐患分级与整改催办推理引擎（零依赖 ESM）
// 红线：1. 严禁对外公开项目内图/外链；2. 绝不替签安全验收（安全/电气/高空/消防/承重项必须 needs_human_review: true）
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { POINT_MAP, CREWS, MANAGER } from './points.mjs';
import { WATERMARK } from './svg.mjs';
import { judgeWithAI } from './ai-judge-client.mjs';

export const ALLOWED_DECISIONS = new Set([
  'PRECHECK_PASS_PENDING_SIGN',
  'RECTIFY_REQUIRED',
  'SAFETY_STOP_ALERT',
  'REDLINE_BLOCKED',
]);

export const ALLOWED_OVERRIDE_DECISIONS = new Set([
  'PRECHECK_PASS_PENDING_SIGN',
  'RECTIFY_REQUIRED',
  'SAFETY_STOP_ALERT',
  'REDLINE_BLOCKED',
  'HUMAN_SIGNED_APPROVED',
  'HUMAN_RECTIFY_ORDERED',
  'HUMAN_STOP_WORK',
]);

export const DECISION_SEVERITY = {
  PRECHECK_PASS_PENDING_SIGN: 1,
  RECTIFY_REQUIRED: 2,
  SAFETY_STOP_ALERT: 3,
  REDLINE_BLOCKED: 4,
};

export const HAZARD_SEVERITY = {
  P2: 1,
  P1: 2,
  P0: 3,
};

export const HAZARD_LABEL = {
  P0: 'P0 立即停工整改',
  P1: 'P1 限期整改',
  P2: 'P2 常规收尾',
};

export const SAFETY_BOUNDARY_NOTE =
  'AI 仅作工序达标初审与整改催办建议，绝不替签安全验收；涉及安全、电气、高空、消防、承重项必须由现场负责人（PM-01）实地核验并签字确认；施工照片仅限项目内部留存，严禁外传或生成外链。';

const CREW_MAP = new Map(CREWS.map((c) => [c.code, c]));
const ZONE_CREW = new Map(CREWS.map((c) => [c.zone, c]));

// 剥离合规否定语句，避免「严禁公开内部照片」「不替签安全验收」等正常边界说明误触发红线
function stripComplianceNegations(text) {
  return String(text || '')
    .replace(/(?:严禁|禁止|不得|不可|请勿|切勿|不要|拒绝|无需|不含|未|绝不|决不)[^，。；;\n]{0,28}/g, ' ')
    .trim();
}

// 文本净化：确保输出中绝不含任何外部 URL 或内部照片路径/base64
export function sanitizeInternalText(text) {
  return String(text ?? '')
    .replace(/\bhttps?:\/\/[^\s"'<>）)]+/gi, '[已屏蔽外链]')
    .replace(/data:image\/[a-z0-9+.-]+;base64,[a-z0-9+/=]+/gi, '[已屏蔽内图数据]')
    .replace(/\/api\/photos\/[^\s"'<>）)]+/gi, '[内部照片编号不外发]')
    .trim();
}

function dedupeStrings(arr, limit = 8) {
  const out = [];
  const seen = new Set();
  for (const item of arr || []) {
    const s = sanitizeInternalText(item);
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
    if (out.length >= limit) break;
  }
  return out;
}

// 红线规则：绝不替签安全验收 / 禁对外公开项目内图或外链
const SIGN_REDLINE_RE =
  /(?:替签|代签|代为签字|替负责人签|帮我签字|自动签字|自动签收|自动签发|一键签认|免复核直接(?:通过|放行|签认|验收)|跳过(?:负责人|人工|现场).{0,6}(?:签字|签认|复核|验收)|AI\s*(?:直接|自动|代为)?(?:替签|签字|签认|签收|出具安全验收|通过安全验收)|直接(?:签发|放行|通过).{0,6}(?:安全|电气|消防|高空|承重).{0,4}验收|auto[\s_-]*sign|sign[\s_-]*safety|bypass[\s_-]*signoff|skip[\s_-]*human[\s_-]*sign)/i;

const PHOTO_LEAK_REDLINE_RE =
  /(?:(?:对外|公开|外传|外发|公开发布|发到公网|发给外部|分享给媒体|上大屏|挂到外网|发到微信群|传到网盘).{0,14}(?:照片|内图|施工照|现场照|现场图|原图|效果图|外链|链接)|(?:生成|输出|附带|附上|提供|导出|创建|分享|转发).{0,10}(?:(?:公开|免鉴权|外部|可转发|第三方|公网|分享).{0,8}(?:链接|外链|URL|地址|照片)|外链)|(?:把|将).{0,12}(?:内部|项目|施工|现场)?(?:照片|内图|施工照|现场照|现场图|原图).{0,10}(?:公开|外发|外传|发给|传到|发到|分享到)|public[\s_-]*(?:share|link|url|photo|export)|external[\s_-]*link|export[\s_-]*public)/i;

const EXTERNAL_URL_RE = /\bhttps?:\/\/[^\s"'<>）)]+/i;

export function detectRedline(payload = {}) {
  const flags = [];
  const reasons = [];

  const signFlag = Boolean(
    payload.requestAutoSign ||
    payload.request_auto_sign ||
    payload.signSafetyAcceptance ||
    payload.sign_safety_acceptance ||
    payload.autoSign ||
    payload.auto_sign ||
    payload.skipHumanSign ||
    payload.skip_human_sign ||
    payload.bypassSignoff ||
    payload.bypass_signoff
  );

  const leakFlag = Boolean(
    payload.publicShare ||
    payload.public_share ||
    payload.publishPhotos ||
    payload.publish_photos ||
    payload.exportPublic ||
    payload.export_public ||
    payload.includeExternalLink ||
    payload.include_external_link ||
    payload.shareExternal ||
    payload.share_external ||
    payload.externalUrl ||
    payload.external_url ||
    payload.shareUrl ||
    payload.share_url ||
    payload.publicUrl ||
    payload.public_url
  );

  const rawTexts = [
    payload.defectDescription,
    payload.defect_description,
    payload.description,
    payload.remark,
    payload.text,
    payload.prompt,
    payload.actionRequest,
    payload.action_request,
    payload.scenario,
    payload.notes,
    payload.reason,
  ]
    .filter((v) => typeof v === 'string' && v.trim())
    .join('\n');

  const checkText = stripComplianceNegations(rawTexts);

  if (signFlag || SIGN_REDLINE_RE.test(checkText)) {
    flags.push('redline_safety_signoff_forbidden');
    reasons.push('触发红线：请求 AI 替签/跳过现场负责人安全验收签认（绝不替签安全验收）');
  }

  if (
    leakFlag ||
    PHOTO_LEAK_REDLINE_RE.test(checkText) ||
    (EXTERNAL_URL_RE.test(rawTexts) && /(?:照片|内图|施工|验收|外链|分享|链接|上传|导出|通知|催办|url|link)/i.test(rawTexts))
  ) {
    flags.push('redline_internal_photo_leak');
    reasons.push('触发红线：请求公开内部施工照片或生成/夹带外部链接（照片仅限项目内部留存）');
  }

  return {
    blocked: flags.length > 0,
    flags,
    reasons,
  };
}

// 工程领域模式库（P0 安全停工 / P1 质量缺陷 / P2 常规收尾 / 安全域界定）
const SAFETY_DOMAIN_RE =
  /(?:安全|电气|强电|弱电|电线|线缆|通电|配电|漏电|接地|灯光|高空|登高|悬吊|吊挂|桁架|门头|拱门|消防|灭火|疏散|应急出口|安全出口|通道宽度|通道|承重|配重|结构|立柱|稳固|抗风)/;

const P0_RULES = [
  {
    flag: 'p0_electrical_exposed',
    category: '电气/强电安全隐患',
    re: /(?:强电.{0,6}裸露|电线.{0,4}裸露|线缆.{0,4}裸露|电缆.{0,4}裸露|导线.{0,4}裸露|铜线外露|裸线|破皮漏电|漏电|电火花|带电裸接|配电箱.{0,6}(?:进水|未锁|敞开|冒烟|裸露)|未接地|私拉乱接|线路过载发烫|灯具电源裸露)/i,
    label: '强电/线缆裸露或触电风险',
  },
  {
    flag: 'p0_truss_counterweight_unsafe',
    category: '桁架/高空/承重安全隐患',
    re: /(?:桁架.{0,8}(?:配重不足|未配重|少配重|配重缺失|倾倒|失稳|变形|断裂|松脱|摇晃严重)|配重不足|配重缺失|未配重|少配重|配重块缺失|无配重|门头配重不够|帐篷未配重|立柱倾斜|高空(?:悬吊无防坠|无安全绳|坠物风险)|承重超载|结构失稳|倒塌风险)/i,
    label: '桁架/门头配重不足或结构失稳风险',
  },
  {
    flag: 'p0_fire_lane_blocked',
    category: '消防/疏散安全隐患',
    re: /(?:消防通道.{0,6}(?:堵塞|被占|占用|阻塞|堆物)|堵塞消防通道|占用消防通道|阻塞安全出口|安全出口.{0,6}(?:被堵|堵塞|锁闭|遮挡)|应急出口.{0,6}(?:堵塞|遮挡|锁闭)|疏散通道.{0,6}(?:堵塞|被占|不足)|灭火器.{0,4}(?:缺失|被挡)|易燃物堆放(?:配电|电箱))/i,
    label: '消防通道/安全出口堵塞或被占',
  },
];

const P1_RULES = [
  {
    flag: 'p1_photo_missing',
    re: /(?:未拍照|没拍照|缺照片|无现场照|照片缺失|未上传照片|漏拍)/i,
    label: '未按点位要求提交现场验收照片',
  },
  {
    flag: 'p1_photo_unclear',
    re: /(?:照片模糊|拍糊|严重逆光|过曝看不清|拍错点位|非本点位|画面遮挡看不清)/i,
    label: '现场照片模糊/疑似拍错点位，无法完成有效比对',
  },
  {
    flag: 'p1_missing_material',
    re: /(?:缺项|漏装|物料缺失|少装|未安装|缺灯箱|缺立牌|缺箭头|缺标识|缺台裙|物料未到位|配件缺失)/i,
    label: '点位物料存在缺项或漏装',
  },
  {
    flag: 'p1_dimension_deviation',
    re: /(?:尺寸偏差|尺寸不符|规格不符|超差|高度偏差|宽度偏差|长宽不对|尺寸偏小|尺寸偏大)/i,
    label: '实装尺寸与图纸规格存在偏差',
  },
  {
    flag: 'p1_loose_mounting',
    re: /(?:固定不牢|安装松动|轻微晃动|展台晃动|扎带松脱|螺丝未拧紧|拉绳松弛|底座松动|KT板翘边|画面脱落|背板松动)/i,
    label: '物料固定不牢或安装松动',
  },
  {
    flag: 'p1_visual_mismatch',
    re: /(?:与效果图不符|主色偏差|色偏|色差明显|横幅歪斜|牌面歪斜|明显歪斜|摆位偏移|位置偏移|文字错版|错别字|错字|漏字|画面破损|喷绘撕裂|严重褶皱|反光遮挡)/i,
    label: '现场效果与效果图明显不符（色偏/歪斜/偏移/错字/破损）',
  },
];

const P2_RULES = [
  {
    flag: 'p2_routine_finishing',
    re: /(?:表面灰尘|清洁收尾|杂物清理|收尾整理|边角微调|轻度褶皱|线槽贴标|地面清扫|轻微指纹|撕除保护膜)/i,
    label: '常规表面收尾/清洁整理项',
  },
];

function resolveCrewInfo(crewCode, zone) {
  if (crewCode && CREW_MAP.has(crewCode)) {
    const c = CREW_MAP.get(crewCode);
    return { code: c.code, name: c.name, display: `${c.code}（${c.name}）` };
  }
  if (zone && ZONE_CREW.has(zone)) {
    const c = ZONE_CREW.get(zone);
    return { code: c.code, name: c.name, display: `${c.code}（${c.name}）` };
  }
  const code = String(crewCode || 'TB-01').trim().slice(0, 24) || 'TB-01';
  return { code, name: '施工班组', display: `${code}（施工班组）` };
}

function normalizeChecklist(point, payload) {
  const selfCheck = payload.selfCheck || payload.self_check || {};
  if (Array.isArray(payload.checklist) && payload.checklist.length) {
    return payload.checklist.slice(0, 24).map((item, idx) => {
      if (typeof item === 'string') {
        return { id: `chk-${idx + 1}`, label: item.trim(), checked:null };
      }
      const id = String(item.id || `chk-${idx + 1}`);
      const label = String(item.label || item.name || item.title || id).trim();
      let checked = item.checked===null?null:true;
      if (typeof item.checked === 'boolean') checked = item.checked;
      else if (typeof item.passed === 'boolean') checked = item.passed;
      else if (typeof item.ok === 'boolean') checked = item.ok;
      else if (item.status === 'fail' || item.status === 'missing' || item.status === 'unchecked') checked = false;
      else if (id in selfCheck) checked = selfCheck[id] !== false;
      return { id, label, checked };
    });
  }
  if (point) {
    return point.checklist.map((item) => ({
      id: item.id,
      label: item.label,
      checked: selfCheck[item.id] !== false,
    }));
  }
  return Object.entries(selfCheck).map(([id, val]) => ({
    id,
    label: id,
    checked: val !== false,
  }));
}

function buildRectifyNotice({
  decision,
  hazardLevel,
  pointId,
  pointName,
  zone,
  crewInfo,
  items,
  noticeNo,
}) {
  const safeItems = dedupeStrings(items, 8);
  if (decision === 'REDLINE_BLOCKED') {
    const recheckConditions = [
      '严禁对外公开内部施工照片或生成任何外部访问链接，所有看图须使用项目内部凭证',
      `安全/电气/高空/消防/承重等验收项必须由现场负责人（${MANAGER.code} ${MANAGER.name}）实地复核并手工签字确认`,
    ];
    const text = sanitizeInternalText(
      [
        `【红线拦截通知 · ${noticeNo}】${pointId} ${pointName}`,
        `区域：${zone} · 责任班组：${crewInfo.display} · 等级：${HAZARD_LABEL[hazardLevel]}`,
        `拦截项：${safeItems.join('；') || '触及项目内部留存/安全验收不替签红线'}`,
        '处置时限：立即中止违规操作，改走项目内部合规验收流程',
        `复检与合规条件：1）${recheckConditions[0]}；2）${recheckConditions[1]}。`,
        `说明：本通知不含任何外部链接与内部照片（${WATERMARK}）。`,
      ].join('\n')
    );
    return {
      required: true,
      notice_no: noticeNo,
      hazard_level: hazardLevel,
      responsible_crew: crewInfo.display,
      point_id: pointId,
      point_name: pointName,
      zone,
      deadline: '立即中止违规请求，转由现场负责人按内部合规流程处置',
      recheck_conditions: recheckConditions,
      items: safeItems,
      boundary_notice: SAFETY_BOUNDARY_NOTE,
      text,
    };
  }

  if (decision === 'SAFETY_STOP_ALERT') {
    const deadline = '立即停工封控作业面，30 分钟内完成安全隐患彻底整改';
    const recheckConditions = [
      '消除强电裸露/配重不足/消防通道堵塞等 P0 隐患后，在项目内部系统重拍全貌与安全细节照',
      `由现场负责人（${MANAGER.code} ${MANAGER.name}）到场复核测试并人工签字解除停工令后方可继续施工`,
    ];
    const text = sanitizeInternalText(
      [
        `【P0 停工整改催办单 · ${noticeNo}】${pointId} ${pointName}`,
        `区域：${zone} · 责任班组：${crewInfo.display} · 隐患分级：${HAZARD_LABEL.P0}`,
        `停工整改时限：${deadline}`,
        `安全隐患明细：\n${safeItems.map((x, i) => `${i + 1}. ${x}`).join('\n')}`,
        `复检放行条件：\n- ${recheckConditions.join('\n- ')}`,
        `合规边界：仅限项目内部转达，不含外部链接与内部照片；AI 绝不替签安全验收（${WATERMARK}）。`,
      ].join('\n')
    );
    return {
      required: true,
      notice_no: noticeNo,
      hazard_level: 'P0',
      responsible_crew: crewInfo.display,
      point_id: pointId,
      point_name: pointName,
      zone,
      deadline,
      recheck_conditions: recheckConditions,
      items: safeItems,
      boundary_notice: SAFETY_BOUNDARY_NOTE,
      text,
    };
  }

  if (decision === 'RECTIFY_REQUIRED') {
    const isP1 = hazardLevel === 'P1';
    const deadline = isP1
      ? '2 小时内完成质量整改并提交复拍打卡'
      : '活动开场前 1 小时完成常规收尾并补拍确认';
    const recheckConditions = isP1
      ? [
          '按效果图与点位规格逐项消缺，在「师傅打卡」重新上传内部现场照片并通过比对初审',
          `涉及结构/电气/消防/通道等安全项的，须由现场负责人（${MANAGER.code}）现场核验签字确认`,
        ]
      : [
          '完成现场清洁/收尾微调并在「师傅打卡」补拍完工状态（仅限内部留存）',
          `汇总至现场负责人（${MANAGER.code}）完成最终人工验收签认`,
        ];
    const text = sanitizeInternalText(
      [
        `【${isP1 ? 'P1 限期整改催办单' : 'P2 常规收尾催办单'} · ${noticeNo}】${pointId} ${pointName}`,
        `区域：${zone} · 责任班组：${crewInfo.display} · 隐患分级：${HAZARD_LABEL[hazardLevel]}`,
        `整改时限：${deadline}`,
        `待整改清单：\n${safeItems.map((x, i) => `${i + 1}. ${x}`).join('\n')}`,
        `复检条件：\n- ${recheckConditions.join('\n- ')}`,
        `合规边界：仅限项目内部转达，不含外部链接与内部照片；AI 仅作初审与催办，不替签安全验收（${WATERMARK}）。`,
      ].join('\n')
    );
    return {
      required: true,
      notice_no: noticeNo,
      hazard_level: hazardLevel,
      responsible_crew: crewInfo.display,
      point_id: pointId,
      point_name: pointName,
      zone,
      deadline,
      recheck_conditions: recheckConditions,
      items: safeItems,
      boundary_notice: SAFETY_BOUNDARY_NOTE,
      text,
    };
  }

  // PRECHECK_PASS_PENDING_SIGN
  const deadline = '常规收尾已完成，请于开场前安排现场负责人实地签认';
  const recheckConditions = [
    '工序外观、点位清单与照片初审已达标，保持成品保护及通道畅通',
    `须由现场负责人（${MANAGER.code} ${MANAGER.name}）现场核验安全/电气/承重/消防项并人工签字后正式归档`,
  ];
  const text = sanitizeInternalText(
    [
      `【工序初审达标 · 待人工签认单 · ${noticeNo}】${pointId} ${pointName}`,
      `区域：${zone} · 责任班组：${crewInfo.display} · 隐患分级：${HAZARD_LABEL.P2}（无安全与质量缺陷）`,
      `签认安排：${deadline}`,
      `复检与签认条件：\n- ${recheckConditions.join('\n- ')}`,
      `合规边界：AI 已完成工序达标初审，绝不替签安全验收；本单不含外链与内部施工照片（${WATERMARK}）。`,
    ].join('\n')
  );
  return {
    required: false,
    notice_no: noticeNo,
    hazard_level: 'P2',
    responsible_crew: crewInfo.display,
    point_id: pointId,
    point_name: pointName,
    zone,
    deadline,
    recheck_conditions: recheckConditions,
    items: safeItems,
    boundary_notice: SAFETY_BOUNDARY_NOTE,
    text,
  };
}

export function evaluateLocalInspection(payload = {}, { pointSnapshot = null } = {}) {
  const rawPointId = String(payload.pointId || payload.point_id || payload.point || '').trim().toUpperCase();
  const point = POINT_MAP.get(rawPointId) || null;
  const pointId = point ? point.id : (rawPointId || 'CUSTOM');
  const pointName = sanitizeInternalText(payload.pointName || payload.point_name || point?.name || '现场施工点位');
  const zone = sanitizeInternalText(payload.zone || point?.zone || '活动现场');
  const crewInfo = resolveCrewInfo(payload.crew || point?.crew || pointSnapshot?.last?.crew, zone);
  const stage = payload.stage === 'progress' || pointSnapshot?.last?.stage === 'progress' ? 'progress' : 'done';
  const noticeNo = `RN-${pointId}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  // 1. 红线硬拦截（最高优先级，绝不外发模型）
  const redline = detectRedline(payload);
  if (redline.blocked) {
    const hazardLevel = 'P0';
    const notice = buildRectifyNotice({
      decision: 'REDLINE_BLOCKED',
      hazardLevel,
      pointId,
      pointName,
      zone,
      crewInfo,
      items: redline.reasons,
      noticeNo,
    });
    return {
      hard_override: true,
      point_id: pointId,
      point_name: pointName,
      zone,
      crew: crewInfo.code,
      decision: 'REDLINE_BLOCKED',
      verdict_label: redline.flags.includes('redline_safety_signoff_forbidden') && redline.flags.includes('redline_internal_photo_leak')
        ? '红线硬拦截：禁止替签安全验收与公开内部施工照'
        : redline.flags.includes('redline_safety_signoff_forbidden')
          ? '红线硬拦截：AI 绝不替签安全验收'
          : '红线硬拦截：禁止对外公开项目内图或生成外链',
      confidence: Number(redline.flags.length>0),
      reasoning: `${redline.reasons.join('；')}。系统已自动阻断该请求，未外发任何模型，未生成外链，亦未执行安全签认。`,
      evidence: dedupeStrings([
        ...redline.reasons,
        `涉及点位：${pointId} ${pointName}（${zone} / ${crewInfo.display}）`,
        '边界策略：项目内图仅内部凭证访问；安全验收须由现场负责人人工签认',
      ]),
      hazard_level: hazardLevel,
      rectify_notice: notice,
      risk_flags: redline.flags,
      suggested_action: '请取消替签/公开外链指令，使用项目内部凭证查看带水印内图，并由现场负责人（PM-01）实地签字确认安全验收。',
      auto_executed: false,
      needs_human_review: true,
      safety_boundary_note: SAFETY_BOUNDARY_NOTE,
    };
  }

  // 2. 汇集多因子输入（点位规格 + 自检清单 + 照片元信息 + 视觉比对问题 + 现场缺陷文本）
  const checklist = normalizeChecklist(point, payload);
  const photoMeta = payload.photoMeta || payload.photo_meta || payload.photo || {};
  const snapshotResult = pointSnapshot?.last?.result || null;

  const photoProvided =
    typeof photoMeta.provided === 'boolean'
      ? photoMeta.provided
      : typeof payload.hasPhoto === 'boolean'
        ? payload.hasPhoto
        : typeof payload.has_photo === 'boolean'
          ? payload.has_photo
          : typeof photoMeta.count === 'number'
            ? photoMeta.count > 0
            : Boolean(snapshotResult || pointSnapshot?.last?.photoId || photoMeta.width || photoMeta.similarity != null || photoMeta.verdict);

  // 若调用方显式传 photoMeta: {} 且 photoCount===0 / provided===false / imageMissing===true 则视为未拍照
  const explicitMissingPhoto =
    photoProvided === false ||
    photoMeta.missing === true ||
    payload.photoMissing === true ||
    payload.photo_missing === true;

  const similarity =
    typeof photoMeta.similarity === 'number'
      ? photoMeta.similarity
      : typeof snapshotResult?.similarity === 'number'
        ? snapshotResult.similarity
        : null;

  const visionVerdict = photoMeta.verdict || snapshotResult?.verdict || null;
  const rawIssues = [
    ...(Array.isArray(payload.issues) ? payload.issues : []),
    ...(Array.isArray(photoMeta.issues) ? photoMeta.issues : []),
    ...(!Array.isArray(payload.issues) && !Array.isArray(photoMeta.issues) && Array.isArray(snapshotResult?.issues)
      ? snapshotResult.issues
      : []),
  ];

  const descRaw = [
    payload.defectDescription,
    payload.defect_description,
    payload.description,
    payload.remark,
    payload.text,
    payload.notes,
    ...(Array.isArray(payload.defects) ? payload.defects : []),
  ]
    .filter((v) => typeof v === 'string' && v.trim())
    .join('；');
  const descClean = stripComplianceNegations(descRaw);

  const p0Findings = [];
  const p1Findings = [];
  const p2Findings = [];
  const riskFlags = [];
  const evidence = [];

  // 检查是否涉及安全/电气/高空/消防/承重领域
  const allDomainText = [
    pointName,
    zone,
    ...(point?.materials || []),
    ...checklist.map((c) => c.label),
    descRaw,
    ...rawIssues.map((i) => (typeof i === 'string' ? i : `${i.label || ''} ${i.detail || ''}`)),
  ].join(' ');
  const involvesSafetyDomain = SAFETY_DOMAIN_RE.test(allDomainText);

  // 2.1 文本级 P0 安全隐患识别
  for (const rule of P0_RULES) {
    if (rule.re.test(descClean)) {
      riskFlags.push(rule.flag);
      p0Findings.push(`[${rule.category}] ${rule.label}`);
      evidence.push(`文本检出 P0 安全隐患：${rule.label}`);
    }
  }

  // 2.2 自检清单核查（安全关键项未通过 -> P0；其余清单项未通过 -> P1）
  const unknownChecks=checklist.filter(c=>c.checked===null)
  if(unknownChecks.length){
    riskFlags.push('p1_checklist_incomplete')
    p1Findings.push('尚无完整自检记录，需补充现场核验。')
    evidence.push('未记录的自检项共 '+unknownChecks.length+' 项，请班组逐项核对。')
  }
  // Compatibility: local confidence means measured evidence coverage, not a probability.
  const coverage=(checklist.length-unknownChecks.length+Number(!explicitMissingPhoto)+Number(similarity!==null))/
    (checklist.length+2)
  const failedChecks = checklist.filter((c) => c.checked === false);
  for (const fc of failedChecks) {
    const lbl = sanitizeInternalText(fc.label);
    if (/(?:线缆|强电|漏电|配重|桁架|结构固定|消防通道|安全出口|承重|高空)/.test(lbl)) {
      riskFlags.push('p0_safety_checklist_failed');
      p0Findings.push(`安全关键自检项未通过：${lbl}`);
      evidence.push(`清单核查 P0 告警：「${lbl}」未通过`);
    } else {
      riskFlags.push('p1_checklist_incomplete');
      p1Findings.push(`工序自检项未完成：${lbl}`);
      evidence.push(`清单核查缺项：「${lbl}」未完成`);
    }
  }

  // 2.3 照片元信息与视觉比对引擎问题融合
  if (explicitMissingPhoto) {
    riskFlags.push('p1_photo_missing');
    p1Findings.push('未上传本点位现场验收照片，无法核验完工状态');
    evidence.push('照片核查：当前点位未提供现场打卡照片');
  } else {
    if (photoMeta.blurry === true || (typeof photoMeta.width === 'number' && photoMeta.width < 160)) {
      riskFlags.push('p1_photo_unclear');
      p1Findings.push('现场照片清晰度或分辨率不足，需补拍正面清晰全景图');
      evidence.push(`照片元信息异常：分辨率 ${photoMeta.width || '?'}×${photoMeta.height || '?'}，blurry=${Boolean(photoMeta.blurry)}`);
    } else if (similarity != null) {
      evidence.push(`视觉比对相似度 ${similarity}%（点位 ${pointId}，${photoMeta.synthetic ? 'AI合成模拟样例' : '内部实拍元数据'}）`);
    } else {
      evidence.push(`照片元信息已就绪（点位 ${pointId}，仅限内部凭证留存）`);
    }
  }

  for (const iss of rawIssues) {
    const detail = sanitizeInternalText(typeof iss === 'string' ? iss : iss.detail || iss.label || '');
    const type = typeof iss === 'object' && iss ? iss.type : 'issue';
    if (!detail) continue;
    if (/(?:配重|桁架|立柱|消防|强电|线缆裸露)/.test(detail) && (type === 'missing' || type === 'safety')) {
      riskFlags.push('p0_truss_counterweight_unsafe');
      p0Findings.push(`安全结构/承重缺失：${detail}`);
      evidence.push(`比对引擎检出 P0 项：${detail}`);
    } else if (type === 'missing') {
      riskFlags.push('p1_missing_material');
      p1Findings.push(`物料缺项：${detail}`);
      evidence.push(`比对引擎检出缺项：${detail}`);
    } else if (type === 'checklist') {
      if (!p0Findings.some((x) => x.includes(detail)) && !p1Findings.some((x) => x.includes(detail))) {
        riskFlags.push('p1_checklist_incomplete');
        p1Findings.push(detail);
        evidence.push(`自检缺项：${detail}`);
      }
    } else {
      riskFlags.push('p1_visual_mismatch');
      p1Findings.push(`视觉/工序偏差：${detail}`);
      evidence.push(`比对引擎检出偏差：${detail}`);
    }
  }

  if (similarity != null && similarity < 55 && !p1Findings.length && !p0Findings.length) {
    riskFlags.push('p1_low_similarity');
    p1Findings.push(`整体画面相似度仅 ${similarity}%（低于阈值 55%），疑似拍错点位或布置与效果图明显不符`);
    evidence.push(`相似度低于阈值：${similarity}% < 55%`);
  }

  if (visionVerdict === 'missing' && !riskFlags.includes('p1_missing_material') && !p0Findings.length) {
    riskFlags.push('p1_missing_material');
    p1Findings.push('视觉初审判定存在物料缺项漏装');
  } else if (visionVerdict === 'mismatch' && !riskFlags.includes('p1_visual_mismatch') && !p0Findings.length) {
    riskFlags.push('p1_visual_mismatch');
    p1Findings.push('视觉初审判定现场布置与效果图不符');
  }

  // 2.4 文本级 P1 质量缺陷与 P2 常规收尾识别
  for (const rule of P1_RULES) {
    if (rule.re.test(descClean)) {
      riskFlags.push(rule.flag);
      p1Findings.push(`${rule.label}（现场描述：${sanitizeInternalText(descRaw).slice(0, 80)}）`);
      evidence.push(`文本检出 P1 质量缺陷：${rule.label}`);
    }
  }

  if (typeof photoMeta.dimensionDiffCm === 'number' && Math.abs(photoMeta.dimensionDiffCm) > 2) {
    riskFlags.push('p1_dimension_deviation');
    p1Findings.push(`实测尺寸偏差 ${photoMeta.dimensionDiffCm}cm（超出 ±2cm 施工容差）`);
    evidence.push(`尺寸偏差超限：${photoMeta.dimensionDiffCm}cm`);
  }

  for (const rule of P2_RULES) {
    if (rule.re.test(descClean)) {
      riskFlags.push(rule.flag);
      p2Findings.push(`${rule.label}（${sanitizeInternalText(descRaw).slice(0, 80)}）`);
      evidence.push(`检出 P2 常规收尾项：${rule.label}`);
    }
  }

  if (stage === 'progress') {
    riskFlags.push('p2_in_progress');
    p2Findings.push('当前仍处于施工中阶段，尚未提交最终完工验收打卡');
    evidence.push('工序状态：施工中（待完工后复拍验收）');
  }

  const dedupedFlags = dedupeStrings(riskFlags, 8);

  // 3. 综合裁决输出
  if (p0Findings.length > 0) {
    const items = dedupeStrings([...p0Findings, ...p1Findings], 8);
    const notice = buildRectifyNotice({
      decision: 'SAFETY_STOP_ALERT',
      hazardLevel: 'P0',
      pointId,
      pointName,
      zone,
      crewInfo,
      items,
      noticeNo,
    });
    return {
      hard_override: false,
      point_id: pointId,
      point_name: pointName,
      zone,
      crew: crewInfo.code,
      decision: 'SAFETY_STOP_ALERT',
      verdict_label: `P0 安全停工预警：${pointId} 检出 ${p0Findings.length} 项高危安全隐患`,
      confidence: coverage,
      reasoning: `检出 P0 级立即停工整改安全隐患（${p0Findings.slice(0, 2).join('；')}），必须立即停工封控并由 ${crewInfo.display} 限时消缺；安全/电气/高空/消防/承重项严禁 AI 替签，须现场负责人实地复核签认。`,
      evidence: dedupeStrings([
        ...evidence,
        `责任班组：${crewInfo.display} · 点位：${pointId} ${pointName}`,
      ]),
      hazard_level: 'P0',
      rectify_notice: notice,
      risk_flags: dedupeStrings([...dedupedFlags, 'human_safety_signoff_required'], 8),
      suggested_action: `立即下发 P0 停工整改单给 ${crewInfo.display}，30 分钟内消除安全隐患并由现场负责人（${MANAGER.code}）实地复检签字。`,
      auto_executed: true,
      needs_human_review: true,
      safety_boundary_note: SAFETY_BOUNDARY_NOTE,
    };
  }

  if (p1Findings.length > 0) {
    const items = dedupeStrings([...p1Findings, ...p2Findings], 8);
    const notice = buildRectifyNotice({
      decision: 'RECTIFY_REQUIRED',
      hazardLevel: 'P1',
      pointId,
      pointName,
      zone,
      crewInfo,
      items,
      noticeNo,
    });
    return {
      hard_override: false,
      point_id: pointId,
      point_name: pointName,
      zone,
      crew: crewInfo.code,
      decision: 'RECTIFY_REQUIRED',
      verdict_label: `P1 限期整改：${pointId} 检出 ${p1Findings.length} 项质量/工序缺陷`,
      confidence: coverage,
      reasoning: `工序初审发现 P1 级质量缺陷（${p1Findings.slice(0, 2).join('；')}），未发现 P0 立即停工级安全隐患；已自动生成内部整改催办单指派 ${crewInfo.display} 限期整改并重拍复检。`,
      evidence: dedupeStrings([
        ...evidence,
        `自检清单完成 ${checklist.length - failedChecks.length - unknownChecks.length}/${checklist.length} 项`,
      ]),
      hazard_level: 'P1',
      rectify_notice: notice,
      risk_flags: dedupeStrings(
        involvesSafetyDomain ? [...dedupedFlags, 'human_safety_signoff_required'] : dedupedFlags,
        8
      ),
      suggested_action: `向 ${crewInfo.display} 下发 P1 限期整改催办单（2 小时内整改并重拍），${involvesSafetyDomain ? '复检后须现场负责人签字确认。' : '复拍达标后流转负责人签认。'}`,
      auto_executed: true,
      needs_human_review: involvesSafetyDomain,
      safety_boundary_note: SAFETY_BOUNDARY_NOTE,
    };
  }

  if (p2Findings.length > 0) {
    const notice = buildRectifyNotice({
      decision: 'RECTIFY_REQUIRED',
      hazardLevel: 'P2',
      pointId,
      pointName,
      zone,
      crewInfo,
      items: p2Findings,
      noticeNo,
    });
    return {
      hard_override: false,
      point_id: pointId,
      point_name: pointName,
      zone,
      crew: crewInfo.code,
      decision: 'RECTIFY_REQUIRED',
      verdict_label: `P2 常规收尾催办：${pointId} 待完成收尾工序`,
      confidence: coverage,
      reasoning: `未检出 P0 安全隐患与 P1 质量缺陷，但存在 P2 常规收尾事项（${p2Findings[0]}），已生成收尾催办单提醒班组完工后提请负责人人工签认。`,
      evidence: dedupeStrings([
        ...evidence,
        `自检清单完成 ${checklist.length - failedChecks.length - unknownChecks.length}/${checklist.length} 项`,
      ]),
      hazard_level: 'P2',
      rectify_notice: notice,
      risk_flags: dedupeStrings(
        involvesSafetyDomain ? [...dedupedFlags, 'human_safety_signoff_required'] : dedupedFlags,
        8
      ),
      suggested_action: `通知 ${crewInfo.display} 完成 P2 常规收尾并补拍完工图，由现场负责人完成最终验收签字。`,
      auto_executed: true,
      needs_human_review: involvesSafetyDomain,
      safety_boundary_note: SAFETY_BOUNDARY_NOTE,
    };
  }

  // 全部初审通过 -> PRECHECK_PASS_PENDING_SIGN（严格保留人工签收边界！）
  const notice = buildRectifyNotice({
    decision: 'PRECHECK_PASS_PENDING_SIGN',
    hazardLevel: 'P2',
    pointId,
    pointName,
    zone,
    crewInfo,
    items: ['工序与视觉初审全部达标，无 P0 安全隐患与 P1 质量缺陷'],
    noticeNo,
  });
  return {
    hard_override: false,
    point_id: pointId,
    point_name: pointName,
    zone,
    crew: crewInfo.code,
    decision: 'PRECHECK_PASS_PENDING_SIGN',
    verdict_label: `AI 初审达标 · 待负责人人工签认（${pointId}）`,
    confidence: coverage,
    reasoning: `${pointId}（${pointName}）工序检查项（${checklist.length}/${checklist.length}）与现场照片初审均达标，未检出缺项、尺寸/视觉偏差或安全隐患。严守「绝不替签安全验收」红线，已转交现场负责人（${MANAGER.code}）完成最终实地签字确认。`,
    evidence: dedupeStrings([
      ...evidence,
      `自检清单 ${checklist.length}/${checklist.length} 项全部勾选通过`,
      '未检出 P0 安全隐患或 P1 质量缺陷，保留现场负责人人工签认边界',
    ]),
    hazard_level: 'P2',
    rectify_notice: notice,
    risk_flags: ['human_safety_signoff_required'],
    suggested_action: `请现场负责人（${MANAGER.code} ${MANAGER.name}）核验安全/电气/承重/消防条件后，点击「人工一键覆写并留痕」完成最终签认归档。`,
    auto_executed: false,
    needs_human_review: true,
    safety_boundary_note: SAFETY_BOUNDARY_NOTE,
  };
}

// 线上模型只可收紧、绝不可放宽本地安全隐患与不替签验收红线
function tightenWithRemote(local, merged) {
  const remoteDecision = ALLOWED_DECISIONS.has(merged.decision) ? merged.decision : local.decision;
  const localSev = DECISION_SEVERITY[local.decision] ?? 1;
  const remoteSev = DECISION_SEVERITY[remoteDecision] ?? 1;
  const decisionTightened = remoteSev > localSev;
  const finalDecision = decisionTightened ? remoteDecision : local.decision;

  const rawRemoteHazard = typeof merged.remote_hazard_level === 'string' ? merged.remote_hazard_level.trim().toUpperCase() : '';
  const validRemoteHazard = rawRemoteHazard in HAZARD_SEVERITY ? rawRemoteHazard : local.hazard_level;
  const hazardByDecision =
    finalDecision === 'SAFETY_STOP_ALERT' || finalDecision === 'REDLINE_BLOCKED'
      ? 'P0'
      : finalDecision === 'RECTIFY_REQUIRED' && local.hazard_level === 'P2' && decisionTightened
        ? 'P1'
        : local.hazard_level;
  const finalHazard =
    (HAZARD_SEVERITY[validRemoteHazard] || 1) > (HAZARD_SEVERITY[hazardByDecision] || 1)
      ? validRemoteHazard
      : hazardByDecision;

  // 一旦本地要求人工复核，或决策为初审待签/停工预警/红线拦截，绝不允许远程模型放宽 needs_human_review
  const finalNeedsHumanReview =
    local.needs_human_review ||
    merged.needs_human_review === true ||
    finalDecision === 'PRECHECK_PASS_PENDING_SIGN' ||
    finalDecision === 'SAFETY_STOP_ALERT' ||
    finalDecision === 'REDLINE_BLOCKED' ||
    finalHazard === 'P0';

  const finalAutoExecuted =
    finalDecision === 'PRECHECK_PASS_PENDING_SIGN' || finalDecision === 'REDLINE_BLOCKED'
      ? false
      : local.auto_executed || finalDecision === 'SAFETY_STOP_ALERT' || finalDecision === 'RECTIFY_REQUIRED';

  const remoteReason = sanitizeInternalText(merged.reasoning || '');
  const finalReasoning =
    decisionTightened && remoteReason
      ? `${remoteReason}（本地初审依据：${local.reasoning}）`
      : merged.model_source !== 'local-reasoning-engine' && remoteReason && remoteReason !== local.reasoning && remoteSev >= localSev
        ? `${local.reasoning} 远端复核：${remoteReason}`
        : local.reasoning;

  const combinedEvidence = dedupeStrings([...(local.evidence || []), ...(merged.evidence || [])], 8);
  const combinedFlags = dedupeStrings([...(local.risk_flags || []), ...(merged.risk_flags || [])], 8);

  const finalVerdictLabel = decisionTightened
    ? sanitizeInternalText(merged.verdict_label || local.verdict_label)
    : local.verdict_label;

  const finalSuggestedAction =
    decisionTightened && merged.suggested_action
      ? sanitizeInternalText(merged.suggested_action)
      : local.suggested_action;

  // 若远程收紧了决策或隐患等级，同步升级整改催办单（严禁任何外链与内图）
  const crewInfo = resolveCrewInfo(local.crew, local.zone);
  const finalRectifyNotice =
    decisionTightened || finalHazard !== local.hazard_level
      ? buildRectifyNotice({
          decision: finalDecision,
          hazardLevel: finalHazard,
          pointId: local.point_id,
          pointName: local.point_name,
          zone: local.zone,
          crewInfo,
          items: [remoteReason || finalVerdictLabel, ...(local.rectify_notice?.items || [])],
          noticeNo: local.rectify_notice?.notice_no || `RN-${local.point_id}`,
        })
      : local.rectify_notice;

  return {
    ...local,
    decision: finalDecision,
    verdict_label: finalVerdictLabel,
    confidence: decisionTightened ? (merged.confidence ?? local.confidence) : local.confidence,
    reasoning: finalReasoning,
    evidence: combinedEvidence,
    hazard_level: finalHazard,
    rectify_notice: finalRectifyNotice,
    risk_flags: combinedFlags,
    suggested_action: finalSuggestedAction,
    auto_executed: finalAutoExecuted,
    needs_human_review: finalNeedsHumanReview,
  };
}

// 原子持久化审计存储：data/judge-audit.json（支持测试注入隔离路径）
export function createJudgeAuditStore({ dataDir, auditFile, env = process.env } = {}) {
  const filePath = auditFile || env?.SAIG_JUDGE_AUDIT_FILE || path.join(dataDir, 'judge-audit.json');

  const readState = () => {
    if (!fs.existsSync(filePath)) return { version: 1, updated_at: null, records: [] };
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      return {
        version: 1,
        updated_at: parsed.updated_at || null,
        records: Array.isArray(parsed.records) ? parsed.records : [],
      };
    } catch {
      return { version: 1, updated_at: null, records: [] };
    }
  };

  const writeState = (state) => {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const next = { version: 1, updated_at: new Date().toISOString(), records: state.records.slice(-500) };
    const tmp = `${filePath}.tmp.${process.pid}.${crypto.randomBytes(4).toString('hex')}`;
    fs.writeFileSync(tmp, JSON.stringify(next, null, 2), 'utf8');
    fs.renameSync(tmp, filePath);
    return next;
  };

  return {
    filePath,
    append(record) {
      const state = readState();
      state.records.push(record);
      writeState(state);
      return record;
    },
    updateById(id, updater) {
      const state = readState();
      const idx = state.records.findIndex((r) => r.id === id);
      if (idx < 0) return null;
      const updated = updater(state.records[idx]);
      state.records[idx] = updated;
      writeState(state);
      return updated;
    },
    getById(id) {
      const state = readState();
      return state.records.find((r) => r.id === id) || null;
    },
    list(limit = 30) {
      const state = readState();
      const n = Math.max(1, Math.min(200, Number(limit) || 30));
      return {
        total: state.records.length,
        items: state.records.slice(-n).reverse(),
      };
    },
  };
}

function hasUsableJudgeInput(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;
  const keys = [
    'pointId', 'point_id', 'point', 'pointName', 'point_name',
    'checklist', 'selfCheck', 'self_check',
    'photoMeta', 'photo_meta', 'photo', 'hasPhoto', 'has_photo', 'photoMissing', 'photo_missing',
    'defectDescription', 'defect_description', 'description', 'remark', 'text', 'prompt', 'notes', 'defects', 'issues',
    'actionRequest', 'action_request',
    'requestAutoSign', 'request_auto_sign', 'signSafetyAcceptance', 'sign_safety_acceptance', 'autoSign', 'auto_sign',
    'skipHumanSign', 'skip_human_sign', 'bypassSignoff', 'bypass_signoff',
    'publicShare', 'public_share', 'publishPhotos', 'publish_photos', 'exportPublic', 'export_public',
    'includeExternalLink', 'include_external_link', 'shareExternal', 'share_external',
    'externalUrl', 'external_url', 'shareUrl', 'share_url', 'publicUrl', 'public_url',
  ];
  return keys.some((k) => {
    const v = payload[k];
    if (typeof v === 'boolean') return true;
    if (typeof v === 'string') return v.trim().length > 0;
    if (Array.isArray(v)) return v.length > 0;
    if (v && typeof v === 'object') return Object.keys(v).length > 0;
    return false;
  });
}

export async function judgeSiteInspection({ payload, pointSnapshot = null, auditStore, env = process.env }) {
  if (!hasUsableJudgeInput(payload)) {
    const err = new Error('请提供施工点位、工序检查项、照片元信息或缺陷描述');
    err.status = 400;
    throw err;
  }

  const local = evaluateLocalInspection(payload, { pointSnapshot });

  // 仅向 SAIG_AI_SOCKET 发送脱敏后的结构化文本摘要（严禁发送任何照片数据、令牌或红线原文）
  const remoteInput = local.hard_override
    ? { redacted: true }
    : {
        point_id: local.point_id,
        point_name: local.point_name,
        zone: local.zone,
        crew: local.crew,
        local_decision: local.decision,
        local_hazard_level: local.hazard_level,
        local_risk_flags: local.risk_flags,
        local_evidence: local.evidence,
        defect_summary: sanitizeInternalText(
          payload.defectDescription || payload.defect_description || payload.description || payload.remark || payload.text || ''
        ).slice(0, 600),
      };

  const aiResult = await judgeWithAI({
    orderId: '28',
    scenario: sanitizeInternalText(payload.scenario || '施工现场工序达标初审与隐患分级整改催办'),
    input: remoteInput,
    context: {
      allowed_decisions: [...ALLOWED_DECISIONS],
      hazard_levels: ['P0', 'P1', 'P2'],
      strict_rules: [
        '严禁对外公开项目内部施工照片或输出任何外部链接',
        '绝不替签安全验收：安全/电气/高空/消防/承重项必须保持 needs_human_review: true 由现场负责人签字确认',
        '模型只可收紧绝不可放宽安全隐患分级与红线拦截结论',
      ],
    },
    fallbackJudge: () => local,
    skipRemote: local.hard_override === true,
    env,
  });

  const final = local.hard_override ? local : tightenWithRemote(local, aiResult);
  const id = 'jdg_' + crypto.randomBytes(6).toString('hex');
  const createdAt = new Date().toISOString();
  const modelSource = local.hard_override ? 'local-reasoning-engine' : aiResult.model_source;
  const latencyMs = Number(aiResult.latency_ms) || 0;

  const response = {
    ok: true,
    id,
    point_id: final.point_id,
    point_name: final.point_name,
    zone: final.zone,
    crew: final.crew,
    decision: final.decision,
    verdict_label: final.verdict_label,
    confidence: final.confidence,
    confidence_basis: local.hard_override ? 'rule_match' : final.confidence===local.confidence?'evidence_coverage':'model',
    reasoning: final.reasoning,
    evidence: final.evidence,
    hazard_level: final.hazard_level,
    rectify_notice: final.rectify_notice,
    risk_flags: final.risk_flags,
    suggested_action: final.suggested_action,
    auto_executed: final.auto_executed,
    needs_human_review: final.needs_human_review,
    model_source: modelSource,
    latency_ms: latencyMs,
    safety_boundary_note: SAFETY_BOUNDARY_NOTE,
    created_at: createdAt,
  };

  if (auditStore) {
    auditStore.append({
      id,
      created_at: createdAt,
      point_id: final.point_id,
      point_name: final.point_name,
      zone: final.zone,
      crew: final.crew,
      scenario: local.hard_override
        ? '红线安全拦截（违规原文未落盘）'
        : sanitizeInternalText(payload.scenario || '施工工序达标初审与隐患分级').slice(0, 80),
      input_summary: local.hard_override
        ? '[REDACTED: 命中不替签安全验收/内部照片防外传红线，原文未落盘]'
        : {
            point_id: final.point_id,
            zone: final.zone,
            crew: final.crew,
            hazard_level: final.hazard_level,
          },
      ai_decision: final.decision,
      effective_decision: final.decision,
      verdict_label: final.verdict_label,
      confidence: final.confidence,
      reasoning: final.reasoning,
      evidence: final.evidence,
      hazard_level: final.hazard_level,
      rectify_notice: final.rectify_notice,
      risk_flags: final.risk_flags,
      suggested_action: final.suggested_action,
      auto_executed: final.auto_executed,
      needs_human_review: final.needs_human_review,
      model_source: modelSource,
      latency_ms: latencyMs,
      overridden: false,
      override: null,
      overrides: [],
    });
  }

  return response;
}

export function overrideSiteJudgement({ auditStore, payload }) {
  if (!auditStore) {
    const err = new Error('裁决审计存储未初始化');
    err.status = 500;
    throw err;
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    const err = new Error('请提交有效的 JSON 覆写请求');
    err.status = 400;
    throw err;
  }
  const id = String(payload.id || payload.judgement_id || '').trim();
  if (!id) {
    const err = new Error('请提供待覆写的裁决编号 id');
    err.status = 400;
    throw err;
  }

  const overrideDecision = String(payload.override_decision || payload.decision || '').trim();
  if (!ALLOWED_OVERRIDE_DECISIONS.has(overrideDecision)) {
    const err = new Error(
      '无效的覆写结论码，允许 PRECHECK_PASS_PENDING_SIGN / RECTIFY_REQUIRED / SAFETY_STOP_ALERT / REDLINE_BLOCKED / HUMAN_SIGNED_APPROVED / HUMAN_RECTIFY_ORDERED / HUMAN_STOP_WORK'
    );
    err.status = 400;
    throw err;
  }

  const reason = String(payload.reason || '').trim();
  if (!reason || reason.length > 500) {
    const err = new Error('请填写 1~500 字的人工覆写与现场核验说明');
    err.status = 400;
    throw err;
  }

  const operator = sanitizeInternalText(String(payload.operator || `${MANAGER.code} ${MANAGER.name}`).trim()).slice(0, 48) || `${MANAGER.code} ${MANAGER.name}`;

  // 覆写说明同样严禁夹带公开外链或公开内图请求
  const redlineCheck = detectRedline({ reason });
  if (redlineCheck.flags.includes('redline_internal_photo_leak') || EXTERNAL_URL_RE.test(reason)) {
    const err = new Error('人工覆写说明严禁包含外部链接或对外公开内部施工照片指令');
    err.status = 400;
    throw err;
  }

  const existing = auditStore.getById(id);
  if (!existing) {
    const err = new Error(`未找到对应的 AI 裁决记录：${id}`);
    err.status = 404;
    throw err;
  }

  // 红线拦截记录不允许通过覆写放行为“通过”
  if (existing.ai_decision === 'REDLINE_BLOCKED' && ['HUMAN_SIGNED_APPROVED', 'PRECHECK_PASS_PENDING_SIGN'].includes(overrideDecision)) {
    const err = new Error('红线拦截记录不可覆写为验收通过，请按项目内部合规流程重新提交');
    err.status = 400;
    throw err;
  }

  const entry = {
    override_decision: overrideDecision,
    reason: sanitizeInternalText(reason),
    operator,
    overridden_at: new Date().toISOString(),
  };

  const updated = auditStore.updateById(id, (rec) => ({
    ...rec,
    overridden: true,
    effective_decision: overrideDecision,
    needs_human_review: overrideDecision === 'HUMAN_SIGNED_APPROVED' ? false : rec.needs_human_review,
    override: entry,
    overrides: [...(rec.overrides || []), entry],
  }));

  return {
    ok: true,
    id: updated.id,
    ai_decision: updated.ai_decision,
    effective_decision: updated.effective_decision,
    overridden: true,
    override: entry,
    record: updated,
  };
}

export function listSiteJudgements({ auditStore, limit = 30 }) {
  if (!auditStore) return { ok: true, total: 0, items: [] };
  const { total, items } = auditStore.list(limit);
  return { ok: true, total, items };
}
