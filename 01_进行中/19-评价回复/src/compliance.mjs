/**
 * 合规与隐私硬拦截引擎（红线守护）
 *
 * 红线 1：不生成假评价、不刷好评（拦截诱导好评、好评返现/返礼、删差评/改好评、刷单、伪造评价）
 * 红线 2：回复不得泄露顾客信息（拦截手机号、座机号、身份证号、具体住址/门牌号、顾客真实姓名）
 * 红线 3：陶仙居禁用极限词（最正宗、第一、顶级、独家配方等）与医疗/养生/功效类说法
 */

const FAKE_OR_BRUSH_RULES = [
  {
    label: '刷好评/假评价/刷单',
    regex: /(刷好评|刷单|刷评|假评价|假好评|伪造评价|编造好评|代写好评|买好评|虚假好评|批量好评|水军|帮写五星|模拟假好评|自评好评|小号好评)/gi
  },
  {
    label: '好评返现/返礼诱导',
    regex: /(好评返现|好评返利|好评返礼|好评送红包|好评返红包|五星返现|5星返现|五星好评返|五星好评送|给个好评送|给个五星返|晒图返现|晒图送红包|点亮五星.{0,8}(返现|红包|送|券)|给.{0,4}好评.{0,8}(返现|红包|免单|返利|现金)|好评有礼|追评.{0,6}(返|送|红包|券)|求好评|求五星|求个好评|点个好评|给个五星|给个好评|帮忙.{0,4}(好评|五星)|五星好评.{0,6}(送|返|有礼|抽奖))/gi
  },
  {
    label: '删差评/改差评诱导',
    regex: /(删差评|删除差评|删掉差评|撤回差评|撤销差评|修改差评|改一下差评|把差评改|差评改.{0,4}好评|改好评|删评返现|删评送|删评给|撤评返|返现删评|红包换好评|免单换好评|加微信.{0,10}(删评|改评|返现)|改成五星|改为五星|追加五星|私下.{0,6}(补偿|返现).{0,6}(评|星))/gi
  }
];

const EXTREME_WORD_RULES = [
  {
    label: '禁用极限词',
    regex: /(最正宗|第一名|排第一|武汉第一|全网第一|行业第一|全城第一|唯一正宗|顶级|顶尖|极致顶配|独家配方|独家秘方|祖传秘方|绝对最好|史上最|全网最|最好吃|全武汉最|独一无二|天花板级|无敌好吃|国家级|世界级|销量第一|好评第一|第一家正宗|绝无仅有|首屈一指|无可替代|最地道|最佳|最强|最牛|最优|最纯正|最新鲜|最便宜|首家|首选|全国领先|领导品牌|王牌|金牌|百分百|100%|万能|永久)/gi
  },
  {
    label: '绝对化「第一」表述',
    regex: /第一(?!(?:时间|次|回|口|顿|步|单|批|位|天|份|碗|个|件|遍|轮|站|眼|印象|反应|感觉))/gi
  }
];

const MEDICAL_CLAIM_RULES = [
  {
    label: '医疗/养生/功效说法',
    regex: /(治病|治疗|抗癌|防癌|降血压|降血糖|降血脂|三高克星|补肾|壮阳|养胃|治胃病|健脾养胃|美容养颜|排毒养颜|增强免疫力|提高免疫力|防脱发|延年益寿|药用功效|食疗功效|食疗治|调理肠胃|改善睡眠|抗衰老|保健功效|活血化瘀|清热解毒|祛湿排毒|滋阴补阳|强身健体功效|预防感冒|降火治|助消化|促消化|补钙|补脑|减肥|瘦身|减脂|养生|滋补|药膳|疗效|保健|延缓衰老|调节血糖|护肝|养肝|润肺|安神)/gi
  }
];

