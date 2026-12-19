// 只在本项目内比较已保存的版本。取回布置和配色，不复用历史价格、权限及签收。
import { clone, bill, themes, setLighting, lockedPoint, errors, cash } from './design.js'
import { normalizeNumbers } from './quantities.js'
import { quoteDelta, differences, quoteText } from './changes.js'

export function versionRequest(text, latest) {
  const t=normalizeNumbers(text).replace(/\s+/g,'')
  const refs=Array.from(t.matchAll(/第?(\d+)版(?:本)?|版本(\d+)|上(?:一|1)?版|初版|最初(?:的)?版本/g))
  if(!refs.length || !/(?:沿用|采纳|采用|还原|恢复|切[回换]|换[成回]|配色|颜色|改回|回到|参照|还是用|使用|用第|对比|比较|照着)/.test(t)) return null
  const invalid={error:'请分开指定布置和配色，例如“沿用第 2 版布置，配色换回第 1 版”。'}
  if(!latest || /不要|暂不|别用|不准|取消|审批|签收|单价|预算|人数|税率|折扣|批准|发送|锁定|删除|减掉|增加|撤销|导出/.test(t))return invalid
  if(refs.length>2)return invalid
  const values=refs.map(m=>m[0].startsWith('上')?latest-1:m[1]||m[2]?Number(m[1]||m[2]):1)
  if(values.some(n=>!Number.isSafeInteger(n)||n<1||n>latest))return {error:'未找到指定版本。当前最新为第 '+latest+' 版，请核对版本号。'}
  // 不能忽略“再加两把椅子”或未能解释的其他要求。
  const residue=refs.reduce((s,r)=>s.replace(r[0],''),t)
    .replace(/(?:比较一下|对比一下|配色|颜色|色调|风格|布置|布场|布局|方案|点位|设计|当前|还是|仍然|照着|沿用|换回|换成|回到|切回|切换|采用|采纳|还原|恢复|改回|参照|对比|比较|使用|预览|试算|刚才|刚刚|不过|但是|同时|帮我|看看|先看|给我|想要|改成|换为|再用|其他不变|其余不变|先别改|不保存|别改动|到|的|取|用|把|和|跟|将|从|请|只|先|再|就|一下|来|看|吧|呢|[，、,。.!！?？])/g,'')
  if(residue)return invalid
  const color=/(配色|颜色|色调)/.exec(t)
  if(refs.length===1)return color?{color:values[0]}:{layout:values[0]}
  if(!color)return invalid
  const first=refs[0],second=refs[1]
  const prefix=t.slice(0,first.index)
  const between=t.slice(first.index+first[0].length,second.index)
  const firstColor=color.index<first.index || color.index<second.index && /^(?:的)?(?:配色|颜色|色调)/.test(between) && !/[，,、]|不过|但是/.test(prefix.slice(color.index))
  return firstColor?{color:values[0],layout:values[1]}:{layout:values[0],color:values[1]}
}

export function historicalChange(project,request,versions,guards={}) {
  const s=project.variants[project.active||0]
  const next=clone(s), notes=[]
  const read=n=>{
    const row=versions.find(x=>x.revision===n)
    const p=row?.project, saved=p?.variants?.[p.active||0]
    if(!saved)throw Error('请核对项目中的第 '+n+' 版是否仍存在')
    return {p,saved}
  }
  if(request.layout){
    const {p,saved}=read(request.layout)
    if(saved.w!==s.w||saved.d!==s.d||saved.venue!==s.venue||saved.photo!==s.photo||
      ['planRefUrl','customPhotoUrl','customPhoto','planBounds'].some(k=>JSON.stringify(project[k]||null)!==JSON.stringify(p[k]||null)))
      throw Error('场地或底图已更换。请先核对尺寸、底图和布置，不能直接沿用旧点位。')
    const places=new Map(saved.pt.map(p=>[p.id,p]))
    for(const point of s.pt){
      if(lockedPoint(s,point,guards,true)&&JSON.stringify(point)!==JSON.stringify(places.get(point.id)))
        throw Error(point.id+' 已锁定或手动调整，本次不能直接替换。')
    }
    next.pt=clone(saved.pt);next.zones=clone(saved.zones||[])
    next.seq=Math.max(s.seq,saved.seq)
    if(!request.color)next.theme=saved.theme
    setLighting(next,saved.lighting)
    notes.push('布置与灯光取自第 '+request.layout+' 版')
  }
  if(request.color){
    next.theme=read(request.color).saved.theme
    notes.push('配色取自第 '+request.color+' 版')
  }
  if(!themes[next.theme]) throw Error('历史配色已不可用')
  const past=new Set(errors(s))
  const problem=errors(next).find(x=>!past.has(x))
  if(problem)throw Error(problem+'。请先核对点位。')
  const same=['pt','zones','theme','lighting'].every(field=>JSON.stringify(s[field])===JSON.stringify(next[field]))
  next.version=(s.version||0)+1
  const quote=quoteDelta(s,bill(s),next,bill(next))
  const diff=differences(s,next)
  const moved=next.pt.filter(p=>s.pt.some(v=>v.id===p.id&&(v.x!==p.x||v.y!==p.y||v.type!==p.type||v.length!==p.length||v.depth!==p.depth)))
  if(moved.length)notes.push(moved.length+' 个点位的位置或规格不同')
  if(quote.budgetCents && quote.afterCents>quote.budgetCents)notes.push('超预算 '+cash(quote.afterCents-quote.budgetCents))
  const message=(same?'当前布置已经相同。':'仅试算，当前方案未改。')+notes.join('，')+'，使用「'+themes[next.theme][0]+'」配色。沿用当前价目表、税率和项目人数。'+quoteText(quote)
  return {mode:'change',changed:!same,message,quote,diff,next}
}
