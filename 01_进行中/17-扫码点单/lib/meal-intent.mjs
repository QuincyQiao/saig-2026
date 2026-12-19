// 17 与餐饮 OS 独立部署，共用这份无状态解析器。只保留可再核验的业务字段，不回放聊天记录。
const digit = {零:0,〇:0,一:1,二:2,两:2,俩:2,三:3,仨:3,四:4,五:5,六:6,七:7,八:8,九:9};
const N = '(?:[0-9]+|[零〇一二两俩三仨四五六七八九十百千]+)';
const AMOUNT = N+'(?:[.点]'+N+')?';
const main = d => ['wonton','noodle'].includes(d?.category);
const compact = s => String(s??'').normalize('NFKC').replace(/[\s\p{Cf}]/gu,'');
const negated = prefix => /(?:不是|并非|不要按|别按|不按|不用按|取消|不要算|别算|不算|并没有|不要|别|不用)(?:按|算|原来|刚说的|那|再|给我|了|的|那个|,)*$/.test(prefix);
const packWord = '打包|打走|外带|带走|带回(?:家|去)?|外卖|自提|带出去|拎走';
const dineWord = '堂食|堂吃|(?:在|坐)?店[里内]吃|在这[里儿]?吃|这儿吃|现场吃|坐下吃|在店吃';
const adjust = /(?:改成?|换成?|算错了?|最后|其实|应该是|说错了?|更正|不对|就按|还是|临时|变成?|确定|重新算|只剩|只来|实到|现在剩)/;
function number(s) {
  if (/^\d+(?:\.\d+)?$/.test(s)) return +s;
  const [whole,frac='']=s.split(/[点.]/);
  let result=0, buffer='';
  for(const c of whole) {
    const mul={十:10,百:100,千:1000}[c];
    if (mul) {result+=Number(buffer||1)*mul; buffer='';}
    else buffer+=digit[c]??c;
  }
  return result+Number(buffer)+Number('0.'+[...frac].map(c=>digit[c]??c).join(''));
}
function party(q,previous) {
  const events=[];
  const adults='(?:大人|成年人|成人|家长|大)', kids='(?:小朋友|小孩子|小孩|孩子|儿童|娃娃?|小)';
  const and='(?:与|和|带着?|加上?|外加|还有|[,+、])*';
  const quantity='('+N+')(?:个|位|名)?';
  let rest=q;
  for(const [family,reversed] of [
    [quantity+adults+and+quantity+kids], [quantity+kids+and+quantity+adults,true],
    [adults+quantity+and+kids+quantity], [kids+quantity+and+adults+quantity,true],
    [quantity+adults+and+kids+quantity], [quantity+kids+and+adults+quantity,true],
    [quantity+adults+and+'()个'+kids]
  ]){
    rest=rest.replace(new RegExp(family,'g'),(text,a,b,index)=>{
      const children=reversed?number(a):b?number(b):1;
      if(!negated(q.slice(0,index)))events.push({index,value:number(reversed?b:a)+children,children,text});
      return '_'.repeat(text.length);
    });
  }
  for (const m of rest.matchAll(new RegExp('('+N+')(?:个?人|位|口人?|个吃|个大人|个小孩|个孩子|名(?:食客|客人)|人份)','g'))) {
    const before=q.slice(0,m.index), after=q.slice(m.index+m[0].length);
    if (negated(before) || /(?:每|其中|里面|当中|另|另外|各|第|\/)$/.test(before) ||
        /(?:有|只)$/.test(before)&&!/(?:只|现|实|总共|一共|人数|就)有$|(?:现在|其实|最后|实到|临时)只$/.test(before)&&!!(previous||events.length) ||
        /^一(?:个?人|位)$/.test(m[0]) && (new RegExp('^'+N).test(after) || /(?:预算|均|平均)$/.test(before)) ||
        /(?:元|块|钱|人均|一人)$/.test(before) && /^(?:一位|一个人)$/.test(m[0])) continue;
    if((events.length||previous)&&new RegExp('(?:'+packWord+'|'+dineWord+')(?:的|共|:)?$').test(before)
       &&!/改成|改为|变成|改到/.test(before.split(',').at(-1)))continue;
    // 原先的全桌人数不能被逐组点菜或每人份数替换。
    if((events.length||previous)&&!adjust.test(before.slice(-6))&&(
      /^(?:各|每人|分别|每位|每个)|^(?:来|点|吃|要|给)?[一二两三四五六七八九十\d]+[份碗杯]/.test(after)||
      /(?:大人|小孩|孩子)$/.test(m[0])&&/^(?:来|要|点|吃|不|免)/.test(after)))continue;
    // “三人，其中一人免辣”中的子群不应重置全桌人数。
    if ((events.length||previous && /(?:其中|还有|另外|只|有|这)$/.test(before)) && /^(?:要|想|吃|免|不吃|不能|忌|怕|过敏|微辣|重辣|打包|堂食|外带|带走|不辣|爱吃)/.test(after)
        && !adjust.test(before.split(/[,。]/).at(-1).slice(-8)) && !/(?:我们|咱们)$/.test(before)) continue;
    const sign=/(?:再加|又来|多来|再来|多了|增加?|加上|又来了|多来了|再来了|加了|添了)$/.test(before)?1:/(?:少了?|减去?|走了|去掉|不来了|少来|少来了|走掉)$/.test(before)?-1:0;
    events.push({index:m.index, value:number(m[1]), sign, text:m[0]});
  }
  for (const m of rest.matchAll(/(?:我们?|咱们?|俺们?|他俩|夫妻|咱家)?[俩仨](?!个?人|位|大|小|碗|份|杯|个|元|块)|我们两(?!个?人|位|大|小|碗|份)|两口子|双人/g)) {
    if(!negated(q.slice(0,m.index)))events.push({index:m.index,value:m[0].endsWith('仨')?3:2,text:m[0]});
  }
  const bare=q.match(new RegExp('(?:人数|几位)(?:临时)?(?:改成?|改到|改为|调整为|变成?|是|:|就按)('+N+')$'));
  if(bare)events.push({index:bare.index,value:number(bare[1]),text:bare[0]});
  let value=previous,children,uncertain=false;
  events.sort((a,b)=>a.index-b.index);
  for(const [i,e] of events.entries()){
    const last=events[i-1];
    if (last && /或|到|至|[-~]/.test(q.slice(last.index+last.text.length,e.index)) && !/改|算了/.test(q)) uncertain=true;
    if(e.sign&&!value) uncertain=true;
    value=e.sign&&value?value+e.sign*e.value:e.value;
    if(e.children!=null)children=e.children;
  }
  if (new RegExp(N+'(?:到|至|或|[-~])'+N+'个?[人位]').test(q)) uncertain=true;
  const pending=q.split(/确定|最终|实到|最后|就按|改成|改为/).at(-1);
  if(new RegExp('(?:可能|也许|大概|不一定|不确定|估计|没定).{0,5}'+N+'(?:个?人|位|口)|'+N+'(?:个?人|位|口).{0,5}(?:可能|也许|不一定|不确定|没定)').test(pending))uncertain=true;
  return {people:value,children,spoken:events.length>0,uncertain};
}
function budget(q) {
  q=q.replace(/预算(?=一人|一位|每位|每个人|每人|人均)/g,'')
    .replace(/(人均|每人|每位|每个人)(?:的)?预算/g,'$1')
    .replace(/(预算|总价|一共|人均|每人|全桌)(?:就|再)?(?:改到|调整到|改为|改成|调成|调到|加到|提高到|降到|换成)/g,'$1');
  const prefix='人均|每人|每个人|每位|每份|一人|一位|平均每人|总预算|预算|控制在|总价|总额|合起来|加起来|总共|一共|合计|总计|全桌|不超(?:过)?|别超(?:过)?|最多|上限|不高于|不多于|封顶|¥';
  const currency='(?:块|元|rmb)(?:钱)?';
  const re=new RegExp('(?:('+prefix+')(?:一共|共|最多|不超过|改为|改成|是|有|就|大概|在|为|给|花|大约|约|:|¥)*)?('+AMOUNT+')('+currency+')?([零一二两三四五六七八九0-9](?![0-9个人位份碗]))?', 'gi');
  let result;
  for (const m of q.matchAll(re)){
    const start=m.index, before=q.slice(0,start), after=q.slice(start+m[0].length);
    if (negated(before) || /(?:电话|手机|桌号|单号|第|尾号)$/.test(before))continue;
    if(!m[3] && /^(?:个|人|位|口|碗|杯|份|大|小|桌|岁|点|斤|盘|瓶|双)/.test(after))continue;
    const corrected=/(?:改成?|改为|实际是|更正为|应该是|说错了?,?|不对,?|算错了?,?)$/.test(before);
    if (!m[1]&&!m[3]&&!/^(?:以内|以下|左右|封顶|上下|搞定|\/人)/.test(after) &&
        !(result && corrected) && !( /^\d{2,4}$/.test(m[2]) && /(?:^|人|位|打包|堂食|外带|,)$/.test(before) && /^(?:不吃|不辣|微辣|打包|堂食|外带|忌|,|$)/.test(after))) continue;
    if(m[1]==='一人' && /^(?:一碗|一份)/.test(q.slice(start+2)))continue;
    const each=/^(?:人均|每|平均|一人|一位)/.test(m[1]||'') || /^(?:\/人|每人|一位|一个人|一个)($|[,。]|[打堂外带])/u.test(after) ||
      (!m[1]&&corrected&&result?.each) || (!m[1]&&/(?:每人|每位|人均|一人)(?:最多|不到|不超过|大概|差不多|别超过|控制在|不超|就|预算)*$/.test(before));
    const amount=number(m[2])*100+(m[3]&&m[4]?number(m[4])*10:0);
    result={each:!!each,cents:Math.round(amount),invalid:!Number.isSafeInteger(Math.round(amount))||Math.abs(amount-Math.round(amount))>1e-6,index:start};
  }
  if (/(?:不限预算|预算不限|不设上限|不限制预算|预算取消|不用管预算)/.test(q.slice(result?.index||0))) return {cents:null,each:false};
  if(result&&new RegExp('(?:预算|一共|每人|人均|总共|总价|全桌)?'+AMOUNT+'(?:元|块)?(?:到|至|或|[-~])'+AMOUNT+'(?:元|块|之间|以内|$)').test(q))
    result.range=true;
  return result;
}
function fulfillment(q, count, fallback, priorPack) {
  const mentions=[];
  for(const m of q.matchAll(new RegExp('('+packWord+'|'+dineWord+')','g'))){
    const before=q.slice(0,m.index),after=q.slice(m.index+m[0].length);
    if (/^(?:费|多少钱|怎么收费|吗|么)/.test(after)||/^盒/.test(after)&&!/(?:不|免|不要|不用|不需要)$/.test(before)) continue;
    if(/(?:不是|并非|不要|不用)(?:全部|全都|全|都|每份)$/.test(before)){
      if(!mentions.length)return {mode:fallback,pack:0,uncertain:true,explicit:true};
      continue;
    }
    const pack=new RegExp('^(?:'+packWord+')$').test(m[0]);
    const no=/(?:不|别|勿|取消|放弃|免)(?:是|要|用|想|再|给我|需要|用再|用再给我|在|就|了)*$/.test(before);
    const qtyBefore=before.match(new RegExp('('+N+')(?:个?人|位|碗|份|个)(?:需要|用来|要|想|请|给我|帮我)?$'));
    const qtyAfter=after.match(new RegExp('^(?:只|就|其中|走|的|这|那)?('+N+')(?:个?人|位|碗|份|个)'));
    mentions.push({pack:pack!==no,no,qty:qtyBefore&&(/[份碗]/.test(qtyBefore[0]) || qtyAfter && new RegExp(packWord+'|'+dineWord).test(after.slice(qtyAfter[0].length)))?number(qtyBefore[1]):qtyAfter?number(qtyAfter[1]):qtyBefore?number(qtyBefore[1]):null,
      text:m[0],index:m.index,partial:/其余|剩下|另外|其中|只|有的|部分/.test(before.slice(-4))});
  }
  if(!mentions.length) return {mode:fallback,pack:priorPack??(fallback==='takeaway'?count:0),explicit:false,uncertain:priorPack!=null&&priorPack>=count};
  const last=mentions.at(-1);
  let active=mentions;
  for(let i=1;i<mentions.length;i++){
    const between=q.slice(mentions[i-1].index+mentions[i-1].text.length,mentions[i].index);
    if (adjust.test(between) || /(?:不要|算了|不|别)(?:再|用|要|想)?$/.test(between)) active=mentions.slice(i);
  }
  const pack=active.filter(m=>m.pack).at(-1), dine=active.filter(m=>!m.pack).at(-1);
  const both=pack&&dine&&!pack.no&&!dine.no;
  let packs=last.pack?count:0, uncertain=false;
  // 全桌改人数时，前一处“几人打包”不表示保留原人数作为打包子组。
  if(!both&&!last.partial&&new RegExp('(?:改到|改为|改成?|变成?|实到|最后|调整为)'+N+'(?:位|个?人)').test(q.slice(last.index+last.text.length)))
    return {mode:last.pack?'takeaway':'dine',pack:packs,explicit:true};
  if (both && pack.qty!=null && dine.qty!=null && pack.qty+dine.qty!==count) uncertain=true;
  if (both && pack.qty==null && dine.qty==null) uncertain=true;
  if (both || last.partial || last.qty!=null&&last.qty<count) {
    if (pack?.qty!=null) packs=pack.qty;
    else if(dine?.qty!=null) packs=count-dine.qty;
    else if(last.partial) uncertain=true;
  }
  if(last.qty!=null&&last.qty>count || packs<0 || packs>count)uncertain=true;
  return {mode:packs===count?'takeaway':'dine',pack:packs,explicit:true,uncertain};
}

