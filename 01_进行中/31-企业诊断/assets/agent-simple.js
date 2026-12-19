/* SAIG 2026 双视图极简对话前台 · 知序企业 AI 快速诊断（纯离线 / 严格 CSP 兼容） */
(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__SAIG_SIMPLE_LOADED__) return;
  window.__SAIG_SIMPLE_LOADED__ = true;

  var D = window.DiagData;
  var E = window.DiagEngine;
  var R = window.DiagReport;
  if (!D || !E || !R) return;

  var esc = R.esc;

  /* ---------- 1. URL 参数与演示兼容 ---------- */
  function readUrlFlag(name) {
    try {
      var q = new URLSearchParams(window.location.search || '');
      if (q.has(name)) return q.get(name);
      var h = window.location.hash || '';
      var idx = h.indexOf('?');
      var raw = idx >= 0 ? h.slice(idx + 1) : (h.startsWith('#') ? h.slice(1) : h);
      if (raw.indexOf('=') >= 0) {
        var hq = new URLSearchParams(raw);
        if (hq.has(name)) return hq.get(name);
      }
    } catch (err) {}
    return null;
  }

  function shouldStartInPro() {
    var search = window.location.search || '';
    var hash = window.location.hash || '';
    var combo = search + '&' + hash;
    if (/(?:^|[?&#])(autodemo=1|manual=1|embed(?:=1|&|$)|mode=pro|pro=1)/i.test(combo)) return true;
    if (readUrlFlag('autodemo') === '1' || readUrlFlag('manual') === '1' || readUrlFlag('pro') === '1' || readUrlFlag('mode') === 'pro') return true;
    return false;
  }

  /* ---------- 2. 三个虚构企业快捷场景 ---------- */
  var PRESETS = [
    {
      id: 'preset-mfg',
      tag: '制造业 · 160 人',
      name: '鄂东精密齿轮厂',
      meta: '报价慢 / 纸质质检 / 设备维保 / 预算 20 万',
      text: '我们是鄂东精密齿轮厂，做机械零部件加工的，目前大概 160 人。眼下最头疼的是报价全靠销售经理算非常慢，质检记录还是纸质拍照，两位老师傅明年退休设备故障没人会修。日常主要用 ERP 和 Excel，有 1 名兼职 IT，预算 20 万左右，希望 3 个月内看到效果，客户信息需要脱敏后再用云端服务。'
    },
    {
      id: 'preset-food',
      tag: '餐饮连锁 · 14 门店',
      name: '荆楚鲜面馆连锁',
      meta: '经验订货 / 差评回复 / 培训走样 / 预算 10 万',
      text: '荆楚鲜面馆连锁，14 家门店约 140 人，用收银系统和微信群，没有专职 IT，数据主要散在表格和聊天记录里。每天店长凭感觉订货经常缺货又报损，美团差评回复也不及时，新员工流动性大 SOP 执行走样。今年预算 10 万左右，希望 1 个月内先试点上线一个，可以使用国内合规云端服务。'
    },
    {
      id: 'preset-prop',
      tag: '社区物业 · 80 人',
      name: '东湖云庭物业服务',
      meta: '微信报修漏单 / 人工催缴 / 纸质台账 / 5 万以内',
      text: '东湖云庭物业服务有限公司，管 4 个小区大约 80 人。业主全在微信群里报修经常漏单，物业费催缴靠管家逐户打电话对账很累，以前主要是纸质台账，团队没怎么用过 AI，也没有专职 IT。预算 5 万元以内，3 个月内上线，业主手机号等需要先脱敏再用云端服务。'
    }
  ];

  /* ---------- 3. 自然语言 10 维抽取规则引擎（离线纯规则） ---------- */
  var EXTRA_IND_KW = {
    mfg: ['齿轮', '机加工', '注塑', '汽配', '纺织', '印刷', '化工', '铸造', '金属', '精密', '装配', '流水线', '车间'],
    food: ['食堂', '西餐', '烧烤', '快餐', '面馆', '湘菜', '川菜', '粤菜', '饮品', '外卖', '门店堂食', '点餐'],
    retail: ['百货', '美妆', '零食', '生鲜', '专卖店', '商超', '加盟店', '零售店'],
    property: ['小区', '业主', '写字楼', '园区', '物业费', '保洁', '保安', '安保', '业委会'],
    service: ['税务', '审计', '记账', '猎头', '人力外包', '广告公司', '法务', '顾问', '财税代理'],
    logistics: ['专线', '车队', '分拣', '供应链', '干线', '干线运输', '发货', '仓库'],
    health: ['牙医', '医美', '药房', '药店', '理疗', '护理', '住院', '门诊'],
    edu: ['托育', '考研', '职业培训', '少儿', '研学', '托管', '招生', '教务']
  };

  var EXTRA_PAIN_KW = {
    quote: ['算成本', '做预算单', '报价单', '核价慢', '报价靠'],
    qc: ['品控', '良率', '抽检', '质检拍照', '不合格品'],
    maint: ['机器坏', '检修', '维修经验', '设备维护', '修设备'],
    cs: ['回复不过来', '咨询太多', '客服压力', '问来问去', '解答'],
    review: ['美团', '大众点评', '差评多', '客诉', '差评回复'],
    forecast: ['备货', '进货', '积压', '临期', '报废', '缺料'],
    training: ['带新人', '流动性大', '标准走样', '操作不规范', '老带新'],
    ticket: ['工单乱', '漏修', '派工', '维修单', '报事'],
    billing: ['催费', '物业费', '收款', '未交', '账单核对'],
    docs: ['审合同', '录单', '手抄', '单子多', '发票整理', '报销单'],
    report: ['做周报', '做月报', '汇总数据', '出报表', '盘点表'],
    marketing: ['写推广', '发圈', '招揽', '种草', '内容慢'],
    schedule: ['排班表', '调班', '排课表', '班次', '轮休'],
    knowledge: ['查手册', '翻文件', '制度不清', '找资料慢', '问行政']
  };

  var SYS_KW = [
    { id: 'erp', kw: ['ERP', 'erp', '用友', '金蝶', 'SAP', 'sap', '进销存', '管家婆'] },
    { id: 'pos', kw: ['收银', '点单', 'POS', 'pos', '美团收银', '客如云', '二维火'] },
    { id: 'crm', kw: ['CRM', 'crm', '会员系统', '有赞', '客情'] },
    { id: 'oa', kw: ['OA', 'oa', '钉钉', '飞书', '泛微', '致远'] },
    { id: 'mes', kw: ['MES', 'mes', '设备管理', 'WMS', 'wms'] },
    { id: 'ticket', kw: ['工单系统', '物业系统', '报修系统'] },
    { id: 'finance', kw: ['财务软件', '会计软件', '金蝶云星辰', '账套'] },
    { id: 'excel', kw: ['Excel', 'excel', 'EXCEL', 'WPS', 'wps', '表格', '电子表'] },
    { id: 'wechat', kw: ['企业微信', '企微', '微信群', '微信'] },
    { id: 'none', kw: ['没有系统', '无系统', '基本没用软件', '纯手工', '全靠纸'] }
  ];

  function cleanCompanyCandidate(raw) {
    return String(raw || '')
      .replace(/^[\s：:，,。、“"']+|[\s：:，,。、“"']+$/g, '')
      .replace(/^(?:我们是|我是|本公司是|企业名称为|公司叫|叫|位于[^，。]{1,8}的)/, '')
      .trim()
      .slice(0, 40);
  }

  function extractCompanyName(text) {
    var t = String(text || '').trim();
    if (!t) return '';
    var mLabel = /(?:企业名称|公司名称|企业简称|单位名称|公司)[：:\s]+([^\n，,。；;]{2,28})/.exec(t);
    if (mLabel && mLabel[1]) {
      var c0 = cleanCompanyCandidate(mLabel[1]);
      if (c0.length >= 2) return c0;
    }
    var mIntro = /(?:我们是|我是|本公司叫|公司叫|帮我诊断一下|诊断)\s*([^\n，,。；;]{2,24}?)(?:[，,。；;\s]|$)/.exec(t);
    if (mIntro && mIntro[1]) {
      var c1 = cleanCompanyCandidate(mIntro[1]);
      if (c1.length >= 2 && !/^(做|搞|一家|一个|目前|大概)/.test(c1)) return c1;
    }
    var mOrg = /([\u4e00-\u9fa5A-Za-z0-9·]{2,20}(?:有限责任公司|股份有限公司|有限公司|集团公司|集团|机械厂|加工厂|齿轮厂|包装厂|电子厂|配件厂|工厂|门店连锁|餐饮连锁|连锁|小馆|餐厅|饭店|面馆|物业服务|物业|社区服务|诊所|口腔|医院|事务所|律所|学校|培训中心|工作室))/.exec(t);
    if (mOrg && mOrg[1]) return cleanCompanyCandidate(mOrg[1]);
    var firstPart = t.split(/[，,。；;\n]/)[0].trim();
    if (firstPart.length >= 2 && firstPart.length <= 16 && !/(大概|目前|现在|预算|痛点|问题|我们|人|系统|AI)/.test(firstPart)) {
      return cleanCompanyCandidate(firstPart);
    }
    return '';
  }

  function extractIndustry(text, companyName) {
    var combo = String(text || '') + ' ' + String(companyName || '');
    var best = E.detectIndustry(combo);
    if (best !== 'other') return best;
    var topId = 'other', topScore = 0;
    Object.keys(EXTRA_IND_KW).forEach(function (id) {
      var hit = 0;
      EXTRA_IND_KW[id].forEach(function (k) { if (combo.indexOf(k) >= 0) hit++; });
      if (hit > topScore) { topScore = hit; topId = id; }
    });
    if (topId !== 'other') return topId;
    var rawInd = D.INDUSTRIES.find(function (x) { return x.id !== 'other' && combo.indexOf(x.label.slice(0, 2)) >= 0; });
    return rawInd ? rawInd.id : '';
  }

  function extractSize(text) {
    var t = String(text || '');
    if (/20\s*人(?:以内|以下)|不到\s*20\s*人|十几个?人|几个人|小团队|夫妻店/.test(t)) return 'xs';
    if (/301\s*人(?:以上|及以上)|300\s*(?:多|余)?人以上|上千人|几百上千|五百人|800\s*人|1000\s*人/.test(t)) return 'l';
    var mNum = /(\d{1,5})\s*(?:多|余|来|左右)?\s*(?:名员工|位员工|名同事|位|名|人)/.exec(t);
    if (mNum) {
      var n = Number(mNum[1]);
      if (n > 0) {
        if (n <= 20) return 'xs';
        if (n <= 100) return 's';
        if (n <= 300) return 'm';
        return 'l';
      }
    }
    if (/一两百人|上百人|百来人|两百人/.test(t)) return 'm';
    if (/几十人|三五十人|五六十人|七八十人/.test(t)) return 's';
    if (/几百人|三四百人|四五百人/.test(t)) return 'l';
    var mStore = /(\d{1,3})\s*家\s*(?:门店|分店|店)/.exec(t);
    if (mStore) {
      var est = Number(mStore[1]) * 10;
      if (est <= 20) return 'xs';
      if (est <= 100) return 's';
      if (est <= 300) return 'm';
      return 'l';
    }
    return '';
  }

  function extractPains(text) {
    var t = String(text || '');
    var scoreMap = {};
    var orderList = [];
    function bump(id, pts) {
      if (!scoreMap[id]) { scoreMap[id] = 0; orderList.push(id); }
      scoreMap[id] += pts;
    }
    E.detectPains(t).forEach(function (d) { bump(d.id, 10); });
    D.PAINS.forEach(function (p) {
      p.kw.forEach(function (k) {
        if (t.indexOf(k) >= 0) bump(p.id, 4);
      });
    });
    Object.keys(EXTRA_PAIN_KW).forEach(function (id) {
      EXTRA_PAIN_KW[id].forEach(function (k) {
        if (t.indexOf(k) >= 0) bump(id, 5);
      });
    });
    var sorted = orderList.slice().sort(function (a, b) {
      return scoreMap[b] - scoreMap[a];
    }).slice(0, 3);
    var note = t.replace(/\s+/g, ' ').trim().slice(0, 180);
    return { pains: sorted, painNote: note };
  }

  function extractSystems(text) {
    var t = String(text || '');
    var hits = [];
    SYS_KW.forEach(function (item) {
      for (var i = 0; i < item.kw.length; i++) {
        if (t.indexOf(item.kw[i]) >= 0) {
          if (hits.indexOf(item.id) < 0) hits.push(item.id);
          break;
        }
      }
    });
    if (hits.length > 1 && hits.indexOf('none') >= 0) {
      hits = hits.filter(function (x) { return x !== 'none'; });
    }
    return hits;
  }

  function extractDataLevel(text, systems) {
    var t = String(text || '');
    if (/API|api|接口|打通|数仓|数据仓库|BI\s*看板|中台/.test(t)) return 'api';
    if (/可导出|能导出|系统里|ERP\s*里|后台导出|系统沉淀/.test(t)) return 'system';
    if (/纸质|手写|口头|本子上|纸上|拍照录入|记账本/.test(t)) return 'paper';
    if (/散在.*表|表格|Excel|excel|聊天记录|微信群/.test(t)) return 'excel';
    if (Array.isArray(systems) && systems.some(function (s) { return ['erp', 'pos', 'crm', 'mes', 'ticket', 'finance'].indexOf(s) >= 0; })) {
      return 'system';
    }
    return '';
  }

  function extractTeam(text) {
    var t = String(text || '');
    if (/专职.*(?:IT|it|信息|数字|研发|技术)|信息部|数字化部门|研发团队|\d+\s*名?(?:开发|程序员|工程师)/.test(t)) return 'team';
    if (/兼职\s*(?:IT|it|技术|网管)|懂电脑|懂数据|1\s*名?(?:IT|it|技术)|行政兼职做表/.test(t)) return 'part';
    if (/没(?:有)?\s*(?:专职|专门)?\s*(?:IT|it|专人|技术)|无\s*(?:IT|it)|不懂技术|老板(?:自己)?管|没人维护/.test(t)) return 'none';
    return '';
  }

  function extractAiUse(text) {
    var t = String(text || '');
    if (/试点|采购过\s*AI|买过\s*AI|部署过|接入过\s*(?:大模型|AI)/.test(t)) return 'pilot';
    if (/自发用|自己用|个别员工|有人用\s*(?:AI|豆包|Kimi|DeepSeek|ChatGPT|大模型)|偶尔用/.test(t)) return 'personal';
    if (/没(?:怎么)?用过\s*AI|从没用过|基本没用|刚了解|没接触过\s*AI/.test(t)) return 'never';
    return '';
  }

  function extractBudget(text) {
    var t = String(text || '');
    if (/5\s*万(?:元)?(?:以内|以下)|不到\s*5\s*万|五万以内/.test(t)) return { tier: 'b1', custom: null };
    if (/5\s*[-–到~至]\s*15\s*万/.test(t)) return { tier: 'b2', custom: null };
    if (/15\s*[-–到~至]\s*40\s*万/.test(t)) return { tier: 'b3', custom: null };
    if (/40\s*万(?:元)?以上|50\s*万以上|80\s*万/.test(t)) return { tier: 'b4', custom: null };
    var mVal = /(?:预算|投入|经费|控制在|准备花|大概|约)[^\d\n]{0,8}(\d+(?:\.\d+)?)\s*万/.exec(t) || /(\d+(?:\.\d+)?)\s*万(?:元)?(?:左右|预算|上下)?/.exec(t);
    if (mVal) {
      var val = Number(mVal[1]);
      if (isFinite(val) && val > 0 && val < 10000) {
        return { tier: null, custom: Math.round(val * 10) / 10 };
      }
    }
    return null;
  }

  function extractTimeline(text) {
    var t = String(text || '');
    if (/1\s*个?月(?:内|以内)?|一个月|两三周|两周|三周|尽快|下个月|越快越好/.test(t)) return 't1';
    if (/3\s*个?月(?:内|以内)?|三个月|一季度|季度内|两三个月/.test(t)) return 't3';
    if (/半年|6\s*个?月|六个月|今年内|不着急/.test(t)) return 't6';
    return '';
  }

  function extractCompliance(text) {
    var t = String(text || '');
    if (/私有化|本地部署|不能出公司|不出内网|内网部署|绝不上云|本地服务器/.test(t)) return 'private';
    if (/脱敏|隐藏手机号|隐藏姓名|去掉电话|先处理隐私|客户信息.*敏感/.test(t)) return 'mask';
    if (/云端|合规云|国产大模型|SaaS|公有云|可以直接用大模型/.test(t)) return 'cloud';
    return '';
  }

  function parseNaturalText(text, currentAnswers) {
    var base = currentAnswers ? JSON.parse(JSON.stringify(currentAnswers)) : {};
    var hits = {};
    var name = extractCompanyName(text);
    if (name) {
      base.company = base.company || {};
      base.company.name = name;
      hits.companyName = true;
    }
    var ind = extractIndustry(text, (base.company && base.company.name) || name);
    if (ind) {
      base.company = base.company || {};
      base.company.industry = ind;
      hits.industry = true;
    }
    var size = extractSize(text);
    if (size) { base.size = size; hits.size = true; }

    var pRes = extractPains(text);
    if (pRes.pains.length) {
      base.pains = pRes.pains;
      hits.pains = true;
    }
    if (pRes.painNote && !base.painNote) {
      base.painNote = pRes.painNote;
    } else if (pRes.painNote && text.length > 10) {
      base.painNote = pRes.painNote;
    }

    var sys = extractSystems(text);
    if (sys.length) {
      base.systems = sys;
      hits.systems = true;
    }
    var dl = extractDataLevel(text, base.systems || sys);
    if (dl) { base.data = dl; hits.data = true; }
    var tm = extractTeam(text);
    if (tm) { base.team = tm; hits.team = true; }
    var ai = extractAiUse(text);
    if (ai) { base.aiUse = ai; hits.aiUse = true; }
    var bd = extractBudget(text);
    if (bd) { base.budget = bd; hits.budget = true; }
    var tl = extractTimeline(text);
    if (tl) { base.timeline = tl; hits.timeline = true; }
    var cp = extractCompliance(text);
    if (cp) { base.compliance = cp; hits.compliance = true; }

    return { answers: base, hits: hits };
  }

  function tryParseStructuredFile(fileName, content) {
    var lower = String(fileName || '').toLowerCase();
    var text = String(content || '');
    if (lower.endsWith('.json')) {
      try {
        var obj = JSON.parse(text);
        if (obj && typeof obj === 'object') {
          var flattened = Object.keys(obj).map(function (k) {
            var v = obj[k];
            return k + ': ' + (typeof v === 'object' ? JSON.stringify(v) : String(v));
          }).join('；');
          return flattened;
        }
      } catch (e) {}
    }
    return text.slice(0, 8000);
  }

  /* ---------- 4. 默认稳健补齐与状态判定 ---------- */
  function fillRobustDefaults(ans) {
    var a = JSON.parse(JSON.stringify(ans || {}));
    if (!a.company) a.company = {};
    if (!String(a.company.name || '').trim()) a.company.name = '待定企业';
    if (!E.byId(D.INDUSTRIES, a.company.industry)) {
      a.company.industry = E.detectIndustry((a.company.name || '') + ' ' + (a.painNote || '')) || 'other';
    }
    if (!E.byId(D.SIZES, a.size)) a.size = 's';
    if (!Array.isArray(a.pains) || !a.pains.length) {
      var opt = E.painOptions(a.company.industry);
      var firstPain = (opt.relevant[0] || D.PAINS[0]).id;
      a.pains = [firstPain];
    }
    if (!Array.isArray(a.systems) || !a.systems.length) a.systems = ['wechat', 'excel'];
    if (!E.byId(D.DATA_LEVELS, a.data)) {
      var hasBiz = a.systems.some(function (s) { return ['erp', 'pos', 'crm', 'oa', 'mes', 'ticket', 'finance'].indexOf(s) >= 0; });
      a.data = hasBiz ? 'system' : 'excel';
    }
    if (!E.byId(D.TEAMS, a.team)) a.team = 'part';
    if (!E.byId(D.AI_USE, a.aiUse)) a.aiUse = 'personal';
    if (!a.budget || (!a.budget.tier && !(Number(a.budget.custom) > 0))) a.budget = { tier: 'b2', custom: null };
    if (!E.byId(D.TIMELINES, a.timeline)) a.timeline = 't3';
    if (!E.byId(D.COMPLIANCE, a.compliance)) a.compliance = 'mask';
    return a;
  }

  function getMissingFollowups(ans) {
    var missing = [];
    if (!ans.company || !String(ans.company.name || '').trim() || !E.byId(D.INDUSTRIES, ans.company.industry)) {
      missing.push('company');
    }
    if (!E.isAnswered('pains', ans)) missing.push('pains');
    if (!E.isAnswered('budget', ans)) missing.push('budget');
    if (!E.isAnswered('compliance', ans)) missing.push('compliance');
    if (!E.isAnswered('size', ans)) missing.push('size');
    if (!E.isAnswered('timeline', ans)) missing.push('timeline');
    return missing;
  }

  function dimensionList(ans) {
    var c = ans.company || {};
    var indObj = E.byId(D.INDUSTRIES, c.industry);
    var sizeObj = E.byId(D.SIZES, ans.size);
    var painNames = (Array.isArray(ans.pains) ? ans.pains : []).map(function (id) {
      var p = E.byId(D.PAINS, id);
      return p ? p.label : '';
    }).filter(Boolean);
    var sysNames = (Array.isArray(ans.systems) ? ans.systems : []).map(function (id) {
      var s = E.byId(D.SYSTEMS, id);
      return s ? s.label : '';
    }).filter(Boolean);
    var dataObj = E.byId(D.DATA_LEVELS, ans.data);
    var teamObj = E.byId(D.TEAMS, ans.team);
    var aiObj = E.byId(D.AI_USE, ans.aiUse);
    var tlObj = E.byId(D.TIMELINES, ans.timeline);
    var compObj = E.byId(D.COMPLIANCE, ans.compliance);
    var budgetStr = '';
    if (ans.budget) {
      if (Number(ans.budget.custom) > 0) budgetStr = ans.budget.custom + ' 万元';
      else if (E.byId(D.BUDGETS, ans.budget.tier)) budgetStr = E.byId(D.BUDGETS, ans.budget.tier).label;
    }

    return [
      { key: '企业', val: String(c.name || '').trim() },
      { key: '行业', val: indObj ? indObj.label : '' },
      { key: '规模', val: sizeObj ? sizeObj.label : '' },
      { key: '痛点', val: painNames.length ? painNames.join(' / ') : (E.detectPains(ans.painNote).length ? '已从描述识别' : '') },
      { key: '工具', val: sysNames.join('、') },
      { key: '数据', val: dataObj ? dataObj.label : '' },
      { key: '运维', val: teamObj ? teamObj.label : '' },
      { key: 'AI 经验', val: aiObj ? aiObj.label : '' },
      { key: '预算', val: budgetStr },
      { key: '上线', val: tlObj ? tlObj.label : '' },
      { key: '合规', val: compObj ? compObj.label : '' }
    ];
  }

  /* ---------- 5. 全局状态与 DOM 构建 ---------- */
  var state = {
    mode: shouldStartInPro() ? 'pro' : 'simple',
    answers: {},
    result: null,
    isSample: false,
    attachments: [],
    startedAt: Date.now(),
    recognizing: false,
    recognition: null
  };

  var dom = {};

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function buildShell() {
    /* 1. 顶部模式切换胶囊 */
    var modeBar = el('div', 'saig-mode-bar');
    modeBar.setAttribute('role', 'tablist');
    modeBar.setAttribute('aria-label', '视图切换');

    var btnSimple = el('button', 'saig-mode-btn', '💬 老板极简对话');
    btnSimple.type = 'button';
    btnSimple.setAttribute('data-saig-mode', 'simple');

    var sep = el('span', 'saig-mode-sep', '⇄');

    var btnPro = el('button', 'saig-mode-btn', '🧭 专业过程工作台');
    btnPro.type = 'button';
    btnPro.setAttribute('data-saig-mode', 'pro');

    modeBar.append(btnSimple, sep, btnPro);
    document.body.appendChild(modeBar);

    /* 2. 极简对话舞台 */
    var shell = el('section', 'saig-simple-shell');
    shell.setAttribute('aria-label', '企业 AI 极简诊断对话台');

    /* 顶栏 */
    var head = el('div', 'saig-simple-head');
    var brand = el('div', 'saig-simple-brand');
    var mark = el('div', 'saig-brand-mark', '知');
    var brandText = el('div');
    brandText.append(
      el('div', 'saig-brand-title', '知序 · 企业 AI 诊断顾问'),
      el('div', 'saig-brand-sub', '说一段企业现状或拖入简介，自动匹配 3 个可落地智能体与预算区间')
    );
    brand.append(mark, brandText);

    var headActions = el('div', 'saig-head-actions');
    var dimBadge = el('span', 'saig-dim-badge', '已识别 0 / 10 维');
    var resetBtn = el('button', 'saig-ghost-btn', '↺ 新诊断');
    resetBtn.type = 'button';
    headActions.append(dimBadge, resetBtn);
    head.append(brand, headActions);

    /* 对话消息流 */
    var feed = el('div', 'saig-chat-feed');

    /* 欢迎卡 */
    var welcome = el('div', 'saig-welcome-card');
    welcome.append(
      el('div', 'saig-welcome-eyebrow', '企业诊断 · 20 条可追溯测算规则'),
      el('h2', '', '用一句话介绍您的企业，我来帮您算清 AI 怎么落地、做哪三个、花多少钱'),
      el('p', 'saig-welcome-desc', '不必逐个填表。您可以直接打字、语音口述，或把企业简介 / 痛点清单文件拖进下方输入框，系统会自动抽取 10 项诊断维度并生成完整报告。')
    );

    welcome.appendChild(el('div', 'saig-preset-label', '或一键载入虚构企业示例体验：'));
    var presetGrid = el('div', 'saig-preset-grid');
    PRESETS.forEach(function (p) {
      var chip = el('button', 'saig-preset-chip');
      chip.type = 'button';
      chip.append(
        el('span', 'saig-preset-tag', p.tag),
        el('strong', 'saig-preset-name', p.name + ' →'),
        el('span', 'saig-preset-meta', p.meta)
      );
      chip.addEventListener('click', function () {
        handleUserSubmit(p.text, [], true);
      });
      presetGrid.appendChild(chip);
    });
    welcome.appendChild(presetGrid);
    feed.appendChild(welcome);

    /* 万能投喂栏 */
    var composer = el('div', 'saig-composer-wrap');
    var attachBar = el('div', 'saig-attach-bar');
    attachBar.hidden = true;

    var statusNote = el('div', 'saig-status-note');
    statusNote.hidden = true;

    var textarea = el('textarea', 'saig-textarea');
    textarea.placeholder = '例如：我们是一家 120 人的包装厂，用 ERP 和 Excel，报价和质检太慢，有 1 名兼职 IT，预算 15 万左右，客户资料需要脱敏…（Enter 发送，Shift+Enter 换行）';
    textarea.rows = 2;

    var foot = el('div', 'saig-composer-foot');
    var toolRow = el('div', 'saig-tool-row');

    var fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.className = 'saig-file-input';
    fileInput.accept = '.txt,.md,.csv,.json';
    fileInput.multiple = true;

    var fileBtn = el('button', 'saig-tool-btn', '📎 拖放 / 上传企业资料');
    fileBtn.type = 'button';
    fileBtn.title = '支持 .txt / .md / .csv / .json 本地读取，不上传外网';

    var voiceBtn = el('button', 'saig-tool-btn', '🎙 语音口述');
    voiceBtn.type = 'button';

    var hintSpan = el('span', 'saig-composer-hint', '支持拖入 .txt/.md/.csv/.json');
    toolRow.append(fileInput, fileBtn, voiceBtn, hintSpan);

    var sendRow = el('div', 'saig-send-row');
    var sendBtn = el('button', 'saig-primary-btn', '开始智能诊断 →');
    sendBtn.type = 'button';
    sendRow.append(sendBtn);

    foot.append(toolRow, sendRow);
    composer.append(attachBar, statusNote, textarea, foot);

    var footerNote = el('div', 'saig-footer-note', '本地纯规则计算 · 严格不承诺收益或节省数字 · ' + E.ESTIMATE_BASIS + ' · 价格为基于假设单价表的区间测算，正式价格以书面报价为准');

    shell.append(head, feed, composer, footerNote);
    document.body.appendChild(shell);

    dom = {
      modeBar: modeBar,
      btnSimple: btnSimple,
      btnPro: btnPro,
      shell: shell,
      dimBadge: dimBadge,
      resetBtn: resetBtn,
      feed: feed,
      welcome: welcome,
      composer: composer,
      attachBar: attachBar,
      statusNote: statusNote,
      textarea: textarea,
      fileInput: fileInput,
      fileBtn: fileBtn,
      voiceBtn: voiceBtn,
      sendBtn: sendBtn
    };

    bindEvents();
    applyMode(state.mode, false);
  }

  /* ---------- 6. 交互与双视图双向同步 ---------- */
  function showNotice(msg) {
    if (!dom.statusNote) return;
    if (!msg) {
      dom.statusNote.hidden = true;
      dom.statusNote.textContent = '';
      return;
    }
    dom.statusNote.textContent = msg;
    dom.statusNote.hidden = false;
  }

  function updateDimBadge() {
    if (!dom.dimBadge) return;
    var count = E.answeredCount(state.answers);
    dom.dimBadge.textContent = '已识别 ' + count + ' / 10 维';
  }

  function renderAttachments() {
    dom.attachBar.innerHTML = '';
    if (!state.attachments.length) {
      dom.attachBar.hidden = true;
      return;
    }
    dom.attachBar.hidden = false;
    state.attachments.forEach(function (att, idx) {
      var pill = el('span', 'saig-attach-pill');
      pill.appendChild(el('span', '', '📄 ' + att.name));
      var rm = el('button', 'saig-attach-rm', '×');
      rm.type = 'button';
      rm.setAttribute('aria-label', '移除附件');
      rm.addEventListener('click', function () {
        state.attachments.splice(idx, 1);
        renderAttachments();
      });
      pill.appendChild(rm);
      dom.attachBar.appendChild(pill);
    });
  }

  function readLocalFiles(fileList) {
    var files = Array.from(fileList || []);
    if (!files.length) return;
    var allowed = /\.(txt|md|csv|json)$/i;
    var validFiles = files.filter(function (f) { return allowed.test(f.name); });
    if (!validFiles.length) {
      showNotice('暂支持 .txt、.md、.csv、.json 格式的本地企业资料文件。');
      return;
    }
    showNotice('');
    validFiles.forEach(function (f) {
      var reader = new FileReader();
      reader.onload = function () {
        var parsed = tryParseStructuredFile(f.name, reader.result);
        state.attachments.push({ name: f.name, text: parsed });
        renderAttachments();
      };
      reader.readAsText(f, 'utf-8');
    });
  }

  function appendUserBubble(text, fileNames) {
    var wrap = el('div', 'saig-msg saig-msg-user');
    var bubble = el('div', 'saig-bubble-user');
    if (fileNames && fileNames.length) {
      bubble.appendChild(el('div', 'saig-bubble-file-tag', '📎 已读取本地资料：' + fileNames.join('、')));
    }
    var body = el('div', '', text);
    bubble.appendChild(body);
    wrap.appendChild(bubble);
    dom.feed.appendChild(wrap);
  }

  function createStepsRow(stepLabels) {
    var row = el('div', 'saig-steps-row');
    stepLabels.forEach(function (label) {
      row.appendChild(el('span', 'saig-step-pill is-done', '✓ ' + label));
    });
    return row;
  }

  function createDimsBox(ans) {
    var box = el('div', 'saig-dims-box');
    var dims = dimensionList(ans);
    var hitCount = dims.filter(function (d) { return Boolean(d.val); }).length;
    var title = el('div', 'saig-dims-title');
    title.append(
      el('span', '', 'Agent 已抽取诊断维度'),
      el('span', '', hitCount + ' / ' + dims.length + ' 项已识别')
    );
    var grid = el('div', 'saig-dims-grid');
    dims.forEach(function (d) {
      var chip = el('span', 'saig-dim-chip ' + (d.val ? 'is-hit' : 'is-miss'));
      chip.append(
        el('span', 'saig-dim-k', d.key + '：'),
        el('span', '', d.val || '待补充')
      );
      grid.appendChild(chip);
    });
    box.append(title, grid);
    return box;
  }

  function downloadHtmlReport(res) {
    var html = R.renderDocument(res);
    var blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = R.fileName(res);
    link.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 15000);
  }

  function downloadMarkdownReport(res) {
    var md = R.toMarkdown(res);
    var blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = R.fileName(res).replace(/\.html$/i, '.md');
    link.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 15000);
  }

  function downloadJsonReport(res) {
    var blob = new Blob([JSON.stringify(res, null, 2)], { type: 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = R.fileName(res).replace(/\.html$/i, '.json');
    link.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 15000);
  }

  function appendAdvisorQaBubble(questionText) {
    var ans = R.answerFollowup(state.result, questionText);
    if (!ans) return;
    var wrap = el('div', 'saig-msg saig-msg-agent');
    var bubble = el('div', 'saig-bubble-agent');
    bubble.appendChild(createStepsRow(['读取当前诊断报告', '规则与依据核对', '零收益承诺复检通过']));
    var box = el('div', 'saig-qa-card');
    box.appendChild(el('div', 'saig-qa-title', '💡 ' + ans.title));
    var ul = el('ul', 'saig-qa-list');
    ans.items.forEach(function (it) { ul.appendChild(el('li', '', it)); });
    box.appendChild(ul);
    bubble.appendChild(box);
    wrap.appendChild(bubble);
    dom.feed.appendChild(wrap);
    scrollToBottom();
  }

  function buildReportCard(res) {
    var card = el('div', 'saig-report-card');

    /* 头部 */
    var head = el('div', 'saig-report-head');
    var left = el('div');
    left.append(
      el('div', 'saig-report-company', res.company.name + ' · AI 落地诊断结论'),
      el('div', 'saig-report-meta', res.company.industryLabel + ' · ' + res.company.sizeLabel + ' · ' + res.budget.label + ' · 报告编号 ' + res.meta.id)
    );
    var stage = el('div', 'saig-stage-pill', '现状评级：' + res.readiness.stage + '（' + res.readiness.overall + ' 分）');
    head.append(left, stage);

    /* 主体 */
    var body = el('div', 'saig-report-body');
    body.appendChild(el('p', 'saig-summary-lead', res.summary));

    /* 3 项核心 KPI */
    var kpis = el('div', 'saig-kpi-strip');

    var k1 = el('div', 'saig-kpi-box');
    k1.append(
      el('div', 'saig-kpi-k', '综合准备度'),
      el('div', 'saig-kpi-v', res.readiness.overall + ' / 100 分（' + res.readiness.stage + '）')
    );
    var prog = document.createElement('progress');
    prog.className = 'saig-score-bar';
    prog.max = 100;
    prog.value = res.readiness.overall;
    k1.appendChild(prog);
    k1.appendChild(el('div', 'saig-kpi-s', '短板：' + res.readiness.weakest.label + '（' + res.readiness.weakest.score + ' 分）'));

    var k2 = el('div', 'saig-kpi-box');
    var phaseText = res.budget.phased ? '建议分 ' + res.plan.phases.length + ' 期推进' : '预算内可同批推进';
    k2.append(
      el('div', 'saig-kpi-k', '首年参考总投入区间'),
      el('div', 'saig-kpi-v', E.wanRange(res.totals.totalLo, res.totals.totalHi)),
      el('div', 'saig-kpi-s', phaseText + ' · 含建设/预留/首年运行')
    );

    var k3 = el('div', 'saig-kpi-box');
    var tlNote = res.timeline.tight ? '超出期望，建议首期先做 MVP' : '符合期望上线周期（' + res.timeline.label + '）';
    k3.append(
      el('div', 'saig-kpi-k', '首个智能体与总排期'),
      el('div', 'saig-kpi-v', '首期 ' + res.timeline.firstLaunchLo + '–' + res.timeline.firstLaunchHi + ' 周'),
      el('div', 'saig-kpi-s', '全部 ' + res.plan.totalWeeks + ' 周 · ' + tlNote)
    );

    kpis.append(k1, k2, k3);
    body.appendChild(kpis);

    /* 3 个落地智能体建议 */
    var agentsGrid = el('div', 'saig-agents-list');
    res.agents.forEach(function (ag, idx) {
      var item = el('div', 'saig-agent-mini');
      var top = el('div', 'saig-agent-top');
      top.append(
        el('span', 'saig-agent-num', String(idx + 1)),
        el('span', 'saig-agent-cat', ag.catLabel)
      );
      var foot = el('div', 'saig-agent-foot');
      foot.append(
        el('span', '', '工期 ' + ag.cost.schedule.totalWeeksLo + '–' + ag.cost.schedule.totalWeeksHi + ' 周'),
        el('span', '', '建设 ' + E.wanRange(ag.cost.buildLo, ag.cost.buildHi))
      );
      item.append(
        top,
        el('div', 'saig-agent-title', ag.name),
        el('div', 'saig-agent-desc', ag.oneLine),
        foot
      );
      agentsGrid.appendChild(item);
    });
    body.appendChild(agentsGrid);
    body.appendChild(el('div', 'saig-basis-note', E.ESTIMATE_BASIS + '：工期 = 调研 + 配置 + 试点（含 2 周试运行）+ 验收；价格 = 模板基准人天 × 实施复杂度系数 × 角色单价 + 项目管理 + 风险预留 + 运维边界内首年运行费。完整拆解见专业工作台报告。'));

    /* 红线声明 */
    body.appendChild(el('div', 'saig-redline-box', '价格区间按假设单价测算，可用于预算与供应商比价。诊断不承诺收益。涉及对外承诺、资金与安全的操作须由责任人复核。'));

    /* 快捷追问 */
    var qaRow = el('div', 'saig-qa-chips');
    qaRow.appendChild(el('span', 'saig-qa-label', '继续追问：'));
    [
      '为什么推荐这 3 个智能体？',
      '首期怎么试点与验收？',
      '预算和工期怎么分期控制？',
      '人工审核边界有哪些？'
    ].forEach(function (qText) {
      var qBtn = el('button', 'saig-choice-btn', qText);
      qBtn.type = 'button';
      qBtn.addEventListener('click', function () {
        appendUserBubble(qText, []);
        appendAdvisorQaBubble(qText);
      });
      qaRow.appendChild(qBtn);
    });
    body.appendChild(qaRow);

    /* 动作按钮 */
    var actions = el('div', 'saig-report-actions');
    var dlBtn = el('button', 'saig-primary-btn', '📥 下载 HTML 报告');
    dlBtn.type = 'button';
    dlBtn.addEventListener('click', function () {
      downloadHtmlReport(res);
    });

    var mdBtn = el('button', 'saig-ghost-btn', '📄 导出 MD');
    mdBtn.type = 'button';
    mdBtn.addEventListener('click', function () {
      downloadMarkdownReport(res);
    });

    var jsonBtn = el('button', 'saig-ghost-btn', '{ } 导出 JSON');
    jsonBtn.type = 'button';
    jsonBtn.addEventListener('click', function () {
      downloadJsonReport(res);
    });

    var goProBtn = el('button', 'saig-accent-btn', '🧭 专业工作台 →');
    goProBtn.type = 'button';
    goProBtn.addEventListener('click', function () {
      switchMode('pro');
    });

    var nextBtn = el('button', 'saig-ghost-btn', '↺ 测算下一家');
    nextBtn.type = 'button';
    nextBtn.addEventListener('click', resetConversation);

    actions.append(dlBtn, mdBtn, jsonBtn, goProBtn, nextBtn);
    body.appendChild(actions);

    card.append(head, body);
    return card;
  }

  function appendFollowupBubble(missing) {
    var wrap = el('div', 'saig-msg saig-msg-agent');
    var bubble = el('div', 'saig-bubble-agent');

    bubble.appendChild(createStepsRow([
      '语义解析企业画像',
      '匹配痛点与系统栈',
      '校验 10 维完整度',
      '等待关键项确认'
    ]));
    bubble.appendChild(createDimsBox(state.answers));

    var fu = el('div', 'saig-followup-box');
    var askList = missing.slice(0, 2);
    fu.appendChild(el('div', 'saig-followup-q', '还差少许关键信息，点选即可立即生成诊断报告（也可直接按稳健默认值补齐）：'));

    askList.forEach(function (dimKey) {
      var group = el('div', 'saig-followup-group');
      if (dimKey === 'company') {
        group.appendChild(el('div', 'saig-followup-sub', '请选择贵公司所属行业（公司名称可直接在下方补充，或先选行业）：'));
        var rowC = el('div', 'saig-choice-row');
        D.INDUSTRIES.forEach(function (ind) {
          var btn = el('button', 'saig-choice-btn' + (state.answers.company && state.answers.company.industry === ind.id ? ' is-selected' : ''), ind.label);
          btn.type = 'button';
          btn.addEventListener('click', function () {
            state.answers.company = state.answers.company || {};
            state.answers.company.industry = ind.id;
            if (!String(state.answers.company.name || '').trim()) {
              state.answers.company.name = ind.label.replace(/\s*[（(].*$/, '') + '示例企业';
            }
            onFollowupUpdated();
          });
          rowC.appendChild(btn);
        });
        group.appendChild(rowC);
      } else if (dimKey === 'pains') {
        var indId = (state.answers.company && state.answers.company.industry) || 'other';
        var opts = E.painOptions(indId).relevant.concat(E.painOptions(indId).others).slice(0, 6);
        group.appendChild(el('div', 'saig-followup-sub', '请选择眼下最核心的业务痛点：'));
        var rowP = el('div', 'saig-choice-row');
        opts.forEach(function (p) {
          var sel = Array.isArray(state.answers.pains) && state.answers.pains.indexOf(p.id) >= 0;
          var btn = el('button', 'saig-choice-btn' + (sel ? ' is-selected' : ''), p.label);
          btn.type = 'button';
          btn.addEventListener('click', function () {
            state.answers.pains = [p.id];
            onFollowupUpdated();
          });
          rowP.appendChild(btn);
        });
        group.appendChild(rowP);
      } else if (dimKey === 'budget') {
        group.appendChild(el('div', 'saig-followup-sub', '今年可投入 AI 项目的年度预算区间：'));
        var rowB = el('div', 'saig-choice-row');
        D.BUDGETS.forEach(function (b) {
          var sel = state.answers.budget && state.answers.budget.tier === b.id;
          var btn = el('button', 'saig-choice-btn' + (sel ? ' is-selected' : ''), b.label);
          btn.type = 'button';
          btn.addEventListener('click', function () {
            state.answers.budget = { tier: b.id, custom: null };
            onFollowupUpdated();
          });
          rowB.appendChild(btn);
        });
        group.appendChild(rowB);
      } else if (dimKey === 'compliance') {
        group.appendChild(el('div', 'saig-followup-sub', '哪些业务数据允许交给云端服务处理？'));
        var rowCp = el('div', 'saig-choice-row');
        D.COMPLIANCE.forEach(function (c) {
          var sel = state.answers.compliance === c.id;
          var btn = el('button', 'saig-choice-btn' + (sel ? ' is-selected' : ''), c.label);
          btn.type = 'button';
          btn.addEventListener('click', function () {
            state.answers.compliance = c.id;
            onFollowupUpdated();
          });
          rowCp.appendChild(btn);
        });
        group.appendChild(rowCp);
      } else if (dimKey === 'size') {
        group.appendChild(el('div', 'saig-followup-sub', '目前公司大概有多少员工？'));
        var rowS = el('div', 'saig-choice-row');
        D.SIZES.forEach(function (s) {
          var sel = state.answers.size === s.id;
          var btn = el('button', 'saig-choice-btn' + (sel ? ' is-selected' : ''), s.label);
          btn.type = 'button';
          btn.addEventListener('click', function () {
            state.answers.size = s.id;
            onFollowupUpdated();
          });
          rowS.appendChild(btn);
        });
        group.appendChild(rowS);
      } else if (dimKey === 'timeline') {
        group.appendChild(el('div', 'saig-followup-sub', '希望多久看到第一个可用的智能体？'));
        var rowT = el('div', 'saig-choice-row');
        D.TIMELINES.forEach(function (tl) {
          var sel = state.answers.timeline === tl.id;
          var btn = el('button', 'saig-choice-btn' + (sel ? ' is-selected' : ''), tl.label);
          btn.type = 'button';
          btn.addEventListener('click', function () {
            state.answers.timeline = tl.id;
            onFollowupUpdated();
          });
          rowT.appendChild(btn);
        });
        group.appendChild(rowT);
      }
      fu.appendChild(group);
    });

    var autoRow = el('div', 'saig-autofill-row');
    var autoBtn = el('button', 'saig-primary-btn', '✨ 其余按行业稳健默认值补齐并直接生成诊断');
    autoBtn.type = 'button';
    autoBtn.addEventListener('click', function () {
      state.answers = fillRobustDefaults(state.answers);
      runDiagnosisAndRender(true);
    });
    autoRow.appendChild(autoBtn);

    var proMidBtn = el('button', 'saig-ghost-btn', '🧭 去专业工作台逐项微调 →');
    proMidBtn.type = 'button';
    proMidBtn.addEventListener('click', function () {
      switchMode('pro');
    });
    autoRow.appendChild(proMidBtn);

    fu.appendChild(autoRow);
    bubble.appendChild(fu);
    wrap.appendChild(bubble);
    dom.feed.appendChild(wrap);
    scrollToBottom();
  }

  function onFollowupUpdated() {
    updateDimBadge();
    var miss = getMissingFollowups(state.answers);
    if (!miss.length) {
      state.answers = fillRobustDefaults(state.answers);
      runDiagnosisAndRender(false);
    } else {
      appendFollowupBubble(miss);
    }
  }

  function runDiagnosisAndRender(usedDefaults) {
    state.answers = fillRobustDefaults(state.answers);
    updateDimBadge();
    var elapsed = Math.round((Date.now() - state.startedAt) / 1000);
    var res = E.diagnose(state.answers, { sample: state.isSample, elapsedSec: elapsed });
    state.result = res;

    if (window.__DiagApp && typeof window.__DiagApp.syncAndFinish === 'function') {
      window.__DiagApp.syncAndFinish(state.answers, state.isSample);
    }

    var wrap = el('div', 'saig-msg saig-msg-agent');
    var bubble = el('div', 'saig-bubble-agent');
    bubble.appendChild(createStepsRow([
      '抽取 10 项诊断维度',
      usedDefaults ? '按行业稳健默认值补齐余项' : '10 维信息完整校验通过',
      '评估准备度并生成 3 项智能体建议',
      '生成分期与测算区间报告'
    ]));
    bubble.appendChild(createDimsBox(state.answers));
    bubble.appendChild(buildReportCard(res));
    wrap.appendChild(bubble);
    dom.feed.appendChild(wrap);
    scrollToBottom();
  }

  function handleUserSubmit(rawText, extraFiles, isPreset) {
    var text = String(rawText !== undefined ? rawText : dom.textarea.value || '').trim();
    var files = extraFiles !== undefined ? extraFiles : state.attachments.slice();
    if (!text && !files.length) {
      showNotice('请先输入企业现状描述，或拖入本地企业资料文件。');
      return;
    }
    showNotice('');

    if (isPreset) {
      state.answers = {};
      state.result = null;
      state.isSample = false;
      state.startedAt = Date.now();
    }

    var combined = text;
    var fileNames = files.map(function (f) { return f.name; });
    if (files.length) {
      combined += '\n' + files.map(function (f) { return f.text; }).join('\n');
    }

    if (!isPreset) {
      dom.textarea.value = '';
      state.attachments = [];
      renderAttachments();
    }

    appendUserBubble(text || '（已上传企业资料进行分析）', fileNames);

    if (state.result && !isPreset && !files.length && /为什么|怎么验收|验收|审核|红线|风险|如何落地|工期怎么|预算怎么|怎么分期|凭什么|依据/.test(text) && !/(?:改成|改为|调整为|换成|重新诊断|预算\s*\d|私有化|人数|我们是)/.test(text)) {
      appendAdvisorQaBubble(text);
      return;
    }

    var parsed = parseNaturalText(combined, state.answers);
    state.answers = parsed.answers;
    updateDimBadge();

    /* 如果已有完整答案（如追问修改预算/合规/规模，或一次性说全），直接出/重算报告 */
    var miss = getMissingFollowups(state.answers);
    if (!miss.length || (state.result && Object.keys(parsed.hits).length > 0)) {
      runDiagnosisAndRender(miss.length > 0);
      return;
    }
    if (state.result) {
      appendAdvisorQaBubble(text);
      return;
    }
    appendFollowupBubble(miss);
  }

  function scrollToBottom() {
    window.requestAnimationFrame(function () {
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
    });
  }

  function resetConversation() {
    state.answers = {};
    state.result = null;
    state.isSample = false;
    state.attachments = [];
    state.startedAt = Date.now();
    renderAttachments();
    updateDimBadge();
    showNotice('');
    var msgs = dom.feed.querySelectorAll('.saig-msg');
    msgs.forEach(function (m) { m.remove(); });
    if (window.__DiagApp && typeof window.__DiagApp.syncAndAsk === 'function') {
      window.__DiagApp.syncAndAsk({}, 0);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------- 7. 模式切换与演示联动 ---------- */
  function applyMode(nextMode, syncWorkspace) {
    state.mode = nextMode === 'pro' ? 'pro' : 'simple';
    var isSimple = state.mode === 'simple';
    document.body.classList.toggle('saig-mode-simple', isSimple);
    dom.btnSimple.classList.toggle('is-active', isSimple);
    dom.btnPro.classList.toggle('is-active', !isSimple);
    dom.btnSimple.setAttribute('aria-selected', String(isSimple));
    dom.btnPro.setAttribute('aria-selected', String(!isSimple));

    if (!syncWorkspace || !window.__DiagApp) return;

    if (!isSimple) {
      if (state.result) {
        window.__DiagApp.syncAndFinish(state.answers, state.isSample);
      } else if (Object.keys(state.answers).length > 0) {
        window.__DiagApp.syncAndAsk(state.answers);
      }
    } else {
      var proRes = window.__DiagApp.getResult();
      var proAns = window.__DiagApp.getAnswers();
      if (proRes && (!state.result || proRes.meta.id !== state.result.meta.id)) {
        state.answers = proAns;
        state.result = proRes;
        state.isSample = !!proRes.meta.sample;
        updateDimBadge();
        var wrap = el('div', 'saig-msg saig-msg-agent');
        var bubble = el('div', 'saig-bubble-agent');
        bubble.appendChild(createStepsRow(['已从专业工作台同步结果', '渲染极简结论摘要']));
        bubble.appendChild(buildReportCard(proRes));
        wrap.appendChild(bubble);
        dom.feed.appendChild(wrap);
      }
    }
  }

  function switchMode(nextMode) {
    applyMode(nextMode, true);
  }

  /* ---------- 8. Web Speech 语音输入与事件绑定 ---------- */
  function setupSpeech() {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      dom.voiceBtn.addEventListener('click', function () {
        showNotice('当前浏览器或离线环境不支持 Web Speech 语音识别，请直接打字或拖入文本/文档，功能完全一致。');
      });
      return;
    }
    dom.voiceBtn.addEventListener('click', function () {
      if (state.recognizing && state.recognition) {
        state.recognition.stop();
        return;
      }
      try {
        var rec = new SR();
        rec.lang = 'zh-CN';
        rec.continuous = false;
        rec.interimResults = true;
        state.recognition = rec;
        state.recognizing = true;
        dom.voiceBtn.classList.add('is-recording');
        dom.voiceBtn.textContent = '⏹ 正在聆听…';
        showNotice('');
        var baseText = dom.textarea.value ? dom.textarea.value.trim() + ' ' : '';
        rec.onresult = function (ev) {
          var transcript = '';
          for (var i = 0; i < ev.results.length; i++) {
            transcript += ev.results[i][0].transcript;
          }
          dom.textarea.value = baseText + transcript;
        };
        rec.onerror = function () {
          showNotice('语音识别未获取到音频（可能离线或未授麦克风权限），请直接输入文字或拖入资料文件。');
        };
        rec.onend = function () {
          state.recognizing = false;
          dom.voiceBtn.classList.remove('is-recording');
          dom.voiceBtn.textContent = '🎙 语音口述';
        };
        rec.start();
      } catch (e) {
        state.recognizing = false;
        showNotice('当前环境无法启动语音识别，请直接打字或上传文件。');
      }
    });
  }

  function bindEvents() {
    dom.btnSimple.addEventListener('click', function () { switchMode('simple'); });
    dom.btnPro.addEventListener('click', function () { switchMode('pro'); });
    dom.resetBtn.addEventListener('click', resetConversation);
    dom.sendBtn.addEventListener('click', function () { handleUserSubmit(); });

    dom.textarea.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleUserSubmit();
      }
    });

    dom.fileBtn.addEventListener('click', function () { dom.fileInput.click(); });
    dom.fileInput.addEventListener('change', function (e) {
      readLocalFiles(e.target.files);
      e.target.value = '';
    });

    dom.composer.addEventListener('dragover', function (e) {
      e.preventDefault();
      dom.composer.classList.add('is-dragover');
    });
    dom.composer.addEventListener('dragleave', function () {
      dom.composer.classList.remove('is-dragover');
    });
    dom.composer.addEventListener('drop', function (e) {
      e.preventDefault();
      dom.composer.classList.remove('is-dragover');
      if (e.dataTransfer && e.dataTransfer.files) {
        readLocalFiles(e.dataTransfer.files);
      }
    });

    setupSpeech();

    /* 监听自动演示接管：演示启动时立刻回到专业工作台 */
    document.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('#saigAutoDemoBtn, #saigManualDemoBtn')) {
        if (state.mode === 'simple') applyMode('pro', false);
      }
    }, true);

    window.addEventListener('hashchange', function () {
      if (shouldStartInPro() && state.mode === 'simple') applyMode('pro', false);
    });

    window.setInterval(function () {
      var bar = document.querySelector('.saig-demo-bar:not([hidden])');
      var running = window.__SAIG_DEMO__ && typeof window.__SAIG_DEMO__.isRunning === 'function' && window.__SAIG_DEMO__.isRunning();
      if ((bar || running) && state.mode === 'simple') {
        applyMode('pro', false);
      }
    }, 300);
  }

  /* ---------- 9. 挂载与对外轻量接口 ---------- */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', buildShell);
  } else {
    buildShell();
  }

  window.__SAIG_SIMPLE__ = {
    parseNaturalText: parseNaturalText,
    fillRobustDefaults: fillRobustDefaults,
    switchMode: switchMode
  };
})();
