// 两个入口都在本地以同一个目标为单位做组合检索。未识别的文字留给上层拒绝，不能当作无条件查询。
const upper = /外套|外衣|夹克|风衣|卫衣|短袖|t恤/
const noun = '物品|自行车|单车|脚踏车|手提包|手袋|双肩背包|双肩包|背包|书包|拉杆箱|行李箱|旅行箱|电动车|电瓶车|电动自行车|雨伞|长裙|裙子|连衣裙|牛仔裤|长裤|短裤|裤子|外套|外衣|夹克|风衣|短袖t恤|短袖|t恤衫?|卫衣|上衣|衣服|上装|下装'
const color = '(?:深|浅|藏|纯|大|天|亮|墨)?([红蓝黄白黑绿灰橙紫])色?(?:的)?(?:款|式)?'
const token = new RegExp(
  '(但不是|而不是|并不是|并非|不是|不要|不包括|不含|除了|排除|不带|不穿|没穿|未穿|没带|未带|没拿|没背|不背|没有|无|或是|或者|或|而是|改为|改成)?' +
  '(?:身穿|穿着|背着|带着|拿着|提着|拉着|拖着|携带|撑着|穿|背|拿|带|提|拉|打|撑|拖|骑)?' +
  '(?:' + color + '(' + noun + '|包|伞|裤|衣)?|(' + noun + '|伞))', 'g')
const attrs=['upper','garment','lower','bottom']
function feature(color,type) {
  if (type==='物品') return {kind:type,color}
  if (/^(自行车|单车|脚踏车)$/.test(type)) return {kind:'自行车',color}
  if (/^(手提包|手袋)$/.test(type)) return {kind:'手提包',color}
  const kind=type.endsWith('包')?'双肩包':type.endsWith('箱')?'拉杆箱':type.endsWith('车')?'电动车':type.endsWith('伞')?'雨伞':''
  if(kind)return {kind,color}
  if(/裙|裤|下装/.test(type))return {lower:color,bottom:type.includes('裙')?'长裙':type==='下装'?null:'裤子'}
  const garment = !upper.test(type)?null:/卫衣/.test(type)?'卫衣':/短袖|t恤/.test(type)?'T恤':'外套'
  return {upper:color,garment}
}
export function describeFeature(a){
  return a.kind ? (a.color||'')+a.kind : 'bottom' in a ? (a.lower||'')+(a.bottom||'下装') : (a.upper||'')+(a.garment||'上衣')
}
export function normalizeQuery(s){
  return s.replace(/(?:一件|一条|一顶|一把|一个(?!人)|一只|一辆)/g,'')
    .replace(/([点时])一刻/g,'$115分').replace(/([点时])三刻/g,'$145分')
    .replace(/藏青/g,'蓝').replace(/双人/g,'二人').replace(/身着/g,'穿')
    .replace(/(没|不|未)背包/g,'$1背双肩包').replace(/未背/g,'没背')
    .replace(/([红蓝黄白黑绿灰橙紫])色?(或是|或者|或)([红蓝黄白黑绿灰橙紫])色?(双肩包|背包|书包|外套|裤子|上衣|雨伞|长裙|卫衣|行李箱|拉杆箱|自行车|单车|手提包|物品|包)/g,'$1$4$2$3$4')
}
export function parseAppearance(text,f,deny) {
  const groups=[]
  const rest=text.replace(token,(raw,prefix,col,type,plain)=>{
    const a=feature(col,type||plain||'上衣')
    if(prefix?.startsWith('或')){
      if(!groups.length)deny()
      groups.at(-1).options.push(a)
    }else groups.push({negative:!!prefix&&!['而是','改为','改成'].includes(prefix),replace:/^改/.test(prefix),options:[a]})
    return ''
  })
  for(const {negative,replace,options} of groups){
    if(negative){(f.excluded??=[]).push(...options);continue}
    if(options.length>1){(f.alternatives??=[]).push(options);continue}
    const [a]=options
    if(a.kind){
      if(replace)f.items=f.items.filter(x=>x.kind!==a.kind)
      f.items.push(a)
    }else{
      for(const key of Object.keys(a)){
        if(!replace&&f[key]&&a[key]&&f[key]!==a[key]) deny()
        if(replace||a[key])f[key]=a[key]
      }
    }
  }
  return rest
}
export const itemMatch=(it,a)=>(a.kind==='物品'||a.kind===it.kind)&&(!a.color||a.color===it.color)
const has=(person,a)=>a.kind
  ?person.items.some(it=>itemMatch(it,a))
  :attrs.every(k=>!a[k]||person[k]===a[k])
// Free-standing objects are frame-level tags. Never add a person or infer a carrier.
export function targets(row) {
  if (row.people.length) return row.people
  const items=(row.tags||[]).flatMap(tag=>{
    const m=/^([红蓝黄白黑绿灰橙紫]|未知)(自行车|双肩包|手提包|拉杆箱|雨伞)$/.exec(tag)
    return m?[{color:m[1],kind:m[2]}]:[]
  })
  return [{items}]
}
export function matchesAppearance(person,f) {
  return has(person,f) && f.items.every(item=>has(person,item))
    && (f.excluded||[]).every(a=>!has(person,a))
    && (f.alternatives||[]).every(group=>group.some(a=>has(person,a)))
}
export function extraConditions(f) {
  return [...(f.excluded||[]).map(x=>['排除',describeFeature(x)]),
    ...(f.alternatives||[]).map(options=>['任选',options.map(describeFeature).join(' 或 ')])]
}
// 只计算修改一项后的数量，用户修改条件前继续返回原查询的空结果。
// 生成新查询并重新解析校验，避免抓拍排序、导出和用户看到的条件不一致。
function queryFor(f){
  const time=f.from&&f.to?f.from+'-'+f.to:f.from?f.from+'后':f.to?f.to+'前':''
  return [time, f.camera&&f.camera.replace(/CAM-0?(\d+)/,'$1号摄像头'), f.count?f.count+'人':'',
    f.palette?f.palette+'色系':'', f.upper||f.garment?describeFeature({upper:f.upper,garment:f.garment}):'',
    f.lower||f.bottom?describeFeature({lower:f.lower,bottom:f.bottom}):'',
    ...f.items.map(describeFeature),...(f.excluded||[]).map(x=>'排除'+describeFeature(x)),
    ...(f.alternatives||[]).map(group=>group.map(describeFeature).join('或'))].filter(Boolean).join('，')
}
export function suggestFilter(f,count){return offerFilter(f,count)?.message||''}
export function offerFilter(f,count,parse) {
  const fields=[['时间','from','to'],['点位','camera','pointId'],['人数','count'],['上装','upper','garment','palette'],
    ['下装','lower','bottom'],['随身物品','items'],['排除条件','excluded'],['任选条件','alternatives']]
  const options=[]
  for(const [label,...keys] of fields){
    if(!keys.some(k=>Array.isArray(f[k])?f[k].length:f[k]))continue
    const copy={...f}
    for(const key of keys)if(key in copy)copy[key]=Array.isArray(copy[key])?[]:null
    const hits=count(copy)
    if(hits){
      let query=queryFor(copy)
      if(parse&&query){
        try{if(query.length>180||queryFor(parse(query))!==query)query=''}catch{query=''}
      }
      options.push({label,hits,query,message:'仅放宽'+label+'可查看 '+hits+' 张。当前条件已保留。'})
    }
  }
  const best=options.sort((a,b)=>a.hits-b.hits)[0]
  return best||null
}
