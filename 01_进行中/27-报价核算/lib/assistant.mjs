import {audit, categories} from './audit.mjs'
import {lineCents, rateUnits, toCents, yuan} from './calc.mjs'

const aliases={
  P01:['舞台背景','背景板','背景布','背景墙'],P02:['签到墙','签到板'],P03:['立牌','导视牌'],
  P04:['桁架'],P05:['地贴'],P06:['展桌','桌子'],P07:['桌牌','台卡'],P08:['灯箱'],
  P09:['道旗'],P10:['地毯'],P11:['打卡墙','合影墙'],P12:['出口指示','出口牌']
}
export const nonStandardMaterialRules=[
  {code:'M02',mode:'area',nonStandard:true,kind:'非标金属/铝板展板',re:/拉丝铝板|铝塑板|异形铝板|铝板|金属板|镀锌板|不锈钢板/},
  {code:'M02',mode:'area',nonStandard:true,kind:'非标异形/高分子展板',re:/异形展板|雪弗板|PVC板|芙蓉板|亚克力(?:展)?板/i},
  {code:'M02',mode:'area',nonStandard:true,kind:'非标亚克力面材',re:/亚克力(?=.*(?:[x×*✕乘]|㎡|平方|米|cm|厘米|宽|长))/i},
  {code:'M07',mode:'count',nonStandard:true,kind:'非标亚克力小件',re:/亚克力(?:牌|立牌|桌签|台卡|标识)?/i},
  {code:'M02',mode:'area',nonStandard:false,kind:'展板类',re:/KT板|泡沫板|写真板|展板/i},
  {code:'M04',mode:'area',nonStandard:true,kind:'非标结构架',re:/雷亚架|TRUSS架|异形桁架|门头桁架|铝合金架|铝架/i},
  {code:'M01',mode:'area',nonStandard:false,kind:'喷绘背板类',re:/主视觉背板|主KV背板|主舞台背板|喷绘背板|黑底布|刀刮布|宝丽布/i},
  {code:'M03',mode:'count',nonStandard:false,kind:'立牌展架类',re:/易拉宝|水牌|门型展架|X展架|指示牌/i},
  {code:'M06',mode:'count',nonStandard:false,kind:'签到台展桌类',re:/签到台|接待台|咨询台|长条桌/},
  {code:'M08',mode:'area',nonStandard:false,kind:'灯箱软膜类',re:/卡布灯箱|软膜灯箱|发光灯箱/},
  {code:'M09',mode:'count',nonStandard:false,kind:'道旗类',re:/注水道旗|刀旗/},
  {code:'M10',mode:'area',nonStandard:false,kind:'地毯类',re:/红毯|展毯/}
]
export function matchMaterialRule(text) {
  const s=String(text||'')
  return nonStandardMaterialRules.find(rule=>rule.re.test(s))??null
}
function chinese(s) {
  const [whole,fraction]=s.replaceAll('两','二').replaceAll('〇','零').split('点')
  const digit=c=>'零一二三四五六七八九'.indexOf(c)
  let n=0, carry=0
  for(const c of whole) {
    if(digit(c)>=0) carry=10*carry+digit(c)
    else {n+=(carry||1)*({十:10,百:100,千:1000})[c];carry=0}
  }
  return String(n+carry)+(fraction?'.'+Array.from(fraction,digit).join(''):'')
}
export function normalize(text) {
  return text.normalize('NFKC').replace(/半米/g,'0.5米')
    .replace(/([零〇一二两三四五六七八九十百千]+(?:点[零〇一二三四五六七八九]+)?)(?=\s*(?:[米厘毫个套组块张件条面桌把台支幅座盏根片只副对辆本箱平元份排乘点%]|[xX×*]|$|[,;。]))/g,chinese)
    .replace(/(\d+)米半/g,'$1.5米')
    // 「3000 × 2000 mm」的尾部单位同时修饰长和宽。保留分别标注的混合单位。
    .replace(/(\d+(?:\.\d+)?)\s*(?:[×x*✕]|乘以?)\s*(\d+(?:\.\d+)?)\s*(毫米|厘米|公分|mm|cm)/gi,'$1$3×$2$3')
    .replace(/(\d+(?:\.\d+)?)\s*(毫米|厘米|公分|mm|cm)/gi,(_,n,u)=>String(Number(n)/(/毫米|^mm$/i.test(u)?1000:100))+'米')
    .replace(/(\d+)块(\d)(?!\s*(?:[\d.米厘毫宽长高×x*✕乘]|m\b))毛?/gi,'$1.$2元')
    .replace(/百分之(\d+(?:\.\d+)?)/g,'$1%').replace(/平方米|平米|m2(?![\d个套组块张件条面])/gi,'㎡')
    .replace(/(\d+(?:\.\d+)?)\s*(?:米|m)?[宽长][ ,、]*(\d+(?:\.\d+)?)\s*(?:米|m)?[高宽]/gi,'$1×$2米')
    .replace(/宽\s*(\d+(?:\.\d+)?)\s*(?:米|m)?[ ,、]*高\s*(\d+(?:\.\d+)?)/gi,'$1×$2')
}
function identify(base,text) {
  const code=text.replace(/(\d)\s*(?:米|m)?\s*x(?=\s*\d)/gi,'$1×').match(/(?:^|[^a-z\d])([PX]\d{1,5})(?!\d)/i)?.[1].toUpperCase().replace(/^P(\d)$/,'P0$1')
  const exactItem=base.prices.find(x=>text.includes(x.name)||text.toUpperCase().includes(x.code.toUpperCase()))
  const rule=exactItem?null:matchMaterialRule(text)
  const item=exactItem??(rule?base.prices.find(x=>x.code===rule.code):undefined)
  const named=base.points.find(p=>text.includes(p.name))??
    (base.event?base.points.find(p=>aliases[p.id]?.some(x=>text.includes(x))):null)
  const byMaterial=!rule?base.points.filter(p=>p.material===item?.code):[]
  const point=code?base.points.find(p=>p.id===code):named??(byMaterial.length===1?byMaterial[0]:null)
  return {id:code??point?.id,point,item,rule}
}
function parseLine(base,text) {
  const cells=text.split(/[\t,|]/).map(v=>v.trim())
  if(cells.length>=6 && /^(数量|面积|count|area)$/.test(cells[3])) {
    const [id,name,material,m,...spec]=cells
    const mode=['面积','area'].includes(m)?'area':'count'
    const [length,width,qty,unitPrice,subtotal]=spec.length<4&&mode==='count'?[null,null,...spec]:spec
    return {id,name,material,mode,length,width,qty,unitPrice,subtotal}
  }
  const {id,point,item}=identify(base,text)
  const dim=text.match(/(\d+(?:\.\d+)?)\s*(?:m|米)?\s*(?:[x×*✕]|乘以?|宽|高)\s*(\d+(?:\.\d+)?)/i)
  const length=dim?.[1]??text.match(/(?:长|宽度)\s*[:为]?\s*(\d+(?:\.\d+)?)/)?.[1]
  const width=dim?.[2]??text.match(/(?:宽|高)\s*[:为]?\s*(\d+(?:\.\d+)?)/)?.[1]
  const size=text.match(/(\d+(?:\.\d+)?)\s*(?:㎡|平方)/)?.[1]
  const clean=text.replace(/小计\s*[:为]?\s*¥?\d+(?:\.\d+)?\s*元?/,'')
  const qty=clean.match(/(?:数量|共计?|合计|改成|改为|调到)\s*[:为]?\s*(\d+(?:\.\d+)?)(?![\d.]|\s*[米元㎡mx×*乘])/i)?.[1]
    ??clean.match(/(\d+(?:\.\d+)?)\s*(?:个|套|组|块(?!钱)|张|件|条|面|桌|把|台|支|幅|座|盏|根|片|份|排|只|副|对|辆|本|箱)/)?.[1]
    ??clean.match(/(?:要|做|来|订|加)\s*(\d+(?:\.\d+)?)(?![\d.]|\s*[米元㎡mx×*乘])/i)?.[1]
    ??(dim?clean.slice(clean.indexOf(dim[0])+dim[0].length).match(/^\s*(?:m|米)?\s*[x×*]\s*(\d+)/i)?.[1]:null)
  const unitPrice=clean.match(/(?:单价|每(?:个|套|组|块|张|件|条|面|桌|把|台|支|幅|座|盏|根|片|份|平(?:方)?|㎡)|¥)\s*[:为]?\s*¥?\s*(\d+(?:\.\d+)?)/)?.[1]
    ??clean.match(/(\d+(?:\.\d+)?)\s*(?:元|块钱)/)?.[1]
  const subtotal=text.match(/小计\s*[:为]?\s*¥?(\d+(?:\.\d+)?)/)?.[1]
  const freeName=clean.replace(/^[\s,]*(?:请|帮我|新做|再|另外|还要|需要|新增|增加|添加|做|要|来|订|录入[: ]*|加|准备|买|安排|[PX]\d+|\d+(?:个|套|组|块|张|件|条|面|把|台|支|幅|盏|根|片|份|只|副|对|辆|本|箱))*/i,'')
    .split(/[\d,:\s¥]|单价|数量|每|共|长|宽|做|要|来|改为|改成|按/)[0]
  const name=point?.name||freeName||item?.name
  if(!name||(!qty&&!length&&!size&&!unitPrice&&!subtotal)) throw Error('未识别「'+text.slice(0,40)+'」，请写明名称、数量或尺寸和单价')
  return {id,name,material:item?.code??point?.material??name,qty,unitPrice,subtotal,
    length,width,mode:length||width||size?'area':undefined}
}
function asNumber(value) {
  if(!['number','string'].includes(typeof value)||!/^(?:\d+\.?\d*|\.\d+)$/.test(String(value))||!Number.isFinite(Number(value))) throw Error('请检查数量、尺寸和价格')
  return Number(value)
}
export function build(base,input) {
  const notes=[]
  if(!Array.isArray(input.rows)||input.rows.length>1000) throw Error('清单最多 1000 行')
  const rows=input.rows.map((r,i)=>{
    for(const key of ['id','name','material','mode']) if(r[key]!=null&&(typeof r[key]!=='string'||r[key].length>100)) throw Error('请检查第 '+(i+1)+' 项名称或编号')
    const {id,point,item,rule}=identify(base,[r.id,r.name,r.material].join(' '))
    const nsRule=rule?.nonStandard?rule:(matchMaterialRule(r.name)?.nonStandard?matchMaterialRule(r.name):null)
    const name=point?.name&&(!r.name||aliases[point.id]?.includes(r.name))?point.name:r.name?.trim()||item?.name
    if(!name) throw Error('请补充物料名称')
    const material=base.prices.find(p=>[p.code,p.name].includes(r.material))?.code??(rule?.code&&base.prices.some(p=>p.code===rule.code)?rule.code:null)??r.material??point?.material??item?.code??name
    const price=base.prices.find(p=>p.code===material)
    const mode=r.mode??(r.length!=null?'area':point?.mode??price?.mode??'count')
    const defaults=[]
    const value=(x,v,label)=>{
      if(x!=null&&x!=='') return asNumber(x)
      if(v==null) throw Error(name+' 缺少'+label)
      defaults.push(label+' '+v)
      return v
    }
    const row={id:r.id||id||'',name,material,mode,
      length:mode==='area'?value(r.length,null,'实测长度'):null,
      width:mode==='area'?value(r.width,null,'实测宽度'):null,
      qty:value(r.qty,null,'数量'),
      unitCents:r.unitCents??toCents(value(r.unitPrice,price?yuan(price.unitCents):null,'单价'))}
    if(r.subtotal!=null&&r.subtotal!=='') row.subtotalCents=toCents(r.subtotal)
    if(defaults.length) notes.push(name+' 补用'+defaults.join('、'))
    if(nsRule&&price) notes.push(name+' 属'+nsRule.kind+'，已映射基准 '+price.code+'（'+price.name+' ¥'+yuan(price.unitCents)+'），请人工复核非标工艺差价')
    lineCents(row)
    return row
  })
  let taxRate
  if(input.taxRate!=null) {rateUnits(input.taxRate); taxRate=Number(input.taxRate)}
  if(!rows.length&&taxRate==null) throw Error('请先输入物料清单')
  return {rows,taxRate,notes}
}

