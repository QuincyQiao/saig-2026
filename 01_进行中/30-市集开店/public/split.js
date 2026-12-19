// 拆分口述和粘贴的原文。只移动分隔符，不补写商品、金额或营业安排。
const price = /[￥¥]|(?:[\d０-９一二两三四五六七八九十百千]+\s*(?:元|块))|免费/
const place = /(?:黎黄陂|[路街巷]口|市集|广场|摊位|摊号|号摊|[A-Za-z]-?\d{1,4}|(?:周|星期)[一二三四五六日末天]|每天|每日|营业|出摊|\d+[:：点])/
const service = /^(?:满\d|可?现场|可?自带|可?定制|售后|退换|过敏|材质|保养|工艺|小贴士|保存|含|不含|原料|成分|酒精|保质期)/
export function splitSentences(raw) {
  const text=raw.trim()
  const lines=text.split(/\s*\n+\s*/).filter(Boolean)
  if(lines.length===3)return lines
  const parts=text.split(/[。！？!?；;\n]+/).map(s=>s.trim()).filter(Boolean)
  const start=parts.findIndex(p=>price.test(p))
  const end=parts.findIndex((p,i)=>i>start&&(place.test(p)||service.test(p)))
  if(start>0&&end>start)return [parts.slice(0,start).join('。'),parts.slice(start,end).join('，'),parts.slice(end).join('。')]
  const chunks=text.replace(/(?:我?在|位于)([^，,。；;\s]{2,24}?)开(?:了)?一家叫([^，,。；;]+?)的(?:小?店|摊子?)/,'店叫$2，在$1').split(/[，,。！？!?；;\n]+/).map(s=>s.trim()).filter(Boolean)
  const isPrice=c=>price.test(c)||(!place.test(c)&&/[\u4e00-\u9fff]\s*\d+(?:\.\d+)?$/.test(c))
  const first=chunks.findIndex(isPrice)
  if(first<0)return parts.length===3?parts:[text,'','']
  const who=[], goods=[], where=[]
  for(const [i,chunk] of chunks.entries()){
    let c=chunk
    if(i===0||i===first){
      const at=c.search(/(?:主打|主营|我卖|售卖|卖|推出|招牌是|有售)(?=.+(?:元|块|[￥¥]))/)
      if(at>0){
        const intro=c.slice(0,at)
        if(place.test(intro)&&/^(?:在|位于)/.test(intro)&&who.length)where.push(intro)
        else who.push(intro)
        c=c.slice(at)
      }
    }
    if(i<first&&!isPrice(c)){
      const pitch=c.match(/^(?:我?在|位于)(.+?)(?:摆摊)?(?:主打|卖|售卖)([^，,]+)$/)
      if(pitch&&place.test(pitch[1])){
        where.push(pitch[1])
        who.push('卖'+pitch[2])
        continue
      }
      if(place.test(c)&&!/(?:我是|店名|我叫|店叫|叫做|「)/.test(c))where.push(c)
      else if(i===first-1&&/(?:均为|都是|各|每款)/.test(chunks[first])&&who.length)goods.push(c)
      else who.push(c)
      continue
    }
    if(isPrice(c)&&!service.test(c)){
      // “茶托18元在江滩A08出摊”也可没有逗号。
      const tail=c.match(/(.+(?:元|块钱?)(?:一[件杯份个张])?)\s*((?:我?在|位于|摊位|每周|周[一二三四五六日末]|每天|营业时间).+)$/)
      if(tail){goods.push(tail[1]);where.push(tail[2])}
      else goods.push(c)
    }else where.push(c)
  }
  return [who.join('，'),goods.join('，'),where.join('，')]
}
