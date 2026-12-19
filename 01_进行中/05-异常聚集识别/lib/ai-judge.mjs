import http from 'node:http';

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

function localCrowdJudge({ key = '', event = null, frames = [], rules = { enabled: true, zones: [] }, metrics = null }) {
  const list = Array.isArray(frames) ? frames : [];
  const targetFrame = event && list[event.index] ? list[event.index] : list.at(-1) || {};
  const count = Number(metrics?.count ?? targetFrame.count ?? 0);
  const total = Number(metrics?.total ?? (targetFrame.boxes ? targetFrame.boxes.length : count));
  const muted = Math.max(0, total - count);
  const density = Number(metrics?.density ?? targetFrame.density ?? 0);
  const duration = Number(metrics?.duration ?? targetFrame.duration ?? 0);
  const group = Number(metrics?.group ?? targetFrame.group ?? 0);
  const previous = list.slice(0, event?.index ?? list.length - 1)
    .filter(f => targetFrame.sec >= f.sec && targetFrame.sec - f.sec <= 120);
  const base = previous.reduce((v, f) => !v || f.count < v.count ? f : v, null);
  const baseCount = base?.count ?? count;
  const span = base ? targetFrame.sec - base.sec : 0;
  const surgeDelta = Math.max(0, count - baseCount);
  const muteRatio = total > 0 ? +(muted / total).toFixed(2) : 0;

  let riskScore = 0;
  riskScore += Math.min(35, count * 1.15);
  riskScore += Math.min(28, density * 0.34);
  riskScore += Math.min(22, duration >= 180 ? 20 + Math.min(2, (duration - 180) / 60) : duration / 12);
  riskScore += Math.min(20, surgeDelta * 1.6);
  if (muteRatio >= 0.65 && rules?.enabled) riskScore -= 26;
  riskScore = Math.max(4, Math.min(99, Math.round(riskScore)));

  const isSurge = event?.type === '短时突增';
  const isDwell = event?.type === '滞留围聚';
  const inZone = !!(rules.enabled && muted && targetFrame.zones?.length);
  const place = ({surge:'沿江通道', corner:'街角广场', queue:'陶仙居门前', show:'街头演出区'})[key] || '选定区域';
  const stamp = [place, targetFrame.time].filter(Boolean).join(' · ');
  const evidence = [
    `画面 ${total} 人，区域静默 ${muted} 人，参与分析 ${count} 人`,
    `聚拢度 ${density}%，最大相邻人群 ${group} 人`,
  ];
  if (base) evidence.push(`${base.time} 至 ${targetFrame.time}，人数由 ${baseCount} 变为 ${count}`);
  if (duration) evidence.push(`连续围聚 ${duration} 秒，持续提示门槛 180 秒`);
  if (inZone) evidence.push(`生效区域 ${targetFrame.zones.join('、')}`);
  const risk_flags = [];
  if (isSurge) risk_flags.push('rapid_crowd_surge');
  if (isDwell) risk_flags.push('prolonged_loitering');
  if (density >= 65) risk_flags.push('high_spatial_density');
  if (inZone && muteRatio >= .65) risk_flags.push('whitelist_dominated');

  let decision = 'LOW_RISK_OBSERVE';
  let verdict_label = '当前画面未触发提示';
  let reasoning = duration > 0
    ? `${stamp}，相邻 ${group} 人已持续围聚 ${duration} 秒，尚未达到持续提示条件。`
    : `${stamp}，参与分析 ${count} 人。${span ? '最近 ' + span + ' 秒内未触发突增。' : '需更多连续画面判断变化趋势。'}`;
  let suggested_action = duration ? '继续核对人群中心是否移动、通道是否被占用。' : '结合相邻时刻画面观察人流方向。';
  if (isDwell) {
    decision = 'REVIEW_LOITERING_CLUSTER';
    verdict_label = '持续围聚，建议复核通行情况';
    reasoning = `${stamp}，${group} 人在相近位置持续聚集 ${duration} 秒。聚拢度为 ${density}%。`;
    suggested_action = '核对是否有临时表演或等候队列，先确认区域边界和时段。';
  } else if (isSurge) {
    decision = 'PRIORITY_REVIEW_SURGE';
    verdict_label = '人数短时突增，建议优先复核';
    reasoning = `${stamp}，${span} 秒内净增 ${surgeDelta} 人，参与分析人数达到 ${count} 人。`;
    suggested_action = `对照 ${base?.time || '较早'} 与 ${targetFrame.time} 两帧，核查入口是否出现回流或阻塞。`;
  } else if (inZone) {
    decision = 'WHITELIST_NORMAL_TRAFFIC';
    verdict_label = '区域与时段同时命中，按规则静默';
    reasoning = `${stamp}，${muted} 人位于生效区域内，区域外 ${count} 人未触发提示。`;
    suggested_action = count ? '检查区域外人群是否继续聚拢。' : '核对活动时段及队列是否超出边界。';
  }
  const confidence = Number(Math.min(.96,.55 + Math.min(previous.length,4)*.045
    + Math.min(.12,total/200) + (isSurge ? Math.min(.10,surgeDelta/150) :
      isDwell ? Math.min(.12,duration/1600) : inZone ? muteRatio*.12 : Math.min(.10,group/100))).toFixed(2));
  return {
    decision,
    verdict_label,
    confidence,
    risk_score: riskScore,
    reasoning,
    evidence,
    risk_flags,
    suggested_action,
    auto_executed: false,
    needs_human_review: true,
    metrics: { total, muted, count, density, duration, group, surgeDelta, muteRatio },
  };
}

export async function judgeCrowdEvent(ctx) {
  const started = Date.now();
  const local = localCrowdJudge(ctx);
  const offline = process.env.SAIG_AI_OFFLINE === '1';
  const sock = process.env.SAIG_AI_SOCKET || '';

  if (!offline && sock) {
    try {
      const remote = await callUnixJudge(sock, {
        consent: true,
        scenario: '核对人数突增与持续聚集。仅给复核方法，不复述数字',
        input: {
          syntheticOnly: true,
          module: '#05',
          eventType: ctx.event?.type || 'none',
          metrics: local.metrics,
        },
        context: {
          syntheticOnly: true,
          whitelistEnabled: Boolean(ctx.rules?.enabled),
          redline: '仅作人工复核提示，绝不自动处置',
        },
      });
      const suggestion = advisory(remote);
      if (!ctx.event && /URGENT|PRIORITY/.test(remote.decision)) throw Error('与当前帧不符');
      return {
        ...local,
        suggested_action: suggestion,
        ok: true,
        model_source: remote.model || 'deepseek-flash',
        latency_ms: Date.now() - started,
      };
    } catch {
      // Fall back seamlessly to local multi-factor reasoning engine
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
