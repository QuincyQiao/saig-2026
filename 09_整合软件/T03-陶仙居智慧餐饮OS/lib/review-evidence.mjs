// 评价只证明顾客说过什么，不能证明门店已整改或已提供补偿。
export function reviewText(value) {
  return String(value??'').normalize('NFKC').replace(/\s+/g,'')
    .replace(/(?:没(?:有)?|并未|并非|不)(?:说|觉得|认为|是|算)?(?:难吃|不新鲜|不卫生|变质|发霉|漏配|漏掉|不干净|那么慢|不值|问题|不好吃)/g,' ')
    .replace(/(?:并非|没有|没|不曾|并无|不)(?:出现|发生|发现|看到|吃到|遇到|觉得|感觉|算|是|太|那么|怎么|再|过)?(?:洒漏|洒|撒|漏汤|漏油|漏汁|漏装|漏放|漏送|漏|坨|结块|渗油|超时|等很久|慢|凉|贵|咸|油腻|辣|硬|头发|异物|虫子?|变质|发酸|拉肚子)(?:了|过)?/g,' ')
    .replace(/(?:不是|并非)(?:餐盒|包装|面条|出餐|配送|服务|态度|味道|分量|份量)(?:有问题|的问题|不好|差|太慢|慢|少|不够)/g,' ')
    .replace(/(?:没|没有|并没有)少(?:给|放|送|装)/g,' ');
}

const issues=[
  ['卫生',/头发|虫子?|异物|不干净|变质|拉肚子|酸馊|发馊|发酸|不新鲜|不卫生|肚子疼|吃坏|塑料片|蛋壳/,'餐品卫生','原料批次和操作台清洁记录'],
  ['漏送错配',/没(?:有)?(?:给|放|带|配|送|装)|没拿到|漏了|漏掉|漏配|漏放|少放了|漏装|少送|送错|配错|忘了放|没筷子|少了.{0,5}蛋|漏送|缺了/,'漏配或错配','小票、加料和餐具清单'],
  ['包装洒漏',/洒|撒了|漏汤|漏汁|漏油|袋子?破|渗油|盒盖开|盖子裂|没扣紧|封口没|压扁/,'包装洒漏','封口、餐盒和装袋方式'],
  ['出餐时效',/太慢|有点慢|很慢|出餐慢|速度慢|上菜慢|慢了|等了|迟到|超时|半小时|小时|才到|晚了|久等/,'出餐等候','接单、出锅和交接时间'],
  ['口感',/坨|结块|拌不开|成团|夹不散|面饼/,'面条结坨','煮面时长和面酱分装'],
  ['口感',/夹生|没煮熟|偏硬|太硬|发硬|软烂|偏软|太软|煮过头|糊了/,'软硬程度','火候和出锅时间'],
  ['出餐时效',/凉了|冷了|凉透|冰凉|温温|微温|不够热/,'送达温度','出锅到取餐的间隔'],
  ['备注',/备注|(?:少辣|免辣|不放辣|别放辣).{0,10}(?:放|加|给|还是).{0,4}辣|不要.{0,6}结果/,'口味备注','小票上的口味要求'],
  ['分量',/分量|份量|太少|太薄|切得|缩水|几粒|小半碗|半碗|不够吃|少得|数得清/,'分量','盛装分量和浇头用量'],
  ['调味',/咸|齁|盐重/,'咸淡','调味用量和咸淡'],
  ['调味',/油重|油腻|偏油|太油|很腻|太辣|偏辣|不够辣|太淡|偏淡|偏甜|太甜|腥|没味/,'口味','调料比例和口味要求'],
  ['价格',/价格|贵|不值|性价比低/,'价格','菜单展示和订单计价'],
  ['服务',/敷衍|态度|没人接|服务差|不理人/,'服务体验','当班接待和交接情况']
];
export function reviewEvidence(content) {
  const text=reviewText(content);
  return issues.flatMap(([topic,re,focus,check])=>{
    const quote=text.match(re)?.[0];
    return quote?[{topic,quote,focus,check}]:[];
  });
}
export function validMention(text,name) {
  if(typeof name!=='string'||!/^[\p{Script=Han}]{2,24}$/u.test(name))return false;
  const at=text.lastIndexOf(name);
  if(at<0)return false;
  const prefix=text.slice(0,at).split(/[，。、：！？；,\s]|而是|换成|改成|点的是|实际点了|又点了/).at(-1);
  // 否定整道菜时不能再靠更短的后缀把同一道菜匹配回来。
  return !/(?:没点|没要|没买|没吃|没有点|没有买|没有要|点的不是|并非|不是|别家|不要|换掉|不含|取消了?)(?:过|了)?(?:的|这份|那份|那碗|这道|这碗|这款|一份|一碗)?(?:招牌|特色|双倍|双份|老武汉|武汉|芝麻|麻酱|鲜肉|鱼籽|清汤|五香|冰镇|炸酱|干拌|手工|三鲜|老汉口|炸酱干拌|红烧|卤)?(?:鱼籽|炸酱|干拌)?$/.test(prefix);
}

