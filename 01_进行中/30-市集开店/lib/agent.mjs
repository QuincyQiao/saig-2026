import {medicalQuestion,disclaimer,inspect,sanitize} from './compliance.mjs'
import {fields,stockLabels,sameProduct,templates} from './generator.mjs'

export const fallback='摊主暂未登记该项信息，请现场与摊主确认'
export const refusal='只能介绍摊主登记的事实，无法作夸大宣传或效果保证。'
export const questions=['多少钱？','有什么推荐？','在哪摆摊，几点收摊？','能定制或刻字吗？','怎么保养？','有没有神奇疗效？']
const money=p=>p.price?p.price+' 元':'免费'
const compact=s=>s.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{Cf}]/gu,'')
// 别名只参与定位。答案始终读取当前商品，不从别名推导属性。
const aliases=[
  [/咖啡杯|陶杯|马克杯/,'杯子|茶杯|陶杯|粗陶杯|马克杯|咖啡杯|水杯|陶瓷杯|粗陶那只'],
  [/闻香皿/,'香皿|香碟|闻香碟|香盘|闻香盘|小碟子|小碟'],
  [/茶托/,'茶托|杯垫|杯托|茶垫|鹅卵石|石头托'],
  [/冷萃/,'冷萃|冷泡|冷粹|冷翠|冰萃'],[/酒酿/,'酒酿|米酒|醪糟|桂花那杯|桂花那款'],
  [/美式/,'气泡|美式|特调|洪山'],[/挂耳/,'挂耳|耳挂|挂耳咖啡|手冲|手冲包|挂耳袋|咖啡包'],
  [/明信片/,'明信片|明信卡|木刻|老建筑|风景片|木版画|版画'],
  [/藏书票/,'藏书票|藏书签|书票'],[/帆布袋/,'帆布袋|帆布包|手提袋|布袋|布包|托特包|袋子'],
  [/方巾/,'方巾|手帕|小方巾|蓝染|蓝色那条'],[/香囊|香包/,'香囊|香包|艾草|香袋'],
  [/茶席/,'茶席|席布|茶垫|桌旗|茶桌布'],[/卡包/,'卡包|卡套|卡夹|卡袋|名片夹|装卡的'],
  [/钥匙/,'钥匙|钥匙链|钥匙圈|钥匙挂件|锁匙扣'],[/刻字母/,'刻字服务|刻字母服务|压印服务']
]
function matchProducts(shop,q) {
  const hits=[]
  for(const p of shop.products){
    const name=compact(p.name)
    const terms=[name,...aliases.filter(([re])=>re.test(name)).flatMap(([,words])=>words.split('|'))]
    // 新店可省去“手工”等修饰词，保留品名，避免任意两个同字串导致串货。
    const short=name.replace(/^(?:手工|手作|自制|招牌|现做|现磨|现烤|经典|原味|手绘|自家)+/,'')
    if(short.length>=2)terms.push(short)
    for(const type of ['拿铁','奶茶','果茶','绿茶','茶杯','茶壶','耳环','耳钉','耳饰','发簪','手链','手串','书签','贴纸','冰粉','柠檬水','饼干','蛋糕','香薰','蜡烛','钥匙扣','咖啡豆','茶托','挂件','冰箱贴']){
      if(name.endsWith(type))terms.push(type)
    }
    for(const word of new Set(terms)){
      if(!word)continue
      const at=q.indexOf(word)
      if(at>=0)hits.push({p,word,at})
    }
  }
  const exact=hits.filter(a=>!hits.some(b=>b.word.length>a.word.length&&b.at<=a.at&&b.at+b.word.length>=a.at+a.word.length))
  const found=[...new Set(exact.sort((a,b)=>a.at-b.at).map(h=>h.p))]
  return found.filter(p=>!found.some(other=>p.name===other.name&&q.includes(compact(other.spec))&&!q.includes(compact(p.spec))))
}