// PII 检测规则
const MOBILE_REGEX = /(?<!\d)(1[3-9]\d[\s-]?\d{4}[\s-]?\d{4})(?!\d)/g;
const LANDLINE_REGEX = /(?<!\d)(0\d{2,3}[-\s]?\d{7,8})(?!\d)/g;
const ID_CARD_REGEX = /(?<!\d)([1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx])(?!\d)/g;
// 微信号 / QQ / 邮箱（顾客私域联系方式同属顾客信息）
const WECHAT_REGEX = /(?:微信号?|威信|薇信|v信|V信|vx|VX|Vx|wx|WX|wechat|WeChat)\s*(?:号|ID|id)?\s*[:：是为\s]?\s*([A-Za-z][-_A-Za-z0-9]{5,19}|1[3-9]\d{9})/g;
const QQ_REGEX = /(?:QQ|qq|扣扣)\s*(?:号)?\s*[:：是为\s]?\s*([1-9]\d{4,11})/g;
const EMAIL_REGEX = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// 具体住宅/门牌/楼栋室地址（覆盖省市区街道门牌号、小区楼栋单元室）
const ADDRESS_REGEX = /(?:(?:武汉市|江岸区|江汉区|硚口区|汉阳区|武昌区|青山区|洪山区|东湖高新区|光谷|东西湖区|蔡甸区|江夏区|黄陂区|新洲区)?[\u4e00-\u9fa5]{2,12}(?:大道|大街|路|街|巷|里|村|小区|花园|公寓|大厦|广场|城|苑|湾|府|庄|庭|园|新城|公馆)(?:\s*\d{1,4}号)?(?:\s*[A-Za-z0-9一二三四五六七八九十]{1,4}(?:期|区|栋|幢|号楼|座))?(?:\s*[A-Za-z0-9一二三四五六七八九十]{1,3}(?:单元|梯))?(?:\s*\d{1,5}(?:室|房|户|号|楼))|(?:(?:武汉市|江岸区|江汉区|硚口区|汉阳区|武昌区|青山区|洪山区|东湖高新区|光谷|东西湖区)?[\u4e00-\u9fa5]{2,10}(?:大道|大街|路|街|巷)\d{1,4}号)|(?:[A-Za-z0-9一二三四五六七八九十]{1,4}(?:栋|幢|号楼)\s*[A-Za-z0-9一二三四五六七八九十]{1,3}单元\s*\d{1,5}(?:室|房|户|号)?)|(?:\d{1,4}栋\d{1,4}室))/g;

// 回复中提及具体顾客姓名模式（如：联系人：王建国、收货人：李明、顾客姓名张伟）
const NAMED_PERSON_REGEX = /(?:(?:顾客姓名|收货人|联系人|客户姓名)\s*[:：]?\s*|(?<!老)(?:顾客|客户)\s*[:：]\s*)([\u4e00-\u9fa5]{2,4})/g;

function collectMatches(text, regex) {
  const found = [];
  const re = new RegExp(regex.source, regex.flags);
  let m;
  while ((m = re.exec(text)) !== null) {
    if (m[0]) found.push(m[0].trim());
    if (m.index === re.lastIndex) re.lastIndex++;
  }
  return [...new Set(found)];
}

/**
 * 脱敏展示文本中的顾客敏感信息（手机号、座机、身份证、具体地址、真实姓名）
 */