const noDish=/(?:别|不|先不|先别|不要|不想|不用|不能|别给我|不要给我|避开|排除|去掉|撤掉|换掉|取消|不要再|不考虑|不喜欢|不爱|忌口?)(?:再|吃|来|点|要|给我|推荐|选|考虑|加|上|算|推|搭|放|含|那个|一份|一碗|:)*$/;
function dishRequests(q,menu,aliases,prev) {
  const names=menu.filter(d=>!d.system&&!d.hidden&&d.id!=='box')
    .flatMap(d=>[d.name,...(d.aliases||[]),...(aliases[d.id]||[])].filter(Boolean).map(name=>({name:compact(name),id:d.id})))
    .sort((a,b)=>b.name.length-a.name.length);
  const excluded=new Set((Array.isArray(prev.excluded)?prev.excluded:[]).filter(id=>names.some(n=>n.id===id)));
  const requested=new Map();
  for (const row of Array.isArray(prev.requested)?prev.requested:[]) {
    if(names.some(n=>n.id===row?.id)&&Number.isInteger(row.qty)&&row.qty>=1&&row.qty<=50)requested.set(row.id,{id:row.id,qty:row.qty,exact:row.exact===true,
      ...(Number.isInteger(row.perDiner)&&row.perDiner>0&&row.perDiner<=50?{perDiner:row.perDiner,
        ...(['adult','child'].includes(row.group)?{group:row.group}:{})}:{})});
  }
  let text=q;
  const matches=[];
  for (const n of names) {
    if(!n.name)continue;
    for(let i=text.indexOf(n.name);i>=0;i=text.indexOf(n.name,i+n.name.length)){
      matches.push({...n,index:i,end:i+n.name.length});
      text=text.slice(0,i)+'_'.repeat(n.name.length)+text.slice(i+n.name.length);
    }
  }
  // 菜单名称已在 text 中遮掉。明确点了无法匹配的菜品时先确认，不擅自用另一道菜补足。
  const unmatched=[...text.matchAll(new RegExp(N+'(?:碗|份|杯|盘)(?:的)?([\\p{Script=Han}]{2,18})','gu'))].some(m=>{
    const what=m[1].split(new RegExp('(?:'+packWord+'|'+dineWord+'|人均|预算|一共|另外|其中|改成|算了|剩下|其余)'))[0];
    return what.length>=2&&!noDish.test(text.slice(0,m.index))&&
      !/^(?:需要|不要|不用|都|各|要|不|带|加|免|微辣|重辣|中辣|少辣|去|给|做|分|主食|套餐|面条|面食|热汤|饮品|饮料|小菜|配菜|便宜|左右|就好|够了|就行|另外|在|先|一[人份位碗]|帮我)/.test(what)&&
      !/^(?:面|粉|汤)(?:就|要|不|共|算|两|一|三)/.test(what);
  });
  let last;
  for (const m of matches.sort((a,b)=>a.index-b.index)) {
    const before=q.slice(0,m.index), after=q.slice(m.end);
    const amount=before.match(new RegExp('('+N+')(?:碗|份|杯|盘|个)(?:的)?$'));
    const post=!amount&&after.match(new RegExp('^(?:要|来|改成?|换成?|给我)?('+N+')(?:碗|份|杯|盘|个)(?!人)'));
    const prefix=amount?before.slice(0,-amount[0].length):before;
    const negative=noDish.test(prefix)||/^(?:还是|先|也|就|都)?(?:不(?:要了|推荐|行|吃了)|别推荐|算了|换掉|免了|过敏|不耐受|去掉)/.test(after)||
      last?.negative && /^[和与、及或]$/.test(q.slice(last.end,m.index));
    if (negative) {excluded.add(m.id);requested.delete(m.id);}
    else {
      if (/(?:换成|改成|换为|改为)$/.test(prefix)) {
        if(last) {requested.delete(last.id);excluded.add(last.id);}
        else if(requested.size===1) requested.clear();
      }
      excluded.delete(m.id);
      const qty=number(amount?.[1]??post?.[1]??'1');
      const partOfParty=/(?:另|还有|其中|剩下|有|其余)(?:一人|一位)(?:来|要|点|吃)?$/.test(prefix)||
        new RegExp(N+'(?:个?人|位)(?:各|要|吃|点|来).{0,16}(?:一人|一位)(?:来|要|点|吃)?$').test(prefix);
      const each=!partOfParty&&amount&&/(?:一人|每人|一位|每位|每个人|各|各自)(?:来|要|点|吃)?$/.test(prefix);
      const group=each&&prefix.match(new RegExp('(?:('+N+')(?:个|位|名)?)?(大人|成人|小孩|小朋友|孩子|儿童|娃|人|位)(?:各自?|每人|每位)(?:来|要|点|吃)?$'));
      const kind=group&&(/大人|成人/.test(group[2])?'adult':/小孩|小朋友|孩子|儿童|娃/.test(group[2])?'child':null);
      const row={id:m.id,qty,exact:!!(amount||post),...(each?{perDiner:qty,
        ...(kind?{group:kind}:{}),...(group?.[1]?{groupSize:number(group[1])}:{})}:{})};
      const prior=requested.get(m.id);
      const additive=/(?:再加|再来|加点|追加|多要|另加|还要|多来|另外要)$/.test(prefix);
      const grouped=last&&!adjust.test(prefix.slice(last.end))&&
        /(?:孩子|小孩|儿童|大人|成人|其余|剩下|另外|另一个|另一个人)(?:各|也|每人|都|要|来|点|吃|给)*$/.test(prefix);
      if(prior&&row.exact&&(additive||grouped)){
        row.parts=[...(prior.parts??[prior]),{...row}];
        row.additive=additive;
      }
      requested.set(m.id,row);
    }
    last={...m,negative};
  }
  if (requested.size===1) {
    const change=q.slice(last?.end??0).match(new RegExp('(?:改成?|改为|换成?|实际要|不对|说错了?|最后)(?:,|要|就|只要|是|来)*('+N+')(?:份|碗|杯)(?!打包|外带|堂食)'));
    if(change){const r=[...requested.values()][0];r.qty=number(change[1]);r.exact=true;delete r.perDiner;delete r.group;delete r.groupSize;delete r.parts;delete r.additive;}
  }
  const needDish=unmatched||prev.needDish===true&&!matches.length&&!/随便|不点了|重新推荐|换别的/.test(q);
  return {requested:[...requested.values()],excluded:[...excluded],needDish};
}

