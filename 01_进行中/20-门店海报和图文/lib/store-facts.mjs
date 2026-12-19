// 独立版和整合版只以各自当前门店配置、可售菜单为准。金额统一换算到分。
const digits='零一二三四五六七八九';
const num='(?:[0-9]+(?:[.][0-9]+)?|[零〇一二两三四五六七八九十百千]+(?:点[零一二三四五六七八九]+)?)';
export const pricePattern=new RegExp('(?:[¥￥]\\s*('+num+')(?:\\s*[元块])?|('+num+')\\s*(?:元|块)(?:钱|([0-9零一二三四五六七八九])(?!碗|份|杯|个|人|盒|斤|扎|起|张)(?:角|毛)?)?)','gu');
const hourPair=/^(?:[01]\d|2[0-3]):[0-5]\d-(?:[01]\d|2[0-3]):[0-5]\d$/;
export const validHours=value=>typeof value==='string'&&hourPair.test(value)&&value.slice(0,5)!==value.slice(-5);
const norm=value=>String(value??'').normalize('NFKC').replace(/\p{Cf}/gu,'').trim();
export const sensitive=text=>/(?:\d[ -]*){7,}|[\w.+-]+@|(?:微信|联系人|客户姓名|住址|收货地址|我叫|身份证|电话|手机号|门牌号|订单号|报价单|保密|内部图纸)/i.test(norm(text));
function value(text){
  if(/^[\d.]+$/.test(text))return Number(text);
  const [whole,frac='']=text.replace(/两/g,'二').replace(/〇/g,'零').split('点');
  let n=0,d=0;
  for(const c of whole){
    const f={十:10,百:100,千:1000}[c];
    if(f){n+=(d||1)*f;d=0;}else d=digits.indexOf(c);
  }
  return n+d+Number('0.'+[...frac].map(c=>digits.indexOf(c)).join(''));
}
export const inStock=d=>!d.hidden&&!d.soldOut&&(d.stock==null||d.stock>0);
export function copyMenu(copy) {
  const items=(copy.menu?.sections||[]).flatMap(s=>s.items||[]);
  const combos=(copy.menu?.combos||[]).map(c=>({...c,soldOut:c.soldOut||c.parts.some(([id,q])=>{
    const d=items.find(i=>i.id===id);
    return !d||!inStock(d)||d.stock!=null&&d.stock<q;
  })}));
  return [...items,...combos].map(d=>({...d,priceCents:Math.round(d.price*100),
    aliases:[...(d.aliases||[]),d.name.replace(/^(招牌|麻酱|冰镇|老武汉)/,'')]}));
}
export function mentionedDishes(text,menu) {
  const q=norm(text),found=[];
  for(const d of menu.filter(d=>!d.system)){
    for(const name of new Set([d.name,...(d.aliases||[])])){
      const key=norm(name);
      if(key.length<2)continue;
      let start=0,at;
      while((at=q.indexOf(key,start))!==-1){
        found.push({dish:d,at,end:at+key.length,term:key});
        start=at+key.length;
      }
    }
  }
  const result=[];
  for(const m of found.sort((a,b)=>a.at-b.at||b.end-a.end)){
    if(result.at(-1)?.end>m.at)continue;
    result.push(m);
  }
  return result;
}
export function storeClaims(input,menu,shop={},selected=[]) {
  const text=norm(input);
  const hits=[];
  const add=(category,label,word)=>hits.push({category,label,word,law:label});
  if(sensitive(text))add('private','请移除联系方式或内部资料','敏感内容');
  const mentions=mentionedDishes(text,menu);
  for(const {dish} of mentions)if(!inStock(dish))add('stock','菜品已经售罄或停售',dish.name);
  const seen=new Set(),prices=[];
  for(const m of text.matchAll(pricePattern)){
    const raw=m[1]||m[2],n=value(raw)+(m[3]?value(m[3])/10:0);
    const before=mentions.filter(x=>x.end<=m.index&&!/[。\n；]/.test(text.slice(x.end,m.index))).at(-1);
    const after=mentions.find(x=>x.at>=m.index+m[0].length&&/^[ 一每碗份杯个盒扎的]*$/.test(text.slice(m.index+m[0].length,x.at)));
    // “十元一碗热干面，十五元一份馄饨”第二个价格不能再挂到前一道菜。
    const separator=before&&/[，,；;、。]/.test(text.slice(before.end,m.index));
    const target=after&&(!before||separator)?after.dish:before?.dish??(selected.length===1?selected[0]:null);
    prices.push({at:m.index,end:m.index+m[0].length,dish:target});
    if(!target||Math.abs(target.priceCents-n*100)>1e-6){
      const label=target?target.name+'现价 ¥'+(target.priceCents/100).toFixed(2):'请注明价格对应的菜品';
      add('price',label,m[0]);
    }else seen.add(target.id);
  }
  const clean=text.replace(/[\s]/g,'').replace(/[～~至到—–]/g,'-');
  const range=clean.matchAll(/(?<!\d)(\d\d?:\d\d)-(\d\d?:\d\d)(?!\d)/g);
  let rest=clean;
  for(const m of range){
    const pair=m[1].padStart(5,'0')+'-'+m[2].padStart(5,'0');
    if(!validHours(shop.hours)||pair!==shop.hours)add('hours','营业时段与门店资料不符或尚未登记',m[0]);
    rest=rest.replace(m[0],'');
  }
  if(/(?:全天|通宵|二十四小时|24小时|全年无休|不打烊)|(?:早上?|中午|下午|晚上?|开门|打烊|营业|开店|闭店).{0,8}(?:[0-9一二三四五六七八九十]+[点时]|\d+:\d+)|\d+:\d+|[零一二三四五六七八九十0-9]+点(?:开|关|打烊|营业)/.test(rest))
    add('hours','请按已登记的起止时间填写营业时段','营业时间');
  if(/买[一二三四五六七八九十\d]+(?:赠|送|免)|满[零一二三四五六七八九十百\d.]+(?:元|块)?[减送赠]|半价|第二[份杯碗件]免费|免费(?:领|赠|送|吃|喝)|[一二三四五六七八九十0-9.]+折|限时特价|立减|赠券|送券|买赠|优惠券|月售[一二三四五六七八九十百千万\d]+|销量[冠第]|好评率/.test(clean))
    add('offer','活动或销量没有对应经营记录','活动信息');
  if(/(?:地址|门店位置|导航)-?[:：]|(?:街|路|巷)[0-9一二三四五六七八九十百]+号|[A-Z]\d?出口/.test(clean)&&(!shop.address||!text.includes(shop.address)))
    add('location','请核实门店地址','地址');
  for(const part of text.matchAll(/(?:主打|推荐|主推|新品|现售|新上架|今日供应|招牌菜)[「『【“：:\s]*([\p{Script=Han}]{2,14}?(?:面|饭|汤|茶|粉|粥|咖啡|奶昔|饺子|馄饨|火锅|烧烤|套餐))(?=[」』】”，。！、\s\d]|只卖|仅售|$)/gu)){
    if(!mentions.some(x=>part[1].includes(x.term)))add('dish','当前菜单查不到该商品',part[1]);
  }
  return {hits:[...new Map(hits.map(h=>[h.category+':'+h.word,h])).values()],checkedPrices:[...seen],mentions,prices};
}
