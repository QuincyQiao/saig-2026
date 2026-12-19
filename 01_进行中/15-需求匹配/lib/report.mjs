// 压测报告导出：JSON（完整可复核）/ CSV（Excel 直开，UTF-8 BOM，防公式注入）
import { MAX_CANDIDATES_PER_ROUND, WEIGHT_LABELS } from './domain.mjs';

// 单元格以 = + - @ 制表符开头时前置单引号，防止 CSV 公式注入
export function csvCell(v) {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const HEAD = ['序号', '求助原文', '结果', '成交轮次', '已用轮次', '每轮人数', '每轮≤3核验', '类别', '地点', '时段', '虚拟积分', '接单豚豚', '共询问', '防骚扰跳过', '较群发省下', '拦截原因'];

export function reportToCsv(rep) {
  const rows = [HEAD];
  for (const r of rep.results) {
    if (r.blocked) {
      rows.push([r.index, r.text, '红线拦截', '', '', '', '', '', '', '', '', '', 0, '', '', (r.violations || []).map((v) => v.label).join('；') || r.error]);
      continue;
    }
    rows.push([
      r.index, r.text, r.matched ? '成交' : '未成交', r.round ?? '', r.rounds, r.roundSizes.join('/'),
      r.roundSizes.every((n) => n <= MAX_CANDIDATES_PER_ROUND) ? '通过' : '违规', r.category, r.building, r.window,
      r.points, r.helper ?? '', r.asked, r.protected, r.saved, ''
    ]);
  }
  rows.push([]);
  const c = rep.checks;
  rows.push(['汇总', `报告 ${rep.id}`, `生成于 ${rep.generatedAt}`]);
  rows.push(['有效/拦截', `${rep.valid}/${rep.blocked}`]);
  rows.push(['平均成交轮次', rep.valid ? rep.avgRounds : '—', !rep.valid ? '没有有效求助' : c.avgRoundsLe3 ? '≤3 通过' : '>3 未通过']);
  if(rep.valid>rep.matched) rows.push(['未成交求助',rep.valid-rep.matched,'未接单按实际询问轮数加 1 计入平均']);
  rows.push(['≤3轮命中率', `${rep.hitRate}%`]);
  rows.push(['单轮最多人数', rep.maxPerRound, c.allRoundsLe3 ? '每轮≤3 通过' : '违规']);
  rows.push(['同一求助重复询问', c.noRepeatAsk ? '0 次' : '存在', c.noRepeatAsk ? '通过' : '违规']);
  rows.push(['总防骚扰率', `${rep.antiSpamPct}%`, `群发需${rep.broadcastWould}次，实际${rep.asked}次`]);
  rows.push(['权重', Object.entries(rep.weights).map(([k, v]) => `${WEIGHT_LABELS[k]} ${Math.round(v * 1000) / 10}%`).join(' ')]);
  return '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function exportReport(rep, format = 'json') {
  const fmt = String(format).toLowerCase() === 'csv' ? 'csv' : 'json';
  const filename = `stress-report-${rep.id}.${fmt}`;
  if (fmt === 'csv') return { filename, contentType: 'text/csv; charset=utf-8', body: reportToCsv(rep) };
  return { filename, contentType: 'application/json; charset=utf-8', body: JSON.stringify(rep, null, 2) };
}
