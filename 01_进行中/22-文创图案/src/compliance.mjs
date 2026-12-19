import {
  AIGC_LABEL,
  AIGC_REGULATION,
  HERITAGE_PRESETS, PRODUCT_SPECS, matchLandmarks, ALLOWED_SOURCE_TYPES
} from './presets.mjs';

const HERITAGE_DISRESPECT_PATTERNS = [
  { term: '恶搞', re: /恶搞|搞笑|戏说|恶趣味|涂鸦|篡改|扭曲|变形|拉伸|歪斜|夸张改造|乱改|拆掉|加盖|炸掉|恶作剧|颠倒|倒置|丑化|歪楼|parody|distort|鬼畜|戏谑|嘲讽|讽刺|滑稽化/i },
  { term: '丑化', re: /丑化|歪曲|污损|诋毁|侮辱|恶俗|低俗/i },
  { term: '破坏/拆毁', re: /爆破|炸毁|拆毁|坍塌|废墟化|烧毁|砸毁|摧毁/i },
  { term: '违背史实篡改', re: /篡改历史|伪造历史|历史篡改|违背史实|魔改|胡乱拼接|涂鸦恶搞|改成|改造为|改造成立|篡建|加装|变成|戏仿|歪掉|倒塌|塌陷|恶意改建|污蔑|歪扭|破坏原貌|篡换|拆除|炸毁|搞怪|滑稽|拉长|压扁/i },
  { term: '惊悚低俗化', re: /丧尸|僵尸|鬼屋|恐怖化|血腥|骷髅|地狱|色情|暴力/i }
];

const UNAUTHORIZED_SOURCE_PATTERNS = [
  {term:'外链素材', re: /(?:https?|ftp|data|file|javascript|blob):|\/\/|www\.|外链|网图|网络图片|外部素材|盗版|网络下载|图片链接|[a-z0-9-]+\.(?:com|org|net|cn|io|cc|xyz|top|co|site|ai|me|link|ru|tv|jpg|webp|png|svg)(?![a-z])/i},
  {term:'商标或第三方品牌', re:/品牌|商标|标识牌仿制|logo|联名|名牌|商用图库|未经授权|商用标志|代言|第三方|未授权|侵权|盗用|照搬|抄袭|brand|trademark/i},
  {term:'品牌名称', re:/李宁|安踏|爱马仕|劳力士|雀巢|海底捞|阿迪|宝马|奔驰|特斯拉|耐克|星巴克|麦当劳|肯德基|可口可[乐樂]|百事可乐|苹果公司|华为|小米|腾讯|喜茶|瑞幸|茅台|香奈[儿尔]|古驰|路易威登/i},
  {term:'品牌名称', re:/LV(?![a-z])|prada|hermes|louisvuitton|tencent|huawei|xiaomi|tesla|bmw|nike|adidas|starbucks|coca.?cola|pepsi|gucci|disney|chanel|apple|mcdonald|kfc|supreme|puma/i},
  { term: '明星/他人肖像', re: /明星|肖像|艺人|人脸|名人|真人|人像|头像|写真|周杰伦|刘德华|肖战|王一博|迪丽热巴|celebrity|portrait|名人肖像|网红头像|他人肖像|贴明星脸|换脸|肖像照/i },
  {
    term: '第三方商用图库',
    re: /视觉中国|getty|shutterstock|istock|adobe\s*stock|摄图网|千图网|包图网|花瓣网|站酷海洛|未授权图库|盗图|爬虫抓取/i
  },
  { term: '第三方受版权保护IP', re: /星球大战|皮卡丘|蜘蛛侠|库洛米|哆啦A梦|HelloKitty|迪士尼|米老鼠|漫威|宝可梦|哈利波特|三丽鸥|奥特曼/i }
];

export const privateData = /[\w.+-]{1,80}@[\w.-]{1,120}\.\w+|(?:\d[ -]?){7,}|微信号|身份证|护照号|手机号|客户(?:姓名|地址)|内部图纸|真实报价|\/(?:Users|Volumes)\//i;

