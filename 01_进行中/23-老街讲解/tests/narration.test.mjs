import test from 'node:test';
import assert from 'node:assert/strict';
import {getBuildings} from '../lib/qa.mjs';
import {guideQuery,narrate} from '../lib/narration.mjs';

test('所有馆藏的双语导读及推荐追问均有出处，重听改变角度但不借用外部证据',()=>{
  const buildings=getBuildings();
  assert.ok(buildings.length>=10);
  for (const b of buildings) for (const lang of ['zh','en']) {
    const input={question:b.name[lang],buildingId:b.id,lang};
    const base=guideQuery(input);
    assert.equal(base.unverified,false,b.id);
    assert.equal(base.lang,lang,b.id);
    assert.ok(base.sources.length>0);
    const answer=narrate(base,input);
    const repeat=narrate(base,{...input,repeat:1},{sourceIds:['not-in-archive'],highlight:999});
    assert.notEqual(repeat.answer,answer.answer);
    assert.deepEqual(repeat.sources,answer.sources);
    assert.deepEqual(narrate(base,input),answer);
    for (const question of answer.followUps) {
      const next=guideQuery({...input,question});
      assert.equal(next.unverified,false,question);
      assert.ok(next.sources.length,question);
    }
  }
});

test('已知建筑不能为未知细节背书，未知的复合问题也必须拒答',()=>{
  for (const question of ['巴公房子什么时候完工，建筑师是谁？','巴公房子是不是秦朝的？',
    'Does Bagong House have a secret tunnel?','Who lived on the fourth floor in 1920?']) {
    const input={buildingId:'bagong',question};
    const base=guideQuery(input);
    const result=narrate(base,{...input,repeat:2},{highlight:0,sourceIds:['G-16']});
    assert.equal(result.unverified,true,question);
    assert.match(result.answer,/暂无确切资料|No verified historical record/);
    assert.deepEqual(result.sources,[]);
  }
});

test('筹资、开工、落成和对公众开放分别引用对应的档案',()=>{
  const owner=guideQuery({question:'Who funded Bagong House?'});
  assert.match(owner.answer,/Panoff/i);
  assert.ok(owner.sources.some(s=>s.id==='G-16'));
  assert.match(guideQuery({question:'巴公房子何时开始修建，哪年完工？'}).answer,/1901[\s\S]*1910/);
  const period=guideQuery({question:'江汉关大楼建成和博物馆开放差了多少年？'});
  assert.match(period.answer,/1924[\s\S]*2015[\s\S]*91/);
  assert.ok(period.sources.length>=2);
});

