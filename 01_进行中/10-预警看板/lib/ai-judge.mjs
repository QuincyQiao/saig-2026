import http from 'node:http';
import { computeDynamicRisk } from './live-synth.mjs';

const CAT_SAFETY_WEIGHT = {
  '#03': 26,
  '#04': 24,
  '#06': 23,
  '#01': 18,
  '#02': 16,
  '#05': 14,
  '#08': 11,
  '#07': 9,
  '#09': 6,
};

const SEV_BASE = { high: 46, medium: 28, low: 14 };

function callUnixJudge(socketPath, payload, timeoutMs = Math.min(1250, Math.max(50, Math.trunc(Number(process.env.SAIG_AI_TIMEOUT_MS)) || 1200))) {
  return new Promise((resolve, reject) => {
    const body = Buffer.from(JSON.stringify(payload), 'utf8');
    const req = http.request(
      {
        socketPath,
        signal: AbortSignal.timeout(timeoutMs),
        path: '/judge/10',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': body.length,
        },
      },
      (res) => {
        const chunks = [];
        let length = 0;
        res.on('error', reject);
        res.on('data', (c) => {
          length += c.length;
          if (length > 32768) return res.destroy(new Error('研判内容过长'));
          chunks.push(c);
        });
        res.on('end', () => {
          if (res.statusCode !== 200) return reject(new Error('socket-' + res.statusCode));
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
          } catch {
            reject(new Error('socket-bad-json'));
          }
        });
      }
    );
    req.setTimeout(timeoutMs, () => req.destroy(new Error('socket-timeout')));
    req.on('error', reject);
    req.end(body);
  });
}

function parseMs(ts) {
  const n = Date.parse(ts || '');
  return Number.isFinite(n) ? n : 0;
}

const active = a => a.status === 'pending' || a.status === 'confirmed';
const locationOf = a => a.pointId || (a.pointName && a.pointName !== '未提供点位' ? a.pointName : a.id);
const windowMs = 15 * 60 * 1000;

export function buildDedupClusters(alerts) {
  const groups = new Map();
  const clusters = [];
  // 用一组的首条记录锚定十五分钟，间隔接近的告警不能无限串联。原始记录逐条保留。
  for (const a of [...alerts].sort((a, b) => parseMs(b.createdAt) - parseMs(a.createdAt))) {
    const key = `${locationOf(a)}::${a.categoryCode}`;
    const when = parseMs(a.createdAt);
    let group = groups.get(key);
    if (!group || !active(a) || !when || group.time - when > windowMs) {
      group = { key, time: when, list: [] };
      clusters.push(group);
      if (active(a) && when) groups.set(key, group);
    }
    group.list.push(a);
  }
  const byAlertId = new Map();
  const duplicateGroups = [];
  for (const [i, { key, list }] of clusters.entries()) {
    const first = list.find(a => a.dispatch) || list.find(a => a.status === 'confirmed') || list[0];
    const groupId = `GRP-${String(i + 1).padStart(2, '0')}`;
    const siblings = list.map(a => a.id);
    for (const a of list) byAlertId.set(a.id, { groupId, groupSize: list.length, primaryId: first.id, siblings });
    if (list.length > 1) duplicateGroups.push({ groupId, key, pointId:first.pointId, pointName:first.pointName,
      categoryCode:first.categoryCode, categoryName:first.categoryName, count:list.length, primaryId:first.id, alertIds:siblings });
  }
  return { byAlertId, duplicateGroups };
}

function reading(alert) {
  // 演练预置的参考值、遮挡比例、相似度与人工优先分都不能充当置信度。
  if (alert.syntheticScene || alert.source === 'simulated') return null;
  const hint = String(alert.cueMetrics?.confidenceHint || '').trim().match(/^(?:上游检出参考值|检出置信度|置信度)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*%$/);
  if (alert.confidence != null && (typeof alert.confidence === 'boolean' || !String(alert.confidence).trim())) return null;
  const value = alert.confidence == null ? (hint ? Number(hint[1]) : null) : Number(alert.confidence);
  if (value === null || !Number.isFinite(value) || value < 0 || value > 100) return null;
  return Math.round(alert.confidence != null && value <= 1 ? value * 100 : value);
}