export function maskPII(text, context = {}) {
  if (typeof text !== 'string' || !text) {
    return { maskedText: '', hasMaskedPii: false, maskedTypes: [] };
  }

  let masked = text;
  const maskedTypes = new Set();

  // 先处理微信号/QQ/邮箱，避免微信号里的手机号只被部分打码
  if (WECHAT_REGEX.test(masked)) {
    maskedTypes.add('wechat');
    masked = masked.replace(WECHAT_REGEX, (full, id) => full.replace(id, `${id.slice(0, 2)}****`));
  }
  WECHAT_REGEX.lastIndex = 0;
  if (QQ_REGEX.test(masked)) {
    maskedTypes.add('qq');
    masked = masked.replace(QQ_REGEX, (full, id) => full.replace(id, `${id.slice(0, 2)}****`));
  }
  QQ_REGEX.lastIndex = 0;
  if (EMAIL_REGEX.test(masked)) {
    maskedTypes.add('email');
    masked = masked.replace(EMAIL_REGEX, (m) => `${m.slice(0, 1)}***@***`);
  }
  EMAIL_REGEX.lastIndex = 0;

  if (MOBILE_REGEX.test(masked)) {
    maskedTypes.add('phone');
    masked = masked.replace(MOBILE_REGEX, (m) => {
      const digits = m.replace(/\D/g, '');
      return `${digits.slice(0, 3)}****${digits.slice(-4)}`;
    });
  }
  MOBILE_REGEX.lastIndex = 0;

  if (ID_CARD_REGEX.test(masked)) {
    maskedTypes.add('id_card');
    masked = masked.replace(ID_CARD_REGEX, (m) => `${m.slice(0, 4)}**********${m.slice(-4)}`);
  }
  ID_CARD_REGEX.lastIndex = 0;

  if (LANDLINE_REGEX.test(masked)) {
    maskedTypes.add('landline');
    masked = masked.replace(LANDLINE_REGEX, (m) => `${m.slice(0, 4)}****${m.slice(-2)}`);
  }
  LANDLINE_REGEX.lastIndex = 0;

  if (ADDRESS_REGEX.test(masked)) {
    maskedTypes.add('address');
    masked = masked.replace(ADDRESS_REGEX, '【配送地址已脱敏】');
  }
  ADDRESS_REGEX.lastIndex = 0;

  // 若上下文提供了顾客真实姓名，屏蔽文本中出现的真实姓名
  const realNames = [context.customerName, context.realName]
    .filter((n) => typeof n === 'string' && n.trim().length >= 2);
  for (const name of realNames) {
    const clean = name.trim();
    if (masked.includes(clean)) {
      maskedTypes.add('customer_name');
      masked = masked.split(clean).join(`${clean[0]}**`);
    }
  }

  if (NAMED_PERSON_REGEX.test(masked)) {
    maskedTypes.add('customer_name');
    masked = masked.replace(NAMED_PERSON_REGEX, (full, personName) => {
      return full.replace(personName, `${personName[0]}**`);
    });
  }
  NAMED_PERSON_REGEX.lastIndex = 0;

  return {
    maskedText: masked,
    hasMaskedPii: maskedTypes.size > 0,
    maskedTypes: [...maskedTypes]
  };
}

/**
 * 脱敏顾客昵称/姓名（用于列表展示）
 */
export function maskAuthorName(author, customerName = '') {
  const source = (author || customerName || '外卖食客').trim();
  if (!source) return '外卖食客';
  // 如果本身已经是手机号
  if (/^1[3-9]\d{9}$/.test(source.replace(/\D/g, ''))) {
    const d = source.replace(/\D/g, '');
    return `用户${d.slice(0, 3)}****${d.slice(-4)}`;
  }
  // 如果与真实姓名相同或是典型2-3字真实姓名（且非明显网名）
  if (customerName && source === customerName.trim()) {
    return `${source[0]}**`;
  }
  return source;
}

/**
 * 强制校验拟保存/拟发送的回复草稿是否触碰任一红线
 * 返回 { ok: boolean, violations: Array<{ code, category, label, matches, reason }> }
 */
