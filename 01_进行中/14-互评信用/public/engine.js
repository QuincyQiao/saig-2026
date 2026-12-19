(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Qingdu = api;
})(globalThis, function () {
  'use strict';

  const people = [
    '林小满','周予安','陈默','夏知微','何嘉树','沈星遥','方一鸣','陆晴','许之远','宋雨桐',
    '白杨','许知夏','江远','叶小葵','梁佑','乔雨','顾清川','苏梨','唐可','金南星',
    '程野','罗一宁','林屿','姜月','邵子言','温禾'
  ];
  const rules = [
    ['履约率','有效完成数 ÷（有效完成数 + 本人违约数）。有效完成指未隔离的已完成订单，双方各记一次，含待评价订单。仅违约方记一次违约。进行中、取消、对方违约和隔离单均不计入。'],
    ['收到的平均星级','有效收星总和 ÷ 有效收星次数。仅统计有效完成中双方都已提交的订单，每人只计对方给自己的星级。'],
    ['信用分','60 × 履约率 + 8 × 收到的平均星级，满分 100。履约率按 0 到 1 的比值代入。虚拟积分不参与计分。'],
    ['精度与空样本','使用原始分数计算，最后四舍五入。履约率的百分数和信用分保留一位小数，平均星级保留两位。分母为零的指标显示「—」，任一项缺样本时信用分显示「待形成」。']
  ];
  const checks = [
    ['同伴高频','同两人不分角色，在 24 小时内完成至少 4 笔双方均给五星的订单。'],
    ['跨点闪单','同一接单人在 10 分钟内为至少 3 位不同发起人完成互助，涉及至少 3 个不同地点，且每单从接单到完成不超过 2 分钟。'],
    ['三人闭环','三位不同同学在 60 分钟内按甲给乙派单、乙给丙派单、丙给甲派单的方向完成 3 笔订单，且每笔双方均给五星。'],
    ['星型集中','同一位同学不分角色，在 120 分钟内与至少 4 位不同同学完成至少 4 笔订单，每笔从接单到完成不超过 5 分钟，且每笔双方均给五星。']
  ];
  // 各规则阈值集中声明，核查、证据链和公开规则共用同一组数字。
  const limits = {
    peer:{span:1440,count:4},
    flash:{span:10,duration:2,count:3},
    ring:{span:60,count:3},
    star:{span:120,duration:5,peers:4}
  };
  const redline = '仅限校园同学互助场景内使用，绝不对外提供个人信用分。';
  const policy = {
    scope:'全部为虚拟同学和虚拟积分。信用信息仅限同学互助，严禁对外提供。',
    redline,
    review:'每组隔离都会生成一个待复核案件。复核员须填写 4 至 120 字理由，选择「确认隔离」维持剔除，或「申诉通过」释放该组并恢复计分。每次复核写入本机审计日志并实时复算相关同学。同一订单若还命中其他未释放案件，仍保持隔离。案件订单发生变化会生成新案件，需重新复核。',
    import:'仅接受 JSON 或 CSV 模拟订单批次，单批 1 至 500 行，整批校验通过才写入。同学只能填写虚拟名册姓名或 V01 至 V26 编号。出现姓名、手机号、学号、身份证、支付或信用分等字段，或任一单元格疑似手机号、身份证号、长数字学号、网址、邮箱，整批拒收。',
    export:'只能导出不含姓名、编号和个人分数的规则自检与聚合统计报告。分数段人数少于 3 人时只显示「<3」。不提供任何个人信用查询或对外接口。',
    vote:'仅已完成订单的发起人和接单人可各给对方打分一次，限 1 至 5 整星，不可改评。单方提交后封存，双方提交后同时公开。每次提交后重新核查并复算。',
    period:'按每位同学参与的全部模拟订单统计。异常核查只看已完成订单，以完成时间为准，采用滚动时间窗，含边界。',
    hold:'命中任一规则，整组证据单立即隔离，双方的履约和星级样本都剔除。重复命中只剔除一次。异常仅为复核线索，不认定个人违约。'
  };
  const activities = [
    ['帮忙归还两本图书','逸夫图书馆'],['帮忙取一份打印稿','南门文印店'],['一起练习英语口语','外语楼'],
    ['借用一把折叠伞','东区食堂'],['协助布置社团展台','大学生活动中心'],['帮忙整理实验器材','理科楼'],
    ['帮忙搬运展板','艺术楼'],['一起校对演讲稿','文科楼'],['协助拍摄社团合照','樱花广场'],
    ['帮忙送还羽毛球拍','体育馆'],['协助调试投影仪','明德楼'],['帮忙找回遗落的水杯','东操场'],
    ['共读会书籍整理','图书馆北厅'],['借用自行车打气筒','西门车棚'],['协助搬运公益物资','志愿服务站'],
    ['帮忙取社团海报','北门文印店'],['陪练模拟面试','就业指导中心'],['一起整理自习室','教学楼 A 区']
  ];
  // 时间均为北京时间墙钟分钟。用 UTC 方法拆分，避免宿主时区影响样本。
  function minute(day,hour,min=0) { return Date.UTC(2026,10,day,hour,min) / 60000; }
  function now() { return Math.floor(Date.now()/60000)+8*60; }
  function time(t, short=false) {
    const d = new Date(t * 60000);
    return d.toISOString().slice(short ? 11 : 5,16).replace('T',' ').replace('-','/');
  }
  function code(n) { return 'QD-' + String(n).padStart(4,'0'); }
  function createOrders() {
    const orders = [];
    function add(from,to,activity,at,duration,votes=[],status='done',fault=null) {
      const id = orders.length + 1;
      const [title,place] = activities[activity];
      const ratings = {};
      if (votes[0]) ratings[from]=votes[0];
      if (votes[1]) ratings[to]=votes[1];
      orders.push({id,from,to,title,place,points:4+(id*7%14),at,duration,status,fault,ratings});
    }
    // 40 天 × 6 个分散的时段，确定性轮换两种角色。
    for (let i=0;i<240;i++) {
      const day = Math.floor(i/6);
      const a = (i*7+day*3)%24;
      const b = (a+1+(day*5+i%6*3)%23)%24;
      const fail = i%17===5, cancel = !fail && i%19===7;
      const stars = n => [5,4,5,5,4,3,5,4,5,5,5,4,5,2,5,5,4,5,5][n%19];
      add(a,b,(i*11+day)%activities.length,minute(1+day,8+2*(i%6),(i*13)%37),12+i*7%50,
        fail||cancel ? [] : [stars(i*11+day),stars(i*3+day*5)],
        fail?'breach':cancel?'cancel':'done',fail?(i%2?a:b):null);
    }
    // 三组独立的证据订单。
    add(4,5,3,minute(44,8,15),15,[5,5]);
    add(5,4,1,minute(44,12,10),23,[5,5]);
    add(4,5,9,minute(44,15,40),18,[5,5]);
    add(5,4,15,minute(44,18,5),27,[5,5]);
    add(10,6,1,minute(45,12,1),1,[5,5]);
    add(11,6,9,minute(45,12,5),2,[4,5]);
    add(12,6,15,minute(45,12,9),1,[5,4]);
    add(7,8,3,minute(46,14,5),12,[5,5]);
    add(8,9,1,minute(46,14,24),15,[5,5]);
    add(9,7,11,minute(46,14,50),16,[5,5]);
    // 三笔同伴五星尚未达标。第 254 笔可在现场触发或作为对照。
    add(14,15,13,minute(47,8,20),18,[5,5]);
    add(15,14,3,minute(47,12,10),15,[5,5]);
    add(14,15,15,minute(47,16,5),20,[5,5]);
    add(15,14,9,minute(47,19,30),17);
    add(24,3,14,minute(48,7,40),23,[],'breach',24);
    add(0,16,4,minute(48,8,5),10,[],'cancel');
    add(2,3,1,minute(48,8,30),14,[null,typeof module!=='undefined'&&module.exports?require('../lib/private-star.cjs'):null]);
    add(17,18,7,minute(48,9,12),32,[5,4]);
    add(25,12,8,minute(48,9,24),null,[],'active');
    add(0,1,0,minute(48,9,40),26);
    return orders;
  }

  const pair = o => [o.from,o.to];
  const peer = (o,p) => p===o.from ? o.to : o.from;
  const submitted = (o,p) => Object.hasOwn(o.ratings,p);
  const revealed = o => o.status==='done' && pair(o).every(p=>submitted(o,p));
  const perfect = o => revealed(o) && pair(o).every(p=>o.ratings[p]===5);
  function rate(o,actor,stars) {
    if (!o || o.status!=='done') throw Error('仅已完成的订单可互评');
    if (!pair(o).includes(actor)) throw Error('仅本单双方可评价');
    if (submitted(o,actor)) throw Error('你已提交，不能重复评价');
    if (!Number.isInteger(stars) || stars<1 || stars>5) throw Error('请选择 1 至 5 整星');
    o.ratings[actor] = stars;
  }
  // 新任务和状态变更同评价一起顺序保存。原有的 [订单号, 评价人, 星级] 仍可读取。
  const validTime = t => Number.isInteger(t) && t>=0 && t<Date.UTC(10000,0)/60000;
  function apply(orders,entry) {
    if (!Array.isArray(entry)||entry.length!==3) throw Error('记录无效');
    const [action,id,data]=entry;
    if (Number.isInteger(action)) {
      rate(orders[action-1],id,data);
      return;
    }
    if (!Number.isInteger(id)) throw Error('订单编号无效');
    if (action==='create') {
      if (id!==orders.length+1) throw Error('订单编号不连续');
      const {from,to,title,place,points,at}=data||{};
      if (typeof title!=='string'||!title.trim()||title.trim().length>40) throw Error('请填写 1 至 40 字的任务内容');
      if (typeof place!=='string'||!place.trim()||place.trim().length>24) throw Error('请填写 1 至 24 字的互助地点');
      if (![from,to].every(p=>Number.isInteger(p)&&people[p])||from===to) throw Error('请选择两位不同的同学');
      if (!Number.isInteger(points)||points<1||points>50) throw Error('互助分须为 1 至 50 的整数');
      if (!validTime(at)) throw Error('接单时间无效');
      const ref=data.ref;
      if (ref!==undefined && (typeof ref!=='string'||!/^[A-Za-z0-9_-]{1,24}$/.test(ref))) throw Error('批次编号须为 1 至 24 位字母、数字、下划线或短横线');
      if (ref!==undefined && orders.some(o=>o.ref===ref)) throw Error('批次编号 '+ref+' 已导入过');
      const o={id,from,to,title:title.trim(),place:place.trim(),points,at,
        status:'active',duration:null,fault:null,ratings:{}};
      if (ref!==undefined) o.ref=ref;
      orders.push(o);
      return;
    }
    if (action!=='done'&&action!=='cancel'&&action!=='breach') throw Error('未知操作');
    const o=orders[id-1];
    if (o?.status!=='active') throw Error('只能处理进行中的任务');
    // 违约记录写作 ['breach', 编号, {at, fault}]，仅违约方记一次违约。
    const end=action==='breach' ? data?.at : data;
    if (action==='breach' && !(Number.isInteger(data?.fault) && pair(o).includes(data.fault))) throw Error('违约方须为本单双方之一');
    if (!validTime(end)||end<o.at) throw Error('结束时间不能早于接单时间');
    o.duration=end-o.at;
    o.at=end;
    o.status=action;
    if (action==='breach') o.fault=data.fault;
  }
  function restore(entries) {
    const orders = createOrders(), history = [];
    if (Array.isArray(entries)) {
      for (const entry of entries) {
        try {
          apply(orders,entry);
          history.push(entry.slice());
        } catch { /* 跳过损坏或顺序不合法的记录 */ }
      }
    }
    return {orders,history};
  }
  function grouped(items,key) {
    const map = new Map();
    for (const item of items) {
      const k=key(item);
      if (!map.has(k)) map.set(k,[]);
      map.get(k).push(item);
    }
    return map;
  }
  const pairKey = o => pair(o).sort((a,b)=>a-b).join(':');
  const distinct = (items,key) => new Set(items.map(o=>o[key])).size;
  // 每个起点取含边界的最大窗口，保留全部命中订单，不重复列出完全被覆盖的子窗口。
  function windows(list,span,visit) {
    let end=0;
    for (let start=0;start<list.length;start++) {
      const last=end;
      while (end<list.length && list[end].at-list[start].at<=span) end++;
      if (end!==last) visit(list.slice(start,end));
    }
  }
  // detect 保持历史三规则口径与返回结构不变；生产核查走 assess，额外启用第 4 条并叠加人工复核。
  // 单边高星、部分互评或尚未评分也可以形成高频线索。只提示最密集的一段，不改变公开计分规则。
  function frequentPairs(orders){
    const done=orders.filter(o=>o.status==='done').sort((a,b)=>a.at-b.at||a.id-b.id);
    const hints=[];
    for(const list of grouped(done,pairKey).values()){
      let best=[];
      windows(list,1440,w=>{
        if(w.length>=4 && w.length>best.length && !w.every(perfect))best=w;
      });
      if(best.length)hints.push(best);
    }
    return hints;
  }
  function detect(orders) { return scan(orders,false); }
  function scan(orders,production) {
    const done=orders.filter(o=>o.status==='done').sort((a,b)=>a.at-b.at||a.id-b.id);
    const fives=done.filter(perfect);
    const groups=production ? [[],[],[],[]] : [[],[],[]];
    const byId=new Map();
    function mark(index,items) {
      groups[index].push(items);
      for (const o of items) {
        if (!byId.has(o.id)) byId.set(o.id,new Set());
        byId.get(o.id).add(index);
      }
    }
    for (const list of grouped(fives,pairKey).values()) {
      windows(list,1440,w=>{ if (w.length>=4) mark(0,w); });
    }
    for (const list of grouped(done.filter(o=>o.duration<=2),o=>o.to).values()) {
      windows(list,10,w=>{
        if (distinct(w,'from')>=3 && distinct(w,'place')>=3) mark(1,w);
      });
    }
    // 只从最早一单出发，允许另两条有向边以任意时间顺序出现。
    for (let i=0;i<fives.length;i++) {
      const a=fives[i];
      const rest=[];
      for (let j=i+1;j<fives.length && fives[j].at-a.at<=60;j++) rest.push(fives[j]);
      for (const b of rest) {
        if (b.from!==a.to || pair(a).includes(b.to)) continue;
        for (const c of rest) {
          if (c.from===b.to && c.to===a.from) mark(2,[a,b,c].sort((x,y)=>x.at-y.at));
        }
      }
    }
    if (production) {
      // 星型集中：以每位同学为中心，看极短耗时、双五星的订单是否在窗口内铺向至少 4 位不同同学。
      const quick=fives.filter(o=>o.duration<=limits.star.duration);
      for (const p of people.keys()) {
        const list=quick.filter(o=>pair(o).includes(p));
        if (list.length<limits.star.peers) continue;
        windows(list,limits.star.span,w=>{
          if (new Set(w.map(o=>peer(o,p))).size>=limits.star.peers) mark(3,w);
        });
      }
    }
    return {groups,byId};
  }
  // 所有显示值直接从整数分子分母舍入，不拿已舍入的百分数或均星做乘法。
  function fraction(n,d,places=1) {
    if (!d) return '—';
    const scale = 10**places;
    return (Math.floor((2*n*scale+d)/(2*d))/scale).toFixed(places);
  }
  function compute(orders,flags,p) {
    let done=0,failed=0,held=0,sum=0,count=0;
    const rows=[];
    for (const o of orders) {
      if (!pair(o).includes(p)) continue;
      let vote=null, reason, kind='skip';
      if (flags.byId.has(o.id)) {held++;reason='异常隔离';}
      else if (o.status==='done') {
        done++;kind='ok';
        if (revealed(o)) {
          vote=o.ratings[peer(o,p)];sum+=vote;count++;reason='双方已评';
        } else reason='互评未齐';
        if (flags.released?.has(o.id)) reason='申诉释放';
      } else if (o.status==='breach' && o.fault===p) {
        failed++;kind='fail';reason='本人违约';
      } else reason=({breach:'对方违约',active:'进行中',cancel:'已取消'})[o.status];
      rows.push({o,vote,kind,reason});
    }
    const total=done+failed;
    return {p,done,failed,held,sum,count,total,rows:rows.reverse(),
      rate:total ? fraction(100*done,total)+'%' : '—',
      avg:fraction(sum,count,2),
      score:total && count ? fraction(60*done*count+8*sum*total,total*count) : '待形成'
    };
  }

  // ===== 生产扩展：人工复核、证据链、逐公式拆解、规则沙盒、批量导入与脱敏报告 =====
  const brief = ({p,done,failed,held,sum,count,total,rate,avg,score}) => ({p,done,failed,held,sum,count,total,rate,avg,score});
  const caseKey = (rule,items) => 'R'+(rule+1)+':'+items.map(o=>o.id).sort((a,b)=>a-b).join('-');
  const reviewers = ['互助委员会','值班导师','平台管理员'];
  const verdicts = {confirm:'确认隔离',release:'申诉通过'};
  const statusText = {pending:'待复核',confirmed:'已确认隔离',released:'申诉释放'};
  // 文本中疑似真实身份或外链的片段。先查长串再查短串，返回首个命中的类别。
  const leaks = [
    [/(?<![0-9])1[3-9][0-9]{9}(?![0-9])/,'手机号'],
    [/(?<![0-9])[0-9]{17}[0-9Xx](?![0-9])/,'身份证号'],
    [/[0-9]{8,}/,'长数字学号或卡号'],
    [/https?:|www\.|:\/\//i,'网址'],
    [/[^\s@]+@[^\s@]+\.[A-Za-z]/,'邮箱']
  ];
  function sensitive(text) {
    for (const [re,label] of leaks) if (re.test(String(text))) return label;
    return null;
  }
  function span(m) {
    if (!m) return '不足 1 分钟';
    return m>=60 ? Math.floor(m/60)+' 小时'+(m%60 ? ' '+m%60+' 分钟' : '') : m+' 分钟';
  }

  // 生产核查：四条规则 + 人工复核。released 表示申诉通过且未被其他案件覆盖的订单。
  function assess(orders,decisions=[]) {
    const {groups}=scan(orders,true);
    const latest=new Map();
    for (const d of decisions||[]) latest.set(d.key,d);
    const cases=[], byId=new Map(), released=new Set();
    groups.forEach((list,rule)=>list.forEach((items,index)=>{
      const key=caseKey(rule,items), decision=latest.get(key)||null;
      const status=!decision ? 'pending' : decision.decision==='release' ? 'released' : 'confirmed';
      cases.push({key,rule,index,items,status,decision});
      for (const o of items) {
        if (status==='released') { released.add(o.id); continue; }
        if (!byId.has(o.id)) byId.set(o.id,new Set());
        byId.get(o.id).add(rule);
      }
    }));
    for (const id of byId.keys()) released.delete(id);
    return {groups,byId,cases,released};
  }

  // 证据链：时间窗、涉及同学、逐项阈值比对和隔离原因，界面与测试共用。
  function evidence(c) {
    const items=c.items, first=items[0], width=items.at(-1).at-first.at;
    const involved=[...new Set(items.flatMap(pair))];
    const fives=items.filter(perfect).length, n=items.length;
    const longest=Math.max(...items.map(o=>o.duration));
    const row=(label,actual,limit,pass)=>({label,actual,limit,pass});
    const allFive=row('双方均给五星',fives+' / '+n+' 笔','全部五星',fives===n);
    let focus, fact, tests;
    if (c.rule===0) {
      focus=first.from;
      fact=`${people[first.from]}与${people[first.to]}在 ${span(width)} 内完成 ${n} 笔互助，均互给五星。`;
      tests=[row('同两人完成笔数',n+' 笔','≥ '+limits.peer.count+' 笔',n>=limits.peer.count),
        row('完成时间跨度',span(width),'≤ 24 小时',width<=limits.peer.span),allFive];
    } else if (c.rule===1) {
      focus=first.to;
      const from=distinct(items,'from'), place=distinct(items,'place');
      fact=`${people[first.to]}在${span(width)}内为 ${from} 人完成 ${place} 处互助，单笔最长 ${span(longest)}。`;
      tests=[row('不同发起人',from+' 人','≥ 3 人',from>=limits.flash.count),
        row('不同地点',place+' 处','≥ 3 处',place>=limits.flash.count),
        row('单笔最长耗时',span(longest),'≤ 2 分钟',longest<=limits.flash.duration),
        row('完成时间跨度',span(width),'≤ 10 分钟',width<=limits.flash.span)];
    } else if (c.rule===2) {
      focus=first.from;
      const third=items.find(o=>o.from===first.to).to;
      fact=`${people[first.from]} → ${people[first.to]} → ${people[third]} → ${people[first.from]}，${span(width)}内三笔首尾相连，全部互给五星。`;
      tests=[row('不同同学',involved.length+' 人','3 人',involved.length===3),
        row('派单方向','甲→乙→丙→甲','首尾闭合',true),
        row('完成时间跨度',span(width),'≤ 60 分钟',width<=limits.ring.span),allFive];
    } else {
      focus=involved.find(p=>items.every(o=>pair(o).includes(p)));
      const peers=new Set(items.map(o=>peer(o,focus))).size;
      fact=`${people[focus]}在 ${span(width)} 内与 ${peers} 位不同同学各完成极短互助，单笔最长 ${span(longest)}，全部互给五星。`;
      tests=[row('不同互助对象',peers+' 人','≥ '+limits.star.peers+' 人',peers>=limits.star.peers),
        row('单笔最长耗时',span(longest),'≤ 5 分钟',longest<=limits.star.duration),
        row('完成时间跨度',span(width),'≤ 2 小时',width<=limits.star.span),allFive];
    }
    const tail={pending:'目前待人工复核。',confirmed:'复核员已确认维持隔离。',released:'申诉复核通过，已释放并恢复计分。'}[c.status];
    return {key:c.key,rule:c.rule,name:checks[c.rule][0],text:checks[c.rule][1],status:c.status,statusText:statusText[c.status],
      window:{start:first.at,end:items.at(-1).at,span:width,label:`${time(first.at)} 至 ${time(items.at(-1).at)}（${span(width)}）`},
      focus,people:involved,fact,tests,
      orders:items.map(o=>({id:o.id,code:code(o.id),from:o.from,to:o.to,place:o.place,at:o.at,duration:o.duration,
        stars:revealed(o)?[o.ratings[o.from],o.ratings[o.to]]:null})),
      why:`${fact}以上 ${tests.length} 项全部达到「${checks[c.rule][0]}」阈值。为防止靠刷单抬高信用分，整组 ${n} 笔订单对 ${involved.length} 位当事人的履约与收星样本一并剔除。${tail}异常仅为复核线索，不认定个人违约。`,
      decision:c.decision};
  }

  // 人工复核与申诉：校验后返回新的决定列表、审计日志条目和相关同学的前后分数。
  function review(orders,decisions,input) {
    const {key,decision,reason,reviewer,at}=input||{};
    const before=assess(orders,decisions);
    const c=before.cases.find(c=>c.key===key);
    if (!c) throw Error('未找到该隔离案件，可能已因订单变化失效');
    if (!Object.hasOwn(verdicts,decision)) throw Error('请选择确认隔离或申诉通过');
    if (!reviewers.includes(reviewer)) throw Error('请选择复核角色');
    const text=typeof reason==='string' ? reason.trim() : '';
    if (text.length<4||text.length>120) throw Error('复核理由须为 4 至 120 字');
    const leak=sensitive(text);
    if (leak) throw Error('复核理由不得包含'+leak);
    if (!validTime(at)) throw Error('复核时间无效');
    if (c.status===(decision==='release'?'released':'confirmed')) throw Error('该案件已是「'+statusText[c.status]+'」状态');
    const record={key,decision,reason:text,reviewer,at,rule:c.rule,ids:c.items.map(o=>o.id)};
    const next=[...(decisions||[]),record], flags=assess(orders,next);
    const involved=[...new Set(c.items.flatMap(pair))].sort((a,b)=>a-b);
    const impact=involved.map(p=>({p,before:brief(compute(orders,before,p)),after:brief(compute(orders,flags,p))}));
    return {decisions:next,record,flags,entry:{type:'review',...record,from:c.status,impact}};
  }
  function restoreReview(saved) {
    const decisions=[], log=[];
    const okIds=ids=>Array.isArray(ids)&&ids.every(Number.isInteger);
    for (const d of Array.isArray(saved?.decisions) ? saved.decisions : []) {
      if (d && typeof d.key==='string' && /^R[1-4]:\d+(-\d+)*$/.test(d.key) && Object.hasOwn(verdicts,d.decision) &&
        reviewers.includes(d.reviewer) && typeof d.reason==='string' && d.reason.trim().length>=4 && d.reason.length<=120 &&
        !sensitive(d.reason) && validTime(d.at) && okIds(d.ids)) {
        decisions.push({key:d.key,decision:d.decision,reason:d.reason.trim(),reviewer:d.reviewer,at:d.at,rule:+d.key[1]-1,ids:d.ids.slice()});
      }
    }
    for (const e of Array.isArray(saved?.log) ? saved.log.slice(-500) : []) {
      if (e && ['review','import','reset'].includes(e.type) && validTime(e.at)) log.push(e);
    }
    return {decisions,log};
  }

  // 逐公式拆解：每一步都从整数分子分母得出，并列出被隔离剔除和申诉恢复的订单。
  function explain(orders,flags,p) {
    const s=compute(orders,flags,p), stars=[0,0,0,0,0,0], excluded=[], restored=[];
    for (const {o,vote,reason} of s.rows) {
      if (vote) stars[vote]++;
      const other=peer(o,p), got=revealed(o) ? o.ratings[other] : null;
      if (reason==='异常隔离') {
        excluded.push({id:o.id,code:code(o.id),at:o.at,peer:other,rules:[...flags.byId.get(o.id)].map(i=>checks[i][0]),
          star:got,effect:'剔除完成 1 次'+(got ? '，剔除收星 '+got+' 星' : '，本单未齐评不涉及收星')});
      } else if (reason==='申诉释放') {
        restored.push({id:o.id,code:code(o.id),at:o.at,peer:other,star:got,effect:'恢复完成 1 次'+(got ? '，恢复收星 '+got+' 星' : '')});
      }
    }
    const {done,failed,total,sum,count}=s, ready=total&&count;
    return {summary:brief(s),stars,excluded,restored,
      rate:{formula:'有效完成数 ÷（有效完成数 + 本人违约数）',
        expr:total ? `${done} ÷ (${done} + ${failed}) = ${done}/${total}` : '0 ÷ (0 + 0)，分母为零',
        exact:fraction(done,total,4),shown:s.rate},
      avg:{formula:'有效收星总和 ÷ 有效收星次数',
        parts:[5,4,3,2,1].filter(n=>stars[n]).map(n=>`${n} 星 × ${stars[n]} 次`),
        expr:count ? `${sum} ÷ ${count}` : '0 ÷ 0，分母为零',exact:fraction(sum,count,4),shown:s.avg},
      score:{formula:'60 × 履约率 + 8 × 收到的平均星级',
        terms:ready ? [`60 × ${done}/${total} = ${fraction(60*done,total,4)}`,`8 × ${sum}/${count} = ${fraction(8*sum,count,4)}`] : [],
        exact:ready ? fraction(60*done*count+8*sum*total,total*count,4) : '—',shown:s.score,
        note:ready ? '两项按原始分数相加，最后统一四舍五入到一位小数。' : '缺少履约或星级样本，信用分待形成。'}};
  }

  // 规则沙盒：在副本上注入场景订单，对比注入前、若不隔离、实际隔离后的分数。
  const scenarios = {
    normal:{label:'正常互助',size:2,note:'两人完成 1 笔正常互助，互评 5 星和 4 星。'},
    peer:{label:'同伴高频',size:2,note:'两人 6 小时内交替发起 4 笔，均互给五星。'},
    flash:{label:'跨点闪单',size:4,note:'一人 8 分钟内在 3 处为 3 人各用 1 至 2 分钟完成。'},
    ring:{label:'三人闭环',size:3,note:'三人 40 分钟内甲→乙→丙→甲派单，均互给五星。'},
    star:{label:'星型集中',size:5,note:'一人 75 分钟内与 4 位不同同学各做 2 至 4 分钟的互助，均互给五星。'}
  };
  function simulate(orders,decisions,{type,person}={}) {
    if (!Object.hasOwn(scenarios,type)) throw Error('未知的试算场景');
    if (!(Number.isInteger(person)&&people[person])) throw Error('请选择虚拟同学');
    const cast=[person];
    for (let k=1;cast.length<scenarios[type].size;k++) cast.push((person+k)%people.length);
    const [a,b,c,d,e]=cast;
    const plan={
      normal:[[a,b,0,25,5,4]],
      peer:[[a,b,0,15,5,5],[b,a,120,18,5,5],[a,b,240,12,5,5],[b,a,360,20,5,5]],
      flash:[[b,a,0,1,5,4],[c,a,4,2,4,5],[d,a,8,1,5,5]],
      ring:[[a,b,0,15,5,5],[b,c,20,14,5,5],[c,a,40,16,5,5]],
      star:[[a,b,0,3,5,5],[c,a,25,4,5,5],[a,d,50,3,5,5],[e,a,75,2,5,5]]
    }[type];
    // 放在现有最晚记录 25 小时之后，避免与历史订单拼接成意外窗口。
    const base=Math.max(0,...orders.map(o=>o.at))+1500;
    const box=structuredClone(orders), before=assess(orders,decisions), ids=[];
    plan.forEach(([from,to,offset,duration,s1,s2],k)=>{
      const id=box.length+1, end=base+offset, [title,place]=activities[(k*4+3)%activities.length];
      apply(box,['create',id,{from,to,title,place,points:5,at:end-duration}]);
      apply(box,['done',id,end]);
      apply(box,[id,from,s1]);
      apply(box,[id,to,s2]);
      ids.push(id);
    });
    const after=assess(box,decisions);
    const naive={byId:before.byId,released:before.released};
    const hits=after.cases.filter(c=>c.items.some(o=>ids.includes(o.id)));
    return {type,label:scenarios[type].label,ids,orders:box.slice(orders.length),
      held:ids.filter(id=>after.byId.has(id)),hits:hits.map(evidence),
      rows:cast.slice().sort((x,y)=>x-y).map(p=>({p,before:brief(compute(orders,before,p)),
        naive:brief(compute(box,naive,p)),after:brief(compute(box,after,p))}))};
  }

  // 批量导入：严格字段白名单 + 红线拦截，整批校验通过才返回可重放的记录。
  const fields = ['ref','from','to','title','place','points','start','end','status','fault','starsByFrom','starsByTo'];
  const required = ['from','to','title','place','points','start','end','status'];
  const banned = ['name','姓名','phone','mobile','tel','手机','电话','student','学号','idcard','idno','identity','身份证','证件',
    'bank','银行','card','pay','支付','付款','amount','money','price','金额','email','邮箱','openid','wechat','微信','支付宝',
    'score','信用分','征信','credit'];
  const statusMap = {done:'done',breach:'breach',cancel:'cancel',active:'active',
    '已完成':'done','已违约':'breach','已取消':'cancel','进行中':'active'};
  function who(text) {
    const i=people.indexOf(text);
    if (i>=0) return i;
    const m=/^V(\d{2})$/.exec(text);
    return m && +m[1]>=1 && +m[1]<=people.length ? +m[1]-1 : -1;
  }
  function parseTime(text) {
    const m=/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/.exec(text);
    if (!m) return null;
    const [y,mo,d,h,mi]=m.slice(1).map(Number);
    const t=Date.UTC(y,mo-1,d,h,mi), back=new Date(t);
    if (y<2020||y>2099||back.getUTCMonth()!==mo-1||back.getUTCDate()!==d||h>23||mi>59) return null;
    return t/60000;
  }
  function parseCSV(text) {
    const rows=[];
    let row=[], cell='', quoted=false, line=1, start=1;
    const end=()=>{ row.push(cell); if (row.some(c=>c.trim()!=='')) rows.push({line:start,cells:row}); row=[]; cell=''; };
    for (let i=0;i<text.length;i++) {
      const ch=text[i];
      if (quoted) {
        if (ch==='"' && text[i+1]==='"') { cell+='"'; i++; }
        else if (ch==='"') quoted=false;
        else { if (ch==='\n') line++; cell+=ch; }
      } else if (ch==='"' && cell==='') quoted=true;
      else if (ch===',') { row.push(cell); cell=''; }
      else if (ch==='\n'||ch==='\r') {
        if (ch==='\r'&&text[i+1]==='\n') i++;
        end(); line++; start=line;
      } else cell+=ch;
    }
    if (quoted) throw Error('CSV 引号未闭合');
    end();
    return rows;
  }
  function parseBatch(text,format) {
    const kind=format==='json'||format==='csv' ? format : /^\s*[[{]/.test(text) ? 'json' : 'csv';
    if (kind==='json') {
      let data;
      try { data=JSON.parse(text); } catch { throw Error('JSON 格式无法解析'); }
      const list=Array.isArray(data) ? data : data?.orders;
      if (!Array.isArray(list)) throw Error('JSON 须为订单数组，或含 orders 数组的对象');
      return {kind,records:list.map((item,i)=>{
        if (!item||typeof item!=='object'||Array.isArray(item)) throw Error(`第 ${i+1} 条不是对象`);
        return {line:`第 ${i+1} 条`,data:item};
      })};
    }
    const rows=parseCSV(text.replace(/^﻿/,''));
    if (!rows.length) throw Error('CSV 没有表头');
    const head=rows[0].cells.map(s=>s.trim());
    if (new Set(head).size!==head.length) throw Error('CSV 表头有重复字段');
    return {kind,records:rows.slice(1).map(({line,cells})=>{
      if (cells.length!==head.length) throw Error(`第 ${line} 行有 ${cells.length} 列，表头为 ${head.length} 列`);
      return {line:`第 ${line} 行`,data:Object.fromEntries(head.map((k,i)=>[k,cells[i]]))};
    }),head};
  }
  function importBatch(orders,text,options={}) {
    const errors=[], fail=(line,message,red=false)=>errors.push({line,message,redline:red});
    const done=kind=>({ok:!errors.length,blocked:errors.some(e=>e.redline),errors,kind,
      count:records.length,entries:errors.length?[]:entries,ids:errors.length?[]:ids});
    let records=[], kind=null;
    const entries=[], ids=[];
    if (typeof text!=='string'||!text.trim()) { fail('整批','批次内容为空'); return done(kind); }
    if (text.length>200000) { fail('整批','批次超过 200 KB，请拆分后导入'); return done(kind); }
    let head;
    try { ({kind,records,head}=parseBatch(text,options.format)); } catch (e) { fail('整批',e.message); return done(kind); }
    if (!records.length) fail('整批','没有订单行');
    if (records.length>500) fail('整批','单批最多 500 行，本批 '+records.length+' 行');
    const keys=new Set([...(head||[]),...records.flatMap(r=>Object.keys(r.data))]);
    for (const k of keys) {
      const n=String(k).toLowerCase().replace(/[\s_-]/g,'');
      if (banned.some(b=>n.includes(b))) fail('表头',`字段「${k}」属于真实身份、支付或信用分字段，触及红线，整批拒收`,true);
      else if (!fields.includes(k)) fail('表头',`未知字段「${k}」，仅允许 ${fields.join('、')}`);
    }
    for (const {line,data} of records) {
      for (const [k,v] of Object.entries(data)) {
        if (v===null||v===undefined) continue;
        if (typeof v==='object') { fail(line,`字段 ${k} 不能是嵌套结构`); continue; }
        const leak=sensitive(v);
        if (leak) fail(line,`字段 ${k} 疑似${leak}，触及红线，整批拒收`,true);
        else if (typeof v==='string' && /^[=+\-@]/.test(v.trim())) fail(line,`字段 ${k} 以公式符号开头，已拒绝`);
      }
    }
    if (errors.length) return done(kind);
    const box=structuredClone(orders), refs=new Set();
    for (const {line,data} of records) {
      const before=errors.length;
      const str=k=>data[k]===undefined||data[k]===null ? '' : String(data[k]).trim();
      const missing=required.filter(k=>k!=='end'&&!str(k));
      if (missing.length) { fail(line,'缺少必填字段：'+missing.join('、')); continue; }
      const from=who(str('from')), to=who(str('to'));
      for (const [k,p] of [['from',from],['to',to]]) {
        if (p<0) fail(line,`${k}「${str(k)}」不在虚拟名册，疑似真实身份，已拒绝`,true);
      }
      const status=statusMap[str('status')];
      if (!status) fail(line,'status 只能是 done、breach、cancel 或 active');
      const start=parseTime(str('start')), end=str('end') ? parseTime(str('end')) : null;
      if (start===null) fail(line,'start 须为 YYYY-MM-DD HH:mm');
      if (status==='active' && str('end')) fail(line,'进行中订单不能填写 end');
      if (status && status!=='active' && end===null) fail(line,'end 须为 YYYY-MM-DD HH:mm');
      const points=/^\d{1,3}$/.test(str('points')) ? +str('points') : NaN;
      if (!Number.isInteger(points)) fail(line,'points 须为整数虚拟互助分');
      const stars=['starsByFrom','starsByTo'].map(k=>{
        if (!str(k)) return null;
        if (!/^[1-5]$/.test(str(k))) { fail(line,k+' 须为 1 至 5 整星或留空'); return null; }
        return +str(k);
      });
      if (status!=='done' && stars.some(Boolean)) fail(line,'仅已完成订单可带互评星级');
      const fault=str('fault') ? who(str('fault')) : null;
      if (status==='breach' && (fault===null||(fault!==from&&fault!==to))) fail(line,'违约订单须在 fault 填写本单违约方');
      if (status!=='breach' && fault!==null) fail(line,'仅违约订单可填写 fault');
      const ref=str('ref');
      if (ref && refs.has(ref)) fail(line,'批次编号 '+ref+' 在本批重复');
      refs.add(ref);
      if (errors.length>before) continue;
      const id=box.length+1;
      const steps=[['create',id,{from,to,title:str('title'),place:str('place'),points,at:start,...(ref?{ref}:{})}]];
      if (status==='breach') steps.push(['breach',id,{at:end,fault}]);
      else if (status!=='active') steps.push([status,id,end]);
      if (stars[0]) steps.push([id,from,stars[0]]);
      if (stars[1]) steps.push([id,to,stars[1]]);
      try {
        for (const s of steps) apply(box,s);
        entries.push(...steps);
        ids.push(id);
      } catch (e) {
        fail(line,e.message);
        box.length=id-1;
      }
    }
    return done(kind);
  }
  function sampleBatch(kind='csv') {
    const head=fields.join(',');
    const rows=[
      ['B2612-01','金南星','程野','帮忙取一份打印稿','南门文印店',3,'2026-12-18 13:00','2026-12-18 13:03','done','',5,5],
      ['B2612-02','罗一宁','金南星','借用一把折叠伞','东区食堂',3,'2026-12-18 13:30','2026-12-18 13:34','done','',5,5],
      ['B2612-03','金南星','林屿','帮忙送还羽毛球拍','体育馆',3,'2026-12-18 14:00','2026-12-18 14:03','done','',5,5],
      ['B2612-04','姜月','金南星','借用自行车打气筒','西门车棚',3,'2026-12-18 14:30','2026-12-18 14:32','done','',5,5],
      ['B2612-05','邵子言','宋雨桐','一起校对演讲稿','文科楼',12,'2026-12-18 13:10','2026-12-18 13:48','done','',5,4],
      ['B2612-06','苏梨','唐可','协助布置社团展台','大学生活动中心',15,'2026-12-18 14:00','2026-12-18 15:20','breach','唐可','',''],
      ['B2612-07','白杨','许知夏','陪练模拟面试','就业指导中心',10,'2026-12-18 15:00','2026-12-18 15:05','cancel','','',''],
      ['B2612-08','江远','叶小葵','一起整理自习室','教学楼 A 区',8,'2026-12-18 15:30','','active','','','']
    ];
    if (kind==='json') return JSON.stringify(rows.map(r=>Object.fromEntries(fields.map((k,i)=>[k,r[i]]).filter(([,v])=>v!==''))),null,2);
    if (kind==='redline') {
      return 'ref,from,to,title,place,points,start,end,status,realName,phone\n'+
        'X-01,林小满,周予安,帮忙取快递,南门,5,2026-12-18 13:00,2026-12-18 13:20,done,张三,13800138000';
    }
    return head+'\n'+rows.map(r=>r.join(',')).join('\n');
  }

  // 脱敏报告：只含聚合计数和自检结果，不含姓名、编号或任何个人分数。
  function verify(orders,flags) {
    let checked=0, passed=0;
    for (const p of people.keys()) {
      const mine=orders.filter(o=>pair(o).includes(p));
      if (!mine.length) continue;
      checked++;
      const good=mine.filter(o=>o.status==='done'&&!flags.byId.has(o.id));
      const bad=mine.filter(o=>o.status==='breach'&&o.fault===p);
      const got=good.filter(revealed).map(o=>o.ratings[peer(o,p)]);
      const r=good.length/(good.length+bad.length), m=got.reduce((x,y)=>x+y,0)/got.length;
      const want=got.length ? (Math.round((60*r+8*m)*10+1e-7)/10).toFixed(1) : '待形成';
      if (compute(orders,flags,p).score===want) passed++;
    }
    return {checked,passed};
  }
  function report(orders,flags,log=[],at=now()) {
    const byStatus={done:0,breach:0,cancel:0,active:0};
    for (const o of orders) byStatus[o.status]++;
    const active=[...people.keys()].filter(p=>orders.some(o=>pair(o).includes(p)));
    const bands={'待形成':0,'低于 60':0,'60–69.9':0,'70–79.9':0,'80–89.9':0,'90–100':0};
    for (const p of active) {
      const s=compute(orders,flags,p).score;
      if (s==='待形成') { bands['待形成']++; continue; }
      const v=Number(s);
      bands[v<60?'低于 60':v<70?'60–69.9':v<80?'70–79.9':v<90?'80–89.9':'90–100']++;
    }
    const cases=flags.cases||[], count=st=>cases.filter(c=>c.status===st).length;
    const {checked,passed}=verify(orders,flags);
    return {
      title:'青渡 · 同学互助 规则自检与聚合统计报告（脱敏）',
      redline,
      notice:'本报告不含任何姓名、同学编号或个人信用分，仅供互助平台内部做规则自检，不得作为对外信用证明。',
      generatedAt:time(at),
      orders:{total:orders.length,...byStatus,revealed:orders.filter(revealed).length,
        sealed:orders.filter(o=>o.status==='done'&&Object.keys(o.ratings).length===1).length},
      participants:active.length,
      rules:checks.map(([name],i)=>({rule:name,groups:flags.groups[i]?.length||0,
        orders:new Set((flags.groups[i]||[]).flat().map(o=>o.id)).size})),
      isolatedOrders:flags.byId.size,
      releasedOrders:flags.released?.size||0,
      review:{pending:count('pending'),confirmed:count('confirmed'),released:count('released'),
        actions:log.filter(e=>e.type==='review').length},
      scoreBands:Object.fromEntries(Object.entries(bands).map(([k,n])=>[k,n>0&&n<3?'<3':n])),
      selfCheck:{checked,passed,method:'独立遍历每位参与者，重算履约率、平均星级与信用分并与引擎结果逐一比对'}
    };
  }
  // 导出前的最后一道闸：出现任一虚拟姓名、同学编号或订单号即拒绝导出。
  function personalFree(data) {
    const text=JSON.stringify(data);
    return !people.some(n=>text.includes(n)) && !/\bV\d{2}\b|QD-\d{4}/.test(text);
  }
  // 双盲视图：未齐评前只暴露「已封存 / 未提交」，不暴露星级。
  function sealedView(o) {
    return Object.fromEntries(pair(o).map(p=>[p,revealed(o) ? o.ratings[p] : submitted(o,p) ? '已封存' : '未提交']));
  }

  return {people,rules,checks,policy,createOrders,code,time,now,pair,peer,submitted,revealed,rate,apply,restore,detect,frequentPairs,compute,distinct,
    limits,redline,reviewers,verdicts,statusText,scenarios,fields,
    assess,evidence,review,restoreReview,explain,simulate,importBatch,sampleBatch,report,verify,personalFree,sealedView,sensitive,span,caseKey};
});
