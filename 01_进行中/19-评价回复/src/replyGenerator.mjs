import {reviewEvidence,validMention} from './review-evidence.mjs';
/**
 * 「一评一策」个性化回复草稿生成引擎（陶仙居鱼籽炸酱面 · 武汉街坊面馆老板口吻）
 *
 * 特性：
 * 1. 针对具体菜品、口味、配送、包装、错漏、反讽细节精准回应，杜绝千篇一律套话；
 * 2. 支持三种语气微调：sincere（诚恳致歉补救）、neighborly（幽默街坊熟客）、concise（简明务实）；
 * 3. 内置套话禁用清单 + 近期回复相似度去重（避免连续多条回复撞句）；
 * 4. 输出前强制过合规红线检测器（零假评诱导、零隐私泄露、零极限词、零功效词）。
 */

import { checkReplyCompliance } from './compliance.mjs';

export const BANNED_CLICHES = [
  '感谢您的光临',
  '祝您生活愉快',
  '我们会继续努力',
  '感谢您的支持与厚爱',
  '期待您的再次光临',
  '给您带来不便深表歉意',
  '您的满意是我们最大的动力',
  '感谢您的宝贵意见'
];

export const TONE_LABELS = {
  sincere: '诚恳致歉补救',
  neighborly: '幽默街坊熟客',
  concise: '简明务实'
};

export function recommendTone(sentiment, riskLevel) {
  if (sentiment === 'negative' || riskLevel === 'high' || riskLevel === 'medium') {
    return 'sincere';
  }
  if (sentiment === 'positive') {
    return 'neighborly';
  }
  return 'concise';
}

function getBigrams(str) {
  const clean = String(str || '').replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, '');
  const set = new Set();
  for (let i = 0; i < clean.length - 1; i++) {
    set.add(clean.slice(i, i + 2));
  }
  return set;
}

export function textSimilarity(a, b) {
  const sa = getBigrams(a);
  const sb = getBigrams(b);
  if (sa.size === 0 || sb.size === 0) return 0;
  let intersect = 0;
  for (const g of sa) {
    if (sb.has(g)) intersect++;
  }
  return intersect / (sa.size + sb.size - intersect);
}

// 从当前评价选择可核对的细节。没有菜名或订单时不指向招牌菜，不代店主声称整改已完成。
function replyBasis(review,classification) {
  const text=String(review.content||review.displayContent||'');
  const names=[...new Set([...(review.dishesOrdered||[]),...(classification.dishes||[])])]
    .filter(n=>validMention(text,n)&&checkReplyCompliance(n,review).ok);
  const dish=names.filter(n=>!names.some(m=>m!==n&&m.includes(n))).slice(0,2).join('和');
  const issues=reviewEvidence(text);
  const focus=issues.slice(0,2).map(i=>i.focus).join('和')||'用餐体验';
  const actions=issues.slice(0,2).map(i=>i.check).join('、')||'这次用餐的具体情况';
  const highlights=[
    [/鱼籽.{0,8}(足|脆|大方|爆|多|满)|咯吱/,'鱼籽的口感和分量'],
    [/分装|分开装|汤面分离/,'分装方式'],[/包装|严实|没洒|没漏/,'打包细节'],
    [/热乎|热腾腾|冒热气/,'送达时的温度'],[/快|准时|及时/,'出餐速度'],
    [/筋道|劲道|爽滑|弹牙|口感|没坨/,'口感'],[/实惠|划算|值/,'性价比'],
    [/管饱|量足|份量|分量/,'分量'],[/服务|贴心|备注/,'服务细节'],[/香|鲜|好吃|入味/,'味道']
  ].filter(([re])=>re.test(text)).map(([,label])=>label);
  return {dish,focus,actions,covered:issues.map(i=>i.topic),praise:highlights.slice(0,2).join('和'),highlights};
}
function buildReply(basis,sentiment,tone,v) {
  const {dish,focus,actions,praise,highlights,covered}=basis;
  const greeting={neighborly:'街坊您好，',sincere:'您好，',concise:''}[tone]||'';
  const choose=(arr,offset=0)=>arr[Math.abs(v+offset)%arr.length];
  if(sentiment==='positive'){
    const subject=dish||'这顿饭';
    const detail=praise||'用餐感受';
    const lead=choose([
      '谢谢您特意说起'+subject+'的'+detail+'！',
      subject+'能让您满意，我们听着也开心。',
      '多谢您细心留意'+detail+'，也谢谢您给'+subject+'的肯定。',
      '看完您写的这段话，最开心的是'+subject+'合您心意。'
    ]);
    const end=choose([
      '下回路过，欢迎再来尝尝，也可以跟我们说说想吃的口味。',
      '您在意的'+detail+'，我们会继续用心，也欢迎再提建议。',
      '有空再来小店坐坐，想怎么搭配都可以先问我们。',
      '这份鼓励也想分享给当班的伙伴，希望下次还能让您吃得舒心。',
      '下次点餐有特别的口味偏好，欢迎写在备注里。'
    ],Math.floor(v/4));
    return {text:greeting+lead+end,covered:highlights};
  }
  const subject=dish?'这次的'+dish:'这次用餐';
  const lead=sentiment==='negative'?choose([
    subject+'没能让您满意，向您道歉。',
    '您说的'+focus+'问题让您费心了，实在抱歉。',
    '很对不住，'+subject+'让您失望了。',
    '没能照顾好您的感受，确实很抱歉。'
  ]):choose([
    '谢谢您特意提醒我们留意'+focus+'。',
    '您对'+subject+'的建议我们记下了。',
    '多谢您说清这次的感受，尤其是'+focus+'。',
    '关于'+subject+'，谢谢您愿意直说。'
  ]);
  const action=choose([
    '关于'+focus+'，我们会和当班同事核对'+actions+'。',
    '我们会从'+actions+'查起，认真核实您提到的'+focus+'。',
    '您提到的'+focus+'值得重视，我们会逐项检查'+actions+'。',
    '我们会先回查'+actions+'，再跟进这次的'+focus+'。',
    '为核实'+focus+'，我们会请负责人复核'+actions+'。'
  ],Math.floor(v/4));
  const end=tone==='concise'?'':covered.includes('卫生')?'方便时请通过订单页联系门店，以便负责人跟进。':
    choose(['谢谢您愿意告诉我们。','如有其他细节，欢迎通过订单页告诉我们。','我们会认真对待这次反馈。'],1);
  return {text:greeting+lead+action+end,covered};
}

