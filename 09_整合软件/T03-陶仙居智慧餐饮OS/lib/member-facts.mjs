// 仅用当前门店可售菜品和本会员的净消费明细。总额记账不能反推出吃过什么。
export const availableDish=d=>!!d&&!d.system&&d.id!=='box'&&!d.soldOut&&!d.hidden&&(d.stock==null||d.stock>0);
export const exampleOrder=o=>!!(o.isSimulated||o.simulated||o.demo);
export function isSettled(o,now){
  if(o.awaitingApproval||o.rejectedAt||o.voidedAt||o.cancelledAt||
      ['cancelled','rejected','refunded','voided','unpaid','pending_approval'].includes(o.status))return false;
  if(!(Date.parse(o.paidAt||o.createdAt)<=+now))return false;
  return o.paidAt?Number.isSafeInteger(o.paidCents)&&o.paidCents>0:Number.isFinite(o.finalAmount)&&o.finalAmount>0;
}
export function diningFacts(orders,member,menu,now=new Date()){
  const settled=orders.filter(o=>o.memberId===member.id&&isSettled(o,now))
    .sort((a,b)=>Date.parse(b.paidAt||b.createdAt)-Date.parse(a.paidAt||a.createdAt));
  const actual=settled.filter(o=>!exampleOrder(o));
  const records=actual.length?actual:settled;
  const lastDishes=[];
  const sales=new Map();
  for(const order of records){
    for(const row of order.items||[]){
      const d=menu.find(x=>row.itemId?x.id===row.itemId:x.name===row.name);
      if(!availableDish(d)||!Number.isSafeInteger(row.qty)||row.qty<=0)continue;
      if(order===records[0])lastDishes.push(d.name);
      sales.set(d.name,(sales.get(d.name)||0)+row.qty);
    }
  }
  const explicit=menu.find(d=>d.name===member.favoriteDish&&availableDish(d));
  const ordered=[...sales].sort((a,b)=>b[1]-a[1])[0];
  const last=records[0];
  const amountCents=records.reduce((sum,r)=>sum+(r.paidAt?r.paidCents:Math.round(r.finalAmount*100)),0);
  return {records,count:records.length,amountCents,simulated:!actual.length&&records.length>0,
    lastDishes,purchasedDishes:[...sales.keys()],lastVisitAt:last?.paidAt||last?.createdAt||null,
    dish:explicit?.name||ordered?.[0]||'',quantity:explicit?sales.get(explicit.name)||0:ordered?.[1]||0,
    source:explicit?'会员登记':ordered?'消费明细':'暂无可核实菜品'};
}

const numeral='[0-9零〇一二两三四五六七八九十百千万点.]+';
const parts=new RegExp('满('+numeral+')(?:块钱?|元)?(?:立)?减('+numeral+')(?:块钱?|元)?','g');
const money=new RegExp('(?:[¥￥]'+numeral+'|'+numeral+'(?:元|块|折|代金券|分券|抵用券)|(?:立减|抵扣|减免|赠送|返现)'+numeral+')');
const points=new RegExp('('+numeral+')(?:个|点)?积分|积分(?:余额|有|为|还剩)?(?:是)?('+numeral+')','g');
const compact=s=>String(s||'').normalize('NFKC').replace(/[\s\p{Cf}]/gu,'');
function decimal(s){
  if(/^\d+(?:\.\d+)?$/.test(s))return Number(s);
  const digits='零一二三四五六七八九',v=s.replace(/两/g,'二').replace(/〇/g,'零');
  if(!/^[一二三四五六七八九]?十[一二三四五六七八九]?$|^[零一二三四五六七八九]$/.test(v))return NaN;
  if(!v.includes('十'))return digits.indexOf(v);
  const [t,u]=v.split('十');
  return (t?digits.indexOf(t):1)*10+(u?digits.indexOf(u):0);
}

