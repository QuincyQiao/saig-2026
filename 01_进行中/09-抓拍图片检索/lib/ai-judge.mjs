import http from 'node:http';
import { cameras, describe } from '../public/query.mjs';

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

function scoreMatch(row, filters) {
  let score = 0;
  const matchedTags = [];
  if (filters.camera && row.camera === filters.camera) {
    score += 12;
    const idx = Number(row.camera.slice(-1)) - 1;
    matchedTags.push(`点位:${cameras[idx] || row.camera}`);
  }
  if (filters.from || filters.to) {
    score += 10;
    matchedTags.push(`时段:${row.time}`);
  }
  if (filters.count && row.people.length === filters.count) {
    score += 8;
    matchedTags.push(`同行人数:${row.people.length}人`);
  }
  let bestPersonBonus = 0;
  let bestPersonTags = [];
  for (const p of row.people || []) {
    let b = 0;
    const tags = [];
    if (filters.upper && p.upper === filters.upper) { b += 12; tags.push(`上装色:${p.upper}`); }
    if (filters.garment && p.garment === filters.garment) { b += 6; tags.push(`上装款:${p.garment}`); }
    if (filters.lower && p.lower === filters.lower) { b += 10; tags.push(`下装色:${p.lower}`); }
    if (filters.bottom && p.bottom === filters.bottom) { b += 5; tags.push(`下装款:${p.bottom}`); }
    for (const reqItem of filters.items || []) {
      const hit = (p.items || []).find((a) => a.kind === reqItem.kind && (!reqItem.color || a.color === reqItem.color));
      if (hit) {
        b += reqItem.color ? 14 : 9;
        tags.push(`随身物品:${hit.color}${hit.kind}`);
      }
    }
    if (b > bestPersonBonus) {
      bestPersonBonus = b;
      bestPersonTags = tags;
    }
  }
  const specificity = score + bestPersonBonus;
  const contextBonus = row.review === '确认线索' ? 8 : row.review === '排除' ? -30 : 0;
  score = specificity ? Math.max(0,Math.min(100, Math.round(100 * specificity / (specificity + 16)) + contextBonus)) : 0;
  return {
    id: row.id,
    time: row.time,
    camera: row.camera,
    cameraName: cameras[Number(row.camera.slice(-1)) - 1] || row.camera,
    review: row.review,
    matchScore: score,
    matchedTags: [...matchedTags, ...bestPersonTags].slice(0, 6),
    summary: (row.people || []).map(describe).join(' ｜ '),
  };
}

function localSearchJudge({ q = '', filters = {}, results = [], total = 0 }) {
  const ranked = results.map((r) => scoreMatch(r, filters)).sort((a, b) => b.matchScore - a.matchScore || a.time.localeCompare(b.time));
  const condList = [];
  if (filters.from || filters.to) condList.push(`时段 ${filters.from || '00:00'}–${filters.to || '23:59'}`);
  if (filters.camera) {
    const camName = cameras[Number(filters.camera.slice(-1)) - 1] || filters.camera;
    condList.push(`点位 ${camName}`);
  }
  if (filters.count) condList.push(`同行人数 ${filters.count} 人`);
  if (filters.upper || filters.garment) condList.push(`上装 ${(filters.upper || '') + (filters.garment || '')}`);
  if (filters.lower || filters.bottom) condList.push(`下装 ${(filters.lower || '') + (filters.bottom || '')}`);
  for (const it of filters.items || []) condList.push(`随身物品 ${(it.color || '') + it.kind}`);

  const condCount = condList.length;
  const hitCount = ranked.length;
  const top = ranked[0];
  const locations = new Set(ranked.map(r=>r.cameraName))
  const pending = ranked.filter(r=>r.review==='待人工复核').length
  let decision = 'RANKED_CLUES_READY';
  let verdict_label = `命中 ${hitCount} 张，分布在 ${locations.size} 个点位`;
  let suggested_action = top ? `先核对 ${top.cameraName} ${top.time} 的画面及随身物品。` : '';
  const confidence = top ? Number((top.matchScore / 100).toFixed(2)) : 0;
  const risk_flags = [];
  if (hitCount === 0) {
    decision = 'NO_MATCH_RELAX_FILTERS';
    verdict_label = '暂无同时符合全部条件的抓拍';
    suggested_action = filters.camera ? '试着移除点位限制，保留其他条件。' :
      filters.from||filters.to ? '扩大抓拍时段，再核对是否跨夜。' :
      filters.items?.length ? '可先按物品类别筛选，再核对颜色。' : '请减少一个外观条件后重试。';
    risk_flags.push('zero_hit_narrow_query');
  } else if (hitCount <= 5 && condCount >= 2) {
    decision = 'HIGH_PRECISION_CANDIDATES';
    verdict_label = `${condCount} 项条件同时命中 ${hitCount} 张抓拍`;
    if(!pending)suggested_action = '本次命中的画面都已有人工标注，可逐张查看记录。'
  } else if (hitCount > 12) {
    decision = 'BROAD_MATCH_ADD_FILTER';
    verdict_label = `命中 ${hitCount} 张，建议缩小范围`;
    suggested_action = locations.size>1 ? '补充点位，或用更短的时间范围缩小候选集。' : '补充衣着或随身物品，缩小候选集。';
    risk_flags.push('broad_result_set');
  }
  const evidence = [
    condCount ? condList.join(' · ') : '浏览全部画面',
    `已查 ${total} 张，符合 ${hitCount} 张，待复核 ${pending} 张`,
    ...(hitCount ? [`涉及 ${[...locations].join('、')}`] : []),
    ...((filters.items?.length&&filters.upper)||filters.lower ? ['同一画面的衣着与物品须出现在同一目标上'] : [])
  ];
  const reasoning = hitCount ?
    `按复核状态和匹配条件排序。条件相同的画面按抓拍时刻排列。` :
    `没有一张画面能同时满足所选的时间、点位与外观条件。`;

  return {
    decision,
    verdict_label,
    confidence,
    reasoning,
    evidence,
    risk_flags,
    suggested_action,
    auto_executed: false,
    needs_human_review: true,
    parsed_conditions: condList,
    ranked_top: ranked.slice(0, 8),
  };
}

export async function judgeSearchQuery(ctx) {
  const started = Date.now();
  const local = localSearchJudge(ctx);
  const offline = process.env.SAIG_AI_OFFLINE === '1';
  const sock = process.env.SAIG_AI_SOCKET || '';

  if (!offline && sock && local.parsed_conditions.length && ctx.results?.every(r=>/^S\d{3}$/.test(r.id))) {
    try {
      const remote = await callUnixJudge(sock, {
        consent: true,
        scenario: '根据合成样例的筛选条件数量和候选数量给出中文复核方法，不复述数字',
        input: {
          module: '#09', syntheticOnly: true, conditions: local.parsed_conditions.length,
          hasWindow: Boolean(ctx.filters?.from || ctx.filters?.to), byCamera: Boolean(ctx.filters?.camera),
          itemConditions: ctx.filters?.items?.length || 0, hitCount: ctx.results.length,
          topScore: local.ranked_top[0]?.matchScore ?? null,
        },
        context: { rule: '只核对筛选条件和时间顺序，由值班人员确认关联。' },
      });
      const suggestion = advisory(remote);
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