function normalizeForDedup(str) {
  return String(str || '').replace(/\s+/g, '').trim();
}

/**
 * 生成一条合规、个性化、不重复套话的回复草稿
 */
export function generateReplyDraft(review, classification, options = {}) {
  const tone = TONE_LABELS[options.tone] ? options.tone : recommendTone(classification.sentiment, classification.riskLevel);
  const recentReplies = Array.isArray(options.recentReplies) ? options.recentReplies : [];
  const rawExcludes = [];
  if (typeof options.previousDraft === 'string' && options.previousDraft.trim()) {
    rawExcludes.push(options.previousDraft.trim());
  }
  if (Array.isArray(options.excludeDrafts)) {
    for (const item of options.excludeDrafts) {
      if (typeof item === 'string' && item.trim()) rawExcludes.push(item.trim());
    }
  }
  const excludeList = [...new Set(rawExcludes)];
  const currentNorm = excludeList.length > 0 ? normalizeForDedup(excludeList[0]) : '';
  const excludeNormSet = new Set(excludeList.map(normalizeForDedup));
  const isRegenerate = Boolean(options.regenerate) || excludeList.length > 0;
  const seedBase = Number.isInteger(options.variantSeed) ? options.variantSeed : Math.floor(Math.random() * 100);

  // 生成 12 个候选变体：首次生成优先避开跨评价撞句；换一种说法时强制避开当前草稿与近期同单历史草稿
  let bestCandidate = null;
  let bestScore = Infinity;
  let bestRecentSim = 0;
  let bestCovered = [];
  const seenCandidates = new Set();
  const basis=replyBasis(review,classification);

  for (let offset = 0; offset < 12; offset++) {
    const v = seedBase + offset;
    const built=buildReply(basis,classification.sentiment,tone,v);
    const draft = built.text;
    const norm = normalizeForDedup(draft);
    if (seenCandidates.has(norm)) continue;
    seenCandidates.add(norm);

    // 合规自检
    const compliance = checkReplyCompliance(draft, review);
    if (!compliance.ok) continue;

    // 套话检测
    const hasCliche = BANNED_CLICHES.some((c) => draft.includes(c));
    if (hasCliche) continue;

    // 计算与近期其他评价回复的最大相似度，确保连续多条不重复套话
    let maxSimRecent = 0;
    for (const prev of recentReplies) {
      const sim = textSimilarity(draft, prev);
      if (sim > maxSimRecent) maxSimRecent = sim;
    }

    let score = maxSimRecent;
    if (isRegenerate) {
      if (currentNorm && norm === currentNorm) {
        score += 100;
      } else if (excludeNormSet.has(norm)) {
        score += 40;
      }
      if (excludeList.length > 0) {
        const simToCurrent = textSimilarity(draft, excludeList[0]);
        let maxSimExcluded = simToCurrent;
        for (let i = 1; i < excludeList.length; i++) {
          const s = textSimilarity(draft, excludeList[i]);
          if (s > maxSimExcluded) maxSimExcluded = s;
        }
        score += simToCurrent * 2.4 + maxSimExcluded * 1.2;
      }
      // 保留 seedBase 顺次轮换特性，确保连续点击每次都稳定切到不同说法
      score += offset * 0.015;
    }

    if (score < bestScore) {
      bestScore = score;
      bestRecentSim = maxSimRecent;
      bestCandidate = draft;
      bestCovered = built.covered || [];
    }
  }

  // 兜底安全回复（理论上不会触发，但保底 100% 合规）
  const finalDraft = bestCandidate ||
    '谢谢您向小店反馈这次用餐感受，我们会请当班同事仔细核实您提到的情况。';

  const compliance = checkReplyCompliance(finalDraft, review);

  return {
    draft: finalDraft,
    tone,
    toneLabel: TONE_LABELS[tone],
    compliance,
    maxSimilarityToRecent: Number((bestCandidate ? bestRecentSim : 0).toFixed(3)),
    clicheFree: !BANNED_CLICHES.some((c) => finalDraft.includes(c)),
    coveredIssues: bestCandidate ? bestCovered : [],
    usedFallback: !bestCandidate
  };
}
