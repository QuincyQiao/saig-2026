import {randomUUID} from 'node:crypto';
import { audit, guard, lookup, maskPII, number, oneOf, requireThat, str, strings } from './compliance.mjs';

const topics = [
  ['卫生',/异物|头发|虫|不干净|发酸|变质|吃坏|拉肚子|不卫生/,'请值班负责人核查这一批原料和操作台的清洁记录'],
  ['漏送错配',/没给|漏放|少放了|忘了放|少了.{0,4}蛋|没放|漏送|漏了.{0,2}蛋|送错|错单|少送|缺了/,'按下单明细逐件复核餐品、加料和餐具'],
  ['包装洒漏',/(?<!没)(?:洒|漏汤|漏汁|漏了|撒了)|渗油|袋破|破了|扣紧|封口没|压扁/,'检查打包封口，把酱汁和面条分装后再核对盒盖'],
  ['口感',/(?<![没不])坨|结块|拌不|夹生|偏硬|太硬|软烂|硬邦邦|没煮熟|偏软|糊成/,'核对煮面时间和出锅到打包的间隔'],
  ['出餐时效',/慢|等了|迟到|小时|凉了|凉透|冰凉|温温|微温|超时|才到/,'回查接单、出锅和交接时间，调整高峰期出餐顺序'],
  ['备注',/备注|不要.{0,4}结果/,'把口味备注单独标出，在装袋前再读一遍'],
  ['分量',/分量|份量|缩水|几粒|数了|半碗|太少|不够吃|就一颗|少了点/,'核对盛面和浇头的分量标准'],
  ['调味',/咸|油|腻|辣|淡|腥|甜|偏老/,'复核酱料比例，留意咸淡和油量'],
  ['价格',/贵|价格|性价比/,'核对菜单价格和份量说明'],
  ['服务',/敷衍|态度|没人接|服务/,'和当班同事核实接待及交接经过']
];
export function classifyReview({content,rating}) {
  const t = content.replace(/\s/g,'');
  const tags = topics.filter(([,re])=>re.test(t)).map(([tag])=>tag);
  const sarcasm = /[“"‘](?:贴心|感人|惊喜|快|好吃|用心|准时|棒|不错)[”"’]|谢谢.{0,8}减肥|吃了个寂寞|建议改名|好评给骑手|真会省|感人.{0,5}(?:分量|速度)|数得清|(?:真|可真|太|好|真是).{0,6}(?:快|棒|贴心|厉害|惊喜|好吃|感人|不错).{0,30}(?:才到|等了|小时|坨|洒|漏|没给|没放|一粒|发霉|凉|分钟|难吃)/.test(t);
  const severe = /难吃|失望|差评|拒绝|不敢吃|再也不|不会再|不推荐|不好吃|吃不下|踩雷|太差|很差|退钱|退款|咸死|发苦|没法|糟糕|敷衍|一小时|差劲|又坨|太慢/.test(t) ||
    tags.some(k=>['卫生','漏送错配','包装洒漏'].includes(k)) || /(?<!没)(?<!不)坨(?:了|成|得)|凉透/.test(t);
  const mixed=/一般|中规中矩|还行|不过|就是|偏[咸甜硬软淡]|略微|稍微|建议|有点|美中不足|无功无过/.test(t);
  const praise=/好吃|喜欢|推荐|入味|满意|回购|不错|香浓|很棒|量足|还来|赞/.test(t);
  const sentiment = sarcasm || severe || rating<=2 ? 'negative' :
    mixed || rating===3 ? 'neutral' : rating>=4 || praise ? 'positive':'neutral';
  const confidence = sarcasm || (severe && rating<=2) || (praise && rating>=4) ? 0.97 :
    (severe && rating>=4) ? 0.84 : mixed ? 0.91 : 0.82;
  return { sentiment, sentimentLabel:{negative:'差评',neutral:'中评',positive:'好评'}[sentiment],
    sarcasm, confidence, painPoints:sentiment==='positive'?[]:tags, urgentAlert:sentiment==='negative' };
}
export function draftReply(r, tone='sincere') {
  oneOf(tone,['sincere','warm','concise']);
  const name = r.attributedDish && !audit(r.attributedDish).length ? r.attributedDish : '这份餐';
  const concern = topics.find(([tag])=>tag===r.painPoints[0])?.[2] || '结合出餐记录核实您提到的细节';
  const opening = tone==='warm'?'街坊您好，':tone==='sincere'?'您好，':'';
  let text;
  if (r.sentiment==='positive') {
    const detail = /分装|包装/.test(r.content)?'您提到的分装细节，我们会继续留意。':
      /备注/.test(r.content)?'每次打包前，我们都会认真核对您的口味备注。':
      /分量|量足/.test(r.content)?'吃得饱、吃得合口就好。':'欢迎下次再来尝尝。';
    text=opening+'谢谢您喜欢'+name+'！'+(tone==='concise'?'':detail);
  } else {
    text=opening+(r.sentiment==='negative'?'很抱歉，'+name+'让您失望了。':'感谢您对'+name+'的建议。')+
      '我们会'+concern+'。'+(tone==='warm'?'也谢谢您特意告诉我们。':'');
  }
  return audit(text).length ? '谢谢您的反馈，我们会请当班同事核对出餐记录。' : text;
}
export function createReview(b, state) {
  const order=b.orderId?lookup(state.orders,b.orderId):null;
  const content=maskPII(str(b.content,1200));
  const rating=number(b.rating,1,5);
  const dishesOrdered=order?order.items.map(i=>i.name):strings(b.dishesOrdered).map(maskPII);
  const dish=state.menu.filter(d=>!d.system).find(d=>[d.name,...d.aliases].some(name=>content.includes(name)));
  const attributedDish=dishesOrdered.find(n=>content.includes(n)) || dish?.name || dishesOrdered[0] || '';
  const r={id:randomUUID(),orderId:order?.id??null,createdAt:new Date().toISOString(),
    author:maskPII(str(b.author,60,true)||'匿名食客').slice(0,1)+'***',rating,dishesOrdered,attributedDish,
    content,...classifyReview({rating,content}),status:'pending',ownerConfirmed:false};
  r.draftReply=draftReply(r);
  return r;
}
export function publishReview(r,b) {
  requireThat(b.ownerConfirmed===true,'需店主明确确认后才能发布');
  requireThat(r.status!=='published','该评价已回复',409);
  const replyText=str(b.replyText,600);
  guard(replyText);
  const now=new Date().toISOString();
  Object.assign(r,{replyText,status:'published',ownerConfirmed:true,confirmedAt:now,publishedAt:now,urgentAlert:false});
}
export function publicReview({id,createdAt,author,content,rating,dishesOrdered}) {
  return {id,createdAt,author,content,rating,dishesOrdered};
}
export function reviewStats(reviews) {
  const out={total:reviews.length,positive:0,neutral:0,negative:0,urgent:0,pending:0,published:0};
  for (const r of reviews) { out[r.sentiment]++; out[r.status]++; if(r.urgentAlert) out.urgent++; }
  return out;
}