const checkItem = {
  '#01':'对照客流密度和可通行宽度，查看入口与出口是否同时受阻',
  '#02':'核对车辆类型、驶入方向和慢行区边界，排除正常推行',
  '#03':'核对低姿持续时间与后续起身动作，排除弯腰和短暂停留',
  '#04':'对照两人的距离与连续动作，排除挥手和并肩通行',
  '#05':'对比基线客流、停留时长与活动许可时段，排除正常排队',
  '#06':'核对物品轮廓、比例与持握位置，排除雨伞和道具',
  '#07':'逐个核对机位时间与物品外观，排除跨点位错配',
  '#08':'核对启用时段、遮挡持续时间与包裹尺寸，排除演出和普通穿戴',
  '#09':'核对检索时段、点位与物品条件，不能据此认定身份',
};

function localJudgeSingle(alert, state, groups, activeRows) {
  const alerts = state.alerts || [];
  const { byAlertId } = groups || buildDedupClusters(alerts);
  const dup = byAlertId.get(alert.id) || { groupId: 'GRP-00', groupSize: 1, primaryId: alert.id, siblings: [alert.id] };
  const samePointOtherCats = (activeRows || alerts.filter(active)).filter(a => locationOf(a) === locationOf(alert) &&
    a.categoryCode !== alert.categoryCode && Math.abs(parseMs(a.createdAt) - parseMs(alert.createdAt)) <= windowMs);
  const closed = alerts.filter(a => a.categoryCode === alert.categoryCode && ['resolved', 'false_positive'].includes(a.status));
  const catFpCount = closed.filter(a => a.status === 'false_positive').length;
  const catTotal = closed.length;
  const fpRate = catTotal >= 3 ? catFpCount / catTotal : null;

  const base = SEV_BASE[alert.severity] || 24;
  const safety = CAT_SAFETY_WEIGHT[alert.categoryCode] || 10;
  const confVal = reading(alert);
  const confBonus = confVal == null ? 0 : Math.round((confVal - 60) * 0.28);
  const resonanceBonus = Math.min(12, samePointOtherCats.length * 6);
  const statusAdj = alert.status === 'pending' ? 10 : alert.status === 'confirmed' ? 4 : -22;
  const fpPenalty = fpRate >= 0.35 ? -8 : 0;
  const priorityScore = Math.max(10, Math.min(99, Math.round(base + safety + confBonus + resonanceBonus + statusAdj + fpPenalty)));

  const risk_flags = [];
  if (['#03', '#04', '#06'].includes(alert.categoryCode)) risk_flags.push('life_safety_priority');
  if (dup.groupSize > 1) risk_flags.push('multi_alert_deduplicated');
  if (samePointOtherCats.length > 0) risk_flags.push('cross_category_resonance');
  if ((confVal != null && confVal < 78) || fpRate >= 0.3) risk_flags.push('possible_false_positive');

  const repeated = dup.groupSize > 1 && dup.primaryId !== alert.id;
  const region = alert.cueMetrics?.regionLabel || alert.pointName;
  const condition = checkItem[alert.categoryCode] || '核对上游原始记录';
  const priority = priorityScore >= 80 ? '优先核对' : priorityScore >= 62 ? '重点关注' : '按序核对';
  const identified = alert.status === 'confirmed';
  let decision = priorityScore >= 80 ? 'PRIORITY_CONFIRM_DISPATCH' : 'REVIEW_STANDARD_QUEUE';
  let verdict_label = `${priority} · ${region}`;
  let suggested_action = condition + '。';
  const confidence = confVal == null ? null : confVal / 100;
  if (!active(alert)) {
    decision = 'ALREADY_CLOSED_ARCHIVE';
    verdict_label = alert.status === 'false_positive' ? '已由人工判为误报' : '已由人工处置';
    suggested_action = '查看操作时间和原始记录，无需再次派遣。';
  } else if (identified) {
    decision = 'FOLLOW_UP';
    verdict_label = alert.dispatch?.patrolStatus === 'accepted' ? '已接单，等待现场核查' : alert.dispatch ? '已派遣，等待接单' : '已确认，待人工决定是否派遣';
    suggested_action = alert.dispatch ? `核对${alert.dispatch.patrolUnit}的接单和反馈记录，避免重复派遣。` : suggested_action;
  } else if (repeated) {
    decision = 'DEDUP_MERGE_REVIEW';
    verdict_label = `同类线索，先核对 ${dup.primaryId}`;
    suggested_action = `与 ${dup.primaryId} 对照时间和区域，避免重复派遣。${condition}。`;
  } else if (confVal != null && confVal < 78) {
    decision = 'VERIFY_FALSE_POSITIVE_RISK';
    verdict_label = `检出参考较低 · ${region}`;
  }
  const severity = ({high:'较高', medium:'中等', low:'较低'})[alert.severity] || '未分级';
  const evidence = [
    `${alert.categoryName} · ${alert.pointName}，提示等级${severity}。`,
    dup.groupSize > 1 ? `15 分钟内同地点、同类别共 ${dup.groupSize} 条待跟进记录。` : '当前分组未发现可合看的同类记录。',
    samePointOtherCats.length ? `同地点另有 ${samePointOtherCats.length} 条不同类别的待跟进记录。` : '附近时段未见同地点的其他类别提示。',
    catTotal ? `该类别已归档 ${catTotal} 条，其中 ${catFpCount} 条判为误报。${catTotal < 3 ? '样例不足，未据此调分。' : ''}` : '该类别尚无归档记录。',
  ];
  const reasoning = `${region}的${alert.categoryName}按类别、等级和当前进度排序。` +
    (confVal == null ? '来源未提供数值置信度，该项未参与打分。' : `检出参考 ${confVal}%。`) +
    (samePointOtherCats.length ? `同期还需留意${[...new Set(samePointOtherCats.map(a => a.categoryName))].join('、')}。` : '') +
    (fpPenalty ? '同类归档中误报较多，已下调优先级。' : '');

  return {
    decision,
    verdict_label,
    confidence,
    priority_score: priorityScore,
    risk_tier: priorityScore >= 80 ? 'critical' : priorityScore >= 62 ? 'high' : priorityScore >= 42 ? 'medium' : 'low',
    duplicate_group_id: dup.groupId,
    deduplicated_count: dup.groupSize,
    reasoning,
    evidence,
    risk_flags,
    suggested_action,
    auto_executed: false,
    needs_human_review: true,
    alertId: alert.id,
  };
}

