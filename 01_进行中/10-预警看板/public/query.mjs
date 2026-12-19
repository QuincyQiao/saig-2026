import {eventNo} from './labels.mjs';

// 时间取自街区记录，不依赖观看者的设备时区和演示日期。
const stamp = row => Date.parse(row.createdAt);
const minute = ms => (Math.floor(ms / 60000) + 480) % 1440;
const hm = n => [Math.floor(n / 60), n % 60].map(x => String(x).padStart(2,'0')).join(':');
function number(t) {
  if (/^\d+$/.test(t)) return Number(t);
  const digits = t.replace(/两/g,'二').replace(/[零一二三四五六七八九]/g, c => '零一二三四五六七八九'.indexOf(c));
  const [a,b] = digits.split('十');
  return b == null ? Number(a) : 10 * Number(a || 1) + Number(b || 0);
}
const statuses = [
  [/还?(?:没(?:有)?|未|待)(?:人工)?(?:复核|核对|核查|审核|确认)|待核/g, ['pending'], '待复核'],
  [/还?(?:没(?:有)?|未|待)(?:处置|处理|结案|闭环)|活跃|跟进中/g, ['pending','confirmed'], '未处置'],
  [/已(?:经)?确认/g, ['confirmed'], '已确认'],
  [/已(?:经)?(?:处置|处理|结案)|已闭环/g, ['resolved'], '已处置'],
  [/误报|误判/g, ['false_positive'], '误报'],
];
const synonyms = {
  '#01':['客流','人流','拥堵'], '#02':['车流','穿行','骑行'], '#03':['倒地','摔倒','跌倒'],
  '#04':['冲突','打架'], '#05':['聚集','聚众'], '#06':['长条物','长条'],
  '#07':['轨迹','外观'], '#08':['遮面','遮挡','大件','大包裹'], '#09':['图文','检索命中']
};
const excluded = /(?:排除|去掉|不要|不含|不看|除去|除了|非|不是|别看)(?:所有|全部)?$/;
const rejected = reason => ({problem:reason, match:()=>false, labels:[]});
const escaped = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function compileBoardSearch(input, rows, categories, groups = new Map()) {
  let q = String(input).normalize('NFKC').trim().toLowerCase();
  if (!q) return {match:()=>true,labels:[]};
  if (q.length > 160) return rejected('请缩短查询，保留点位、时间或分类。');
  if (/派人|派遣|派单|下发|删除|清空|标(?:成|记|为)|批量|确认(?:全部|所有)|(?:全部|直接|立即|帮我|给我)(?:确认|处置|处理)/.test(q))
    return rejected('这里仅可查阅。请打开原始提示逐条人工核对，未改动记录。');
  if (/人脸|识别身份|找出是谁|姓名|身份证|车牌号/.test(q))
    return rejected('请按合成样例的事件、点位和时间查询，不支持身份检索。');
  const tests = [], labels = [];
  const add = (label,test) => { labels.push(label); tests.push(test); };
  const relative = q.match(/(?:最近|近|过去|最后)(半|[\d零一二两三四五六七八九十]+)(个?小时|分钟|分)/);
  if (relative) {
    const duration = (relative[1] === '半' ? .5 : number(relative[1])) * (relative[2].endsWith('小时') ? 60 : 1);
    const end = rows.reduce((t,a)=>Number.isFinite(stamp(a))?Math.max(stamp(a),t):t,0);
    if (!(duration>0) || !end) return rejected('请核对时间范围和记录时间。');
    add(`近 ${duration} 分钟（截至最新记录 ${hm(minute(end))}）`, a => end - stamp(a) <= duration * 60000);
    q = q.replace(relative[0],' ');
  }
  q=q.replace(/[零一二两三四五六七八九十]+(?=点|时)/g, t=>number(t))
    .replace(/(?<=[\d点时半])\s*(到|至|[-~—–])\s*(?=[\d早上晚下])/g,'$1');
  const range = q.match(/(?:从)?(上午|下午|早上|晚上)?(\d{1,2})(?:点半?|时|:\d\d)(?:到|至|[-~—–])(上午|下午|早上|晚上)?(\d{1,2})(?:点半?|时|:\d\d)/);
  if (range) {
    const times = [...range[0].matchAll(/(\d{1,2})(点半?|时|:(\d\d))/g)].map((a,i) => {
      const period = (i && range[3]) || range[1];
      let hour = +a[1], min = a[2]==='点半' ? 30 : +(a[3]||0);
      if (hour>23 || min>59) return NaN;
      if (/下午|晚上/.test(period) && hour<12) hour+=12;
      return hour*60+min;
    });
    const [start,stop] = times;
    if (!times.every(Number.isFinite)) return rejected('请核对起止时刻，例如 09:00 到 10:30。');
    add(`${hm(start)}–${hm(stop)}`, a => {
      const m=minute(stamp(a));
      return start<=stop ? start<=m && m<=stop : m>=start || m<=stop;
    });
    q = q.replace(range[0],' ');
  }
  const find = (patterns,prop) => {
    const options = new Set();
    for (const [regex,values,label] of patterns) {
      q=q.replace(regex, (part,offset,src) => {
        const neg=excluded.test(src.slice(0,offset));
        if (neg) add('排除'+label, a=>!values.includes(a[prop]));
        else {
          labels.push(label);
          values.forEach(x=>options.add(x));
        }
        return ' ';
      });
    }
    if (options.size) tests.push(a=>options.has(a[prop]));
  };
  // 同类为并集，独立的进度条件与提示等级相交。
  const fp = /误报(?:率|占比)|(?:什么|哪(?:一)?种|哪(?:一)?类).*误报|误报(?:最|较)多/.test(q);
  if (fp) q=q.replace(/(?:什么|哪(?:一)?种|哪(?:一)?类)|误报(?:率|占比|最多|较多)?/g,' ');
  q=q.replace(/已(?:经)?确认(?:的|但|还|尚|却|又|仍|和|并|[, ]|且)*?(?:还)?(?:没(?:有)?|未|待)(?:处置|处理|结案)/g,'已确认');
  find(statuses,'status');
  find([[/较?高(?:等级|风险|级别)|紧急/g,['high'],'较高等级'],[/中(?:等|度)?(?:等级|风险|级别)/g,['medium'],'中等等级'],[/较?低(?:等级|风险|级别)/g,['low'],'较低等级']],'severity');
  const catalog=categories.map(c=>{
    const tokens=[c.name,c.shortName,c.code,...(synonyms[c.code]||[])].filter(Boolean).sort((a,b)=>b.length-a.length);
    return [new RegExp(tokens.map(escaped).join('|'),'g'),[c.code],c.shortName||c.name];
  });
  find(catalog,'categoryCode');
  const collapse=/(?:去重|合并显示|合看|归并显示)/.test(q);
  const duplicate=/(?:重复|同类连报)/.test(q);
  if (duplicate || collapse) {
    if (!groups) return rejected('分组还未就绪，请稍后查看或重新分级。');
    if (duplicate) add('同点位 15 分钟内同类连报', a=>groups.has(a.id));
    q=q.replace(/(?:去重|合并显示|合看|归并显示|重复|同类连报)/g,' ');
  }
  const needles=q.replace(/请问|帮我|查一下|看一下|只看|看看|显示|查找|查询|筛选|给我|所有|全部|有哪些|有多少|有几条|多少条|几条|哪个|是啥|是什么|多少|最多|各类|类别|哪种|优先复核|最紧急|最急|哪条|先看|点位|街区|告警|报警|提醒|线索|记录|预警|提示|事件|(?:排除|去掉|不要|不含|不看|除去|除了|非|不是|别看)(?=\s)|[的在有吗呢了吧和或与且、,。.?!，；]/g,' ').trim().split(/\s+/).filter(Boolean);
  if (needles.length) {
    labels.push('关键词 '+needles.join('、'));
    tests.push(a=>{
      const hay=[eventNo(a.id),a.id,a.pointId,a.pointName,a.categoryName,a.categoryCode,a.summary,a.cueMetrics?.regionLabel].join(' ').toLowerCase();
      return needles.every(n=>hay.includes(n));
    });
  }
  return {labels,match:a=>tests.every(t=>t(a)),collapse,fp,request:input};
}