export function parseMaterials(base,raw) {
  if(typeof raw!=='string'||raw.length>100000) throw Error('文本过长，请改用表格导入')
  let text=normalize(raw.trim())
  if(/[-−]\s*\d/.test(text)) throw Error('请核实负数，数量和尺寸须为正数')
  const tax=text.match(/(?:税率|税点|税按|含税|按(?=\s*\d+(?:\.\d+)?\s*%))\s*(?:调到|调整为|改为|改成|设为|按|为|:)?\s*(\d+(?:\.\d+)?)\s*(?:%|个点|点)?|([\d.]+)\s*(?:%|个点)\s*(?:的)?税/)
  if(tax) text=text.replace(tax[0],'').replace(/^(请|帮我|把|将|重算|含税总计|和|大写|\s)+$/,'')
  const chunks=[]
  for(const line of text.split(/[\r\n;。]+/).map(s=>s.trim()).filter(Boolean)) {
    if(/^(?:点位)?编号[,\t|]/.test(line)) continue
    if(/[,\t|](数量|面积|count|area)[,\t|]/.test(line)) {chunks.push(line);continue}
    let part=''
    for(const bit of line.split(/[,、]|另外|还有|以及|再加|再来|然后|和(?=[^\d])/).map(s=>s.trim()).filter(Boolean)) {
      if(part&&(/^(?:[PX]\d|[^\d\s]+.*\d|\d+[^\d]+[\u4e00-\u9fa5]{2,})/i.test(bit)||identify(base,bit).point)
          && !/^(?:[长宽高共每含按做要]|单价|价格|数量|小计|合计|税率|税点|¥|\d+[.\d]*(?:元|块钱|米|㎡|[x×*]))/.test(bit)) {
        chunks.push(part)
        part=''
      }
      part+=(part?',':'')+bit
    }
    if(part) chunks.push(part)
  }
  const rows=chunks.map(s=>parseLine(base,s))
  return build(base,{rows,taxRate:tax?.[1]??tax?.[2]})
}

