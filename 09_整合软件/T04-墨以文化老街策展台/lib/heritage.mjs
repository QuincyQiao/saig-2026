import { readFileSync } from 'node:fs';
import { guideQuery, narrate } from './narration.mjs';
import { getBuildings, loadArchive } from './qa.mjs';
import { callWorkAI } from './saig-work-ai.mjs';
import { check, str, redact } from './common.mjs';

const manifest = JSON.parse(readFileSync(new URL('../public/audio/manifest.json', import.meta.url)));
const byFile = new Map();
for (const [key,file] of Object.entries(manifest.items)) {
  if (!byFile.has(file)) byFile.set(file,key);
}
const clips = [...byFile];
const audio = indices => indices.map(i => ({src: clips[i][0], text: clips[i][1].slice(3)}));
// 按已核对的片段选用。旧版同兴里、大智门等年代录音不进入推荐列表。
const motifs = {
  bagong: ['三角楼体 · 红砖券廊','brick','a23f2b e5ac5e 253e41','bagong',[2],[4,7]],
  pinghedabaochang: ['钢筋混凝土厂房 · 棉包方格','grid','47625a cf884b 263735','pinghedabaochang',[8,10],[11]],
  'wb-jhgbwg': ['古典柱列 · 整点钟声','clock','225658 cf913f 182e40','cq-customs',[14,15,16],[17,18,19]],
  xianan: ['月亮门 · 石库门砖雕','moon','8e432f c48e55 1c4240','xianan',[21],[24]],
  'wb-ztybwg': ['西式砖木 · 双层格窗','grid','596546 b87849 28383b','zhantianyou',[26,27],[29]],
  'wb-whmsg-hk': ['古典复兴 · 银行柱廊','columns','45596e bd7841 28303b','kincheng-bank',[32],[34]],
  dazhimen: ['法式黄墙红顶 · 钟楼穹顶','dome','b63b27 e5af4f 333a42','dazhimen',[37],[41,42]],
  taixingli: ['砖木里巷 · 茶席长窗','grid','876044 aca259 273e3c','taixingli',[43],[]],
  tongxingli: ['两层石库门 · 书脊','gate','804937 e3a754 2a4042','tongxingli',[48,49],[51,52]],
  baoyuanli: ['新古典立面 · 石库门','gate','973d2f d2a274 283845','baoyuanli',[53,55],[56,58]],
  'bayi-meeting': ['西式公寓 · 会议手迹','grid','9d3229 ce9c5c 372e2c','bayi-meeting',[59],[61,62]],
  'songqingling-hankou': ['沿江旧居 · 银行印记','columns','20605c c19752 1c3338','songqingling',[65,66],[68]]
};
export const buildings = getBuildings().map(b => {
  const [name,shape,colors,img,zh,en] = motifs[b.id];
  return {...b, image:`img/${img}.webp`, imageCaption:b.name.zh,
    motif:{name,shape,palette:colors.split(' ').map(c=>'#'+c),description:b.summary.zh},
    audio:{zh:audio(zh),en:audio(en)}};
});
export const sources = catalogSources(buildings);
export const meta = loadArchive().meta;
export function verified(input,sites=buildings) {
  const question = str(input.question,240,true);
  const invalid = input.buildingId && !sites.some(b=>b.id===input.buildingId);
  const result = guideQuery({question:invalid?'':question,lang:input.lang,buildingId:input.buildingId},sites);
  result.meta={...meta,buildingCount:sites.length};
  if (result.unverified) result.answer = result.lang==='en'
    ? 'No verified historical record found. 暂无确切资料。' : '暂无确切资料。已核验档案库未记载此项细节。';
  return result;
}
export async function ask(input,sites=buildings) {
  const local = verified(input,sites);
  const {lang, matchedBuildings, unverified} = local;
  const site = sites.find(b=>b.id===matchedBuildings[0]?.id);
  const offlineAudio = unverified ? audio(lang==='en'?[6]:[0,1]) :
    site && matchedBuildings.length===1 && local.intents.includes('summary') ? site.audio[lang] : [];
  const answer = {...local, audio:offlineAudio, model_source:'local-archive-engine'};
  // 未知问题不出本地。模型负责从档案中选最切题的出处、追问，不接受生成的自由史实。
  if (unverified) return narrate(answer,input,null,sites);
  const remote = await callWorkAI('23',{
    action:'heritage_qa',input:{question:redact(input.question),lang},
    context:{answer:local.answer,archive:local.sources.slice(0,12).map(s=>({id:s.id,fact:s.factSummary})),followUps:local.followUps},
    schema:{highlight:'最切题的展签句子序号，从0开始；没有时省略',sourceIds:['按相关性排序的已有来源编号'],followUps:['从给定追问中按相关性排序，原样返回']}
  });
  const d=remote.data;
  const selected = d && !d.unverified && Array.isArray(d.sourceIds) && local.sources.some(s=>d.sourceIds.includes(s.id));
  if(selected)answer.model_source=remote.model || 'gpt-6.3-astra';
  return narrate(answer,input,selected?d:null,sites);
}

