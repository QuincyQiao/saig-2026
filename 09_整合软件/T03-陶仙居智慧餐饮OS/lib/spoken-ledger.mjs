// 两个独立服务共用。语音数字与单位以原话为准，结算按分核算；只读取调用方已鉴权的本店流水。
const num='[0-9零〇一幺壹二两俩贰三叁四肆五伍六陆七柒八捌九玖十拾百佰千仟万半]+(?:[点.][0-9零一二三四五六七八九]+)?';
const unit='公斤|斤|碗|份|杯|套|个|板|袋|瓶|盒|桶|箱|壶|把|盘|包|只|单';
const money=num+'(?:(?:元|块钱?)(?:半|[0-9零一二两三四五六七八九](?:毛|角)?)?|毛钱?|角)?';
const correct='(?:说错了?|记错了?|更正(?:为|一下)?|口误|(?:哦|喔|啊|哎)不(?:对)?|不对|改到|改成|改为|改一下|应该是|实际是|其实是|准确是|重新算)';
const quantityChange='(?:数量|份数)[,，]?(?:改到|改成|改为|更正为)';
const correctionStart=new RegExp('^(?:刚才(?:那笔|那条)?|上笔|前面)?(?:'+quantityChange+'|'+correct+'|不是|把.+改|单价|实付|实收|每(?:斤|公斤|份)|抹掉|其中|不含扫码|包含扫码|扫码(?:在|不|没|的))');
const cents=n=>Math.round(n*100);
const compact=s=>String(s||'').normalize('NFKC').replace(/\s+/g,'');
const scanWord='(?:扫码(?:点单|下单|收入|订单|收款|支付|单)?|线上点单|系统(?:已记|已录|订单)|已入账)';
function repair(text,corrections,issues,parseNumber) {
  const N='('+num+')',U='('+unit+'|块|元)?';
  let s=text.replace(new RegExp('不是'+N+U+'[,，]?(?:而?是|改成|改为|应该是)'+N+U,'g'),(whole,n,u,next,nu,offset)=>{
    if(u&&nu&&u!==nu){issues.push('改口前后单位不一致，请核实。');return whole;}
    const prior=text.slice(0,offset);
    const priorValue=[...prior.matchAll(new RegExp(N+U,'g'))].filter(m=>!u||m[2]===u).at(-1);
    if(priorValue&&parseNumber(priorValue[1])===parseNumber(n))return '更正为'+next+(nu||u||'');
    if(priorValue&&/[,，]$/.test(prior))issues.push('更正前的数值与上一条不一致，请重述完整账目。');
    corrections.push({from:n+(u||''),to:next+(nu||u||'')});
    return next+(nu||u||'');
  });
  const re=new RegExp('[,，]?(?:刚才(?:那笔|那条)?|上笔|前面)?(?:'+quantityChange+'|'+correct+')[,，]?(?:(?:我|应该|其实|实际|是|改成|改为|只|卖了|进了|买了|最后|总共|付了|花了|收了|实付|实收|单价|每(?:公斤|斤|份|碗))[,，]?)*'+N+U,'g');
  let match;
  while((match=re.exec(s))){
    const left=s.slice(0,match.index).replace(/[,，]$/,'');
    const suffix=s.slice(match.index+match[0].length);
    const u=match[2],newValue=match[1];
    const price=/单价|每(?:斤|公斤|份|碗)/.test(match[0]);
    // “数量改成六”只匹配原来的数量，不能把末尾单价、实付或另一道菜当作修改对象。
    const quantity=/数量|份数/.test(match[0]);
    const kind=quantity?'qty':price?'unit':u&&!/元|块/.test(u)?'qty':u||/实收|实付|付了|收了|花了/.test(match[0])?'money':'last';
    const candidates=[...left.matchAll(new RegExp('('+num+')('+unit+'|元|块)?','g'))].filter(m=>{
      const part=left.slice(0,m.index);
      if(/每(?:公斤|斤|份|碗)$|单价$/.test(part))return kind==='unit'||kind==='last';
      if(m[2]&&!/元|块/.test(m[2]))return kind==='last'||kind==='qty'&&(!u||m[2]===u);
      return kind!=='unit'&&kind!=='qty'&&(m[2]||m.index+m[0].length===left.length);
    });
    if(quantity&&(candidates.length>1||price||/份数/.test(match[0])&&candidates[0]?.[2]!=='份')){
      issues.push('请完整重述要修改的品名、数量和单位。');break;
    }
    const last=candidates.at(-1);
    if(!last){issues.push('改口没有可核对的原数量或金额，请完整重述这一笔。');break;}
    // 改口重复说了品名时，沿用原业务动词并替换该条，不额外生成一笔。
    const newUnit=u||last[2]||'';
    let end=last.index+last[0].length;
    const rest=left.slice(end);
    if(rest && suffix.startsWith(rest))end=left.length;
    corrections.push({from:last[0],to:newValue+newUnit});
    s=left.slice(0,last.index)+newValue+newUnit+left.slice(end)+suffix;
    re.lastIndex=last.index+newValue.length+newUnit.length;
  }
  return s;
}
export function prepareSpeech(raw,parseNumber,parseMoney,previous='') {
  const issues=[],corrections=[];
  let text=compact(raw);
  if(previous&&correctionStart.test(text))text=compact(previous)+','+text;
  const source=text;
  // 天气/备料咨询和真实流水可以出现在同一轮。含收支动作的疑问仍需确认。
  text=text.split(/(?<=[?？。；;，,])/).filter(part=>!(/备料|备货|天气|降温|下雨|晴天|明日客流/.test(part)&&
    !/买|卖|进货|采购|实收|花了|付了|收了|结账|扫码|[元块]/.test(part))).join('');
  text=text.replace(/(实付|实收|单价|每(?:公斤|斤|份|碗))(改为|改成|改到|更正为)/g,'$2$1');
  text=repair(text,corrections,issues,parseNumber);
  if(/退菜|退货|退款|退了|退回|退掉|冲销|冲账|撤单|取消订单/.test(text))issues.push('退菜或退款请在原单核实处理，不能按新增收入或采购入账。');
  if(/(?:大概|差不多|好像|将近|估计|左右|十几|几十|几[斤杯碗份]|多[斤杯碗份]|或许|可能|说不准)/.test(text))issues.push('数量或金额是估算，请报实际数字。');
  if(/(?:不要记|别记|先不记|不要入账|不入账|不记了|不用记|还没买|还没卖|还没收|没给钱|没结款|没收(?:到)?(?:钱|款)|未收(?:到)?(?:钱|款)|不再记|还没结|没付|未付|未支付|未结算|记错整笔|取消这笔|撤销|还没付|没买|没卖|没收款|没有(?:收款|付钱|收钱|买|卖)|不是收入|没结账|没结清|不算这笔|作废|假设|如果|预计|计划买|打算买|明天买|准备买|要是|多少钱|[?？])/.test(text))issues.push('请确认已发生的收支，暂不入账。');
  if(/(?:昨天|前天|上周|明天)(?!.*(?:备料|天气|下雨))/.test(text))issues.push('请先选择实际记账日期，并去掉相对日期后重述。');
  // 将“扫码不在内”和“其中三碗是扫码的”还原成同一个方向的包含关系，保留原话供核对。
  text=text.replace(/(不含|不包含|不包括|不算|不计|未含|除去|扣除)(?:了|已经|已)?(?=扫码)/g,'$1')
    .replace(new RegExp('除了?扫码(?:点单)?的?('+num+'(?:碗|份|杯|元|块))外?(?=又|还|另外|另|[,，])','g'),'不含扫码$1,')
    .replace(new RegExp('扫码(?:点单)?(?:的|部分)?('+num+'(?:碗|份|杯|元|块))?(?:没算在内|不算在内|不在内|没算进去|不算|没算|除外|另计|另算)','g'),'不含扫码$1')
    .replace(new RegExp('([,，]|其中|里面有)('+num+'(?:碗|份|杯|元|块))是(?:已经|已)?扫码','g'),',其中$2扫码');
  text=text.replace(/(?:没有|没|未)(?:用|走)?扫码/g,'不含扫码')
    .replace(new RegExp('(?:另有|另外有)('+num+'(?:碗|份|杯|元|块))扫码','g'),'不含扫码$1')
    .replace(new RegExp('(?:,|里面|已有|其中|里有)('+num+'(?:碗|份|杯|元|块))(?:已经|已)?扫码','g'),',其中$1扫码')
    .replace(new RegExp('([,，])(?:已|已经)扫码(?:点单)?了?(?='+num+'(?:碗|份|杯|元|块))','g'),'$1其中扫码')
    .replace(new RegExp('扫码(?:已经|已)?(?:录了?|记了?|入账了?)('+num+'(?:碗|份|杯|元|块))[,，]?(?=再|另|手工|人工|补记)','g'),'不含扫码$1,');
  const beforeScanCleanup=text;
  const noScan=new RegExp('(?:不含|没含|不包(?:含|括)|不算|不计|未含|未算|除去|扣除|另算|不包括|不计入)(?:已记的|已录的|了|在内的)?'+scanWord+'|'+scanWord+'(?:除外|另计|另算|不算|不包括|以外|之外|不含|没算)').test(text);
  const hasScan=new RegExp(scanWord).test(text);
  const included=new RegExp('(?<!不)(?<!未)(?<!没)(?:包含|包括|含有|已含|含|算上|其中|已经|已记|已扫|也算|算在|已入|算了|里有).{0,15}'+scanWord+'|'+scanWord+'.{0,14}(?:已记|在内|包含|已算|已经|算进|记过|含在|算在|录过|也在)').test(text);
  const payNumber=s=>parseMoney(s)?.amount??parseNumber(s);
  const scan={all:/全(?:部)?(?:已|已经)?扫|都(?:已|已经)?扫|全是扫码|均为扫码|都已入账/.test(text),mode:!hasScan?'unspecified':noScan?'excluded':included?'included':'unknown'};
  if(hasScan) {
    if(scan.mode==='unknown' && (scan.all||/(?:都|全部|全|均)?已(?:经)?扫码|全是扫码|都扫码了|均为扫码/.test(text))){
      scan.all=true;
      scan.mode='included';
    }
    const clauses=text.split(/[,，;；。]/);
    const cleaned=[];
    for(const clause of clauses){
      const pos=clause.search(new RegExp(scanWord));
      if(pos<0){cleaned.push(clause);continue;}
      const prefix=clause.slice(0,pos), after=clause.slice(pos).replace(new RegExp('^'+scanWord),'');
      const boundary=prefix.search(/其中|里面|(?:不|没|未|已)?包[含括]|(?:不|未|已|没)?含|不算|不计|算上|另算|除去|扣除|有(?=.+(?:碗|份|元))|已经|已记/);
      const relation=(boundary>=0?prefix.slice(boundary):'')+after;
      const qty=relation.match(new RegExp('('+num+')(碗|份|杯|个|单)'));
      const amount=parseMoney(relation);
      if(qty){
        if(qty[2]==='单')issues.push('订单数不能代替菜品份数，请报扫码净销量。');
        if(scan.qty!=null)issues.push('存在多处扫码份数，请合并核实后再记。');
        scan.qty=parseNumber(qty[1]);
      }
      if(amount){
        if(scan.amountCents!=null)issues.push('存在多处扫码金额，请报当日扫码实收净额。');
        scan.amountCents=cents(amount.amount);
      }
      else if(!qty&&/收入|实收|共收|收了|营业额|营收/.test(text)){
        const bare=relation.match(new RegExp('('+num+')(?:(?:已|已经)?(?:在内|计入|记过|记|算|含|包[含括]|收取)|$)'));
        if(bare)scan.amountCents=cents(parseNumber(bare[1]));
      }
      if(boundary>=0)cleaned.push(prefix.slice(0,boundary));
      else if(/(?:卖了|营业额|实收|营收|收了|[碗份杯元块])/.test(prefix))cleaned.push(prefix);
      if(!prefix||/^(?:今天|今日|除|这笔|不含|不包括|不包含)$/.test(prefix)){
        const remaining=after.replace(/^(?:除外|另计|另算|不算|不包括|以外|之外|不含|没算|的)(?:另外|另|再)?/,'');
        if(/卖|营业额|营收|实收|收了/.test(remaining))cleaned.push(remaining);
      }
      if(/不含|不包括|不包含|没含|另算/.test(clause)&&!noScan)scan.mode='unknown';
    }
    text=cleaned.filter(Boolean).join(',');
    if(noScan&&/(?:其中|含有|已含|算上|已经算进|已计入|也算上|(?<!不)(?<!没)(?<!未)(?:含|包括)扫码)/.test(beforeScanCleanup))issues.push('扫码是否计入前后不一致，请仅报新增部分。');
    if(!noScan&&!/含|包括|其中|里面|算上/.test(beforeScanCleanup)&&/已(?:经)?扫码|已入账/.test(raw))scan.all=true;
    if(scan.mode==='unknown')issues.push('请说明口述销量或实收是否已包含扫码订单。');
  }
  text=text.replace(/(?:实际|最后|最终)?(?:用)?(?:现金|转账|零钱)?(?:给了|付给了?老板|付了钱)(?=[0-9一二三四五六七八九十百])/g,'实付')
    .replace(/(?:最后|实际|合计|一共|最终)(?:支付了?|付了?)/g,'实付')
    .replace(/(?<!实)(?<!应)(?<!共)(?:支付了?|付)(?=[0-9一二三四五六七八九十百])/g,'实付')
    .replace(/(?:老板|商家|店家)(?:给我)?(?=少收|抹|便宜|优惠|减免)/g,'')
    .replace(/(?:总共|一共|合计|共)收了?(?=[0-9一二三四五六七八九十百])/g,'实收')
    .replace(/([份碗杯个套])[，,](?:收入|收款|收到)(?=[0-9一二三四五六七八九十百])/g,'$1,实收')
    .replace(new RegExp('((?:每(?:'+unit+')|单价)'+money+')[,，]?(?:一共|合计|共计|总价|应付|原价)('+money+')','g'),'$1原价$2')
    .replace(new RegExp('('+num+'(?:[斤碗箱袋板桶盒]|(?:公斤|斤)肉))[,，]?一('+unit+')('+money+')','g'),'$1每$2$3')
    .replace(new RegExp('[,，]?(?:原价|应付|应收|一共|总共|合计)('+money+')[,，]?(?=抹|折让|优惠|少收|减免|减|便宜|打'+num+'折)','g'),'原价$1')
    .replace(new RegExp('([碗份个杯斤袋板箱桶盒])(?:和|跟)(?=[^,，。;；]{1,14}'+num+'(?:'+unit+'))','g'),'$1,')
    .replace(/[,，、](?=每(?:斤|公斤|份|碗|盒|板|箱|桶|袋|杯|套|个)|单价|抹|优惠|折让|减免|减|少收|便宜了|打[0-9一二三四五六七八九点.]+折|实付|实际付|最终付|付了)/g,'')
    .replace(/([斤箱板桶袋盒公斤])[,，](?=花了|花费)/g,'$1')
    .replace(new RegExp('[,，、]?(?:按)?('+money+')(?:一|/|每)('+unit+')(?=[,，]?(?:打|抹|折让|优惠|少收|便宜|减免|减|实付|实收))','g'),'每$2$1')
    .replace(/(?:买|购|拿)进了?/g,'采购').replace(/(?:实际付了?|最后付了?|最终付了?|实付了?)/g,'实付')
    .replace(/(?:实际收了?|最后收了?|最终收了?)/g,'实收')
    .replace(/(抹|折让|优惠|少收|便宜|减免)(?:去|掉|了)?([^,，;；。]{1,14})[,，](?=实收|花了|付了)/g,'$1$2');
  function settlement(rawClause){
    let clause=rawClause;
    const unitPrice=clause.match(new RegExp('(?:每('+unit+')|单价(?:是|为)?)('+money+')'));
    const discount=clause.match(new RegExp('(?:抹(?:去|掉|了|零)?|优惠了?|折让了?|少收了?|便宜了?|减免了?|减了?|立减)('+money+')'));
    const roundTo=clause.match(new RegExp('(?:抹到|抹成|优惠到|减到|折后)('+money+')'));
    const rate=clause.match(new RegExp('打('+num+')折'));
    const actuals=[...clause.matchAll(new RegExp('(?:实付|实收|付了|花了|总价|合计|一共付|共付|收了)('+money+')','g'))];
    const actual=actuals.at(-1)??roundTo;
    const quantities=clause.replace(unitPrice?.[0]||'','')
      .replace(new RegExp(num+'(?:元|块钱?)(?:半|[0-9一二两三四五六七八九](?:毛|角)?)?[一/](?:'+unit+')'),'').match(new RegExp(num+'(?:'+unit+')','g'));
    if(quantities?.length>1)issues.push('同一分句有多个数量，请按品名逐笔说清。');
    if(!unitPrice&&!discount&&!rate&&!roundTo&&!/实付/.test(clause)){
      if(/折扣|打折|抹零|优惠|打.{1,3}折|减免|每斤|单价/.test(clause)&&!actual)issues.push('单价或优惠金额不完整，请提供实付金额。');
      return {clause};
    }
    if(actuals.length>1&&new Set(actuals.map(m=>payNumber(m[1]))).size>1)issues.push('同一笔出现多个成交金额，请更正实付或实收。');
    const clean=clause.replace(rate?.[0]||'','').replace(unitPrice?.[0]||'','').replace(discount?.[0]||'','').replace(actual?.[0]||'','');
    const qty=clean.match(new RegExp('('+num+')('+unit+')(半)?'));
    const count=qty?parseNumber(qty[1])+(qty[3]?0.5:0):null;
    const price=unitPrice?payNumber(unitPrice[2]):null;
    let off=discount?cents(payNumber(discount[1])):0;
    const paid=actual?cents(payNumber(actual[1])):null;
    const explicitGross=clean.match(new RegExp('(?:原价|应付|原来|原本|共计|应收|计)('+money+')'));
    const grossText=qty?clean.replace(qty[0],''):clean;
    const bare=grossText.match(new RegExp('('+num+')$'));
    const quoted=(!explicitGross&&(discount||rate||roundTo))?(parseMoney(clean)??(bare?{matched:bare[1]}:null)):null;
    const stated=explicitGross??(quoted?[quoted.matched,quoted.matched]:null);
    const gross=price!=null&&count?cents(count*price):stated?cents(payNumber(stated[1])):null;
    if(roundTo){
      if(gross==null||discount||rate||paid>gross||actual!==roundTo)issues.push('请核对折让前原价和实付金额。');
      else off=gross-paid;
    }
    if(rate){
      let fraction=parseNumber(rate[1]);
      if(fraction>10 && fraction<100)fraction/=10;
      if(discount||gross==null||!(fraction>0&&fraction<=10))issues.push('折扣与原价无法核对，请说明原价、折让金额和实付。');
      else off=gross-Math.round(gross*fraction/10);
    }
    if(stated&&price!=null&&count&&cents(payNumber(stated[1]))!==gross)issues.push('口述原价与数量乘单价不符。');
    if(unitPrice&&(!count||unitPrice[1]&&unitPrice[1]!==qty[2]))issues.push('请补充数量，确认进货单位与单价单位一致。');
    if((gross!=null&&paid!=null&&gross-off!==paid)||(gross!=null&&gross<=off))issues.push('数量乘单价、折让与实付不一致，请核对。');
    if(discount&&gross==null&&paid==null)issues.push('折让缺少原价或实付金额，请补充。');
    const net=paid??(gross!=null?gross-off:null);
    if(net==null||!Number.isSafeInteger(net)||net<=0) return {clause:clean};
    const base=clean.replace(stated?.[0]||'','');
    if(parseMoney(base))issues.push('存在多处金额，请只报原价、折让与实付。');
    const normalized=base+(actual?.[0].includes('收')||/卖|售|应收|营收|收入/.test(clause)?'实收':/买|采购|货|进了|付|花|抹|斤/.test(clause)?'花了':'')+net/100+'元';
    return {clause:normalized,details:{quotedUnitPrice:price,grossAmount:gross==null?null:gross/100,
      discountAmount:off/100,paidAmount:net/100,pricingSource:discount||rate||roundTo?'spoken_discount':actual?'spoken_actual_total':'spoken_unit_price'}};
  }
  return {source,text,issues,corrections,scan,settlement};
}