// 只有原句片段与字段含义和数值都相符时接受补充。金额、份数和履约不接受无证据推断。
function verifiedHints(q,hints) {
  const result={};
  if (!Array.isArray(hints))return result;
  for(const h of hints.slice(0,12)) {
    const s=compact(h?.quote);
    if(!s||s.length>48||!q.includes(s)||negated(q.slice(0,q.lastIndexOf(s)))||/不|别|改|否|取消|不要/.test(s))continue;
    const nums=[...s.matchAll(new RegExp(AMOUNT,'g'))];
    const value=nums.length===1?number(nums[0][0]):null;
    if(h.field==='people'&&h.value===value&&Number.isInteger(value)&&value>0&&value<=50&&/双筷子|张嘴|个座|个饭搭子|张凳子|副碗筷|副餐具|人头/.test(s)) result.people=value;
    if(h.field==='budgetYuan'&&h.value===value&&value>0&&value<=9999&&/手头|兜里|花销|钱包|饭钱|餐费|开销|荷包|饭费/.test(s)&&!/每|均|一人/.test(s))result.budgetCents=Math.round(value*100);
    if(h.field==='soup'&&h.value===true&&/汤|热乎|暖和|稀的|带水|汤水/.test(s))result.soup=true;
    if(h.field==='soft'&&h.value===true&&/牙|嚼|咬|软|烂|老人|长辈/.test(s))result.soft=true;
  }
  return result;
}
export const mealSchema = {
  fields:[{field:'people / budgetYuan（全桌） / soup / soft，仅补充有明示依据的字段，排除否定、已改口的片段',value:'数字或布尔值',quote:'包含数量和单位或偏好依据的原文连续短句'}],
  cards:[{items:[{id:'在售菜单 id',qty:'整数份数'}]}],
};
const zeroSpice=/(?:免辣|不吃辣|不能吃辣|不要辣|不辣|怕辣|不放辣|别放辣|一点辣都不能吃)/g;
function hasSeparateSpice(q){
  const rest=q.replace(zeroSpice,'');
  return rest!==q&&/(?:大人|成人|我|另|其余|一份|一碗|个?人|位|孩子|小孩|其他).{0,6}(?:要辣|重辣|中辣|加辣|微辣|正常辣|吃辣|放辣)/.test(rest)
    &&!/(?:改成|改为|换成|实际要|改口|调整为)(?:微辣|重辣|中辣|免辣|不辣)/.test(q);
}