function localTriageQueue(state) {
  const alerts = state.alerts || [];
  const risk = computeDynamicRisk(state);
  const groups = buildDedupClusters(alerts);
  const { duplicateGroups } = groups;
  const active = alerts.filter((a) => a.status === 'pending' || a.status === 'confirmed');
  const scored = active.map(a => localJudgeSingle(a, state, groups, active))
    .sort((a, b) => b.priority_score - a.priority_score);
  const dedupSaved = duplicateGroups.reduce((s, g) => s + (g.count - 1), 0);

  return {
    decision: risk.districtRiskIndex >= 75 ? 'ESCALATE_MANUAL_TRIAGE' : 'BALANCED_SHIFT_TRIAGE',
    verdict_label: `AI 队列分级去重：街区风险 ${risk.districtRiskIndex}/100，${duplicateGroups.length} 组同类线索可合看`,
    confidence: null,
    reasoning: `共分析 ${alerts.length} 条全量提示（活跃 ${active.length} 条），识别出 ${duplicateGroups.length} 组同点位同类别线索（可折叠 ${dedupSaved} 条，保留原记录），并按类别、等级与同时段线索排列复核顺序。`,
    evidence: [
      `街区动态综合风险指数：${risk.districtRiskIndex}/100（${risk.riskLevel?.label || '平稳'}）`,
      `待复核/跟进活跃条目：${active.length} 条 · 可折叠显示：${dedupSaved} 条`,
      scored[0] ? `最高优先建议复核：${scored[0].alertId}（${scored[0].priority_score} 分）` : '当前无活跃待复核条目',
    ],
    risk_flags: risk.districtRiskIndex >= 75 ? ['elevated_district_risk'] : [],
    suggested_action: scored[0]
      ? `请优先打开 ${scored[0].alertId} 核对原始提示，同组记录仍需逐条人工复核`
      : '保持常规巡查节奏，可导出本班次值班日报',
    auto_executed: false,
    needs_human_review: true,
    districtRisk: risk,
    duplicateGroups,
    dedupSavedCount: dedupSaved,
    rankedQueue: scored,
  };
}