export const simulated=e=>!!(e.isSimulated||e.simulated||e.demo||['history','simulated_30d'].includes(e.source));
export const postedEntry=e=>!e.awaitingApproval&&!e.rejectedAt&&!e.voidedAt&&!e.cancelledAt&&
  !['pending','rejected','cancelled','void','voided'].includes(e.status)&&(e.status!=='refunded'||e.action==='refund');
export const signedValue=(e,n)=>e.action==='refund'?-Math.abs(n):n;

// 口述中的“含扫码”不能作为金额或份数的凭证。订单、加菜、退菜按净数量，收款按到账日期核对。
export function reconcileScans(rows, speech, ledger, date) {
  const {scan,issues}=speech;
  const entries=Array.isArray(ledger)?ledger:ledger?.entries||[];
  const posted=entries.filter(e=>e.type==='revenue'&&
    ['order','scan','scan_order'].includes(e.source)&&postedEntry(e)&&!simulated(e));
  const byId=new Map();
  let collected=0;
  for(const e of posted){
    if(e.date===date)collected+=signedValue(e,e.amountCents??cents(e.amount));
    if((e.orderDate||e.date)!==date||e.action==='payment'||e.quantityVerified===false)continue;
    for(const item of e.items??[e])byId.set(item.itemId,(byId.get(item.itemId)||0)+signedValue(e,item.qty??item.quantity??0));
  }
  const sales=rows.filter(r=>r.type==='revenue');
  const matched=sales.filter(r=>byId.get(r.itemId)>0);
  const lump=sales.length===1&&['misc','misc_revenue','custom_dish'].includes(sales[0].itemId);
  if(scan.mode==='excluded')return {mode:scan.mode,deductedQty:0,deductedCents:0};
  if(scan.mode==='unspecified') {
    if(matched.length || lump&&collected>0)issues.push('本日已有扫码记录，请说明口述金额或销量包含还是不含扫码。');
    return null;
  }
  const reject=reason=>{issues.push(reason);return {mode:scan.mode,verified:false};};
  if(scan.mode!=='included'||!sales.length)return reject('没有可核实的扫码对应收款或菜品，暂不入账。');
  if(sales.length>1&&sales.some(r=>['misc','misc_revenue','custom_dish'].includes(r.itemId)))
    return reject('含扫码汇总同时出现零散金额，请分开核对实收和各菜销量。');
  // 当日还存在重叠的手工明细或全店汇总时，单减扫码仍会重复入账。
  const overlapping=entries.find(e=>e.date===date&&e.type==='revenue'&&postedEntry(e)&&!simulated(e)&&
    !['order','scan','scan_order'].includes(e.source)&&
    (lump||!e.itemId||['misc','misc_revenue','custom_dish'].includes(e.itemId)||sales.some(r=>r.itemId===e.itemId)));
  if(overlapping)return reject(overlapping.pricingSource==='scan_difference'?
    '本日已核对过含扫码的汇总，请只报此后新增且不含扫码的记录。':
    '本日另有可能重叠的手工收入，请只报尚未记录且不含扫码的部分。');
  if(scan.amountCents!=null&&scan.amountCents!==collected)return reject('口述扫码金额和本店实收不符，请核对。');
  if(new Set(matched.map(r=>r.itemId)).size!==matched.length)return reject('同一菜品分多次口述，请合并销量或仅报未扫码部分。');
  const scannedQty=matched.reduce((n,row)=>n+byId.get(row.itemId),0);
  if(scan.all && (lump?collected!==(sales[0].amountCents??cents(sales[0].amount)):scannedQty!==sales.reduce((n,r)=>n+(r.quantity??r.qty),0)))return reject('声称已全部扫码，但本店记录不符，请核对。');
  if(scan.qty!=null&&scan.qty!==scannedQty)return reject('扫码净份数和口述不一致，请核对退菜和订单状态。');
  if(!lump&&!matched.length || lump&&collected<=0)return reject('没有匹配的扫码流水，请核实后只报新增部分。');
  let deductedCents=0;
  for(const row of lump?sales:matched) {
    const q=byId.get(row.itemId)??0;
    const amount=row.amountCents??cents(row.amount);
    const quantity=row.qty??row.quantity;
    if(!lump&&q>quantity)return reject('已扫码份数大于口述总销量，请核对。');
    const priceOnly=row.pricingSource==='catalog_price';
    if(!lump&&!priceOnly&&(sales.length!==1||[...byId].some(([id,n])=>n>0&&id!==row.itemId)||collected<=0))
      return reject('多菜品或待结订单无法分摊实收，请只报未扫码部分。');
    const diff=lump||!priceOnly?collected:cents(q*(amount/100/quantity));
    const value=amount-diff;
    if(value<0||!lump&&((q===quantity)!==(value===0)))return reject('扫码实收与口述总额冲突，请核对。');
    deductedCents+=diff;
    if(!lump)row.qty=row.quantity=quantity-q;
    if(Object.hasOwn(row,'paidAmount')){
      row.reportedPaidAmount=amount/100;
      row.paidAmount=value/100;
    }
    row.amountCents=value;row.amount=value/100;
    if(row.quantity>0)row.unitPrice=Math.round(value/row.quantity)/100;
    row.pricingSource='scan_difference';
  }
  for(let i=rows.length-1;i>=0;i--)if(rows[i].amountCents===0)rows.splice(i,1);
  if(!rows.length)issues.push('扫码已全部记录，无需重复入账。');
  return {mode:scan.mode,verified:true,deductedQty:scannedQty,deductedCents};
}

