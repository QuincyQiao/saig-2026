import {createHash} from 'node:crypto'
import {cleanRecord} from './compliance.mjs'
import samples from '../data/shops.json' with {type:'json'}
import {splitSentences} from '../public/split.js'
export {splitSentences}

export const templates=cleanRecord(samples).value
export const facts={material:'材质',ingredients:'配料',allergens:'过敏原',alcohol:'酒精',shelfLife:'保质期'}
export const fields={custom:'定制',care:'保养',returns:'退换',craft:'工艺',...facts}
export const stockLabels={available:'有货',low:'余量不多',soldout:'已售罄'}
export function sentences(s) {
  return [
    '「'+s.name+'」'+s.subtitle+'，'+s.intro,
    s.products.map(p=>p.name+'（'+p.spec+'）'+p.price+'元').join('，'),
    [s.location+' '+s.stall,s.hours,s.tip].filter(Boolean).join('，')
  ]
}

export const themes = [
  [/陶|茶托|瓷|闻香/,'clay'],[/咖啡|美式|冷萃|挂耳|饮品/,'coffee'],
  [/版画|明信片|藏书票|帆布袋/,'print'],[/染|方巾|香囊|茶席/,'dye'],[/皮具|植鞣|皮匠|钥匙扣/,'leather']
]
const drawings = {mug:/杯/,dish:/碟|碗|皿|盘/,stone:/茶托|石/,soda:/气泡|美式/,cold:/冷萃|咖啡|果汁|奶茶|拿铁/,drip:/挂耳/,post:/明信片|版画/,book:/藏书票|书签/,tote:/帆布袋/,scarf:/方巾|围巾/,sachet:/香囊|香包/,mat:/席布|桌布/,wallet:/卡包|钱包/,key:/钥匙/,stamp:/刻字/}
export const sameProduct=(p,q)=>p.name===q.name&&p.spec===q.spec
export function decorate(p,i,base) {
  const old=base?.products.find(x=>x.name===p.name&&(!p.spec||p.spec===x.spec))
  const art=old?.art||Object.keys(drawings).find(k=>drawings[k].test(p.name))||['parcel','paper','bag'][i%3]
  const product={...old,name:p.name,price:p.price,spec:p.spec||old?.spec||'一份',art,tag:p.tag||old?.tag||'市集好物'}
  for(const k of [...Object.keys(facts),'stock']){
    if(p[k]==='')delete product[k]
    else if(Object.hasOwn(p,k))product[k]=p[k]
  }
  return product
}