export function mergeMaterials(q,parsed,method='merge') {
  const result=structuredClone(q)
  const used=new Set([...q.rows,...parsed.rows].map(r=>r.id.toUpperCase()))
  const applied=new Set()
  let next=1
  if(method==='replace') result.rows=[]
  for(const entry of parsed.rows) {
    const row={...entry}
    if(!row.id) {
      do {row.id='X'+String(next++).padStart(2,'0')} while(used.has(row.id))
    }
    used.add(row.id.toUpperCase())
    const at=method==='merge'&&!applied.has(row.id)?result.rows.findIndex(r=>r.id===row.id):-1
    if(at>=0) result.rows[at]=row
    else result.rows.push(row)
    applied.add(row.id)
  }
  if(parsed.taxRate!=null) result.taxRate=parsed.taxRate
  if(result.rows.length>1000) throw Error('合并后超过 1000 行')
  return result
}
export function explain(base,q,report=audit(base,q)) {
  const {issues,computed}=report
  const lines=[computed?'未税 ¥'+yuan(computed.subtotalCents)+'，按 '+q.taxRate+'% 计税 ¥'+yuan(computed.taxCents)+'，含税 ¥'+yuan(computed.totalCents)+'。'+computed.uppercase+'。':'存在无效数字，暂不出具合计。请先核实数量、规格、单价和税率。']
  if(!issues.length) lines.push(q.rows.length+' 个点位与清单一致，逐行取整到分，整单计税一次。')
  else {
    const counts=Object.entries(categories).flatMap(([type,name])=>{
      const n=issues.filter(x=>x.type===type).length
      return n?[name+' '+n+' 处']:[]
    })
    lines.push(counts.join('、')+'。')
    for(const x of issues.slice(0,8)) lines.push((x.index==null?'':'第 '+(x.index+1)+' 行 ')+x.id+' · '+x.message)
    if(issues.length>8) lines.push('其余 '+(issues.length-8)+' 处请在核对结果中逐项查看。')
    if(computed) {
      const diff=computed.totalCents-base.quote.totalCents
      if(diff) lines.push('按现有明细复算，含税金额比基准'+(diff>0?'高':'低')+' ¥'+yuan(Math.abs(diff))+'。')
    }
    lines.push('先核对漏项与重复，再确认规格及单价，最后复核税额和大写。')
  }
  return lines.join('\n')
}


