const assert=require('node:assert/strict'),path=require('path');
const E=require(path.resolve(__dirname,'../assets/engine.js')),d=E.data;
let tested=0;
function close(a,b){assert(Number.isFinite(a)&& Math.abs(a-b)<.01,a+' vs '+b)}
function check(s,show=false){
 let a=E.diagnose(s);
 assert.equal(a.agents.length,3);assert.equal(new Set(a.agents.map(x=>x.name)).size,3);
 assert.ok(a.totals.totalLo<=a.totals.totalHi && a.totals.totalLo>0);
 assert.ok(!E.findPromise(a.summary));
 const r=d.DEFAULT_RATES;
 const isPrivate=s.compliance==='private';
 for(let k of ['lo','hi']){
   let c=k==='lo'?'Lo':'Hi',totalBuild=0,annual=isPrivate?r.server[k]*12:0;
   for(const line of a.common.lines)totalBuild+=r.roles[line.role][k]*line[k];
   for(const ag of a.agents){
    const {cost}=ag;
    const sum=cost.lines.reduce((v,x)=>v+r.roles[x.role][k]*x[k],0); close(sum,cost['build'+c]);totalBuild+=sum;
    const templ=d.TEMPLATES.find(x=>x.id===ag.tplId),size=d.SIZES.find(x=>x.id===s.size);
    const usage=Math.round(templ.usage.calls*size.factor)*templ.usage.tokens/1e6;
    let sub=isPrivate?0:12*(r.platform[k]+r.tokenPrice[k]*usage);
    close(sub,cost['year'+c]);annual+=sub;
   }
   const result=totalBuild*(1+r.contingency.value/100)+annual;
   close(result,a.totals['total'+c]);
   close(result,a.plan.phases.reduce((x,p)=>x+p[k],0));
 }
 assert.equal(a.budget.fits,a.totals.totalHi<=a.budget.max);
 assert.ok(a.plan.phases.every(p=>p.hiOver===(p.hi>a.budget.max)));
 if(show)console.log(a.company.name||a.company,a.totals.totalLo,a.totals.totalHi,a.plan.phases.length,a.plan.phases[0].over);
 tested++;
}
const test=require('node:test');
test('复算三家企业以及各类规模、数据、合规与人力组合的费用',()=>{
for(const s of d.SAMPLES){
 check(s.answers,true);
 for(let compliance of d.COMPLIANCE)for(let size of d.SIZES)for(let data of d.DATA_LEVELS)for(let team of d.TEAMS){
   check({...s.answers,compliance:compliance.id,size:size.id,data:data.id,team:team.id})
 }
}
console.log(tested+' price checks passed')

});
const R=require('../assets/report');
test('样例完整并可独立打开，三项不同建议，不承诺收益',()=>{
 assert.equal(d.SAMPLES.length,3);
 for(const s of d.SAMPLES){
  const a=E.diagnose(s.answers,{sample:true});
  const text=R.renderDocument(a);
  assert(!text.includes('undefined')&&!text.includes('NaN'));
  assert(!/<script|<link|src=["']https?:/i.test(text));
  assert.ok(text.includes(s.answers.company.name));
  assert.equal(E.findPromise(text.replace(/<[^>]+>/g,' ')),null);
  for(const ag of a.agents){
   assert.ok(text.includes(ag.name));
   for(const k of ['inputs','outputs','workflow','review','acceptance'])assert(ag[k].length>0);
  }
  assert.equal(a.plan.phases[0].hiOver,text.includes('上限超预算</span></div></div></div><p class="lead">')||text.includes('先做脱敏样本验证'));
 }
});
test('十问逐项判定，现场修改预算与行业会重算',()=>{
 const a={};
 assert.equal(d.QUESTIONS.length,10);
 for(const [i,q] of d.QUESTIONS.entries()){
  assert.equal(E.firstUnanswered(a),i);a[q.id]=d.SAMPLES[0].answers[q.id]
 }
 assert.equal(E.firstUnanswered(a),-1);
 const first=E.diagnose(a);
 assert(first.budget.fits);
 const low=E.diagnose({...a,budget:{custom:3}});
 assert(!low.budget.fits&&low.plan.phases[0].hiOver);
 assert.equal(low.budget.max,30000);
 const next=E.diagnose(d.SAMPLES[1].answers);
 assert.notDeepEqual(first.agents.map(x=>x.tplId),next.agents.map(x=>x.tplId));
});
test('公司名称以普通文本显示',()=>{
 let a=structuredClone(d.SAMPLES[0].answers);
 a.company.name='<b>演示新厂</b>';
 assert(!R.renderDocument(E.diagnose(a)).includes(a.company.name));
});
