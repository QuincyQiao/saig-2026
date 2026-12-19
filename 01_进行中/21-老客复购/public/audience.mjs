// 筛选只读取本次门店快照；即使指定会员，授权、退订和频率限制也不能跳过。
function number(t) {
  const [a,b]=t.replace(/两/g,'二').replace(/[零一二三四五六七八九]/g,c=>'零一二三四五六七八九'.indexOf(c)).split('十');
  return b==null ? Number(a) : Number(a||1)*10+Number(b||0);
}
const negated=/(?:排除|去掉|除去|不要|不含|跳过|不选|别给|不给|不是|非)(?:本月|这个月|过|所有|给|是|在|\s)*$/;
// 只传写法要求。把“别提生日券”等写法与“给本月寿星”等筛选条件分开。
const omitWording=/(?:不要|别|不|去掉|删掉|省去)(?:再|提到?|写|说|加|带上)*(?:菜名?|口味|偏好|面食|生日券|优惠券?|券|积分|权益|促销|折扣|活动)(?:(?:与|和|、|或|及)(?:菜名?|口味|偏好|面食|生日券|优惠券?|券|积分|权益|促销|折扣|活动))*/g;
function instruction(text) {
  return String(text).normalize('NFKC').split(/文案\s*:/)[0].trim();
}
export function writingPreferences(text) {
  const request=instruction(text);
  const omit=(request.match(omitWording)||[]).join('');
  return [
    /(?:简短|精简|短点|短些|短一?点|一句话)/.test(request)&&'简短',
    /菜|口味|偏好|面食/.test(omit)&&'不提菜名',
    /优惠|券|积分|权益|促销|折扣|活动/.test(omit)&&'不提优惠'
  ].filter(Boolean).join('，');
}
export function selectAudience(state,input) {
  const t=instruction(input).replace(omitWording,'');
  const {members,meta,analytics}=state;
  const stop=why=>({problem:why,items:[],count:0,previewOnly:true});
  const cap=t.match(/([\d零一二两三四五六七八九十]+)\s*(?:人|名|位|个(?:人|老客|熟客|会员|顾客))/);
  const limit=cap ? number(cap[1]) : 8;
  if(!Number.isSafeInteger(limit)||limit<1||/(?:别|不要|不用|无需|取消|停止)(?:再|给)?(?:发给任何|拟稿|写(?:文案|问候|草稿)|提醒任何|准备提醒)/.test(t))
    return stop('已停止拟稿，未联系顾客。');
  if(/(?:下个?月|上个?月|明年|今年\d+月|\d+月份?|今天|明天|本周)(?:过)?(?:生日|寿星)/.test(t))
    return stop('会员只登记生日月份，当前支持筛选本月寿星。请核对月份。');
  const ids = t.match(/\bM\d+\b/gi)?.map(x=>x.toUpperCase()) || [];
  if(ids.some(x=>!members.some(m=>m.id===x)))return stop('未找到指定会员。请核对会员编号。');
  const named=members.filter(m=>ids.includes(m.id)||m.nickname&&t.includes(m.nickname));
  const wanted=new Set(),omit=new Set();
  for(const m of named){
    const at=ids.includes(m.id)?t.toUpperCase().indexOf(m.id):t.indexOf(m.nickname);
    (negated.test(t.slice(0,at))?omit:wanted).add(m.id);
  }
  if(wanted.size>1&&new Set(named.map(m=>m.nickname)).size<named.length&&!ids.length)
    return stop('有重名会员，请用会员编号确认。');
  const birthday=t.match(/生日(?!券)|寿星/),dormant=t.match(/(?:久|一直|好些天|很久)(?:都)?(?:没|未)(?:来|到店)|唤醒|沉睡|没来|未到店|没到店/);
  const days=t.match(/(超过|满|至少|近|最近|过去)?\s*([\d零一二两三四五六七八九十]+)\s*天(?:以上|内|多|都|还|不|没有)?(?:没|未|没有|不)?(?:来|到店)/) ||
    t.match(/(?:未到店|没来|没到店)(?:已|有)?(超过|满|至少)?\s*([\d零一二两三四五六七八九十]+)\s*天/);
  const excludeBirthday=birthday && negated.test(t.slice(0,birthday.index));
  const includeBirthday=birthday&&!excludeBirthday;
  const threshold=days?number(days[2])+(days[1]==='超过'?1:0):analytics.dormantRegulars.thresholdDays;
  const isDormant=!!(dormant||days);
  const either=includeBirthday&&isDormant&&/或者?|任一|二选一/.test(t);
  const coupon=/有(?:未用|可用|可核销)?(?:的)?(?:优惠券|生日券|券)|券还没用|有券/.test(t);
  const route=t.match(/微信|短信/);
  if(/(?:排除|不要|不含|不选|跳过|没有|无)(?:有|走|发|用|可用|未用|未使用|优惠|生日)*(?:券|微信|短信)|微信.*短信|短信.*微信/.test(t))
    return stop('请指定一种已授权渠道或可用券条件，未扩大名单。');
  const segment=includeBirthday||isDormant||coupon||wanted.size||omit.size||excludeBirthday||route;
  // 无法识别的称呼不能当作“给全店拟稿”。允许明确指定人数的一般熟客群。
  const general=/(?:给|为|向|选|挑|找|仅限)(?:[\d一二两三四五六七八九十]+(?:名|位|个))?(?:全体|所有|已授权|同意提醒|可以提醒|可提醒|老客|熟客|会员|顾客|大家)/.test(t);
  if(!segment&&!general&&/(?:给|向|为|指定|仅限|只(?:提醒|要|选|找|挑))/.test(t))
    return stop('没有确认到指定范围。请用会员编号、本月寿星或未到店天数指定，未扩大名单。');
  if(/(?:积分|金额|消费|年龄|实付|订单|到店次数|客单价).{0,4}(?:以上|以下|超过|低于|高于|最多|至少|大于|小于|[><=])|(?:超过|低于|高于|不少于|满)\d+(?:元|次|分)|(?:上|下)周|(?:前|后)天|(?:未|不|没有)授权|未同意/.test(t))
    return stop('请核对筛选条件，目前支持会员编号、本月生日、未到店天数、已有券和授权渠道。');
  if((days&&negated.test(t.slice(0,days.index)))||/(?:未到店|没来|没到店)(?:不足|少于|不到)|(?:不到|少于|不足)\s*[\d一二两三四五六七八九十]+天|(?:排除|跳过|不要)(?:唤醒|沉睡|久没来)/.test(t))
    return stop('请直接说明至少多少天没有到店，未扩大名单。');
  if(days&&(!Number.isSafeInteger(threshold)||threshold<1))return stop('请指定未到店天数。');
  if(days&&!dormant&&!/未|没|不/.test(days[0]))return stop('请说明是最近到店，还是已多日未到店。');
  const conditions=[];
  if(wanted.size)conditions.push('指定会员');
  if(omit.size)conditions.push('已排除指定会员');
  if(includeBirthday&&!either)conditions.push('本月生日');
  if(excludeBirthday)conditions.push('排除本月生日');
  if(isDormant)conditions.push((either?'本月生日或':'')+`至少 ${threshold} 天没到店`);
  if(coupon)conditions.push('有可用券');
  if(route)conditions.push(route[0]+'授权');
  const scope=conditions.length?conditions.join('、'):'当前允许提醒的熟客';
  const eligible=[];
  let count=0;
  for(const member of members){
    if(wanted.size&&!wanted.has(member.id)||omit.has(member.id))continue;
    if(coupon&&!member.unusedCoupons?.length)continue;
    if(route&&!String(meta.channelLabels[member.consentChannel]).includes(route[0]))continue;
    const isBirthday=member.birthdayMonth===meta.currentMonth;
    const age=Math.floor((Date.parse(meta.serverTime)-Date.parse(member.lastVisitAt))/86400000);
    const daysSinceLastVisit=Number.isFinite(age)&&age>=0?age:null;
    const inactive=daysSinceLastVisit!==null && daysSinceLastVisit>=threshold;
    if(excludeBirthday&&isBirthday)continue;
    if(either){if(!isBirthday&&!inactive)continue}
    else if(includeBirthday&&!isBirthday||isDormant&&!inactive)continue;
    count++;
    if(!member.canSendReminder||member.consent!==true||member.status!=='active')continue;
    eligible.push({member,isBirthday,daysSinceLastVisit});
  }
  const size=Math.min(limit,8);
  const items=eligible.sort((a,b)=> Number(b.isBirthday)-Number(a.isBirthday)||
    (b.daysSinceLastVisit??-1)-(a.daysSinceLastVisit??-1)).slice(0,size);
  const countOnly=/(?:只查|只看|只统计|多少(?:位|个|人|名)|几(?:位|个|人|名)|哪些|名单|谁)/.test(t)&&!/拟|草稿|写|生成|准备|文案|发给/.test(t);
  const previewOnly=/(?:先|暂时|暂)?(?:不|别|勿|不要|不用|无需)(?:再|给|直接|马上|真的|实际|帮我|现在|就|任何人)*(?:发|推送|联系|打扰|触达|写入)|只(?:看|要|做|拟|写|预览|生成)|先看|先预览|草稿/.test(t);
  const shortfall=cap&&eligible.length<limit ? `，不足 ${limit} 人，不补入其他顾客`:'';
  const summary=`${scope}。符合范围 ${count} 人，核对授权及频次后可提醒 ${eligible.length} 人${shortfall}。`+
    (!countOnly&&eligible.length>size ? `本次仅预览前 ${size} 人。`:'');
  return {items,count,available:eligible.length,scope,summary,countOnly,previewOnly};
}