export function voiceWorkSpec(raw,menu,ingredients) {
  const transcript=compact(raw);
  const brief=(rows,expense)=>rows.filter(d=>!d.system&&!d.hidden).map(d=>({
    id:d.id,name:d.name,unit:expense?d.purchaseUnit:d.unit||'份'
  }));
  return {action:'voice_parse',input:{transcript},
    context:{menu:brief(menu,false),ingredients:brief(ingredients,true)},
    schema:{corrections:[{from:'口述中连续的品名错词',to:'目录中同一品名，禁止增删数量、实付或折让'}],
      items:[{quote:'对应原文的连续片段，覆盖所有账目，保留否定和改口',type:'expense 或 revenue',
        itemId:'目录 ID',quantity:'明确数字或 null',unit:'原文单位',amount:'实付或实收，无原文则 null'}]}};
}

// 模型可以建议分句与品名纠偏。只对原文作可追溯的局部变换，数量和金额重新从口述计算。
export function verifyVoiceProposal(raw,data,menu,ingredients,parse,local) {
  if(!data||typeof data!=='object'||Array.isArray(data))return null;
  const original=compact(raw), terms=[...menu,...ingredients].filter(d=>!d.system&&!d.hidden)
    .flatMap(d=>[d.name,...(d.aliases||[])]).filter(n=>typeof n==='string'&&n.length>=2);
  const changes=[];
  const proposed=Array.isArray(data.items)?data.items:[];
  let revised=original;
  if(proposed.length>20||proposed.some(r=>!r||typeof r!=='object'))return null;
  // 旧协议只给出逐字纠偏及各条字段，不能据此重排或切分原句。带 quote 时必须覆盖原话。
  const hasQuotes=proposed.some(r=>r.quote!=null);
  if(hasQuotes&&proposed.some(r=>typeof r.quote!=='string'||!compact(r.quote)))return null;
  if(hasQuotes&&proposed.length===1&&compact(proposed[0].quote).replace(/[,，、;；。]/g,'')!==original.replace(/[,，、;；。]/g,''))return null;
  if(proposed.length>1&&proposed.every(r=>typeof r?.quote==='string'&&r.quote)){
    const segments=proposed.map(r=>compact(r.quote));
    if(segments.some(q=>!original.includes(q))||segments.join('').replace(/[,，、;；。]/g,'')!==original.replace(/[,，、;；。]/g,''))return null;
    revised=segments.join(',');
  }
  for(const change of Array.isArray(data.corrections)?data.corrections.slice(0,10):[]){
    const from=compact(change?.from), to=compact(change?.to);
    if(from===to)continue;
    if(!original.includes(from)||!revised.includes(from)||!terms.includes(to)||terms.includes(from)||
        !/^[\p{Script=Han}]{2,14}$/u.test(from)||/不|没|扫码|斤|碗|份|杯|元|块|实收|实付|优惠|折让|改成|卖了|买了/.test(from)||
        Math.abs(from.length-to.length)>1||[...from].filter(c=>to.includes(c)).length<Math.floor(from.length/2))return null;
    revised=revised.replaceAll(from,to);
    changes.push({from,to});
  }
  if(!changes.length&&!hasQuotes)return null;
  const next=parse(revised);
  const rows=next.entries||next.items;
  const prior=local.entries||local.items;
  if(!rows.length||rows.length<prior.length||(next.unresolved||next.warnings).length)return null;
  if(proposed.length&&rows.length!==proposed.length)return null;
  const verified=rows.every((row,i)=>{
    const ai=proposed[i],old=prior[i];
    if(ai && (ai.type!==row.type||ai.itemId!==row.itemId||
        ai.quantity!=null&&ai.quantity!==row.quantity||ai.unit!=null&&ai.unit!==row.unit||
        ai.amount!=null&&(typeof ai.amount!=='number'||cents(ai.amount)!==cents(row.amount))))return false;
    if(old&&rows.length===prior.length){
      if(old.type!==row.type || old.quantity!==row.quantity || old.amount!=null&&old.amount!==row.amount || old.channel!==row.channel)return false;
      if(!['misc','custom_procurement','custom_dish'].includes(old.itemId)&&old.itemId!==row.itemId)return false;
    }
    return true;
  });
  if(!verified)return null;
  return {...next,usedHints:true,correctedTranscript:revised,corrections:[...changes,...next.corrections],
    requiresConfirmation:!!(local.requiresConfirmation||next.requiresConfirmation||revised!==original)};
}
