import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {classifyReview,extractDishes} from '../src/classifier.mjs';
import {reviewEvidence} from '../src/review-evidence.mjs';
import {generateReplyDraft} from '../src/replyGenerator.mjs';
import {validateAiDraftCandidate} from '../src/aiDraft.mjs';
import {ReviewStore} from '../src/store.mjs';

test('菜名要看原话和改口，不把没点的菜或否定的投诉写进答复',()=>{
  const content='我没点招牌鱼籽炸酱面，实际点了三鲜豆皮。餐盒没有洒，但没给筷子。';
  assert.deepEqual(extractDishes(content),['三鲜豆皮']);
  assert.deepEqual(reviewEvidence(content).map(x=>x.topic),['漏送错配']);
  const {draft}=generateReplyDraft({content},classifyReview(content,2),{variantSeed:3});
  assert.match(draft,/错配|餐具/);
  assert.doesNotMatch(draft,/炸酱面|洒漏|已经|退款/);
  const praise='没有异物，没漏汤，送得也不慢，味道不错！';
  assert.deepEqual(reviewEvidence(praise),[]);
  assert.equal(classifyReview(praise,5).sentiment,'positive');
  const noDish='服务态度敷衍，问了两次没人理。';
  assert.doesNotMatch(generateReplyDraft({content:noDish},classifyReview(noDish,1)).draft,/炸酱面|热干面|已处理/);
});

test('智能回复保留可核查问题，拒绝凭空补菜、补偿和处理结论',()=>{
  const review={content:'包装袋渗油，袋底都湿了，别的都好。'};
  const valid='抱歉让您费心了，关于袋底渗油，我们会复查餐盒封口和装袋方式。';
  assert.equal(validateAiDraftCandidate(valid,{review}).ok,true);
  for(const candidate of [valid+'下次试试海鲜龙虾。',valid+'已给您退款。',valid+'给您送一张优惠券。',
    '麻烦您先把卤蛋留下，我们会核实餐盒渗油的情况。','抱歉让您费心，渗油是因为已经查明后厨新换了包装。']){
    assert.equal(validateAiDraftCandidate(candidate,{review}).ok,false,candidate);
  }
});

test('草稿更新后旧确认失效，确认只写入店内记录，重读仍可核对',async t=>{
  const dir=mkdtempSync(fileURLToPath(new URL('./.reviews-',import.meta.url)));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,'reviews.json'),store=new ReviewStore(path);
  const review=await store.addReviewAsync({rating:2,content:'馄饨汤洒了，盒盖也开了。',preferLocal:true});
  assert.equal(store.toCustomerReview(review).sentReply,'');
  const body={ownerConfirmed:true,draftHash:review.draftHash};
  assert.equal(store.confirmAndSend(review.id,{...body,ownerConfirmed:false}).error,'OWNER_CONFIRM_REQUIRED');
  const updated='对不起，馄饨的汤洒了给您添了麻烦。我们会逐一检查盒盖和装袋方式。';
  store.updateDraftForReview(review.id,updated,'sincere');
  assert.ok(store.confirmAndSend(review.id,body).error);
  const current=store.getReviewRecord(review.id);
  const sent=store.confirmAndSend(review.id,{ownerConfirmed:true,draftHash:current.draftHash});
  assert.equal(sent.review.delivery,'store_only');
  assert.equal(new ReviewStore(path).getReviewRecord(review.id).sentReply,updated);
});