// 仅采信口述中可逐对核对的两个尺寸。单独一个面积数不能还原长宽。
export function statedSize(text,l,w){
  if(!(l>0&&w>0))return false
  const normalized=normalize(String(text))
  const sizes=/(\d+(?:\.\d+)?)\s*(?:米|m)?\s*(?:[x×*✕乘]|[，,、 ]*(?:宽|高|长)[:为]?)\s*(\d+(?:\.\d+)?)/ig
  return [...normalized.matchAll(sizes)].some(m=>Number(m[1])===Number(l)&&Number(m[2])===Number(w))
}
export function privateText(text){
  const s=String(text??'').normalize('NFKC')
  return /[{}\t@]|历史|往年|去年|上次|上回|原始|旧单|底价|成交价|报价单|客户|联系人|手机号|点位编号|含税总计|大写金额|单价.{0,12}(合计|小计)|\d{7}|身份证|对公账户|银行卡|\.xlsx?|\.pdf|\.csv|https?:\/\//i.test(s)||
    /(?:\d[\s-]?){11}/.test(s)||s.split(/\n/).filter(l=>l.trim()).length>6
}

export function statedQuantity(text,value){
  const n=Number(value)
  if(!Number.isFinite(n)||n<=0)return null
  const source=normalize(String(text))
  return [...source.matchAll(/(?:数量|共计?|合计|来|订|做|加|要)\s*[:为]?\s*(\d+(?:\.\d+)?)(?![\d.]|\s*[米元㎡mx×*乘])|(\d+(?:\.\d+)?)\s*(?:个|套|组|块(?!钱)|张|件|条|面|桌|把|台|支|幅|座|盏|根|片|份|排|只|副|对|辆|本|箱)/ig)].some(m=>Number(m[1]||m[2])===n)?n:null
}

