/* 企业 AI 转型快速诊断 · 本地数据与规则库（全部为虚构/假设数据，离线可用） */
(function (root) {
  'use strict';

  var INDUSTRIES = [
    { id: 'mfg', label: '制造业', unit: '车间', cust: '客户', kw: ['工厂', '制造', '加工', '零部件', '机械', '生产', '车间', '模具', '电子', '五金'] },
    { id: 'food', label: '餐饮', unit: '门店', cust: '顾客', kw: ['餐饮', '餐厅', '饭店', '小馆', '火锅', '茶饮', '奶茶', '烘焙', '小吃', '热干面', '咖啡'] },
    { id: 'retail', label: '零售 / 连锁门店', unit: '门店', cust: '顾客', kw: ['零售', '超市', '便利店', '商店', '连锁', '药店', '服装', '母婴', '花店'] },
    { id: 'property', label: '物业 / 社区服务', unit: '小区', cust: '业主', kw: ['物业', '社区', '小区', '家政', '养老', '保洁', '维修服务'] },
    { id: 'service', label: '专业服务（财税 / 法律 / 咨询）', unit: '部门', cust: '客户', kw: ['财税', '会计', '律所', '律师', '咨询', '代账', '知识产权', '设计院', '中介'] },
    { id: 'logistics', label: '物流仓储', unit: '站点', cust: '客户', kw: ['物流', '仓储', '快递', '货运', '配送', '冷链', '仓库'] },
    { id: 'health', label: '医疗健康 / 诊所', unit: '诊室', cust: '患者', kw: ['诊所', '医院', '口腔', '牙科', '体检', '康复', '中医', '医疗', '宠物医院'] },
    { id: 'edu', label: '教育培训', unit: '校区', cust: '学员家长', kw: ['教育', '培训', '学校', '辅导', '早教', '艺术', '驾校', '课程'] },
    { id: 'other', label: '其他行业', unit: '部门', cust: '客户', kw: [] }
  ];

  var SIZES = [
    { id: 'xs', label: '20 人以内', factor: 0.4 },
    { id: 's', label: '21–100 人', factor: 1 },
    { id: 'm', label: '101–300 人', factor: 2.2 },
    { id: 'l', label: '301 人及以上', factor: 4 }
  ];

  var PAINS = [
    { id: 'quote', label: '报价 / 询价响应慢', ind: ['mfg', 'service', 'logistics'], kw: ['报价', '询价', '核价', '估价', '算价'] },
    { id: 'qc', label: '质检记录与异常追溯靠人工', ind: ['mfg', 'food'], kw: ['质检', '品检', '不良', '追溯', '检验', '次品', '返工'] },
    { id: 'maint', label: '设备故障排查靠老师傅经验', ind: ['mfg', 'property', 'logistics'], kw: ['设备', '故障', '维保', '保养', '停机', '老师傅'] },
    { id: 'cs', label: '客户咨询重复多、回复慢', ind: ['retail', 'property', 'edu', 'health', 'service', 'food', 'logistics', 'mfg', 'other'], kw: ['咨询', '客服', '问答', '回复慢', '电话多', '答疑'] },
    { id: 'review', label: '线上评价与投诉处理不及时', ind: ['food', 'retail', 'property', 'health'], kw: ['差评', '评价', '投诉', '点评', '口碑'] },
    { id: 'forecast', label: '订货备料靠经验，损耗或缺货多', ind: ['food', 'retail', 'mfg'], kw: ['订货', '备料', '损耗', '缺货', '库存', '报损', '采购量', '备货'] },
    { id: 'training', label: '新员工上手慢、SOP 执行走样', ind: ['food', 'retail', 'property', 'health', 'mfg', 'edu'], kw: ['培训', '新员工', '新人', '带教', 'SOP', '上手', '流失'] },
    { id: 'ticket', label: '报修 / 服务工单派单混乱', ind: ['property', 'logistics'], kw: ['报修', '派单', '工单', '漏单', '上门'] },
    { id: 'billing', label: '收费催缴与对账繁琐', ind: ['property', 'service', 'edu'], kw: ['催缴', '收费', '物业费', '对账', '欠费', '回款', '应收'] },
    { id: 'docs', label: '合同单据录入与审核耗人力', ind: ['service', 'logistics', 'mfg', 'health'], kw: ['单据', '发票', '合同', '录入', '运单', '凭证', '报销'] },
    { id: 'report', label: '经营数据分散，周报月报费时', ind: ['retail', 'food', 'mfg', 'service', 'logistics', 'property', 'edu', 'health', 'other'], kw: ['周报', '月报', '报表', '数据分散', '统计', '经营分析'] },
    { id: 'marketing', label: '营销文案与活动内容产出慢', ind: ['retail', 'food', 'edu'], kw: ['营销', '文案', '小红书', '朋友圈', '推广', '海报', '短视频'] },
    { id: 'schedule', label: '排班 / 排课 / 调度靠手工', ind: ['food', 'edu', 'logistics', 'health', 'retail'], kw: ['排班', '排课', '调度', '排车', '轮班', '值班'] },
    { id: 'knowledge', label: '内部制度与资料查找难', ind: ['service', 'mfg', 'health', 'edu', 'other'], kw: ['制度', '资料', '知识库', '找文件', '查找', '文档'] }
  ];

  var SYSTEMS = [
    { id: 'wechat', label: '企业微信 / 微信群' },
    { id: 'excel', label: 'Excel / WPS 表格' },
    { id: 'erp', label: 'ERP / 进销存' },
    { id: 'pos', label: '收银 / 点单系统' },
    { id: 'crm', label: 'CRM / 会员系统' },
    { id: 'oa', label: 'OA / 钉钉 / 飞书' },
    { id: 'mes', label: 'MES / 设备管理' },
    { id: 'ticket', label: '工单 / 物业系统' },
    { id: 'finance', label: '财务软件' },
    { id: 'none', label: '基本没有系统' }
  ];

  var DATA_LEVELS = [
    { id: 'paper', level: 0, label: '纸质单据和口头传达为主' },
    { id: 'excel', level: 1, label: '分散在 Excel 和聊天记录里' },
    { id: 'system', level: 2, label: '主要在业务系统里，能导出' },
    { id: 'api', level: 3, label: '系统有接口或已有数据仓库' }
  ];

  var TEAMS = [
    { id: 'none', label: '没有专人，老板或行政兼管' },
    { id: 'part', label: '有 1 名兼职 IT / 懂数据的同事' },
    { id: 'team', label: '有专职数字化或 IT 团队（2 人以上）' }
  ];

  var AI_USE = [
    { id: 'never', label: '基本没用过' },
    { id: 'personal', label: '个别员工自发用 AI 写材料' },
    { id: 'pilot', label: '已有部门试点或采购过 AI 工具' }
  ];

  var BUDGETS = [
    { id: 'b1', label: '5 万元以内', max: 50000 },
    { id: 'b2', label: '5–15 万元', max: 150000 },
    { id: 'b3', label: '15–40 万元', max: 400000 },
    { id: 'b4', label: '40 万元以上（暂按 80 万元）', max: 800000 }
  ];

  var TIMELINES = [
    { id: 't1', label: '1 个月内', weeks: 4 },
    { id: 't3', label: '3 个月内', weeks: 13 },
    { id: 't6', label: '半年内', weeks: 26 }
  ];

  var COMPLIANCE = [
    { id: 'cloud', label: '可以使用国内合规的云端大模型' },
    { id: 'mask', label: '可以用云端，但客户姓名电话等须先脱敏' },
    { id: 'private', label: '数据不能出公司，须本地私有化部署' }
  ];

  var QUESTIONS = [
    { id: 'company', type: 'company', title: '先认识一下贵公司：名称和所属行业？', hint: '名称只用于报告抬头，可写简称。行业决定后续痛点的排序。' },
    { id: 'size', type: 'single', title: '目前大概有多少员工？', hint: '用于估算智能体的月调用量。', options: 'SIZES' },
    { id: 'pains', type: 'multi', max: 3, title: '眼下最想用 AI 解决哪些问题？按重要程度依次点选，最多 3 项。', hint: '第一个点选的视为最优先，也可以在下方用一句话补充。', options: 'PAINS' },
    { id: 'systems', type: 'multi', max: 9, title: '日常在用哪些系统或工具？可多选。', hint: '决定数据从哪里来、智能体从哪个入口接入。', options: 'SYSTEMS' },
    { id: 'data', type: 'single', title: '和这些问题相关的数据，现在主要在哪里？', hint: '数据越分散，前期整理的人天越多。', options: 'DATA_LEVELS' },
    { id: 'team', type: 'single', title: '公司里谁来对接和日常维护 AI 工具？', hint: '决定采用托管还是共建方式。', options: 'TEAMS' },
    { id: 'aiUse', type: 'single', title: '团队目前使用 AI 的情况？', hint: '用于判断是否需要入门培训。', options: 'AI_USE' },
    { id: 'budget', type: 'budget', title: '今年可投入 AI 项目的预算大致多少？（含建设与首年运行）', hint: '超出预算时报告会自动给出分期方案。', options: 'BUDGETS' },
    { id: 'timeline', type: 'single', title: '希望多久看到第一个可用的智能体？', hint: '首期工期超出期望时会提示收窄范围。', options: 'TIMELINES' },
    { id: 'compliance', type: 'single', title: '数据合规与内控要求：业务数据能否交给云端大模型处理？', hint: '影响部署方式、脱敏配置与运行费用构成。', options: 'COMPLIANCE' }
  ];

  /* 假设单价表：本地虚构值，用于演示测算方法，现场可按供应商实际报价修改 */
  var DEFAULT_RATES = {
    roles: {
      consult: { label: '咨询顾问', lo: 2200, hi: 3000 },
      dev: { label: '开发工程师', lo: 1800, hi: 2600 },
      data: { label: '数据工程师', lo: 1500, hi: 2200 },
      qa: { label: '测试实施', lo: 1200, hi: 1700 },
      ops: { label: '运维工程师', lo: 1500, hi: 2200 }
    },
    tokenPrice: { label: '云端模型单价（元 / 百万 tokens）', lo: 2, hi: 16 },
    platform: { label: '智能体平台托管（元 / 个 / 月）', lo: 200, hi: 600 },
    server: { label: '本地推理服务器租用（元 / 月）', lo: 2000, hi: 3800 },
    contingency: { label: '风险预留比例（%）', value: 10 },
    pmRatio: { label: '项目管理（占建设人天 %）', value: 10 }
  };

  /* 数据来源名词与对应系统；按企业已有系统自动选择表述 */
  var SOURCES = {
    orders: { noun: '历史报价与成交记录', sys: [['erp', 'ERP'], ['crm', 'CRM']] },
    quality: { noun: '检验标准与历史不良记录', sys: [['mes', 'MES'], ['erp', 'ERP']] },
    equipment: { noun: '历史故障与维修记录', sys: [['mes', '设备管理系统'], ['ticket', '工单系统']] },
    faq: { noun: '产品 / 服务说明、价格政策与常见问题', sys: [['oa', '知识文档库'], ['crm', 'CRM 知识库']] },
    customers: { noun: '客户与订单状态信息', sys: [['crm', 'CRM / 会员系统'], ['pos', '点单系统会员库'], ['erp', 'ERP 订单模块'], ['ticket', '物业系统住户档案']] },
    sales: { noun: '近 12 个月销售明细', sys: [['pos', '收银 / 点单系统'], ['erp', 'ERP / 进销存'], ['crm', 'CRM']] },
    sop: { noun: '制度、SOP 与操作手册', sys: [['oa', 'OA / 钉钉 / 飞书文档']] },
    tickets: { noun: '历史报修与服务工单', sys: [['ticket', '工单 / 物业系统'], ['wechat', '微信群聊天记录（导出整理）']] },
    finance: { noun: '应收与实收明细', sys: [['finance', '财务软件'], ['erp', 'ERP']] }
  };

  /*
   * 智能体模板库。{占位符} 由引擎按企业情况替换：
   * {src:xxx} 数据来源；{unit} 业务单元；{cust} 客户称呼；{channel} 接入渠道
   * work: [任务, 角色, [人天下限, 上限], 是否系统对接]
   */
  var TEMPLATES = [
    {
      id: 'quote', name: '报价助手智能体', cat: 'front', pains: ['quote'], sec: ['docs'],
      fit: { mfg: 3, service: 2, logistics: 3, retail: 1 }, minData: 2,
      oneLine: '询价进来即出报价草稿与成本拆解，销售经理只做确认。',
      inputs: ['{cust}询价单与图纸关键参数（邮件、微信转发或表单）', '{src:orders}', '材料价格表与工时定额表'],
      outputs: ['报价草稿（材料、工时、运费、利润率分项列示）', '与相似历史订单的对比说明', '需人工确认的风险提示（非标工艺、交期冲突等）'],
      workflow: [['人工', '销售把询价信息粘贴或上传到报价入口'], ['AI', '抽取规格、数量、材质、交期等参数，缺项生成追问清单'], ['AI', '检索相似历史订单，按定额表计算分项成本，生成报价草稿'], ['人工', '销售经理审核价格与利润率，修改后生成正式报价单'], ['系统', '成交结果回写，作为后续相似案例']],
      review: ['所有对外报价必须由销售经理确认，AI 不直接发给客户', '利润率低于设定下限或出现非标工艺时，强制升级给负责人'],
      acceptance: ['用 30 份历史询价单回测：关键参数抽取完整率不低于 95%', '报价草稿与实际成交报价的分项偏差分布向双方展示，偏差阈值写入验收单', '从收到询价到生成草稿的操作不超过 3 步'],
      metrics: ['询价到首版报价的处理时长', '报价返工次数'],
      risks: ['定额表不完整时报价偏差会偏大，需先补齐主要品类定额'],
      work: [['报价流程调研与定额梳理', 'consult', [2, 3]], ['历史报价与定额表整理', 'data', [3, 5]], ['参数抽取与报价计算逻辑搭建', 'dev', [5, 8]], ['报价单模板与业务系统对接', 'dev', [2, 4], 1], ['历史单据回测与调优', 'qa', [2, 4]], ['销售团队上线培训', 'consult', [1, 1]]],
      usage: { calls: 400, tokens: 6000 }
    },
    {
      id: 'qc', name: '质检记录与异常追溯智能体', cat: 'ops', pains: ['qc'], sec: ['report', 'maint'],
      fit: { mfg: 3, food: 2, health: 1 }, minData: 1,
      oneLine: '质检员拍照加语音即可完成记录，异常自动归类并匹配历史案例。',
      inputs: ['质检员现场拍照、语音描述的检验结果', '{src:quality}', '生产批次与工单号'],
      outputs: ['结构化质检记录（批次、项目、结果、照片）', '异常归类与可能原因清单（引用历史相似案例）', '每日质量简报'],
      workflow: [['人工', '质检员在手机端拍照并口述检验结果'], ['AI', '语音转写并填入质检表字段，缺项即时提醒'], ['AI', '超差项按缺陷类型归类，匹配历史相似不良与处置方式'], ['人工', '质量主管确认原因与处置措施'], ['系统', '生成批次追溯记录与质量日报']],
      review: ['不良判定与放行决定由质量主管做出，AI 只给归类建议', '新出现的缺陷类型由主管命名后再加入知识库'],
      acceptance: ['抽检 50 条拍照 / 语音记录：字段填写正确率不低于 95%', '用 20 起历史不良事件回测相似案例召回，命中标准写入验收单', '任一批次可在 1 分钟内查到完整检验链'],
      metrics: ['质检记录完成时长', '异常从发现到定责的时长'],
      risks: ['车间网络与手机终端需先确认', '缺陷分类口径需质量部门先统一'],
      work: [['质检流程与缺陷分类梳理', 'consult', [2, 3]], ['检验标准与历史不良记录整理', 'data', [3, 5]], ['拍照语音录入与归因逻辑搭建', 'dev', [5, 7]], ['生产批次数据对接', 'dev', [2, 4], 1], ['产线试点与验收', 'qa', [3, 4]], ['质检员上线培训', 'consult', [1, 1]]],
      usage: { calls: 900, tokens: 2500 }
    },
    {
      id: 'maint', name: '设备维保知识助手', cat: 'ops', pains: ['maint'], sec: ['knowledge', 'ticket'],
      fit: { mfg: 3, property: 2, logistics: 2, health: 1 }, minData: 1,
      oneLine: '把说明书和老师傅经验变成可问答的排查指引，维修记录自动成文。',
      inputs: ['设备说明书、维修手册（PDF 或拍照）', '{src:equipment}', '现场人员描述的故障现象（文字、语音、照片）'],
      outputs: ['按可能性排序的排查步骤', '所需备件与工具清单', '规范化维修记录（自动生成）'],
      workflow: [['人工', '维修工描述故障现象并上传照片'], ['AI', '检索手册与历史记录，给出排查步骤并标注安全注意事项'], ['人工', '维修工执行并反馈结果，AI 追问下一步'], ['AI', '修复后自动生成维修记录'], ['人工', '资深师傅审核记录后入库，每月汇总高频故障与备件消耗']],
      review: ['涉及高压、带电、特种设备的操作只提示联系持证人员，不给操作步骤', '新增维修经验须资深师傅审核后才进入知识库'],
      acceptance: ['选 20 个历史故障案例盲测，排查步骤覆盖真实原因的比例写入验收单', '安全类问题 100% 触发转人工提示', '维修记录字段完整率不低于 95%'],
      metrics: ['平均故障排查时长', '同类故障重复发生次数'],
      risks: ['老师傅经验需安排 2–3 次访谈沉淀，需占用其工作时间'],
      work: [['设备清单与故障分类梳理', 'consult', [2, 3]], ['手册与维修记录整理入库', 'data', [4, 6]], ['排查问答与记录生成搭建', 'dev', [4, 6]], ['设备台账 / 工单数据对接', 'dev', [1, 3], 1], ['案例盲测与安全规则测试', 'qa', [2, 3]], ['维修班组培训', 'consult', [1, 1]]],
      usage: { calls: 300, tokens: 4000 }
    },
    {
      id: 'cs', name: '{cust}咨询应答智能体', cat: 'front', pains: ['cs'], sec: ['knowledge', 'review'],
      fit: { retail: 3, property: 3, edu: 3, health: 2, food: 2, service: 2, logistics: 2, mfg: 1, other: 2 }, minData: 1,
      oneLine: '只用审核过的知识作答，答不了的带摘要转人工。',
      inputs: ['{src:faq}', '{src:customers}', '{cust}在{channel}发来的咨询'],
      outputs: ['标准答复（附政策原文依据）', '无法回答或涉及投诉时的转人工工单与对话摘要', '每周高频问题与知识缺口清单'],
      workflow: [['人工', '{cust}在{channel}提问'], ['AI', '识别意图，只用已审核知识库作答并标注依据'], ['AI', '置信度低或涉及退款、投诉、个人信息时转人工，附对话摘要'], ['人工', '客服处理后把新问答提交审核'], ['人工', '主管每周审核新增问答并发布到知识库']],
      review: ['知识库新增或修改必须由主管审核后发布', '退款、赔偿、投诉类问题一律转人工，AI 不做任何承诺'],
      acceptance: ['准备 100 条真实历史问题测试集：可答问题答复正确率不低于 90%', '超出知识库范围的问题 100% 转人工，不编造答案', '转人工时摘要完整，客服无需重复询问'],
      metrics: ['首次响应时长', '转人工比例与原因分布'],
      risks: ['知识库需有专人维护，否则答案会过期'],
      work: [['咨询场景与话术梳理', 'consult', [2, 3]], ['常见问题与政策文档整理', 'data', [2, 4]], ['问答智能体搭建与边界规则', 'dev', [3, 5]], ['{channel}接入', 'dev', [2, 3], 1], ['100 题测试集验收', 'qa', [2, 3]], ['客服团队培训', 'consult', [1, 1]]],
      usage: { calls: 1500, tokens: 2500 }
    },
    {
      id: 'review', name: '评价与投诉响应智能体', cat: 'front', pains: ['review'], sec: ['cs', 'report'],
      fit: { food: 3, retail: 3, property: 2, health: 2, edu: 1 }, minData: 1,
      oneLine: '每天自动汇总评价，差评即时推送，回复草稿人工确认后发布。',
      inputs: ['各平台与渠道的{cust}评价、投诉（定时导出或人工粘贴）', '{unit}对应表与负责人', '回复规范与补偿政策'],
      outputs: ['每条评价的情绪、问题类型、涉及{unit}标注', '按品牌语气生成的回复草稿', '周度问题聚类（产品、服务、环境等）'],
      workflow: [['系统', '每日汇总新增评价与投诉'], ['AI', '分类打标，识别差评与紧急投诉'], ['AI', '生成回复草稿，差评同步推送{unit}负责人'], ['人工', '{unit}负责人或运营确认、修改后发布回复'], ['AI', '每周一生成问题聚类周报，跟踪整改']],
      review: ['所有回复须人工确认后才发布', '涉及食品安全、人身伤害的投诉立即升级给负责人，不自动回复'],
      acceptance: ['200 条历史评价测试：问题分类与人工标注一致率达到约定线（建议不低于 85%）', '紧急投诉识别召回 100%', '回复草稿可直接使用的比例由运营抽检确认'],
      metrics: ['差评首次回复时长', '同类问题重复出现次数'],
      risks: ['部分平台不提供评价导出接口，需人工每日粘贴'],
      work: [['评价渠道与回复规范梳理', 'consult', [1, 2]], ['历史评价标注样本', 'data', [2, 3]], ['分类与回复生成搭建', 'dev', [3, 5]], ['评价导入与推送通知', 'dev', [2, 3], 1], ['标注一致性测试', 'qa', [1, 2]], ['{unit}负责人与运营培训', 'consult', [1, 1]]],
      usage: { calls: 600, tokens: 1500 }
    },
    {
      id: 'forecast', name: '订货备料建议智能体', cat: 'insight', pains: ['forecast'], sec: ['report'],
      fit: { food: 3, retail: 3, mfg: 2 }, minData: 2,
      oneLine: '每晚按销量、天气、活动生成分{unit}订货建议，负责人早上确认。',
      inputs: ['{src:sales}', '库存与订货记录', '节假日、天气与{unit}活动日历'],
      outputs: ['次日 / 次周分{unit}分品类建议订货量（给出区间）', '临期与积压预警', '建议量与实际销量的差异复盘表'],
      workflow: [['系统', '每晚自动汇总当日销售与库存'], ['AI', '统计模型给出基础预测，AI 结合活动与天气写出调整理由'], ['人工', '{unit}负责人早上确认或修改建议订货量'], ['人工', '采购汇总下单'], ['系统', '每周对比建议、实际销售与报损，调整参数']],
      review: ['订货量由{unit}负责人最终确认，AI 建议仅供参考', '新品与促销品前 4 周不做自动建议，只给历史参考'],
      acceptance: ['用最近 8 周数据回测，向双方展示建议量与实际销量的偏差分布并确认可接受范围', '每日建议在约定时间前生成的成功率不低于 99%', '负责人的每次修改均可追溯'],
      metrics: ['订货决策耗时', '报损与缺货记录（上线前先测基线）'],
      risks: ['销售历史不足 6 个月时预测参考价值有限', '预测结果受突发事件影响，不能替代人工判断'],
      work: [['品类与订货流程梳理', 'consult', [2, 3]], ['销售与库存数据清洗', 'data', [4, 6]], ['预测模型与建议生成', 'dev', [5, 8]], ['销售数据定时对接', 'dev', [2, 4], 1], ['8 周回测与试点', 'qa', [3, 4]], ['{unit}负责人培训', 'consult', [1, 1]]],
      usage: { calls: 300, tokens: 5000 }
    },
    {
      id: 'training', name: '岗位培训陪练智能体', cat: 'ops', pains: ['training'], sec: ['knowledge'],
      fit: { food: 3, retail: 3, property: 2, health: 2, mfg: 2, edu: 1, other: 1 }, minData: 0,
      oneLine: '把 SOP 拆成学习卡片和情景陪练，主管随时看新人薄弱点。',
      inputs: ['{src:sop}', '岗位考核要求', '老员工常见问题与经验'],
      outputs: ['按岗位拆分的学习卡片与随堂测验', '情景对话陪练（如{cust}投诉、突发状况）', '员工学习进度与薄弱点报告'],
      workflow: [['人工', '整理 SOP，按岗位拆为知识点'], ['AI', '生成学习卡片与测验题'], ['人工', '培训负责人审核题库与陪练剧本'], ['AI', '新员工手机端学习与情景陪练，记录错题并推送补学'], ['人工', '主管查看进度，结合实操考核决定上岗']],
      review: ['题库与陪练剧本须培训负责人审核后上线', '上岗资格以人工实操考核为准'],
      acceptance: ['覆盖至少 2 个核心岗位的全部 SOP 条目', '题目与 SOP 原文一致性抽检无事实错误', '主管可查看每名新员工的学习进度与薄弱点'],
      metrics: ['新员工独立上岗所需天数', 'SOP 抽查不合格项'],
      risks: ['SOP 本身过时会被放大，需先由业务负责人确认版本'],
      work: [['岗位与 SOP 梳理', 'consult', [2, 3]], ['SOP 拆分与题库整理', 'data', [2, 4]], ['学习卡片与陪练搭建', 'dev', [3, 5]], ['员工端入口与账号', 'dev', [1, 2], 1], ['题库审核与试学', 'qa', [2, 2]], ['培训负责人带教', 'consult', [1, 1]]],
      usage: { calls: 800, tokens: 2000 }
    },
    {
      id: 'ticket', name: '报修工单分派智能体', cat: 'ops', pains: ['ticket'], sec: ['maint', 'cs'],
      fit: { property: 3, logistics: 2, health: 1, other: 1 }, minData: 0,
      oneLine: '报修消息自动变成结构化工单，按片区技能给出派单建议，超时提醒。',
      inputs: ['{cust}通过{channel}发来的报修（文字、语音、照片）', '维修人员技能、片区与排班表', '{src:tickets}'],
      outputs: ['结构化工单（位置、类型、紧急程度、照片）', '派单建议（人员、预计上门时段）', '超时预警与日报'],
      workflow: [['人工', '{cust}在{channel}发起报修'], ['AI', '识别位置、问题类型与紧急程度，缺项自动追问'], ['AI', '按片区、技能和在手工单数生成派单建议'], ['人工', '客服或主管一键确认派单，维修工手机接单'], ['AI', '完工拍照回传后生成回访话术，超时工单提醒主管']],
      review: ['派单由客服或主管确认；漏水、电梯困人、燃气等紧急类型直接电话通知值班负责人', '{cust}个人信息仅在工单内可见'],
      acceptance: ['100 条历史报修测试：类型与紧急程度识别正确率不低于 90%', '紧急类型识别召回 100%，并触发电话通知流程', '每张工单从受理到完工的状态全程可查'],
      metrics: ['报修受理到派单时长', '漏单与超时工单数量'],
      risks: ['维修人员需习惯手机接单，首月需主管督促'],
      work: [['报修流程与工种梳理', 'consult', [2, 3]], ['历史报修与人员技能表整理', 'data', [2, 4]], ['工单识别与派单规则搭建', 'dev', [4, 6]], ['{channel}接入与工单看板', 'dev', [2, 4], 1], ['历史工单回测与试运行', 'qa', [2, 3]], ['客服与维修班组培训', 'consult', [1, 1]]],
      usage: { calls: 700, tokens: 2000 }
    },
    {
      id: 'billing', name: '收费催缴与对账助手', cat: 'back', pains: ['billing'], sec: ['docs', 'report'],
      fit: { property: 3, service: 2, edu: 2, other: 1 }, minData: 1,
      oneLine: '流水自动匹配应收，分层生成催缴提醒，财务只看差异。',
      inputs: ['{src:finance}', '银行与支付平台流水', '催缴规范与话术'],
      outputs: ['自动对账结果与差异清单', '分层催缴名单与提醒文案草稿', '收缴进度周报'],
      workflow: [['人工', '每周导入应收明细与银行流水'], ['AI', '辅助匹配实收，标出差异与疑似错账'], ['AI', '按欠费时长和金额分层，生成催缴名单与提醒草稿'], ['人工', '财务或管家审核后通过{channel}发送'], ['系统', '回款自动核销，异议转人工处理']],
      review: ['对账差异须财务人工确认后才调整账目', '催缴文案须合规审核，不含威胁性表述，发送前人工确认'],
      acceptance: ['用 1 个月历史数据回测：自动匹配结果经财务复核无错配', '差异清单覆盖全部未匹配流水', '催缴文案模板经负责人或法务审核通过'],
      metrics: ['月度对账耗时', '催缴提醒发送及时性'],
      risks: ['银行流水摘要不规范时需人工补充匹配规则'],
      work: [['收费与对账流程梳理', 'consult', [2, 2]], ['应收与流水数据整理', 'data', [3, 5]], ['对账匹配与催缴文案搭建', 'dev', [4, 6]], ['财务数据导入导出', 'dev', [2, 3], 1], ['历史月份回测', 'qa', [2, 3]], ['财务与管家培训', 'consult', [1, 1]]],
      usage: { calls: 300, tokens: 3000 }
    },
    {
      id: 'docs', name: '单据识别录入与审核助手', cat: 'back', pains: ['docs'], sec: ['billing', 'quote'],
      fit: { service: 3, logistics: 3, mfg: 2, health: 2, other: 1 }, minData: 0,
      oneLine: '单据拍照即结构化入账，规则校验高亮异常，经办人只核对关键字段。',
      inputs: ['合同、发票、运单、送货单等扫描件或照片', '字段模板与审核规则（金额、日期、抬头等）', '{src:customers}'],
      outputs: ['结构化字段（自动填入台账或系统）', '规则校验结果与异常高亮', '合同关键条款摘要（付款节点、违约条款）'],
      workflow: [['人工', '上传或批量扫描单据'], ['AI', '识别字段并按模板结构化'], ['系统', '规则校验金额、日期、抬头一致性'], ['人工', '经办人核对高亮字段后确认入账'], ['系统', '月末生成录入量与异常统计']],
      review: ['金额、税号等关键字段 100% 人工核对后入账', '合同条款摘要仅作阅读辅助，以合同原文为准'],
      acceptance: ['抽检 200 张单据：关键字段识别正确率不低于 97%', '对人为制造的 20 个错误样例，规则校验全部检出', '录入结果可导出为现有台账格式'],
      metrics: ['单张单据处理时长', '录入差错数'],
      risks: ['手写单据识别率较低，需规定拍照规范'],
      work: [['单据类型与字段模板梳理', 'consult', [1, 2]], ['样本单据收集与标注', 'data', [2, 4]], ['识别抽取与校验规则搭建', 'dev', [4, 6]], ['台账 / 系统导入对接', 'dev', [2, 3], 1], ['200 张样本验收', 'qa', [2, 3]], ['经办人培训', 'consult', [1, 1]]],
      usage: { calls: 1200, tokens: 2500 }
    },
    {
      id: 'report', name: '经营周报生成智能体', cat: 'insight', pains: ['report'], sec: ['forecast', 'review'],
      fit: { retail: 2, food: 2, mfg: 2, service: 2, logistics: 2, property: 2, edu: 2, health: 2, other: 2 }, minData: 1,
      oneLine: '程序算数，AI 写解读，每周固定时间出周报并支持追问。',
      inputs: ['{src:sales}', '{src:finance}', '各部门或{unit}提交的周工作要点'],
      outputs: ['固定格式经营周报（关键指标、环比、异常说明）', '指标异常的追问清单', '管理层可直接提问的数据问答'],
      workflow: [['系统', '每周自动汇总各数据源到统一指标表'], ['系统', '程序计算指标，AI 只负责文字解读与异常说明'], ['人工', '部门负责人补充异常原因'], ['人工', '管理者审阅定稿后分发'], ['AI', '支持管理层对周报内容追问']],
      review: ['所有数字由程序计算并可追溯到原始表格，AI 不生成数字', '周报发布前由经营负责人审阅'],
      acceptance: ['连续 4 周试运行，周报数字与原始数据核对 100% 一致', '周报在约定时间自动生成', '指标口径文档经双方签字确认'],
      metrics: ['周报编制耗时', '数据口径争议次数'],
      risks: ['各部门指标口径不一致时需先统一定义'],
      work: [['指标口径与周报模板梳理', 'consult', [2, 3]], ['多来源数据汇总清洗', 'data', [3, 5]], ['指标计算与解读生成', 'dev', [3, 5]], ['数据源定时对接', 'dev', [2, 3], 1], ['4 周并行试运行', 'qa', [2, 3]], ['管理层使用培训', 'consult', [1, 1]]],
      usage: { calls: 120, tokens: 8000 }
    },
    {
      id: 'marketing', name: '营销内容生成智能体', cat: 'front', pains: ['marketing'], sec: ['review'],
      fit: { retail: 3, food: 3, edu: 3, health: 1, other: 1 }, minData: 0,
      oneLine: '按品牌语气批量出多平台文案，自动拦截广告法禁用词。',
      inputs: ['产品、服务资料与卖点', '品牌语气与禁用词清单', '活动日历与历史高互动内容'],
      outputs: ['多平台文案草稿（朋友圈、小红书、社群）', '活动海报文字与短视频脚本要点', '月度发布日历'],
      workflow: [['人工', '运营填写活动简报'], ['AI', '按品牌语气生成多版本文案'], ['系统', '合规检查：广告法禁用词、夸大表述自动拦截'], ['人工', '运营挑选修改后发布'], ['系统', '记录互动数据，供下次生成参考']],
      review: ['发布前人工审核；涉及价格、功效、资质的表述须负责人确认', 'AI 生成的图片、视频按《人工智能生成合成内容标识办法》加标识'],
      acceptance: ['禁用词测试集 50 条拦截率 100%', '运营评审：约定比例的草稿小改后可用', '全部生成内容留档可追溯'],
      metrics: ['单次活动内容准备时长', '内容审核退回次数'],
      risks: ['生成内容同质化，需定期更新素材库'],
      work: [['品牌语气与内容规范梳理', 'consult', [1, 2]], ['素材与历史内容整理', 'data', [1, 2]], ['文案生成与合规检查搭建', 'dev', [3, 4]], ['内容日历与审核流', 'dev', [1, 2], 1], ['禁用词与质量评审', 'qa', [1, 2]], ['运营培训', 'consult', [1, 1]]],
      usage: { calls: 500, tokens: 2000 }
    },
    {
      id: 'schedule', name: '排班调度建议智能体', cat: 'ops', pains: ['schedule'], sec: ['forecast'],
      fit: { food: 3, edu: 3, logistics: 3, health: 3, retail: 2, property: 1 }, minData: 1,
      oneLine: '规则引擎出排班草案，AI 解释冲突并推荐替补，主管确认发布。',
      inputs: ['员工可用时间、技能与工时规则', '{src:sales}（用于判断客流或业务量）', '请假与调班申请'],
      outputs: ['下周排班 / 排课草案', '冲突与超时预警（连续工时、技能缺口）', '调班申请的替补建议'],
      workflow: [['系统', '每周汇总业务量预期与员工可用时间'], ['系统', '规则引擎生成草案，AI 解释排法与冲突'], ['人工', '主管调整并确认'], ['AI', '发布到员工端，调班申请时推荐替补'], ['人工', '主管审批调班']],
      review: ['排班结果须主管确认后发布', '劳动工时规则作为硬约束，任何建议不得突破'],
      acceptance: ['用过去 4 周需求生成草案，硬约束违规为 0', '主管调整次数双方记录对比', '调班替补建议均满足技能要求'],
      metrics: ['排班编制耗时', '临时调班次数'],
      risks: ['员工可用时间需按时填报，否则草案质量下降'],
      work: [['排班规则与约束梳理', 'consult', [2, 3]], ['员工技能与历史排班整理', 'data', [2, 3]], ['排班求解与解释生成', 'dev', [5, 7]], ['员工端发布与审批', 'dev', [2, 3], 1], ['4 周回测', 'qa', [2, 3]], ['主管培训', 'consult', [1, 1]]],
      usage: { calls: 200, tokens: 4000 }
    },
    {
      id: 'knowledge', name: '内部制度知识库问答', cat: 'back', pains: ['knowledge'], sec: ['training', 'cs'],
      fit: { service: 3, mfg: 2, health: 2, edu: 2, other: 2, logistics: 1, property: 1 }, minData: 0,
      oneLine: '员工问制度流程，答案附原文出处，越权内容自动拒答。',
      inputs: ['{src:sop}（制度、流程、模板）', '历史内部问答记录', '文档权限分级表'],
      outputs: ['附原文出处的答案', '找不到答案时的责任人指引', '文档过期与冲突提醒'],
      workflow: [['人工', '收集制度文档，按部门与权限分级'], ['系统', '文档切分入库，标记版本与生效日期'], ['AI', '员工提问，AI 回答并附原文出处'], ['人工', '无法回答时转对应负责人，答案沉淀回知识库'], ['系统', '每季度提醒文档负责人复核过期内容']],
      review: ['只基于已入库文档作答，无依据时明确回复“未找到”', '人事、薪酬等敏感文档按权限隔离'],
      acceptance: ['80 题测试集：答案附出处且与原文一致的比例不低于 90%', '越权问题 100% 拒答', '新文档上传后 1 个工作日内可被检索'],
      metrics: ['员工查找制度的平均耗时', '重复咨询行政人事的次数'],
      risks: ['文档版本混乱时需先清理，否则会给出过期答案'],
      work: [['文档盘点与权限设计', 'consult', [1, 2]], ['文档清洗与切分入库', 'data', [3, 5]], ['问答与权限控制搭建', 'dev', [3, 5]], ['办公软件入口接入', 'dev', [1, 2], 1], ['80 题测试', 'qa', [1, 2]], ['管理员培训', 'consult', [1, 1]]],
      usage: { calls: 800, tokens: 3000 }
    }
  ];

  var CATS = { front: '前台服务', ops: '运营执行', back: '后台事务', insight: '经营洞察' };

  /* 本地诊断规则（报告附录与界面"诊断规则"面板共用） */
  var RULES = [
    { id: 'R01', group: '推荐', title: '痛点优先', text: '第 1、2、3 位痛点分别计 50、36、24 分；只匹配模板的次要痛点时计 10 分。' },
    { id: 'R02', group: '推荐', title: '一句话描述识别', text: '补充描述中的关键词映射为痛点（如“派单、漏单”→报修工单），排在已选痛点之后，每命中一个模板 +12 分。' },
    { id: 'R03', group: '推荐', title: '行业适配', text: '模板对行业的适配度分 0–3 级，每级 6 分。' },
    { id: 'R04', group: '推荐', title: '数据门槛', text: '数据基础每低于模板要求一级扣 10 分；入选后自动补“数据整理”人天。' },
    { id: 'R05', group: '推荐', title: '三项差异化', text: '痛点已被前序建议覆盖的模板扣 25 分，同类型（前台 / 运营 / 后台 / 洞察）扣 8 分，保证三项各有侧重。' },
    { id: 'R06', group: '方案', title: '纸质数据', text: '数据以纸质为主时，每项建议前置“拍照 / 扫描结构化录入”步骤，增加 2–5 数据人天。' },
    { id: 'R07', group: '方案', title: '表格分散', text: '数据分散在表格中时，增加“表格清洗与字段统一”2–3 数据人天。' },
    { id: 'R08', group: '方案', title: '已有接口', text: '系统有接口时，对接类任务人天按 70% 计。' },
    { id: 'R09', group: '方案', title: '无业务系统', text: '没有业务系统时，对接任务改为“轻量表单 / 企业微信入口”，按 1–2 人天计。' },
    { id: 'R10', group: '方案', title: '无专人维护', text: '无 IT 人员时采用托管方式：每项增加首 3 个月运维托管 2–4 人天，培训多 1 天。' },
    { id: 'R11', group: '方案', title: '兼职管理员', text: '有兼职 IT 时，每项增加 1 天管理员带教，便于后续自行维护知识与规则。' },
    { id: 'R12', group: '方案', title: '甲方共建', text: '有专职团队时，开发人天按 85% 计，甲方承担部分数据准备与日常运维。' },
    { id: 'R13', group: '方案', title: '云端脱敏', text: '数据可上云但须脱敏时，发送模型前自动替换姓名、电话、金额，每项增加 1–2 开发人天。' },
    { id: 'R14', group: '方案', title: '私有化部署', text: '数据不能出公司时，增加共通“本地推理环境”4–6 运维人天与服务器月租，每项加 1–2 天部署适配，不再计云端模型费。' },
    { id: 'R15', group: '方案', title: '首次接触 AI', text: '团队基本没用过 AI 时，首期加入 1–2 天全员 AI 入门工作坊。' },
    { id: 'R16', group: '价格', title: '规模用量', text: '月调用量 = 模板基准量 × 规模系数（20 人以内 0.4，21–100 人 1，101–300 人 2.2，301 人及以上 4）。301 人及以上数据与测试各 +1 人天。' },
    { id: 'R17', group: '价格', title: '价格公式', text: '建设费 = Σ（人天 × 角色单价），下限用人天下限 × 单价下限，上限用人天上限 × 单价上限；另加项目管理与风险预留；首年运行费 = 月运行费 × 12。' },
    { id: 'R18', group: '价格', title: '超预算分期', text: '以首年投入的区间中值粗排各期，签约前按区间上限核对。中值累加超出预算时尝试分期（最多 3 期，余项另行核准预算）；区间上限超预算时提示签约锁定范围。单项即超预算时首期只做试点范围的 MVP（去掉系统对接；数据、开发人天按 50%，测试、运维按 60%，咨询按 70%），其余部分进入下一期完善。' },
    { id: 'R19', group: '价格', title: '工期折算', text: '建设周数下限 = 人天下限 ÷ 8，上限 = 人天上限 ÷ 6（约 1.5 人并行），另加 2 周试运行；同期各项错开 2 周启动。首期上线超出期望时提示收窄范围。' },
    { id: 'R20', group: '边界', title: '不承诺收益', text: '报告只给验收标准与“上线前先测基线”的观察指标，不输出任何收益、节省或增长数字。' }
  ];

  /* 样例报告固定出具日期，保证 samples/ 与引擎重算逐字节一致 */
  var SAMPLE_DATE = '2026-12-18';

  /* 三家虚构样例企业（名称、数据均为虚构） */
  var SAMPLES = [
    {
      key: 'hanjiang',
      file: '样例1_汉江精工零部件.html',
      short: '汉江精工',
      desc: '制造 · 180 人 · ERP 可导出',
      answers: {
        company: { name: '汉江精工零部件有限公司', industry: 'mfg', industryText: '' },
        size: 'm',
        pains: ['quote', 'qc', 'maint'],
        painNote: '两位老师傅明年退休，设备故障没人会修；报价全靠销售经理一个人算，旺季要排队。',
        systems: ['erp', 'excel', 'wechat'],
        data: 'system',
        team: 'part',
        aiUse: 'personal',
        budget: { tier: 'b3', custom: null },
        timeline: 't3',
        compliance: 'mask'
      }
    },
    {
      key: 'chuwei',
      file: '样例2_楚味小馆餐饮连锁.html',
      short: '楚味小馆',
      desc: '餐饮连锁 · 12 家门店 · 无 IT',
      answers: {
        company: { name: '楚味小馆餐饮连锁', industry: 'food', industryText: '' },
        size: 'm',
        pains: ['forecast', 'review', 'training'],
        painNote: '店长每晚凭感觉订货，周末常缺货、平日又报损；新店员流动快，出品标准走样。',
        systems: ['pos', 'wechat', 'excel'],
        data: 'excel',
        team: 'none',
        aiUse: 'personal',
        budget: { tier: 'b2', custom: null },
        timeline: 't1',
        compliance: 'cloud'
      }
    },
    {
      key: 'guanggu',
      file: '样例3_光谷邻里物业服务.html',
      short: '光谷邻里物业',
      desc: '物业 · 95 人 · 纸质为主',
      answers: {
        company: { name: '光谷邻里物业服务有限公司', industry: 'property', industryText: '' },
        size: 's',
        pains: ['ticket', 'billing', 'cs'],
        painNote: '业主在 30 多个微信群里报修，经常漏单；物业费催缴靠管家挨家打电话。',
        systems: ['wechat', 'excel'],
        data: 'paper',
        team: 'none',
        aiUse: 'never',
        budget: { tier: 'b1', custom: null },
        timeline: 't3',
        compliance: 'mask'
      }
    }
  ];

  var api = {
    INDUSTRIES: INDUSTRIES, SIZES: SIZES, PAINS: PAINS, SYSTEMS: SYSTEMS, DATA_LEVELS: DATA_LEVELS,
    TEAMS: TEAMS, AI_USE: AI_USE, BUDGETS: BUDGETS, TIMELINES: TIMELINES, COMPLIANCE: COMPLIANCE,
    QUESTIONS: QUESTIONS, DEFAULT_RATES: DEFAULT_RATES, SOURCES: SOURCES, TEMPLATES: TEMPLATES,
    CATS: CATS, RULES: RULES, SAMPLES: SAMPLES, SAMPLE_DATE: SAMPLE_DATE
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DiagData = api;
})(typeof window !== 'undefined' ? window : globalThis);