// 发送时重新核对。生成时通过的权限、券、积分或菜品可能已经变化。
export function messageProblem(message,{coupons=[],balance,birthday=false,menu=[],dish='',hours='',days=null,lastDishes=[],purchasedDishes=[],purchases=0}={}){
  let text=compact(message);
  if(!text||/(\d[.-]?){7,}|[\w.+-]+@|(?:身份证|手机号|微信号|电话|私信联系|订单号|客户姓名|保密|内部报价)|(?:https?:\/\/|www\.)/iu.test(text))
    return '请删除个人信息、链接或内部资料';
  if(/(?:无法|不支持|不允许|不可|不能|不接受|禁止)(?:取消|退订|退出)/.test(text))return '请保留可用的退订方式';
  if(/(?:您|你)(?:经常|常常|常来|总是|总来|多次)(?:来|点|光顾|惠顾)?/.test(text)&&purchases<2)return '缺少多次消费记录';
  if(/生日/.test(text)&&!birthday)return '生日月份不符';
  const matches=[...text.matchAll(parts)];
  for(const [,min,off] of matches){
    if(!coupons.some(c=>c.minSpend===decimal(min)&&c.discountAmount===decimal(off)))return '未找到匹配且有效的满减权益';
  }
  text=text.replace(parts,'');
  for(const m of text.matchAll(points))if(decimal(m[1]||m[2])!==balance)return '请核对当前可用积分';
  if(money.test(text)||/半价|免单|免费|买.+?送|赠送|现金红包|返现|无门槛|限时|任选|不限量|送积分|积分翻倍|送券|几折|不排队|备足|刚出锅|售罄|断货|今日上新/.test(text))
    return '价格、库存或优惠承诺缺少经营依据';
  if(/券/.test(text)&&(!coupons.length||/已到账|已发放|专享折扣|即将过期|过期前|今天到期|明天到期|随时可用/.test(text)))return '请核实券的归属、有效期和使用条件';
  if(/生日.{0,6}券/.test(text)&&!coupons.some(c=>c.type==='BIRTHDAY'||c.kind==='birthday'||/生日/.test(c.title||'')))return '没有对应的生日券';
  for(const [,n] of text.matchAll(/([零一二三四五六七八九十百\d]+)天前/g))if(decimal(n)!==days)return '到店日期没有消费记录支持';
  if(hours)text=text.replaceAll(compact(hours),'');
  if(/\d+:\d+|24小时|不打烊|全天营业|营业至|[一二三四五六七八九十\d]+点(?:营业|开门|关门|打烊)|(?:早上|晚上|下午|营业到|营业时间)[一二三四五六七八九十\d]+点/.test(text))return '请核对营业时间';
  const itemNames=d=>[d.name,...(d.aliases||[]),d.name?.replace(/^(?:武汉芝麻|招牌|麻酱|冰镇|手工)/,'')]
    .filter(s=>typeof s==='string'&&s.length>=2);
  const lastOrder=/(?:上次|上回|上一单|上一次|最近一次).{0,8}(?:吃|点|买|喝|选|要)/.test(text);
  const previous=/(?:您|你)(?:之前|曾经|以前|曾)?(?:吃过|点过|买过|喝过|选过)/.test(text);
  if(lastOrder&&!lastDishes.length||previous&&!purchasedDishes.length)return '没有对应的点单明细';
  for(const d of menu){
    if(!itemNames(d).some(name=>text.includes(name)))continue;
    if(!availableDish(d))return '所提菜品已停售或售罄';
    if(lastOrder&&!lastDishes.includes(d.name)||previous&&!purchasedDishes.includes(d.name))return '点单菜品与消费明细不符';
  }
  if(/(?:您|你)(?:平时|上次|最)?(?:常点|喜欢|偏爱|爱吃|点过)/.test(text)&&(!dish||!text.includes(dish)))return '没有这项口味或消费记录';
  for(const name of [...menu.filter(availableDish).flatMap(itemNames),dish].filter(Boolean).sort((a,b)=>b.length-a.length)){
    text=text.replaceAll(name,'菜品');
  }
  for(const m of text.matchAll(/(?:推荐|主推|新品|新上|供应|特供|尝尝|来份|一碗|爱吃|来吃)[「【“]*((?:(?!菜品)[\p{Script=Han}]){1,12}?(?:面|汤|茶|饭|粉|粥|火锅|奶昔|饺子|馄饨|龙虾|烤鸭|烤肉|套餐))(?=[」】”，。！、,！!?.]|$)/gu)){
    if(!['热面','热乎面','碗热面','碗热乎面'].includes(m[1]))return '商品未在可售菜单中核实';
  }
  return '';
}