function yuan(text) {
  let sum=0,digit=0
  for(const c of text.replaceAll('两','二').replaceAll('〇','零')){
    const unit={十:10,百:100,千:1000}[c]
    if(unit){sum+=(digit||1)*unit;digit=0}
    else digit='零一二三四五六七八九'.indexOf(c)
  }
  const n=sum+digit
  // 拒绝“二三十”“一百二”等有歧义的读法，避免悄悄标错价。
  if(!/^(?:[一二三四五六七八九]千)?(?:零?[一二三四五六七八九]百)?(?:[一二三四五六七八九]?十)?零?[一二三四五六七八九]?$/.test(text.replaceAll('两','二'))||/[百千][一二两三四五六七八九]$/.test(text))throw Error('请用阿拉伯数字标明价格')
  return n
}
function parseProducts(line,base){
  const result=[]
  const items=line.replace(/^(?:我的)?(?:招牌(?:好物|产品)?|主打|主营|有|售卖|卖|我卖|我们卖)(?:是|有)?\s*[:：]?/,'')
    .replace(/分(?:大小|大中小)(?:两|三)?(?:款|种|个规格)?[，,、：:](?=[大中小](?:号|杯|份|码|瓶|盒|袋))/g,'')
    .replace(/([零一二两三四五六七八九十百千]+)(?=元|块)/g,(_,n)=>yuan(n))
    .replace(/(元|块钱?)(?:一([杯只个件份张对袋枚包套条瓶碗盒罐盘串斤支束朵根本块]))?\s+(?=[\p{L}])/gu,(_,u,c)=>u+(c?'一'+c:'')+'，')
    .replace(/(元|块钱?)(?=\s*(?:超大|特大|大|中|小|迷你)(?:号|杯|份|码|瓶|盒|袋))/g,'$1，')
    .split(/[，,、；;。\n]|(?:还有|以及|和|及)(?=[^，,、；;。]*(?:元|块|¥|免费))/)
  let pending=[]
  for(let item of items){
    item=item.trim().replace(/^(?:还有|和|以及|另有|再来|有|卖|主打|我卖|售卖)\s*/,'')
    if(!item)continue
    const spec=item.match(/[（(【]([^()（）【】]+)[）)】]|(\d+(?:\.\d+)?\s*(?:ml|cm|kg|g|毫升|克|厘米|只装|个装|件套|包装))/i)
    if(spec)item=item.replace(spec[0],'').trim()
    const m=item.match(/(?:[¥￥]\s*(\d+(?:\.\d+)?)\s*(?:元|块)?|(\d+(?:\.\d+)?)\s*(?:元|块钱?|$))(?:\s*([\/每一]?[杯只个件份张对袋枚包套条瓶碗盒罐盘串斤支束朵根本块]))?/)||item.match(/免费/)
    if(!m){pending.push(item);continue}
    const before=item.slice(0,m.index),after=item.slice(m.index+m[0].length).trim()
    if(/[-−.]\s*$/.test(before)||/[-−]\s*[¥￥]/.test(item))throw Error('请核对标价，价格不能为负数')
    const price=Number(m[1]??m[2]??0)
    const unitSpec=m[3]?.replace(/^[/每]/,'一')||before.match(/(?:每|一)([杯只个件份张对袋枚包套条瓶碗盒罐盘串斤支束朵根本块])$/)?.[0].replace('每','一')
    const name=(m.index===0&&m[0]==='免费'?item:m.index===0?after:before).replace(/(?:售价|单价|卖|价格|[每一][杯只件个份张对袋枚包套条瓶碗盒罐盘串斤支束朵根本块]|均为|都是|各|每款|[:：\s])+$/,'').trim()
    const stock=({__proto__:null,'有货':'available','现货':'available','售罄':'soldout','已售罄':'soldout','余量不多':'low'})[after]
    if(m.index&&after&&!stock)throw Error('请用逗号分隔商品、标价和其他说明')
    if(pending.length&&!/均为|都是|各|每款/.test(item))throw Error('请给每件商品标价，如粗陶杯 68 元')
    // 一段话多规格：“粗陶杯大号68元、小号48元”拆成同名商品的两个规格，不把“小号”当新商品。
    const size=!spec&&!pending.length&&name.match(/^(.*?)\s*((?:超大|特大|大|中|小|迷你)(?:号|杯|份|码|瓶|盒|袋))$/)
    if(size&&!size[1]&&!result.length)throw Error('请写明“'+size[2]+'”属于哪件商品')
    const sized=size?{name:size[1]||result.at(-1).name,spec:size[2]}:null
    for(const n of [...pending,sized?.name??name])result.push(decorate({name:n,price,spec:sized?.spec||spec?.[1]||spec?.[2]||unitSpec,...(stock?{stock}:{})},result.length,base))
    pending=[]
  }
  if(pending.length)throw Error('请为“'+pending[0]+'”补充价格')
  return result
}

