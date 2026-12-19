import {choose,suitableCopy} from './suggestions.mjs';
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
export function draftReply(r,tone='sincere',history=[],remote=null) {
  oneOf(tone,['sincere','warm','concise']);
  const prior=history.flatMap(h=>[h.draftReply,h.replyText,...(h.previousDrafts||[])]).filter(Boolean);
  const name=r.attributedDish && !audit(r.attributedDish).length && /^[\p{Script=Han}]{2,18}$/u.test(r.attributedDish)?r.attributedDish:'这份餐';
  const details=[
    [/漏汤|漏汁|洒|袋破|渗油|破了/,'餐盒洒漏','封口和装袋'],
    [/漏放|少送|没给|漏送|少了|送错|少放/,'漏送错配','出餐清单和交接'],
    [/头发|异物|不干净|变质|发酸|虫/,'餐品卫生','原料批次和操作台清洁'],
    [/等了|小时|太慢|超时|迟到|出餐慢/,'出餐等候','出锅和交接时间'],
    [/坨|结块|拌不开|煮熟|太硬|偏硬/,'面条口感','煮面火候和出锅时间'],
    [/凉了|冰凉|凉透/,'送达温度','出锅到取餐的间隔'],
    [/备注|不要.+结果/,'口味备注','配餐单上的口味要求'],
    [/分量|份量|几粒|少得/,'分量','称量和浇头用量'],
    [/咸|腻|油重|太辣|偏淡/,'调味','酱料比例和用量'],
    [/态度|敷衍|服务/,'接待','当班服务和交接'],
  ].filter(([re])=>re.test(r.content));
  const focus=details.slice(0,2).map(x=>x[1]).join('和')||r.painPoints[0]||'用餐体验';
  const work=details.slice(0,2).map(x=>x[2]).join('、');
  const concern=topics.find(([tag])=>tag===r.painPoints[0])?.[2]||'结合出餐记录核实您提到的细节';
  const issue=r.sentiment!=='positive';
  if(suitableCopy(remote,prior)&&!/已(解决|处理|改好|整改|通知|核实)|代金券|赠送|退单|包赔|差评改/.test(remote)
      &&(!issue||!details.length||details.some(([,a,b])=>[a,b].some(w=>[...w].some(c=>remote.includes(c))))) )return remote.trim();
  const opening=tone==='warm'?'街坊您好，':tone==='sincere'?'您好，':'';
  const lead=r.sentiment==='negative'?
    ['很抱歉，'+name+'没让您吃得满意。','这次的'+focus+'让您费心了，向您道歉。','没照顾好您的感受，实在抱歉。','您说的'+focus+'问题我们记下了，抱歉让您失望。']:
    r.sentiment==='neutral'?['谢谢您对'+name+'的建议。','感谢特意说说'+focus+'。','关于'+name+'，您的意见我们记下了。']:
    ['谢谢您喜欢'+name+'！','很高兴这次的'+name+'合您的口味。','看到您喜欢'+name+'，我们很开心。','感谢特意写下吃'+name+'的感受。'];
  const praise=[[/分装|包装/,'分装和装袋'],[/备注/,'口味备注'],[/分量|量足/,'分量'],[/鲜|香/,'酱香和鲜味'],[/口感|劲道|弹/,'面条的口感'],[/服务/,'店里的招呼'],[/快|及时/,'出餐节奏']].find(([re])=>re.test(r.content))?.[1];
  const steps=issue?[...(work?['我们会和当班同事核对'+work+'。','下次出餐前会再检查'+work+'。','我们会逐项回查'+work+'，把细节做好。']:[]),'我们会'+concern+'。']:
    (praise?['您提到的'+praise+'，我们会继续用心。',praise+'合意就好，谢谢您的肯定。','谢谢您留意到'+praise+'，也欢迎下次来坐坐。']:
    ['欢迎下次路过时再来坐坐。','有想尝的口味，下回来时也可以告诉我们。','谢谢这份鼓励，我们会用心做每一碗。','愿您每回到店都吃得舒心。']);
  const options=lead.flatMap(a=>steps.map(b=>opening+a+b+(tone==='warm'&&issue?'谢谢您愿意告诉我们。':'')));
  return choose([r.content,r.rating,name,tone,r.painPoints],options,prior)||'谢谢您的反馈，我们会核对出餐记录。';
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
  r.draftReply=draftReply(r,'sincere',state.reviews||[]);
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
