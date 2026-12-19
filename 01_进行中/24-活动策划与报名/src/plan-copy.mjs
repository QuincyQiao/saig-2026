// All historical interpretation stays with the cited archive. These
// sentences describe proposed activities, never unverified local history.
const ideas=[
 [/水彩|写生|绘画|素描|画展|速写|画坊|版画/,['写生','选一个转角，先画出屋顶的轮廓','用冷暖两色记下光线的变化','给自己的画写一行展签','画纸、铅笔和画夹']],
 [/黑胶|音乐|演奏|听歌|唱片|声景/,['聆听','带着一个问题听一段声音','交换各自听到的节奏和环境声','合写一张听觉地图','播放设备、已授权音源和便签']],
 [/读书|文学|诗歌|朗读|书店/,['共读','从一段获准朗读的文字开始','两人交换批注，找出不同的读法','选一句话写成书签','获授权的选段、书签纸和笔']],
 [/茶会|茶席|品茶|茶艺/,['茶会','从干茶的色泽和香气开始','记录不同冲泡方式带来的变化','交换一张品饮记录','茶具、饮水、隔热垫和记录纸']],
 [/亲子|儿童|孩子/,['亲子观察','大人和孩子各选一处街景细节','沿约定范围做一次结伴观察','把发现画成一张亲子地图','观察卡、彩笔和小组识别贴']],
 [/摄影|影像|胶片|拍照|相机|镜头/,['街景摄影','找一处光影交界，拍下街角的轮廓','在同一位置尝试远景和局部两种构图','挑选一张作品，写下取景时的发现','取景卡、反光贴和作品标签']],
 [/手作|非遗|工艺|集市|市集|剪纸|文创|拓印|漆扇|汉绣|泥塑|糖画|摆摊/,['手作','先看一遍材料和工具的使用示范','按小组轮换体验，完成一件小作品','为作品写下材料与制作步骤','样品、材料包、防护垫和收纳袋']],
 [/建筑|历史|研学|老街|旧址|会址|档案|博物|讲解|走读|漫步|钟声|里份|巷弄|导览|街区|街巷|街景|city\s*walk/i,['街区研读','选一处建筑细节，写下想追问的线索','对照有出处的展签和原文，区分记录与推测','把能核验的发现标在小组地图上','核验过的双语展签、原文摘录和空白地图']]
];
const fallback=['主题交流','每人带着一个与主题相关的问题入场','分组交换观察，记录不同的做法','把讨论结果写成一张交流卡','主题卡、便签纸和笔'];
const unique=parts=>[...new Set(parts.filter(Boolean))];
export function draftEdition({title,dateText,host,location,capacity,customNotes='',audience='',repeat=0,category}){
  const [kind,start,practice,share,tools]=(ideas.find(([re])=>re.test(title))||[])[1]||fallback;
  const groups=Math.ceil(capacity/8);
  const span=String(dateText).normalize('NFKC').match(/(\d{1,2}):(\d{2})\s*[-至—~–]\s*(\d{1,2}):(\d{2})/);
  const duration=span?(Number(span[3])-Number(span[1]))*60+Number(span[4])-Number(span[2]):0;
  const stagger=groups>2?`分 ${groups} 组，每组不超过 8 人，按组错峰入场`:groups===1?'由主持人带队，安排每人分享一次':`分 ${groups} 组交替体验，各组指定一位记录人`;
  const directions=[start,practice,share];
  const seed=Array.from([title,host,location,capacity,dateText,category,audience,customNotes].join('|')).reduce((h,c)=>(h*33+c.codePointAt(0))>>>0,0);
  const pick=(options,shift=0)=>options[(seed+shift+Math.abs(Math.trunc(Number(repeat)||0)))%options.length];
  const focus=pick(directions);
  const audienceText=String(audience||'').trim();
  const opening=pick([`来${location}，和我们一起${start}。`,`在${location}，我们将${practice}。`,`${focus}。这次，试试用自己的方式回应「${title}」。`]);
  const count=`限 ${capacity} 席`;
  const highlights=unique([...directions,stagger]);
  const privacy='报名信息仅用于本次活动签到与行前提醒。';
  const reminder=`「${title}」 · ${dateText}，请到${location}集合，出示本场电子票签到。本通知仅用于本次活动。`;
  const copywriting={
    xiaohongshu:{
      title:pick([`江岸｜${title}`,`${title} · 开放报名`,`${kind}之约｜${title}`],1),
      body:[opening,`${host} 邀你参加「${title}」。`,'',...directions.map((x,i)=>`0${i+1}　${x}`),'',dateText,location,
        `${count}，扫码报名。请保留电子票。`,privacy,'（本文案与配图由AI辅助生成）',`#江岸文化 #${kind}`].join('\n')
    },
    moments:{
      title:`${kind}邀请`,
      body:`${dateText}，我们在${location}见。\n这次的主题是「${title}」。${pick(directions,1)}，也欢迎带着自己的问题来。${count}，扫描海报二维码报名。\n${privacy}（图文由AI辅助生成）`
    },
    poster:{headline:title,subline:focus,callouts:directions},
    reminderTemplates:{before24h:`【${host} · 行前提示】${reminder}`,before2h:`【${host} · 出发提示】${reminder}`}
  };
  const parts=duration>=15?[Math.round(duration*.18),Math.round(duration*.6)]:duration>0?null:[10,45,15];
  if(parts?.length===2)parts.push(duration-parts[0]-parts[1]);
  const steps=[['集合与签到',`在${location}验票，核实人数和集合点。${start}。`,'接待负责人 1 人'],
    ['分组体验',`${stagger}。${practice}。`,`主持 1 人，各组联络员共 ${groups} 人`],
    ['展示与清场',`${share}。核对借用物品，清点人数后有序离场。`,'场务 1 人与各组联络员']];
  return {kind,highlights,copywriting,tools,audienceText,stagger,
    coreValue:`在${location}举办「${title}」。${focus}。${stagger}。${customNotes?'主办方要求为'+customNotes:''}`,
    routeAndRoles:steps.map(([name,flow,staff],i)=>({zone:name+(parts?' · '+(duration?'':'建议 ')+parts[i]+' 分钟':''),flow,staff}))};
}

