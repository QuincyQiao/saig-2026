export const cameras=['东门广场','地铁口','沿江步道','社区南门']
export const cameraId=i=>'CAM-0'+(i+1)
export const notice='辅助线索提示 · 待人工复核'
export const refusal='拒绝身份查询。仅支持时间、点位、人数、穿着和随身物品，请移除姓名、证件号码或其他身份信息。'
export const examples=[
 '下午 3 点后穿红外套、背黑色双肩包的人',
 '14:00-16:00 沿江步道 蓝外套打黑伞',
 '清晨 地铁口 穿黄色T恤蓝裤子的单人',
 '中午 拖红色拉杆箱 穿红色短袖',
 '傍晚 社区南门 白色长裙撑白色雨伞',
 '晚上 东门广场 蓝外套骑白色电动车',
 '早上 2号摄像头 两人同行 其中一人穿白外套背红包',
 '上午 蓝色长裙 黄上衣',
 '16:00至17:00 绿色外套 黑裤子 蓝色行李箱',
 '凌晨 CAM-04 白外套 白色双肩包'
]
const periods={凌晨:['00:00','05:59'],清晨:['05:00','08:59'],早上:['05:00','10:59'],早晨:['05:00','09:59'],上午:['06:00','11:59'],中午:['11:00','13:59'],下午:['12:00','17:59'],傍晚:['17:00','19:59'],晚上:['18:00','23:59'],夜间:['18:00','05:59'],深夜:['22:00','03:59']}
const digits='零一二三四五六七八九'
const number=s=>/^\d+$/.test(s)?+s:s.includes('十')?(digits.indexOf(s.split('十')[0])||1)*10+digits.indexOf(s.split('十')[1]):digits.indexOf(s)
const pad=n=>String(n).padStart(2,'0')
export function validTime(s){return typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s)}
const deny=()=>{throw Error(refusal)}
export function parse(q=''){
  if(typeof q!=='string'||q.length>180)deny()
  let s=q.normalize('NFKC').toLowerCase().replace(/\s+/g,'').replaceAll('两','二')
  if(/实名|名字|名叫|身份证|姓名|身份|人脸|识别|比对|查人|叫做|手机号|证件|住址|车牌|追踪|[0-9]{5,}/.test(s))deny()
  const f={from:'',to:'',camera:'',items:[],count:0}
  s=s.replace(/(?:cam-?0?|摄像头0?|点位0?)([1-4一二三四])号?|(?:(?<!\d)0)?([1-4一二三四])号(?:摄像头|机位|点位|镜头|相机|摄像机)|东门广场|地铁口|沿江步道|社区南门/gi,(m,a,b)=>{
    f.camera=cameraId(a||b?number(a||b)-1:cameras.indexOf(m));return ''
  })
  const part=Object.keys(periods).join('|'),clock='([0-9]{1,2}|[零一二三四五六七八九十]{1,3})(?:点钟?|时|:)(半|[0-9]{1,2}分?|[零一二三四五六七八九十]{1,3}分)?'
  function time(period,a,b){
    let h=number(a),m=b==='半'?30:b?number(b.replace('分','')):0
    if(h<12&&['下午','傍晚','晚上','夜间','深夜'].includes(period))h+=12
    if(h===12&&period==='凌晨')h=0
    const str=pad(h)+':'+pad(m)
    if(!validTime(str))throw Error('请输入有效时间')
    return str
  }
  s=s.replace(new RegExp('('+part+')?'+clock+'(?:(?:-|~|—|至|到)('+part+')?'+clock+'|((?:以|之)?[前后]))?','g'),(_,p,h,m,p2,h2,m2,rel)=>{
    const t=time(p,h,m)
    if(h2){f.from=t;f.to=time(p2||p,h2,m2)}
    else if(rel?.endsWith('前'))f.to=t
    else if(rel)f.from=t
    else {f.from=t;f.to=m?t:t.slice(0,3)+'59'}
    return ''
  })
  s=s.replace(new RegExp(part,'g'),m=>{[f.from,f.to]=periods[m];return ''})
  f.description=s.replace(/^[,。 、]+|[,。 、]+$/g,'')
  s=s.replace(/其中一人|单人|独自|独行|单独|([1-9一二三四五六七八九])[个位]?人(?:一起|结伴|同行|并行|同框)?/g,(m,n)=>{
    if(m!=='其中一人')f.count=n?number(n):1
    return ''
  })
  s=s.replace(/(?:深|浅|藏|纯|大|天|亮|墨)?([红蓝黄白黑绿灰橙紫])色?(?:的)?(?:[款式])?(双肩背包|双肩包|背包|书包|包|拉杆箱|行李箱|旅行箱|电动车|电瓶车|电动自行车|雨伞|伞|长裙|裙子|连衣裙|牛仔裤|长裤|短裤|裤子|裤|外套|外衣|夹克|上衣|衣服|衣|短袖t恤|短袖|t恤衫?|卫衣|上装|下装)?|双肩背包|双肩包|背包|书包|拉杆箱|行李箱|旅行箱|电动车|电瓶车|电动自行车|雨伞|伞|长裙|裙子|连衣裙|外套|外衣|夹克|短袖|t恤|上衣|裤子/g,(m,color,type)=>{
    type=type||(!color?m:'上衣')
    const kind=type.endsWith('包')?'双肩包':type.endsWith('箱')?'拉杆箱':type.endsWith('车')?'电动车':type.endsWith('伞')?'雨伞':''
    if(kind)f.items.push({kind,color})
    else if(/裙|裤|下装/.test(type)){f.lower=color;f.bottom=type.includes('裙')?'长裙':type==='下装'?null:'裤子'}
    else {f.upper=color;f.garment=/外套|外衣|夹克/.test(type)?'外套':/短袖|t恤/.test(type)?'T恤':null}
    return ''
  })
  s=s.replace(/摄像头|点位|背着|拿着|穿着|推着|带着|提着|拉着|骑着|拖着|打着|携带|经过|请帮忙|请帮我|帮我|我要|我想|那个人|这个人|那位|这位|一下|找到|找出|寻找|查找|查询|检索|出现|抓拍图?|照片|图片|身穿|身上|上身|下身|行人|路人|人员|同行|结伴|一起|附近|今天|之间|从|[在有穿背带拿拖提拉推骑打撑的人和与、,。.?！!，找查看]/g,'')
  if(s)deny()
  return f
}
export function match(row,f){
  const {from,to,camera}=f
  if(camera&&row.camera!==camera||f.count&&row.people.length!==f.count)return false
  if(from&&to&&from>to?row.time<from&&row.time>to:(from&&row.time<from)||(to&&row.time>to))return false
  return row.people.some(p=>['upper','lower','bottom','garment'].every(k=>!f[k]||p[k]===f[k])&&
    f.items.every(i=>p.items.some(a=>a.kind===i.kind&&(!i.color||a.color===i.color))))
}
export function describe(p){
  return [p.upper+p.garment,p.lower+p.bottom,...p.items.map(a=>a.color+a.kind)].join(' · ')
}
