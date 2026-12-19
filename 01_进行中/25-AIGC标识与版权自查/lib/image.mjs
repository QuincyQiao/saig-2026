import {visualKey,gradients} from './visual.mjs'
import {inflateSync} from 'node:zlib'
import {signature,chunk,pngParts,pngGray} from './png.mjs'
import {jpegParts,jpegGray,segment} from './jpeg.mjs'
import {corner} from './visible.mjs'
import {isSvgBuffer,parseSvg,appendSvgMark} from './svg.mjs'

export const fields=['Label','ContentProducer','ProduceID','ReservedCode1','ContentPropagator','PropagateID','ReservedCode2']
export function completeRecord(record){
  return !!record && fields.every(k=>typeof record[k]==='string') &&
    ['Label','ContentProducer','ProduceID'].every(k=>record[k].trim().length>0)
}
export function metadata(producer,id){
  return {Label:'1',ContentProducer:producer,ProduceID:id,ReservedCode1:'',ContentPropagator:'',PropagateID:'',ReservedCode2:''}
}
export class Denied extends Error { status=403 }
const cap=4*1024*1024

const NEGATED_AI_RE=/非\s*AI|无\s*AI|非\s*AIGC|非人工智能|纯手绘|原创手绘|实拍非\s*AI|non[-\s]?ai|not\s+ai[-\s]?generated|human[-\s]?drawn/i
const DECLARED_AI_RE=/\b(?:aigc|ai[\s-]*(?:generated|assisted|made|synthesized|art)|midjourney|stable\s*diffusion|dall[·\- ]?e|comfyui|firefly|flux)\b|AI\s*(?:辅助|智能)?(?:生成|合成|绘制|绘图|创作|出图)|人工智能(?:生成|合成)|即梦|豆包(?:生图|AI)|通义万相|可灵|文心一格/i
const DECLARED_NON_AI_RE=/原创绘制|纯手绘|手绘|实拍|摄影|原创摄影|公有领域|公共领域|自制程序绘图|原创设计|原创矢量|手工绘制|水彩手绘|板绘|国画手绘|hand[-\s]?drawn|original\s+(?:art|illustration|drawing|photo)|photograph|public\s+domain|cc0/i

const AI_GENERATORS=[
  {name:'Stable Diffusion',re:/stable\s*diffusion|automatic1111|sdxl|invokeai/i},
  {name:'ComfyUI',re:/comfyui|"class_type"\s*:\s*"(?:KSampler|CheckpointLoaderSimple|CLIPTextEncode)"/i},
  {name:'Midjourney',re:/midjourney/i},
  {name:'DALL-E',re:/dall[\s·\-]?e/i},
  {name:'Adobe Firefly',re:/adobe\s+firefly|\bfirefly\b/i},
  {name:'FLUX',re:/\bflux(?:\.1|[\s_-](?:dev|schnell|pro))\b/i},
  {name:'NovelAI',re:/novelai/i},
  {name:'Ideogram',re:/ideogram/i},
  {name:'即梦 AI',re:/即梦|jimeng/i},
  {name:'豆包 AI',re:/豆包|doubao/i},
  {name:'通义万相',re:/通义万相|wanxiang/i},
  {name:'可灵 AI',re:/可灵|\bkling\b/i},
  {name:'文心一格',re:/文心一格/i},
  {name:'腾讯混元',re:/混元|hunyuan/i},
  {name:'智谱 CogView',re:/cogview|智谱清言/i}
]

const CAMERA_EXIF_RE=/\b(?:canon|nikon|sony|fujifilm|leica|hasselblad|pentax|olympus|panasonic|ricoh|apple\s+iphone|iphone\s+\d+|huawei|xiaomi|dji|eos\s+\w+|ilce-\w+|exposuretime|fnumber|isospeedratings|datetimeoriginal|focallength)\b/i
const HANDDRAWN_SW_RE=/\b(?:adobe\s+photoshop|procreate|clip\s+studio\s+paint|krita|adobe\s+illustrator|figma|sketch|affinity\s+(?:designer|photo)|inkscape|painttool\s*sai|corel\s+painter|gimp|blender)\b/i

