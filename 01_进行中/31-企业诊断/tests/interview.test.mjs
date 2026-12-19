import {test} from 'node:test';
import assert from 'node:assert/strict';
import E from '../public/assets/engine.js';
import offline from '../assets/engine.js';
import {inferAnswersFromOralText as parse, groundedSuggestion, localDiagnosisReasoner} from '../lib/diagnosis-judge.mjs';

test('口述和问卷共用金额语义，销售额、历史值和假设不进入预算',()=>{
  for(const [sentence,amount] of [
    ['销售额500万，预算5万',5],['预算从20万压到八万',8],['原预算二十万，现在改为八万',8],
    ['预算8000元',0.8],['经费两千五百元',0.25],['经费8.5万元',8.5],
    ['预算还没定，年收入50万',undefined],['如果预算8万呢，先别改',undefined],
    ['我们去年花了两万，目前使用 Excel',undefined],['今年预算15万或者25万',undefined]
  ]){
    assert.equal(parse(sentence).budget?.custom,amount,sentence);
    assert.deepEqual(parse(sentence),E.parseNaturalText(sentence).answers);
  }
  const before={budget:{tier:null,custom:20},size:'xs'};
  const draft=E.parseNaturalText('压到八万',before);
  assert.equal(draft.answers.budget.custom,8);
  assert.equal(before.budget.custom,20);
  assert.deepEqual(draft.changes.map(c=>c.field),['budget']);
  assert.equal(E.parseNaturalText('销售额50万',before).answers.budget.custom,20);
});

test('企业规模在访谈、服务端和离线修改中按相同的人数分档',()=>{
  for(const [phrase,size] of [
    ['有 20 个员工','xs'], ['店里一共20人','xs'], ['21个员工','s'], ['100 位 员工','s'],
    ['１０１名员工','m'], ['300 个 员工','m'], ['301个员工','l']
  ]) {
    const text='我开餐饮门店，'+phrase+'，顾客评价经常回不完，预算3万元';
    const result=parse(text);
    assert.equal(result.size,size,phrase);
    assert.equal(result.budget.custom,3);
    assert.equal(E.parseNaturalText(text).answers.size,size,phrase);
    assert.equal(offline.applyEdit({},text).answers.size,size,phrase);
  }
  for(const text of ['今天接了20个订单','每天接待100人次','预算20人民币','需要20人天','有0个员工']) {
    assert.equal(parse(text).size,undefined,text);
    assert.equal(offline.applyEdit({size:'m'},text).answers.size,'m',text);
  }
});

test('人数不能决定 IT 资源，缺项不能默认当作已填，否定的项目不会混入',()=>{
  const a=parse('我们有12人，有专职IT团队，没有ERP，用Excel。不是报价慢，是排班经常冲突。');
  assert.equal(a.team,'team');
  assert.deepEqual(a.systems,['excel']);
  assert.deepEqual(a.pains,['schedule']);
  assert.equal(a.budget,undefined);
  assert.equal(parse('12人的公司').team,undefined);
  const result=localDiagnosisReasoner({input:'12人，有专职IT团队，年营收500万，准备了解大模型'});
  assert.ok(result.needs_human_review);
  assert.ok(!result.risk_flags.includes('no_dedicated_it'));
  assert.ok(!result.risk_flags.includes('over_investment_risk'));
  assert.doesNotMatch(result.evidence.join(''),/符合预算|15 万/);
});

test('只接收可回查的选项，忽略模型越权、虚构、凭空补值或覆盖已填值的建议',()=>{
  const options={pains:{schedule:'排班'}};
  const text='本周好几位同事的班撞在一起';
  const ok={field:'pains',id:'schedule',source:'班撞在一起'};
  assert.equal(groundedSuggestion({suggestion:ok},options,text).label,'排班');
  for(const bad of [{field:'budget'},{field:'team'},{source:'公司欠费'},{id:'__proto__'},{source:''},{field:'__proto__'}])
    assert.equal(groundedSuggestion({suggestion:{...ok,...bad}},options,text),null);
});

test('本地附件只参与结构化选项判定，不将原文夹带到企业名和补充说明',()=>{
  const a=E.parseNaturalText('我们叫某某金属厂，手工排班出错，独有附件字串，预算八万元',{},undefined,'')
  assert.equal(a.answers.company?.name,undefined)
  assert.equal(a.answers.painNote,undefined)
  assert.equal(a.answers.budget.custom,8)
  assert.ok(a.answers.pains.includes('schedule'))
  assert.doesNotMatch(JSON.stringify(a.answers),/附件字串|某某金属厂/)
})

test('小店一句话口述可识别店名与“几个人”的规模，少问重复问题',()=>{
  const said='我们是一家3个人的奶茶店，叫小满茶铺，顾客评价回不过来，用微信记账，没有IT，预算5000元，希望一个月内上线';
  const a=E.parseNaturalText(said).answers;
  assert.equal(a.company.name,'小满茶铺');
  assert.equal(a.company.industry,'food');
  assert.equal(a.size,'xs');
  assert.equal(a.budget.custom,0.5);
  assert.ok(E.firstUnanswered(a)>=4,'名称、规模、痛点、工具均已从口述中取得');
  for(const t of ['我们店3个人','小满茶铺，3名店员','店里就我和老婆两个人','店里一共三名店员','5个店员'])
    assert.equal(E.parseNaturalText(t).answers.size,'xs',t);
  assert.equal(offline.applyEdit({size:'m'},'我们店3个人').answers.size,'xs');
  for(const t of ['店名是小满茶铺','我们叫小满茶铺'])assert.equal(E.parseNaturalText(t).answers.company.name,'小满茶铺',t);
  assert.equal(E.parseNaturalText('顾客经常叫外卖，单子太多').answers.company?.name,undefined);
  assert.equal(E.parseNaturalText('有两个人专门做报价').answers.size,undefined);
  assert.equal(E.parseNaturalText('需要20个人天').answers.size,undefined);
});

test('口述规模按完整数字识别，不把分工、客户数或企业形态当作规模和店名',()=>{
  for(const [text,size] of [['全店三十人','s'],['公司有两百三十人','m'],['我们一共三百零一名员工','l'],['我们店里有３个人','xs'],['我们几十人','s']])
    assert.equal(E.parseNaturalText(text).answers.size,size,text);
  for(const text of ['我们是夫妻店','我们是小团队','我们是3个人'])
    assert.equal(E.parseNaturalText(text).answers.company?.name,undefined,text);
  for(const text of ['我们有3个人负责做报价','店里两个人专门做报价','每天有30名顾客'])
    assert.equal(E.parseNaturalText(text).answers.size,undefined,text);
  assert.equal(offline.applyEdit({size:'xs'},'每天有30名顾客').answers.size,'xs');
});
test('首期最低费用超过预算时，先给现有工具试做与验收方法，保留真实估算',()=>{
  for(const engine of [E,offline]){
    const r=engine.diagnose({...engine.data.SAMPLES[1].answers,size:'xs',budget:{tier:null,custom:0.5}});
    assert.ok(r.plan.phases[0].lo>r.budget.max);
    assert.match(r.summary,/超过预算.*暂缓采购.*10 条脱敏样本.*7 天.*人工复核/);
    assert.doesNotMatch(r.summary,/按预算分/);
  }
});