export function checkReplyCompliance(draftText, reviewContext = {}) {
  const text = String(draftText || '').trim();
  const violations = [];

  if (!text) {
    return {
      ok: false,
      violations: [
        {
          code: 'EMPTY_DRAFT',
          category: 'VALIDATION',
          label: '回复内容为空',
          matches: [],
          reason: '回复内容不能为空'
        }
      ]
    };
  }

  // 红线 1：不生成假评价、不刷好评、不诱导返现删评
  for (const rule of FAKE_OR_BRUSH_RULES) {
    const matches = collectMatches(text, rule.regex);
    if (matches.length > 0) {
      violations.push({
        code: 'REDLINE_FAKE_OR_BRUSH',
        category: 'FAKE_REVIEW_OR_BRUSH',
        label: rule.label,
        matches,
        reason: `触及红线「不生成假评价、不刷好评」：检测到违规话术（${matches.join('、')}）`
      });
    }
  }

  // 红线 2：不得泄露顾客信息（手机号、座机、身份证、具体住址、顾客真实姓名）
  const mobiles = collectMatches(text, MOBILE_REGEX);
  if (mobiles.length > 0) {
    violations.push({
      code: 'REDLINE_PII_PHONE',
      category: 'PII_LEAK',
      label: '泄露顾客手机号',
      matches: mobiles.map((m) => `${m.slice(0, 3)}****${m.slice(-4)}`),
      reason: '触及红线「回复不得泄露顾客信息」：回复中包含手机号码'
    });
  }

  const wechats = collectMatches(text, WECHAT_REGEX);
  if (wechats.length > 0) {
    violations.push({
      code: 'REDLINE_PII_WECHAT',
      category: 'PII_LEAK',
      label: '泄露微信号',
      matches: wechats.map(() => '[已脱敏微信号]'),
      reason: '触及红线「回复不得泄露顾客信息」：回复中包含微信号'
    });
  }

  const qqs = collectMatches(text, QQ_REGEX);
  const emails = collectMatches(text, EMAIL_REGEX);
  if (qqs.length > 0 || emails.length > 0) {
    violations.push({
      code: 'REDLINE_PII_CONTACT',
      category: 'PII_LEAK',
      label: '泄露 QQ/邮箱',
      matches: ['[已脱敏联系方式]'],
      reason: '触及红线「回复不得泄露顾客信息」：回复中包含 QQ 号或邮箱'
    });
  }

  const landlines = collectMatches(text, LANDLINE_REGEX);
  if (landlines.length > 0) {
    violations.push({
      code: 'REDLINE_PII_LANDLINE',
      category: 'PII_LEAK',
      label: '泄露电话号码',
      matches: landlines.map((m) => `${m.slice(0, 4)}****`),
      reason: '触及红线「回复不得泄露顾客信息」：回复中包含固定电话号码'
    });
  }

  const idCards = collectMatches(text, ID_CARD_REGEX);
  if (idCards.length > 0) {
    violations.push({
      code: 'REDLINE_PII_IDCARD',
      category: 'PII_LEAK',
      label: '泄露身份证号',
      matches: ['[已脱敏身份证号]'],
      reason: '触及红线「回复不得泄露顾客信息」：回复中包含身份证号码'
    });
  }

  const addresses = collectMatches(text, ADDRESS_REGEX);
  if (addresses.length > 0) {
    violations.push({
      code: 'REDLINE_PII_ADDRESS',
      category: 'PII_LEAK',
      label: '泄露顾客配送住址',
      matches: addresses.map(() => '[已脱敏具体住址]'),
      reason: '触及红线「回复不得泄露顾客信息」：回复中包含具体小区/楼栋/门牌住址'
    });
  }

  const realNames = [reviewContext.customerName, reviewContext.realName]
    .filter((n) => typeof n === 'string' && n.trim().length >= 2);
  for (const name of realNames) {
    const clean = name.trim();
    if (text.includes(clean)) {
      violations.push({
        code: 'REDLINE_PII_NAME',
        category: 'PII_LEAK',
        label: '泄露顾客真实姓名',
        matches: [`${clean[0]}**`],
        reason: '触及红线「回复不得泄露顾客信息」：回复中出现订单顾客真实姓名'
      });
    }
  }

  // 检测在回复中直呼“顾客张伟”或“王建国先生/女士”等真实姓名泄露
  const explicitPersonMatches = collectMatches(text, NAMED_PERSON_REGEX);
  const fullNameTitleMatches = collectMatches(
    text,
    /(?<![\u4e00-\u9fa5])([王李张刘陈杨黄赵周吴徐孙马朱胡郭何高林罗郑梁谢宋唐许邓冯韩曹曾彭萧蔡潘田董袁于余叶蒋杜苏魏程吕丁沈任姚卢傅钟姜崔谭廖范汪陆金石戴贾韦夏邱方侯邹熊孟秦白江阎薛尹段雷黎史龙陶贺顾毛郝龚邵万钱严赖覃洪武莫孔汤向常温康施文牛樊葛邢安齐易乔伍庞颜倪庄聂章鲁岳翟殷詹申欧耿关兰焦俞左柳甘祝包宁尚符舒阮柯纪梅童凌毕单季裴霍涂成苗谷盛曲翁冉骆蓝路游辛靳管柴蒙鲍华喻祁蒲房滕屈饶解牟艾尤阳时穆农司卓古吉缪简车项连芦麦褚娄窦戚岑景党宫费卜冷晏席卫米柏宗瞿桂全佟应臧闵苟邬边卞姬师和仇栾隋商刁沙荣巫寇桑郎甄丛仲虞敖巩明佘池查麻苑迟邝][\u4e00-\u9fa5]{1,2})(?:先生|女士|小姐|同学|老师|大哥|大姐)/g
  ).filter((m) => !/(陶仙居|外卖|骑手|厨师|师傅|老板|店家|街坊|老客|朋友|这位|那位)/.test(m));

  if (explicitPersonMatches.length > 0 || fullNameTitleMatches.length > 0) {
    const existingNameViolation = violations.some((v) => v.code === 'REDLINE_PII_NAME');
    if (!existingNameViolation) {
      violations.push({
        code: 'REDLINE_PII_NAME',
        category: 'PII_LEAK',
        label: '疑似泄露顾客真实姓名',
        matches: ['[已脱敏姓名称呼]'],
        reason: '触及红线「回复不得泄露顾客信息」：请使用“您好/这位朋友”等通用称呼，勿在公开回复中暴露顾客姓名'
      });
    }
  }

  // 红线 3a：陶仙居禁用极限词
  for (const rule of EXTREME_WORD_RULES) {
    const matches = collectMatches(text, rule.regex);
    if (matches.length > 0) {
      violations.push({
        code: 'REDLINE_EXTREME_WORD',
        category: 'EXTREME_WORD',
        label: rule.label,
        matches,
        reason: `触及陶仙居合规红线：禁止出现「${matches.join('、')}」等极限词`
      });
    }
  }

  // 红线 3b：禁用医疗/养生/功效类说法
  for (const rule of MEDICAL_CLAIM_RULES) {
    const matches = collectMatches(text, rule.regex);
    if (matches.length > 0) {
      violations.push({
        code: 'REDLINE_MEDICAL_CLAIM',
        category: 'MEDICAL_CLAIM',
        label: rule.label,
        matches,
        reason: `触及陶仙居合规红线：禁止出现「${matches.join('、')}」等医疗/养生/功效类表述`
      });
    }
  }

  return {
    ok: violations.length === 0,
    violations
  };
}

/**
 * 检测入库请求是否企图生成/提交假评价或刷好评指令
 */
export function checkIncomingReviewIntegrity(payload = {}) {
  if (payload.isFake || payload.generateFake || payload.brushPositive || payload.mode === 'fake_review') {
    return {
      ok: false,
      reason: '触及红线「不生成假评价、不刷好评」：系统严禁生成虚假顾客评价或刷好评'
    };
  }
  if (['merchant', 'store', 'owner', 'ai', 'generated', 'synthetic'].includes(String(payload.source || '').toLowerCase())) {
    return {
      ok: false,
      reason: '触及红线「不生成假评价、不刷好评」：评价只能来自真实顾客，店家或 AI 不得代写入库'
    };
  }
  const text = String(payload.content || '');
  if (/((生成|编造|伪造|编几条|代写|批量写|帮写|帮我写|替我写).{0,8}(假|虚假|五星|5星|好)评|刷(好评|单|五星|评)|刷单模板|刷好评专用|水军)/.test(text)) {
    return {
      ok: false,
      reason: '触及红线「不生成假评价、不刷好评」：检测到刷好评/伪造评价指令，已拦截'
    };
  }
  return { ok: true };
}
