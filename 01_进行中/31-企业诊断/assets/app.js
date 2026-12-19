const D=DiagData,E=DiagEngine,app=document.querySelector('#app'),{esc,renderDocument:report}=DiagReport;
const topics=['企业与行业','团队规模','业务痛点','现有工具','数据基础','运维人员','AI 经验','年度预算','上线预期','数据合规与内控'];
let a={},i=0,started=Date.now(),result=null,sample=false,picked=[];
const by=id=>document.getElementById(id),qs=D.QUESTIONS;

/* ---------- 本地存档（仅本机浏览器，不上传） ---------- */
const STORE_KEY='saig31.archive.v2';let memStore=[];
function loadStore(){try{const v=JSON.parse(localStorage.getItem(STORE_KEY)||'[]');return Array.isArray(v)?v:[]}catch(e){return memStore}}
function saveStore(list){memStore=list.slice(0,30);try{localStorage.setItem(STORE_KEY,JSON.stringify(memStore))}catch(e){}}
function archive(res){
 const rec={...E.summarize(res),savedAt:new Date().toISOString()};
 const list=loadStore().filter(x=>x.id!==rec.id);list.unshift(rec);saveStore(list);return rec;
}

function download(text,type,name){
 const url=URL.createObjectURL(new Blob([text],{type})),link=document.createElement('a');
 link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);
}

function restart(){a={};i=0;sample=false;result=null;started=Date.now();ask()}
by('home').onclick=()=>by('reset').showModal();
by('reset').onclose=()=>{if(by('reset').returnValue==='yes')restart();by('reset').returnValue=''};
by('archive').onclick=()=>showArchive();
by('clear').onclose=()=>{if(by('clear').returnValue==='yes'){saveStore([]);picked=[];showArchive()}by('clear').returnValue=''};

function form(q){
 let k=q.id,b=a[k],before='',options=D[q.options];
 if(k==='company'){
  before=`<label>企业名称或简称<input id="company" maxlength="40" placeholder="例如：江城包装厂（请勿填写真实客户隐私）" value="${esc(b?.name||'')}" autocomplete="off"></label><label>所属行业</label>`;
  options=D.INDUSTRIES;
 }
 if(k==='pains'){let f=E.painOptions(a.company.industry);options=f.relevant.concat(f.others)}
 const btns=options.map(o=>{
  const on=k==='company'?b?.industry===o.id:k==='budget'?b?.tier===o.id:Array.isArray(b)?b.includes(o.id):o.id===b;
  return `<button type="button" data-opt="${o.id}" aria-pressed="${on}">${k==='pains'&&on?b.indexOf(o.id)+1+' · ':''}${esc(o.label)}</button>`
 }).join('');
 return before+`<div class="options ${k==='company'?'industries':''}">${btns}</div>`+
  (k==='pains'?`<label>补充实际困难（选填）<input id="painNote" type="text" value="${esc(a.painNote||'')}" maxlength="200" placeholder="例如：来料质检记录散落在纸上，异常追溯很慢"></label>`:'')+
  (k==='budget'?`<label>或直接填预算上限（万元）<input id="limit" min=".1" max="99999" step=".1" type="number" value="${b?.custom||''}" placeholder="例如 12.5"></label>`:'')+
  `<p id="guard" class="guard" role="status" hidden></p>`;
}
function guard(){
 const g=by('guard');if(!g)return;
 const w=E.inspectInput({company:a.company,painNote:a.painNote});
 g.hidden=!w.length;g.textContent=w.length?'红线提示：'+w.map(x=>x.text).join(' '):'';
}
function valid(){
 const n=by('next');if(!n)return;
 n.disabled=!E.isAnswered(qs[i].id,a)||(by('limit')&&!by('limit').validity.valid);
 if(by('rebuild'))by('rebuild').disabled=n.disabled;
}
function ask(){
 result=null;
 const q=qs[i],last=i===qs.length-1,complete=E.firstUnanswered(a)<0;
 app.innerHTML=`<div class="workspace">
 <aside><div class="art"><div class="arc"></div><div class="arc arc2"></div><div class="arttext">企业诊断访谈 · ≤10 问<h1>${String(i+1).padStart(2,'0')}<small> / ${qs.length}</small></h1><div class="progress"><div style="width:${E.answeredCount(a)/qs.length*100}%"></div></div></div></div>
 <div class="steps">${topics.map((t,n)=>`<button data-step="${n}" class="${n===i?'now':''}" ${n!==i&&!E.isAnswered(qs[n].id,a)?'disabled':''}><em>${n===i?'●':E.isAnswered(qs[n].id,a)?'✓':String(n+1).padStart(2,'0')}</em>${t}<small>${esc(E.answerText(qs[n].id,a))}</small></button>`).join('')}</div></aside>
 <div class="stage">
 <article>
 ${i?`<div class="previous"><div>上一问 · ${topics[i-1]}</div><div class="answer">${esc(E.answerText(qs[i-1].id,a))}</div><p>${esc(E.ack(qs[i-1].id,a))}</p></div>`:''}
 <div class="byline"><i>知</i> 诊断顾问　/　${topics[i]}</div><h2>${esc(E.questionTitle(q,a))}</h2><p>${esc(q.hint)}</p>
 <form id="intake"><div id="fields">${form(q)}</div><div class="bottom">${i?'<button type="button" id="prev">上一步</button>':'<span>仅用于本次报告，请勿输入敏感资料。</span>'}
 <div>${!last&&complete?'<button type="button" id="rebuild">更新报告</button>':''}<button id="next" class="blue" type="submit">${last?'生成报告':'下一步'}　→</button></div></div></form></article>
 <div class="samplehead">快速体验 <small>载入一家虚构企业，直接查看报告</small></div>
 <div class="samples">${D.SAMPLES.map((s,j)=>`<button data-sample="${j}"><span>0${j+1}　/　${['制造','餐饮','物业'][j]}</span><b>${s.short} ↗</b><small>${['报价、质检与设备维修','订货、投诉与门店培训','报修、收费与业主咨询'][j]}</small></button>`).join('')}</div></div></div>`;
 by('intake').onsubmit=e=>{e.preventDefault();if(by('next').disabled)return;if(last){sample=false;finish()}else{i++;ask();window.scrollTo(0,0)}};
 valid();guard();
}