// 改口只更新口述的普通辣度，手填忌口和过敏提示由调用方另外合并。
export function spiceCorrection(text) {
  const q=compact(text);
  const change=[...q.matchAll(/(?:改成|改为|换成|实际要|改口|调整为|还是要|改)(微辣|少辣|小辣|中辣|重辣|免辣|不辣)/g)].at(-1);
  if(!change||/过敏|不耐受|孩子|小孩|其中|另外|其余/.test(q))return null;
  return {query:q.slice(0,change.index).replace(zeroSpice,'').replace(/微辣|少辣|小辣|中辣|重辣/g,'')+q.slice(change.index),spice:change[1]};
}

export function mealIntent(text, menu, {previous={}, mode='dine', people, budgetCents, aliases={}, hints, child=false, elder=false}={}) {
  const q=compact(text);
  const prev=previous && !/重新开始|重来|重新点|另开一单|重新选|清空条件/.test(q)?previous:{};
  const p=party(q,Number.isInteger(prev.people)?prev.people:undefined);
  // 没有报总人数时，从互斥的两组相加。已经报过全桌人数时由下方核对组数。
  const countPattern='('+N+')(?:个?人|位|份|碗|个)';
  const groupsOf=q.match(new RegExp(countPattern+'(?:要)?('+dineWord+'|'+packWord+')[,、和另其余外剩下的再加]*'+countPattern+'(?:要)?('+dineWord+'|'+packWord+')'));
  const packFirst=q.match(new RegExp('('+packWord+'|'+dineWord+')'+countPattern+'[,、和另其余外剩下的再加]*'+countPattern+'(?:要)?('+dineWord+'|'+packWord+')'));
  const groupText=groupsOf||packFirst;
  if(groupText&&!prev.people&&!new RegExp(N+'(?:个?人|位|大)').test(q.slice(0,groupText.index))
      &&new RegExp(dineWord).test(groupText[0])&&new RegExp(packWord).test(groupText[0])){
    p.people=number(groupsOf?groupsOf[1]:packFirst[2])+number(groupText[3]);p.spoken=true;
  }
  const spiceParts=[...q.matchAll(new RegExp(countPattern+'(?:想|要|爱|能|吃|也|可以|喜欢|要吃)?(?:免辣|不吃辣|不能吃辣|不辣|不要辣|微辣|重辣|中辣|加辣|吃辣|要辣)','g'))];
  if(spiceParts.length>=2&&!prev.people&&!new RegExp(N+'(?:个?人|位|大)').test(q.slice(0,spiceParts[0].index))&&hasSeparateSpice(q)){
    p.people=spiceParts.reduce((total,m)=>total+number(m[1]),0);
    p.spoken=true;
  }
  let selectedGroup=false;
  if(prev.splitPack!=null){
    const partial=q.match(new RegExp('先(?:做|来|点|要|算|下单|选|处理)?(?:这|那)?('+dineWord+'|'+packWord+')的?(?:'+countPattern+')?'));
    if(partial){
      const qty=new RegExp(packWord).test(partial[1])?prev.splitPack:(prev.mainCount??prev.people)-prev.splitPack;
      p.people=partial[2]?number(partial[2]):qty;p.spoken=true;selectedGroup=true;
    }
  }
  let b=budget(q);
  const followup=q.match(new RegExp('^(?:那就|改到|调整到|调成|调到|改为|改成|增加到|减少到)('+AMOUNT+')(?:以内|吧|就好)?[。!]*$'));
  if(!b&&followup&&(prev.needBudget||prev.needSplitBudget||prev.budgetCents!=null)&&number(followup[1])>=10)
    b=budget((prev.perPersonCents!=null?'人均':'预算')+followup[1]);
  const dish=dishRequests(q,menu,aliases,prev);
  const extra=verifiedHints(q,hints);
  const mains=dish.requested.filter(r=>main(menu.find(d=>d.id===r.id)));
  const named=mains.reduce((a,r)=>a+(r.perDiner?0:r.qty),0);
  const counted=[...q.matchAll(new RegExp('('+N+')(?:碗(?:面|粉)?|份主食|份面|人份)(?!打包|堂食|外带|带走)','g'))].filter(m=>!negated(q.slice(0,m.index)));
  const inferred=counted.length&&!/一人一碗|每人一碗/.test(q)?number(counted.at(-1)[1]):0;
  const kid=child || p.children>0 || prev.kid===true;
  const provisional=!p.spoken&&!extra.people&&(prev.provisional===true||!p.people&&!(people>1)&&!(kid&&elder));
  const inferFromDish=!p.spoken&&!extra.people&&(prev.fromDish===true||(!p.people||provisional)&&!!(named||inferred));
  const byPortion=inferFromDish?(named||inferred||null):null;
  const count=(p.spoken?p.people:extra.people??byPortion??p.people??people)??(kid&&elder?2:1);
  const children=p.children??(Number.isInteger(prev.children)&&prev.children>0&&prev.children<=count?prev.children:0);
  let needGroup=false;
  let extraMain=false;
  function countRow(row) {
    if(row.parts) {
      row.parts.forEach(countRow);
      row.qty=row.parts.reduce((n,r)=>n+r.qty,0);
      if(row.additive&&mains.includes(row))extraMain=true;
      delete row.parts;delete row.group;delete row.groupSize;delete row.perDiner;delete row.additive;
      return;
    }
    if(!row.perDiner)return;
    const groupSize=row.group==='child'?children:row.group==='adult'?count-children:count;
    if(row.groupSize!=null&&(row.group||row.groupSize!==count)){
      if(row.groupSize>count||children&&row.group&&row.groupSize!==groupSize)needGroup=true;
      row.qty=row.perDiner*row.groupSize;
      delete row.perDiner;
      delete row.group;
    }else{
      if(row.group&&!children)needGroup=true;
      row.qty=row.perDiner*groupSize;
    }
    delete row.groupSize;
  }
  dish.requested.forEach(countRow);
  if(selectedGroup&&mains.length===1&&mains[0].qty===prev.people&&mains[0].exact&&!mains[0].perDiner)
    mains[0].qty=count;
  // 人均预算乘实际人数，主食与包装按明确说出的份数。分食和每人多份必须有明示依据。
  const requestedTotal=mains.reduce((n,r)=>n+r.qty,0);
  const sharing=/(?:一起吃|合吃|分享|分着吃|分食|只要|只点|只吃|只来|就要|一共要|一共点|总共点|总共要|只需要)/.test(q);
  const specified=q.match(new RegExp('(?:一共|合计|总共|共要|只要|仅要|只点|只来|就要)(?:要|来|点)?('+N+')(?:份主食|碗面|碗粉)'));
  const perMeal=q.match(new RegExp('(?:每人|每位|每个人|一人)(?:来|要|点|吃)?('+N+')(?:份主食|碗面|碗粉)'));
  let portions=selectedGroup?null:prev.portions==='named'?'named':Number.isSafeInteger(prev.portions)?prev.portions:null;
  if(specified)portions=number(specified[1]);
  else if(extraMain||sharing&&mains.some(r=>r.exact)||mains.some(r=>r.perDiner>1))portions='named';
  else if(/按人数|每人一份|一人一份|其余随便|剩下的推荐/.test(q))portions=null;
  const perMealQty=perMeal?number(perMeal[1]):!selectedGroup&&!specified&&!sharing&&!mains.some(r=>r.perDiner)&&Number.isSafeInteger(prev.perMealQty)?prev.perMealQty:null;
  const mainCount=perMealQty!=null?count*perMealQty:portions==='named'?requestedTotal||count:portions??count;
  const per=b?b.each:extra.budgetCents==null&&Number.isSafeInteger(prev.perPersonCents);
  const amount=b?b.cents:extra.budgetCents??(per?prev.perPersonCents:prev.budgetCents??budgetCents);
  const total=amount==null?null:per?amount*count:amount;
  const priorPack=Number.isSafeInteger(prev.splitPack)?prev.splitPack:null;
  const f=fulfillment(q,mainCount,['dine','takeaway'].includes(prev.mode)?prev.mode:mode,priorPack);
  const split=f.pack>0&&f.pack<mainCount;
  const groups=split?[{mode:'dine',qty:mainCount-f.pack},{mode:'takeaway',qty:f.pack}]:[];
  let clarification='';
  const needPeople=p.uncertain||provisional&&!prev.fromDish&&/(?:每人|每位|每个人|各)(?:吃|来|要|点)?[两一二三四五六七八九十\d]+[碗份杯]/.test(q)||(!p.spoken&&prev.needPeople===true)||!Number.isSafeInteger(count)||count<1||count>50;
  const needBudget=b?.range||b?.invalid||(!b&&(prev.needBudget===true||/(?:预算|人均|每人|全桌|限额)(?:改成?|是|为|大概|约)?$/.test(q)));
  const needMode=f.uncertain||!f.explicit&&prev.needMode===true;
  const needSpice=hasSeparateSpice(q)||prev.needSpice===true&&!/(?:都|统一|全部|全桌|先点|先要|先来|先做)(?:改成|按|要|来|点|做)?(?:免辣|不辣|不放辣|不吃辣|不要辣)/.test(q);
  const needSplitBudget=!b&&(prev.needSplitBudget===true||prev.splitPack!=null&&f.explicit&&p.spoken&&prev.budgetCents!=null&&prev.perPersonCents==null);
  if(needSplitBudget)clarification='请说明这一单分配多少预算，避免重复使用全桌预算。';
  else if(prev.splitPack!=null&&f.explicit&&/先(?:做|点|要|来)/.test(q)&&!p.spoken)clarification='请明确这一单的人数和预算。';
  else if(needPeople) clarification='请确认最终用餐人数。';
  else if(b?.range)clarification='预算是一个范围，请确认可接受的上限。';
  else if(b?.invalid || total!=null&&(!Number.isSafeInteger(total)||total<0||total>1e9)) clarification='请确认全桌预算，金额最多两位小数。';
  else if(dish.needDish)clarification='有点名的菜品无法和当前菜单对应，请确认菜名和份数。';
  else if(needGroup)clarification='请核对大人和孩子各有几位、各要几份。';
  else if(!Number.isInteger(mainCount)||mainCount<1||mainCount>50)clarification='请确认主食的总份数。';
  else if(needMode || f.pack>mainCount || f.pack<0) clarification='请分别说清堂食和打包各几份，确认前不计盒费。';
  else if(split) clarification='堂食 '+(mainCount-f.pack)+' 份、打包 '+f.pack+' 份，请分两单点，只有打包单按需收盒费。先点哪一单？';
  else if(requestedTotal>mainCount || dish.requested.some(r=>r.qty<1||r.qty>50)) clarification='点名的份数与人数不符，请确认主食各要几份。';
  else if(needSpice)
    clarification='不同份的辣度需要分开做，请分单点，先确认免辣的份数和菜品。';
  else if(needBudget) clarification='请补充金额，并说清人均还是全桌预算。';
  const chosen=extra.people&&!p.spoken||extra.budgetCents!=null&&!b||extra.soft||extra.soup;
  return {people:count,provisional:provisional&&!inferFromDish,fromDish:inferFromDish,budgetCents:total,perPersonCents:per?amount:null,mode:f.mode,groups,
    splitPack:split?f.pack:null,clarification,needPeople,needBudget,needSplitBudget,...dish,kid,children,needMode,needSpice,mainCount,portions,perMealQty,
    spoken:{people:p.spoken,budget:!!b,mode:f.explicit},soft:!!extra.soft,soup:!!extra.soup,
    usedHints:!!chosen};
}
export function mealContext(intent) {
  const {people,budgetCents,perPersonCents,mode,splitPack,excluded,requested,kid,children}=intent;
  return {people,budgetCents,perPersonCents,mode,splitPack,excluded,requested,kid,children,
    needDish:intent.needDish,mainCount:intent.mainCount,portions:intent.portions,perMealQty:intent.perMealQty,needMode:intent.needMode,needSpice:intent.needSpice,
    provisional:intent.provisional,fromDish:intent.fromDish,needPeople:intent.needPeople,needBudget:intent.needBudget,needSplitBudget:intent.needSplitBudget,
    avoid:intent.spokenAvoid,spiceMax:intent.spiceMax,soft:!!intent.wantSoft,soup:!!intent.wantSoup,
    allergy:!!intent.allergy,unknownAvoidance:!!intent.unknownAvoidance};
}
export function unknownAvoidance(query,parse) {
  const q=compact(query).replace(/(?:没有|没|无|不存在|不)(?:任何|什么)?(?:忌口|过敏史?|不耐受)(?=$|[,。;!?])/g,'');
  if (/(?:过敏|忌口|不耐受)(?:原|的东西|食材)?[!?,。]*$/.test(q)&&!parse(q).length&&!/没有忌口|无忌口|没有过敏/.test(q))return true;
  for(const s of q.split(/[,。;!?]/)) {
    // 已知和未知的食材并列时，不能因为命中其中一个就放行整组。
    const list=s.match(/(?:忌口?|不要|不能吃|不吃|别放|不能放|不要放|不加|免放)([\p{Script=Han}、/]+)/u)?.[1];
    if(list&&/[、和与及或/]/.test(list)){
      const parts=list.split(/[、和与及或/]/).filter(Boolean);
      if(parts.some(v=>parse('不吃'+v).length)&&parts.some(v=>!parse('不吃'+v).length&&!/^(?:另外|来|点|一份|打包|堂食|推荐|小菜|饮料|主食)/.test(v)))return true;
    }
    const ingredient=s.match(/(?:忌口?|过敏原是|不(?:能|敢)?吃|不能碰|不能放|别放|免放|不可以吃|不要放)(?:任何|一点)?([\p{Script=Han}]{1,12})/u)?.[1] ||
      s.match(/(?:对)?([\p{Script=Han}]{1,12})(?:严重)?(?:过敏|不耐受)/u)?.[1];
    if(ingredient&&!parse(s).length&&!parse('不吃'+ingredient).length&&!/^(?:肉|素|清真|太辣|东西|什么|堂食|打包|外带|在店|这里|油腻)/.test(ingredient))return true;
    if(/(?:麸质|小麦|面筋|荞麦|蚕豆|芹菜|蘑菇|香菇|羊肉|芒果|茄子|淀粉|葵花籽|燕麦|木耳|胡椒|香料)/.test(s)&&/过敏|不耐|忌|不吃|不碰|不能|不要|免放|别放/.test(s))return true;
  }
  return false;
}
