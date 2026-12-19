import test from 'node:test';
import assert from 'node:assert/strict';
import {coach} from '../lib/coach.mjs';
import {describeStep, localQuestion, letterWords} from '../public/interview.js';
import {composeLetterDraft} from '../public/letter-draft.js';
import {generateCommemorativeSvg} from '../public/letter-art.js';

const answers = {step1_moment:'窗前落着小雨。',step2_smallThing:'上周爷爷教我骑车。',step3_keywords:['勇气'],step4_question:'愿你依旧有自己的时间'};
test('只传可选角度与结构开关，恶意附加内容与未知角度不出站', async()=>{
  const privateValue = '紫雾岛见面';
  const shape=describeStep(2,answers.step2_smallThing);
  assert.equal(shape.action,true);
  let seen;
  const result=await coach({...shape,letterText:privateValue,where:privateValue,
    previous:privateValue,feeling:privateValue},async(id,params)=>{
    seen=JSON.stringify(params);
    assert.equal(id,'33');
    assert.equal(params.input.feeling,false);
    return {ok:true,data:{focus:'sense',question:'你还记得当时听见了什么声音吗？'}};
  });
  assert.equal(result.usedAi,true);
  assert.ok(!seen.includes(privateValue) && !seen.includes('爷爷'));
  assert.equal(result.focus,'sense');
});
test('越界、索取联系方式、模型故障与已问过的问题都使用安全的下一问',async()=>{
  const shape=describeStep(1,'今天我在图书馆');
  const first=localQuestion(shape);
  for (const response of [
    {focus:'place',question:'你还记得当时在哪里吗？'},
    {focus:'feeling',question:'你愿意告诉我你的电话吗？'},
    {focus:'feeling',question:'<html>'},
    {focus:'sense',question:'你听见了什么声音吗？'}, null,
  ]) {
    const result=await coach({...shape,previous:'sense'},async()=>{
      if (!response) throw Error();
      return {ok:true,data:response};
    });
    assert.equal(result.usedAi,false);
    assert.notEqual(result.question,first);
  }
});
test('候选词取自原句，不带凭据和自造关键词，陈述结尾不强加问号',()=>{
  const words=letterWords({...answers,step1_moment:'账号信息不要发出去'});
  for (const word of words) assert.ok(answers.step2_smallThing.includes(word));
  const draft=composeLetterDraft(answers);
  assert.ok(draft.fullLetter.includes(answers.step4_question+'。'));
  assert.equal(draft.fidelityReport.exactCount,4);
  assert.equal(draft.unlockYear-draft.sealYear,10);
  const art=generateCommemorativeSvg({...draft,authorAlias:'<script>'});
  assert.doesNotMatch(art,/<script>|>时光<\/text>/);
  assert.match(art,/勇气/);
});
