import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_COPY,assertCopy} from '../lib/copy.mjs';
import {generateCampaign} from '../lib/campaign.mjs';
import {evaluateCopyLocally} from '../lib/judge.mjs';
import {copyMenu,storeClaims} from '../lib/store-facts.mjs';

const menu=()=>structuredClone(DEFAULT_COPY);
test('内置价签跟随分币精度和多次改价，手写金额不一致保留原稿',()=>{
  const a=menu();
  a.menu.sections[0].items[0].price=19.75;
  assertCopy(a);
  assert.match(a.xhs.post.body,/19\.75 元/);
  const b=structuredClone(a);
  b.menu.sections[0].items[0].price=21;
  assertCopy(b,a);
  assert.match(b.xhs.cards[0].subtitle,/21 元/);
  b.xhs.post.body='招牌鱼籽炸酱面十九块五一碗，图片为AI辅助生成。';
  assert.throws(()=>assertCopy(b,a),e=>e.status===422);
  assert.match(b.xhs.post.body,/十九块五/);
});

test('核价、营业时段、套餐、销量与售罄状态均取自当前门店',()=>{
  const copy=menu();copy.store.hours='06:30-15:00';
  const audit=text=>evaluateCopyLocally({text:text+'。图片为AI辅助生成。'},copy);
  const ok=audit('麻酱热干面十元一碗，营业时间06:30至15:00');
  assert.equal(ok.decision,'COPY_APPROVED');
  for(const text of ['营业时间07:00-18:00','主推雪梨奶茶','招牌鱼籽炸酱面十八块五','鱼籽双人餐四十元','全天营业','买二送一','月售两万份']){
    const v=audit(text);
    assert.notEqual(v.decision,'COPY_APPROVED',text);
    assert.equal(v.needs_human_review,true);
    assert.deepEqual(storeClaims(v.rewritten_copy,copyMenu(copy),copy.store).hits,[]);
  }
  copy.menu.sections[0].items[3].stock=0;
  assert.ok(audit('晨起双人餐').risk_flags.includes('store_stock'));
});

test('创意模型仅改视觉，忽略自造菜价、联系方式和促销，超时保留本地可复核候选',async()=>{
  const copy=menu();copy.store.hours='06:30-15:00';
  const previous=structuredClone(copy);
  const args={prompt:'不要热干面，改推冰镇酸梅汤，春分青绿，买二送一，联系人周师傅',dryRun:true};
  const work=async(id,payload)=>{
    assert.equal(id,'20');
    assert.doesNotMatch(JSON.stringify(payload.input),/周师傅|联系人|买二送一/);
    return {ok:true,data:{visualTheme:{palette:{bg:'#336699'},promoBadge:'半价'},
      poster1:{dish:'海鲜拌粉',priceItem:'fake'},xhs:{post:{body:'免单，三元一碗'}}}};
  };
  const r=await generateCampaign(args,{currentCopy:copy,work});
  assert.equal(r.visualTheme.palette.bg,'#336699');
  assert.equal(r.copy.poster1.priceItem,'plum');
  assert.match(r.copy.xhs.post.body,/冰镇酸梅汤 6 元/);
  assert.match(r.copy.xhs.post.body,/06:30-15:00/);
  assert.doesNotMatch(JSON.stringify(r.copy),/半价|海鲜拌粉|免单|联系人|周师傅|买二送一/);
  assert.ok(r.facts.warnings.length);
  const local=await generateCampaign(args,{currentCopy:copy,work:()=>new Promise(()=>{}),timeoutMs:10});
  assert.equal(local.fallback_used,true);
  assert.equal(local.copy.poster1.priceItem,'plum');
  assert.deepEqual(copy,previous);
});

test('价格放在菜名前时按相应菜品逐项核价，禁止错配与套用原活动',()=>{
  const c=menu(),rows=copyMenu(c);
  const result=storeClaims('十元一碗麻酱热干面，十二元一份三鲜豆皮',rows,c.store);
  assert.deepEqual(result.hits,[]);
  assert.deepEqual(result.checkedPrices,['hot-dry','doupi']);
  const wrong=storeClaims('十元一碗麻酱热干面，十元一份三鲜豆皮',rows,c.store);
  assert.ok(wrong.hits.some(h=>h.category==='price'&&h.label.includes('三鲜豆皮')));
});