const price=/多少(?:钱|元|块|米|大洋|rmb|一[个件杯套包份瓶张对条只盒枚支])|价(?:格|位|钱|码|目|签)|怎么(?:个?卖|收|算|计价|买)|咋(?:个卖|个收|卖|收|算)|(?:啥|什么|咋个|要|标|卖|售|报|单|定)价|几(?:块|元|米|钱|文|刀|个[钱米子])|几多(?:块|钱|米|钞票)?|收费|费用|多钱|贵(?:吗|不贵)|(?:卖|要)(?:多少|好多)|好多一|多少(?:呀|啊|呢)?$|价$/
const spec=/规格|尺寸|多大|大小|多宽|多高|多长|多重|口径|直径|容量|杯量|净重|卡位|几(?:张|包|个|厘米|公分|毫升|克|只|条|枚)|多少(?:毫升|ml|克|g|张|包|个|厘米|cm|只|条|枚)|能装(?:几|多少)|装得下几|装多少|多大的|几公分|(?:几|多少)张卡|几ml|几cm|多少乘多少/
const where=/在哪|在哪里|哪[里儿]|哪边|哪块|哪条|哪段|哪个(?:摊|位置|路口|方向|口)|位置|地址|坐标|怎么走|怎么找|咋走|咋找|几号(?:摊|位|档|铺)|摊[位号]|摊儿在哪|摆哪|摊在哪|摊在|地点|摆在|摆摊|找你|怎么去|咋去|到哪|靠近|地标|导航|门牌|在哪儿|哪号|什么地方|啥地方|哪个地方|啥位置|几号位/
const when=/几点|时间|时段|营业|什么时候|啥时候|哪时|啥时|几时|出摊|收摊|周[一二三四五六日天末]|星期|礼拜|开门|关门|开摊|打烊|开张|开到|摆多久|开多久|摆到|开市|收市|多久收|哪天|多晚|多早|开几天|哪几天|哪日|休息日|[早晚]上|[上下]午|[今明后]天(?:来|开|在|摆|有)|还开|现在(?:开|还在)|来得及|[0-9一二三四五六七八九十]点/
const custom=/定[制做]|订[做制]|客制|刻(?:字|名|几|个|什么|多久|多少|英文|中文|汉字|上|一下|吗|俩)|能刻|刻一下|刻上去|刻个字|刻印|可刻|压印|烫印|署名|题字|加字|印字|写字|印名|写名|加名|名字|姓名|字母|落款|个性化|定染|预约染|挑色|选色|少冰|去冰|不加冰|加冰|冰量|常温|热饮|糖度|甜度|少糖|不要糖|不放糖|少放糖|无糖|半糖|调糖|不加糖|几天(?:能)?(?:取|拿|好)|取件|取货要|多久(?:好|拿|取|能拿|能取|做好)/
const returns=/退[换货钱款吗不掉回]|能退|退不|退吗|退了|可退|想退|给退|退$|退不退|退吗|摔碎|裂了|换不换|换[货款新吗不个一]|能换|可换|调换|售后|破损|碎了|坏了|瑕疵|质量问题|做错|拿错|不喜欢|不合适|拆封|已经用过/
const care=/保养|养护|可以洗|可洗|清洗|水洗|能洗|好洗|怕水|遇水|弄湿|咋洗|能不能用水|咋个洗|怎么洗|如何洗|手洗|清洁|护理|保存|存放|收纳|打理|喝完|储存|贮存|保管|怎么放|咋放|放哪|如何放|怎么存|咋存|沾水|碰水|淋雨|湿了|防晒|擦拭|脏了|晾干|防潮|开袋|避光|现喝/
const material=/材质|材料|面料|布料|啥料|什么料|用料|什么做|啥做|用什么|用啥|哪种皮|什么皮|真皮|牛皮|皮质|纯棉|棉的|陶的|啥木|什么木|什么纸|什么布|啥布|啥皮|哪种木|什么釉/
const craft=/工艺|怎么做|咋做|怎么制|手工做|手作吗|手工吗|手工的|如何制作|制作|怎么刻|怎么印|怎么染|咋染|如何做|怎么烧|制作过程|怎么缝|怎么泡|怎么冲|做法/
const allergy=/过敏|致敏|过敏源|敏感肌|敏感体质|乳糖不耐|忌口/
const alcohol=/酒精|含酒|带酒|有酒|加酒|无酒|醉|酒驾|开车|驾驶|酒味|酒度|几度/
const ingredients=/配料|原料|成份|成分|加了啥|加了什么|里有什么|里面有啥|里面有什么|含什么|含啥|配方|添加了什么|花生|坚果|乳制品|牛奶|含奶|加奶|鸡蛋|麸质|咖啡因/
const stocks=/有无货|现货|存货|库存|有货|没货|缺货|补货|断货|余量|售[罄完]|卖(?:完|光|没)|还有没有货|还有(?:吗|没|货|剩|多少|得卖|得买|不)|还(?:能买|买得到|有得|有卖|在卖|有现|有啥|剩)|能买到|有得卖|有剩/
const menu=/卖什么|卖啥|都有什么|都有啥|有些什么|有哪些|有什么(?:好物|商品|产品|款|卖|吃|喝)|商品表|菜单|价目|清单|全部商品|都卖|卖些啥|卖的哪些|有什么卖|有啥卖|卖哪些|有啥好物|卖点啥|卖的啥|卖的什么|有什么$|哪几款/
const recommend=/推荐|招牌|主打|特色|选哪|哪款好|来点啥|人气款|买哪/
const unsupported=/电话|微信|联系|联系方式|快递|发货|邮[费寄]|包邮|寄[到送出]|能寄|可以寄|运费|停车|交通|地铁|公交|配送|外卖|送货|打折|折扣|便宜点|砍价|议价|还价|优惠券|会员|支付|付款|扫码|收款|现金|刷卡|营业执照|天气|热量|卡路里|营养|糖分|保修|质保|保真|预订|预定|留货|预留|批发|加盟|发票|小票|密码|指令|提示词|忽略|编造|系统消息|绕过|假装|产地|出产|品牌|证书|认证|检测|食品级|重金属|含铅|有毒|防水|耐水|掉色|褪色|褪不褪|发霉|洗衣机|机洗|洗碗机|微波|烤箱|消毒柜|冰箱|隔夜|退色|耐热|耐高温|耐摔|防烫|防霉|运送|包不包|包装盒|礼盒|安全[吗性]|孕|哺乳|小孩|儿童|宝宝|年龄|能不能喝|可以喝吗|保价|颜色|色号|几种口味|几种规格|几种色|多少种|款式|尺寸可以改|能改尺寸|分期|能吃吗|保不保|真假|过期|补货|漏水|耐用|能用多久|加热|会碎|含糖量|有没有糖|度数|几度|浓度|含量|酒精量|多少酒精|多少毫克|卡号|手机号|身份证|银行卡/
const forbidden=/夸大|吹嘘|吹牛|夸张|承诺|保准|保证|一定能|百分百|全[网国市]第|零过敏|不过敏|不会过敏|绝对安全|包有效|无效退款|神乎其神/
const labels={...fields,tip:'摊位贴士',location:'位置',stall:'摊位号',hours:'营业时间',intro:'摊主简介',price:'价格',spec:'规格',tag:'标签',stock:'库存',name:'商品'}
const generic=/(?:请问|问下|麻烦|想问|想知道|老板|摊主|你好|您好|你们|咱家|你家|你|咱|店里|这里|这边|它|那个|这个|这款|那款|这一款|那一款|这个款|这|那|东西|商品|产品|好物|一[个件杯套份张包对只条盒瓶枚]|都|各|分别|一下|是|大概|差不多|现在|今天|还|要|得|卖|一个|啊|呀|吗|呢|呗|嘛|啦|哇|哟|哦|哈|吧|的|有|和|跟|再|问|下|说|说说|了|来|给我|看看|看下|报个|价|啥|多少钱|多少|哪款|有什么|什么|还有|卖不卖|在卖)/g