/* ---------- 报告视图：实时调整 + 红线自检 + 导出 ---------- */
function opts(list,cur){return list.map(o=>`<option value="${o.id}" ${o.id===cur?'selected':''}>${esc(o.label)}</option>`).join('')}
function tunePanel(){
 const n=E.normalize(a),bud=n.budget.custom?'custom':n.budget.tier;
 return `<div class="tune" id="tune"><div class="tune-row">
 <label>行业<select data-tune="industry">${opts(D.INDUSTRIES,n.company.industry)}</select></label>
 <label>企业规模<select data-tune="size">${opts(D.SIZES,n.size)}</select></label>
 <label>数据成熟度<select data-tune="data">${opts(D.DATA_LEVELS,n.data)}</select></label>
 <label>首要痛点<select data-tune="pain">${opts(D.PAINS,n.pains[0])}</select></label>
 <label>预算区间<select data-tune="budget">${opts(D.BUDGETS,bud)}${n.budget.custom?`<option value="custom" selected>自填 ${n.budget.custom} 万元</option>`:''}</select></label>
 <label>内控要求<select data-tune="compliance">${opts(D.COMPLIANCE,n.compliance)}</select></label></div>
 <form id="tuneForm" class="tune-text"><input id="tuneInput" maxlength="120" autocomplete="off" placeholder="用一句中文修改：如“改成零售连锁 60 人，预算 8 万，须私有化部署”"><button type="submit">重算</button></form>
 <div id="tuneMsg" class="tune-msg" role="status"></div></div>`;
}
function finish(){
 const remain=E.firstUnanswered(a);
 if(remain>=0){i=remain;ask();return}
 app.innerHTML=`<div class="actions"><button id="edit">← 修改回答</button><select id="jump" aria-label="跳至报告章节"><option>报告摘要</option><option>现状诊断</option><option>三项建议</option><option>分期实施</option><option>价格复算</option><option>规则依据</option><option>红线自检</option></select><div><button id="save">存档</button><button id="exportMd">MD</button><button id="exportJson">JSON</button><button id="print">打印</button><button class="blue" id="download">下载报告 ↓</button></div></div>${tunePanel()}<iframe title="企业诊断报告" id="report" sandbox="allow-same-origin allow-modals"></iframe>`;
 const frame=by('report');
 by('jump').onchange=e=>{
   const n=e.target.selectedIndex,doc=frame.contentDocument;
   if(n===0)frame.contentWindow.scrollTo(0,0);
   else doc.querySelectorAll('section.sec')[n]?.scrollIntoView({block:'start'});
 };
 finishBindTune();
 refresh();window.scrollTo(0,0);
}
function syncTune(){const t=by('tune');if(t)t.outerHTML=tunePanel();finishBindTune()}
function finishBindTune(){
 by('tuneForm').onsubmit=e=>{
  e.preventDefault();const t=by('tuneInput').value.trim();if(!t)return;
  const r=E.applyEdit(a,t);
  if(!r.changed.length){status('未识别到可修改的字段，可写行业、人数、预算（万）、数据在哪、痛点或“私有化 / 脱敏 / 云端”。',true);return}
  a=r.answers;sample=false;syncTune();refresh('已按中文描述重算：'+r.changed.join('、'));
 };
}
function status(msg,warn){const m=by('tuneMsg');if(m){m.textContent=msg;m.classList.toggle('warn',!!warn)}}
function refresh(note){
 result=E.diagnose(a,{sample,elapsedSec:Math.round((Date.now()-started)/1000)});
 const html=report(result),chk=DiagReport.selfCheck(result);
 const full=E.scanRedline(DiagReport.stripTags(html)),shell=DiagReport.auditHtml(html);
 const ok=chk.passed&&full.ok&&shell.ok;
 const t=result.totals;
 status((note?note+'；':'')+`三项建议：${result.agents.map(x=>x.name).join(' / ')} · 首年 ${E.wanRange(t.totalLo,t.totalHi)}（${E.ESTIMATE_BASIS}） · 红线自检${ok?'通过 ✓':'存在待处理项'}`+(chk.inputWarnings.length?' · '+chk.inputWarnings.join(' '):''),!ok||chk.inputWarnings.length>0);
 const frame=by('report');
 if(frame)frame.srcdoc=html.replace('</head>','<style>.dl-bar{display:none!important}</style></head>');
}
function tune(key,v){
 const n=E.normalize(a);
 a.company={...(a.company||{}),name:a.company?.name||n.company.name};
 if(key==='industry'){a.company.industry=v;a.pains=n.pains}
 if(key==='size')a.size=v;
 if(key==='data')a.data=v;
 if(key==='pain')a.pains=[v].concat(n.pains.filter(x=>x!==v)).slice(0,3);
 if(key==='budget'&&v!=='custom')a.budget={tier:v,custom:null};
 if(key==='compliance')a.compliance=v;
 sample=false;refresh('已重算：'+{industry:'行业',size:'企业规模',data:'数据成熟度',pain:'首要痛点',budget:'预算区间',compliance:'内控要求'}[key]);
}

