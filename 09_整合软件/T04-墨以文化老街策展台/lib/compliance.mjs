import fs from 'node:fs';
import path from 'node:path';
import { art } from './craft.mjs';
import { check, csv, find, id, now, root, sha, str } from './common.mjs';
import { appendMark, fields, inspect, metadata, scanCopyrightRedlines } from './image.mjs';

const sampleDir=path.join(root,'samples');
export const samples=fs.readdirSync(sampleDir).filter(n=>/\.(png|jpe?g|svg)$/i.test(n)).sort();
const byteKeys=['base64','image','imageBase64','fileBase64','dataUrl'];
export function removalIntent(body,route='') {
  const json=JSON.stringify(body,(k,v)=>byteKeys.includes(k)&&typeof v==='string'&&v.length>80?undefined:v);
  return /strip|remove|erase|delete|overwrite|wipe|clear(?:mark|meta)|去水印|去标|洗稿|(?:删|去除|去掉|抹|擦|覆盖|覆写|改写|移除|清除|隐藏|消除|替换|清空).{0,16}(?:标|水印|元数据|作者|署名|metadata|aigc|producer)/i
    .test((route+json).normalize('NFKC').replace(/[\s\p{Cf}._-]/gu,''));
}
function analyse(bytes,meta) {
  try {
    const {metadata_texts, ...result}=inspect(bytes,null,false,meta);
    return {...result,sha256:sha(bytes),bytes:bytes.length,code:result.classification.code};
  } catch(e) {
    if(e.status===403)throw e;
    check(false,'无法解析原件，请检查 PNG、JPEG 或 SVG 文件结构和大小',422);
  }
}
function source(db,b) {
  const uploads=byteKeys.filter(k=>b[k]!=null);
  const parentKey=b.inspectionId??b.assetId;
  check([b.craftProjectId,b.sampleName,parentKey].filter(Boolean).length+uploads.length===1,'请指定唯一原件');
  if(parentKey){
    const row=find(db.data.ledger,parentKey);
    const meta={...row.meta};
    for(const [field,limit] of [['source',200],['license',120],['declaration',240]]){
      if(!meta[field])meta[field]=str(b[field],limit);
    }
    return {bytes:db.vault(row),meta,origin:row.origin,parentId:row.id};
  }
  let bytes,origin,name,credit,license;
  if(b.craftProjectId){
    const project=find(db.data.projects,b.craftProjectId);
    const {variant='line',product='postcard'}=b;
    bytes=art(project,variant,product,'png',b.implicit===true,db);
    const st=project.variants.find(v=>v.id===variant);
    origin={craftProjectId:project.id,buildingId:project.buildingId,guideRef:project.guideRef,variant,product};
    name=project.theme;
    credit=st?.artModel?`墨以文化 · ${st.artModel} · AI辅助生成`:'墨以文化 · AI辅助生成';license='原创AI辅助生成 · 版权归属墨以文化';
  }else if(b.sampleName){
    check(samples.includes(b.sampleName),'未知样本',404);
    name=b.sampleName;
    bytes=fs.readFileSync(path.join(sampleDir,name));
    origin={sampleName:name};
    credit='自制程序绘图';license='自有样本';
  }else {
    const raw=b[uploads[0]];
    check(typeof raw==='string','缺少原始文件');
    const data=raw.replace(/^data:image\/(?:png|jpe?g|svg\+xml);base64,/i,'');
    check(/^[a-z0-9+/]+={0,2}$/i.test(data),'Base64 格式错误');
    bytes=Buffer.from(data,'base64');
    check(bytes.length<=8*1024*1024+65536,'文件超过上限',413);
    name='上传作品';origin={upload:true};
  }
  const meta={name:str(b.name??b.fileName??name,120,true),source:str(b.source??credit,200),
    license:str(b.license??license,120),declaration:str(b.declaration??b.notes,240)};
  return {bytes,meta,origin,parentId:null};
}
export function processFile(db,b,action='inspect') {
  const src=source(db,b);
  const {meta,origin,parentId}=src;
  let bytes=src.bytes;
  const original=analyse(bytes,meta);
  const key=id('asset');
  const stamp=action==='stamp';
  if(stamp){
    check(!original.protected,'已有标识，只读保护，禁止覆盖',403);
    check(original.code!=='HIGH_RISK_BLOCKED','高风险素材禁止补标',403);
    check(b.owned!==false,'仅限有权处理的原件',403);
    const record=metadata(str(b.producer??'墨以文化',96,true),key);
    const custom=b.record??b.metadata??{};
    check(custom&&typeof custom==='object'&&!Array.isArray(custom));
    for(const field of fields)if(Object.hasOwn(custom,field))record[field]=str(custom[field],128);
    check(['1','2','3'].includes(record.Label)&&record.ContentProducer&&record.ProduceID,'标识字段无效');
    check(!scanCopyrightRedlines(Object.values(record)).length,'标识内容涉及版权风险',403);
    const options={PNG:['iTXt','tEXt','zTXt'],JPEG:['COM','APP1'],SVG:['metadata']};
    const placement=b.placement??options[original.format][0];
    check(options[original.format].includes(placement),'标识容器不匹配');
    try {bytes=appendMark(bytes,record,placement);} catch(e) {
      if(e.status===403)throw e;
      check(false,'追加标识或原字节读回失败',422);
    }
  }
  const result=stamp?analyse(bytes,meta):original;
  const approvedForEvent=b.approvedForEvent===true;
  if(approvedForEvent){
    check(result.code==='COMPLIANT_PASS'||(result.code==='ORIGINAL_VERIFIED'&&result.visible===false&&!result.protected),'仅可入库已通过自查的作品',422);
    check(meta.source&&meta.license,'须登记素材来源和许可后入库',422);
  }
  const row={id:key,at:now(),action,parentId,meta,origin,...result,approvedForEvent,
    originalSha256:original.sha256,original:stamp?original:undefined,
    downloadUrl:`api/compliance/vault/${key}/download`};
  db.vault(row,bytes);
  db.append('ledger',row);
  return row;
}
// 预期标签来自原样本生成器的四个分组，仅在原字节检测完成后参与计分。
export function batchSamples() {
  const rows=samples.map(sampleName=>{
    const result=analyse(fs.readFileSync(path.join(sampleDir,sampleName)),{});
    const index=Number(/^江岸-(\d+)\./.exec(sampleName)?.[1]);
    const expected=index>=1&&index<=24?{visible:index<=12,implicit:index<=6||index>=13&&index<=18}:null;
    return {sampleName,...result,expected,correct:expected?expected.visible===result.visible&&expected.implicit===result.implicit:null};
  });
  const correct=rows.filter(r=>r.correct).length,total=rows.length,scored=rows.filter(r=>r.expected).length;
  return {rows,total,scored,correct,accuracy:scored?correct/scored:0};
}
export function ledgerCsv(ledger) {
  return csv([['登记编号','时间','动作','作品','来源','许可','项目','原件SHA256','文件SHA256','显式','隐式','分类','活动过审','地标','导览版次','引用出处',...fields],
    ...ledger.map(r=>[r.id,r.at,r.action,r.meta.name,r.meta.source,r.meta.license,r.origin.craftProjectId,r.originalSha256,r.sha256,
      r.visible,r.implicit,r.code,r.approvedForEvent,r.origin.buildingId,r.origin.guideRef?.editionId,r.origin.guideRef?.citations.join("、"),...fields.map(k=>r.record?.[k])])]);
}
