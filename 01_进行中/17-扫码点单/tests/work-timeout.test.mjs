import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {recommendWithWorkAI} from '../lib/assistant.mjs';

test('配餐默认快速回退，显式等待预算可调且不超过三十秒', async () => {
  const menu=JSON.parse(readFileSync(new URL('../data/menu.json',import.meta.url)));
  for(const [setting,expected] of [[undefined,1150],['24000',24000],['60000',30000]]) {
    let applied;
    const result=await recommendWithWorkAI(menu,{
      question:'两个人堂食，40块以内，不吃辣，免葱蒜',
      env:{SAIG_AI_WORK_TIMEOUT_MS:setting},
      work:async (_,request)=>{applied=request.timeoutMs;return {ok:false};}
    });
    assert.equal(applied,expected);
    assert.equal(result.aiMode,'local-fallback');
    assert.ok(result.cards.every(x=>x.totalCents<=4000));
  }
});
