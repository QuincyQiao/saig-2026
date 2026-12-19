import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server.mjs';
import { validateThemeRequest } from '../src/compliance.mjs';
import { HERITAGE_PRESETS, AIGC_LABEL, AIGC_REGULATION, buildThemeSpec, resolvePalette } from '../src/presets.mjs';
import { generateThreePatterns } from '../src/svg-patterns.mjs';
import { generatePrintPdf } from '../src/pdf-generator.mjs';
import { cmyk } from '../src/print-layout.mjs';
import { testClient } from './http-helper.mjs';

process.env.SAIG_AI_OFFLINE='1';
const prefix='/saig26/run/22/~room/';
const products={postcard:[148,100,3,5],tote_bag:[340,380,5,5],fridge_magnet:[60,80,3,4]};
const styles=['woodcut_engraving','flat_geometric','emblem_pattern'];

async function studio(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'proof22-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const publicDir=path.join(dir,'public');
  fs.cpSync(new URL('../public',import.meta.url),publicDir,{recursive:true});
  async function start() {
    const server=createAppServer({dataDir:dir,publicDir});
    const request=await testClient(server);
    const close=async()=>{if(server.listening) await new Promise(resolve=>server.close(resolve));};
    t.after(close);
    const get=url=>request(prefix+url);
    const post=(url,data)=>request(prefix+'api/'+url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    return {get,post,request,publicDir,close,start};
  }
  return start();
}

test('反代与根路径兼容查询串，静态白名单禁止隐藏文件和符号链接',async t=>{
  const {request,publicDir,get}=await studio(t);
  for(const ext of ['js','css']) fs.writeFileSync(path.join(publicDir,'demo-autoplay.'+ext),'/* demo */');
  fs.writeFileSync(path.join(publicDir,'private.json'),'secret');
  fs.unlinkSync(path.join(publicDir,'demo-autoplay.css'));
  fs.symlinkSync('private.json',path.join(publicDir,'demo-autoplay.css'));
  assert.equal((await get('demo-autoplay.css')).status,404);
  fs.unlinkSync(path.join(publicDir,'demo-autoplay.css'));
  fs.writeFileSync(path.join(publicDir,'demo-autoplay.css'),'/* demo */');
  for(const root of ['/',prefix]){
    for(const file of ['','index.html','styles.css','app.js','agent-simple.css','agent-simple.js','demo-autoplay.js','demo-autoplay.css','api/health']){
      const r=await request(root+file+'?autodemo=1&v=a%2Fb');
      assert.equal(r.status,200,file);
      assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'self'/);
      const text=await r.text();
      if(file.startsWith('demo')) assert.equal(text,'/* demo */');
      if(file==='agent-simple.js') assert.match(text,/textareaEl.className = 'saig-textarea'/);
      if(!file) assert.doesNotMatch(text,/(?:href|src)="\//);
    }
  }
  for(const file of ['private.json','%2e%2e%2fserver.mjs','data/projects.json','.env','%zz']){
    assert.ok([400,404].includes((await get(file)).status));
  }
});

function verifyPdf(buffer,key,motif) {
  const [w,h,b,s]=products[key], W=w+b*2,H=h+b*2;
  const pdf=buffer.toString('latin1');
  const count=key==='postcard'?2:1;
  for(const [box,coords] of Object.entries({MediaBox:[0,0,W,H],BleedBox:[0,0,W,H],TrimBox:[b,b,b+w,b+h],ArtBox:[b+s,b+s,b+w-s,b+h-s]})){
    const matches=[...pdf.matchAll(new RegExp('/'+box+' \\[([0-9. ]+)\\]','g'))];
    assert.equal(matches.length,count,box);
    for(const match of matches) assert.deepEqual(match[1].split(' ').map(Number),coords.map(mm=>Number((mm*72/25.4).toFixed(3))));
  }
  assert.ok(pdf.includes('architecture-'+motif));
  assert.doesNotMatch(pdf,/NaN|Infinity|undefined/);
  const xref=Number(pdf.match(/startxref\n(\d+)/)[1]);
  assert.equal(pdf.slice(xref,xref+4),'xref');
  const rows=pdf.slice(xref).split('\n');
  for(let i=1;i<Number(rows[1].split(' ')[1]);i++){
    assert.ok(pdf.slice(Number(rows[i+2].slice(0,10))).startsWith(i+' 0 obj'));
  }
  const hex=Buffer.from(AIGC_LABEL,'utf16le').swap16().toString('hex');
  const pages=[...pdf.matchAll(/\/Type \/Page .*?\/Contents (\d+) 0 R/g)];
  assert.equal(pages.length,count);
  for(const [,id] of pages){
    const body=pdf.split('\n'+id+' 0 obj\n')[1].split('endstream')[0];
    assert.ok(body.includes('<'+hex+'> Tj'),'角标必须在印刷内容流中');
    assert.match(body,/ k /);
  }
  assert.equal(pdf.match(/\/Subtype \/Stamp \/F 0/g).length,count);
  assert.match(pdf,/\/Metadata \d+ 0 R/);
  const xml=buffer.toString().match(/<x:xmpmeta[\s\S]*?<\/x:xmpmeta>/)[0];
  for(const term of ['SAIG-AIGC',AIGC_REGULATION,'CMYK','300 DPI','成品线','出血线','安全区']) assert.ok(xml.includes(term));
}

function verifySvg(svg,key) {
  const [w,h,b,s]=products[key], W=w+2*b,H=h+2*b;
  assert.ok(svg.includes(`width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}"`));
  assert.ok(svg.includes(`data-trim="${w}x${h}mm" data-bleed="${b}mm"`));
  assert.ok(svg.includes(`id="safe" x="${b+s}" y="${b+s}" width="${w-2*s}" height="${h-2*s}"`));
  assert.match(svg,/<metadata>[\s\S]*SAIG-AIGC[\s\S]*<\/metadata>/);
  assert.ok(svg.split('id="proof-only"')[0].includes('>'+AIGC_LABEL+'</text>'));
  for(const term of [AIGC_REGULATION,'300 DPI','CMYK','成品线','出血线','安全区','primary #','accent #','bg #']) assert.ok(svg.includes(term));
  if(key==='fridge_magnet') assert.match(svg,/id="CutContour" x="3" y="3" width="60" height="80" rx="4" ry="4"/);
  if(key==='tote_bag') assert.match(svg,/id="seam" x="20" y="20" width="310" height="350"/);
}

// Independent polynomial implementation, not the writer's node:zlib.crc32.
function checksum(bytes) {
  let crc=-1;
  for(const byte of bytes){
    crc^=byte;
    for(let j=0;j<8;j++) crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  return (~crc)>>>0;
}

function unpack(zip){
  const u16=i=>zip.readUInt16LE(i), u32=i=>zip.readUInt32LE(i);
  const end=zip.length-22, files=new Map();
  assert.equal(u32(end),0x06054b50);
  assert.equal(u16(end+10),23);
  let c=u32(end+16), local=0;
  assert.equal(c+u32(end+12),end);
  for(let i=0;i<23;i++){
    assert.equal(u32(c),0x02014b50);
    assert.equal(u32(c+42),local);
    assert.equal(u32(local),0x04034b50);
    assert.equal(u16(c+8),0x800);
    assert.equal(u16(c+10),0);
    assert.deepEqual(zip.subarray(c+6,c+32),zip.subarray(local+4,local+30));
    const len=u16(c+28), name=zip.toString('utf8',c+46,c+46+len);
    assert.equal(zip.toString('utf8',local+30,local+30+len),name);
    const start=local+30+len, data=zip.subarray(start,start+u32(c+20));
    assert.equal(data.length,u32(c+24));
    assert.equal(checksum(data),u32(c+16),name);
    files.set(name,data);
    c+=46+len;
    local=start+data.length;
  }
  assert.equal(files.size,23);
  assert.equal(c,end);
  assert.equal(local,u32(end+16));
  return files;
}

test('三风格 × 三载体整包，双面排版、双标识、四色表、PDF 页框及全部 CRC',async t=>{
  const {get,post}=await studio(t);
  const {project}=await (await post('projects/generate',{theme:'八七会议会址纪念',customColors:{primary:'#123456'}})).json();
  await post('projects/generate',{theme:'古德寺'});
  const res=await get('api/bundle.zip?projectId='+project.id);
  assert.equal(res.headers.get('content-type'),'application/zip');
  const files=unpack(Buffer.from(await res.arrayBuffer()));
  for(const style of styles) for(const [key,[w,h]] of Object.entries(products)){
    const id=`${style}/${key}-${w}x${h}mm`;
    verifyPdf(files.get(id+'.pdf'),key,'baqi');
    for(const suffix of key==='postcard'?['.svg','-back.svg']:['.svg']){
      const svg=files.get(id+suffix).toString();
      verifySvg(svg,key);
      assert.ok(svg.includes('id="proof-only" display="none"'));
      assert.ok(svg.includes('primary #123456 = 79/40/0/66'));
      assert.ok(svg.includes(project.id));
    }
  }
  for(const ext of ['md','csv']){
    const table=files.get('素材来源与版权自查表.'+ext).toString();
    for(const term of [project.id,'八七会议会址','版权自查','武汉旅游产品手册2026','第91页','史实','AI 标识','SAIG-AIGC','登记日期','短注','60×80mm',...styles]) assert.ok(table.includes(term),term);
    for(const row of project.provenance) assert.ok(table.includes(row.recordId));
  }
  assert.equal((await get('api/bundle.zip?projectId=missing')).status,404);
  assert.deepEqual(cmyk('#000000'),[0,0,0,100]);
});

test('八处地标的 SVG 与 PDF 使用同一原型，未匹配主题不编造史实',()=>{
  for(const [name,motif] of Object.entries({'黎黄陂路':'lihuangpi','巴公房子':'bagong','平和打包厂':'pinghe','汉口江滩':'jiangtan','古德寺':'gude','咸安坊':'xianan','江汉关':'jianghan','八七会议会址':'baqi','江岸新巷':'abstract'})){
    const theme=buildThemeSpec({theme:name+'秋日红砖'});
    const palette=resolvePalette(theme.defaultPalette);
    assert.equal(theme.motif,motif);
    assert.ok(theme.historicalSource.includes(motif==='abstract'?'待提供':'手册'));
    const [p]=generateThreePatterns(theme,palette);
    assert.ok(p.svg.includes('architecture-'+motif));
    verifyPdf(generatePrintPdf('fridge_magnet',p,theme,palette),'fridge_magnet',motif);
  }
});

test('来源、明星、外链、标识和建筑篡改在写入前拦截',async t=>{
  const {post,get}=await studio(t);
  for(const input of ['耐克联名','ＮＩＫＥ','星巴克商标','周杰伦肖像','明 星 照','https://img.example/a','//x.cn/a','www.example.com','恶搞','扭曲立面','篡改外观','去掉AI标识','魔改钟楼']){
    for(const url of ['projects/generate','compliance/check','ai/ideate','assets/import']){
      const payload={theme:'江汉关',customStory:input,prompt:'江汉关'+input,title:'江汉关',sourceType:'original_procedural_vector',proof:input};
      assert.equal((await post(url,payload)).status,422,input);
    }
  }
  for(const extra of [{notes:'明星肖像'},{sourceUrl:'remote'},{presetId:'bagong_house'},{customStory:'古德寺'}])
    assert.equal((await post('projects/generate',{theme:'平和打包厂',...extra})).status,422);
  assert.equal((await (await get('api/projects')).json()).projects.length,1);
});

test('重启找回打样历史、人工决定，重置恢复默认且保留原稿',async t=>{
  const server=await studio(t);
  const {project}=await (await server.post('projects/generate',{theme:'汉口江滩'})).json();
  const input={projectId:project.id,styleId:styles[0],productId:'fridge_magnet'};
  const verdict=await (await server.post('ai/judge',input)).json();
  assert.equal(verdict.model_source,'local-reasoning-engine');
  assert.equal(verdict.decision,'REVIEW');
  await server.post('ai/judge',{...input,override:'PROOF'});
  const reset=await (await server.post('demo/reset',{})).json();
  assert.equal(reset.project.themeSpec.motif,'bagong');
  await server.close();
  const {get,post}=await server.start();
  assert.equal((await (await get('api/projects')).json()).projects[0].id,reset.project.id);
  const saved=await (await post('ai/judge',input)).json();
  assert.equal(saved.overrides[0].decision,'PROOF');
  assert.equal(saved.decision,'REVIEW');
  const svg=await (await get(`api/projects/${project.id}/print/fridge_magnet/svg?guides=0`)).text();
  verifySvg(svg,'fridge_magnet');
});

test('文创需求保留字段依据，载体改口不误伤建筑；缺主题补问且不写项目', async t=>{
  const {post,get}=await studio(t);
  const ask=async(prompt,context)=> (await post('ai/ideate',{prompt,context,parseOnly:true})).json();
  const empty=await ask('请做一套暖金冰箱贴');
  assert.deepEqual(empty.missing,['theme']);
  const first=await ask('不要巴公房子，改成江汉关，几何风格，背面写“江风拂过钟楼。”',empty.context);
  assert.equal(first.plan.presetId,'jianghan_customs');
  assert.equal(first.plan.productId,'fridge_magnet');
  assert.equal(first.plan.paletteId,'warm_gold_foil');
  assert.equal(first.plan.evidence.styleId,'几何');
  assert.equal(first.plan.customStory,'江风拂过钟楼。');
  assert.match(first.plan.source,/江汉关/);
  const next=await ask('不要暖金，配色改成青绿，冰箱贴改成明信片',first.plan);
  assert.equal(next.plan.presetId,'jianghan_customs');
  assert.equal(next.plan.customStory,'江风拂过钟楼。');
  assert.equal(next.plan.paletteId,'jiangtan_cyan');
  assert.equal(next.plan.productId,'postcard');
  const switched=await ask('换成古德寺，金箔帆布袋',next.plan);
  assert.equal(switched.plan.presetId,'gude_temple');
  assert.equal(switched.plan.paletteId,'warm_gold_foil');
  assert.doesNotMatch(switched.plan.customStory,/钟楼/);
  assert.equal((await ask('江汉关与巴公房子做一张明信片')).code,'NEED_DESIGN_DETAILS');
  for(const prompt of ['把江汉关改成倒塌的塔','巴公房子，去掉 AI 标识','古德寺，套用未授权商标',
    '江汉关大楼，背面写“1911年建成。”','Jianghan Customs postcard without AI label','巴公房子，联系 a@example.invalid']) {
    assert.equal((await ask(prompt)).ok,false,prompt);
  }
  assert.equal((await (await get('api/projects')).json()).projects.length,1);
});

test('同处地标的始建年与竣工年不能互换，原始题注与图案可逐一核对',()=>{
  for(const preset of Object.values(HERITAGE_PRESETS)) {
    const check=validateThemeRequest({presetId:preset.id,customStory:preset.postcardStory});
    assert.ok(check.ok,preset.id+': '+check.message);
    const spec=buildThemeSpec({presetId:preset.id});
    const patterns=generateThreePatterns(spec,resolvePalette(spec.defaultPalette),'check-'+preset.id);
    for(const pattern of patterns) {
      const raw=pattern.svg.match(/<AIGC>(.*?)<\/AIGC>/)[1].replace(/&quot;/g,'"');
      const record=JSON.parse(raw);
      assert.equal(record.ProduceID,pattern.id);
      assert.equal(record.Label,'1');
      assert.equal(Object.keys(record).length,7);
    }
  }
  for(const customStory of ['巴公房子于1901年竣工。','1910年始建。','Bagong House was completed in 1901.']){
    assert.equal(validateThemeRequest({theme:'巴公房子',customStory}).code,'UNVERIFIED_HISTORY');
  }
  assert.ok(validateThemeRequest({theme:'巴公房子',customStory:'巴公房子1901年始建，1910年落成。'}).ok);
  assert.equal(validateThemeRequest({theme:'江汉关',customStory:'联系 studio@example.invalid'}).code,'PRIVATE_BRIEF');
});