const services=[
  ['allergens',/^(?:过敏原|致敏原|过敏提示)/],['alcohol',/^(?:酒精|含酒精|不含酒精|无酒精)/],
  ['ingredients',/^(?:成分|配料|原料)/],['material',/^(?:材质|材料|面料|用料)/],['shelfLife',/^保质期/],
  ['custom',/^(?:定制|订制|刻字(?!前)|能(?:刻字|订制|定制)|可(?:以)?(?:刻字|定制|订制|署名|少冰|调糖)|不(?:提供|支持|可)(?:定制|刻字))/],
  ['care',/^(?:保存|保养|洗护|储存|常温保存|密封|冷藏|避光|建议手洗|请?冷水|手洗)/],
  ['returns',/^(?:退换|售后|退货|不退|破损|未拆封|未使用|[七7]天内)/],['craft',/^(?:工艺|做法|制作方式)/]
]
function parsePlace(line,who,products) {
  const extra={},tips=[],rest=[]
  for(const seg of line.split(/[，,。;；\n]/).map(x=>x.trim()).filter(Boolean)){
    // 仅当简称唯一、后面紧跟已知字段时，才把“耳环材质”归给“三叶草耳环”。
    const exact=products.filter(x=>seg.startsWith(x.name)).sort((a,b)=>b.name.length-a.name.length)[0]
    const short=seg.match(/^(.{2,12}?)(?:的)?(?=过敏原|配料|成分|含酒精|不含酒精|酒精|原料|材质|面料|保质期|已?售罄|有货|余量不多)/)?.[1]
    const matches=short?products.filter(x=>x.name.endsWith(short)):[]
    const p=exact||(matches.length===1?matches[0]:null)
    const clause=p?seg.slice((exact?.name||short).length).replace(/^的/,''):seg
    const stock=Object.entries(stockLabels).find(([,label])=>label===clause||clause==='售罄'&&label==='已售罄')
    if(p&&stock){p.stock=stock[0];continue}
    const key=services.find(([,re])=>re.test(clause))?.[0]
    if(!key){rest.push(seg);continue}
    const scoped=p&&Object.hasOwn(facts,key)
    const target=scoped?p:extra
    const value=(scoped?clause:seg).replace(/^(?:过敏原|过敏提示|酒精|配料|成分|原料|材质|材料|面料|工艺|保养|保存|退换|售后|定制|保质期)\s*[:：]\s*/,'')
    if(value)target[key]=[target[key],value].filter(Boolean).join('，')
  }
  line=rest.join('，')
  const stallRe=/(?:摊位号?|摊号|编号|摊点)\s*[:：]?\s*([A-Za-z]?-?\d{1,4})|([A-Za-z]-?\d{1,4})(?!\d)|(\d{1,3})号摊/
  const stall=(line.match(stallRe)||who.match(stallRe))?.slice(1).find(Boolean)||''
  if(stall)line=line.replace(new RegExp('(?:(?:摊位号?|摊号|编号|摊点)\\s*[:：]?\\s*)?'+stall+'(?:\\s*(?:号摊位?|号位|号档|号))?'),'')
  const time=line.match(/(?:上午|中午|下午|晚上|早上|晚|早)?\s*[\d零一二两三四五六七八九十]{1,3}(?:\s*(?:点半|[:：点时]\d{0,2}分?))?\s*(?:[-—–~至到～])\s*(?:下午|晚上|晚)?\s*[\d零一二两三四五六七八九十]{1,3}(?:\s*(?:点半|[:：点时]\d{0,2}分?))?/)
  const day=line.match(/每?(?:周|星期)[周星期一二三四五六七日天末、至到和与\-~–—]+|每天|每日|节假日|工作日/)
  const hours=[day?.[0],time?.[0].trim()].filter(Boolean).join(' ')
  if(time)line=line.replace(time[0],'，')
  if(day)line=line.replace(day[0],'，')
  const segments=line.split(/[，,。;；]/).map(x=>x.trim().replace(/^(?:我在|位于|就在|在|营业时间|营业|出摊时间|出摊|开摊|摆摊|小贴士|地址|位置)[:： ]*/,'').replace(/(?:摆摊|出摊|收摊|营业|摊位|开放)$/,'').trim()).filter(Boolean)
  const whoLoc=who.match(/(?:在|位于)(黎黄陂路|[^，,。；;\s]{2,16}?(?:路|街|市集|广场|里|坊|公园|江滩))(?=\s|[A-Za-z\d摆出开卖，,。]|$)/)?.[1]
  const idx=segments.findIndex(x=>/黎黄陂|路|街|巷|里|馆|厂|坊|市集|广场|江滩|门|口|旁|侧|楼|号|区|巴公|平和|智民|公园|码头|广场/.test(x))
  const location=idx>=0?segments.splice(idx,1)[0]:whoLoc||(!/^(?:可|请|满|易碎|自带|自备)/.test(segments[0])&&segments.shift())||''
  tips.push(...segments)
  return {location,stall:stall.toUpperCase(),hours,tip:tips.join('，')+(tips.length?'。':''),...extra}
}