// 自定义档案只覆盖当前房间，原始档案与录音保持只读。
const unknown={zh:'暂无确切资料',en:'No verified information'};
const localized=(value,max)=>({
  zh:str(typeof value==='string'?value:value?.zh,max),
  en:str(value?.en,max)
});
export function customBuilding(input,key,previous) {
  check(typeof key==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(key),'点位编号无效',422);
  check(Array.isArray(input.sources)&&input.sources.length>0&&input.sources.length<=30,'请提供核验文献出处',422);
  const refs=input.sources.map((s,i)=>{
    const field=k=>{
      const value=s?.[k];
      check(typeof value==='string'&&/[\p{L}\p{N}]/u.test(value)&&
        !/^(?:暂无.*|未知|不详|待核实|待核验|待考|待查|待补充|无|未核实|null|undefined|n\/?a)$/i.test(value.trim()),
        '文献出处须包含文献名、引用标签和核验摘要',422);
      return str(value,1200,true);
    };
    const doc=field('doc'), label=field('label'), factSummary=field('factSummary');
    const match=buildings.find(b=>(!buildings.some(item=>item.id===key)||b.id===key) &&
      b.sources.some(r=>r.doc===doc && r.label===label && r.factSummary===factSummary));
    const original=match?.sources.find(r=>r.doc===doc && r.label===label && r.factSummary===factSummary);
    check(original && (!s.factSummaryEn || original.factSummaryEn===s.factSummaryEn) &&
      (!s.checkedAt || original.checkedAt===s.checkedAt) && (!s.page || original.page===s.page),
      '请使用本馆已核验的双语原文、页码和核验日期',422);
    return {...original,id:'CMS-'+key+'-'+(i+1),kind:'custom'};
  });
  const name=localized(input.name??previous?.name,96);
  check(name.zh&&/[\p{L}\p{N}]/u.test(name.zh),'请填写点位名称',422);
  name.en||=name.zh;
  const aliases=input.aliases??previous?.aliases??[];
  check(Array.isArray(aliases),'别名无效',422);
  const allNames=[...new Set([name.zh,name.en,...aliases.map(a=>str(a,96,true))])];
  check(allNames.length<=64,'别名过多',422);
  const sameEvidence=JSON.stringify(refs)===JSON.stringify(previous?.sources);
  const summary=localized(input.summary??(sameEvidence?previous.summary:null),4000);
  summary.zh||=refs[0].factSummary;
  summary.en||=refs[0].factSummaryEn;
  const support = (lang,text) => !text || refs.some(s=>(lang==='zh'?s.factSummary:s.factSummaryEn)?.includes(text));
  check(support('zh',summary.zh) && support('en',summary.en),'展签导读须使用所选的原文摘录',422);
  const base=buildings.find(b=>b.id===key);
  const row={id:key,custom:true,name,aliases:allNames,
    summary,sources:refs,category:str(input.category??previous?.category,32)||'custom',
    district:str(input.district??previous?.district,64),nearby:[],followUps:{zh:[],en:[]},audio:{zh:[],en:[]},
    image:base?.image??'',imageCaption:base?.imageCaption??'',
    motif:base?.motif??{name:'几何纹样',shape:'grid',palette:['#47625a','#cf884b','#263735'],description:'原创几何意象，不作历史复原'}};
  for(const k of ['year','address','street','hours','price']){
    const value=input[k]??(sameEvidence?previous?.[k]:null);
    const v=localized(value,240);
    check(support('zh',v.zh) && support('en',v.en) || value?.raw===null,'展签字段须能在所引原文中核对',422);
    row[k]=v.zh&&value.raw!==null?v:{...unknown,raw:null};
  }
  check(!/\/+(?:Users|Volumes)\/|[<>]/i.test(JSON.stringify(row)),'公开档案不能包含本机路径或标签',422);
  return row;
}

export function catalog(custom) {
  const merged=new Map(buildings.map(b=>[b.id,b]));
  for(const row of custom){
    const order=merged.get(row.id)?.order??merged.size+1;
    merged.set(row.id,{...row,order});
  }
  return [...merged.values()];
}
export function catalogSources(sites) {
  return sites.flatMap(b=>b.sources.map(s=>({...s,buildingId:b.id,buildingName:b.name.zh})));
}