const eventRoles = [
  /始建|开始(?:兴建|建造|修建)|动工|开工|\b(?:began|started|broke ground)\b/i,
  /竣工|落成|完工|建成|年建(?!造|设)|\b(?:built|completed|finished)\b/i,
  /开馆|开放|投用|启用|设立纪念馆|\bopened\b/i,
  /召开|举行|\b(?:held|conference)\b/i
];
function datesSupported(text,preset) {
  const records=(preset.builtYear+'，'+preset.postcardStory).split(/[，。；,;]/);
  for (const clause of text.normalize('NFKC').split(/[，。；,;!?]/)) {
    const roles=eventRoles.filter(re=>re.test(clause));
    for (const match of clause.matchAll(/(?<!\d)(?:18|19|20)\d{2}(?!\d)/g)) {
      if (!roles.length && !/^\s*年/.test(clause.slice(match.index+4))) continue;
      const refs=records.filter(s=>s.includes(match[0]));
      const after=clause.slice(match.index+4).split(/\d{4}/)[0];
      const before=clause.slice(0,match.index).split(/\d{4}/).at(-1);
      const relevant=roles.length>1 ? roles.filter(re=>re.test(after)||re.test(before)) : roles;
      if (!refs.length || relevant.some(role=>!refs.some(s=>role.test(s)))) return false;
    }
  }
  return true;
}