export function validate(input) {
  const {value:s,count}=cleanRecord(input)
  function field(o,key,max,required=false) {
    if(typeof o[key]!=='string'||o[key].length>max||(required&&!/[\p{L}\p{N}]/u.test(o[key])))throw Error('请检查内容是否为空或超长（'+(fields[key]||key)+'）')
  }
  field(s,'name',30,true)
  field(s,'subtitle',50)
  field(s,'intro',240,true)
  if(!s.location)throw Error('请补充摆摊地点，如黎黄陂路 A08')
  field(s,'location',80,true)
  field(s,'stall',20)
  field(s,'hours',60)
  field(s,'tip',200)
  for(const key of Object.keys(fields))if(Object.hasOwn(s,key))field(s,key,240)
  if(!Array.isArray(s.products)||!s.products.length||s.products.length>6)throw Error('请填写 1 至 6 件商品及价格')
  for(const p of s.products){
    field(p,'name',32,true)
    field(p,'spec',32,true)
    field(p,'tag',24,true)
    for(const key of Object.keys(facts))if(Object.hasOwn(p,key))field(p,key,160)
    if(Object.hasOwn(p,'stock')&&(typeof p.stock!=='string'||!Object.hasOwn(stockLabels,p.stock)))throw Error('请检查库存状态')
    if(p.price>0&&/免费/.test(p.name+p.tag))throw Error('请核对免费商品的标价')
    if(!Number.isFinite(p.price)||p.price<0||p.price>999999||!Number.isInteger(Number((p.price*100).toFixed(8))))throw Error('价格须为非负数，保留至多两位小数')
  }
  if(new Set(s.products.map(p=>JSON.stringify([p.name,p.spec]))).size!==s.products.length)throw Error('同名商品请注明不同规格')
  return {shop:s,count}
}

export function generate(input,{brief=typeof input==='string'}={}) {
  const raw=typeof input==='string'?splitSentences(input):input
  if(!Array.isArray(raw)||raw.length!==3||raw.some(x=>typeof x!=='string'||x.length>600))throw Error('请填写店名、商品和摊位，每段限 600 字')
  const {value:[who,items,place],count}=cleanRecord(raw)
  if(!who)throw Error('请先写店名，如「江岸小铺」')
  if(!items)throw Error('请补充商品名称和价格，如茶托 18 元')
  const title=who.match(/(?:店名|小店|摊位|摊子|店铺|店)(?:叫|是)?[：:\s]*[「《“【]([^」》”】]+)[」》”】]/)?.[1]||who.match(/[「《“【]([^」》”】]+)[」》”】]/)?.[1]||who.match(/(?:店名(?:是|叫)?|(?:小店|店铺|店|摊位|摊子|我的摊)叫|叫做)[：:\s]*([^,，。、；;！!\s]+)/)?.[1]||who.match(/[，,]\s*叫\s*([^,，。、；;！!\s]+)/)?.[1]||who.match(/(?:我叫|我是)[：:\s]*([^,，。、；;！!\s]+?)(?=的摊主|的主理人|在[^，。]*[街路]|[，,。！!、；;\s]|$)/)?.[1]||who.match(/^卖([^，,。]+)$/)?.[1]||who.split(/[,，。·\s]/)[0]
  const base=templates.find(b=>b.name===title)
  const parts=who.replace(/^[「《“【][^」》”】]+[」》”】]\s*/,'').split(/[,，]/)
  const titled=who.startsWith('「')&&parts.length>1
  const products=parseProducts(items,base)
  if(!brief&&products.length<3)throw Error('三句话模式请填写 3 至 6 件商品，少于 3 件可用一句话开店')
  const shop={
    slug:base?.slug||'s-'+createHash('sha256').update(title).digest('hex').slice(0,10),
    theme:base?.theme||themes.find(([re])=>re.test(who+items))?.[1]||'market',
    name:title,subtitle:titled?parts[0]:base?.subtitle||'市集小摊',
    intro:titled?parts.slice(1).join('，'):who,products,...parsePlace(place,who,products)
  }
  for(const key of ['custom','care','returns','craft'])shop[key]??=base?.[key]||''
  const checked=validate(shop)
  return {...checked,count:count+checked.count}
}

export function edit(current,patch) {
  const next={...current}
  for(const key of ['name','subtitle','intro','location','stall','hours','tip',...Object.keys(fields)])
    if(Object.hasOwn(patch,key))next[key]=patch[key]
  if(Object.hasOwn(patch,'products')){
    if(!Array.isArray(patch.products))throw Error('商品表格式有误')
    next.products=patch.products.map((p,i)=>decorate(p,i,current))
  }
  return validate(next)
}