// Accept editorial help only for prospective event copy. History, fees,
// accreditation, reservations and attendance are outside this task.
export function safeDraft(value){
  return !/(?:\/(?:Users|Volumes)\/|\b(?:gpt|qwen|deepseek|astra|codex|gemini|claude|doubao|[a-z]+(?:_[a-z]+)+|local-[a-z-]+-engine)\b|\d+\s*ms\b|(?:始建|建于|建成于|修建于|竣工|落成于|建造于|开埠于|由[^，。！？"\n]{1,18}(?:设计建造|出资兴建)|\b(?:founded|built|constructed|established|opened)\s+(?:in|by)\b|相传|据说|传说|曾是|创立于|生于|亲临|亲笔|御赐|指定合作|官方认证|国家级|全国首家|已签约|已获授权|已获批准|已确认出席|主办方提供食宿)|[0-9]{3,4}年(?:代|间|建|由|曾|改|创|落|设|开|兴|诞|重|迁)|\d+\s*(?:元\/人|元每人)|\d{11,}|<[^>]+>)/iu.test(value);
}


// Prepare only actions still possible at the time of drafting. Short lead times
// get a condensed checklist. The original plan stays on record after an event.
export function productionCalendar({title,location,capacity},edition,slot,now=Date.now()){
  const left=(slot?.start-now)/3600000, upcoming=left>0;
  const stage=(days,title)=>upcoming && left<days*24 ? title : 'T-'+days+' 天 · '+title;
  const late=upcoming&&left<2;
  const count=Math.ceil(capacity*1.15);
  const compact=upcoming&&left<24;
  return [
    {stage:stage(7,'核对场地'),focus:'负责人确认可执行条件',tasks:[
      '在「'+location+'」核实开放许可、可容纳人数、出入口和备选集合点。',
      '由主持人与场务确认「'+title+'」的流程、预算和人员。条件未落实时先调整排期。'
    ]},
    {stage:stage(5,'开放报名'),focus:'主办方确认公开信息',tasks:[
      '核对海报的日期、地点和 '+capacity+' 人限额，用手机扫码试读报名页。确认后再对外发布。',
      '只登记本场签到和提醒所需信息，满额即停止报名。'
    ]},
    {stage:stage(2,'清点物料'),focus:'物料负责人核对领用清单',tasks:[
      '核对'+edition.tools+'。个人用料按满额预留 15%，合计 '+count+' 份，公用设备逐件试用。',
      edition.stagger+'。为各组指定联络员，约定收队时间。'
    ]},
    {stage:stage(1,'行前核对'),focus:compact?'核对本场票内提醒':'提前一天检查票内提醒',tasks:[
      '确认电子票上的集合时间、位置和验票方式。仅向已同意本场用途的报名者显示。',
      late?'已临近开场，核查票内出发提示，避免重复提醒。':'开场前两小时检查出发提示。已核销的票无需再次提醒。'
    ]},
    {stage:'活动当天 · 现场执行',focus:late?'接待与场务并行就位':'开场前核对场地与签到设备',tasks:[
      '接待人检查扫码和手工输码，核对本场票据。组长只按实际到场人数分组。',
      edition.highlights[1]+'。拍照、录音或引用发言前须征得本人同意。结束时清点人员、物品并恢复场地。'
    ]},
    {stage:'活动后 · 复盘',focus:'负责人核实到场情况',tasks:[
      '按本场有效报名和实际核销计算到场率，未收到的反馈留空。',
      '只归档获准使用的作品和汇总数据。报名信息不得转给其他场次或用于营销。'
    ]}
  ];
}