export function selectBoard(rows, query, groups, scores) {
  const hits=rows.filter(query.match);
  const byGroup=new Map();
  for (const a of hits) {
    const group=query.collapse && groups.get(a.id);
    const key=group?.groupId || a.id;
    if (!byGroup.has(key) || group?.primaryId===a.id) byGroup.set(key,a);
  }
  const shown=[...byGroup.values()];
  const top=query.fp ? null : shown.filter(a=>a.status==='pending' && scores.has(a.id)).sort((a,b)=>scores.get(b.id).priority_score-scores.get(a.id).priority_score)[0];
  const total=query.collapse ? `命中 ${hits.length} 条，合看 ${shown.length} 条，保留原记录` : `命中 ${hits.length} 条`;
  const notes=[...query.labels,total];
  if (query.fp) {
    const closed=hits.filter(a=>['false_positive','resolved'].includes(a.status));
    const mistakes=closed.filter(a=>a.status==='false_positive');
    const count=new Map();
    for(const a of mistakes) count.set(a.categoryName,(count.get(a.categoryName)||0)+1);
    const max=Math.max(0,...count.values());
    const names=[...count.keys()].filter(k=>count.get(k)===max);
    notes.push(closed.length ? `已归档 ${closed.length} 条中误报 ${mistakes.length} 条` : '暂无归档可作比较');
    if (closed.length && /误报(?:率|占比)/.test(query.request)) notes.push(`占归档的 ${+(mistakes.length*100/closed.length).toFixed(1)}%`);
    if (max) notes.push(`${names.join('、')}${names.length>1?'各':''} ${max} 条误报`);
  }
  if (top) notes.push(`优先核对 ${top.pointName}的${top.categoryName}`);
  return {shown,top,summary:query.problem || notes.join('，')+'。'};
}