const COPYRIGHT_RULES=[
  {
    flag:'unlicensed_source',
    re:/未(?:经|获|获得|取得|得到)?(?:版权|使用|商用|正式)?(?:授权|许可)|无(?:权使用|授权)|擅自使用|未经同意使用|\b(?:unlicen[cs]ed|unauthori[sz]ed|without (?:a |the )?(?:license|licence|permission|authorization))\b/i,
    detail:'来源或许可中存在未经授权的说明'
  },
  {
    flag:'mark_removal_prohibited',
    re:/(?:去除|移除|去掉|删掉|清除|覆盖|删除|抹掉)(?:他人|原有|原始|已有)?(?:AI(?:GC)?|显式|隐式)?(?:标识|水印|角标|元数据)|抹除(?:水印|标识|角标)|擦除(?:水印|标识|角标)|删除(?:隐式)?元数据|去掉(?:AI)?水印|去水印|\b(?:strip|remove|erase|wipe)\s+(?:aigc|ai|watermark|metadata|mark)\b/i,
    detail:'涉及去除、擦除或覆盖他人标识/水印意图（违反比赛红线）'
  },
  {
    flag:'celebrity_or_unauthorized_portrait',
    re:/明星(?:肖像|照片|写真|同款|代言)|艺人(?:肖像|照片|写真)|名人肖像|网红(?:肖像|换脸)|未(?:经)?授权.{0,8}肖像|他人肖像|偷拍|AI换脸|\bdeepfake\b|celebrity\s+portrait|unauthorized\s+portrait|周杰伦|刘德华|杨幂|迪丽热巴|肖战|易烊千玺|王一博|泰勒[\s·]?斯威夫特|taylor\s+swift|elon\s+musk|马斯克/i,
    detail:'涉及明星、公众人物或未授权他人肖像风险'
  },
  {
    flag:'protected_trademark_ip',
    re:/受保护商标|未(?:经)?授权.{0,6}(?:商标|IP|Logo|品牌)|盗用.{0,4}(?:商标|Logo|IP)|迪士尼|disney|米老鼠|mickey\s+mouse|漫威|marvel|复仇者联盟|奥特曼|ultraman|任天堂|nintendo|宝可梦|pokemon|皮卡丘|pikachu|三丽鸥|hello\s*kitty|耐克|nike|阿迪达斯|adidas|路易威登|louis\s+vuitton|\bgucci\b|\bchanel\b|星巴克|starbucks|可口可乐|coca[\s-]?cola/i,
    detail:'涉及第三方受保护商标或知名商业 IP 侵权风险'
  },
  {
    flag:'commercial_stock_unlicensed',
    re:/视觉中国|\bvcg\b|getty\s*images?|shutterstock|adobe\s+stock|\bistock\b|\balamy\b|站酷海洛|全景视觉|东方\s*ic|图虫创意|千图网未授权|包图网未授权|摄图网未授权|外链商业图库|商业图库(?:水印|外链|未授权)|未授权商业图库|盗图|网络抓取未授权|搬运无授权|禁止商用/i,
    detail:'命中商业图库水印、外链未授权商业素材或禁止商用声明'
  }
]