// 对模型草稿先做独立合规检查，再去掉无法核实的完成态。无法关联评价就使用本地草稿。
export function groundedReply(candidate,content,dishes=[],knownMenu=[]) {
  const text=String(candidate||'').trim();
  if(!text||/折扣|会员券|福利券|送餐券|免费|抹零|赔付|退钱|退款|赔偿|免单|返现|赠送|补送|补偿|代付|寄出|赔您|返款|红包|代金券|优惠券|包赔|删评|好评|已付款|全责|营业时间|营业到|地址|电话|微信|订单号|https?:|@|[0-9]|元钱|打折|店长亲自|保证|承诺/.test(text))return '';
  const evidence=reviewEvidence(content);
  const names=[...new Set(dishes.filter(Boolean))];
  const supported=word=>validMention(content,word)||(!content.includes(word)&&names.some(name=>name.includes(word)));
  for(const m of text.matchAll(/(?:您点的|您提到的|点的|这份|这碗|这道|推荐|尝尝|招牌是|来碗|送您|店里的|本店的|关于|换成|下次试试)[「“【]?([\p{Script=Han}]{1,12}?(?:面|粉|汤|饭|奶茶|豆皮|蛋|火锅|龙虾|烤鸭|烤肉|饺子|馄饨|炸鸡|卤味|甜品|套餐))(?=的|让|您|给|没|做|[」”】，。！、,.]|$)/gu)){
    if(!supported(m[1])&&!['拌面','用餐','餐品'].includes(m[1]))return '';
  }
  if(knownMenu.some(name=>name&&text.includes(name)&&!supported(name)))return '';
  const clean=text.split(/(?<=[。！？])/).filter(s=>!/(?:已经|已|刚刚|刚才|刚|马上就|今天起|从今以后|现已|现在都|恢复了|换了|增加了|调过|处理完|查过|核实过|查明|开除|处罚|查清|确认是|查到|就是因为|改了|改成了|改回|改好|新换|昨晚|每天|一直坚持|最受欢迎|售罄|停用|改用)/.test(s)).join('').trim();
  if(clean.length<16||clean.length>260||/[a-zA-Z]{3,}|模型|毫秒/.test(clean))return '';
  const own=reviewEvidence(clean);
  if(own.some(x=>!evidence.some(e=>x.topic===e.topic)))return '';
  if(evidence.length&&!own.length&& !evidence.some(e=>clean.includes(e.quote)||clean.includes(e.focus)||
    e.check.split(/[、和]/).some(w=>w.length>=2&&clean.includes(w))))return '';
  if(!evidence.length && !names.some(n=>clean.includes(n))&&
      ![...content.matchAll(/[\p{Script=Han}]{2}/gu)].some(m=>clean.includes(m[0])))return '';
  if(clean!==text&&evidence.length&&!/会|核实|核对|复查/.test(clean))return clean+'我们会复核'+evidence.slice(0,2).map(e=>e.check).join('、')+'。';
  return clean;
}
