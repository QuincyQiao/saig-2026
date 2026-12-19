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

function localPrudentJudge({ enabled = false, gate = 'off', findings = [], duration = 0, count = 0, coverage = 0, area = 0, volume = 0, time = '' }) {
  const hasStay = Array.isArray(findings) && findings.includes('stay') && count >= 4 && duration >= 30;
  const hasLoad = Array.isArray(findings) && findings.includes('load') && area > 0 && volume > 0;
  const covPct = Math.round(Number(coverage || 0) * 100);
  const areaPct = Math.round(Number(area || 0) * 100);
  const volNum = Number(volume || 0);

  if (!enabled || gate === 'off') {
    return {
      decision: 'GATE_DISABLED_SILENT',
      verdict_label: 'AI 研判建议：审慎关注开关处于关闭静默状态',
      confidence: 0,
      reasoning: '依据最小干预原则，本模块默认关闭且不在关停期执行触发提示，仅在值班员手动开启重点时段后进行复核提醒。',
      evidence: ['总开关状态：关闭（默认静默）', '严格零自动触发、零自动处置'],
      risk_flags: ['gate_closed'],
      suggested_action: '如需重点时段值守，请由值班员手动开启提示开关',
      auto_executed: false,
      needs_human_review: true,
    };
  }

  if (gate === 'outside') {
    return {
      decision: 'OUTSIDE_TIME_WINDOW',
      verdict_label: 'AI 研判建议：当前抓拍时刻不在已保存生效时段内',
      confidence: 0,
      reasoning: `抓拍时刻 ${time || '—'} 未落入当前配置的重点生效时段，按规则静默放行，不产生干扰提示。`,
      evidence: [`抓拍时刻：${time || '—'}`, '时段门控：未命中生效窗口'],
      risk_flags: ['outside_window'],
      suggested_action: '如需覆盖该时段，请由值班人员调整设置。',
      auto_executed: false,
      needs_human_review: true,
    };
  }

  if (hasStay && hasLoad) {
    return {
      decision: 'REVIEW_DUAL_CUE_PRIORITY',
      verdict_label: 'AI 研判建议：同时检出连续全脸遮挡停留与超大件携行，建议优先人工复核',
      confidence: Number(Math.min(.96,.72 + .08*Math.min(1,coverage) + Math.min(1,duration/60)*.08 + Math.min(volNum,1)*.08).toFixed(2)),
      reasoning: `目标连续遮挡 ${count} 帧、持续 ${duration} 秒（覆盖率 ${covPct}%），并伴随超大件包裹轮廓（面积比 ${areaPct}%、体积估算 ${volNum.toFixed(2)}），建议值班席优先人工核查确认。`,
      evidence: [`连续遮挡 ${count} 帧 / 停留 ${duration} 秒`, `包裹面积比 ${areaPct}% / 相对体积 ${volNum.toFixed(2)}`, '仅基于行为时长与体积比例，不按外观风格定性'],
      risk_flags: ['stay_threshold_met', 'oversize_load_detected'],
      suggested_action: '请分别核对停留过程和包裹尺寸，并记录人工结论。',
      auto_executed: false,
      needs_human_review: true,
    };
  }

  if (hasStay) {
    const conf = Math.min(0.93, Number((0.65 + Math.min(duration, 90) / 900 + Math.min(count,10)/110 + Math.min(1,coverage)*.12).toFixed(2)));
    return {
      decision: 'REVIEW_STAY_PRIORITY',
      verdict_label: 'AI 研判建议：全脸遮挡连续停留达阈值，建议人工核查',
      confidence: conf,
      reasoning: `在生效时段内检出连续 ${count} 帧、停留 ${duration} 秒的全脸遮挡特征（遮挡覆盖率 ${covPct}%），未涉及身份比对，交由值班员人工复核区分正常通行。`,
      evidence: [`连续遮挡帧数：${count} 帧`, `持续停留时长：${duration} 秒`, `头面遮挡覆盖率：${covPct}%`],
      risk_flags: ['stay_threshold_met'],
      suggested_action: '请对照首尾帧检查是否持续停留，并核实遮挡有无中断。',
      auto_executed: false,
      needs_human_review: true,
    };
  }

  if (hasLoad) {
    const conf = Math.min(0.92, Number((0.68 + Math.min(volNum, 1.5) * 0.08 + Math.min(1,area)*0.22).toFixed(2)));
    return {
      decision: 'REVIEW_PARCEL_PRIORITY',
      verdict_label: 'AI 研判建议：检出超大件携行包裹轮廓，建议人工核查通行安全',
      confidence: conf,
      reasoning: `人体旁侧检出超大件包裹轮廓（面积占比 ${areaPct}%，相对体积估算 ${volNum.toFixed(2)}），建议值班员核实是否为正常搬运物品或需引导错峰通行。`,
      evidence: [`包裹面积占比：${areaPct}%`, `相对体积估算：${volNum.toFixed(2)}`, '仅做几何尺寸评估，不自动定性'],
      risk_flags: ['oversize_load_detected'],
      suggested_action: '核对包裹相对尺寸和周边通行空间，排查正常搬运。',
      auto_executed: false,
      needs_human_review: true,
    };
  }

  return {
    decision: 'NO_CUE_PASS',
    verdict_label: 'AI 研判建议：未满足触发门槛，常态通行零打扰',
    confidence: 0,
    reasoning: count > 0
      ? `虽观测到局部遮挡（${count} 帧 / ${duration} 秒），但未达到连续 4 帧且满 30 秒的审慎提示门槛，保持零打扰。`
      : '当前画面未出现连续全脸遮挡停留或超大件包裹特征，属于常态通行，不生成提示。',
    evidence: [`连续帧计数：${count} 帧`, `停留时长：${duration} 秒`, `包裹面积比：${areaPct}%`],
    risk_flags: [],
    suggested_action: '本帧未触发提示，继续观察。',
    auto_executed: false,
    needs_human_review: true,
  };
}