export async function judgeBoardAlert({ alert = null, mode = 'single', state }) {
  const started = Date.now();
  const local = mode === 'triage' || !alert ? localTriageQueue(state) : localJudgeSingle(alert, state);
  const offline = process.env.SAIG_AI_OFFLINE === '1';
  const sock = process.env.SAIG_AI_SOCKET || '';

  if (!offline && sock && (!alert || alert.status === 'pending')) {
    try {
      const remote = await callUnixJudge(sock, {
        consent: true,
        scenario: mode === 'triage' ? '合成告警分级去重，仅建议复核顺序，不复述数字' : '合成告警核对，仅提示按类别核实的方法，不复述数字',
        input: alert
          ? { syntheticOnly:true, module:alert.categoryCode, severity:alert.severity, confidence:reading(alert),
              priority:local.priority_score, groupSize:local.deduplicated_count ?? 1 }
          : { syntheticOnly:true, totalAlerts:state.alerts?.length || 0, dedupSaved:local.dedupSavedCount,
              active:local.rankedQueue?.length || 0, topPriority:local.rankedQueue?.[0]?.priority_score ?? null },
        context: { rule: '所有候选都需人核对，仅提供建议。' },
      });
      const suggestion = advisory(remote);
      if (alert?.categoryCode === '#08' && /衣着|服装|着装|装束|装扮|族|信仰|宗教|服饰|可疑人员|放行/.test(suggestion))
        throw Error('仅核实持续遮挡停留和超大包裹');
      return {
        ...local,
        suggested_action: suggestion,
        ok: true,
        model_source: remote.model || 'deepseek-flash',
        latency_ms: Date.now() - started,
      };
    } catch {
      // Seamless local fallback
    }
  }

  return {
    ...local,
    ok: true,
    model_source: 'local-reasoning-engine',
    latency_ms: Date.now() - started,
  };
}

// 只采纳复核建议。数量、分数、证据与流程状态始终取自本次观测。
function advisory(row) {
  const advice = row?.suggested_action;
  if (!row || row.ok === false || row.auto_executed === true ||
      !['HUMAN_REVIEW_URGENT','HUMAN_REVIEW_PRIORITY','HUMAN_REVIEW_ROUTINE','LIKELY_FALSE_POSITIVE','REVIEW'].includes(row.decision) ||
      typeof advice !== 'string' || !/[\u4e00-\u9fff]/.test(advice) || advice.length > 160 ||
      /[<>\x00-\x1f_a-z0-9%]|毫秒|模型|引擎|自动|执法|派巡|派遣|抓捕|逮捕|身份|人脸|处罚|无需|已执行|定性|处置|直接出警|已(?:确认|核实|结案)|代为|不必|锁定人员|跳过|已排除/i.test(advice))
    throw Error('请人工复核当前观测');
  return advice.trim();
}