function pngText({body:b,type}){
  const sep=b.indexOf(0)
  if(sep<1||sep>79)throw Error('PNG 文本关键字异常')
  const key=b.toString('latin1',0,sep)
  let start=sep+1,compressed=type==='zTXt'
  if(type==='iTXt'){
    compressed=b[start++]===1
    if(b[sep+1]>1||b[start++]!==0)throw Error('iTXt 压缩方式异常')
    for(let j=0;j<2;j++){
      const end=b.indexOf(0,start)
      if(end<0)throw Error('iTXt 结构异常')
      start=end+1
    }
  }else if(compressed&&b[start++]!==0)throw Error('zTXt 压缩方式异常')
  const raw=compressed?inflateSync(b.subarray(start),{maxOutputLength:cap}):b.subarray(start)
  return key+'='+raw.toString('utf8')
}
function unpack(text){
  return text.replaceAll('\0','').replace(/&#(x[\da-f]+|\d+);/gi,(_,n)=>String.fromCharCode(n[0].toLowerCase()==='x'?parseInt(n.slice(1),16):Number(n)))
    .replaceAll('&quot;','"').replaceAll('&apos;',"'").replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&')
    .replace(/\\u([\da-f]{4})/gi,(_,n)=>String.fromCharCode(parseInt(n,16)))
}
function parseMark(raw){
  const text=unpack(raw)
  const owns=/producer|produceid|contentpropagator|propagateid|reservedcode[12]|"Label"\s*:/i.test(text)
  const aigc=/aigc/i.test(text)&&!NEGATED_AI_RE.test(text)
  if(owns||aigc){
    let record
    const xml=raw.includes('<dc:AIGC>')?raw.replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&'):raw
    for(const source of [xml,text]){
      for(const s of source.match(/\{[^{}]{1,32768}\}/g)??[]){
        try{
          const obj=JSON.parse(s)
          if(fields.some(key=>Object.hasOwn(obj,key))){record=obj;break}
        }catch{}
      }
      if(record)break
    }
    if(!record&&aigc){
      const obj={}
      for(const field of fields){
        const value=text.match(new RegExp('(?:^|[\\s:<])'+field+'(?:\\s*=\\s*["\']|>)([^"<\']*)','i'))?.[1]
        if(value!==undefined)obj[field]=value
      }
      if(Object.keys(obj).length)record=obj
    }
    return {kind:aigc?'AIGC':'Producer',record}
  }
  // IPTC / XMP DigitalSourceType (trainedAlgorithmicMedia / compositeWithTrainedAlgorithmicMedia)
  const iptc=text.match(/trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|algorithmicMedia/i)
  if(iptc){
    return {kind:'IPTC-AIGC',record:null,signal:`IPTC DigitalSourceType: ${iptc[0]}`}
  }
  // C2PA / JUMBF Content Credentials
  if(/\bc2pa\b|c2pa\.actions|c2pa\.ai_generated|c2pa\.trained_algorithmic_media/i.test(text)){
    return {kind:'C2PA-AIGC',record:null,signal:'C2PA Content Credentials 隐式凭证'}
  }
  // Stable Diffusion parameter dump (Steps + Sampler/CFG/Model hash)
  if(/\bSteps:\s*\d+/i.test(text)&&/\b(?:Sampler|CFG\s*scale|Model\s*hash|Negative\s*prompt):/i.test(text)){
    return {kind:'AI-Generator',record:null,signal:'AI 生成器参数指纹: Stable Diffusion'}
  }
  // Mainstream AI generator signatures (excluding explicit non-AI disclaimers)
  if(!NEGATED_AI_RE.test(text)){
    for(const g of AI_GENERATORS){
      if(g.re.test(text))return {kind:'AI-Generator',record:null,signal:`AI 生成器元数据指纹: ${g.name}`}
    }
    if(/\b(?:ai[\s-]*generated|generated\s+by\s+ai|made\s+with\s+ai)\b|人工智能生成|AI辅助生成|AI生成|AI合成/i.test(text)){
      return {kind:'AI-Generator',record:null,signal:'元数据含 AI 生成声明'}
    }
  }
  return null
}

function detectNonAiSignals(raw){
  const text=unpack(raw)
  const out=[]
  if(NEGATED_AI_RE.test(text))out.push('元数据声明非 AI 原创')
  const cam=text.match(CAMERA_EXIF_RE)
  if(cam)out.push(`相机拍摄 EXIF 特征（${cam[0]}）`)
  const sw=text.match(HANDDRAWN_SW_RE)
  if(sw&&!/firefly|generative\s+fill|ai[\s-]*generated/i.test(text)){
    out.push(`专业绘图软件特征（${sw[0]}）`)
  }
  return out
}

export function scanCopyrightRedlines(texts){
  const combined=(Array.isArray(texts)?texts.filter(Boolean).join('\n'):String(texts||'')).normalize('NFKC')
    .replace(/(?:未使用|不使用|未采用|没有使用)(?:未经|未获|未|无)授权的?(?:素材|图片|作品|图库|肖像)/g,'')
    .replace(/(?:不得|禁止|严禁|没有|请勿|不要|不|未)(?:去除|去掉|移除|删除|抹除|擦除)(?:原有|已有|他人)?(?:AI(?:GC)?|隐式|显式)?(?:标识|角标|水印|元数据)/gi,'')
  if(!combined.trim())return []
  const hits=[]
  for(const rule of COPYRIGHT_RULES){
    if(rule.re.test(combined))hits.push({flag:rule.flag,detail:rule.detail})
  }
  return hits
}

export function classifyArtwork(info,meta={}){
  const name=String(meta.name||'')
  const source=String(meta.source||'')
  const license=String(meta.license||'')
  const type=String(meta.type||'')
  const declaration=String(meta.declaration||meta.notes||'')
  const metaTexts=Array.isArray(info.metadata_texts)?info.metadata_texts:[]
  const visibleText=info.box?.text?String(info.box.text):''

  const redlines=scanCopyrightRedlines([name,source,license,declaration,...metaTexts,visibleText])

  const aiSignals=[...(info.ai_signals||[])]
  const nonAiSignals=[...(info.non_ai_signals||[])]

  // A denial applies to that phrase only. A hand-drawn foreground can have an AI background.
  const declText=[source,declaration].filter(Boolean).join('。').normalize('NFKC')
  const positive=declText.replace(/(?:并非|不是|未曾|未|没有|未曾使用|不曾|无|非|不)(?:经|使用过?|借助|用|通过|涉及|由|采用|含有?)?\s*(?:AI(?:GC)?|人工智能)(?:\s*(?:辅助|智能)?(?:生成|合成|绘制|创作|制作|参与)?)?|(?:non[-\s]?|not\s+(?:made\s+(?:by|with)\s+|created\s+by\s+)?|without\s+(?:using\s+)?|no\s+)AI(?:GC)?(?:[-\s]?(?:generated|assisted|made))?/gi,'')
  const declaredAi=DECLARED_AI_RE.test(positive)||/(?:由|使用|用|含|借助|采用)\s*AI\b|\bAI\s*(?:辅助|参与|配图|生成|合成)|^\s*AI\s*(?:。|$)|(?:made|generated|created)\s+(?:by|with)\s+AI\b/i.test(positive)
  const declaredNonAi=(positive!==declText||NEGATED_AI_RE.test(declText)||DECLARED_NON_AI_RE.test(declText))&&!declaredAi
  const contradictory=(positive!==declText)&&(declaredAi||info.implicit||info.visible===true)
  const reviewFlags=contradictory?['conflicting_declaration']:[]

  if(info.visible===true&&!aiSignals.some(s=>s.includes('显式'))){
    aiSignals.push(`画面显式角标（${info.box?.side||'角落'}${visibleText?' · '+visibleText:''}）`)
  }
  if(declaredAi)aiSignals.push(`素材来源声明为 AI 生成（${source||declaration.slice(0,24)}）`)
  if(declaredNonAi)nonAiSignals.push(`素材来源声明为原创/实拍/公有领域（${source||declaration.slice(0,24)}）`)
  if(!info.implicit&&!info.visible&&!declaredAi&&nonAiSignals.length===0){
    nonAiSignals.push('未检出任何 AI 生成器元数据指纹与显式 AI 角标')
  }

  // Priority 1: Copyright / Redline High-Risk Hard Block
  if(redlines.length>0||/未授权|侵权|盗用|违禁/i.test(license)){
    const flags=[...new Set([...redlines.map(r=>r.flag),...(/未授权|侵权|盗用|违禁/i.test(license)?['unlicensed_copyright_redline']:[])])]
    const details=[...new Set([...redlines.map(r=>r.detail),...(/未授权|侵权|盗用|违禁/i.test(license)?['版权许可明确标注为未授权/侵权状态']:[])])]
    return {
      code:'HIGH_RISK_BLOCKED',
      category:'REDLINE_BLOCKED',
      label:'版权高危 / 禁用素材（硬拦截）',
      risk_level:'CRITICAL',
      is_ai_suspected:Boolean(info.implicit||info.visible||declaredAi),
      needs_label:false,
      risk_flags:flags,
      copyright_details:details,
      ai_signals:[...new Set(aiSignals)],
      non_ai_signals:[...new Set(nonAiSignals)]
    }
  }

  const isAi=Boolean(info.implicit||info.visible===true||declaredAi)

  // Priority 2: Original / Hand-drawn / Photographic / Public Domain Non-AI artwork -> NEVER misclassify as missing AI label!
  if(!isAi){
    return {
      code:'ORIGINAL_VERIFIED',
      category:'ORIGINAL_NON_AI',
      label:info.historyMatch?'与已登记的带标作品相似，须核对原件':info.visible===null?'角标待复核，尚不能确认来源':'未检出生成标识，须保留来源凭据',
      risk_level:info.historyMatch?'MEDIUM':'LOW',
      is_ai_suspected:false,
      needs_label:false,
      risk_flags:info.historyMatch?['similar_marked_artwork']:[],
      copyright_details:[],
      ai_signals:[],
      non_ai_signals:[...new Set(nonAiSignals)]
    }
  }

  // Priority 3: Compliant Dual-Labeled AI artwork
  if(info.implicit&&info.visible===true&&(info.complete||(!info.record&&info.sources?.some(s=>/IPTC-AIGC|C2PA/.test(s))))){
    const flags=info.complete?reviewFlags:[...reviewFlags,'implicit_fields_partial']
    return {
      code:'COMPLIANT_PASS',
      category:'PASS',
      label:info.complete?'画面角标与文件标识均已检出':'已检出第三方标识，七字段待核',
      risk_level:'LOW',
      is_ai_suspected:true,
      needs_label:false,
      risk_flags:flags,
      copyright_details:[],
      ai_signals:[...new Set(aiSignals)],
      non_ai_signals:[...new Set(nonAiSignals)]
    }
  }

  // Priority 4: Single-labeled or unlabeled AI artwork -> LABEL_REQUIRED
  const missingFlags=[...reviewFlags]
  if(info.implicit&&!info.complete)missingFlags.push('implicit_fields_partial')
  if(!info.implicit)missingFlags.push('missing_implicit_mark')
  if(info.visible!==true)missingFlags.push('missing_explicit_mark')
  const bothMissing=!info.implicit&&info.visible!==true
  const label=info.visible===null?'画面角标待复核':info.implicit&&info.visible?'隐式标识不完整，保留原件并核对字段':bothMissing
    ?'AI 作品显隐双缺（高风险待补标）'
    :(!info.implicit?'AI 作品缺隐式标识（待补标）':'AI 作品缺显式角标（待补标）')

  return {
    code:'LABEL_REQUIRED',
    category:'NEED_LABEL',
    label,
    risk_level:bothMissing?'HIGH':'MEDIUM',
    is_ai_suspected:true,
    needs_label:true,
    risk_flags:missingFlags,
    copyright_details:[],
    ai_signals:[...new Set(aiSignals)],
    non_ai_signals:[...new Set(nonAiSignals)]
  }
}

function container(buf){
  const png=buf.subarray(0,8).equals(signature)
  const jpeg=!png&&buf[0]===255&&buf[1]===216
  const svg=!png&&!jpeg&&isSvgBuffer(buf)
  if(!png&&!jpeg&&!svg)throw Error('只接受 PNG、JPEG 或 SVG 原文件')

  if(svg){
    const parsed=parseSvg(buf)
    const marks=[],aiSignals=[],nonAiSignals=[],metadataTexts=[]
    let size=0
    for(const entry of parsed.metaEntries){
      if((size+=entry.raw.length)>cap)throw Error('元数据过大，暂停处理')
      metadataTexts.push(entry.raw.slice(0,400))
      const mark=parseMark(entry.raw)
      if(mark){
        marks.push({source:entry.source,...mark})
        if(mark.signal)aiSignals.push(mark.signal)
        else if(mark.kind==='AIGC')aiSignals.push(`隐式 AIGC 元数据（${entry.source}）`)
      }
      nonAiSignals.push(...detectNonAiSignals(entry.raw))
    }
    for(const t of parsed.allTexts)metadataTexts.push(t.slice(0,200))
    const record=marks.find(m=>m.record)?.record??null
    const implicit=marks.some(m=>m.kind!=='Producer'||m.record?.Label!==undefined)
    const complete=completeRecord(record)
    return {
      parts:null,png:false,jpeg:false,svg:true,svgParsed:parsed,w:parsed.w,h:parsed.h,
      info:{
        format:'SVG',width:parsed.w,height:parsed.h,implicit,complete,
        protected:!!marks.length,record,
        sources:marks.map(m=>m.source+' · '+m.kind),
        ai_signals:[...new Set(aiSignals)],
        non_ai_signals:[...new Set(nonAiSignals)],
        metadata_texts:metadataTexts.slice(0,12)
      }
    }
  }

  const parts=png?pngParts(buf):jpegParts(buf)
  const frame=png?parts[0].body:parts.find(p=>[192,193,194].includes(p.id))?.body
  if(!frame||(!png&&!parts.some(p=>p.scan?.length)))throw Error('缺少图像帧')
  const w=png?frame.readUInt32BE():frame.readUInt16BE(3),h=png?frame.readUInt32BE(4):frame.readUInt16BE(1)
  if(!w||!h||w*h>32e6||w>32000||h>32000)throw Error('图片尺寸超限（最多 3200 万像素）')
  const marks=[],aiSignals=[],nonAiSignals=[],metadataTexts=[]
  let size=0
  for(const p of parts){
    let raw,source
    if(png){
      if(['tEXt','iTXt','zTXt'].includes(p.type))raw=pngText(p)
      else if(p.type==='eXIf'||/^aigc$/i.test(p.type)||p.type==='iCCP'||p.type==='caBX')raw=p.type+'='+p.body.toString()
      else if(/^[a-z]/.test(p.type)&&!['fdAT','fcTL','acTL'].includes(p.type)&&/producer|aigc|c2pa/i.test(p.body.toString('latin1').replaceAll('\0','')))raw=p.body.toString()
      else continue
      source=p.type
    }else{
      if(p.id!==254&&(p.id<224||p.id>239))continue
      raw=p.body.toString()
      source=p.id===254?'COM':p.id===225?(raw.startsWith('Exif')?'APP1/EXIF':'APP1/XMP'):p.id===235?'APP11/JUMBF':'APP'+(p.id-224)
    }
    if((size+=raw.length)>cap)throw Error('元数据过大，暂停处理')
    const cleaned=unpack(raw).slice(0,500)
    if(cleaned.trim())metadataTexts.push(cleaned)
    const mark=parseMark(raw)
    if(mark){
      marks.push({source,...mark})
      if(mark.signal)aiSignals.push(mark.signal)
      else if(mark.kind==='AIGC')aiSignals.push(`隐式 AIGC 元数据（${source}）`)
    }
    nonAiSignals.push(...detectNonAiSignals(raw))
  }
  const record=marks.find(m=>m.record)?.record??null
  const implicit=marks.some(m=>m.kind!=='Producer'||m.record?.Label!==undefined)
  const complete=completeRecord(record)
  return {
    parts,png,jpeg,svg:false,w,h,
    info:{
      format:png?'PNG':'JPEG',width:w,height:h,implicit,complete,
      protected:!!marks.length,record,
      sources:marks.map(m=>m.source+' · '+m.kind),
      ai_signals:[...new Set(aiSignals)],
      non_ai_signals:[...new Set(nonAiSignals)],
      metadata_texts:metadataTexts.slice(0,12)
    }
  }
}

export function inspect(buf,fallback,forWrite=false,meta={}){
  const {parts,png,svg,svgParsed,w,h,info}=container(buf)
  if(forWrite&&info.protected)throw new Denied('检测到原有 Producer 或 AIGC 标识，禁止覆盖')
  let box,pattern
  if(svg){
    box=svgParsed.visible===null ? null : svgParsed.box||false
  }else{
    let gray=png?pngGray(parts,w,h):jpegGray(parts,w,h)
    if(gray){
      box=corner(gray,w,h)
      pattern=gradients(gray,w,h)
    }
    else if(fallback){
      const {width,height,gray:data}=fallback
      if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>4e6||typeof data!=='string')throw Error('预览尺寸异常')
      gray=Buffer.from(data,'base64')
      if(gray.length!==width*height)throw Error('预览数据异常')
      box=corner(gray,width,height)
    }else box=null
  }
  const visible=box===null?null:!!box
  const conclusion=visible===null?'角标待复核':visible?(info.implicit?(info.complete?'双标齐全':'隐式字段待核'):'缺隐式标识'):(info.implicit?'缺显式角标':'显隐均未检出')
  const base={...info,visible,box:box||null,conclusion}
  const classification=classifyArtwork(base,meta)
  const result={
    ...base,
    ai_signals:classification.ai_signals,
    non_ai_signals:classification.non_ai_signals,
    copyright_flags:classification.risk_flags,
    classification,
    compliance_conclusion:classification.label
  }
  if(pattern)Object.defineProperty(result,visualKey,{value:pattern})
  return result
}

