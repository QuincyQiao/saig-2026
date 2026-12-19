// 发单表单和服务端使用同一个读数方法。只给出原话中的数字，不覆盖手填值。
export function count(v) {
  if (/^\d+$/.test(v)) return Number(v);
  const digit=c=>'零一二三四五六七八九'.indexOf(c?.replace('两','二').replace('〇','零'));
  if (!v || !/^(?:[一二两三四五六七八九]?十)?[零〇一二两三四五六七八九]?$/.test(v)) return NaN;
  if (v.includes('十')) {
    const [t,u]=v.split('十');
    return (t?digit(t):1)*10+(u?digit(u):0);
  }
  return digit(v);
}
export const clock=/^(?:[01]?\d|2[0-3]):[0-5]\d$/;
const timePhrase=/(凌晨|清晨|早上|上午|中午|下午|晚上|今晚|傍晚)?([0-9零〇一二三四五六七八九十两]{1,3})(?::(\d{1,2})|[点时](?!点|钟头|间|候)(半|一刻|三刻|[0-9]{1,2}分?|[零〇一二三四五六七八九十两]{1,3}分)?)分?/;
function readTime(text) {
  const m=timePhrase.exec(text);
  if(!m)return null;
  let h=count(m[2]);
  if((['下午','晚上','今晚','傍晚'].includes(m[1])&&h<12)||(m[1]==='中午'&&h<=3))h+=12;
  if(m[1]==='凌晨'&&h===12)h=0;
  const value=m[3]||m[4]||'0';
  const min=({半:30,一刻:15,三刻:45})[value]??count(value.replace(/分$/,''));
  return String(h).padStart(2,'0')+':'+String(min).padStart(2,'0');
}
export function readTerms(text){
  const t=String(text||'').normalize('NFKC').replace(/\s/g,'');
  const deadline=readTime(t);
  const remaining=t.replace(timePhrase,' ');
  const values=[...remaining.matchAll(/(-?[0-9一二三四五六七八九十百两零]+)(?:个)?(?:虚拟)?(?:积分|分(?!钟|之))/g)].map(m=>count(m[1]));
  const cap=remaining.match(/(?:最高|至多|最多|上限|预算|不超|封顶)(?:愿付|给|支付|为|过)?[:是]?([0-9一二三四五六七八九十百两零]+)/);
  if(cap)values.push(count(cap[1]));
  const fixed=remaining.match(/(?:一口价|固定(?:愿付|给|价|出|支付)?)(?:为)?[:是]?([0-9一二三四五六七八九十百两零]+)/);
  if(fixed&&!values.includes(count(fixed[1])))values.push(count(fixed[1]));
  const mode=fixed||/(?:不(?:必|用|要|再|接受)?议价|不还价|一口价(?:[，。！、,]|$))/.test(t)?'fixed'
    :cap||/以内|封顶|最多|最高|预算/.test(t)?'max':null;
  return {deadline,mode,values,budget:values.at(-1),tomorrow:/明天|明早|明晚|次日/.test(t),today:/今天|今晚|今早|今日/.test(t)};
}
export function plannedDay(t,tomorrow=false,at=Date.now()){
  if(!clock.test(t))return '';
  const current=new Date(at+8*3600000).toISOString();
  return new Date(at+8*3600000+(tomorrow||t.padStart(5,'0')<=current.slice(11,16)?86400000:0)).toISOString().slice(0,10);
}

// 前后端共用公共点名称。手写的楼栋只用于匹配，不能通过公共点委托向外披露。
export const meetingPlaces=['校园公共区','图书馆门口','食堂门口','驿站门口','体育馆门口','校门口','操场','教学楼大厅','活动中心','服务中心','广场',
  ...Array.from('桂梅竹桃樱枫兰松',g=>g+'园公共区')];
export function handoffIn(text){
  const t=String(text??'').normalize('NFKC').replace(/\s/g,'');
  const garden=t.match(/([桂梅竹桃樱枫兰松]园)(?:([0-9一二三四五六七八九十两]{1,2})号?[栋楼])?/);
  const spots=Array.from(t.matchAll(/(?:图书馆|体育馆|校门|食堂|操场|驿站|教学楼|服务中心|活动中心|校医院|广场|校园)(?:东门|西门|北门|南门|门口|大厅|前台|公共区|口)?/g));
  const spot=spots.at(-1);
  const afterGarden=garden && spot && spot.index>garden.index && /(?:到|往|在|送去|交到|还去|放到)$/.test(t.slice(0,spot.index));
  // “从驿站取件”说的是出发点。保留表单选好的交接点，避免把取件地当成收件地。
  const pickup=spot&&/从$/.test(t.slice(0,spot.index))&&/^(?:帮我)?(?:带|取|拿|买|领)/.test(t.slice(spot.index+spot[0].length));
  const place=garden&&!afterGarden?garden[1]+'公共区':pickup?undefined:spot?.[0];
  const sensitive=Boolean(garden?.[2])||/(?:宿舍|寝室|住处|楼下|楼栋|房间|门牌|定位|实时位置|我住|[0-9一二三四五六七八九十两]+号?[栋幢])/.test(t);
  return {place,sensitive};
}