// 同一个看板可比较不同时间窗。全店历史指标单独说明，避免误当作区间统计。
export function requestedDays(question) {
  return [...new Set([...question.normalize('NFKC').matchAll(/([\d零一二两三四五六七八九十]+)\s*天/g)].map(x=>number(x[1])))];
}
export async function answerMetrics(question, state, getPeriod) {
  const periods=requestedDays(question);
  if(!periods.length)periods.push(state.analytics.windowDays);
  const wantsCycle=/多久|间隔|周期/.test(question),wantsRate=/复购|回头|回店|再来/.test(question)&&!wantsCycle;
  const wantsAov=/客单|实付|收入|营业额|均价|订单/.test(question);
  if (periods.length>3 || periods.some(d=>!Number.isInteger(d)||d<1||d>365))
    return '请指定一到三个统计时段，每个时段可查近 1 至 365 天。';
  if (/上周|这个月|上个?月|本周|明天|去年|这个季度|今年|上季度|昨天|今天|[年月]\d+日/.test(question))
    return '请按最近多少天查询。自然周、自然月与滚动统计范围不同。';
  const parts=[];
  for(const d of periods){
    if(!wantsRate&&!wantsAov&&!wantsCycle)break;
    const a=d===state.analytics.windowDays?state.analytics:await getPeriod(d);
    if(!a||a.windowDays!==d)return '暂未取得该时段的完整记录，请稍后再试。';
    const {repurchase:r,cycle:c,aov:v}=a;
    const notes=[];
    if(wantsRate)notes.push(r.activeBuyersCount ? `${r.activeBuyersCount} 位消费会员中有 ${r.repeatBuyersCount} 位复购，复购率 ${r.ratePercent}%` : '没有消费会员，暂不能计算复购率');
    if(wantsAov)notes.push(v.orderCount ? `${v.orderCount} 笔实付合计 ${v.totalRevenue.toFixed(2)} 元，客单价 ${v.value.toFixed(2)} 元` : '暂无实付订单');
    if(wantsCycle)notes.push(c.intervalCount ? `复购间隔中位数 ${c.medianDays} 天，平均 ${c.averageDays} 天` : '复购样本不足，暂不能估计间隔');
    const sample=a.exampleOrders?`，含 ${a.exampleOrders} 笔模拟订单`:'';
    parts.push(`近 ${d} 天${sample}。${notes.join('。')}。`);
  }
  const {unsubscribe:u,couponLift:l}=state.analytics;
  if(/退订/.test(question))parts.push(`当前全店 ${state.members.length} 位会员中 ${u.unsubscribedCount} 位退订，退订率 ${u.ratePercent}%。`);
  if(/券/.test(question))parts.push(l.couponCohort.totalMembers&&l.nonCouponCohort.totalMembers?
    `按历史累计，用券会员复购率 ${l.couponCohort.repeatRatePercent}%，未用券会员 ${l.nonCouponCohort.repeatRatePercent}%，相差 ${Math.abs(l.liftPercentagePoints)} 个百分点。仅作分组对比。`:'用券或未用券的会员记录不足。');
  return parts.join('')||'可以比较近 7 天和 30 天的复购率，或说“给两位本月寿星写个简短问候，先别发”。';
}