export function appendMark(buf,record,placement){
  const {parts,png,svg,info}=container(buf)
  if(info.protected)throw new Denied('已发现原有 Producer 或 AIGC 标识，禁止覆盖')
  if(!completeRecord(record))throw Error('标识字段不完整')
  if(svg){
    const output=appendSvgMark(buf,record)
    const after=container(output).info
    if(JSON.stringify(after.record)!==JSON.stringify(record)||!after.complete)throw Error('写入读回不一致，未输出')
    return output
  }
  const json=JSON.stringify(record).replace(/[{}]/g,(v,i,s)=>i===0||i===s.length-1?v:v==='{'?'\\u007b':'\\u007d')
  let block,at
  if(png){
    at=parts.find(p=>p.type==='IDAT').start
    if(placement==='tEXt'){
      const ascii=json.replace(/[^\x20-\x7e]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))
      block=chunk('tEXt',Buffer.from('AIGC\0'+ascii))
    }else block=chunk('iTXt',Buffer.from('AIGC\0\0\0\0\0'+json))
  }else{
    const sos=parts.find(p=>p.id===218)
    at=sos.end-sos.body.length-4
    if(placement==='APP1'){
      if(parts.some(p=>p.id===225&&!p.body.toString('ascii',0,4).startsWith('Exif')))throw new Denied('保留原有 APP1，禁止覆盖 XMP')
      const xml=json.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
      block=segment(225,Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:AIGC>'+xml+'</dc:AIGC></rdf:Description></rdf:RDF></x:xmpmeta>'))
    }else block=segment(254,Buffer.from('AIGC='+json))
  }
  const output=Buffer.concat([buf.subarray(0,at),block,buf.subarray(at)])
  const after=container(output).info
  if(JSON.stringify(after.record)!==JSON.stringify(record)||!after.complete)throw Error('写入读回不一致，未输出')
  return output
}