/* ---------- 存档与跨案例对比 ---------- */
function showArchive(){
 result=null;
 const list=loadStore();
 picked=picked.filter(id=>list.some(x=>x.id===id));
 if(!picked.length)picked=list.slice(0,3).map(x=>x.id);
 const sel=picked.map(id=>list.find(x=>x.id===id)).filter(Boolean);
 app.innerHTML=`<section class="arch"><div class="arch-head"><div><h2>诊断存档与跨案例对比</h2><p>存档只保存在本机浏览器，不上传；勾选最多 3 份对比雷达、预算与工期。</p></div>
 <div class="arch-tools"><button id="loadSamples" class="blue">一键载入 3 家样例</button><button id="importJson">导入 JSON 档案</button><button id="clearAll">清空存档</button><button id="backWork">← 返回诊断</button><input id="importFile" type="file" accept=".json,application/json" hidden></div></div>
 <div class="arch-list">${list.length?list.map(x=>`<div class="rec"><label><input type="checkbox" data-pick="${esc(x.id)}" ${picked.includes(x.id)?'checked':''}><span><b>${esc(x.company)}</b>${x.sample?' <em>样例</em>':''}<small>${esc(x.industryLabel)} · ${esc(x.sizeLabel)} · 准备度 ${x.overall} · 首年 ${E.wanRange(x.totalLo,x.totalHi)} · ${esc(x.date)}</small></span></label><div><button data-open="${esc(x.id)}">打开</button><button data-del="${esc(x.id)}" aria-label="删除">删除</button></div></div>`).join(''):'<p class="empty">暂无存档。生成报告后点“存档”，或一键载入 3 家虚构样例企业。</p>'}</div>
 <div class="cmpwrap" id="cmp">${DiagReport.renderCompare(sel)}</div></section>`;
 by('importFile').onchange=e=>{
  const f=e.target.files[0];if(!f)return;const rd=new FileReader();
  rd.onload=()=>{try{const j=JSON.parse(rd.result);if(!j||!j.answers||!j.answers.company)throw new Error('bad');const r=E.diagnose(j.answers,{sample:!!(j.meta&&j.meta.sample)});const rec=archive(r);picked=[rec.id].concat(picked).slice(0,3);showArchive()}catch(err){alert('无法识别该 JSON：需为本工具导出的诊断档案。')}};
  rd.readAsText(f,'utf-8');
 };
 window.scrollTo(0,0);
}
function loadSamples(){
 const ids=D.SAMPLES.map(s=>archive(E.diagnose(s.answers,{sample:true})).id);
 picked=ids;showArchive();
}

