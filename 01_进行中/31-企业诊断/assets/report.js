/* 企业 AI 转型快速诊断 · 报告渲染（应用内预览与独立 HTML 下载共用同一份渲染） */
(function (root) {
  'use strict';
  var E = (typeof module === 'object' && module.exports && typeof require === 'function') ? require('./engine.js') : root.DiagEngine;

  // 仅用于报告文字，保留计费字段、规则编号与归档输入。
  function reportWords(value) {
    return value.replace(/报告由本地规则引擎生成，未联网、未调用任何大模型/g, '本报告使用本地资料测算')
      .replace(/云端大?模型/g,'云端服务').replace(/发送模型前/g,'发送前')
      .replace(/模型调用/g,'智能服务调用').replace(/\btokens?\b/gi,'计费单元');
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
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
    return '<svg class="ic ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[name] || '') + '</svg>';
  }

  var CSS = [
    '.rpt{--navy:#0E2747;--navy2:#1D3E6B;--navy3:#5872A0;--navy-soft:#EAF0F7;--orange:#E2692A;--orange-soft:#FCEFE6;--ink:#17212F;--muted:#5D6878;--line:#DCE2EA;--bg:#F4F6F9;--ok:#2F7D5B;--ok-soft:#E6F3EC;--warn:#B5541B;',
    'color:var(--ink);font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC","Source Han Sans SC",system-ui,sans-serif;font-size:14px;line-height:1.7;-webkit-print-color-adjust:exact;print-color-adjust:exact;font-variant-numeric:tabular-nums}',
    '.rpt *{box-sizing:border-box}',
    '.rpt .ic{width:16px;height:16px;flex:none;vertical-align:-3px}',
    '.rpt h2,.rpt h3,.rpt h4{margin:0;color:var(--navy);line-height:1.35}',
    '.rpt p{margin:0}',
    '.rpt ul{margin:0;padding:0;list-style:none}',
    '.rpt .page{max-width:920px;margin:0 auto;background:#fff}',
    /* cover */
    '.rpt .cover{background:var(--navy);color:#fff;padding:36px 44px 30px;position:relative;overflow:hidden}',
    '.rpt .cover:after{content:"";position:absolute;right:-60px;top:-60px;width:240px;height:240px;border-radius:50%;border:38px solid rgba(226,105,42,.22)}',
    '.rpt .brand{display:flex;align-items:center;gap:8px;font-size:13px;letter-spacing:.08em;color:#C9D5E6}',
    '.rpt .brand .ic{width:20px;height:20px;color:var(--orange)}',
    '.rpt .cover h1{font-size:15px;font-weight:500;color:#C9D5E6;margin:26px 0 6px;letter-spacing:.04em}',
    '.rpt .cover .cname{font-size:30px;font-weight:700;letter-spacing:.02em;margin:0;color:#fff;line-height:1.3}',
    '.rpt .cover .meta{display:flex;flex-wrap:wrap;gap:6px 22px;margin-top:16px;font-size:13px;color:#C9D5E6}',
    '.rpt .cover .meta b{color:#fff;font-weight:600;margin-left:6px}',
    '.rpt .tag-sample{display:inline-block;margin-left:10px;padding:2px 8px;border:1px solid rgba(255,255,255,.4);border-radius:4px;font-size:12px;vertical-align:6px;font-weight:500}',
    /* sections */
    '.rpt .sec{padding:30px 44px;border-top:1px solid var(--line)}',
    '.rpt .sec-h{display:flex;align-items:baseline;gap:12px;margin-bottom:18px}',
    '.rpt .sec-h .no{font-size:13px;font-weight:700;color:var(--orange);letter-spacing:.06em}',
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
    '.rpt .kpi.hl .k,.rpt .kpi.hl .s{color:#C9D5E6}.rpt .kpi.hl .v{color:#fff}',
    '.rpt .pill{display:inline-flex;align-items:center;gap:4px;padding:1px 8px;border-radius:999px;font-size:12px;font-weight:600;line-height:20px;white-space:nowrap}',
    '.rpt .pill.ok{background:var(--ok-soft);color:var(--ok)}.rpt .pill.warn{background:var(--orange-soft);color:var(--warn)}.rpt .pill.navy{background:var(--navy-soft);color:var(--navy2)}.rpt .pill.gray{background:#EEF1F4;color:var(--muted)}',
    '.rpt .lead{font-size:15px;line-height:1.8;padding:14px 18px;background:var(--bg);border-left:3px solid var(--orange);border-radius:0 8px 8px 0}',
    '.rpt .minis{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:16px}',
    '.rpt .mini{border:1px solid var(--line);border-radius:10px;padding:14px 16px}',
    '.rpt .mini .n{display:inline-flex;width:22px;height:22px;border-radius:50%;background:var(--orange);color:#fff;font-size:12px;font-weight:700;align-items:center;justify-content:center;margin-right:8px}',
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
    '.rpt .ag-n{width:34px;height:34px;border-radius:9px;background:var(--orange);color:#fff;font-weight:700;font-size:16px;display:flex;align-items:center;justify-content:center;flex:none}',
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
    '.rpt .io h4 .ic,.rpt .blk h4 .ic{color:var(--orange)}',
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
    '.rpt .price-h h4 .ic{color:var(--orange)}',
    '.rpt input.num{width:52px;padding:3px 4px;border:1px solid #B8C4D4;border-radius:5px;font:inherit;font-size:13px;text-align:right;background:#fff;color:var(--ink)}',
    '.rpt input.num.w{width:72px}',
    '.rpt input.num:focus{outline:2px solid var(--orange);outline-offset:0;border-color:var(--orange)}',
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
    '.rpt .callout{display:flex;gap:10px;padding:12px 14px;border-radius:10px;background:var(--orange-soft);color:#6B3412;font-size:13.5px;margin-top:14px}',
    '.rpt .callout .ic{color:var(--orange);margin-top:3px}',
    '.rpt .callout.ok{background:var(--ok-soft);color:#1E513B}.rpt .callout.ok .ic{color:var(--ok)}',
    /* rules */
    '.rpt .rules li{display:grid;grid-template-columns:52px 1fr;gap:10px;padding:10px 0;border-bottom:1px solid var(--line)}',
    '.rpt .rules .id{font-weight:700;color:var(--orange);font-size:13px}',
    '.rpt .rules b{color:var(--navy);font-size:13.5px}',
    '.rpt .rules p{font-size:12.5px;color:var(--muted);margin-top:2px}',
    '.rpt .rules .dt{font-size:12.5px;margin-top:4px;color:var(--ink)}',
    '.rpt .rules .dt div{padding-left:12px;position:relative}',
    '.rpt .rules .dt div:before{content:"";position:absolute;left:2px;top:.75em;width:5px;height:1.5px;background:var(--orange)}',
    '.rpt .bound li{display:flex;gap:8px;font-size:13.5px;margin:7px 0}',
    '.rpt .bound .ic{color:var(--navy2);margin-top:3px}',
    '.rpt .foot{padding:18px 44px 26px;font-size:12px;color:var(--muted);display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;border-top:1px solid var(--line)}',
    '.rpt .two{display:grid;grid-template-columns:1fr 1fr;gap:24px}',
    /* v2: 工期分解 / 价格拆解 / 运维边界 / 红线自检 */
    '.rpt .basis{display:inline-block;font-size:11.5px;font-weight:600;color:var(--navy2);background:var(--navy-soft);border:1px dashed var(--navy3);border-radius:4px;padding:0 6px;line-height:18px;white-space:nowrap}',
    '.rpt .stg{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:8px}',
    '.rpt .stg > div{border:1px solid var(--line);border-radius:9px;padding:10px 12px;border-top:3px solid var(--navy2)}',
    '.rpt .stg > div:nth-child(3){border-top-color:var(--orange)}',
    '.rpt .stg b{display:block;color:var(--navy);font-size:13.5px}',
    '.rpt .stg .wk{font-size:17px;font-weight:700;color:var(--navy);margin:2px 0}',
    '.rpt .stg .wk small{font-size:12px;color:var(--muted);font-weight:500;margin-left:2px}',
    '.rpt .stg p{font-size:12px;color:var(--muted);line-height:1.55}',
    '.rpt .stg ul{margin-top:4px}.rpt .stg li{font-size:12px;line-height:1.5;padding-left:10px;position:relative}.rpt .stg li:before{content:"·";position:absolute;left:2px}',
    '.rpt tr.sub td{color:var(--muted);font-size:12.5px}',
    '.rpt tr.em td{font-weight:700;color:var(--navy)}',
    '.rpt .bnd{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:8px}',
    '.rpt .bnd > div{border:1px solid var(--line);border-radius:9px;padding:10px 12px}',
    '.rpt .bnd h5{margin:0 0 4px;font-size:12.5px;color:var(--ok)}.rpt .bnd .out h5{color:var(--warn)}',
    '.rpt .bnd li{font-size:12.5px;line-height:1.55;padding:2px 0 2px 14px;position:relative}',
    '.rpt .bnd li:before{content:"✓";position:absolute;left:0;color:var(--ok)}.rpt .bnd .out li:before{content:"×";color:var(--warn)}',
    '.rpt .chk{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}',
    '.rpt .chk > div{display:flex;gap:10px;align-items:flex-start;border:1px solid var(--line);border-radius:9px;padding:10px 12px;font-size:13px}',
    '.rpt .chk .st{flex:none;font-weight:700;font-size:12px;border-radius:999px;padding:0 8px;line-height:20px;background:var(--ok-soft);color:var(--ok)}',
    '.rpt .chk .st.bad{background:var(--orange-soft);color:var(--warn)}',
    '.rpt .chk small{display:block;color:var(--muted);font-size:12px}',
    /* responsive */
    '@media (max-width:720px){',
    '.rpt .stg{grid-template-columns:1fr 1fr}.rpt .bnd,.rpt .chk{grid-template-columns:1fr}',
    '.rpt .tw{-webkit-overflow-scrolling:touch}.rpt .tw table{min-width:560px}',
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
    '.rpt thead{display:table-header-group}.rpt .stg > div,.rpt .bnd > div,.rpt .chk > div{break-inside:avoid}',
    '.rpt .sec-h{break-after:avoid}.rpt .tw{overflow:visible}.rpt .chart-wrap .chart{min-width:0}',
    '}'
  ].join('\n');

  /* ---------- 小部件 ---------- */
  function ring(score) {
    var r = 34, c = 2 * Math.PI * r, off = c * (1 - score / 100);
    return '<svg class="ring" viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="' + r + '" fill="none" stroke="#EAF0F7" stroke-width="8"/>' +
      '<circle cx="42" cy="42" r="' + r + '" fill="none" stroke="#E2692A" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + off.toFixed(2) + '" transform="rotate(-90 42 42)"/>' +
      '<text x="42" y="47" text-anchor="middle" font-size="20" font-weight="700" fill="#0E2747" font-family="inherit">' + score + '</text></svg>';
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
      o.push('<line x1="' + x.toFixed(1) + '" y1="' + (top - 6) + '" x2="' + x.toFixed(1) + '" y2="' + (H - 24) + '" stroke="#E6EBF1" stroke-width="1"/>');
      o.push('<text x="' + x.toFixed(1) + '" y="' + (top - 12) + '" font-size="11" fill="#5D6878" text-anchor="middle">' + (w === 0 ? '第 0 周' : w) + '</text>');
    }
    var lastPhase = 0;
    bars.forEach(function (b, i) {
      var y = top + i * rowH;
      if (b.phase !== lastPhase) {
        if (i > 0) o.push('<line x1="0" y1="' + (y - 2) + '" x2="' + W + '" y2="' + (y - 2) + '" stroke="#DCE2EA" stroke-dasharray="3 3"/>');
        lastPhase = b.phase;
      }
      var label = b.label.length > 15 ? b.label.slice(0, 15) + '…' : b.label;
      o.push('<text x="0" y="' + (y + 20) + '" font-size="12" fill="#E2692A" font-weight="700">' + b.phase + '期</text>');
      o.push('<text x="30" y="' + (y + 20) + '" font-size="12.5" fill="#17212F">' + esc(label) + '</text>');
      var x0 = left + b.start * sx;
      o.push('<rect x="' + x0.toFixed(1) + '" y="' + (y + 8) + '" width="' + (b.lo * sx).toFixed(1) + '" height="16" rx="3" fill="#1D3E6B"/>');
      if (b.hi > b.lo) o.push('<rect x="' + (x0 + b.lo * sx).toFixed(1) + '" y="' + (y + 8) + '" width="' + ((b.hi - b.lo) * sx).toFixed(1) + '" height="16" rx="3" fill="#9FB1CC"/>');
      o.push('<rect x="' + (x0 + b.hi * sx + 1).toFixed(1) + '" y="' + (y + 8) + '" width="' + (b.pilot * sx - 1).toFixed(1) + '" height="16" rx="3" fill="#E2692A" opacity=".85"/>');
    });
    var tx = left + r.timeline.weeks * sx;
    o.push('<line x1="' + tx.toFixed(1) + '" y1="' + (top - 4) + '" x2="' + tx.toFixed(1) + '" y2="' + (H - 22) + '" stroke="#E2692A" stroke-width="1.5" stroke-dasharray="5 4"/>');
    o.push('<text x="' + Math.min(tx, W - 70).toFixed(1) + '" y="' + (H - 8) + '" font-size="11.5" fill="#B5541B" text-anchor="middle">期望首期上线：' + r.timeline.weeks + ' 周</text>');
    o.push('</svg>');
    return '<div class="chart-wrap">' + o.join('') + '</div><div class="legend"><span><i style="background:#1D3E6B"></i>建设周数下限</span><span><i style="background:#9FB1CC"></i>可能延长至上限</span><span><i style="background:#E2692A"></i>试运行</span><span><i style="background:none;border-top:2px dashed #E2692A;height:0;width:14px"></i>期望上线时间</span></div>';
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
      o.push('<text x="0" y="' + (y + 19) + '" font-size="12.5" fill="#0E2747" font-weight="700">第 ' + p.no + ' 期</text>');
      o.push('<rect x="' + left + '" y="' + (y + 8) + '" width="' + (W - left - 20) + '" height="16" rx="3" fill="#F4F6F9"/>');
      o.push('<rect x="' + (left + p.lo * sx).toFixed(1) + '" y="' + (y + 8) + '" width="' + Math.max(2, (p.hi - p.lo) * sx).toFixed(1) + '" height="16" rx="3" fill="' + (p.hiOver ? '#E2692A' : '#1D3E6B') + '" opacity=".9"/>');
      var mid = (p.lo + p.hi) / 2;
      o.push('<line x1="' + (left + mid * sx).toFixed(1) + '" y1="' + (y + 5) + '" x2="' + (left + mid * sx).toFixed(1) + '" y2="' + (y + 27) + '" stroke="#17212F" stroke-width="1.5"/>');
      var lab = wanRange(p.lo, p.hi);
      var lx = left + p.hi * sx + 8;
      var anchor = 'start';
      if (lx > W - 110) { lx = left + p.lo * sx - 8; anchor = 'end'; }
      o.push('<text x="' + lx.toFixed(1) + '" y="' + (y + 21) + '" font-size="11.5" fill="#17212F" text-anchor="' + anchor + '">' + lab + '</text>');
    });
    var bx = left + r.budget.max * sx;
    o.push('<line x1="' + bx.toFixed(1) + '" y1="4" x2="' + bx.toFixed(1) + '" y2="' + (H - 20) + '" stroke="#2F7D5B" stroke-width="2"/>');
    o.push('<text x="' + Math.min(bx, W - 60).toFixed(1) + '" y="' + (H - 6) + '" font-size="11.5" fill="#2F7D5B" text-anchor="middle">年度预算参照 ' + wan(r.budget.max) + ' 万</text>');
    o.push('</svg>');
    return '<div class="chart-wrap">' + o.join('') + '</div><div class="legend"><span><i style="background:#1D3E6B"></i>首年投入区间（预算内）</span><span><i style="background:#E2692A"></i>上限超出预算</span><span><i style="background:#17212F;width:2px"></i>区间中值</span><span><i style="background:#2F7D5B;width:3px"></i>预算上限</span></div>';
  }

  /* ---------- 投入构成条 ---------- */
  function compositionBar(r) {
    var colors = ['#0E2747', '#1D3E6B', '#5872A0'];
    var segs = r.agents.map(function (ag, i) { return { label: ag.name + '（建设）', v: (ag.cost.buildLo + ag.cost.buildHi) / 2, c: colors[i] }; });
    var t = r.totals;
    if (r.common.buildHi > 0) segs.push({ label: '共通项', v: (r.common.buildLo + r.common.buildHi) / 2, c: '#9FB1CC' });
    segs.push({ label: '风险预留', v: (t.contLo + t.contHi) / 2, c: '#C9D2DE' });
    segs.push({ label: '首年运行', v: (t.opsLo + t.opsHi) / 2, c: '#E2692A' });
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
      '<div class="kpi hl"><div class="k">AI 转型准备度</div><div class="v">' + r.readiness.overall + '<small style="color:#C9D5E6">/ 100</small></div><div class="s">' + esc(r.readiness.stage) + '</div></div>',
      '<div class="kpi"><div class="k">首个智能体试用</div><div class="v">' + r.timeline.firstLaunchLo + '–' + r.timeline.firstLaunchHi + '<small>周</small></div><div class="s">期望 ' + esc(r.timeline.label) + (r.timeline.tight ? ' <span class="pill warn">偏紧</span>' : ' <span class="pill ok">预计可达</span>') + '</div></div>',
      '<div class="kpi"><div class="k">完整方案首年投入</div><div class="v">' + wanRange(t.totalLo, t.totalHi).replace(' 万', '<small>万</small>') + '</div><div class="s">建设 ' + wanRange(t.buildLo + t.contLo, t.buildHi + t.contHi) + ' + 运行 ' + wanRange(t.opsLo, t.opsHi) + '</div></div>',
      '<div class="kpi"><div class="k">预算 ' + esc(r.budget.label) + '</div><div class="v">' + wanRange(p1.lo, p1.hi).replace(' 万', '<small>万</small>') + '</div><div class="s">首期投入 ' + budgetPill + '</div></div>'
    ].join('');
    var minis = r.agents.map(function (ag, i) {
      return '<div class="mini"><h4><span class="n">' + (i + 1) + '</span>' + esc(ag.name) + '</h4><p>' + esc(ag.oneLine) + '</p><div class="f"><span>建设 ' + wanRange(ag.cost.buildLo, ag.cost.buildHi) + '</span><span>' + ag.cost.weeks.lo + '–' + ag.cost.weeks.hi + ' 周 + 试运行</span></div></div>';
    }).join('');
    return '<section class="sec"><div class="sec-h"><span class="no">结论</span><h2>一页摘要</h2><span class="sub">金额为建设（含项目管理与风险预留）+ 首年运行的测算区间 · <span class="basis">' + esc(E.ESTIMATE_BASIS) + '</span></span></div>' +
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

  function weeksStr(lo, hi) { return lo === hi ? String(lo) : lo + '–' + hi; }
  function signed(x) { return (x > 0 ? '+' : x < 0 ? '−' : '') + E.dayStr(Math.abs(x)); }

  function scheduleBlock(ag) {
    var sc = ag.cost.schedule;
    var cells = sc.stages.map(function (x) {
      return '<div><b>' + esc(x.label) + '</b><div class="wk">' + weeksStr(x.weeksLo, x.weeksHi) + '<small>周</small></div><p>' + esc(x.desc) + (x.daysHi ? ' · ' + rangeStr(x.daysLo, x.daysHi) + ' 人天' : '') + '</p><ul>' + x.tasks.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></div>';
    }).join('');
    return '<div class="price-h"><h4>' + icon('clock') + '工期分解（调研 / 配置 / 试点 / 验收）</h4><span class="basis">' + esc(E.ESTIMATE_BASIS) + '</span></div>' +
      '<div class="stg">' + cells + '</div>' +
      '<p class="formula">合计 ' + weeksStr(sc.totalWeeksLo, sc.totalWeeksHi) + ' 周 = 建设 ' + weeksStr(sc.buildWeeksLo, sc.buildWeeksHi) + ' 周（按各阶段人天占比以 0.5 周为单位分配）+ 试运行 ' + sc.pilotWeeks + ' 周；' + esc(sc.pmNote) + '。</p>';
  }

  function pricingBlock(ag) {
    var p = ag.cost.pricing;
    var rows = ['<tr><td>模板基准人天（同类场景标准工作包）</td><td class="n">' + rangeStr(p.baseDaysLo, p.baseDaysHi) + '</td><td class="n">—</td></tr>'];
    p.factors.forEach(function (f) {
      rows.push('<tr class="sub"><td>复杂度调整 · ' + esc(f.label) + '<span class="rid">' + esc(f.rule) + '</span></td><td class="n">' + signed(f.lo) + ' / ' + signed(f.hi) + '</td><td class="n">—</td></tr>');
    });
    rows.push('<tr class="em"><td>调整后人天 · 实施复杂度系数 ×' + p.complexityLo.toFixed(2) + ' / ×' + p.complexityHi.toFixed(2) + '</td><td class="n">' + rangeStr(p.adjDaysLo, p.adjDaysHi) + '</td><td class="n">' + mr(p.laborLo, p.laborHi) + '</td></tr>');
    rows.push('<tr><td>项目管理（调整后人天 × PM 比例，按咨询顾问单价）</td><td class="n">' + rangeStr(p.pmDaysLo, p.pmDaysHi) + '</td><td class="n">' + mr(p.pmLo, p.pmHi) + '</td></tr>');
    rows.push('<tr class="em"><td>建设小计（人天 × 角色单价）</td><td class="n">' + rangeStr(ag.cost.daysLo, ag.cost.daysHi) + '</td><td class="n">' + mr(p.buildLo, p.buildHi) + '</td></tr>');
    rows.push('<tr><td>风险预留（建设小计 × ' + p.contingencyRate + '%）</td><td class="n">—</td><td class="n">' + mr(p.contLo, p.contHi) + '</td></tr>');
    rows.push('<tr><td>首年运维（运维边界内，× 12 个月）</td><td class="n">—</td><td class="n">' + mr(p.opsYearLo, p.opsYearHi) + '</td></tr>');
    return '<div class="price-h"><h4>' + icon('coin') + '透明估价拆解（人天口径 + 实施复杂度系数 + 运维边界）</h4><span class="basis">' + esc(p.basis) + '</span></div>' +
      '<div class="tw"><table><thead><tr><th>步骤</th><th class="n">人天（下限 / 上限）</th><th class="n">金额（元）</th></tr></thead><tbody>' + rows.join('') +
      '</tbody><tfoot><tr><td colspan="2">单项首年参考区间（建设 + 预留 + 运维）</td><td class="n">' + mr(p.firstYearLo, p.firstYearHi) + '</td></tr></tfoot></table></div>' +
      '<p class="formula">折合综合人天单价 ' + mr(p.perDayLo, p.perDayHi) + ' 元；所有单价取自下文“单价假设表”，未加任何隐性溢价，仅为测算区间，不构成报价。</p>';
  }

  function boundaryBlock(ag) {
    var b = ag.cost.opsBoundary;
    return '<div class="price-h"><h4>' + icon('shield') + '运维边界（首年运行费覆盖范围）</h4></div><div class="bnd"><div><h5>包含</h5><ul>' + b.included.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div><div class="out"><h5>不包含（需另行立项）</h5><ul>' + b.excluded.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div></div>';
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
      '<div class="ag-k"><div class="v">' + wanRange(ag.cost.buildLo, ag.cost.buildHi) + '</div><div class="s">建设 ' + ag.cost.weeks.lo + '–' + ag.cost.weeks.hi + ' 周 + 试运行 2 周</div><div class="s"><span class="basis">' + esc(E.ESTIMATE_BASIS) + '</span></div></div></div>' +
      '<div class="ag-b"><div class="why"><span class="lab">推荐依据 · 得分 ' + ag.adj + '</span>' + why + '</div>' +
      '<div class="subh">' + icon('input') + '输入与输出</div>' +
      '<div class="io"><div><h4>' + icon('input') + '输入</h4>' + list(ag.inputs) + '</div><div><h4>' + icon('output') + '输出</h4>' + list(ag.outputs) + '</div></div>' +
      '<div class="subh">' + icon('flag') + '落地工作流</div><ol class="flow" style="list-style:none;padding:0">' + flow + '</ol>' +
      '<div class="grid3"><div class="blk rv"><h4>' + icon('shield') + '人工审核</h4>' + iconList(ag.review, 'shield') + '</div>' +
      '<div class="blk"><h4>' + icon('check') + '验收标准</h4>' + iconList(ag.acceptance, 'check') + '</div>' +
      '<div class="blk"><h4>' + icon('eye') + '观察指标与前置条件</h4>' + iconList(ag.metrics.map(function (m) { return m + '（上线前先测基线）'; }), 'eye') + iconList(ag.risks, 'alert') + '</div></div>' + notes +
      scheduleBlock(ag) + pricingBlock(ag) + boundaryBlock(ag) +
      '<div class="price-h"><h4>' + icon('coin') + '建设价格依据（逐项人天明细）</h4><span class="muted" style="font-size:12px">人天 × 角色单价，下限 × 下限、上限 × 上限</span></div>' + priceTable(ag, editable) +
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
      return '<div class="ph' + (p.no === 1 ? ' p1' : '') + '"><div class="t"><span>第 ' + p.no + ' 期</span>' + status + '</div><ul>' + items + '</ul><div class="c">' + wanRange(p.lo, p.hi) + '</div><div class="w">第 ' + p.start + '–' + p.end + ' 周 · 首年投入（建设含预留 + 12 个月运行）</div></div>';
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

  /* ---------- 红线自检 ---------- */
  function stripTags(html) {
    return String(html).replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  }

  var ALLOWED_HANDLER = 'onclick="window.print()"';
  function auditHtml(html) {
    var h = String(html).split(ALLOWED_HANDLER).join('');
    var issues = [];
    if (/<script/i.test(h)) issues.push('含 <script> 标签');
    if (/<(?:iframe|object|embed|link|img|video|audio|form)\b/i.test(h)) issues.push('含外部嵌入或资源标签');
    if (/<[^>]*\son[a-z]+\s*=/i.test(h)) issues.push('含内联事件处理器');
    if (/<[^>]*\s(?:src|href|action)\s*=\s*["']?\s*(?:https?:|\/\/|javascript:|data:text)/i.test(h)) issues.push('含外链或脚本协议');
    var styles = (h.match(/<style[^>]*>[\s\S]*?<\/style>/gi) || []).join('');
    if (/url\(\s*["']?(?:https?:|\/\/)|@import/i.test(styles)) issues.push('样式引用外部资源');
    if (/\/Users\/|\/Volumes\/|file:\/\/\//.test(h)) issues.push('含本机路径');
    return { ok: !issues.length, issues: issues };
  }

  function selfCheck(r) {
    var body = renderBody(r, { editable: false, skipCheck: true });
    var text = stripTags(body) + '\n' + mdCore(r);
    var scan = E.scanRedline(text);
    var pricing = E.auditPricing(r);
    var shell = auditHtml(body);
    var pr = scan.promises.length, pv = scan.privacy.length;
    var checks = [
      { key: 'promise', label: '收益承诺扫描（数字、百分比、回报周期）', count: pr, ok: pr === 0, note: pr ? '发现 ' + pr + ' 处，需人工删改后再交付' : '全文扫描 0 处；只给验收标准与“上线前先测基线”的观察指标' },
      { key: 'privacy', label: '隐私字段扫描（手机、证件、邮箱、卡号、信用代码）', count: pv, ok: pv === 0, note: pv ? '发现 ' + pv + ' 处隐私字段' : '全文扫描 0 处；样例企业均为虚构' },
      { key: 'pricing', label: '人天 × 单价 × 复杂度 价格口径一致', count: pricing.issues.length, ok: pricing.ok, note: pricing.ok ? '各项人天、阶段周数、建设费与首年合计逐项复算一致' : pricing.issues.slice(0, 3).join('；') },
      { key: 'offline', label: '无脚本、无外链（离线独立打开）', count: shell.issues.length, ok: shell.ok, note: shell.ok ? '报告为单文件 HTML，样式内联，不加载任何外部资源' : shell.issues.join('；') }
    ];
    var inputs = (r.inputWarnings || []).map(function (w) { return w.text; });
    return { passed: checks.every(function (c) { return c.ok; }), checks: checks, inputWarnings: inputs, promises: scan.promises, privacy: scan.privacy.map(function (x) { return x.type; }), pricingIssues: pricing.issues };
  }

  function checkSec(chk) {
    var items = chk.checks.map(function (c) {
      return '<div><span class="st' + (c.ok ? '' : ' bad') + '">' + (c.ok ? '通过' : '待处理') + '</span><span><b>' + esc(c.label) + '</b><small>' + esc(c.note) + '</small></span></div>';
    }).join('');
    var inp = chk.inputWarnings.length ? '<div class="callout">' + icon('alert') + '<div>输入合规化：' + chk.inputWarnings.map(esc).join(' ') + '</div></div>' : '<div class="callout ok">' + icon('check') + '<div>问诊输入未发现收益承诺或敏感字段。</div></div>';
    return '<section class="sec"><div class="sec-h"><span class="no">06</span><h2>红线自检</h2><span class="sub">' + (chk.passed ? '全部通过' : '存在待处理项') + ' · 每次生成或修改后自动重扫整份报告</span></div><div class="chk">' + items + '</div>' + inp + '</section>';
  }

  function renderBody(r, opts) {
    opts = opts || {};
    var ed = !!opts.editable;
    var html = '<div class="page">' + cover(r) + summarySec(r) + statusSec(r) + agentsSec(r, ed) + roadmapSec(r) + priceSec(r, ed) + rulesSec(r) +
      (opts.skipCheck ? '' : checkSec(selfCheck(r))) +
      '<footer class="foot"><span>企业诊断 · 测算依据见附录</span><span>' + esc(r.company.name) + ' · ' + esc(r.meta.id) + ' · ' + esc(r.meta.date) + '</span></footer></div>';
    return html.replace(/>([^<>]+)</g, function(_, text){ return '>' + reportWords(text) + '<'; });
  }

  function renderDocument(r) {
    var title = 'AI 转型诊断报告 · ' + r.company.name;
    return '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>' + esc(title) + '</title>\n<style>\n' +
      'html,body{margin:0;background:#E9EDF2;overflow-wrap:anywhere}body{padding:28px 12px}\n' +
      '.dl-bar{max-width:920px;margin:0 auto 12px;text-align:right;padding:6px}.dl-bar svg{width:18px;height:18px;flex:none}.dl-bar button{white-space:nowrap}\n' +
      '.dl-bar button{display:inline-flex;align-items:center;gap:8px;border:0;background:#E2692A;color:#fff;font:600 14px/1 "PingFang SC","Microsoft YaHei",sans-serif;padding:12px 18px;border-radius:10px;box-shadow:0 6px 18px rgba(14,39,71,.22);cursor:pointer}\n' +
      '.dl-bar button:hover{background:#C9581D}\n' +
      '.rpt .page{box-shadow:0 10px 40px rgba(14,39,71,.12);border-radius:6px;overflow:hidden}\n' +
      '@media (max-width:720px){body{padding:0}.rpt .page{border-radius:0}}\n' +
      '@media print{html,body{background:#fff;padding:0}.dl-bar{display:none}.rpt .page{box-shadow:none;border-radius:0}@page{size:A4;margin:12mm}}\n' +
      CSS + '\n</style>\n</head>\n<body>\n<div class="dl-bar noprint"><button type="button" onclick="window.print()">' + icon('print') + '打印 / 存为 PDF</button></div>\n<main class="rpt">' + renderBody(r, { editable: false }) + '</main>\n</body>\n</html>\n';
  }

  function fileName(r) {
    var name = String(r.company.name).replace(/[\\/:*?"<>|\s]+/g, '').slice(0, 24) || '企业';
    return 'AI转型诊断报告_' + name + '_' + r.meta.date + '.html';
  }

  function mdEsc(x) { return String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\|/g, '\\|'); }

  function mdCore(r) {
    var t = r.totals;
    var L = [
      '# 企业 AI 转型快速诊断报告 · ' + mdEsc(r.company.name),
      '',
      '> ' + E.ESTIMATE_BASIS + '。本报告不承诺任何收益、节省或增长数字；价格为测算区间，正式价格以书面报价为准。',
      '',
      '- **行业与规模**：' + mdEsc(r.company.industryLabel) + ' · ' + mdEsc(r.company.sizeLabel),
      '- **报告编号**：' + r.meta.id + '（日期 ' + r.meta.date + (r.meta.sample ? '，虚构样例企业' : '') + '）',
      '- **综合准备度**：' + r.readiness.overall + ' / 100（' + r.readiness.stage + '）',
      '- **预算参照**：' + mdEsc(r.budget.label) + '；完整方案首年测算 ' + wanRange(t.totalLo, t.totalHi) + '（建设含预留 ' + wanRange(t.buildLo + t.contLo, t.buildHi + t.contHi) + ' + 运行 ' + wanRange(t.opsLo, t.opsHi) + '）',
      '- **上线预期**：' + mdEsc(r.timeline.label) + '；首个智能体预计第 ' + r.timeline.firstLaunchLo + '–' + r.timeline.firstLaunchHi + ' 周可试用，全部排期 ' + r.plan.totalWeeks + ' 周',
      '',
      '## 一、诊断摘要',
      '',
      mdEsc(r.summary) + ' ' + mdEsc(r.readiness.stageText),
      '',
      '## 二、现状诊断',
      '',
      '| 维度 | 得分 | 发现 |',
      '| --- | ---: | --- |'
    ];
    r.readiness.dims.forEach(function (d) { L.push('| ' + d.label + ' | ' + d.score + ' | ' + mdEsc(d.finding) + ' |'); });
    L.push('', '**业务痛点**：' + r.pains.map(function (p, i) { return (p.source === 'note' ? '描述识别·' : '第 ' + (i + 1) + ' 位·') + mdEsc(p.label); }).join('；'), '');
    L.push('**问诊记录**：', '');
    r.answersView.forEach(function (kv) { L.push('- ' + kv[0] + '：' + mdEsc(kv[1])); });
    L.push('', '## 三、三个可落地的智能体建议', '');
    r.agents.forEach(function (ag, idx) {
      var c = ag.cost, p = c.pricing, sc = c.schedule;
      L.push('### ' + (idx + 1) + '. ' + mdEsc(ag.name) + '（' + ag.catLabel + '，推荐得分 ' + ag.adj + '）', '');
      L.push('- **定位**：' + mdEsc(ag.oneLine));
      L.push('- **推荐依据**：' + ag.reasons.map(function (x) { return x.rule + ' ' + mdEsc(x.text) + '（' + (x.pts > 0 ? '+' : '') + x.pts + '）'; }).join('；'));
      L.push('- **输入**：' + ag.inputs.map(mdEsc).join('；'));
      L.push('- **输出**：' + ag.outputs.map(mdEsc).join('；'));
      L.push('- **工作流**：' + ag.workflow.map(function (w, i) { return (i + 1) + '）' + w.actor + '：' + mdEsc(w.text); }).join(' '));
      L.push('- **人工审核**：' + ag.review.map(mdEsc).join('；'));
      L.push('- **验收标准**：' + ag.acceptance.map(mdEsc).join('；'));
      L.push('- **观察指标（上线前先测基线）**：' + ag.metrics.map(mdEsc).join('；'));
      L.push('', '**工期分解（' + E.ESTIMATE_BASIS + '）**', '', '| 阶段 | 周数 | 人天 | 内容 |', '| --- | ---: | ---: | --- |');
      sc.stages.forEach(function (x) { L.push('| ' + x.label + ' | ' + weeksStr(x.weeksLo, x.weeksHi) + ' | ' + (x.daysHi ? rangeStr(x.daysLo, x.daysHi) : '—') + ' | ' + x.tasks.map(mdEsc).join('；') + ' |'); });
      L.push('| 合计 | ' + weeksStr(sc.totalWeeksLo, sc.totalWeeksHi) + ' | ' + rangeStr(c.daysLo, c.daysHi) + ' | 含项目管理人天；试运行固定 ' + sc.pilotWeeks + ' 周 |');
      L.push('', '**透明估价拆解**', '', '| 步骤 | 人天 | 金额（元） |', '| --- | ---: | ---: |');
      L.push('| 模板基准人天 | ' + rangeStr(p.baseDaysLo, p.baseDaysHi) + ' | — |');
      p.factors.forEach(function (f) { L.push('| 复杂度调整 ' + f.rule + ' · ' + mdEsc(f.label) + ' | ' + signed(f.lo) + ' / ' + signed(f.hi) + ' | — |'); });
      L.push('| 调整后人天（复杂度系数 ×' + p.complexityLo.toFixed(2) + ' / ×' + p.complexityHi.toFixed(2) + '） | ' + rangeStr(p.adjDaysLo, p.adjDaysHi) + ' | ' + mr(p.laborLo, p.laborHi) + ' |');
      L.push('| 项目管理 | ' + rangeStr(p.pmDaysLo, p.pmDaysHi) + ' | ' + mr(p.pmLo, p.pmHi) + ' |');
      L.push('| 建设小计 | ' + rangeStr(c.daysLo, c.daysHi) + ' | ' + mr(p.buildLo, p.buildHi) + ' |');
      L.push('| 风险预留 ' + p.contingencyRate + '% | — | ' + mr(p.contLo, p.contHi) + ' |');
      L.push('| 首年运维（运维边界内） | — | ' + mr(p.opsYearLo, p.opsYearHi) + ' |');
      L.push('| **单项首年参考区间** | — | **' + mr(p.firstYearLo, p.firstYearHi) + '** |');
      L.push('', '- **运维边界·包含**：' + c.opsBoundary.included.map(mdEsc).join('；'));
      L.push('- **运维边界·不包含**：' + c.opsBoundary.excluded.map(mdEsc).join('；'));
      L.push('', '**逐项人天明细**', '', '| 任务 | 角色 | 人天 | 单价（元/人天） | 小计（元） |', '| --- | --- | ---: | ---: | ---: |');
      c.lines.forEach(function (l) { L.push('| ' + mdEsc(l.name) + (l.rule ? '（' + l.rule + '）' : '') + ' | ' + l.roleLabel + ' | ' + rangeStr(l.lo, l.hi) + ' | ' + mr(l.rateLo, l.rateHi) + ' | ' + mr(l.costLo, l.costHi) + ' |'); });
      L.push('');
    });
    L.push('## 四、分期实施路线', '');
    r.plan.phases.forEach(function (p) {
      L.push('- **第 ' + p.no + ' 期（第 ' + p.start + '–' + p.end + ' 周）**：' + p.items.map(function (it) { return mdEsc(it.name) + (it.mode === 'mvp' ? '（MVP 试点）' : it.mode === 'rest' ? '（完善与对接）' : ''); }).join('、') + (p.includesCommon ? '、共通项' : '') + ' · 首年投入 ' + wanRange(p.lo, p.hi) + (p.over ? ' · 需追加预算' : p.hiOver ? ' · 上限超预算' : ' · 预算内'));
    });
    if (r.timeline.tight) L.push('- 工期提示：' + mdEsc(r.timeline.note));
    L.push('', '## 五、价格汇总', '', '| 项目 | 人天 | 建设费（元） | 首年运行（元） |', '| --- | ---: | ---: | ---: |');
    r.agents.forEach(function (ag, i) { L.push('| ' + (i + 1) + '. ' + mdEsc(ag.name) + ' | ' + rangeStr(ag.cost.daysLo, ag.cost.daysHi) + ' | ' + mr(ag.cost.buildLo, ag.cost.buildHi) + ' | ' + mr(ag.cost.yearLo, ag.cost.yearHi) + ' |'); });
    r.common.lines.forEach(function (l) { L.push('| 共通 · ' + mdEsc(l.name) + ' | ' + rangeStr(l.lo, l.hi) + ' | ' + mr(l.costLo, l.costHi) + ' | — |'); });
    if (r.common.serverMonthHi) L.push('| 共通 · 本地推理服务器租用 | — | — | ' + mr(r.common.yearLo, r.common.yearHi) + ' |');
    L.push('| 风险预留（建设费 × ' + r.rates.contingency.value + '%） | — | ' + mr(t.contLo, t.contHi) + ' | — |');
    L.push('| **首年总投入** | ' + rangeStr(t.daysLo, t.daysHi) + ' | ' + mr(t.buildLo + t.contLo, t.buildHi + t.contHi) + ' | ' + mr(t.opsLo, t.opsHi) + ' |');
    L.push('', '合计区间：**' + mr(t.totalLo, t.totalHi) + ' 元**（' + E.ESTIMATE_BASIS + '）', '');
    L.push('**单价假设表**：' + Object.keys(r.rates.roles).map(function (k) { var x = r.rates.roles[k]; return x.label + ' ' + x.lo + '–' + x.hi + ' 元/人天'; }).join('；') + '；项目管理 ' + r.rates.pmRatio.value + '%，风险预留 ' + r.rates.contingency.value + '%。', '');
    L.push('## 六、诊断规则与边界', '');
    r.boundaries.forEach(function (b) { L.push('- ' + mdEsc(b)); });
    L.push('');
    r.rules.forEach(function (x) { L.push('- **' + x.id + ' ' + x.title + '**：' + mdEsc(x.text) + (x.details.length ? '（' + x.details.map(mdEsc).join('；') + '）' : '')); });
    return reportWords(L.join('\n')) + '\n';
  }

  function toMarkdown(r) {
    var chk = selfCheck(r);
    var L = ['', '## 七、红线自检（' + (chk.passed ? '全部通过' : '存在待处理项') + '）', ''];
    chk.checks.forEach(function (c) { L.push('- [' + (c.ok ? 'x' : ' ') + '] ' + c.label + '：' + mdEsc(c.note)); });
    chk.inputWarnings.forEach(function (w) { L.push('- 输入合规化：' + mdEsc(w)); });
    return mdCore(r) + L.join('\n') + '\n';
  }

  /* ---------- JSON 诊断档案 ---------- */
  var ARCHIVE_SCHEMA = 'saig31.diagnosis-archive/v2';
  function toArchive(r) {
    var chk = selfCheck(r);
    return {
      schema: ARCHIVE_SCHEMA,
      estimateBasis: E.ESTIMATE_BASIS,
      meta: r.meta,
      answers: r.answers,
      company: r.company,
      summary: r.summary,
      readiness: { overall: r.readiness.overall, stage: r.readiness.stage, dims: r.readiness.dims },
      pains: r.pains,
      agents: r.agents.map(function (ag) {
        return {
          tplId: ag.tplId, name: ag.name, category: ag.catLabel, oneLine: ag.oneLine, score: ag.adj, reasons: ag.reasons,
          inputs: ag.inputs, outputs: ag.outputs, workflow: ag.workflow, review: ag.review, acceptance: ag.acceptance, metrics: ag.metrics, risks: ag.risks,
          schedule: ag.cost.schedule, pricing: ag.cost.pricing, opsBoundary: ag.cost.opsBoundary,
          lines: ag.cost.lines, opsLines: ag.cost.opsLines, usage: ag.cost.usage, mvp: ag.cost.mvp
        };
      }),
      common: r.common,
      totals: r.totals,
      budget: r.budget,
      plan: { totalWeeks: r.plan.totalWeeks, phases: r.plan.phases.map(function (p) { return { no: p.no, start: p.start, end: p.end, lo: p.lo, hi: p.hi, over: p.over, hiOver: p.hiOver, mvp: p.mvp, items: p.items.map(function (it) { return { name: it.name, mode: it.mode }; }) }; }) },
      timeline: r.timeline,
      rates: r.rates,
      rules: r.rules,
      boundaries: r.boundaries,
      redline: { passed: chk.passed, checks: chk.checks, inputWarnings: chk.inputWarnings }
    };
  }
  function toJSON(r) { return JSON.stringify(toArchive(r), null, 2) + '\n'; }

  /* ---------- 跨案例对比：雷达 + 预算工期 ---------- */
  var CMP_COLORS = ['#1D3E6B', '#E2692A', '#2F7D5B', '#8A4FB8'];
  function radarSvg(recs) {
    var dims = (recs[0] && recs[0].dims) || [];
    var n = dims.length || 5, cx = 160, cy = 150, R = 105;
    function pt(i, v) { var ang = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(ang) * R * v / 100, cy + Math.sin(ang) * R * v / 100]; }
    var o = ['<svg class="chart radar" viewBox="0 0 320 300" role="img" aria-label="五维准备度雷达对比" font-family="inherit">'];
    [25, 50, 75, 100].forEach(function (lv) {
      o.push('<polygon points="' + dims.map(function (_, i) { return pt(i, lv).map(function (x) { return x.toFixed(1); }).join(','); }).join(' ') + '" fill="none" stroke="#DCE2EA"/>');
    });
    dims.forEach(function (d, i) {
      var e = pt(i, 100), l = pt(i, 122);
      o.push('<line x1="' + cx + '" y1="' + cy + '" x2="' + e[0].toFixed(1) + '" y2="' + e[1].toFixed(1) + '" stroke="#DCE2EA"/>');
      o.push('<text x="' + l[0].toFixed(1) + '" y="' + (l[1] + 4).toFixed(1) + '" font-size="12" fill="#5D6878" text-anchor="middle">' + esc(d.label) + '</text>');
    });
    recs.forEach(function (rc, k) {
      var col = CMP_COLORS[k % CMP_COLORS.length];
      o.push('<polygon points="' + rc.dims.map(function (d, i) { return pt(i, d.score).map(function (x) { return x.toFixed(1); }).join(','); }).join(' ') + '" fill="' + col + '" fill-opacity=".14" stroke="' + col + '" stroke-width="2"/>');
    });
    o.push('</svg>');
    return o.join('');
  }

  function renderCompare(recs) {
    if (!recs.length) return '<p class="muted">请先选择或载入至少一份诊断记录。</p>';
    var legend = '<div class="legend">' + recs.map(function (rc, k) { return '<span><i style="background:' + CMP_COLORS[k % CMP_COLORS.length] + '"></i>' + esc(rc.company) + '</span>'; }).join('') + '</div>';
    var maxV = Math.max.apply(null, recs.map(function (rc) { return Math.max(rc.totalHi, rc.budgetMax); })) * 1.05 || 1;
    var maxW = Math.max.apply(null, recs.map(function (rc) { return rc.totalWeeks; })) || 1;
    function bar(lo, hi, max, col, mark) {
      return '<div class="cbar"><i style="left:' + (lo / max * 100).toFixed(1) + '%;width:' + Math.max(1, (hi - lo) / max * 100).toFixed(1) + '%;background:' + col + '"></i>' + (mark != null ? '<b style="left:' + (mark / max * 100).toFixed(1) + '%"></b>' : '') + '</div>';
    }
    var rows = [
      ['行业 / 规模', function (rc) { return esc(rc.industryLabel) + ' · ' + esc(rc.sizeLabel); }],
      ['准备度', function (rc) { return rc.overall + ' 分 · ' + esc(rc.stage); }],
      ['五维得分', function (rc) { return rc.dims.map(function (d) { return esc(d.label) + ' ' + d.score; }).join(' / '); }],
      ['预算', function (rc) { return esc(rc.budgetLabel); }],
      ['首年投入区间', function (rc, k) { return wanRange(rc.totalLo, rc.totalHi) + bar(rc.totalLo, rc.totalHi, maxV, CMP_COLORS[k % 4], rc.budgetMax); }],
      ['分期', function (rc) { return rc.phases + ' 期 · 首期 ' + wanRange(rc.firstPhaseLo, rc.firstPhaseHi); }],
      ['首个上线 / 总排期', function (rc, k) { return '第 ' + rc.firstLaunchLo + '–' + rc.firstLaunchHi + ' 周 / ' + rc.totalWeeks + ' 周' + bar(0, rc.totalWeeks, maxW, CMP_COLORS[k % 4], null); }],
      ['三项建议', function (rc) { return rc.agents.map(function (a, i) { return (i + 1) + '. ' + esc(a.name) + '（' + weeksStr(a.weeksLo, a.weeksHi) + ' 周）'; }).join('<br>'); }]
    ];
    var head = '<tr><th>对比项</th>' + recs.map(function (rc, k) { return '<th><i class="sw" style="background:' + CMP_COLORS[k % 4] + '"></i>' + esc(rc.company) + (rc.sample ? ' <span class="pill gray">样例</span>' : '') + '<small>' + esc(rc.date) + ' · ' + esc(rc.id) + '</small></th>'; }).join('') + '</tr>';
    var body = rows.map(function (row) { return '<tr><td>' + row[0] + '</td>' + recs.map(function (rc, k) { return '<td>' + row[1](rc, k) + '</td>'; }).join('') + '</tr>'; }).join('');
    return '<div class="cmp-grid"><div>' + radarSvg(recs) + legend + '</div><div class="tw"><table class="cmp"><thead>' + head + '</thead><tbody>' + body + '</tbody></table><p class="formula">' + esc(E.ESTIMATE_BASIS) + '；投入条为首年测算区间，竖线为预算上限。不含任何收益承诺。</p></div></div>';
  }

  function answerFollowup(r, question) {
    var q = String(question || '').trim();
    if (!r || !q) return null;
    var items = [];
    var title = '诊断顾问追问解答';
    var ag1 = r.agents[0];
    if (/验收|试点|试运行|效果|基线|指标/.test(q)) {
      title = '首期试点与逐项验收标准';
      r.agents.forEach(function (ag, idx) {
        items.push((idx + 1) + '. 「' + ag.name + '」验收：' + ag.acceptance.join('；') + '（上线前先测基线：' + ag.metrics.join('、') + '）。');
      });
      items.push('原则提醒：试点期对比“上线前基线 vs 上线后实测”，严禁提前承诺固定收益数字（规则 R20）。');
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
        items.push('第 ' + p.no + ' 期（第 ' + p.start + '–' + p.end + ' 周）：实施「' + p.items.map(function (it) { return it.name; }).join('、') + '」，首年投入 ' + wanRange(p.lo, p.hi) + '。');
      });
      items.push('收窄成本建议：若需进一步控预算，可优先仅立项第 1 项「' + ag1.name + '」MVP（建设 ' + wanRange(ag1.cost.buildLo, ag1.cost.buildHi) + '，' + ag1.cost.weeks.lo + '–' + ag1.cost.weeks.hi + ' 周），验证基线后再决定后续期次，或直接输入“预算改成 8 万”重算。');
    } else {
      title = '为什么推荐这 3 个智能体？';
      r.agents.forEach(function (ag, idx) {
        var reasons = ag.reasons.map(function (x) { return x.rule + ' ' + x.text + '(' + (x.pts > 0 ? '+' : '') + x.pts + ')'; }).join('、');
        items.push((idx + 1) + '. 「' + ag.name + '」（综合匹配分 ' + ag.adj + '）：' + ag.oneLine + ' 命中依据：' + reasons + '。');
      });
      items.push('短板提示：当前准备度短板为「' + r.readiness.weakest.label + '（' + r.readiness.weakest.score + ' 分）」，触发本地规则 ' + r.rules.map(function (x) { return x.id; }).join('、') + '。');
    }
    var safeItems = items.map(function (line) {
      return E.findPromise(line) ? line.replace(E.findPromise(line), '按试点基线实测对比') : line;
    });
    return { title: title, items: safeItems };
  }

  var api = { CSS: CSS, esc: esc, icon: icon, renderBody: renderBody, renderDocument: renderDocument, fileName: fileName, toMarkdown: toMarkdown, answerFollowup: answerFollowup,
    toArchive: toArchive, toJSON: toJSON, selfCheck: selfCheck, auditHtml: auditHtml, stripTags: stripTags, radarSvg: radarSvg, renderCompare: renderCompare, ARCHIVE_SCHEMA: ARCHIVE_SCHEMA };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiagReport = api;
})(typeof window !== 'undefined' ? window : globalThis);