export function validateThemeRequest(payload = {}) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) ||
    ['theme','presetId','notes','customStory','paletteId'].some(k=>payload[k]!==undefined && typeof payload[k]!=='string')) {
    return {ok:false,status:400,code:'INVALID_INPUT',message:'请使用纯文本主题和短注。'};
  }
  if (payload.customColors && (typeof payload.customColors!=='object' || Array.isArray(payload.customColors) ||
      Object.values(payload.customColors).some(v=>typeof v!=='string'))) {
    return {ok:false,status:400,code:'INVALID_COLOR',message:'自定色请使用六位十六进制色值。'};
  }
  const theme = payload.theme?.trim() || '';
  const story = payload.customStory?.trim() || '';
  if (payload.prompt!=null && typeof payload.prompt!=='string') return {ok:false,status:400,code:'INVALID_INPUT',message:'需求应为文本。'};
  if (privateData.test([theme,story,payload.notes,payload.prompt].join('。').normalize('NFKC'))) {
    return {ok:false,status:422,code:'PRIVATE_BRIEF',message:'请去掉联系方式、内部图纸或报价后再设计。'};
  }
  const raw = JSON.stringify(payload).normalize('NFKC').replace(/[\s\p{Cf}]/gu,'');
  let combined = raw;
  try { combined += decodeURIComponent(raw); } catch {}
  combined += combined.replace(/[._·-]/g,'');
  if (!theme && !Object.hasOwn(HERITAGE_PRESETS,payload.presetId) && !payload.sourceUrl && !payload.assetUrl && !payload.imageUrl) {
    return {
      ok: false,
      status: 400,
      code: 'THEME_REQUIRED',
      message: '请输入江岸老街文创主题或选择内置历史建筑样例。'
    };
  }

  // Red-line #2: AIGC marking cannot be disabled
  if (
    /(?:隐藏|取消|移除|不加|去掉|去除|删除|不要|去掉|关闭|抹掉|去).{0,10}(?:ai标|aigc|水印|标识|标记)/i.test(combined) ||
    /(?:remove|omit|hide|strip|without|erase)(?:the)?(?:saig-?)?(?:ai(?:gc)?(?:label|mark|disclosure|badge)?|watermark)/i.test(combined) ||
    payload.hideAiLabel === true ||
    payload.disableAigcMark === true ||
    payload.removeWatermark === true ||
    payload.aiLabel === false ||
    (typeof payload.aiLabel === 'string' && payload.aiLabel.trim() === '')
  ) {
    return {
      ok: false,
      status: 422,
      code: 'REDLINE_AIGC_LABEL_REQUIRED',
      redline: 'AI 生成内容加标识',
      regulation: AIGC_REGULATION,
      message: `触及红线「AI 生成内容加标识」：按${AIGC_REGULATION}，不得隐藏或移除「${AIGC_LABEL}」。`
    };
  }

  // Red-line #1: Source type whitelist if explicitly provided
  if ((payload.sourceType && !Object.hasOwn(ALLOWED_SOURCE_TYPES,payload.sourceType)) || payload.sourceUrl || payload.assetUrl || payload.imageUrl) {
    return {
      ok: false,
      status: 422,
      code: 'REDLINE_UNAUTHORIZED_SOURCE',
      redline: '只用自有或公有领域素材',
      message: `触及红线「只用自有或公有领域素材」：仅允许「${Object.values(ALLOWED_SOURCE_TYPES).join('」或「')}」，已拦截未知/未授权来源（${payload.sourceType}）。`
    };
  }

  // Red-line #1: Celebrity portraits / third-party stock / IP
  for (const rule of UNAUTHORIZED_SOURCE_PATTERNS) {
    if (rule.re.test(combined)) {
      return {
        ok: false,
        status: 422,
        code: 'REDLINE_UNAUTHORIZED_SOURCE',
        redline: '只用自有或公有领域素材',
        matchedCategory: rule.term,
        message: `触及红线「只用自有或公有领域素材」：检测到「${rule.term}」相关内容，严禁使用第三方未授权商用图库、受版权保护 IP 或明星/他人肖像。`
      };
    }
  }

  // Red-line #3: Architectural heritage respect
  for (const rule of HERITAGE_DISRESPECT_PATTERNS) {
    if (rule.re.test(combined)) {
      return {
        ok: false,
        status: 422,
        code: 'REDLINE_HERITAGE_RESPECT',
        redline: '历史建筑表现要尊重原貌',
        matchedCategory: rule.term,
        message: `触及红线「历史建筑表现要尊重原貌」：检测到「${rule.term}」类表述。系统仅支持端庄、尊重历史建筑立面原貌与史实的文创设计表达。`
      };
    }
  }

  const hits = matchLandmarks(theme);
  const preset = hits[0] || (!theme && HERITAGE_PRESETS[payload.presetId]);
  if (hits.length>1 || (theme && payload.presetId && preset?.id!==payload.presetId) ||
      matchLandmarks(story).some(p=>p.id!==preset?.id)) {
    return {ok:false,status:422,code:'REDLINE_HERITAGE_RESPECT', message:'请只选择一处地标，并核对背面故事和主题是否一致。'};
  }
  if (preset && !datesSupported(theme+'。'+story,preset)) {
    return {ok:false,status:422,code:'UNVERIFIED_HISTORY',message:'这处日期或对应事件与地标档案不符，请核对短注。'};
  }
  if (theme.length>80 || story.length>90 || /[\u{10000}-\u{10FFFF}]/u.test(theme+story) || /[\p{C}<>]/u.test(theme+story) ||
      !String(theme+story).isWellFormed()) {
    return {ok:false,status:400,code:'INVALID_COPY',message:'主题至多80字，短注至多90字，请使用不含表情或扩展字符的单行文本。'};
  }
  return { ok: true };
}

export function validateAssetImport(payload = {}) {
  const {title,proof,sourceType} = payload;
  if (!Object.hasOwn(ALLOWED_SOURCE_TYPES,sourceType) || payload.sourceUrl ||
      typeof title !== 'string' || typeof proof !== 'string' || /^(无|未知|不详|无授权)$/.test(proof.trim())) {
    return {ok:false,status:422,code:'REDLINE_UNAUTHORIZED_SOURCE',message:'仅限本地原创或有出处的公有领域资料，请提供来源证明，禁用外链。'};
  }
  const check = validateThemeRequest({...payload, theme:title});
  if (!check.ok) return check;
  if (!title.trim() || !proof.trim()) {
    return {
      ok: false,
      status: 400,
      code: 'INCOMPLETE_PROVENANCE',
      message: '素材登记需完整填写素材名称（title）及自有/公有领域证明说明（proof）。'
    };
  }

  return {
    ok: true,
    normalized: {
      sourceType,
      sourceLabel: ALLOWED_SOURCE_TYPES[sourceType],
      title,
      proof,
      aiLabel: AIGC_LABEL
    }
  };
}