app.addEventListener('change',e=>{
 const t=e.target;
 if(t.dataset.tune){tune(t.dataset.tune,t.value);return}
 if(t.dataset.pick){
  const id=t.dataset.pick;
  if(t.checked){picked=picked.filter(x=>x!==id).concat(id);if(picked.length>3)picked.shift()}else picked=picked.filter(x=>x!==id);
  showArchive();
 }
});
app.oninput=e=>{
 const v=e.target.value;
 if(e.target.id==='company'){a.company={...a.company,name:v}}
 if(e.target.id==='painNote')a.painNote=v;
 if(e.target.id==='limit'){
  a.budget={custom:v?Number(v):null};
  document.querySelectorAll('[data-opt]').forEach(b=>b.setAttribute('aria-pressed','false'));
 }
 if(e.target.id==='company'||e.target.id==='painNote')guard();
 valid();
}
app.onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 const {step,opt,sample:s,open,del}=b.dataset;
 if(s!=null){a=structuredClone(D.SAMPLES[s].answers);started=Date.now();sample=true;finish();return}
 if(b.id==='download'){download(report(result),'text/html;charset=utf-8',DiagReport.fileName(result));return}
 if(b.id==='exportMd'){download(DiagReport.toMarkdown(result),'text/markdown;charset=utf-8',DiagReport.fileName(result).replace(/\.html$/i,'.md'));return}
 if(b.id==='exportJson'){download(DiagReport.toJSON(result),'application/json;charset=utf-8',DiagReport.fileName(result).replace(/\.html$/i,'.json'));return}
 if(b.id==='print'){by('report').contentWindow.print();return}
 if(b.id==='save'){archive(result);b.textContent='已存档 ✓';setTimeout(()=>{if(b.isConnected)b.textContent='存档'},1500);return}
 if(b.id==='loadSamples'){loadSamples();return}
 if(b.id==='importJson'){by('importFile').click();return}
 if(b.id==='clearAll'){by('clear').showModal();return}
 if(b.id==='backWork'){if(E.firstUnanswered(a)<0)finish();else ask();return}
 if(open!=null){const rec=loadStore().find(x=>x.id===open);if(rec){a=structuredClone(rec.answers);sample=!!rec.sample;started=Date.now();finish()}return}
 if(del!=null){saveStore(loadStore().filter(x=>x.id!==del));picked=picked.filter(x=>x!==del);showArchive();return}
 if(b.id==='edit'){i=0;started=Date.now();ask();return}
 if(b.id==='rebuild'){sample=false;finish();return}
 if(b.id==='prev'||step!=null){i=step!=null?Number(step):i-1;ask();window.scrollTo(0,0);return}
 if(!opt)return;
 const q=qs[i],k=q.id;
 if(k==='company')a.company={...a.company,industry:opt};
 else if(k==='budget')a.budget={tier:opt,custom:null};
 else if(q.type==='multi'){
   let l=a[k]||[];
   if(l.includes(opt))l=l.filter(x=>x!==opt);
   else if(opt==='none')l=['none'];
   else if(l.length>=q.max){b.textContent='已选满，请先取消一项';setTimeout(()=>{if(b.isConnected)by('fields').innerHTML=form(q)},950);return}
   else l=l.filter(x=>x!=='none').concat(opt);
   a[k]=l;
 }else a[k]=opt;
 by('fields').innerHTML=form(q);valid();guard();
}
restart();
window.__DiagApp={
 getAnswers:()=>structuredClone(a),
 getResult:()=>result,
 syncAndFinish:(nextAnswers,isSample)=>{a=structuredClone(nextAnswers||{});sample=!!isSample;started=Date.now();finish();},
 syncAndAsk:(nextAnswers,stepIdx)=>{a=structuredClone(nextAnswers||{});sample=false;i=typeof stepIdx==='number'?stepIdx:Math.max(0,E.firstUnanswered(a));started=Date.now();ask();},
 showArchive,loadSamples
};
