import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateActivityPlan,
  renderPlanMarkdown,
  renderPlanHtml,
  generateOnePageSummary
} from '../src/generator.mjs';
import { generateQrMatrix, renderQrSvg } from '../src/qrcode.mjs';
import { renderPosterSvg, POSTER_STYLES } from '../src/poster.mjs';

test('输入江岸区自定义文化主题可生成完整可执行策划案与双格式导出', () => {
  const plan = generateActivityPlan({
    title: '古德寺冬日建筑水彩写生沙龙',
    dateText: '2027年01月09日（周六）14:00 - 16:30',
    location: '江岸区工农兵路古德寺外广场',
    capacity: 20,
    host: '江岸区墨以文化',
    customNotes: '零基础水彩友好'
  });

  assert.ok(plan.positioning.coreValue.includes('古德寺冬日建筑水彩写生沙龙'));
  assert.ok(plan.timeline.length >= 6, '应包含前7天到活动当天再到复盘的完整时间轴');
  assert.ok(plan.timeline.some((t) => t.stage.includes('T-7')));
  assert.ok(plan.timeline.some((t) => t.stage.includes('复盘')));
  assert.ok(plan.materials.length >= 4, '应包含可执行物料清单');
  assert.ok(plan.routeAndRoles.length >= 3, '应包含现场动线与分工');
  assert.ok(plan.risks.length >= 3, '应包含风险预案');
  assert.ok(plan.copywriting.xiaohongshu.body.includes('仅用于本次活动'));
  assert.ok(plan.copywriting.moments.body.includes('古德寺冬日建筑水彩写生沙龙'));

  const mockActivity = {
    id: 'act-gude-test',
    title: '古德寺冬日建筑水彩写生沙龙',
    subtitle: plan.subtitle,
    dateText: '2027年01月09日（周六）14:00 - 16:30',
    location: '江岸区工农兵路古德寺外广场',
    capacity: 20,
    host: '江岸区墨以文化',
    plan
  };

  const md = renderPlanMarkdown(mockActivity);
  assert.ok(md.includes('# 古德寺冬日建筑水彩写生沙龙 · 执行策划案'));
  assert.ok(md.includes('## 三、物料清单'));
  assert.ok(md.includes('## 五、风险预案'));

  const html = renderPlanHtml(mockActivity);
  assert.ok(html.includes('<!DOCTYPE html>'));
  assert.ok(html.includes('古德寺冬日建筑水彩写生沙龙'));
  assert.ok(!html.includes('http://cdn') && !html.includes('https://cdn'), '导出HTML严禁外部CDN');
});

test('纯本地 QR Code 生成器符合标准矩阵结构并输出合法矢量 SVG', () => {
  const url = 'http://localhost:8824/register/act-lihuangpi-photo';
  const qr = generateQrMatrix(url);

  assert.equal(qr.size, 17 + qr.version * 4);
  assert.equal(qr.modules.length, qr.size);
  // 验证左上角 7x7 Finder Pattern 外框与中心 3x3 实心块
  assert.equal(qr.modules[0][0], true);
  assert.equal(qr.modules[0][6], true);
  assert.equal(qr.modules[1][1], false);
  assert.equal(qr.modules[3][3], true);
  // 验证右上角与左下角 Finder Pattern 中心
  assert.equal(qr.modules[3][qr.size - 4], true);
  assert.equal(qr.modules[qr.size - 4][3], true);

  const svg = renderQrSvg(url, { sizePx: 180 });
  assert.ok(svg.startsWith('<svg '));
  assert.ok(svg.includes('<path d="M'));
  assert.ok(svg.endsWith('</svg>'));
});

test('3种文化海报版式均输出原生高清 SVG、含真二维码及合规标识', () => {
  const plan = generateActivityPlan({
    title: '黎黄陂路老里份建筑摄影沙龙',
    dateText: '2026年12月26日（周六）14:30 - 17:00',
    location: '江岸区黎黄陂路巴公房子广场',
    capacity: 24
  });
  const activity = {
    id: 'act-lihuangpi-photo',
    title: '黎黄陂路老里份建筑摄影沙龙',
    subtitle: '红砖拱窗下的百年汉口光影漫步',
    dateText: '2026年12月26日（周六）14:30 - 17:00',
    location: '江岸区黎黄陂路巴公房子广场',
    capacity: 24,
    host: '江岸区墨以文化',
    plan
  };

  assert.equal(POSTER_STYLES.length, 3);
  for (const styleDef of POSTER_STYLES) {
    const svg = renderPosterSvg(activity, { style: styleDef.id, baseUrl: 'http://localhost:8824' });
    assert.ok(svg.includes('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 750 1050"'), `${styleDef.id} 应输出 750x1050 SVG`);
    assert.ok(svg.includes('黎黄陂路老里份'), `${styleDef.id} 应包含活动标题`);
    assert.ok(svg.includes('仅限本活动'), `${styleDef.id} 应带显式仅限本活动标识`);
    assert.ok(svg.includes('AI辅助排版标识'), `${styleDef.id} 应带合成/AI辅助标识角标`);
    assert.ok(svg.includes('shape-rendering="crispEdges"'), `${styleDef.id} 应内嵌纯本地二维码矢量矩阵`);
    assert.ok(!svg.includes('<image '), `${styleDef.id} 应纯矢量无外部图片外链`);
  }
});

test('一页活动复盘小结精准计算到场率、签到分布与合规归档声明', () => {
  const activity = {
    id: 'act-summary-demo',
    title: '汉口江滩非遗手作市集',
    host: '江岸区墨以文化',
    dateText: '2026年12月27日（周日）10:00 - 16:30',
    location: '江岸区汉口江滩三阳广场',
    capacity: 10
  };
  const registrations = [
    { id: 'r1', checkedIn: true, checkInType: 'ontime', consentCurrentActivityOnly: true },
    { id: 'r2', checkedIn: true, checkInType: 'ontime', consentCurrentActivityOnly: true },
    { id: 'r3', checkedIn: true, checkInType: 'late', consentCurrentActivityOnly: true },
    { id: 'r4', checkedIn: false, checkInType: null, consentCurrentActivityOnly: true }
  ];
  const reminders = [{ id: 'rem-1', recipientCount: 4 }];

  const summary = generateOnePageSummary(activity, registrations, reminders, '大漆团扇人气最高。');
  assert.equal(summary.metrics.registeredCount, 4);
  assert.equal(summary.metrics.fillRate, 40);
  assert.equal(summary.metrics.checkedInCount, 3);
  assert.equal(summary.metrics.attendanceRate, 75);
  assert.equal(summary.metrics.onTimeCount, 2);
  assert.equal(summary.metrics.lateCount, 1);
  assert.equal(summary.metrics.absentCount, 1);
  assert.ok(summary.markdown.includes('75%'));
  assert.ok(summary.html.includes('大漆团扇人气最高'));
  assert.ok(summary.complianceStatement.includes('仅用于本次活动'));
});