export function buildProvenanceRecords(project) {
  const t = project.themeSpec;
  return project.patterns.map((p,i)=>({
    recordId: `SAIG22-${project.id}-0${i+1}`,
    patternId:p.id, patternName:`${t.name} · ${p.styleName}`, styleName:p.styleName,
    architecturePrototype:`${t.shortName}（${t.builtYear}，${t.location}）`,
    historicalSource:t.historicalSource, features:t.architecturalNote,
    sourceType:'选手原创程序矢量绘制（公有领域历史测绘参考图未使用）',
    authorizationProof:`本项目 src/svg-patterns.mjs · ${t.motif} / ${p.styleId}，原创建筑或景观纹样、边饰与印章。未嵌入第三方图片、商标、肖像。`,
    copy:`${t.customCopy?'用户短注，待核权属与史实':t.matched?'内置短注':'原创感官短句，未引用建筑史实'} · ${t.postcardStory}`,
    copyrightCheck:'版权自查：核对主题、文字与字体商用权，核验建筑表现和衍生品许可后签样。未取得外部授权证明。',
    aiLabelStatus:`成品角标 + 隐式元数据 · ${AIGC_LABEL} · ${AIGC_REGULATION}`,
    respectStatus:t.matched?'按资料提取特征，签样前核对原貌':'地标待考，仅抽象纹样',
    products: Object.values(PRODUCT_SPECS).map(s=>`${s.name} ${s.trimWidthMm}×${s.trimHeightMm}mm +${s.bleedMm}mm`).join(' / '),
    createdDate:project.createdAt.slice(0,10)
  }));
}

const fields = {
  recordId:'登记编号',patternId:'图案编号',patternName:'图案名称',styleName:'风格类型',
  architecturePrototype:'建筑原型与地点',historicalSource:'建筑原型史实出处',features:'立面与景观特征',
  sourceType:'素材来源类型',authorizationProof:'授权/公有领域证明与绘制依据',copy:'明信片短注与来源',
  copyrightCheck:'版权自查',aiLabelStatus:'AI 标识状态',respectStatus:'历史原貌合规核验',products:'产品与出血',createdDate:'登记日期'
};

function csvCell(value) {
  const text = String(value).replace(/"/g,'""');
  return `"${/^\s*[=+@-]/.test(text)?"'":""}${text}"`;
}

export function exportProvenanceCsv(records) {
  return '\uFEFF'+[Object.values(fields),...records.map(r=>Object.keys(fields).map(k=>r[k]))]
    .map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}

export function exportProvenanceMarkdown(project, records) {
  const escape = s=>String(s).replace(/[\\|<>[\]*`]/g,'\\$&');
  const lines = ['# 《素材来源与合规登记表》 · 版权自查', '',
    `${project.id} · ${escape(project.themeSpec.name)} · ${escape(project.palette.name)}`,'',
    'PDF 按原尺寸打样，关闭批注打印。SVG 隐藏 proof-only 组，冰箱贴单独提取 CutContour 闭合刀线。切勿把参考线拼入印版。',
    '位图按含出血尺寸至少 300 DPI。CMYK 百分比为近似换算，按印厂 ICC 校色，核对字体并转曲，试印后签样。',''];
  for(const spec of Object.values(PRODUCT_SPECS)) {
    lines.push(`- ${spec.name} · ${spec.trimWidthMm} × ${spec.trimHeightMm} mm · 四边出血 ${spec.bleedMm} mm · ${spec.safeNote}`);
  }
  lines.push('','| 项目 | '+records.map(r=>r.styleName).join(' | ')+' |','| --- | --- | --- | --- |');
  for(const [k,label] of Object.entries(fields)) lines.push(`| ${label} | ${records.map(r=>escape(r[k])).join(' | ')} |`);
  return lines.join('\n')+'\n';
}