// 与当前报价有关的改动留在页面内。先按点位定位，再在对应字段内解释数字。
// 传入上一轮仍有效的单项试算可承接“那改成六个呢”，不把它当成已写入的数量。
const keep = /(?:别动|别改|先不(?:改|动)|不改|不变|保留|保持|照旧|还是原|不要(?:改|动|删|减|取消|撤)|不用(?:改|动|删|减|取消|撤)|不(?:用)?(?:动|调整|取消|撤掉))/
const drop = /撤掉|撤下|拿掉|去掉|移除|取消|删掉|删除|不要了/
const adjust = /改(?=\s*\d)|改[为成到]|改下|改(?:一下)?数量|换成|调整?到|调整?为|涨到|降到|减到|加到|压到|变[成为]|减少?|少[做用要订]|增加|加上|加(?=\s*\d)|多[做用要订]|下调|上调|降价|涨价|只[留要]|改用/
const queryChange = /如果|假如|假设|先别改|先不改|先别动|不写入|别写入|不要写入|只算|试算|能省|会省|能少|差多少|会多|便宜多少|加多少钱/
const quantityUnits = /(?:个|套|组|块(?!钱)|张|件|条|面|桌|把|台|支|幅|座|盏|根|片|份|排|只|副|对|辆|本|箱)/
function locateRow(base,rows,text) {
  const tokens=rows.flatMap((r,i)=>[r.id,r.name,...(base.event?aliases[r.id]||[]:[])]
    .filter(Boolean).map(s=>({i,word:String(s).toLowerCase()})))
  const found=new Set(), used=[]
  const source=text.toLowerCase()
  for(const {i,word} of tokens.sort((a,b)=>b.word.length-a.word.length)) {
    const at=source.indexOf(word)
    if(at<0 || used.some(([a,b])=>at>=a && at+word.length<=b)) continue
    if(word===rows[i].id.toLowerCase() && /[a-z0-9]/.test(source[at+word.length]||'')) continue
    found.add(i); used.push([at,at+word.length])
  }
  if(found.size>1)throw Error('一句涉及多个点位，请用逗号分开写明各自的改动')
  if(!found.size)return null
  const row=rows[[...found][0]]
  if(rows.filter(r=>r.name===row.name).length>1 && !source.includes(row.id.toLowerCase()))
    throw Error('有多个同名点位，请用点位编号核对')
  if(!row.id || rows.filter(x=>x.id===row.id).length!==1) throw Error('点位编号重复或缺失，请先核实原表')
  return row
}

