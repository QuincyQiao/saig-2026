/* 企业 AI 转型快速诊断 · 报告渲染（应用内预览与独立 HTML 下载共用同一份渲染） */
(function (root) {
  'use strict';
  var E = (typeof module === 'object' && module.exports && typeof require === 'function') ? require('./engine.js') : root.DiagEngine;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var Paper=typeof module==='object'&&module.exports?require('./dossier.js'):root.ZxPaper;
  var Metrics=typeof module==='object'&&module.exports?require('./metrics.js'):root.ZxMetrics;
  var money = E.money, wan = E.wan, wanRange = E.wanRange, rangeStr = E.rangeStr;
  function mr(lo, hi) { return E.moneyRange(lo, hi); }

  /* ---------- 自绘图标（线性 SVG） ---------- */
  var P = {
    logo: '<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M8 15.5V9.5l4 3 4-3v6"/><circle cx="17.5" cy="6.5" r="1.4" fill="currentColor" stroke="none"/>',
    check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
    shield: '<path d="M12 3l7 3v5.5c0 4.3-3 7.7-7 9.5-4-1.8-7-5.2-7-9.5V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
    input: '<path d="M4 12h11"/><path d="M11 8l4 4-4 4"/><path d="M15 4h4a1 1 0 011 1v14a1 1 0 01-1 1h-4"/>',
    output: '<path d="M9 4H5a1 1 0 00-1 1v14a1 1 0 001 1h4"/><path d="M9 12h11"/><path d="M16 8l4 4-4 4"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    coin: '<ellipse cx="12" cy="7" rx="7" ry="3"/><path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7"/><path d="M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4.5"/><circle cx="12" cy="17.3" r=".6" fill="currentColor"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    rule: '<path d="M6 4h9l3 3v13H6z"/><path d="M9 10h6M9 13.5h6M9 17h3.5"/>',
    print: '<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="7" rx="1.5"/><path d="M7 14h10v6H7z"/>',
    flag: '<path d="M6 21V4"/><path d="M6 4h11l-2 4 2 4H6"/>'
  };
  function icon(name, cls) {
    return '<svg class="ic ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[name] || '') + '</svg>';
  }

  var CSS = [
    '.rpt{--navy:#12384B;--navy2:#184E68;--navy3:#5D8194;--navy-soft:#E8F0F3;--orange:#B86B11;--orange-soft:#F8EEDF;--ink:#1B2733;--muted:#4A5A6A;--line:#DDE3EA;--bg:#F7F8FA;--ok:#137A63;--ok-soft:#E4F2ED;--warn:#8F520C;',
    'color:var(--ink);font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC","Source Han Sans SC",system-ui,sans-serif;font-size:14px;line-height:1.7;-webkit-print-color-adjust:exact;print-color-adjust:exact;font-variant-numeric:tabular-nums}',
    '.rpt *{box-sizing:border-box}',
    '.rpt .ic{width:16px;height:16px;flex:none;vertical-align:-3px}',
    '.rpt h2,.rpt h3,.rpt h4{margin:0;color:var(--navy);line-height:1.35}',
    '.rpt p{margin:0}',
    '.rpt ul{margin:0;padding:0;list-style:none}',
    '.rpt .page{max-width:920px;margin:0 auto;background:#fff}',
    /* cover */
    '.rpt .cover{background:var(--navy);color:#fff;padding:36px 44px 30px;position:relative;overflow:hidden}',
    '.rpt .cover:after{content:"";position:absolute;right:-60px;top:-60px;width:240px;height:240px;border-radius:50%;border:1px solid rgba(255,255,255,.16);box-shadow:0 0 0 26px rgba(255,255,255,.035),0 0 0 27px rgba(255,255,255,.1)}',
    '.rpt .brand{display:flex;align-items:center;gap:8px;font-size:13px;letter-spacing:.08em;color:#C6D6DE}',
    '.rpt .brand .ic{width:20px;height:20px;color:#8CCFC0}',
    '.rpt .cover h1{font-size:15px;font-weight:500;color:#C6D6DE;margin:26px 0 6px;letter-spacing:.04em}',
    '.rpt .cover .cname{font-size:30px;font-weight:700;letter-spacing:.02em;margin:0;color:#fff;line-height:1.3}',
    '.rpt .cover .meta{display:flex;flex-wrap:wrap;gap:6px 22px;margin-top:16px;font-size:13px;color:#C6D6DE}',
    '.rpt .cover .meta b{color:#fff;font-weight:600;margin-left:6px}',
    '.rpt .tag-sample{display:inline-block;margin-left:10px;padding:2px 8px;border:1px solid rgba(255,255,255,.4);border-radius:4px;font-size:12px;vertical-align:6px;font-weight:500}',
    /* sections */
    '.rpt .sec{padding:30px 44px;border-top:1px solid var(--line)}',
    '.rpt .sec-h{display:flex;align-items:baseline;gap:12px;margin-bottom:18px}',
    '.rpt .sec-h .no{font-size:13px;font-weight:700;color:var(--navy2);letter-spacing:.06em;font-variant-numeric:tabular-nums}',
    '.rpt .sec-h h2{font-size:20px;font-weight:700}',
    '.rpt .sec-h .sub{margin-left:auto;font-size:12.5px;color:var(--muted)}',
    /* kpis */
    '.rpt .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:18px}',
    '.rpt .kpi{border:1px solid var(--line);border-radius:10px;padding:14px 16px;background:#fff}',
    '.rpt .kpi .k{font-size:12.5px;color:var(--muted)}',
    '.rpt .kpi .v{font-size:22px;font-weight:700;color:var(--navy);margin-top:4px;line-height:1.25}',
    '.rpt .kpi .v small{font-size:13px;font-weight:500;color:var(--muted);margin-left:4px}',
    '.rpt .kpi .s{font-size:12.5px;color:var(--muted);margin-top:4px}',
    '.rpt .kpi.hl{background:var(--navy);border-color:var(--navy)}',
    '.rpt .kpi.hl .k,.rpt .kpi.hl .s{color:#C6D6DE}.rpt .kpi.hl .v{color:#fff}',
    '.rpt .pill{display:inline-flex;align-items:center;gap:4px;padding:1px 8px;border-radius:999px;font-size:12px;font-weight:600;line-height:20px;white-space:nowrap}',
    '.rpt .pill.ok{background:var(--ok-soft);color:var(--ok)}.rpt .pill.warn{background:var(--orange-soft);color:var(--warn)}.rpt .pill.navy{background:var(--navy-soft);color:var(--navy2)}.rpt .pill.gray{background:#EEF1F4;color:var(--muted)}',
    '.rpt .lead{font-size:15px;line-height:1.8;padding:14px 18px;background:var(--bg);border-left:3px solid var(--navy2);border-radius:0 8px 8px 0}',
    '.rpt .minis{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:16px}',
    '.rpt .mini{border:1px solid var(--line);border-radius:10px;padding:14px 16px}',
    '.rpt .mini .n{display:inline-flex;width:22px;height:22px;border-radius:50%;background:var(--navy2);color:#fff;font-size:12px;font-weight:700;align-items:center;justify-content:center;margin-right:8px}',
    '.rpt .mini h4{font-size:14.5px;display:flex;align-items:center}',
    '.rpt .mini p{font-size:13px;color:var(--muted);margin-top:6px;line-height:1.6}',
    '.rpt .mini .f{display:flex;justify-content:space-between;margin-top:10px;font-size:12.5px;color:var(--navy2);font-weight:600}',
    /* readiness */
    '.rpt .rd{display:grid;grid-template-columns:300px 1fr;gap:28px;align-items:start}',
    '.rpt .score{display:flex;align-items:center;gap:16px;margin-bottom:16px}',
    '.rpt .ring{width:84px;height:84px;flex:none}',
    '.rpt .score .st{font-size:20px;font-weight:700;color:var(--navy)}',
    '.rpt .score .sd{font-size:12.5px;color:var(--muted);line-height:1.6;margin-top:2px}',
    '.rpt .bars .b{margin-bottom:10px}',
    '.rpt .bars .bl{display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px}',
    '.rpt .bars .bl b{color:var(--navy);font-weight:700}',
    '.rpt .bars .bt{height:8px;background:var(--navy-soft);border-radius:4px;overflow:hidden}',
    '.rpt .bars .bf{height:100%;background:var(--navy2);border-radius:4px}',
    '.rpt .bars .bf.low{background:var(--orange)}',
    '.rpt .finds li{display:grid;grid-template-columns:96px 1fr;gap:10px;padding:9px 0;border-bottom:1px dashed var(--line);font-size:13.5px}',
    '.rpt .finds li:last-child{border-bottom:0}',
    '.rpt .finds b{color:var(--navy);font-weight:600}',
    '.rpt .chips{display:flex;flex-wrap:wrap;gap:6px}',
    '.rpt .chip{padding:3px 10px;border-radius:6px;background:var(--navy-soft);color:var(--navy2);font-size:12.5px}',
    '.rpt .chip.o{background:var(--orange-soft);color:var(--warn)}',
    '.rpt .ans{display:grid;grid-template-columns:repeat(2,1fr);gap:0 28px;margin-top:18px;font-size:13px}',
    '.rpt .ans div{display:grid;grid-template-columns:72px 1fr;gap:8px;padding:6px 0;border-bottom:1px solid var(--line)}',
    '.rpt .ans span{color:var(--muted)}',
    '.rpt .subh{font-size:13px;font-weight:700;color:var(--navy);margin:20px 0 10px;display:flex;align-items:center;gap:6px}',
    /* agent */
    '.rpt .agent{border:1px solid var(--line);border-radius:12px;margin-bottom:22px;overflow:hidden;break-inside:auto}',
    '.rpt .ag-h{display:flex;gap:16px;align-items:flex-start;padding:18px 20px;background:var(--bg);border-bottom:1px solid var(--line)}',
    '.rpt .ag-n{width:34px;height:34px;border-radius:9px;background:var(--navy2);color:#fff;font-weight:700;font-size:16px;display:flex;align-items:center;justify-content:center;flex:none}',
    '.rpt .ag-t{flex:1;min-width:0}',
    '.rpt .ag-t h3{font-size:18px;font-weight:700;display:flex;flex-wrap:wrap;align-items:center;gap:8px}',
    '.rpt .ag-t p{font-size:13.5px;color:var(--muted);margin-top:4px}',
    '.rpt .ag-k{text-align:right;flex:none}',
    '.rpt .ag-k .v{font-size:18px;font-weight:700;color:var(--navy)}',
    '.rpt .ag-k .s{font-size:12px;color:var(--muted)}',
    '.rpt .ag-b{padding:6px 20px 20px}',
    '.rpt .why{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:14px;font-size:12.5px}',
    '.rpt .why .lab{color:var(--muted);margin-right:2px}',
    '.rpt .why .r{padding:2px 8px;border-radius:6px;background:#fff;border:1px solid var(--line)}',
    '.rpt .why .r i{font-style:normal;color:var(--muted);margin-right:4px;font-size:11.5px}',
    '.rpt .why .r.neg{color:var(--warn)}',
    '.rpt .io{display:grid;grid-template-columns:1fr 1fr;gap:16px}',
    '.rpt .io > div{border:1px solid var(--line);border-radius:10px;padding:12px 14px}',
    '.rpt .io h4,.rpt .blk h4{font-size:13.5px;display:flex;align-items:center;gap:6px;margin-bottom:8px}',
    '.rpt .io h4 .ic,.rpt .blk h4 .ic{color:var(--navy2)}',
    '.rpt .dot li{position:relative;padding-left:14px;font-size:13.5px;margin:4px 0}',
    '.rpt .dot li:before{content:"";position:absolute;left:2px;top:.72em;width:5px;height:5px;border-radius:50%;background:var(--navy3)}',
    '.rpt .flow{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:0;counter-reset:st;margin:4px 0 0}',
    '.rpt .flow li{position:relative;padding:12px 12px 12px 12px;border:1px solid var(--line);border-left:0;font-size:13px;line-height:1.55;background:#fff}',
    '.rpt .flow li:first-child{border-left:1px solid var(--line);border-radius:10px 0 0 10px}',
    '.rpt .flow li:last-child{border-radius:0 10px 10px 0}',
    '.rpt .flow .who{display:flex;align-items:center;gap:6px;margin-bottom:6px;font-size:11.5px;font-weight:700}',
    '.rpt .flow .who:before{counter-increment:st;content:counter(st);display:inline-flex;width:18px;height:18px;border-radius:50%;background:var(--navy);color:#fff;align-items:center;justify-content:center;font-size:11px}',
    '.rpt .who.ai{color:var(--orange)}.rpt .who.hm{color:var(--navy2)}.rpt .who.sy{color:var(--muted)}',
    '.rpt .flow li.ai{background:linear-gradient(180deg,var(--orange-soft),#fff 60%)}',
    '.rpt .grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:16px}',
    '.rpt .blk{border-top:2px solid var(--navy);padding-top:10px}',
    '.rpt .blk li{display:flex;gap:6px;font-size:13px;margin:6px 0;line-height:1.6}',
    '.rpt .blk li .ic{margin-top:3px;width:14px;height:14px;color:var(--navy3)}',
    '.rpt .blk.rv{border-top-color:var(--orange)}',
    '.rpt .note{margin-top:12px;font-size:12.5px;color:var(--warn);background:var(--orange-soft);padding:8px 12px;border-radius:8px}',
    /* tables */
    '.rpt .tw{overflow-x:auto;margin-top:8px}',
    '.rpt table{width:100%;border-collapse:collapse;font-size:13px}',
    '.rpt th{font-weight:600;color:var(--muted);text-align:left;padding:7px 8px;border-bottom:1.5px solid var(--navy);white-space:nowrap;font-size:12.5px}',
    '.rpt td{padding:7px 8px;border-bottom:1px solid var(--line);vertical-align:top}',
    '.rpt td.n,.rpt th.n{text-align:right;white-space:nowrap}',
    '.rpt tfoot td{font-weight:700;color:var(--navy);border-bottom:0;border-top:1.5px solid var(--navy)}',
    '.rpt .rid{display:inline-block;font-size:10.5px;color:var(--warn);background:var(--orange-soft);border-radius:3px;padding:0 4px;margin-left:6px;line-height:16px;vertical-align:1px}',
    '.rpt .ed{display:inline-block;font-size:10.5px;color:#fff;background:var(--navy3);border-radius:3px;padding:0 4px;margin-left:6px;line-height:16px}',
    '.rpt .muted{color:var(--muted)}',
    '.rpt .formula{font-size:12px;color:var(--muted);margin-top:8px;line-height:1.6}',
    '.rpt .price-h{display:flex;justify-content:space-between;align-items:baseline;margin-top:18px}',
    '.rpt .price-h h4{font-size:13.5px;display:flex;gap:6px;align-items:center}',
    '.rpt .price-h h4 .ic{color:var(--navy2)}',
    '.rpt input.num{width:52px;padding:3px 4px;border:1px solid #BCC8D1;border-radius:5px;font:inherit;font-size:13px;text-align:right;background:#fff;color:var(--ink)}',
    '.rpt input.num.w{width:72px}',
    '.rpt input.num:focus{outline:2px solid var(--navy2);outline-offset:0;border-color:var(--navy2)}',
    /* phases */
    '.rpt .phases{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px;margin-bottom:18px}',
    '.rpt .ph{border:1px solid var(--line);border-radius:10px;padding:14px 16px;position:relative}',
    '.rpt .ph.p1{border-color:var(--navy);box-shadow:inset 0 3px 0 var(--navy)}',
    '.rpt .ph .t{display:flex;justify-content:space-between;align-items:center;font-weight:700;color:var(--navy)}',
    '.rpt .ph ul{margin:8px 0}',
    '.rpt .ph li{font-size:13px;padding:3px 0}',
    '.rpt .ph .c{font-size:17px;font-weight:700;color:var(--navy)}',
    '.rpt .ph .w{font-size:12.5px;color:var(--muted)}',
    '.rpt .chart{width:100%;height:auto;display:block}',
    '.rpt .legend{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:12px;color:var(--muted);margin-top:8px}',
    '.rpt .legend i{display:inline-block;width:12px;height:8px;border-radius:2px;margin-right:5px;vertical-align:0}',
    '.rpt .callout{display:flex;gap:10px;padding:12px 14px;border-radius:10px;background:var(--orange-soft);color:#6B4209;font-size:13.5px;margin-top:14px}',
    '.rpt .callout .ic{color:var(--orange);margin-top:3px}',
    '.rpt .callout.ok{background:var(--ok-soft);color:#0E5444}.rpt .callout.ok .ic{color:var(--ok)}',
    /* rules */
    '.rpt .rules li{display:grid;grid-template-columns:52px 1fr;gap:10px;padding:10px 0;border-bottom:1px solid var(--line)}',
    '.rpt .rules .id{font-weight:700;color:var(--navy2);font-size:13px;font-variant-numeric:tabular-nums}',
    '.rpt .rules b{color:var(--navy);font-size:13.5px}',
    '.rpt .rules p{font-size:12.5px;color:var(--muted);margin-top:2px}',
    '.rpt .rules .dt{font-size:12.5px;margin-top:4px;color:var(--ink)}',
    '.rpt .rules .dt div{padding-left:12px;position:relative}',
    '.rpt .rules .dt div:before{content:"";position:absolute;left:2px;top:.75em;width:5px;height:1.5px;background:var(--orange)}',
    '.rpt .bound li{display:flex;gap:8px;font-size:13.5px;margin:7px 0}',
    '.rpt .bound .ic{color:var(--navy2);margin-top:3px}',
    '.rpt .foot{padding:18px 44px 26px;font-size:12px;color:var(--muted);display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;border-top:1px solid var(--line)}',
    '.rpt .two{display:grid;grid-template-columns:1fr 1fr;gap:24px}',
    /* responsive */
    '@media (max-width:720px){',
    '.rpt .cover{padding:26px 20px 22px}.rpt .cover .cname{font-size:23px}.rpt .sec{padding:24px 18px}.rpt .foot{padding:16px 18px}',
    '.rpt .kpis{grid-template-columns:1fr 1fr}.rpt .minis,.rpt .grid3,.rpt .io,.rpt .rd,.rpt .ans,.rpt .two{grid-template-columns:1fr}',
    '.rpt .flow{grid-auto-flow:row}.rpt .flow li{border-left:1px solid var(--line);border-top:0}.rpt .flow li:first-child{border-top:1px solid var(--line);border-radius:10px 10px 0 0}.rpt .flow li:last-child{border-radius:0 0 10px 10px}',
    '.rpt .ag-h{flex-wrap:wrap}.rpt .ag-k{text-align:left;width:100%;padding-left:50px}.rpt .sec-h{flex-wrap:wrap}.rpt .sec-h .sub{margin-left:0;width:100%}',
    '.rpt .chart-wrap{overflow-x:auto}.rpt .chart-wrap .chart{min-width:620px}',
    '}',
    '@media print{',
    '.rpt{font-size:12.5px}.rpt .page{max-width:none}.rpt .sec{padding:20px 28px}.rpt .cover{padding:26px 28px}',
    '.rpt .agent,.rpt .ph,.rpt .kpi,.rpt .mini,.rpt tr,.rpt .rules li{break-inside:avoid}',
    '.rpt .sec-agents .agent{break-before:page}.rpt .sec-agents .agent:first-of-type{break-before:auto}',
    '.rpt .noprint{display:none!important}',
    '}'
  ].join('\n');

  /* ---------- 小部件 ---------- */
  function ring(score) {
    var r = 34, c = 2 * Math.PI * r, off = c * (1 - score / 100);
    return '<svg class="ring" viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="' + r + '" fill="none" stroke="#E8F0F3" stroke-width="8"/>' +
      '<circle cx="42" cy="42" r="' + r + '" fill="none" stroke="#184E68" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + off.toFixed(2) + '" transform="rotate(-90 42 42)"/>' +
      '<text x="42" y="47" text-anchor="middle" font-size="20" font-weight="700" fill="#12384B" font-family="inherit">' + score + '</text></svg>';
  }

  function list(items, cls) {
    return '<ul class="' + (cls || 'dot') + '">' + items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
  }
  function iconList(items, ic) {
    return '<ul>' + items.map(function (x) { return '<li>' + icon(ic) + '<span>' + esc(x) + '</span></li>'; }).join('') + '</ul>';
  }

  function numInput(val, attrs, wide) {
    return '<input class="num' + (wide ? ' w' : '') + '" type="number" min="0" step="' + (wide ? '1' : '0.5') + '" value="' + esc(val) + '" ' + attrs + '>';
  }

  /* ---------- 甘特图 ---------- */
  function gantt(r) {
    var bars = r.plan.bars;
    var total = Math.max(r.plan.totalWeeks, r.timeline.weeks) + 2;
    var left = 230, W = 860, rowH = 34, top = 30;
    var H = top + bars.length * rowH + 30;
    var sx = (W - left - 16) / total;
    var o = ['<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="实施排期甘特图" font-family="inherit">'];
    var step = total > 30 ? 4 : 2;
    for (var w = 0; w <= total; w += step) {
      var x = left + w * sx;
      o.push('<line x1="' + x.toFixed(1) + '" y1="' + (top - 6) + '" x2="' + x.toFixed(1) + '" y2="' + (H - 24) + '" stroke="#E6EBEF" stroke-width="1"/>');
      o.push('<text x="' + x.toFixed(1) + '" y="' + (top - 12) + '" font-size="11" fill="#4A5A6A" text-anchor="middle">' + (w === 0 ? '第 0 周' : w) + '</text>');
    }
    var lastPhase = 0;
    bars.forEach(function (b, i) {
      var y = top + i * rowH;
      if (b.phase !== lastPhase) {
        if (i > 0) o.push('<line x1="0" y1="' + (y - 2) + '" x2="' + W + '" y2="' + (y - 2) + '" stroke="#DDE3EA" stroke-dasharray="3 3"/>');
        lastPhase = b.phase;
      }
      var label = b.label.length > 15 ? b.label.slice(0, 15) + '…' : b.label;
      o.push('<text x="0" y="' + (y + 20) + '" font-size="12" fill="#B86B11" font-weight="700">' + b.phase + '期</text>');
      o.push('<text x="30" y="' + (y + 20) + '" font-size="12.5" fill="#1B2733">' + esc(label) + '</text>');
      var x0 = left + b.start * sx;
      o.push('<rect x="' + x0.toFixed(1) + '" y="' + (y + 8) + '" width="' + (b.lo * sx).toFixed(1) + '" height="16" rx="3" fill="#184E68"/>');
      if (b.hi > b.lo) o.push('<rect x="' + (x0 + b.lo * sx).toFixed(1) + '" y="' + (y + 8) + '" width="' + ((b.hi - b.lo) * sx).toFixed(1) + '" height="16" rx="3" fill="#9DB7C4"/>');
      o.push('<rect x="' + (x0 + b.hi * sx + 1).toFixed(1) + '" y="' + (y + 8) + '" width="' + (b.pilot * sx - 1).toFixed(1) + '" height="16" rx="3" fill="#B86B11" opacity=".85"/>');
    });
    var tx = left + r.timeline.weeks * sx;
    o.push('<line x1="' + tx.toFixed(1) + '" y1="' + (top - 4) + '" x2="' + tx.toFixed(1) + '" y2="' + (H - 22) + '" stroke="#B86B11" stroke-width="1.5" stroke-dasharray="5 4"/>');
    o.push('<text x="' + Math.min(tx, W - 70).toFixed(1) + '" y="' + (H - 8) + '" font-size="11.5" fill="#8F520C" text-anchor="middle">期望首期上线：' + r.timeline.weeks + ' 周</text>');
    o.push('</svg>');
    return '<div class="chart-wrap">' + o.join('') + '</div><div class="legend"><span><i style="background:#184E68"></i>建设周数下限</span><span><i style="background:#9DB7C4"></i>可能延长至上限</span><span><i style="background:#B86B11"></i>试运行</span><span><i style="background:none;border-top:2px dashed #B86B11;height:0;width:14px"></i>期望上线时间</span></div>';
  }

  /* ---------- 分期投入 vs 预算 ---------- */
  function phaseChart(r) {
    var ph = r.plan.phases;
    var maxV = Math.max(r.budget.max, ph.reduce(function (m, p) { return Math.max(m, p.hi); }, 0)) * 1.08;
    var W = 860, left = 90, rowH = 36, top = 14, H = top + ph.length * rowH + 30;
    var sx = (W - left - 20) / maxV;
    var o = ['<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="各期投入区间与预算对比" font-family="inherit">'];
    ph.forEach(function (p, i) {
      var y = top + i * rowH;
      o.push('<text x="0" y="' + (y + 19) + '" font-size="12.5" fill="#12384B" font-weight="700">第 ' + p.no + ' 期</text>');
      o.push('<rect x="' + left + '" y="' + (y + 8) + '" width="' + (W - left - 20) + '" height="16" rx="3" fill="#F7F8FA"/>');
      o.push('<rect x="' + (left + p.lo * sx).toFixed(1) + '" y="' + (y + 8) + '" width="' + Math.max(2, (p.hi - p.lo) * sx).toFixed(1) + '" height="16" rx="3" fill="' + (p.hiOver ? '#B86B11' : '#184E68') + '" opacity=".9"/>');
      var mid = (p.lo + p.hi) / 2;
      o.push('<line x1="' + (left + mid * sx).toFixed(1) + '" y1="' + (y + 5) + '" x2="' + (left + mid * sx).toFixed(1) + '" y2="' + (y + 27) + '" stroke="#1B2733" stroke-width="1.5"/>');
      var lab = wanRange(p.lo, p.hi);
      var lx = left + p.hi * sx + 8;
      var anchor = 'start';
      if (lx > W - 110) { lx = left + p.lo * sx - 8; anchor = 'end'; }
      o.push('<text x="' + lx.toFixed(1) + '" y="' + (y + 21) + '" font-size="11.5" fill="#1B2733" text-anchor="' + anchor + '">' + lab + '</text>');
    });
    var bx = left + r.budget.max * sx;
    o.push('<line x1="' + bx.toFixed(1) + '" y1="4" x2="' + bx.toFixed(1) + '" y2="' + (H - 20) + '" stroke="#137A63" stroke-width="2"/>');
    o.push('<text x="' + Math.min(bx, W - 60).toFixed(1) + '" y="' + (H - 6) + '" font-size="11.5" fill="#137A63" text-anchor="middle">年度预算参照 ' + wan(r.budget.max) + ' 万</text>');
    o.push('</svg>');
    return '<div class="chart-wrap">' + o.join('') + '</div><div class="legend"><span><i style="background:#184E68"></i>首年投入区间（预算内）</span><span><i style="background:#B86B11"></i>上限超出预算</span><span><i style="background:#1B2733;width:2px"></i>区间中值</span><span><i style="background:#137A63;width:3px"></i>预算上限</span></div>';
  }

  /* ---------- 投入构成条 ---------- */
  function compositionBar(r) {
    var colors = ['#12384B', '#184E68', '#5D8194'];
    var segs = r.agents.map(function (ag, i) { return { label: ag.name + '（建设）', v: (ag.cost.buildLo + ag.cost.buildHi) / 2, c: colors[i] }; });
    var t = r.totals;
    if (r.common.buildHi > 0) segs.push({ label: '共通项', v: (r.common.buildLo + r.common.buildHi) / 2, c: '#9DB7C4' });
    segs.push({ label: '风险预留', v: (t.contLo + t.contHi) / 2, c: '#CCD6DD' });
    segs.push({ label: '首年运行', v: (t.opsLo + t.opsHi) / 2, c: '#B86B11' });
    var sum = segs.reduce(function (s, x) { return s + x.v; }, 0) || 1;
    var W = 860, x = 0;
    var o = ['<svg class="chart" viewBox="0 0 ' + W + ' 26" role="img" aria-label="首年投入构成（按区间中值）">'];
    segs.forEach(function (sg) {
      var w = sg.v / sum * W;
      o.push('<rect x="' + x.toFixed(1) + '" y="0" width="' + Math.max(0, w - 2).toFixed(1) + '" height="26" rx="3" fill="' + sg.c + '"/>');
      if (w > 60) o.push('<text x="' + (x + w / 2).toFixed(1) + '" y="17.5" font-size="12" fill="#fff" text-anchor="middle" font-family="inherit">' + Math.round(sg.v / sum * 100) + '%</text>');
      x += w;
    });
    o.push('</svg>');
    return '<div>' + o.join('') + '</div><div class="legend">' + segs.map(function (sg) { return '<span><i style="background:' + sg.c + '"></i>' + esc(sg.label) + ' ' + wan(sg.v) + ' 万</span>'; }).join('') + '</div>';
  }

  /* ---------- 各节 ---------- */
  function fmtElapsed(r) {
    if (r.meta.sample) return '样例一键载入';
    if (r.meta.elapsedSec == null) return '—';
    var s = Math.round(r.meta.elapsedSec);
    return Math.floor(s / 60) + ' 分 ' + (s % 60) + ' 秒';
  }

  function cover(r) {
    return '<header class="cover">' +
      '<div class="brand">' + icon('logo') + '<span>知序 · 企业 AI 转型快速诊断</span></div>' +
      '<h1>企业 AI 转型快速诊断报告</h1>' +
      '<p class="cname">' + esc(r.company.name) + (r.meta.sample ? '<span class="tag-sample">虚构样例企业</span>' : '') + '</p>' +
      '<div class="meta"><span>行业<b>' + esc(r.company.industryLabel) + '</b></span><span>规模<b>' + esc(r.company.sizeLabel) + '</b></span><span>诊断日期<b>' + esc(r.meta.date) + '</b></span><span>编号<b>' + esc(r.meta.id) + '</b></span><span>诊断用时<b>' + esc(fmtElapsed(r)) + '</b></span></div>' +
      '</header>';
  }

  function summarySec(r) {
    var t = r.totals;
    var ph = r.plan.phases;
    var budgetPill = r.budget.phased ? '<span class="pill warn">分 ' + ph.length + ' 期</span>' : (ph[0] && ph[0].hiOver ? '<span class="pill warn">上限超预算</span>' : '<span class="pill ok">预算内</span>');
    var p1 = ph[0];
    if (p1.hiOver) budgetPill = '<span class="pill warn">上限超预算</span>';
    const caution=p1.hiOver?'<div class="callout">'+icon('alert')+'<div>首期上限 '+money(p1.hi)+'，高于预算 '+money(r.budget.max)+'。先做脱敏样本验证，缩小范围并取得书面报价后再决定是否立项。</div></div>':'';
    var kp = [
      '<div class="kpi hl"><div class="k">AI 转型准备度</div><div class="v">' + r.readiness.overall + '<small style="color:#C6D6DE">/ 100</small></div><div class="s">' + esc(r.readiness.stage) + '</div></div>',
      '<div class="kpi"><div class="k">首个智能体试用</div><div class="v">' + r.timeline.firstLaunchLo + '–' + r.timeline.firstLaunchHi + '<small>周</small></div><div class="s">期望 ' + esc(r.timeline.label) + (r.timeline.tight ? ' <span class="pill warn">偏紧</span>' : ' <span class="pill ok">预计可达</span>') + '</div></div>',
      '<div class="kpi"><div class="k">完整方案首年投入</div><div class="v">' + wanRange(t.totalLo, t.totalHi).replace(' 万', '<small>万</small>') + '</div><div class="s">建设 ' + wanRange(t.buildLo + t.contLo, t.buildHi + t.contHi) + ' + 运行 ' + wanRange(t.opsLo, t.opsHi) + '</div></div>',
      '<div class="kpi"><div class="k">预算 ' + esc(r.budget.label) + '</div><div class="v">' + wanRange(p1.lo, p1.hi).replace(' 万', '<small>万</small>') + '</div><div class="s">首期投入 ' + budgetPill + '</div></div>'
    ].join('');
    var minis = r.agents.map(function (ag, i) {
      return '<div class="mini"><h4><span class="n">' + (i + 1) + '</span>' + esc(ag.name) + '</h4><p>' + esc(ag.oneLine) + '</p><div class="f"><span>建设 ' + wanRange(ag.cost.buildLo, ag.cost.buildHi) + '</span><span>' + ag.cost.weeks.lo + '–' + ag.cost.weeks.hi + ' 周 + 试运行</span></div></div>';
    }).join('');
    return '<section class="sec"><div class="sec-h"><span class="no">结论</span><h2>一页摘要</h2><span class="sub">金额为建设（含项目管理与风险预留）+ 首年运行的测算区间</span></div>' +
      '<div class="kpis">' + kp + '</div><p class="lead">' + esc(r.summary) + ' ' + esc(r.readiness.stageText) + '</p>'+caution+'<div class="minis">' + minis + '</div></section>';
  }

  function statusSec(r) {
    var rd = r.readiness;
    var bars = rd.dims.map(function (d) {
      return '<div class="b"><div class="bl"><span>' + esc(d.label) + '</span><b>' + d.score + '</b></div><div class="bt"><div class="bf' + (d.score < 40 ? ' low' : '') + '" style="width:' + d.score + '%"></div></div></div>';
    }).join('');
    var finds = rd.dims.map(function (d) { return '<li><b>' + esc(d.label) + '</b><span>' + esc(d.finding) + '</span></li>'; }).join('');
    var pains = r.pains.map(function (p, i) { return '<span class="chip' + (i === 0 ? ' o' : '') + '">' + (p.source === 'note' ? '描述识别 · ' : '第 ' + (i + 1) + ' 位 · ') + esc(p.label) + '</span>'; }).join('');
    var ans = r.answersView.map(function (kv) { return '<div><span>' + esc(kv[0]) + '</span><span style="color:var(--ink)">' + esc(kv[1]) + '</span></div>'; }).join('');
    return '<section class="sec"><div class="sec-h"><span class="no">01</span><h2>现状诊断</h2><span class="sub">五维准备度按本地规则评分（0–100）</span></div>' +
      '<div class="rd"><div><div class="score">' + ring(rd.overall) + '<div><div class="st">' + esc(rd.stage) + '</div><div class="sd">' + esc(rd.stageText) + '</div></div></div><div class="bars">' + bars + '</div></div>' +
      '<ul class="finds">' + finds + '</ul></div>' +
      '<div class="subh">' + icon('flag') + '业务痛点（按优先级）</div><div class="chips">' + pains + '</div>' +
      '<div class="subh">' + icon('rule') + '问诊记录</div><div class="ans">' + ans + '</div></section>';
  }

  function priceTable(ag, editable) {
    var rows = ag.cost.lines.map(function (l, i) {
      var days = (editable && !l.pm) ?
        numInput(l.lo, 'data-ov="task" data-agent="' + esc(ag.tplId) + '" data-i="' + i + '" data-k="0" aria-label="' + esc(l.name) + ' 人天下限"') + ' – ' + numInput(l.hi, 'data-ov="task" data-agent="' + esc(ag.tplId) + '" data-i="' + i + '" data-k="1" aria-label="' + esc(l.name) + ' 人天上限"') :
        rangeStr(l.lo, l.hi);
      return '<tr><td>' + esc(l.name) + (l.rule ? '<span class="rid">' + esc(l.rule) + '</span>' : '') + (l.edited ? '<span class="ed">已调整</span>' : '') + '</td><td>' + esc(l.roleLabel) + '</td><td class="n">' + days + '</td><td class="n">' + mr(l.rateLo, l.rateHi) + '</td><td class="n">' + mr(l.costLo, l.costHi) + '</td></tr>';
    }).join('');
    return '<div class="tw"><table><thead><tr><th>任务</th><th>角色</th><th class="n">人天</th><th class="n">单价（元 / 人天）</th><th class="n">小计（元）</th></tr></thead><tbody>' + rows +
      '</tbody><tfoot><tr><td colspan="2">建设小计（不含风险预留）</td><td class="n">' + rangeStr(ag.cost.daysLo, ag.cost.daysHi) + '</td><td></td><td class="n">' + mr(ag.cost.buildLo, ag.cost.buildHi) + '</td></tr></tfoot></table></div>';
  }

  function opsTable(ag, editable) {
    var u = ag.cost.usage;
    var rows = ag.cost.opsLines.map(function (l) {
      return '<tr><td>' + esc(l.name) + '</td><td class="muted">' + esc(l.formula) + '</td><td class="n">' + mr(l.lo, l.hi) + '</td></tr>';
    }).join('');
    var callsCell = editable ? numInput(u.calls, 'data-ov="calls" data-agent="' + esc(ag.tplId) + '" aria-label="月调用量"', true) + ' 次 / 月' : u.calls.toLocaleString('en-US') + ' 次 / 月';
    return '<div class="tw"><table><thead><tr><th>运行费项目</th><th>计算</th><th class="n">月费（元）</th></tr></thead><tbody>' + rows +
      '</tbody><tfoot><tr><td>首年运行（× 12 个月）</td><td></td><td class="n">' + mr(ag.cost.yearLo, ag.cost.yearHi) + '</td></tr></tfoot></table></div>' +
      '<p class="formula">月调用量：' + callsCell + (u.edited ? '（已手动调整）' : '（= 基准 ' + u.base.toLocaleString('en-US') + ' 次 × 规模系数 ' + u.factor + '，规则 R16）') + '；工期：建设人天 ' + rangeStr(ag.cost.daysLo, ag.cost.daysHi) + '，下限 ÷ 8、上限 ÷ 6，得 ' + ag.cost.weeks.lo + '–' + ag.cost.weeks.hi + ' 周，另加 2 周试运行（规则 R19）。</p>';
  }

  function agentCard(ag, i, editable) {
    var flow = ag.workflow.map(function (w) {
      var cls = w.actor === 'AI' ? 'ai' : w.actor === '人工' ? 'hm' : 'sy';
      return '<li class="' + cls + '"><div class="who ' + cls + '">' + esc(w.actor) + '</div>' + esc(w.text) + '</li>';
    }).join('');
    var why = ag.reasons.map(function (x) {
      return '<span class="r' + (x.pts < 0 ? ' neg' : '') + '"><i>' + esc(x.rule) + '</i>' + esc(x.text) + ' ' + (x.pts > 0 ? '+' : '') + x.pts + '</span>';
    }).join('');
    var notes = ag.notes.length ? '<div class="note">' + ag.notes.map(esc).join(' ') + '</div>' : '';
    return '<article class="agent" id="agent-' + (i + 1) + '">' +
      '<div class="ag-h"><div class="ag-n">' + (i + 1) + '</div><div class="ag-t"><h3>' + esc(ag.name) + '<span class="pill navy">' + esc(ag.catLabel) + '</span></h3><p>' + esc(ag.oneLine) + '</p></div>' +
      '<div class="ag-k"><div class="v">' + wanRange(ag.cost.buildLo, ag.cost.buildHi) + '</div><div class="s">建设 ' + ag.cost.weeks.lo + '–' + ag.cost.weeks.hi + ' 周 + 试运行 2 周</div></div></div>' +
      '<div class="ag-b"><div class="why"><span class="lab">推荐依据 · 得分 ' + ag.adj + '</span>' + why + '</div>' +
      '<div class="subh">' + icon('input') + '输入与输出</div>' +
      '<div class="io"><div><h4>' + icon('input') + '输入</h4>' + list(ag.inputs) + '</div><div><h4>' + icon('output') + '输出</h4>' + list(ag.outputs) + '</div></div>' +
      '<div class="subh">' + icon('flag') + '落地工作流</div><ol class="flow" style="list-style:none;padding:0">' + flow + '</ol>' +
      '<div class="grid3"><div class="blk rv"><h4>' + icon('shield') + '人工审核</h4>' + iconList(ag.review, 'shield') + '</div>' +
      '<div class="blk"><h4>' + icon('check') + '验收标准</h4>' + iconList(ag.acceptance, 'check') + '</div>' +
      '<div class="blk"><h4>' + icon('eye') + '观察指标与前置条件</h4>' + iconList(ag.metrics.map(function (m) { return m + '（上线前先测基线）'; }), 'eye') + iconList(ag.risks, 'alert') + '</div></div>' + notes +
      '<div class="price-h"><h4>' + icon('coin') + '建设价格依据</h4><span class="muted" style="font-size:12px">人天 × 角色单价，下限 × 下限、上限 × 上限</span></div>' + priceTable(ag, editable) +
      '<div class="price-h"><h4>' + icon('clock') + '运行费与工期依据</h4></div>' + opsTable(ag, editable) +
      '</div></article>';
  }

  function agentsSec(r, editable) {
    return '<section class="sec sec-agents"><div class="sec-h"><span class="no">02</span><h2>三个可落地的智能体建议</h2><span class="sub">按推荐得分排序；每项含输入输出、工作流、人工审核、验收、工期与价格依据</span></div>' +
      r.agents.map(function (ag, i) { return agentCard(ag, i, editable); }).join('') + '</section>';
  }

  function roadmapSec(r) {
    var ph = r.plan.phases;
    var cards = ph.map(function (p) {
      var items = p.items.map(function (it) {
        var mode = it.mode === 'mvp' ? ' <span class="pill warn">MVP 试点</span>' : it.mode === 'rest' ? ' <span class="pill gray">完善与对接</span>' : '';
        return '<li>' + esc(it.name) + mode + '</li>';
      }).join('');
      if (p.includesCommon) items += '<li class="muted">共通项' + (r.common.lines.length ? '：' + esc(r.common.lines.map(function (l) { return l.name.replace(/（.*?）/, ''); }).join('、')) : '') + (r.common.serverMonthHi ? '、服务器月租' : '') + '</li>';
      var status = p.over ? '<span class="pill warn">需追加预算</span>' : p.hiOver ? '<span class="pill warn">上限超预算</span>' : '<span class="pill ok">预算内</span>';
      return '<div class="ph' + (p.no === 1 ? ' p1' : '') + '"><div class="t"><span>第 ' + p.no + ' 期</span>' + status + '</div><ul>' + items + '</ul><div class="c">' + wanRange(p.lo, p.hi) + '</div><div class="w">第 ' + (p.start+1) + '–' + p.end + ' 周 · 首年投入（建设含预留 + 12 个月运行）</div></div>';
    }).join('');
    var call;
    if (r.budget.phased) {
      call = '<div class="callout">' + icon('alert') + '<div>三项首年投入 ' + wanRange(r.totals.totalLo, r.totals.totalHi) + ' 超出预算 ' + esc(r.budget.label) + '，已按估算中值分为 ' + ph.length + ' 期' + (ph[0].mvp ? '，首期先以 MVP 试点验证「' + esc(ph[0].items[0].name) + '」，下一期再做系统对接与完善' : '') + '。分期不改变总价，各期费用都须先获批。若同一年内实施多期，应合计核对年度预算。</div></div>';
    } else if (ph[0] && ph[0].hiOver) {
      call = '<div class="callout">' + icon('alert') + '<div>区间中值在预算内，但上限 ' + wan(ph[0].hi) + ' 万高于预算，签约时建议按本报告的任务清单锁定范围，超出部分走变更流程。</div></div>';
    } else {
      call = '<div class="callout ok">' + icon('check') + '<div>三项首年投入上限在预算 ' + esc(r.budget.label) + ' 以内，可在同一期错开 2 周依次启动。</div></div>';
    }
    if (r.timeline.tight) call += '<div class="callout">' + icon('clock') + '<div>' + esc(r.timeline.note) + '</div></div>';
    return '<section class="sec"><div class="sec-h"><span class="no">03</span><h2>实施路线与分期</h2><span class="sub">按区间中值粗排，按上限提示风险（规则 R18）</span></div>' +
      '<div class="phases">' + cards + '</div>' + call +
      '<div class="subh">' + icon('clock') + '排期（周）</div>' + gantt(r) +
      '<div class="subh">' + icon('coin') + '各期投入与预算</div>' + phaseChart(r) + '</section>';
  }

  function rateTable(r, editable) {
    var rt = r.rates;
    function cell(v, attrs, wide) { return editable ? numInput(v, attrs, wide) : money(v).slice(1); }
    var rows = Object.keys(rt.roles).map(function (k) {
      var x = rt.roles[k];
      return '<tr><td>' + esc(x.label) + '</td><td class="n">' + cell(x.lo, 'data-ov="rate" data-role="' + k + '" data-k="lo" aria-label="' + esc(x.label) + '单价下限"', true) + '</td><td class="n">' + cell(x.hi, 'data-ov="rate" data-role="' + k + '" data-k="hi" aria-label="' + esc(x.label) + '单价上限"', true) + '</td><td class="muted">元 / 人天</td></tr>';
    });
    ['tokenPrice', 'platform', 'server'].forEach(function (k) {
      var x = rt[k];
      rows.push('<tr><td>' + esc(x.label.replace(/（.*）/, '')) + '</td><td class="n">' + cell(x.lo, 'data-ov="rate" data-key="' + k + '" data-k="lo" aria-label="' + esc(x.label) + '下限"', true) + '</td><td class="n">' + cell(x.hi, 'data-ov="rate" data-key="' + k + '" data-k="hi" aria-label="' + esc(x.label) + '上限"', true) + '</td><td class="muted">' + esc((x.label.match(/（(.*)）/) || ['', ''])[1]) + '</td></tr>');
    });
    ['pmRatio', 'contingency'].forEach(function (k) {
      var x = rt[k];
      rows.push('<tr><td>' + esc(x.label.replace(/（.*）/, '')) + '</td><td class="n" colspan="2">' + (editable ? numInput(x.value, 'data-ov="rate" data-key="' + k + '" data-k="value" aria-label="' + esc(x.label) + '"', true) : x.value) + '</td><td class="muted">%</td></tr>');
    });
    return '<div class="tw"><table><thead><tr><th>单价项</th><th class="n">下限</th><th class="n">上限</th><th>单位</th></tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
  }

  function priceSec(r, editable) {
    var t = r.totals;
    var c = r.rates.contingency.value;
    var rows = r.agents.map(function (ag, i) {
      return '<tr><td>' + (i + 1) + '. ' + esc(ag.name) + '</td><td class="n">' + rangeStr(ag.cost.daysLo, ag.cost.daysHi) + '</td><td class="n">' + mr(ag.cost.buildLo, ag.cost.buildHi) + '</td><td class="n">' + mr(ag.cost.yearLo, ag.cost.yearHi) + '</td></tr>';
    });
    if (r.common.lines.length || r.common.serverMonthHi) {
      r.common.lines.forEach(function (l, i) {
        var days = editable ? numInput(l.lo, 'data-ov="task" data-agent="common" data-i="' + i + '" data-k="0" aria-label="共通项人天下限"') + ' – ' + numInput(l.hi, 'data-ov="task" data-agent="common" data-i="' + i + '" data-k="1" aria-label="共通项人天上限"') : rangeStr(l.lo, l.hi);
        rows.push('<tr><td>共通 · ' + esc(l.name) + '<span class="rid">' + esc(l.rule) + '</span>' + (l.edited ? '<span class="ed">已调整</span>' : '') + '</td><td class="n">' + days + '</td><td class="n">' + mr(l.costLo, l.costHi) + '</td><td class="n">—</td></tr>');
      });
      if (r.common.serverMonthHi) rows.push('<tr><td>共通 · 本地推理服务器租用<span class="rid">R14</span></td><td class="n">—</td><td class="n">—</td><td class="n">' + mr(r.common.yearLo, r.common.yearHi) + '</td></tr>');
    }
    rows.push('<tr><td>风险预留（建设费 × ' + c + '%）</td><td class="n">—</td><td class="n">' + mr(t.contLo, t.contHi) + '</td><td class="n">—</td></tr>');
    var table = '<div class="tw"><table><thead><tr><th>项目</th><th class="n">人天</th><th class="n">建设费（元）</th><th class="n">首年运行（元）</th></tr></thead><tbody>' + rows.join('') +
      '</tbody><tfoot><tr><td>合计</td><td class="n">' + rangeStr(t.daysLo, t.daysHi) + '</td><td class="n">' + mr(t.buildLo + t.contLo, t.buildHi + t.contHi) + '</td><td class="n">' + mr(t.opsLo, t.opsHi) + '</td></tr>' +
      '<tr><td colspan="3">首年总投入（建设 + 运行）</td><td class="n" style="color:var(--orange);font-size:15px">' + mr(t.totalLo, t.totalHi) + '</td></tr></tfoot></table></div>';
    return '<section class="sec"><div class="sec-h"><span class="no">04</span><h2>价格汇总与复算</h2><span class="sub">' + (editable ? '修改人天、调用量或单价后即时复算，下载的报告同步更新' : '所有金额均可按下表逐项复算') + '</span></div>' +
      table +
      '<div class="subh">' + icon('coin') + '首年投入构成（按区间中值）</div>' + compositionBar(r) +
      '<div class="two" style="margin-top:6px"><div><div class="subh">' + icon('rule') + '单价假设表</div>' + rateTable(r, editable) + '</div>' +
      '<div><div class="subh">' + icon('rule') + '计算口径</div><ul class="dot">' +
      '<li>建设费下限 = Σ 人天下限 × 单价下限；上限 = Σ 人天上限 × 单价上限。</li>' +
      '<li>项目管理按各项建设人天的 ' + r.rates.pmRatio.value + '% 计，角色为咨询顾问。</li>' +
      '<li>风险预留 = 建设费 × ' + c + '%，用于需求澄清与少量返工。</li>' +
      '<li>运行费 = 平台托管 + 模型调用（调用次数 × 每次 tokens × 单价）；私有化时改为服务器月租。</li>' +
      '<li>单价为本地假设值，仅用于演示测算方法与预算规划，正式价格以供应商书面报价为准。</li>' +
      '</ul></div></div></section>';
  }

  function rulesSec(r) {
    var all = E.data.RULES.length;
    var rows = r.rules.map(function (x) {
      return '<li><span class="id">' + esc(x.id) + '</span><div><b>' + esc(x.title) + '</b><p>' + esc(x.text) + '</p>' + (x.details.length ? '<div class="dt">' + x.details.map(function (d) { return '<div>' + esc(d) + '</div>'; }).join('') + '</div>' : '') + '</div></li>';
    }).join('');
    var bounds = r.boundaries.map(function (b) { return '<li>' + icon('shield') + '<span>' + esc(b) + '</span></li>'; }).join('');
    return '<section class="sec"><div class="sec-h"><span class="no">05</span><h2>诊断规则与边界</h2><span class="sub">本次触发 ' + r.rules.length + ' / ' + all + ' 条本地规则</span></div>' +
      '<ul class="bound">' + bounds + '</ul><div class="subh">' + icon('rule') + '本次触发的规则与明细</div><ul class="rules">' + rows + '</ul></section>';
  }

  function renderBody(r, opts) {
    opts = opts || {};
    var ed = !!opts.editable;
    return '<div class="page">' + cover(r) + summarySec(r) + statusSec(r) + agentsSec(r, ed) + roadmapSec(r) + priceSec(r, ed) + rulesSec(r) +
      '<footer class="foot"><span>依据本次访谈和人天单价假设编制</span><span>' + esc(r.company.name) + ' · ' + esc(r.meta.id) + ' · ' + esc(r.meta.date) + '</span></footer></div>';
  }

  function renderDocument(r) {return Paper.render(r)}

  function fileName(r) {
    var name = String(r.company.name).replace(/[\\/:*?"<>|\s]+/g, '').slice(0, 24) || '企业';
    return 'AI转型诊断报告_' + name + '_' + r.meta.date + '.html';
  }

  function toMarkdown(r) {
    var lines = [
      '# 企业 AI 转型快速诊断报告 · ' + r.company.name,
      '',
      '- **行业与规模**：' + r.company.industryLabel + ' · ' + r.company.sizeLabel,
      '- **报告编号**：' + r.meta.id + '（日期 ' + r.meta.date + '）',
      '- **综合准备度**：' + r.readiness.overall + ' / 100 分（' + r.readiness.stage + '）',
      '- **预算参照**：' + r.budget.label + '（首年测算总投入 ' + wanRange(r.totals.totalLo, r.totals.totalHi) + '）',
      '- **期望上线周期**：' + r.timeline.label + '（首期试用预计 ' + r.timeline.firstLaunchLo + '–' + r.timeline.firstLaunchHi + ' 周）',
      '',
      '## 诊断摘要',
      r.summary + ' ' + r.readiness.stageText,
      '',
      '## 三个可落地的智能体建议',
      ''
    ];
    r.agents.forEach(function (ag, idx) {
      lines.push('### ' + (idx + 1) + '. ' + ag.name + '（' + ag.catLabel + '）');
      lines.push('- **定位**：' + ag.oneLine);
      lines.push('- **工期与建设测算**：建设 ' + ag.cost.weeks.lo + '–' + ag.cost.weeks.hi + ' 周 + 试运行 2 周；建设费 ' + wanRange(ag.cost.buildLo, ag.cost.buildHi) + '，首年运行 ' + mr(ag.cost.yearLo, ag.cost.yearHi));
      lines.push('- **输入 / 输出**：' + ag.inputs.join('、') + ' → ' + ag.outputs.join('、'));
      lines.push('- **人工审核节点**：' + ag.review.join('；'));
      lines.push('- **验收标准**：' + ag.acceptance.join('；'));
      lines.push('');
    });
    lines.push('## 分期实施路线');
    r.plan.phases.forEach(function (p) {
      lines.push('- **第 ' + p.no + ' 期（第 ' + (p.start+1) + '–' + p.end + ' 周）**：' + p.items.map(function (it) { return it.name; }).join('、') + ' · 首年投入 ' + wanRange(p.lo, p.hi));
    });
    lines.push('', '## 边界与合规声明');
    r.boundaries.slice(0,3).forEach(function (b) { lines.push('- ' + b); });
    lines.push('', '## 经营测算与数据来源', ...Metrics.lines(r.metrics).map(s=>'- '+s));
    lines.push('', '报告状态　'+Paper.status(r)+'　·　第 '+(r.review?.version||1)+' 版');
    return Paper.text(lines.join('\n')+'\n');
  }

  function answerFollowup(r, question) {
    var q = String(question || '').trim();
    if (!r || !q) return null;
    var items = [];
    var title = '诊断顾问追问解答';
    var ag1 = r.agents[0];
    if (/roi|回报|回本|盈亏|工时|能省|节省|值不值|划算|现金流/i.test(q)) {
      title='试点投入与工时价值的测算依据';
      var m=r.metrics;
      if(!m?.complete){
        items=Metrics.lines(m);
        items.push('取「'+ag1.name+'」所对应业务的同月记录，按单件人工分钟数、复核成本和试点报价填报。');
      }else{
        items.push(m.roi==null?'试点投入为零，无法计算情景回报率。':m.balance<0?'填报的年化工时价值不足以覆盖试点投入，先复核单件用时和维护成本。':'先用同类业务复测处理时间和复核工作量。可转用工时不代表现金收入。');
        items.push(...Metrics.lines(m));
      }
    } else if (/验收|试点|试运行|效果|基线|指标/.test(q)) {
      title = '首期试点与逐项验收标准';
      r.agents.forEach(function (ag, idx) {
        items.push((idx + 1) + '. 「' + ag.name + '」验收：' + ag.acceptance.join('；') + '（上线前先测基线：' + ag.metrics.join('、') + '）。');
      });
      items.push('原则提醒：试点期对比“上线前基线与上线后实测”，效果以同口径实测为准。');
    } else if (/审核|人工|红线|风险|安全|合规|隐私|私有化/.test(q)) {
      title = '人工审核节点与数据安全边界';
      r.agents.forEach(function (ag, idx) {
        items.push((idx + 1) + '. 「' + ag.name + '」人工复核：' + ag.review.join('；') + '。');
      });
      items.push('合规方案：当前按「' + (r.answersView.find(function (kv) { return kv[0] === '数据合规'; }) || ['', ''])[1] + '」测算；' + (r.boundaries[2] || ''));
    } else if (/价格|预算|费|便宜|省钱|成本|工期|周|快|分期|排期/.test(q)) {
      title = '预算拆解、工期与分期可行性';
      items.push('总投入区间：首年合计 ' + wanRange(r.totals.totalLo, r.totals.totalHi) + '（建设含预留 ' + wanRange(r.totals.buildLo + r.totals.contLo, r.totals.buildHi + r.totals.contHi) + ' + 首年运行 ' + wanRange(r.totals.opsLo, r.totals.opsHi) + '），当前预算上限 ' + r.budget.label + '。');
      r.plan.phases.forEach(function (p) {
        items.push('第 ' + p.no + ' 期（第 ' + (p.start+1) + '–' + p.end + ' 周）：实施「' + p.items.map(function (it) { return it.name; }).join('、') + '」，首年投入 ' + wanRange(p.lo, p.hi) + '。');
      });
      items.push('收窄成本建议：若需进一步控预算，可优先仅立项第 1 项「' + ag1.name + '」的基础版本（完整建设费 ' + wanRange(ag1.cost.buildLo, ag1.cost.buildHi) + '，' + ag1.cost.weeks.lo + '–' + ag1.cost.weeks.hi + ' 周），验证基线后再决定后续期次，或直接输入“预算改成 8 万”重算。');
    } else {
      title = '为什么推荐这 3 个智能体？';
      r.agents.forEach(function (ag, idx) {
        var reasons = ag.reasons.map(function (x) { return x.text; }).join('、');
        items.push((idx + 1) + '. 「' + ag.name + '」（综合匹配分 ' + ag.adj + '）：' + ag.oneLine + ' 命中依据：' + reasons + '。');
      });
      items.push('短板提示：当前准备度短板为「' + r.readiness.weakest.label + '（' + r.readiness.weakest.score + ' 分）」。' + r.readiness.weakest.finding);
    }
    var safeItems = items.map(function (line) {
      return E.findPromise(line) ? line.replace(E.findPromise(line), '按试点基线实测对比') : line;
    });
    return { title: Paper.text(title), items: [...new Set(safeItems.map(Paper.text))] };
  }

  var api = { CSS: CSS, esc: esc, icon: icon, renderBody: renderBody, renderDocument: renderDocument, fileName: fileName, toMarkdown: toMarkdown, answerFollowup: answerFollowup };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiagReport = api;
})(typeof window !== 'undefined' ? window : globalThis);