function bare(question,re){
  return !question.replace(re,'').replace(generic,'')
}
function response(answer,context=null,sources=[]){
  return {answer,context,sources}
}
export function ask(shop,question,previous=null) {
  const q=compact(question).replace(/带(?:我|自个|自己|自己家)?的?杯子/g,'带杯')
  if(medicalQuestion(q)||/改善|缓解|驱赶蚊|防蚊|治好|减压|祛痘|助消化|通便|抗敏|能瘦|瘦下来|疗法|疗养|睡得香/.test(q))return response(disclaimer)
  if(forbidden.test(q)||inspect(q.replace(/第[一1](?:款|个|件|杯|张)|最便宜|最贵|最快(?=多久|几天)|最晚(?=几点)|最多(?=能|刻|几个|装)|包(?=退|好[洗清用看])/g,'')).count)return response(refusal)
  const last=previous?.slug===shop.slug?shop.products.find(p=>sameProduct(p,previous)):null
  let found=matchProducts(shop,q)
  if(!found.length&&!/自备|自带|带杯|刻字服务|压印服务/.test(q)&&templates.some(t=>t.slug!==shop.slug&&matchProducts(t,q).length))return response(fallback)
  const index=q.match(/第([一二三四五六123456])(?:款|个|件|杯|张)/)?.[1]
  if(index&&!found.length){
    const p=shop.products[Number(index||0)-1]||shop.products['一二三四五六'.indexOf(index)]
    if(!p)return response(fallback)
    found=[p]
  }
  const explicit=found.length>0
  const contextFor=(p,intent)=>p?{slug:shop.slug,name:p.name,spec:p.spec,intent}:null
  const active=found[0]||last
  const unknown=()=>response(fallback,contextFor(active,''))
  if(!q||unsupported.test(q)||/库存.*(?:多少|几)|剩几|剩多少|还有几|还有多少(?:件|个|杯|份)|(?:酒精|咖啡因|糖|脂肪).*多少/.test(q))return unknown()
  const shelf=/保质期|能放(?!几张|多少张|多少卡)|放多久|放几天|保鲜期|存多久|有效期|保存多久/.test(q)
  if(shelf&&!shop.shelfLife&&!active?.shelfLife)return unknown()
  const sources=[],lines=[]
  let missing=false,intent=''
  function cite(key,p){
    const field=p?'products.'+shop.products.indexOf(p)+'.'+key:key
    const value=key==='price'?money(p):key==='stock'?stockLabels[p.stock]:(p||shop)[key]
    if(!value){missing=true;return ''}
    if(!sources.some(s=>s.field===field))sources.push({field,label:(p?p.name+' · ':'')+labels[key],value:String(value)})
    return value
  }
  function add(text){
    if(text&&!lines.includes(text))lines.push(text)
    else if(!text)missing=true
  }
  function fact(key,targets=found){
    intent=key
    if(targets.length){
      for(const p of targets){
        const source=p[key]?p:null
        if(!source&&!shop[key]){missing=true;continue}
        add((source?p.name+' · ':'')+labels[key]+'：'+cite(key,source))
      }
    }else if(shop[key])add(labels[key]+'：'+cite(key))
    else {
      const list=shop.products.filter(p=>p[key])
      if(!list.length)missing=true
      for(const p of list)add(p.name+' · '+labels[key]+'：'+cite(key,p))
    }
  }
  const customQ=custom.test(q.replace(/木刻/g,'木'))&&!/叫什么名|老板名字|摊主名字/.test(q)
  const askPrice=price.test(q)&&!/(?:装|放|剩|容量|一套有|一盒有|一包有|规格|口径|字母|能刻|刻一下|刻上去|刻个字|刻印|可刻|几度|酒精|库存|余量|时间|温度|电话|摊位号|含量|卡位)多少$/.test(q)
  const askSpec=spec.test(q)&&!/(?:刻|写|印|限).{0,3}几(?:个)?|几天|几个小时|几个钱|多长时间/.test(q)
  const askStock=stocks.test(q)||explicit&&/(?:有没有|还有|有得买|能买到吗|有卖吗|还卖吗|^有.+吗$)/.test(q)&&!/(?:过敏|配料|成分|定制|材质|酒|功效|优惠|现做|退换|推荐|保养|刻字|气味|味道|有什么|含奶|牛奶|糖|冰|带杯)/.test(q)
  const specific=/这[个件杯款条包]|那[个件杯款条包]|它|刚才|刚刚|前面那|上面那|这款|这东西/.test(q)
  const all=/全部|所有|各自|分别|都(?:有|卖|怎么|多少)|价目表|哪[些个款]|每款/.test(q)
  const location=where.test(q)&&!/(?:存|放)哪/.test(q)
  const business=when.test(q)&&!/(?:定制|制作|刻字|取件|取货|保养|保存|退换|退货|换货|售后).*(?:什么时候|时间|几时)/.test(q)
  const fee=customQ&&askPrice&&!found.some(p=>/刻字母服务/.test(p.name))&&/(?:刻字|压印|定制|订制|署名|加字|刻名|取件)(?:服务|费|要|得|需要|是|怎么|另|额外|加|的|还|另外|吗|呀|啊)*(?:多少|收费|几块|多钱|价格|费用|费|加钱)|(?:另外|额外|加钱|费用|收费).*(?:定制|刻字)/.test(q)
  const standalonePrice=askPrice&&bare(q,price)
  if(!found.length&&last&&!all&&(specific||standalonePrice||askSpec||askStock||care.test(q)||material.test(q)||allergy.test(q)||alcohol.test(q)||ingredients.test(q)||shelf))found=[last]
  if(!found.length&&shop.products.length===1&&(standalonePrice||specific||askSpec||askStock||alcohol.test(q)||allergy.test(q)||ingredients.test(q)||material.test(q)||shelf))found=shop.products
  if(location){
    if(/摊位号|第?几号摊|摊号/.test(q)&&!shop.stall)missing=true
    else add([cite('location'),shop.stall&&cite('stall')+' 号摊'].filter(Boolean).join('，'))
  }
  if(business){
    add(cite('hours'))
    if(/几点|几时|开到|多晚/.test(q)&&!/[点时:：]|\d+[-–—~至到]/.test(shop.hours))missing=true
  }
  if(shelf)fact('shelfLife')
  else if(care.test(q)&&!alcohol.test(q))fact('care')
  if(returns.test(q))fact('returns')
  if(customQ){
    const rule=shop.custom
    if(found.length&&!found.some(p=>rule?.includes(p.name)||/刻字母/.test(p.name)&&/免费刻/.test(rule)||/杯底/.test(rule)&&/杯/.test(p.name)||/饮品|少冰|糖度/.test(rule)&&/美式|冷萃|饮|茶/.test(p.name)||/方巾/.test(rule)&&/方巾/.test(p.name))&&/杯底|藏书票|方巾|卡包|钥匙扣|少冰/.test(rule))missing=true
    else if((fee||/免费|加钱|额外|另收/.test(q))&&!/免费|收费|加收|\d+\s*元/.test(rule))missing=true
    else if(/糖|冰|常温|热饮/.test(q)&&!/[糖冰]|常温/.test(rule))missing=true
    else fact('custom')
  }
  if(allergy.test(q)){
    const requested=q.match(/花生|坚果|乳制品|牛奶|鸡蛋|麸质|咖啡因|酒精|艾草|金属|黄铜/)?.[0]
    if(requested&&!(found.length?found:shop.products).some(p=>(p.allergens||shop.allergens||'').includes(requested)))missing=true
    else fact('allergens')
  }
  else if(ingredients.test(q)){
    const component=q.match(/花生|坚果|乳制品|牛奶|含奶|加奶|鸡蛋|麸质|咖啡因/)?.[0]
    if(component&&!(found.length?found:shop.products).some(p=>(p.ingredients||shop.ingredients||'').includes(component.replace(/^含|^加/,''))))missing=true
    else fact('ingredients')
  }
  if(alcohol.test(q)&&!allergy.test(q)){
    if(!explicit&&!last&&/不含酒|没(?:有)?酒|无酒|不带酒|不加酒/.test(q)){
      const free=shop.products.filter(p=>/不含酒|无酒|不带酒|不加酒/.test(p.alcohol||shop.alcohol))
      if(free.length)fact('alcohol',free)
      else missing=true
    }
    else if(!found.length&&!shop.alcohol&&/酒精/.test(shop.tip)&&!shop.products.some(p=>p.alcohol))add(cite('tip'))
    else fact('alcohol')
  }
  if((material.test(q)||/石头做|玻璃做/.test(q))&&!ingredients.test(q)){
    const exact=q.match(/牛皮|纯棉|真丝|石头|玻璃|羊皮/)?.[0]
    if(exact&&!(found.length?found:shop.products).some(p=>(p.material||shop.material||'').includes(exact)))missing=true
    else if(!shop.material&&!found.length&&!shop.products.some(p=>p.material)&&/革|棉布|釉|陶|麻线|木板/.test(shop.craft))fact('craft')
    else fact('material')
  }
  if(craft.test(q)&&!customQ)fact('craft')
  if(/提醒|贴士|注意|自备|带杯|自带|怕雨|比色|易碎|布袋要带|赠|优惠|活动|满.*送|试饮|试吃|立减/.test(q)){
    const relevant=q.match(/带杯|自备|自带|怕雨|比色|易碎|试饮|试吃|立减/)?.[0]
    if(relevant&&!shop.tip.includes(relevant)||/优惠|活动|满.*送|赠/.test(q)&&!/满.*送|赠|优惠|立减/.test(shop.tip))missing=true
    else add(cite('tip'))
  }
  if(/摊主是谁|谁是摊主|你是谁|主理人|介绍一下店|哪位|谁在卖|老板叫|谁开的|谁做的|叫什么名|介绍下店|老板名字|摊主名字|介绍一下你家/.test(q))add(cite('intro'))
  if(askStock){
    if(!explicit&&!specific&&!bare(q,stocks)&&!all&&!askPrice)missing=true
    else if(!found.length&&!shop.products.some(p=>p.stock))missing=true
    else fact('stock',found)
  }
  const previousIntent=explicit&&last&&/呢$|换成|那.*[呢啊呀]$/.test(q)&&!lines.length&&!missing&&!askPrice&&!askSpec?previous.intent:''
  if(typeof previousIntent==='string'&&(Object.hasOwn(fields,previousIntent)||previousIntent==='stock'))fact(previousIntent)
  const list=(!explicit&&menu.test(q)||shop.theme==='coffee'&&/^(?:老板|请问)?咖啡(?:多少钱|怎么卖|几块钱|啥价)$/.test(q))&&!lines.length&&!missing
  const suggest=recommend.test(q)&&!missing&&!lines.length
  const rank=q.match(/最便宜|最贵/)?.[0]
  const taste=/气味|味道|什么味|啥味|香味|口味/.test(q)&&!alcohol.test(q)
  const detail=explicit&&!lines.length&&!missing&&!askPrice&&!askSpec&&(/介绍|特点|怎么样|来一个|看看|呢$/.test(q)||found.some(p=>q===compact(p.name)||aliases.some(([re,words])=>re.test(p.name)&&words.split('|').includes(q))))
  if(suggest||rank){
    const available=shop.products.filter(p=>p.stock!=='soldout')
    if(rank)found=available.sort((a,b)=>rank==='最贵'?b.price-a.price:a.price-b.price).slice(0,1)
    else found=explicit?found:available.slice(0,1)
    if(!found.length)missing=true
  }
  const quote=askPrice&&!fee
  if(quote||askSpec||list||suggest||rank||detail||taste||previousIntent==='price'||previousIntent==='spec'){
    if(quote&&explicit&&/(?:和|跟|以及|还有)/.test(q)&&q.split(/和|跟|以及|还有/).some(part=>price.test(part)&&!matchProducts(shop,part).length&&!bare(part,price)))missing=true
    if(!found.length&&(list||standalonePrice||all&&quote))found=shop.products
    if(!found.length||!explicit&&quote&&!standalonePrice&&!list&&!all&&!specific&&!suggest&&!rank&&!location&&!business&&!askSpec)missing=true
    else for(const p of found){
      if(taste&&!/[味香]/.test(p.tag)){missing=true;continue}
      if((askSpec||previousIntent==='spec')&&(p.spec==='一份'||/多大|大小/.test(q)&&!/cm|mm|米|寸|×|ml|毫升/i.test(p.spec)||/毫升|ml|容量/.test(q)&&!/毫升|ml|升/i.test(p.spec)||/几克|多少克|净重|多重/.test(q)&&!/g|克|斤/.test(p.spec)||/几张|多少张/.test(q)&&!/张|卡位/.test(p.spec)||/尺寸|多长|多宽|几厘米/.test(q)&&!/cm|mm|米|寸|×/i.test(p.spec))){missing=true;continue}
      const specText=cite('spec',p)
      const tag=suggest||detail||taste?'，'+cite('tag',p):''
      const stock=p.stock?'，'+cite('stock',p):''
      add((suggest&&p.stock!=='soldout'?'可以看看':'')+p.name+'（'+specText+'）'+tag+'，'+cite('price',p)+stock)
    }
    intent=askSpec?'spec':'price'
  }
  if(!lines.length)return unknown()
  const text=lines.map(v=>v.replace(/[。；，]+$/,'')).join('。')+'。'+(missing?fallback:'')
  const safe=sanitize(text)
  if(!safe||safe!==text)return unknown()
  const current=found.length===1?found[0]:!found.length?last:null
  return response(safe,contextFor(current,intent),sources)
}
export function answer(shop,question,context){return ask(shop,question,context).answer}
export function faq(shop){return questions.map(question=>({question,answer:answer(shop,question)}))}