export function previewChange(base,q,input,previous) {
  const s=normalize(input.trim()).replace(/([零〇一二两三四五六七八九十百千]+)(?=改|调|增|减|降|涨)/g,chinese)
  if(![keep,drop,adjust,queryChange,/不对|说错|改口/].some(r=>r.test(s)))return null
  const readOnly=queryChange.test(s)
  if(!s || s.length>8000 || /[-−]\s*\d/.test(s))throw Error('请核实修改范围和正数金额')
  const next=structuredClone(q), changes=[], protectedIds=new Set(), changed=new Set()
  const before=audit(base,q).computed
  if(!before)throw Error('请先补全当前报价的数量、尺寸、单价和税率')
  const getNumbers=part=>[...part.matchAll(/\d+(?:\.\d+)?/g)].map(m=>m[0])
  let last=previous?.id, field=previous?.field
  const pieces=s.replace(/(?:[，,。; ]*(?:先别改|先不改|先别动|不写入|别写入|不要写入|原表不动|先不写)(?:原表|报价|原单)?)(?=[,;。!?？]|$)/g,'')
    .replace(/[,;。]?\s*(?:不对|说错了?|改口)[,;。]?\s*/g,'改为')
    .split(/[,;。\n]|(?:以及|同时|然后|再把|并把)/).map(x=>x.trim()).filter(Boolean)
  for(const part of pieces) {
    if(!/\d/.test(part)&&!drop.test(part)&&!keep.test(part)&&!adjust.test(part))continue
    const tax=/税率|税点/.test(part)
    const explicit=tax?null:locateRow(base,q.rows,part)
    const follow=!explicit && !tax && last && /^(?:(?:如果|那|再|还|就|只|把|它|这个|这项|还是|改为|改成|换成|调整为|减到|降到|加到|数量|单价|长度|宽度|尺寸|减少|增加|少|多)\s*)+[\d]/.test(part)
    const row=explicit || (follow && q.rows.find(r=>r.id===last))
    if(/(?:不要|别|不用|不需|先不|不能|不打算)(?:把|将)?.{0,10}(?:改|调|加|减|拿掉|删除|撤)/.test(part) && !keep.test(part))throw Error('请明确要保留的点位与改动项，报价未改')
    if(/(?:减|加|少|增|降|涨).*(?:还是|或者|或是|还是说|或改)/.test(part))throw Error('请明确一个目标值再试算')
    if(keep.test(part)) {
      if(!row && !tax) {
        if(/\d/.test(part) || adjust.test(part.replace(keep,'')))throw Error('请把保留项和改动项分开说明')
        continue
      }
      const key=tax?'taxRate':row.id
      if(changed.has(key) || adjust.test(part.replace(keep,'')) || drop.test(part.replace(keep,'')))throw Error('同一项同时要求保留和修改，请确认')
      protectedIds.add(key)
      continue
    }
    if(!row && !tax && !changes.length && !readOnly && /(?:另外|再加|增加|加上|添加)/.test(part) && !drop.test(part) && !keep.test(part))return null
    if(!row && !tax) throw Error('请写明当前表里的点位编号或完整名称，再说明改多少')
    const key=tax?'taxRate':row.id
    if(protectedIds.has(key))throw Error('保留的点位又出现改动，请确认')
    const target=tax?next:next.rows.find(r=>r.id===key)
    if(!target)throw Error('同一项既要移除又要修改，请确认')
    const id=tax?'整单':key, name=tax?'税率':row.name
    const clause=tax?part:part.replace(/(?:^|(?<=[^a-z0-9]))[PX]\d+(?![a-z0-9])/gi,code=>code.toLowerCase()===row.id.toLowerCase()?'':code)
    const numbers=getNumbers(clause)
    const action=drop.test(part)?'remove':tax?'taxRate':/单价|每(?:个|件|块|张|平)|元|降价|涨价|价格/.test(clause)?'unitCents':
      /\d\s*(?:米|m)?\s*[×x*乘]\s*\d/i.test(clause)?'size':
      /长度|长改|长从/.test(clause)?'length':/宽度|高改|宽改|宽从/.test(clause)?'width':
      /数量/.test(clause)||quantityUnits.test(clause)?'qty':follow&&field?field:'qty'
    if(changed.has(key+':'+action) || (changed.has(key)&&action==='remove'))throw Error('同一项有多种说法，请只保留最后一次修改')
    let from,to
    if(action==='remove') {
      if(numbers.length) throw Error('请确认整行移除，或明确要减少的件数')
      from=String(row.qty);to='移除整行'
      next.rows.splice(next.rows.indexOf(target),1)
    } else if(action==='size') {
      if(row.mode!=='area'||numbers.length!==2) throw Error('请单独写明新的长和宽，单位用米')
      from=row.length+' × '+row.width+' 米';to=numbers.join(' × ')+' 米'
      ;[target.length,target.width]=numbers.map(Number)
    } else {
      const unit=action==='unitCents'?' 元':tax?'%':action==='qty'?'':' 米'
      const price=action==='unitCents', old=Number(target[action])
      const convert=n=>price?toCents(n):Number(n)
      const desc=n=>(price?yuan(n):String(n))+unit
      if(!adjust.test(clause) && !/(?:由|从)|只剩|改为/.test(clause) && !follow)throw Error('请说明是要改成这个数，还是增减这么多')
      if(!numbers.length||numbers.length>2) throw Error('请分别说清每一项的原数和目标数')
      if(numbers.length===2 && (!/(?:从|由|原来|改为|改成|改到|降到|调到|减到|加到)/.test(clause) || convert(numbers[0])!==old))
        throw Error(name+' 当前为 '+desc(old)+'，与口述起点不一致，请核实')
      const n=convert(numbers.at(-1))
      const absolute=/改(?=\s*\d)|[调涨降增加减压改]到|改[成用为]|调整?为|换成|变[成为]|只[留要剩]/.test(clause)
      const delta=absolute?0:/减少?|少[做用要订]|下调|降价/.test(clause)?-1:/增加|加上|加(?=\s*\d)|多[做用要订]|上调|涨价/.test(clause)?1:0
      if(!delta&&!absolute&&!follow)throw Error('请说明调整后的数量、尺寸或单价')
      if(action==='qty'&&/米|㎡|%/.test(clause))throw Error('请说明要改长度、宽度还是数量')
      if((action==='length'||action==='width')&&row.mode!=='area')throw Error('该行按件计价，没有长宽字段')
      const value=delta?Number((old+delta*n).toFixed(4)):n
      if(!Number.isFinite(value)||value<0||(action==='qty'&&(!Number.isSafeInteger(value)||!value)))
        throw Error('修改后数量须为正整数。整行删除请明确说移除')
      if(tax)rateUnits(value)
      from=desc(old);to=desc(value)
      target[action]=value
    }
    changed.add(key);changed.add(key+':'+action)
    if(from!==to)changes.push({id,name,field:action,from,to})
    if(!tax){last=row.id;field=action}
  }
  if(!changes.length) throw Error('报价未改。请说明需要试算的点位与改动')
  const report=audit(base,next),after=report.computed
  if(!after)throw Error('修改后的数量、尺寸或金额无效，请重新核对')
  return {quote:next,changes,before,after,delta:after.totalCents-before.totalCents,readOnly,
    issues:report.issues.length,context:changes.length===1&&last?{id:last,field}:null}
}

