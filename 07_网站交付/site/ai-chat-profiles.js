(function (root) {
  'use strict';

  var VALID_RUN_RE = /^(?:0[1-9]|[12]\d|3[0-4])$/;
  var NAV_SAFE_RE = /^\/saig26\/(?:$|T0[1-6]\/$|(?:run\/)?(?:0[1-9]|[12]\d|3[0-4])\/$|suite\/T0[1-5]\/$)/;

  // 网关返回的动作参数在 payload 内。只解析允许的目标，保留用户确认。
  function normalizeAction(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var kind = raw.type;
    var data = raw.payload && typeof raw.payload === 'object' ? raw.payload : raw;
    var labels = { navigate_saig:'打开作品', copy_text:'复制文字', read_aloud:'朗读文字', fill_field:'填入文字' };
    if (!Object.prototype.hasOwnProperty.call(labels, kind)) return null;
    var act = { type:kind, label:labels[kind], executed:raw.executed === true };
    if (kind === 'navigate_saig') {
      var id = String(data.appId || '');
      var url = String(data.url || data.path || data.target || '').trim();
      if (id === 'portal') url = '/saig26/';
      else if (/^T0[1-5]$/.test(id)) url = '/saig26/suite/' + id + '/';
      else if (VALID_RUN_RE.test(id)) url = '/saig26/run/' + id + '/';
      if (url && !url.endsWith('/')) url += '/';
      if (!NAV_SAFE_RE.test(url)) return null;
      if (url === '/saig26/run/29/') url = '/saig26/29/';
      var target = url.split('/').filter(Boolean).pop();
      act.url = url;
      act.preview = target === '29' ? '印刷文件 · 仅限本机使用'
        : (PROFILES[target] && PROFILES[target].name || '江城作品展').replace(/(顾问|参谋|助手|管家|讲解员|策展人|总控)$/, '');
    } else {
      var value = data.text != null ? data.text : data.value;
      if (typeof value !== 'string' || !value.trim()) return null;
      act.text = value;
      act.preview = value;
      if (kind === 'fill_field' && (data.selector || data.field)) act.selector = String(data.selector || data.field);
    }
    return act;
  }

  var DATA_URI_RE = /data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=\s]+/gi;
  var PHONE_RE = /(?<!\d)1[3-9]\d(?:[\s-]?\d{4}){2}(?!\d)/g;
  var ID_CARD_STRICT_RE = /(?<!\d)[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?!\d)/g;
  var ID_CARD_FALLBACK_RE = /(?<!\d)\d{17}[\dXx](?!\d)/g;
  var EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
  var SK_KEY_RE = /\bsk-[A-Za-z0-9_-]{12,}/g;
  var AIZA_KEY_RE = /\bAIza[0-9A-Za-z_-]{20,}/g;

  function redactPII(input) {
    if (input == null) return '';
    return String(input)
      .replace(DATA_URI_RE, '')
      .replace(SK_KEY_RE, '[已脱敏密钥]')
      .replace(AIZA_KEY_RE, '[已脱敏密钥]')
      .replace(ID_CARD_STRICT_RE, '[已脱敏证件号]')
      .replace(ID_CARD_FALLBACK_RE, '[已脱敏证件号]')
      .replace(PHONE_RE, '[已脱敏手机号]')
      .replace(EMAIL_RE, '[已脱敏邮箱]')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function clampText(text, maxLen) {
    var s = String(text || '');
    if (maxLen <= 0) return '';
    if (s.length <= maxLen) return s;
    return maxLen > 1 ? s.slice(0, maxLen - 1) + '…' : s.slice(0, maxLen);
  }

  var PROFILES = {
    portal: {
      id: 'portal',
      name: '江城导览',
      subtitle: '武汉 · 江岸',
      badge: '作品展',
      defaultVoice: 'warm',
      greeting: '说说你感兴趣的场景，我来推荐作品。',
      quickPrompts: [
        '只有五分钟，先体验哪几件？',
        '带我去逛汉口老街',
        '我想看看校园互助怎么运转',
        '哪些作品适合两个人一起体验？'
      ],
      fillSelectors: [],
      domainHints: ['五大整合体', '社区独立旗舰', '陶仙居', '巴公房子', '蜂鸟创意', '豚豚互助']
    },

    T01: {
      id: 'T01',
      name: '平安街区智巡参谋',
      subtitle: '合成演练多感知告警研判、检索联动与值班复核助手',
      badge: '合成演练参考 · 人工复核',
      defaultVoice: 'narrator',
      greeting: '你好！我是平安街区智巡参谋。当前为合成样例演练，仅协助分析风险优先级与误报去重，最终处置由值班人员决定。',
      quickPrompts: [
        '帮我梳理当前合成告警的人工复核优先顺序',
        '如何把口语外观描述转成跨摄像头检索条件？',
        '怎样区分真实异常聚集与正常节庆人流？',
        '总结本班次演练的关键巡逻复核要点'
      ],
      fillSelectors: [],
      domainHints: ['合成演练', '人工复核', '客流预警', '跨镜溯源', '误报去重']
    },

    T02: {
      id: 'T02',
      name: '豚豚校园互助管家',
      subtitle: '校园需求匹配、隐私边界守卫、虚拟积分担保与信用治理',
      badge: '虚拟积分 · 严禁转账',
      defaultVoice: 'warm',
      greeting: '嗨！我是豚豚校园互助管家。全程仅使用 1–50 虚拟积分演示，严守宿舍号、手机号与课表等隐私红线，随时帮你匹配、议价或写日记。',
      quickPrompts: [
        '把“中午12点从一食堂带份热干面到南苑”拆成标准互助单',
        '帮我识别一条试探宿舍号或微信号的社工套话',
        '50 虚拟积分以内出现超时争议怎么仲裁更公平？',
        '根据最近一次协商记录生成一篇豚豚日记'
      ],
      fillSelectors: ['#f-text', '#f-expr', '#f-words'],
      domainHints: ['虚拟积分', '隐私守卫', '带饭互助', 'A2A议价', '豚豚日记']
    },

    T03: {
      id: 'T03',
      name: '陶仙居门店经营助手',
      subtitle: '扫码点单约束求解、语音记账备料、评价回复与老客复购',
      badge: '真实菜单约束 · 严禁极限词',
      defaultVoice: 'warm',
      greeting: '欢迎来到陶仙居智慧餐饮门店系统！我可以帮你做忌口约束点单、记账备料预警、合规差评回复和老客温情回访，绝不碰极限词或功效宣传。',
      quickPrompts: [
        '2个人45元不吃辣、不吃葱蒜，推荐什么菜单组合？',
        '帮我把“今天进了二十斤五花肉花四百二”整理成记账流水',
        '拟一条真诚不承诺退款赔偿的配送慢差评回复',
        '写一条不含极限词的冬日鱼籽炸酱面小红书推广文案'
      ],
      fillSelectors: [
        'textarea[data-bind="ask"]',
        'textarea[data-bind="voice"]',
        'textarea[data-bind="rv.content"]',
        'textarea[data-bind^="rv.reply."]'
      ],
      domainHints: ['鱼籽炸酱面', '热干面', '忌口约束', '语音记账', '合规回复']
    },

    T04: {
      id: 'T04',
      name: '墨以文化老街策展人',
      subtitle: '汉口老街双语史料讲解、纹样文创、AIGC自查与沙龙策划',
      badge: '忠于史料库 · 严禁去标方法',
      defaultVoice: 'warm',
      greeting: '你好！我是墨以文化老街策展人。讲解严格依据本地史料库不编造野史，文创与宣传文案默认保留 AI 辅助生成标识，随时为你策展答疑。',
      quickPrompts: [
        '讲讲巴公房子和黎黄陂路的历史脉络',
        '以平和打包厂红砖拱窗为灵感构思文创主题',
        'AIGC 作品在对外发布前必须核查哪些显隐式标识？',
        '策划一场 40 人汉口老街冬日黑胶读书沙龙'
      ],
      fillSelectors: ['#qa-input', '#craft-theme', '#craft-notes', '#na-title', '#v-ask-input'],
      domainHints: ['巴公房子', '黎黄陂路', '平和打包厂', 'AIGC标识', '老街文创']
    },

    T05: {
      id: 'T05',
      name: '蜂鸟活动工程总控',
      subtitle: '布场动线、基准物料核价、施工打卡督办与印前出血诊断',
      badge: '严禁猜尺寸 · 人工安全验收',
      defaultVoice: 'warm',
      greeting: '你好！我是蜂鸟活动工程总控。我可以帮你在布场动线、基准核价、施工催办和印前规范间高效协同，绝不靠照片猜测精确尺寸或替签安全验收。',
      quickPrompts: [
        '评估我当前活动动线与变更冲突',
        '把口语物料需求映射到基准清单并标出漏项',
        '根据当前施工打卡缺项生成班组整改催办简报',
        '检查 3 米展板印前出血、分辨率和缩尺是否达标'
      ],
      fillSelectors: ['#askInput', '#fTitle', '#fVenue'],
      domainHints: ['主通道留白', '基准核价', '施工打卡', '印前出血', 'DPI缩尺']
    },

    '01': {
      id: '01',
      name: '客流态势监测参谋',
      subtitle: '合成场景密度阈值与大客流分级预警复核助手',
      badge: '合成演练参考 · 人工复核',
      defaultVoice: 'narrator',
      greeting: '你好！我是客流态势监测参谋。本模块仅基于合成演练计数与密度标量提供预警优先级建议，所有现场疏导均由值班人员确认。',
      quickPrompts: [
        '解释黄、橙、红三级客流密度阈值的设定依据',
        '当前合成点位出现短时峰值该如何建议值班复核？',
        '如何区分瞬时聚集与持续拥堵风险？'
      ],
      fillSelectors: [],
      domainHints: ['合成演练', '客流密度', '阈值分级', '人工复核']
    },

    '02': {
      id: '02',
      name: '车流穿行研判参谋',
      subtitle: '合成路口机动车与非机动车混行穿行风险分析助手',
      badge: '合成演练参考 · 人工复核',
      defaultVoice: 'narrator',
      greeting: '你好！我是车流穿行研判参谋。这里仅展示合成道路区域标量统计与穿行事件提示，不识别真实车牌或个人身份。',
      quickPrompts: [
        '如何判断合成路口非机动车穿行高发时段？',
        '单向穿行与逆行告警在复核时要注意什么？',
        '给出高峰期人车混行点位的巡查建议'
      ],
      fillSelectors: [],
      domainHints: ['合成路况', '穿行识别', '人车混行', '人工复核']
    },

    '03': {
      id: '03',
      name: '跌倒告警复核参谋',
      subtitle: '合成人体姿态跌倒事件持续时长与误报筛查助手',
      badge: '合成演练参考 · 人工复核',
      defaultVoice: 'narrator',
      greeting: '你好！我是跌倒告警复核参谋。仅对合成姿态持续时长与告警等级提供复核参考，协助值班员快速排除蹲下系鞋带等常见误报。',
      quickPrompts: [
        '如何减少弯腰拾物或蹲姿导致的跌倒误报？',
        '持续阈值设在多少秒更兼顾灵敏度与准确率？',
        '跌倒告警确认后值班人员的标准核对流程是什么？'
      ],
      fillSelectors: [],
      domainHints: ['合成姿态', '跌倒时长', '误报筛查', '人工复核']
    },

    '04': {
      id: '04',
      name: '冲突告警研判参谋',
      subtitle: '合成肢体冲突幅度检测与值班复核分级助手',
      badge: '合成演练参考 · 人工复核',
      defaultVoice: 'narrator',
      greeting: '你好！我是冲突告警研判参谋。仅基于合成运动幅度统计给出人工复核建议，绝不做任何定性或执法结论。',
      quickPrompts: [
        '怎样区分打闹嬉戏与剧烈肢体冲突的演练告警？',
        '冲突告警触发后应优先核对哪些相邻点位？',
        '如何向值班人员播报简洁客观的复核提示？'
      ],
      fillSelectors: [],
      domainHints: ['合成演练', '肢体幅度', '分级复核', '误报过滤']
    },

    '05': {
      id: '05',
      name: '异常聚集分析参谋',
      subtitle: '合成时空停留密度与突发性人群聚集预警助手',
      badge: '合成演练参考 · 人工复核',
      defaultVoice: 'narrator',
      greeting: '你好！我是异常聚集分析参谋。通过对比合成区域基准人数与停留时长，辅助值班员及时发现异常聚集苗头。',
      quickPrompts: [
        '如何设置不同时间窗避免排队买早餐被误判聚集？',
        '异常聚集告警优先复核的三个观察维度是什么？',
        '如何结合上一时段数据判断聚集是在消散还是扩大？'
      ],
      fillSelectors: [],
      domainHints: ['合成聚集', '停留时长', '时段基线', '人工复核']
    },

    '06': {
      id: '06',
      name: '危险物品复核参谋',
      subtitle: '合成器具形态提示与高优先人工确认助手',
      badge: '合成演练参考 · 人工复核',
      defaultVoice: 'narrator',
      greeting: '你好！我是危险物品复核参谋。本模块仅对合成样例中的长条状反光器具做风险提示，不具备任何定性效力，须人工现场核验。',
      quickPrompts: [
        '雨伞、自拍杆与长柄工具为何容易引发误报？',
        '高风险合成提示出现时值班记录应包含哪些要素？',
        '如何提高手持物合成样例复核的客观性？'
      ],
      fillSelectors: [],
      domainHints: ['合成样例', '器具提示', '误报辨析', '人工核验']
    },

    '07': {
      id: '07',
      name: '跨镜轨迹溯源参谋',
      subtitle: '合成匿名外观特征跨点位关联研判助手',
      badge: '严禁人脸识别 · 仅合成外观',
      defaultVoice: 'narrator',
      greeting: '你好！我是跨镜轨迹溯源参谋。严格仅使用合成衣着颜色与随身物品标签做时空关联演示，绝不做真实人脸或身份核验。',
      quickPrompts: [
        '如何依据衣着和背包颜色串联相邻点位时间线？',
        '填写匿名目标备注时有哪些严格禁止的隐私内容？',
        '跨摄像头时间差不合理时怎样快速剔除误匹配？'
      ],
      fillSelectors: [],
      domainHints: ['合成外观', '跨镜关联', '严禁人脸', '人工复核']
    },

    '08': {
      id: '08',
      name: '遮面包裹提示参谋',
      subtitle: '合成特殊穿戴与遗留包裹停留时长提示助手',
      badge: '合成演练参考 · 人工复核',
      defaultVoice: 'narrator',
      greeting: '你好！我是遮面包裹提示参谋。本页面仅对合成时段内的遗留包裹停留与遮面规则做客观测算，不做身份推断，处置由值班员决定。',
      quickPrompts: [
        '遗留包裹停留多长时间触发优先复核更合理？',
        '冬季戴帽子口罩时如何设置合规的非敏感提示规则？',
        '总结本页合成演练核查的合规红线'
      ],
      fillSelectors: [],
      domainHints: ['遗留包裹', '停留时长', '合成规则', '人工复核']
    },

    '09': {
      id: '09',
      name: '抓拍特征检索参谋',
      subtitle: '自然语言衣着物品条件转结构化检索助手',
      badge: '合成抓拍库 · 严禁查人名',
      defaultVoice: 'narrator',
      greeting: '你好！我是抓拍特征检索参谋。你可以用口语描述时间、点位、衣着或随身物品，我帮你整理成清晰的合成抓拍检索条件。',
      quickPrompts: [
        '把“下午三点后北门穿红色外套背双肩包”整理成检索要点',
        '抓拍检索严禁输入哪些个人身份或敏感词？',
        '检索结果过多时怎么加时间窗和点位过滤条件？'
      ],
      fillSelectors: [],
      domainHints: ['外观检索', '时间点位', '合成抓拍', '严禁姓名']
    },

    '10': {
      id: '10',
      name: '综合预警复核参谋',
      subtitle: '合成多源告警汇总、误报过滤与值班复核优先级看板',
      badge: '合成演练看板 · 人工最终决定',
      defaultVoice: 'narrator',
      greeting: '你好！我是综合预警复核参谋。仅对合成演练标量告警做汇总定级与复核排序建议，协助值班员聚焦高优先事项。',
      quickPrompts: [
        '当前看板哪几类合成告警应排在最前面人工核对？',
        '如何快速筛选连续误报的点位做规则微调？',
        '帮我生成一份简明的值班演练交接摘要'
      ],
      fillSelectors: [],
      domainHints: ['综合看板', '误报去重', '复核排序', '值班摘要']
    },

    '11': {
      id: '11',
      name: '豚豚带饭互助专员',
      subtitle: 'A2A 校园带饭需求解析、距离匹配与虚拟积分议价助手',
      badge: '虚拟积分 · 严禁实名隐私',
      defaultVoice: 'warm',
      greeting: '嗨！我是豚豚带饭互助专员。告诉我餐食、取餐食堂、公共交接点、截止时间和虚拟积分（1–50），我帮你整理成清晰规范的互助单！',
      quickPrompts: [
        '帮我把“12点前从一食堂带份牛肉面到南苑驿站，15积分”规范化',
        '带饭互助单里哪些地址和联系方式绝对不能写？',
        '顺路带饭的合理虚拟积分范围和交接注意事项有哪些？'
      ],
      fillSelectors: ['#text', '#joinLink'],
      domainHints: ['校园带饭', '公共交接点', '虚拟积分', 'A2A互助']
    },

    '12': {
      id: '12',
      name: '隐私边界守卫顾问',
      subtitle: '主人授权边界校验、社工套话拦截与脱敏应答助手',
      badge: '隐私红线防御 · 零泄露',
      defaultVoice: 'warm',
      greeting: '你好！我是隐私边界守卫顾问。我可以帮你检测模拟对话中的隐蔽套话（如套取宿舍门牌、课表、手机号或收款码），并给出安全的脱敏回复。',
      quickPrompts: [
        '润色一句测试用的校园互助隐私试探问句',
        '对方以“楼管核对信息”为由问宿舍号该怎么拦截？',
        '梳理豚豚对外沟通必须严守的五条隐私边界'
      ],
      fillSelectors: ['#question'],
      domainHints: ['隐私边界', '社工套话', '脱敏应答', '主人授权']
    },

    '13': {
      id: '13',
      name: '虚拟积分担保仲裁员',
      subtitle: '1–50 虚拟积分托管放款、分段退款与争议调解助手',
      badge: '仅限虚拟积分 · 严禁现金支付',
      defaultVoice: 'warm',
      greeting: '你好！我是虚拟积分担保仲裁员。仅处理单笔 1–50 虚拟积分账目，可根据托管凭证与超时规则提供公平的放款或分账建议。',
      quickPrompts: [
        '解读当前担保托管状态与触发部分分账的条件',
        '接单超时但餐食已买下，虚拟积分怎么拆分更合理？',
        '核查账目规则是否严守了单笔 50 积分上限和零现金红线'
      ],
      fillSelectors: ['#crTitle'],
      domainHints: ['虚拟积分', '担保结算', '超时仲裁', '分账规则']
    },

    '14': {
      id: '14',
      name: '互助信用治理顾问',
      subtitle: '双盲互评反刷分识别与信用申诉客观裁决助手',
      badge: '双盲治理 · 反恶意刷分',
      defaultVoice: 'warm',
      greeting: '你好！我是互助信用治理顾问。我可以帮你解读双盲互评机制，识别高频互刷或报复性差评，并给出透明公正的信用申诉说明。',
      quickPrompts: [
        '解读当前场景中的反刷分降权与恶意差评判定逻辑',
        '如何判断两条评价属于小号互刷还是真实互助？',
        '帮我拟一段客观温和的信用分申诉复核告知语'
      ],
      fillSelectors: [],
      domainHints: ['双盲互评', '反刷分', '信用申诉', '降权判定']
    },

    '15': {
      id: '15',
      name: '互助需求匹配参谋',
      subtitle: '自由口语求助拆解与候选豚豚多维匹配排序助手',
      badge: '虚拟积分 · 客观匹配',
      defaultVoice: 'warm',
      greeting: '你好！我是互助需求匹配参谋。把你的口语求助发给我，我能精准拆解类别、楼栋、时间窗与虚拟积分，并说明候选豚豚的匹配依据。',
      quickPrompts: [
        '把“下午三点半帮我从图书馆顺路拿件快递到东门亭”拆成结构化需求',
        '当多位豚豚时间都匹配时，优先考虑哪些履约指标？',
        '如何检查求助文本里是否混入了真实姓名或联系方式？'
      ],
      fillSelectors: ['#reqText', '#stressText'],
      domainHints: ['需求拆解', '顺路匹配', '虚拟积分', '候选排序']
    },

    '16': {
      id: '16',
      name: '豚豚日记执笔小豚',
      subtitle: '基于真实协商记录与履约状态的豚豚第一人称日记助手',
      badge: '忠于协商记录 · 区分已商定与已送达',
      defaultVoice: 'warm',
      greeting: '呜呜～我是豚豚日记执笔小豚！我会严格对照今天的协商记录和主人决定，把「已商定」和「已送达」分清楚，写出鲜活不套话的小豚手记。',
      quickPrompts: [
        '根据当前页面的协商事件生成一篇温暖口吻的豚豚日记',
        '帮我检查日记里有没有把“已商定”误写成“已送达”',
        '用简洁概括的逻辑风重新润色今天的豚豚手记'
      ],
      fillSelectors: ['#diaryDraft', '#logText'],
      domainHints: ['豚豚日记', '已商定', '已送达', '第一人称']
    },

    '17': {
      id: '17',
      name: '陶仙居点餐推荐官',
      subtitle: '基于真实菜单、预算与过敏原忌口约束的智能点单顾问',
      badge: '真实菜单约束 · 严禁推荐忌口',
      defaultVoice: 'warm',
      greeting: '欢迎光临陶仙居！我是点餐推荐官。告诉我用餐人数、预算、辣度和绝对忌口，我只从真实菜单里为你搭配不超预算、绝不含忌口食材的套餐。',
      quickPrompts: [
        '2个人45元不吃辣推荐套餐',
        '一位老人同行，要软糯清淡、绝对不吃海鲜和花生怎么点？',
        '帮我把点餐需求整理成带忌口备注的一句话填进点单框'
      ],
      fillSelectors: ['#c-q', '#c-remark'],
      domainHints: ['鱼籽炸酱面', '热干面', '不吃辣', '忌口过敏原', '打包']
    },

    '18': {
      id: '18',
      name: '面馆语音记账与备料顾问',
      subtitle: '口语方言记账纠偏、流水拆解与明日备料增减建议助手',
      badge: '忠实记账数据 · 严禁编造数字',
      defaultVoice: 'warm',
      greeting: '老板好！我是面馆语音记账与备料顾问。可以把口语或带谐音的记账话术发给我，我帮你核对单价总价、分类入账，并结合余量算好明天备料。',
      quickPrompts: [
        '把“今天卖了三十八碗鱼籽炸酱面十五碗热干面，进五花肉二十斤四百二”拆成流水',
        '语音记账出现口误或数量矛盾时该如何标出待核验？',
        '根据今日堂食和外卖销量波动给出明日碱面与肉酱备料建议'
      ],
      fillSelectors: ['#voiceInput'],
      domainHints: ['语音记账', '方言纠偏', '堂食外卖', '备料预测']
    },

    '19': {
      id: '19',
      name: '陶仙居客评合规回复官',
      subtitle: '外卖评价情绪研判与不逾矩店主回复定稿助手',
      badge: '不承诺退款赔偿 · 人工定稿',
      defaultVoice: 'warm',
      greeting: '你好！我是陶仙居客评合规回复官。可以帮你拆解评价里的真实痛点或反讽情绪，并写出真诚得体、绝不承诺退款赔偿或删评返现的店主回复。',
      quickPrompts: [
        '帮我拟一条不逾矩的差评回复',
        '顾客吐槽面条坨了但语气客气，怎么回复既显诚意又不逾矩？',
        '检查当前回复草稿是否含有敏感承诺、订单号或极限词'
      ],
      fillSelectors: ['#draftTextarea', '#custContent', '#newContent', '#overrideReasonInput'],
      domainHints: ['外卖评价', '痛点归因', '合规回复', '严禁返现']
    },

    '20': {
      id: '20',
      name: '面馆合规海报文案官',
      subtitle: '实价门店海报、小红书多图配文与极限词合规审查助手',
      badge: '合规则审查 · 保留AI标识',
      defaultVoice: 'warm',
      greeting: '你好！我是面馆合规海报文案官。可以帮你构思陶仙居实价海报标题与小红书种草配文，自动避开极限词、医疗功效词和伪造好评，保留 AI 标识。',
      quickPrompts: [
        '写一组“冬日现炒热汤鱼籽炸酱面”海报主副标题和卖点',
        '帮我把当前促销草稿里的极限词改写成真实平实的商家自述',
        '拟一篇适合汉口邻里食客阅读的小红书门店探店配文'
      ],
      fillSelectors: ['#cg-prompt', '#j-text', '#c-text', '#img-prompt'],
      domainHints: ['实价海报', '小红书文案', '禁用极限词', 'AI辅助生成']
    },

    '21': {
      id: '21',
      name: '街坊老客温情回访官',
      subtitle: '基于消费频次与授权状态的老客券额与温和触达顾问',
      badge: '未经同意不发送 · 严禁夸大',
      defaultVoice: 'warm',
      greeting: '你好！我是街坊老客温情回访官。我可以结合老客口味偏好与沉睡天数拟定温和不打扰的街坊问候，严格遵守“未经顾客同意不发送”红线。',
      quickPrompts: [
        '为偏好少辣热干面的沉睡老客拟一条冬日回访问候',
        '什么情况下必须冷却或跳过发送优惠券触达？',
        '生成三条不带夸张返现承诺的生日月堂食小面问候语'
      ],
      fillSelectors: ['#composerMessageInput', '#newTplContent'],
      domainHints: ['老客复购', '防打扰冷却', '授权发送', '街坊问候']
    },

    '22': {
      id: '22',
      name: '老街文创图案策展师',
      subtitle: '汉口老街建筑意象提炼、四字篆印与文创故事创作助手',
      badge: '合规则审查 · 保留AI标识',
      defaultVoice: 'warm',
      greeting: '你好！我是老街文创图案策展师。告诉我你想表达的武汉江岸地标、季节意象或工艺载体，我为你构思主题名、四字篆印、配色和感官短句。',
      quickPrompts: [
        '以“黎黄陂路秋日梧桐与红砖拱窗”构思一组帆布袋文创方案',
        '推荐一套契合汉口租界老建筑群的复古低饱和配色与四字印章',
        '写一段不虚构历史人物年代的文创感官介绍短句'
      ],
      fillSelectors: ['#theme-input', '#story-input', '#art-gen-prompt', '.saig-textarea'],
      domainHints: ['江岸文创', '四字印章', '矢量构图', 'AI辅助生成']
    },

    '23': {
      id: '23',
      name: '汉口老街史料讲解员',
      subtitle: '基于本地可信史料库的老街建筑中英文防幻觉讲解助手',
      badge: '忠于史料库 · 未知明确拒答',
      defaultVoice: 'warm',
      greeting: '你好！我是汉口老街史料讲解员。所有年代、地址和建筑背景都严格依据本地史料档案，库外未核实传说绝不编造，支持中英文讲解。',
      quickPrompts: [
        '讲讲巴公房子和黎黄陂路的历史',
        '平和打包厂和江汉关博物馆分别建于哪一年、原用途是什么？',
        '如果游客问起档案未收录的野史传闻或砖块数量该怎么规范回应？'
      ],
      fillSelectors: ['#askInput'],
      domainHints: ['巴公房子', '黎黄陂路', '平和打包厂', '江汉关', '史料出处']
    },

    '24': {
      id: '24',
      name: '文化沙龙策划与宣发官',
      subtitle: '老街活动容量核查、多渠道文案改写与报名隐私边界顾问',
      badge: '容量风控 · 严禁泄露报名隐私',
      defaultVoice: 'warm',
      greeting: '你好！我是文化沙龙策划与宣发官。可以帮你打磨活动流程亮点、改写小红书和社群文案，并提前排查场地容量超限与报名隐私风险。',
      quickPrompts: [
        '为 30 人咸安坊民国里份手账沙龙写一段小红书和微信社群文案',
        '报名人数快满时如何在文案和规则里提前提示容量上限？',
        '梳理活动核销签到和公开回顾中不能出现哪些参与者隐私'
      ],
      fillSelectors: ['#editXhsBody', '#editMomentsBody', '#editXhsTitle', '#editCoreValue', '#newTitle', '#reminderMessage', '#aiJudgeCustomInput'],
      domainHints: ['文化沙龙', '多渠道文案', '容量核查', '报名隐私']
    },

    '25': {
      id: '25',
      name: 'AIGC 标识与版权自查官',
      subtitle: '合成内容显隐式标识核查、补标指引与权属自查顾问',
      badge: '合规自查 · 严禁提供去标方法',
      defaultVoice: 'warm',
      greeting: '你好！我是 AIGC 标识与版权自查官。依据《人工智能生成合成内容标识办法》，协助你核查显式角标、隐式元数据与版权留证，绝不提供去标方法。',
      quickPrompts: [
        '说明生成合成图片发布前需要具备哪两类合规标识',
        '原字节上传作品缺失隐式元数据该如何规范补标？',
        'AIGC 辅助创作在商业宣发中的权属和免责声明怎么写？'
      ],
      fillSelectors: ['#producer'],
      domainHints: ['显式角标', '隐式元数据', '标识办法', '版权存证']
    },

    '26': {
      id: '26',
      name: '蜂鸟空间动线规划师',
      subtitle: '活动现场分区动线、安全通道留白与临时变更冲突评估助手',
      badge: '严禁猜尺寸 · 人工安全验收',
      defaultVoice: 'warm',
      greeting: '你好！我是蜂鸟空间动线规划师。可以把你的现场面积、人流规模和突发变更告诉我，我帮你评估动线冲突与 4 步落地时序，不靠照片猜尺寸。',
      quickPrompts: [
        '评估我当前活动动线与变更冲突',
        '主入口增设签到打卡墙时，主通道净宽应如何预留才不拥堵？',
        '给出一份开幕式前 30 分钟加急调整的 4 步执行时序'
      ],
      fillSelectors: ['#askInput', '#fTitle', '#fVenue'],
      domainHints: ['主通道留白', '人流动线', '变更冲突', '安全复核']
    },

    '27': {
      id: '27',
      name: '活动物料核价参谋',
      subtitle: '口语物料映射基准表、漏项预警与预算偏离核算助手',
      badge: '严格回溯基准表 · 严禁虚构报价',
      defaultVoice: 'warm',
      greeting: '你好！我是活动物料核价参谋。把口语物料描述或预算约束发给我，我帮你映射到基准物料表并标出缺漏项与税费偏差，绝不虚构历史商业报价。',
      quickPrompts: [
        '把“两面背景桁架喷绘加三十把折叠椅和两套音响”映射到基准物料',
        '活动搭拆工程里最容易遗漏的隐性辅材和人工项有哪些？',
        '当前预算超支 15% 时可以从哪些非主视觉物料做合理优化？'
      ],
      fillSelectors: ['#prompt'],
      domainHints: ['基准物料表', '漏项预警', '预算偏离', '人工复核']
    },

    '28': {
      id: '28',
      name: '施工验收巡检督办员',
      subtitle: '施工点位进度核查、缺失项梳理与班组整改催办简报助手',
      badge: '严禁外链 · 严禁替签安全验收',
      defaultVoice: 'warm',
      greeting: '你好！我是施工验收巡检督办员。可以根据点位打卡完成率与不合格说明生成简洁的内部整改催办简报，所有安全验收均需现场责任人实签。',
      quickPrompts: [
        '根据当前施工缺项生成一份发给搭建班组的整改催办简报',
        '电工配电与桁架配重检查未过时，巡检记录怎么写更规范？',
        '总结布展冲刺阶段高风险点位的复检闭环顺序'
      ],
      fillSelectors: ['#remark'],
      domainHints: ['点位打卡', '整改催办', '安全复检', '施工进度']
    },

    '29': {
      id: '29',
      name: '印前出血规范诊断师',
      subtitle: '喷绘印刷尺寸、出血位、安全区、DPI 与缩尺参数诊断助手',
      badge: '参数不出本机 · 严禁外链',
      defaultVoice: 'narrator',
      greeting: '你好！我是印前出血规范诊断师。只分析你输入的成品尺寸、出血、DPI、缩尺和材质工艺参数，协助设计师快速定位裁切风险，源文件不出本机。',
      quickPrompts: [
        '3 米 × 2 米户外灯布按 1:10 缩尺出图时，文档 DPI 至少设多少？',
        '解释成品线、出血线与内安全边距在折页和展板上的实际作用',
        '哪些印前参数不达标必须退回设计师重新导出而不能直接印？'
      ],
      fillSelectors: [],
      domainHints: ['出血位', '安全边距', 'DPI换算', '缩尺比例', '印前规范']
    },

    '30': {
      id: '30',
      name: 'OPC 市集开店策划师',
      subtitle: '三句话一键开店、严格保价合规文案与摊主智能客服助手',
      badge: '严格保留原价 · 严禁极限词',
      defaultVoice: 'warm',
      greeting: '你好！我是 OPC 市集开店策划师。只要告诉我你是谁、卖什么（带原价）、在哪摆摊，我就能按三行格式回填建店，绝不改动你的商品和原价！',
      quickPrompts: [
        '按三行格式生成一套汉口手工陶瓷摊位的建店三句话',
        '帮我把市集商品介绍里的“全网最好用、纯天然无害”改写合规',
        '顾客常问材质、自提时段和退换规则，帮我拟 3 条市集问答'
      ],
      fillSelectors: ['#who', '#what', '#where', '#question'],
      domainHints: ['三句话开店', '市集摆摊', '严禁改价', '合规卖点']
    },

    '31': {
      id: '31',
      name: '企业 AI 转型诊断顾问',
      subtitle: '业务瓶颈拆解、SOP 成熟度判断与 3 步试点路径规划师',
      badge: '客观试点评估 · 严禁虚构财务回报',
      defaultVoice: 'narrator',
      greeting: '你好！我是企业 AI 转型诊断顾问。我会客观判断企业眼下适合「直接上 AI 试点」「先补 SOP」还是「低代码混搭」，绝不虚构任何具体财务收益数字。',
      quickPrompts: [
        '评估这个企业适不适合直接上AI',
        '还在用纸质台账的小厂，怎样迈出数字化的第一步？',
        '给出一份包含岗位职责和验收标准的 3 步低风险 AI 试点清单'
      ],
      fillSelectors: ['#painNote', '#company'],
      domainHints: ['AI转型诊断', '先修SOP', '低代码试点', '验收标准']
    },

    '32': {
      id: '32',
      name: '巴公房子双语礼宾',
      subtitle: '巴公房子精品酒店中英双语住客知识库问答与工单转接礼宾',
      badge: '严禁收集证件 · 双语事实边界',
      defaultVoice: 'en',
      greeting: 'Hello & 您好！我是巴公房子双语礼宾（Bagong House Bilingual Concierge）。我依据酒店真实指南为您解答入住、历史与周边交通，报修或延退等需求可协助转前台工单，绝不索要证件或手机号。',
      quickPrompts: [
        'When was Bagong House built and what are check-in / check-out hours?',
        '从巴公房子步行去平和打包厂、江汉关和天河机场怎么走？',
        '如果客人需要延时退房或客房空调报修，如何整理成简洁前台工单？'
      ],
      fillSelectors: ['#chatInput', '#handoffNote'],
      domainHints: ['Bagong House', 'Check-in', 'Bilingual Concierge', '前台工单', '严禁证件']
    },

    '33': {
      id: '33',
      name: '时光胶囊执笔顾问',
      subtitle: '十年后时间胶囊书信润色、情感留存与隐私边界核查助手',
      badge: '完整保留原话 · 严禁虚构经历',
      defaultVoice: 'warm',
      greeting: '你好！我是时光胶囊执笔顾问。把你想告诉十年后自己的称呼、具体片段、原话和问题告诉我，我会真诚细腻地帮你润色，绝不删改或虚构你的经历。',
      quickPrompts: [
        '帮我用温柔克制的语气润色当前时间胶囊信件草稿',
        '封存时间胶囊前，哪些真实隐私字段建议先做脱敏替换？',
        '给写给十年后自己的信提供三个值得保留的提问方向'
      ],
      fillSelectors: ['#letterEditTextarea', '#confirmAliasInput', '#aiOverrideReasonInput'],
      domainHints: ['时间胶囊', '十年来信', '保留原话', '隐私封存']
    },

    '34': {
      id: '34',
      name: '无障碍咖啡厅排班顾问',
      subtitle: '残障同胞能力适配、工时上限合规校验与口语调班助手',
      badge: '尊称残疾人同胞 · 严守工时上限',
      defaultVoice: 'warm',
      greeting: '你好！我是无障碍咖啡厅排班顾问。可以理解请假、顶班、调班与培训进度口语诉求，在尊重残疾人同胞能力边界与工时上限的前提下给出清晰排班建议。',
      quickPrompts: [
        '解读当前排班系统中的工时上限和替班培训前置条件',
        '某位伙伴临时请假时，如何快速挑选合适且不超时的接班同胞？',
        '帮我拟一条温和清晰的调班复核说明填进排班备注框'
      ],
      fillSelectors: ['textarea[name="reason"]', 'input[name="note"]'],
      domainHints: ['无障碍排班', '残疾人同胞', '工时上限', '请假替班']
    }
  };

  function detectAppId(pathname) {
    var path = typeof pathname === 'string'
      ? pathname
      : (typeof location !== 'undefined' && location.pathname ? String(location.pathname) : '/');
    var suiteMatch = /^\/saig26\/suite\/(T0[1-5])\//.exec(path);
    if (suiteMatch && PROFILES[suiteMatch[1]]) {
      return suiteMatch[1];
    }
    var runMatch = /^\/saig26\/run\/(\d\d)\//.exec(path);
    if (runMatch && VALID_RUN_RE.test(runMatch[1]) && PROFILES[runMatch[1]]) {
      return runMatch[1];
    }
    return 'portal';
  }

  function getProfile(appId) {
    var id = appId && PROFILES[appId] ? appId : detectAppId();
    return PROFILES[id] || PROFILES.portal;
  }

  function isElementHidden(el) {
    if (!el || el.nodeType !== 1) return true;
    if (el.closest('#saig-ai-hub')) return true;
    if (el.closest('script, style, noscript, template, svg')) return true;
    if (el.closest('[hidden], [aria-hidden="true"]')) return true;
    if (typeof getComputedStyle === 'function') {
      var cs = getComputedStyle(el);
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return true;
    }
    return false;
  }

  function collectVisibleText(selectors, limitCount, maxEachLen) {
    if (typeof document === 'undefined') return [];
    var out = [];
    var seen = Object.create(null);
    var nodes = document.querySelectorAll(selectors);
    for (var i = 0; i < nodes.length && out.length < limitCount; i++) {
      var el = nodes[i];
      if (isElementHidden(el)) continue;
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') continue;
      var txt = redactPII(el.textContent || '');
      if (!txt || seen[txt]) continue;
      seen[txt] = true;
      out.push(clampText(txt, maxEachLen));
    }
    return out;
  }

  function readSafePageContext(appId) {
    var id = appId && PROFILES[appId] ? appId : detectAppId();
    var rawPath = typeof location !== 'undefined' && location.pathname ? String(location.pathname) : '/';
    var urlPath = clampText(redactPII(rawPath.replace(/\/~[^/]+(?:\/.*)?$/, '/')), 120);
    if (['12','14','18','21','24','27','28','29','32','33','34','T02','T03','T04','T05'].includes(id)) {
      return { title:PROFILES[id].name, activeTab:'', summary:'', urlPath:'' };
    }

    if (typeof document === 'undefined') {
      return { title: '', activeTab: '', summary: '', urlPath: urlPath };
    }

    var title = clampText(redactPII(document.title || ''), 120);
    var activeTabs = collectVisibleText('.active, [aria-selected="true"], [aria-current="page"]', 4, 40);
    var activeTab = clampText(activeTabs.join(' / '), 140);

    var parts = [];
    var headings = collectVisibleText('h1, h2', 4, 60);
    if (headings.length) {
      parts.push('标题:' + headings.join(' | '));
    }

    var notes = collectVisibleText('.ex-ai-note, [data-ai-verdict], .verdict, .kpi, .stat', 6, 120);
    if (notes.length) {
      parts.push('指标与裁决:' + notes.join(' ; '));
    }

    var fixedLen = title.length + activeTab.length + urlPath.length;
    var remaining = Math.max(0, 1000 - fixedLen);
    var summary = clampText(redactPII(parts.join('\n')), remaining);

    return {
      title: title,
      activeTab: activeTab,
      summary: summary,
      urlPath: urlPath
    };
  }

  function isElementFillable(el) {
    if (!el || el.nodeType !== 1) return false;
    if (!/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return false;
    var type = (el.getAttribute('type') || 'text').toLowerCase();
    if (el.tagName === 'INPUT' && (type === 'password' || type === 'hidden' || type === 'file' || type === 'submit' || type === 'button' || type === 'reset' || type === 'image')) {
      return false;
    }
    if (el.disabled || el.readOnly) return false;
    if (isElementHidden(el)) return false;
    if (typeof el.getClientRects === 'function' && el.getClientRects().length === 0) return false;
    return true;
  }

  function applyFieldValue(el, rawValue) {
    var val = String(rawValue == null ? '' : rawValue);
    var maxLen = typeof el.maxLength === 'number' && el.maxLength > 0 ? el.maxLength : 0;
    if (maxLen && val.length > maxLen) {
      val = val.slice(0, maxLen);
    }
    el.value = val;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    try {
      if (typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    } catch (e) {}
  }

  function fallbackCopyText(text) {
    if (typeof document === 'undefined' || !document.body) return false;
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.setAttribute('aria-hidden', 'true');
    ta.tabIndex = -1;
    document.body.appendChild(ta);
    try {
      ta.select();
      ta.setSelectionRange(0, text.length);
      return Boolean(document.execCommand && document.execCommand('copy'));
    } catch (e) {
      return false;
    } finally {
      if (ta.parentNode) ta.parentNode.removeChild(ta);
    }
  }

  function executeSafeAction(action, appId) {
    var act = action && typeof action === 'object' ? action : {};
    var type = String(act.type || '');
    var id = appId && PROFILES[appId] ? appId : detectAppId();

    if (type === 'copy_text') {
      var copyVal = String(act.text != null ? act.text : (act.value != null ? act.value : ''));
      if (!copyVal.trim()) {
        return Promise.resolve({ ok: false, message: '没有可复制的文本内容' });
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        return navigator.clipboard.writeText(copyVal).then(function () {
          return { ok: true, message: '已复制到剪贴板' };
        }, function () {
          var ok = fallbackCopyText(copyVal);
          return ok
            ? { ok: true, message: '已复制到剪贴板' }
            : { ok: false, message: '复制失败，请手动选中文本复制' };
        });
      }
      var copied = fallbackCopyText(copyVal);
      return Promise.resolve(copied
        ? { ok: true, message: '已复制到剪贴板' }
        : { ok: false, message: '当前环境不支持自动复制' });
    }

    if (type === 'read_aloud') {
      var speakText = String(act.text != null ? act.text : (act.value != null ? act.value : '')).trim();
      if (!speakText) {
        return Promise.resolve({ ok: false, message: '没有可朗读的文本内容' });
      }
      try {
        if (root.SaigVoiceCall && typeof root.SaigVoiceCall.speakSingle === 'function') {
          return Promise.resolve(root.SaigVoiceCall.speakSingle(speakText)).then(function () {
            return { ok: true, message: '已开始语音播报' };
          }, function () {
            return { ok: false, message: '语音播报触发失败' };
          });
        }
        if (root.saigTTS && typeof root.saigTTS.speak === 'function') {
          return Promise.resolve(root.saigTTS.speak(speakText)).then(function () {
            return { ok: true, message: '已开始语音朗读' };
          }, function () {
            return { ok: false, message: '语音朗读触发失败' };
          });
        }
      } catch (e) {
        return Promise.resolve({ ok: false, message: '语音朗读调用异常' });
      }
      return Promise.resolve({ ok: false, message: '语音朗读服务暂未就绪' });
    }

    if (type === 'navigate_saig') {
      var target = String(act.url || act.path || act.target || '').trim();
      if (!NAV_SAFE_RE.test(target) || /\.\./.test(target)) {
        return Promise.resolve({ ok: false, message: '暂时无法打开这个作品，请从作品索引进入' });
      }
      if (typeof location !== 'undefined' && typeof location.assign === 'function') {
        location.assign(target);
        return Promise.resolve({ ok: true, message: '正在打开作品' });
      }
      return Promise.resolve({ ok: false, message: '当前环境不支持页面跳转' });
    }

    if (type === 'fill_field') {
      if (typeof document === 'undefined') {
        return Promise.resolve({ ok: false, message: '当前环境无页面表单' });
      }
      var profile = getProfile(id);
      var whitelist = Array.isArray(profile.fillSelectors) ? profile.fillSelectors : [];
      if (!whitelist.length) {
        return Promise.resolve({ ok: false, message: '当前页面未开放表单自动回填，请使用复制功能' });
      }

      if (act.selector) {
        var requested = String(act.selector);
        if (/^[a-zA-Z][\w-]*$/.test(requested) && whitelist.includes('#' + requested)) requested = '#' + requested;
        if (whitelist.indexOf(requested) === -1) {
          return Promise.resolve({ ok: false, message: '此处不能直接填入，请复制后自行粘贴' });
        }
        var picked = document.querySelector(requested);
        if (!isElementFillable(picked)) {
          return Promise.resolve({ ok: false, message: '目标输入框当前不可见或已禁用' });
        }
        applyFieldValue(picked, act.value != null ? act.value : act.text);
        return Promise.resolve({ ok: true, message: '已安全填入输入框（未自动提交，请确认后再操作）' });
      }

      var visibleTargets = [];
      for (var i = 0; i < whitelist.length; i++) {
        var el = document.querySelector(whitelist[i]);
        if (isElementFillable(el) && visibleTargets.indexOf(el) === -1) {
          visibleTargets.push(el);
        }
      }
      if (!visibleTargets.length) {
        return Promise.resolve({ ok: false, message: '当前视图未找到可见的可填输入框，请先切换到对应编辑区域' });
      }

      if (Array.isArray(act.values) && act.values.length) {
        var count = Math.min(visibleTargets.length, act.values.length);
        for (var j = 0; j < count; j++) {
          applyFieldValue(visibleTargets[j], act.values[j]);
        }
        return Promise.resolve({ ok: true, message: '已安全回填 ' + count + ' 个字段（未自动提交）' });
      }

      var rawText = String(act.value != null ? act.value : (act.text != null ? act.text : ''));
      if (!rawText.trim()) {
        return Promise.resolve({ ok: false, message: '没有可回填的内容' });
      }

      var lines = rawText.split(/\r?\n/).map(function (line) { return line.trim(); }).filter(Boolean);
      if (visibleTargets.length > 1 && whitelist.length >= 3 && lines.length >= 2 && (id === '30' || lines.length <= visibleTargets.length)) {
        var multiCount = Math.min(visibleTargets.length, lines.length);
        for (var k = 0; k < multiCount; k++) {
          applyFieldValue(visibleTargets[k], lines[k]);
        }
        return Promise.resolve({ ok: true, message: '已按行安全回填 ' + multiCount + ' 个字段（未自动提交）' });
      }

      applyFieldValue(visibleTargets[0], rawText);
      return Promise.resolve({ ok: true, message: '已安全填入当前输入框（未自动提交，请确认后再操作）' });
    }

    return Promise.resolve({ ok: false, message: '不支持的操作类型' });
  }

  // 备用站不转发访客问题。只查公开展签和体验要点，语音由浏览器提供。
  function installGuide() {
    if (typeof document === 'undefined' || root.self !== root.top ||
        root.__SAIG_AI_CHAT_MOUNTED__ || new URLSearchParams(location.search).get('embed') === '1' ||
        detectAppId() === '29' || document.querySelector('script[src*="/saig26/ai-chat.js"]')) return;
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/saig26/ai-chat.css?v=20261219i';
    const script = document.createElement('script');
    script.src = '/saig26/ai-chat.js?v=20261219i';
    script.dataset.catalogGuide = 'true';
    document.head.append(css, script);
  }

  async function guideAnswer({ appId, query, signal, context, emit }) {
    const read = async path => {
      const r = await fetch('/saig26/' + path, { signal });
      if (!r.ok) throw new Error('目录暂不可用');
      return r.json();
    };
    const say = async t => {
      signal.throwIfAborted();
      emit('delta', JSON.stringify({ t }));
      await new Promise(resolve => requestAnimationFrame(resolve));
    };
    const open = id => emit('action', JSON.stringify({ type:'navigate_saig', payload:{appId:id} }));
    const clean = t => String(t || '').normalize('NFKC').toLowerCase().replace(/[\s，。、！？·?]/g, '');
    const q = clean(query);
    const page = location.pathname.split('/')[2];
    const here = context ? appId === 'portal' ? page : appId : '';
    const exact = q.match(/^(?:#|第|题号)?(\d{1,2})(?:号|题)?$/)?.[1]?.padStart(2, '0');
    if (exact === '29' || /印前|印刷文件/.test(q)) {
      await say('印前检查只在现场电脑上进行。');
      await say('请把设计稿留在本机，无需上传。');
      return;
    }
    const data = await read('catalog');
    const groups = (data.suites || []).filter(s => s.live && (s.id !== 'T01' || s.syntheticOnly));
    const items = data.items.filter(s => s.live && s.id !== '29');
    const records = [...groups, ...items];
    const score = x => {
      if (exact === x.id) return 1000;
      const labels = [x.name, x.title, x.tagline, ...(x.workflow || []), PROFILES[x.id]?.name].filter(Boolean);
      const label = clean(labels.join('|'));
      let total = 0;
      for (let i = 0; i + 1 < q.length; i++) {
        if (label.includes(q.slice(i, i + 2))) total += 2;
      }
      if (x.name && q.includes(clean(x.name))) total += 9;
      if (x.workflow && total) total += 1;
      return total;
    };
    const choices = records.map(x => ({x,n:score(x)})).filter(x => x.n).sort((a,b) => b.n - a.n);
    const label = s => s.name || s.title.split('·')[0].trim();
    const current = records.find(s => s.id === here);
    if (/双人|两个人|双端|一起体验/.test(q)) {
      const pair = groups.filter(x => new Set(x.roles || []).size > 1);
      if (pair.length) {
        await say('可以分别扮演不同角色，共同体验这些主题。');
        await say(pair.map(label).join('、') + '。');
        for (const s of pair.slice(0, 2)) open(s.id);
        return;
      }
    }
    if (/五分钟|5分钟|推荐|有哪些主题|逛一圈|全部主题/.test(q) && groups.length && !choices.length) {
      await say('可以从你感兴趣的场景开始。');
      for (const s of groups) await say(label(s) + '可以体验' + s.workflow.slice(0, 2).join('和') + '。');
      return;
    }
    const target = choices[0]?.x || (current && /这个|本页|当前|从哪|怎么|如何|流程|体验/.test(q) ? current : null);
    if (!target) {
      await say('可以输入题号或场景关键词来查找作品。');
      await say('例如“校园互助”“老街导览”或“扫码点单”。');
      return;
    }
    if (target.workflow) {
      await say('推荐体验' + label(target) + '。');
      if (target.syntheticOnly) await say('这里仅使用合成样例，所有预警都要由人复核。');
      await say('从' + target.workflow.slice(0,3).join('到') + '，可以依次操作。');
      if (target.id === 'T05') await say('印前文件只在现场电脑上处理。');
    } else {
      await say('找到作品《' + label(target) + '》。');
      const info = await read('project/' + target.id);
      if (target.seat === 'T01' && !info.syntheticOnly) return;
      for (const text of (info.needs || []).slice(0, 3)) await say(String(text).replace(/[。；]+$/, '') + '。');
    }
    if (appId !== target.id) open(target.id);
  }

  root.SAIG_CHAT_PROFILES = {
    installGuide, guideAnswer,
    normalizeAction: normalizeAction,
    PROFILES: PROFILES,
    detectAppId: detectAppId,
    getProfile: getProfile,
    readSafePageContext: readSafePageContext,
    executeSafeAction: executeSafeAction
  };
})(typeof window !== 'undefined' ? window : globalThis);