export async function judgeMaskParcel(ctx) {
  const started = Date.now();
  const local = localPrudentJudge(ctx);
  const offline = process.env.SAIG_AI_OFFLINE === '1';
  const sock = process.env.SAIG_AI_SOCKET || '';

  if (!offline && sock && ctx.enabled && ctx.gate === 'inside' && ctx.verifiedSynthetic && local.decision.startsWith('REVIEW_')) {
    try {
      const remote = await callUnixJudge(sock, {
        consent: true,
        scenario: '仅核对持续全脸遮挡停留或超大包裹。建议只写对应的复核方法，不复述数字',
        input: {
          module: '#08', enabled: Boolean(ctx.enabled), syntheticOnly:true,
          gate: ctx.gate || 'off',
          stay: ctx.findings?.includes('stay') === true,
          load: ctx.findings?.includes('load') === true,
          duration: Number(ctx.duration || 0),
          count: Number(ctx.count || 0),
          coverage: Number(ctx.coverage || 0),
          area: Number(ctx.area || 0),
          volume: Number(ctx.volume || 0),
        },
        context: {
          redline: '仅限连续全脸遮挡停留与超大件包裹两类提示，交人工复核，不自动处置',
        },
      });
      const suggestion = advisory(remote);
      if (/族|服饰|衣着|服装|装扮|装束|着装|宗教|信仰|危险人员|犯罪|可疑人员|放行|解除提示/.test(suggestion)
          || (!ctx.findings?.includes('stay') && /遮挡|停留|久留/.test(suggestion))
          || (!ctx.findings?.includes('load') && /包裹|搬运|大件/.test(suggestion))) throw Error('不符合审慎提示范围');
      return {
        ...local,
        suggested_action: suggestion,
        ok: true,
        model_source: remote.model || 'deepseek-flash',
        latency_ms: Date.now() - started,
      };
    } catch {
      // Seamless local multi-factor fallback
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