// 模型只负责识别名称和匹配材质。一项的尺寸、件数和单价要能在该项原句中找到。
// 即使同一句出现多项，也不允许拿另一行的数字作证。
export function materialEvidence(base,raw,items) {
  const source=normalize(String(raw)).toLowerCase()
  const compact=s=>normalize(String(s||'')).toLowerCase().trim()
  const spans=items.map(item=>{
    const id=String(item?.id||'').toUpperCase()
    const point=base.points.find(p=>p.id===id)
    const named=compact(item?.name||item?.spoken_name||item?.title)
    const options=[named,point?.name,id,...(base.event?aliases[id]||[]:[])]
      .map(compact).filter(word=>word&&source.includes(word)).sort((a,b)=>b.length-a.length)
    const token=options[0]
    if(!token)return null
    const start=source.indexOf(token)
    if(source.indexOf(token,start+token.length)!==-1)return null
    return {start,end:start+token.length,point,token}
  })
  return spans.map(span=>{
    if(!span)return ''
    const {start,end,point,token}=span
    if(spans.some(s=>s&&s!==span&&s.start<end&&s.end>start))return ''
    const assigned=base.points.find(p=>p.name.toLowerCase()===token || base.event&&aliases[p.id]?.some(s=>s===token))
    if(point && assigned && point.id!==assigned.id)return ''
    const left=Math.max(0,...spans.filter(s=>s&&s.end<=start).map(s=>s.end))
    const right=Math.min(source.length,...spans.filter(s=>s&&s.start>=end).map(s=>s.start))
    const lead=source.slice(left,start).split(/[,;、。\n]|再加|以及|还有|另加|和/).at(-1)
    const tail=source.slice(end,right).split(/[;。\n]|再加|以及|还有|另加/)[0]
      .split(/[,、]|和(?=[^\d])/).filter((s,i)=>!i||/^(?:\s*(?:每|单价|价格|长|宽|高|数量|共|合计|税率|税点|尺寸|规格|[\d.]+\s*(?:元|米|[x×*])))/.test(s)).join(',')
    return lead+token+tail
  })
}
