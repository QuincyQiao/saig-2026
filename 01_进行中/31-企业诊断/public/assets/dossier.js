// 下载、屏幕预览与打印使用同一份章节和数字，避免重复核算。
;(function(root){
  'use strict'
  const server=typeof module==='object'&&module.exports
  const M=server?require('./metrics.js'):root.ZxMetrics
  const E=server?require('./engine.js'):root.DiagEngine
  const labels={RECOMMEND_AI_PILOT:'建议开展试点',FIX_SOP_FIRST:'先规范业务流程',HYBRID_LOW_CODE:'分阶段轻量试点',NEED_ENTERPRISE_INFO:'补充业务信息',ANSWER_ADVISOR_QA:'顾问答疑'}
  function text(value){
    return String(value??'').replace(/\b(?:RECOMMEND_AI_PILOT|FIX_SOP_FIRST|HYBRID_LOW_CODE|NEED_ENTERPRISE_INFO|ANSWER_ADVISOR_QA)\b/g,k=>labels[k])
      .replace(/\b(?:deepseek|qwen|claude|gemini|gpt|astra|local-reasoning|byok)[\w.-]*/ig,'')
      .replace(/(?:\d+(?:\.\d+)?\s*(?:ms\b|毫秒)|\b[A-Za-z]+(?:_[A-Za-z0-9]+)+\b|[0-9a-f]{48,})/ig,'')
      .replace(/云端大?模型/g,'云端服务').replace(/本地推理/g,'本地处理').replace(/大?模型/g,'智能服务').replace(/规则引擎|引擎/g,'核算规则')
      .replace(/tokens?/gi,'计费单元').replace(/\bSOP\b/g,'标准流程').replace(/\bMVP\b/g,'小范围试点').replace(/\bvs\b/gi,'与')
  }
  const esc=x=>text(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
  const f=M.format
  const range=(l,h)=>l===h?f(l):f(l)+'–'+f(h)
  const money=(l,h)=>'¥'+range(l,h)
  const dur=c=>range(c.weeks.lo,c.weeks.hi)+' 周'
  const desc=(head,value)=>`<div class="fact"><span>${esc(head)}</span><b>${esc(value)}</b></div>`
  const para=(title,lines)=>`<h3>${esc(title)}</h3>${lines.filter(Boolean).map(v=>`<p>${esc(v)}</p>`).join('')}`
  const table=(head,body,cls='')=>`<table class="${cls}"><thead><tr>${head.map(s=>'<th>'+esc(s)+'</th>').join('')}</tr></thead><tbody>${body.map(row=>`<tr>${row.map(v=>'<td>'+esc(v)+'</td>').join('')}</tr>`).join('')}</tbody></table>`
  const status=r=>r.review?.status==='signed'?'顾问已签发':r.review?.strict?'待审批草稿':'诊断草稿'
  const style=`
:root{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;color:#153044;font-size:10pt;line-height:1.58;font-variant-numeric:tabular-nums;background:#e9eff3}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{padding-block:18px}
main,.dl-bar{width:min(210mm,100%);margin:0 auto}
.dl-bar{text-align:right;margin-bottom:15px}
.dl-bar button{padding:10px 16px;background:#123651;color:white;font-weight:600;cursor:pointer;border-radius:5px;border:0}
.sec{display:flex;flex-direction:column;background:#fff;width:100%;min-height:296mm;padding:12mm 15mm 10mm;box-shadow:0 4px 14px #0e31501a;margin:0 0 18px;overflow-wrap:anywhere}
header,footer,.meta,.pair{display:flex;align-items:center;justify-content:space-between;gap:4mm}
header{border-top:2.5pt solid #0d364d;padding:3mm 0 1mm;font-size:9pt;font-weight:600;color:#35536c}
header b{color:#12354e;font-family:"Songti SC","STSong",serif;font-size:14pt;margin-right:3mm}
header div:nth-child(2){color:#146f65}
footer{margin-top:auto;padding-top:3mm;color:#5a7080;font-size:8.5pt;border-top:1px solid #bccdd8}
article{padding:2mm 0 5mm}
h1,h2,h3,h4,p{margin:0}h1,h2{font-family:"Songti SC",STSong,serif;font-weight:700;color:#102f49;letter-spacing:.01em;line-height:1.38}
h1{font-size:23pt;margin:3mm 0}h2{font-size:21pt;margin:1.8mm 0 3mm}
h3{color:#154c64;font-size:12pt;line-height:1.5;border-bottom:1px solid #b1c6d3;padding-bottom:1.5mm;margin:5mm 0 2mm}
h4,.tag{font-size:9.5pt;font-weight:600;color:#137968}
p{margin:1.25mm 0;color:#294455}
.meta{color:#526d81;font-size:9pt}
.lead{color:#214259;font-size:11.5pt;line-height:1.76}
.facts{display:grid;grid-template-columns:repeat(3,1fr);margin:4mm 0 2mm;padding:3mm 0;background:#eff5f7}
.fact{padding-inline:3.5mm;border-left:1px solid #c9d9e1}
.fact:first-child{border:0}.fact span{display:block;font-size:8.5pt;color:#546e7e}
.fact b{display:block;margin-top:1mm;font-size:14pt;color:#0b3c59;letter-spacing:-.025em}
.callout{background:#edf6f4;border-left:2pt solid #207e70;padding:2.7mm 4mm;margin:4mm 0;color:#124e48}
.callout strong{display:block;font-size:10.5pt;margin-bottom:1mm}
table{width:100%;border-collapse:collapse;font-size:9pt;line-height:1.46}
td,th{padding:1.7mm 2mm;border-bottom:1px solid #d7e2e8;text-align:left;vertical-align:top;color:#2d485b}
th{background:#163e57;font-weight:500;color:#fff;font-size:8.5pt}
td:first-child{font-weight:550;color:#173b54}
.num td:not(:first-child),.num th:not(:first-child){text-align:right;white-space:nowrap}
.cost td,.cost th{padding:1.1mm 1.5mm;font-size:8.5pt}
.cost tr:last-child td{background:#f0f5f8;font-weight:600}
.factors td:nth-child(2){width:13mm;color:#116655;font-size:11pt;font-weight:700}
.factors td:first-child{width:33mm}.evidence td:first-child{width:28mm}
.pair{align-items:start}.pair>div{flex:1;min-width:0}
.number{color:#167567;font-weight:600}
.advice{display:grid;grid-template-columns:9mm 1fr auto;gap:3mm;padding-block:3mm;border-bottom:1px solid #d4e0e6}
.advice p{font-size:9.5pt;line-height:1.55}.advice small{color:#52697b}
.note{color:#4d667b;font-size:9pt}.proof{display:block;background:#f1f5f8;padding:2.5mm 3.5mm;margin-top:2.5mm}
.tight{font-size:9.4pt;line-height:1.46}.tight h3{font-size:11pt;margin-top:3.6mm}
.tight .facts{margin-block:3mm;padding-block:2.2mm}
.tight .fact b{font-size:12pt}.tight p{margin-block:.9mm}
/* 三个实施章节同页保留复核、验收及逐行计价，长表压缩垂直留白 */
.implementation{font-size:9pt;line-height:1.36;padding:10mm 13.5mm 8mm}
.implementation .lead{font-size:10.1pt;line-height:1.46}
.implementation h2{font-size:17pt;margin:1mm 0 1.8mm}
.implementation h3{font-size:10.4pt;line-height:1.3;margin:3mm 0 1mm;padding-bottom:1mm}
.implementation .facts{padding-block:1.6mm;margin-block:2.5mm}
.implementation .cost td,.implementation .cost th{padding:.9mm 1.4mm;font-size:8.7pt;line-height:1.30}
.implementation .note{font-size:8.6pt}
.implementation .proof{margin-top:1.5mm;padding:1.5mm 2mm}
.implementation article{padding-bottom:3mm}
.implementation p{margin-block:.65mm}
@media screen and (max-width:740px){
  body{padding-block:0}.dl-bar{padding:8px;margin:0}.sec{padding:14px;min-height:auto;margin-bottom:9px;box-shadow:none}
  .facts{gap:5px}.fact{padding-inline:6px}.fact b,.tight .fact b{font-size:11pt}
  h1,h2{font-size:18pt}.advice{grid-template-columns:26px 1fr}.advice>div:last-child{grid-column:2}
  .pair{display:block}.num td:not(:first-child),.num th:not(:first-child){white-space:normal;min-width:0}
  .num{table-layout:fixed}td,th,.cost td,.cost th{padding:5px 3px;font-size:8.6pt}
  .cost th:first-child{width:29%}.cost th:nth-child(3){width:12%}
  header,footer,.meta{gap:8px;flex-wrap:wrap}.factors td:first-child{width:23mm}.factors td:nth-child(2){width:9mm}
}
@page{size:A4 portrait;margin:0}
@media print{
  :root,body{background:white;padding:0;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  *{transition:none!important;animation:none!important}
  .dl-bar{display:none!important}main{width:210mm}.sec{margin:0;box-shadow:none;break-after:page}
  .sec.extended{padding:9mm 14mm 8mm}
  .extended h1{font-size:18pt;margin-block:1.4mm}.extended h2{font-size:17pt;margin:1mm 0}
  .extended h3{margin-top:2.5mm}.extended .lead{font-size:9.6pt;line-height:1.43}
  .extended .proof{margin-top:1.7mm;padding-block:1.6mm}
  .extended.implementation{font-size:8.7pt;line-height:1.32}
  .extended.implementation h3{margin-top:2mm;padding-bottom:.9mm}
  .extended.implementation .cost td,.extended.implementation .cost th{padding-block:.65mm}
  .extended.implementation .note{font-size:8.5pt}.extended.implementation .proof{margin-block:.8mm}
  .extended td,.extended th{padding-block:1.18mm}.extended .advice{padding-block:1.6mm}
  .extended .facts,.extended .callout{margin-block:2.2mm}.extended .facts{padding-block:2mm}
  .extended .tag,.extended footer{font-size:8.3pt}.extended footer span:last-child{white-space:nowrap}
  .sec:last-child{break-after:auto}header,footer,tr,.advice,.facts,.callout{break-inside:avoid}
}
`
  function summary(r){
    const {readiness:ready,timeline,review,plan,agents,totals:t}=r
    const decision=labels[review?.decision]||'评估小范围试点'
    const agentLines=agents.map((ag,i)=>`<div class="advice"><span class="number">0${i+1}</span><div><b>${esc(ag.name)}</b><p>${esc(ag.oneLine)}</p><small>${esc(ag.review[0])}</small></div><div><b>${dur(ag.cost)}</b><p>${esc(E.wanRange(ag.cost.buildLo,ag.cost.buildHi))}</p></div></div>`).join('')
    return `<div class="tag">企业 AI 落地诊断报告　／　管理摘要</div><h1>${esc(r.company.name)}</h1>
      <div class="meta">${esc(r.company.industryLabel)} · ${esc(r.company.sizeLabel)} · 预算 ${esc(r.budget.label)}<span>希望在${esc(timeline.label)}上线</span></div>
      <div class="facts">${desc('综合准备度',ready.overall+' / 100')}${desc('首年整体投入',E.wanRange(t.totalLo,t.totalHi))}${desc('首项上线窗口',range(timeline.firstLaunchLo,timeline.firstLaunchHi)+' 周')}</div>
      <h3>${esc(decision)}</h3><p class="lead">${esc(review?.status==='signed'&&review.reason?review.reason:r.summary)}</p>
      <h3>三项可落地的智能体建议 <span class="note">　建设工期与建设费</span></h3>${agentLines}
      <div class="callout"><strong>先做什么</strong>${esc(r.pilotActions?.[0]||ready.weakest.finding)}</div>
      <p class="note">分 ${plan.phases.length} 期实施，排期约 ${plan.totalWeeks} 周。按访谈信息和人天单价假设估算，供比选与试点决策使用。实际效果以试点前后同口径实测为准，不承诺收益。</p>
      <p class="proof">${review?.status==='signed'?('复核顾问　'+esc(review.operator)+'　·　'+esc(review.date?.slice(0,10))):'待顾问核对访谈记录、投入假设和实施条件。'}</p>`
  }
  function evidence(r){
    const weak=r.readiness.weakest
    const entries=r.answersView.filter(([name])=>!['企业','行业','规模','补充描述'].includes(name))
    return `<div class="tag">访谈依据　／　${esc(r.company.name)}</div><h2>现状与实施条件</h2>
      <p class="lead">${esc(r.answers.painNote||r.pains?.map(p=>p.label).join('、')||'以访谈选择的痛点为准。')}</p>
      <h3>访谈记录</h3>${table(['维度','填报内容'],entries,'evidence')}
      <h3>准备度分解 <span class="note">　综合评分 ${r.readiness.overall} / 100</span></h3>
      ${table(['维度','评分','判定依据'],r.readiness.dims.map(d=>[d.label,d.score,d.finding]),'factors')}
      <div class="callout"><strong>优先补强　${esc(weak.label)}</strong>${esc(weak.finding)}</div>
      <p class="note">${esc(r.readiness.stageText)} 评分用于比较实施准备程度，不能换算为成功概率或财务回报。</p>`
  }
  function agent(r,a,i){
    const c=a.cost
    const rows=c.lines.map(l=>[l.name,l.roleLabel,range(l.lo,l.hi),range(l.rateLo,l.rateHi),range(l.costLo,l.costHi)])
    rows.push(['建设小计','',range(c.daysLo,c.daysHi),'',range(c.buildLo,c.buildHi)])
    return `<div class="tag">实施建议　／　0${i+1}　·　${esc(a.catLabel)}</div><h2>${esc(a.name)}</h2><p class="lead">${esc(a.oneLine)}</p>
    <div class="facts">${desc('建设工期',dur(c))}${desc('工作量',range(c.daysLo,c.daysHi)+' 人天')}${desc('首年运行费',money(c.yearLo,c.yearHi))}</div>
    <div class="pair"><div>${para('输入资料',[a.inputs.join('、')])}</div><div>${para('产出与交接',[a.outputs.join('、')])}</div></div>
    <h3>操作步骤与人工复核</h3>${a.workflow.map((s,n)=>`<p><b class="number">${n+1}　${esc(s.actor)}</b>　${esc(s.text)}</p>`).join('')}
    <p class="proof">${esc(a.review[0])}</p>
    <h3>人天与建设费用 <span class="note">　单价为元 / 人天，小计为元</span></h3>
    ${table(['工作内容','岗位','人天','假设单价','小计'],rows,'num cost')}
    <p class="note">每月运行费用　${esc(c.opsLines.map(l=>l.name+' '+l.formula).join('，'))}。月合计 ${money(c.monthLo,c.monthHi)}，按 12 个月折算。</p>
    ${para('如何验收',[...new Set(a.acceptance)].slice(0,3))}
    <p class="note">观察指标　${esc(a.metrics.join('、'))}。${esc(a.risks[0]||'')}</p>`
  }
  function estimate(r){
    const t=r.totals
    const line=(name,c)=>[name,range(c.daysLo,c.daysHi),range(c.buildLo,c.buildHi),range(c.yearLo,c.yearHi)]
    const rows=r.agents.map(a=>line(a.name,a.cost))
    if(r.common?.daysHi||r.common?.yearHi)rows.push(line('共用环境与部署',r.common))
    rows.push(['合计',range(t.daysLo,t.daysHi),range(t.buildLo,t.buildHi),range(t.opsLo,t.opsHi)])
    const rates=Object.values(r.rates.roles)
    return `<div class="tag">整体投资　／　费用依据</div><h2>预算与上线计划</h2>
      <p class="lead">首年投入 ${money(t.totalLo,t.totalHi)}，含建设、运行与风险预留。${r.budget.fits?'当前预算上限可覆盖整套估算。':'首年上界高于预算上限，应按阶段确定范围。'}</p>
      <h3>首年预算明细 <span class="note">　金额单位为元</span></h3>
      ${table(['费用归属','人天','建设费','运行费 / 年'],rows,'num cost')}
      <p class="proof">首年投入 = 建设费 ${money(t.buildLo,t.buildHi)} + 运行费 ${money(t.opsLo,t.opsHi)} + 风险预留 ${money(t.contLo,t.contHi)}。</p>
      <p>风险预留按建设费的 ${f(r.rates.contingency.value)}% 计。建设费逐项按人天与对应单价相乘后合计，运行费按每月服务用量与单价折算。各分项显示至分。</p>
      <h3>估算日单价 <span class="note">　用于询价比较，非供应商承诺</span></h3>
      ${table(['工作角色',...rates.map(l=>l.label)],[['元 / 人天',...rates.map(l=>range(l.lo,l.hi))]],'cost')}
      <h3>分期安排 <span class="note">　总排期 ${r.plan.totalWeeks} 周，含试运行</span></h3>
      ${table(['阶段','周次','实施内容','阶段首年投入'],r.plan.phases.map(p=>['第 '+p.no+' 期',range(p.start+1,p.end),p.items.map(i=>i.name+(i.mode==='mvp'?'（小范围）':'')).join('、'),money(p.lo,p.hi)]))}
      ${r.common?.lines?.length?para('共用费用',r.common.lines.map(l=>l.name+' · '+range(l.lo,l.hi)+' 人天')):''}
      <div class="callout"><strong>执行条件</strong>${esc(r.timeline.note||r.pilotActions?.[0]||r.readiness.weakest.finding)}</div>
      <p class="note">以对齐需求、现场样本及供应商书面报价为准。各期可能分开采购、并行实施或缩小范围，整体投入按三项完整建设口径列示。</p>`
  }
  function roi(r){
    const m=r.metrics, rows=M.lines(m)
    return `<div class="tag">经营测算　／　依据与限制</div><h2>试点投入与工时价值</h2>
      <p class="lead">${esc(m?.values?.process||r.agents[0].name)}　·　${m?.complete?'按填报参数进行情景测算':'等待补齐经营数据'}</p>
      ${m?.complete?`<div class="facts">${desc('每月工时差',f(m.hours)+' 小时')}${desc('首年试点投入','¥'+f(m.annualCost))}${desc('情景回报率',m.roi==null?'不适用':f(m.roi)+'%')}</div>`:''}
      <h3>取数来源</h3>
      <p>${esc(m?.complete?rows[0]:[m?.values?.period,m?.values?.source].filter(Boolean).join(' · ')||'尚未提供来源。')}</p>
      <h3>计算过程</h3>${(m?.complete?rows.slice(1,-1):rows).map(line=>`<p class="proof">${esc(line)}</p>`).join('')}
      <div class="callout"><strong>口径说明</strong>${m?.complete?esc(rows.at(-1)):'基准量、原用时和人工成本应来自同一期间。覆盖比例、复核用时、可转用比例和费用须逐项核对。'} 此处为单一环节试点，上一页是三个智能体的整体建设预算，两组金额分别填列。</div>
      ${para('复核清单',r.pilotActions||[r.readiness.weakest.finding])}
      <p class="note">${esc(r.boundaries[2])}</p>`
  }
  function render(r){
    const chapters=[summary(r),evidence(r),...r.agents.map((a,i)=>agent(r,a,i)),estimate(r),roi(r)]
    const name=esc(r.company.name)
    const dense=[r.company.name.length>28||String(r.review?.reason||r.summary).length>135,
                 r.company.name.length>28||String(r.answers.painNote||'').length>220,
                 ...r.agents.map(a=>a.oneLine.length>55||a.acceptance.slice(0,3).join('').length>115),
                 r.plan.phases.length>=3&&r.common?.lines?.length>0,
                 r.pilotActions?.length>=3||String(r.metrics?.values?.source||'').length>66]
    const content=chapters.map((body,i)=>`<section class="sec${dense[i]?' extended':''}${i>=2&&i<=4?' tight implementation':i>=1&&i<=5?' tight':''}"><header><div><b>知序</b> 企业诊断　·　第 ${r.review?.version||1} 版</div><div>${r.meta.sample?'虚构样例　／　':''}${status(r)}</div></header><article${i>=2&&i<=4?' id="agent-'+(i-1)+'"':''}>${body}</article><footer><span>${name}　·　${esc(r.meta.date)}</span><span>${i+1} / ${chapters.length}</span></footer></section>`).join('')
    return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>企业 AI 落地诊断报告 · ${name}</title><style>${style}</style></head><body><div class="dl-bar"><button type="button" onclick="window.print()">打印 / 另存为 PDF</button></div><main>${content}</main></body></html>`
  }
  const api={render,labels,text,esc,status}
  if(server)module.exports=api
  else root.ZxPaper=api
})(typeof window!=='undefined'?window:globalThis)
