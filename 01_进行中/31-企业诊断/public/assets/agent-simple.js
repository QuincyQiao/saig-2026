/* 知序 · 企业负责人端：对话式 10 问诊断（服务端 AI 实时裁决 + 本地规则回退 · CSP 兼容 · 零外链） */
(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__SAIG_SIMPLE_LOADED__) return;
  window.__SAIG_SIMPLE_LOADED__ = true;

  var D = window.DiagData;
  var E = window.DiagEngine;
  var R = window.DiagReport;
  if (!D || !E || !R) return;

  var paper=window.ZxPaper, measure=window.ZxMeasurement, metrics=window.ZxMetrics, talk=null, draftKey='', draftContent=''
  var esc = paper.esc;
  function clientHeaders(){
    var key=readUrlFlag('access')
    return Object.assign({},readUrlFlag('role')==='client'?{'X-Role':'client'}:{},key?{'X-Client-Access':key}:{})
  }
  function speakStart(value){talk?.start();talk?.write(paper.text(value))}
  function speakFinish(value){talk?.finish(paper.text(value))}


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
    if (/(?:^|[?&#])(autodemo=1|manual=1|embed(?:=1|&|$)|mode=pro|pro=1|role=consultant)/i.test(combo)) return true;
    if (readUrlFlag('autodemo') === '1' || readUrlFlag('manual') === '1' || readUrlFlag('pro') === '1' || readUrlFlag('mode') === 'pro' || readUrlFlag('role') === 'consultant') return true;
    return false;
  }

  function resolveInitialView() {
    var role = readUrlFlag('role');
    var view = readUrlFlag('view');
    var mode = readUrlFlag('mode');
    if (role === 'client' || mode === 'simple') return 'client';
    if (role === 'consultant' || shouldStartInPro()) return 'consultant';
    if (view === 'split') return 'split';
    return 'split';
  }

  /* ---------- 2. 三个虚构企业快捷场景 ---------- */
  var PRESETS = [
    {
      id: 'preset-mfg',
      tag: '制造业 · 160 人',
      name: '鄂东精密齿轮厂',
      meta: '报价慢 / 纸质质检 / 设备维保 / 预算 20 万',
      text: '我们是鄂东精密齿轮厂，做机械零部件加工的，目前大概 160 人。眼下最头疼的是报价全靠销售经理算非常慢，质检记录还是纸质拍照，两位老师傅明年退休设备故障没人会修。日常主要用 ERP 和 Excel，有 1 名兼职 IT，预算 20 万左右，希望 3 个月内看到效果，客户信息需要脱敏后再用云端 AI 服务。'
    },
    {
      id: 'preset-food',
      tag: '餐饮连锁 · 14 门店',
      name: '荆楚鲜面馆连锁',
      meta: '经验订货 / 差评回复 / 培训走样 / 预算 10 万',
      text: '荆楚鲜面馆连锁，14 家门店约 140 人，用收银系统和微信群，没有专职 IT，数据主要散在表格和聊天记录里。每天店长凭感觉订货经常缺货又报损，美团差评回复也不及时，新员工流动性大 SOP 执行走样。今年预算 10 万左右，希望 1 个月内先试点上线一个，可以使用国内合规云端大模型。'
    },
    {
      id: 'preset-prop',
      tag: '社区物业 · 80 人',
      name: '东湖云庭物业服务',
      meta: '微信报修漏单 / 人工催缴 / 纸质台账 / 5 万以内',
      text: '东湖云庭物业服务有限公司，管 4 个小区大约 80 人。业主全在微信群里报修经常漏单，物业费催缴靠管家逐户打电话对账很累，以前主要是纸质台账，团队没怎么用过 AI，也没有专职 IT。预算 5 万元以内，3 个月内上线，业主手机号等需要先脱敏再用云端 AI 服务。'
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
    var mNum = /(?<!\d)(\d{1,5})\s*(?:多|余|来|左右)?\s*(?:名员工|位员工|名同事|名职员|人)(?!民币|天|时|次|工|月)/.exec(t);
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
    if (/没有接口|无接口|不能导出|无法导出|不可导出|没有打通|未打通|无\s*API/i.test(t)) return '';
    if (/API|api|接口|打通|数仓|数据仓库|BI\s*看板|中台/.test(t)) return 'api';
    if (/可导出|能导出|系统里|ERP\s*里|后台导出|系统沉淀/.test(t)) return 'system';
    if (/纸质|手写|口头|本子上|纸上|拍照录入|记账本/.test(t)) return 'paper';
    if (/散在.*表|表格|Excel|excel|聊天记录|微信群/.test(t)) return 'excel';
    return '';
  }

  function extractTeam(text) {
    var t = String(text || '');
    if (/没(?:有)?\s*(?:专职|专门)?\s*(?:IT|专人|技术)|无\s*(?:专职|专门)?\s*(?:IT|技术)|没人维护/i.test(t)) return 'none';
    if (/专职.*(?:IT|it|信息|数字|研发|技术)|信息部|数字化部门|研发团队|\d+\s*名?(?:开发|程序员|工程师)/.test(t)) return 'team';
    if (/兼职\s*(?:IT|it|技术|网管)|懂电脑|懂数据|1\s*名?(?:IT|it|技术)|行政兼职做表/.test(t)) return 'part';
    if (/没(?:有)?\s*(?:专职|专门)?\s*(?:IT|it|专人|技术)|无\s*(?:IT|it)|不懂技术|老板(?:自己)?管|没人维护/.test(t)) return 'none';
    return '';
  }

  function extractAiUse(text) {
    var t = String(text || '');
    if (/(?:没有|未|从没)(?:用过|使用过|使用|开展过|尝试过)?\s*(?:AI|试点)/i.test(t)) return 'never';
    if (/(?:已做|做过|已有|正在|有过).*试点|采购过\s*AI|买过\s*AI|部署过|接入过\s*(?:大模型|AI)/.test(t)) return 'pilot';
    if (/自发用|自己用|个别员工|有人用\s*(?:AI|豆包|Kimi|DeepSeek|ChatGPT|大模型)|偶尔用/.test(t)) return 'personal';
    if (/没(?:怎么)?用过\s*AI|从没用过|基本没用|刚了解|没接触过\s*AI/.test(t)) return 'never';
    return '';
  }

  function extractBudget(text) {
    var t = String(text || '');
    var parts=t.split(/[。；;，,\n]/).filter(chunk=>/预算|经费|投入|准备花|控制在|可花|打算花/.test(chunk));
    if(!parts.length)return null;
    t=parts.join('，').replace(/^.*?(?=预算|经费|投入|准备花|控制在|可花|打算花)/,'');
    if (/(?<![\d.])5\s*万(?:元)?(?:以内|以下)|不到\s*5\s*万|五万以内/.test(t)) return { tier: 'b1', custom: null };
    if (/5\s*[-–到~至]\s*15\s*万/.test(t)) return { tier: 'b2', custom: null };
    if (/15\s*[-–到~至]\s*40\s*万/.test(t)) return { tier: 'b3', custom: null };
    if (/40\s*万(?:元)?以上|50\s*万以上/.test(t)) return { tier: 'b4', custom: null };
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
    if (/私有化|本地部署|不能出公司|不出内网|内网部署|不(?:能|可|允许)?(?:传到?|使用)?(?:云端|上云)|数据不出|本地服务器/.test(t)) return 'private';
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
    var ind = extractIndustry(text, name);
    if(base.company?.industry&&!name&&!/行业|改为|改成/.test(text)) ind='';
    if (ind) {
      base.company = base.company || {};
      base.company.industry = ind;
      hits.industry = true;
    }
    var size = extractSize(text);
    if (size) { base.size = size; hits.size = true; }

    var pRes = extractPains(name?text.replace(name,''):text);
    if (pRes.pains.length) {
      base.pains = pRes.pains;
      hits.pains = true;
    }
    if (pRes.pains.length && pRes.painNote && !base.painNote) {
      base.painNote = pRes.painNote;
    } else if (pRes.pains.length && text.length > 10) {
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
  // 兼容旧对话调用，任何未知项都保留为空并交给填报者。
  function fillRobustDefaults(ans){return clone(ans)}
  function getMissingFollowups(ans){return D.QUESTIONS.filter(q=>!E.isAnswered(q.id,ans)).map(q=>q.id)}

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
  var DIM_SHORT = ['企业行业', '规模', '痛点', '工具', '数据', '运维', 'AI 经验', '预算', '上线', '合规'];
  var TOPICS = ['企业与行业', '团队规模', '业务痛点', '现有工具', '数据基础', '运维人员', 'AI 经验', '年度预算', '上线预期', '数据合规'];

  var state = {
    view: resolveInitialView(),
    mode: resolveInitialView() === 'client' ? 'simple' : 'pro',
    lockedRole: readUrlFlag('role') || '',
    answers: {},
    result: null,
    aiVerdict: null,
    signOff: null,
    recordId: null,
    lastSyncStamp: '',
    aiSocket: null,
    busy: false,
    isSample: false,
    sampleIdx: -1,
    guided: false,
    attachments: [],
    startedAt: Date.now(),
    recognizing: false,
    recognition: null
  };

  var dom = {};

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = paper.text(text);
    return node;
  }

  function clone(o) { return JSON.parse(JSON.stringify(o || {})); }

  function apiGet(url) {
    return fetch(url, { method:'GET',cache:'no-store',headers:clientHeaders() }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if(!res.ok)throw Object.assign(Error(data.error||'请求未完成'),{status:res.status})
        return data;
      });
    });
  }

  function apiPost(url, payload) {
    return fetch(url, {
      method: 'POST',
      headers: Object.assign({'Content-Type':'application/json'},clientHeaders()),
      body: JSON.stringify(payload || {})
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if(!res.ok)throw Object.assign(Error(data.error||'请求未完成'),{status:res.status})
        return data;
      });
    });
  }

  function refreshHealthBadge() {
    if (!dom.eyebrow) return;
    apiGet('./api/health').then(function (h) {
      state.aiSocket = Boolean(h && h.aiSocket);
      dom.eyebrow.textContent='企业访谈　/　最多 10 问';state.strict=!!h.strict;
    }).catch(function () {
      if (dom.eyebrow) dom.eyebrow.textContent = '访谈草稿 · 未连接';
    });
  }

  /* 内联线性图标（stroke 1.65 · round 线帽） */
  var ICONS = {
    chat: '<path d="M4.5 6.5A2 2 0 016.5 4.5h11a2 2 0 012 2v7a2 2 0 01-2 2H11l-4.5 4v-4a2 2 0 01-2-2z"/><path d="M8.5 10h7M8.5 12.8h4.5"/>',
    compass: '<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    refresh: '<path d="M19.5 12a7.5 7.5 0 11-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
    clip: '<path d="M19 11.5l-6.6 6.6a4.2 4.2 0 01-6-6L13 5.5a2.8 2.8 0 014 4l-6.6 6.6a1.4 1.4 0 01-2-2L14.5 8"/>',
    mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0013 0"/><path d="M12 18v2.5"/>',
    stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/>',
    arrow: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
    send: '<path d="M20 4L11 13"/><path d="M20 4l-6 16-3-7-7-3z"/>',
    doc: '<path d="M7 3.5h7l4 4V20a.5.5 0 01-.5.5h-10.5A.5.5 0 016.5 20V4a.5.5 0 01.5-.5z"/><path d="M13.5 3.5V8h4.5"/><path d="M9.5 12.5h5M9.5 16h5"/>',
    rule: '<path d="M6 4h9l3 3v13H6z"/><path d="M9 10h6M9 13.5h6M9 17h3.5"/>',
    check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
    alert: '<path d="M12 4l8.5 15h-17z"/><path d="M12 10v4"/><path d="M12 16.9v.1"/>',
    bulb: '<path d="M9 17.5h6"/><path d="M10 20.5h4"/><path d="M12 3.5a5.5 5.5 0 00-3.3 9.9c.5.4.8 1 .8 1.6v.5h5v-.5c0-.6.3-1.2.8-1.6A5.5 5.5 0 0012 3.5z"/>',
    shield: '<path d="M12 3l7 3v5.5c0 4.3-3 7.7-7 9.5-4-1.8-7-5.2-7-9.5V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
    download: '<path d="M12 4v11"/><path d="M7 10.5l5 5 5-5"/><path d="M5 19.5h14"/>',
    braces: '<path d="M8.5 4.5c-2 0-2.5 1-2.5 2.5v2.5c0 1.2-.8 2.5-2 2.5 1.2 0 2 1.3 2 2.5V17c0 1.5.5 2.5 2.5 2.5"/><path d="M15.5 4.5c2 0 2.5 1 2.5 2.5v2.5c0 1.2.8 2.5 2 2.5-1.2 0-2 1.3-2 2.5V17c0 1.5-.5 2.5-2.5 2.5"/>',
    spark: '<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 16v4M16.5 18h4"/>',
    engine: '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 3.5V7M14 3.5V7M10 17v3.5M14 17v3.5M3.5 10H7M3.5 14H7M17 10h3.5M17 14h3.5"/>',
    pilot: '<path d="M5 19c3-1 5-3 6.5-6.5L17 7"/><path d="M13 7h4v4"/><circle cx="6.5" cy="17.5" r="1.6"/><path d="M4 21h16"/>',
    sop: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="M8.5 10.5l1.5 1.5 3-3"/><path d="M8.5 16h7"/>',
    blocks: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><path d="M16.5 13.5v6M13.5 16.5h6"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".9"/>',
    hand: '<path d="M8 13V6.5a1.5 1.5 0 013 0V12"/><path d="M11 11V5a1.5 1.5 0 013 0v6"/><path d="M14 11V6.5a1.5 1.5 0 013 0V14c0 3.6-2.4 6.5-6 6.5-2.6 0-4-1.2-5.3-3.3L4 14.4a1.4 1.4 0 012.3-1.6L8 15"/>',
    list: '<path d="M9 6.5h10.5M9 12h10.5M9 17.5h10.5"/><circle cx="5" cy="6.5" r=".9"/><circle cx="5" cy="12" r=".9"/><circle cx="5" cy="17.5" r=".9"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    building: '<path d="M4.5 20.5h15"/><path d="M6.5 20.5V5.5a1 1 0 011-1h6a1 1 0 011 1v15"/><path d="M14.5 9.5h3a1 1 0 011 1v10"/><path d="M9.5 8h2M9.5 11.5h2M9.5 15h2"/>'
  };

  function svgIcon(name) {
    var span = document.createElement('span');
    span.className = 'saig-ic';
    span.setAttribute('aria-hidden', 'true');
    span.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || '') + '</svg>';
    return span;
  }

  function setIconLabel(node, iconName, label, trailingIcon) {
    node.textContent = '';
    if (iconName) node.appendChild(svgIcon(iconName));
    node.appendChild(document.createTextNode(label));
    if (trailingIcon) node.appendChild(svgIcon(trailingIcon));
    return node;
  }

  function iconEl(tag, cls, iconName, label, trailingIcon) {
    return setIconLabel(el(tag, cls), iconName, label, trailingIcon);
  }

  function btn(cls, iconName, label, trailingIcon) {
    var b = iconEl('button', cls, iconName, label, trailingIcon);
    b.type = 'button';
    return b;
  }

  function prefersReducedMotion() {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  }

  var DECISION_META = {
    RECOMMEND_AI_PILOT: { short: '推荐试点', icon: 'pilot', tone: 'is-ok', desc: '条件具备，按三项智能体分期试点' },
    FIX_SOP_FIRST: { short: '先理顺流程', icon: 'sop', tone: 'is-warn', desc: '先理顺流程与台账，再引入 AI' },
    HYBRID_LOW_CODE: { short: '分步试点', icon: 'blocks', tone: 'is-hybrid', desc: '先上一个高频低代码入口，分期扩展' },
    NEED_ENTERPRISE_INFO: { short: '待补企业信息', icon: 'alert', tone: 'is-info', desc: '企业现状信息不足' },
    ANSWER_ADVISOR_QA: { short: '顾问解答', icon: 'bulb', tone: 'is-info', desc: '' }
  };
  var OVERRIDABLE = ['RECOMMEND_AI_PILOT', 'FIX_SOP_FIRST', 'HYBRID_LOW_CODE'];
  var RISK_LABELS = {
    data_not_digitized: '关键数据未电子化',
    no_dedicated_it: '无专职 IT 运维',
    over_investment_risk: '投入与规模不匹配',
    budget_exceeded: '估算上限超出预算',
    insufficient_enterprise_context: '企业现状信息不足',
    patient_privacy_mask_required: '须先做隐私脱敏'
  };
  function riskLabel(f) {
    var s = String(f || '').trim();
    if (RISK_LABELS[s]) return RISK_LABELS[s];
    if (/^[a-z0-9_\-]+$/i.test(s)) return '实施风险（待人工确认）';
    return s;
  }
  function modelLabel(verdict){return '访谈分析'}

  /* 10 维进度环 */
  var RING_C = 2 * Math.PI * 17;
  function buildRing() {
    var wrap = el('div', 'zx-ring');
    wrap.setAttribute('role', 'progressbar');
    wrap.setAttribute('aria-label', '10 维诊断信息完成度');
    wrap.setAttribute('aria-valuemin', '0');
    wrap.setAttribute('aria-valuemax', '10');
    wrap.innerHTML = '<svg viewBox="0 0 42 42" aria-hidden="true"><circle class="zx-ring-bg" cx="21" cy="21" r="17"/><circle class="zx-ring-fg" cx="21" cy="21" r="17" stroke-dasharray="' + RING_C.toFixed(2) + '" stroke-dashoffset="' + RING_C.toFixed(2) + '"/></svg><span class="zx-ring-num"><b>0</b><small>/10</small></span>';
    return wrap;
  }

  function buildShell() {
    /* 1. 顶部视图切换（双端协同 / 企业端 / 顾问复核台） */
    var modeBar = document.getElementById('saigModeBar');
    var btnSplit = modeBar ? modeBar.querySelector('[data-view="split"]') : null;
    var btnSimple = modeBar ? modeBar.querySelector('[data-view="client"]') : null;
    var btnPro = modeBar ? modeBar.querySelector('[data-view="consultant"]') : null;
    var qrBtn = document.getElementById('qrBtn');

    if (!modeBar) {
      modeBar = el('div', 'saig-mode-bar');
      modeBar.id = 'saigModeBar';
      modeBar.setAttribute('role', 'tablist');
      btnSplit = el('button', 'saig-mode-btn', '双端协同'); btnSplit.type = 'button'; btnSplit.setAttribute('data-view', 'split');
      btnSimple = el('button', 'saig-mode-btn', '企业端'); btnSimple.type = 'button'; btnSimple.setAttribute('data-view', 'client'); btnSimple.setAttribute('data-mode', 'simple');
      btnPro = el('button', 'saig-mode-btn', '顾问复核台'); btnPro.type = 'button'; btnPro.setAttribute('data-view', 'consultant'); btnPro.setAttribute('data-mode', 'pro');
      modeBar.append(btnSplit, btnSimple, btnPro);
      document.body.appendChild(modeBar);
    }

    if (state.lockedRole === 'client' && modeBar) {
      var pills = modeBar.querySelector('.saig-mode-pills');
      if (pills) {
        pills.innerHTML = '';
        pills.appendChild(el('span', 'saig-client-lock-title', '企业负责人自助诊断'));
      }
      var sepNode = modeBar.querySelector('.saig-mode-sep');
      if (sepNode) sepNode.hidden = true;
      if (qrBtn) qrBtn.hidden = true;
      document.body.classList.add('zx-role-client');
    }

    /* 2. 企业负责人端 */
    var shell = el('section', 'saig-simple-shell');
    shell.setAttribute('aria-label', '企业负责人自助诊断对话');

    var head = el('div', 'saig-simple-head zx-chead');
    var ring = buildRing();
    var headTxt = el('div', 'zx-chead-txt');
    var dimStatus = el('span', 'zx-chead-sub', '已识别 0 / 10 维');
    headTxt.append(el('b', 'saig-brand-title', '企业负责人端'), dimStatus);
    var syncPill = el('span', 'zx-sync-pill is-idle', '未提交');
    syncPill.id = 'clientSyncPill';
    syncPill.setAttribute('aria-live', 'polite');
    var resetBtn = btn('zx-icon-btn saig-ghost-btn', 'refresh', '');
    resetBtn.setAttribute('aria-label', '重新开始对话');
    resetBtn.title = '重新开始';
    head.append(ring, headTxt, syncPill, resetBtn);

    var dimStrip = el('div', 'zx-dimstrip');
    dimStrip.setAttribute('aria-label', '10 维诊断信息');
    var dimChips = DIM_SHORT.map(function (label, i) {
      var chip = el('span', 'zx-dimchip', label);
      chip.setAttribute('data-dim', D.QUESTIONS[i] ? D.QUESTIONS[i].id : '');
      dimStrip.appendChild(chip);
      return chip;
    });

    var sampleRow = el('div', 'zx-samples');
    sampleRow.setAttribute('role', 'group');
    sampleRow.setAttribute('aria-label', '虚构样例企业');
    sampleRow.appendChild(el('span', 'zx-samples-label', '样例'));
    var sampleBtns = D.SAMPLES.map(function (s, j) {
      var b = el('button', 'zx-sample');
      b.type = 'button';
      b.setAttribute('data-sample-load', String(j));
      b.setAttribute('aria-pressed', 'false');
      var ind = E.byId(D.INDUSTRIES, s.answers.company.industry);
      b.append(el('b', '', s.short), el('small', '', ind ? ind.label.replace(/\s*[（(].*$/, '').replace(/业$/, '') : ''));
      b.addEventListener('click', function () { loadSample(j); });
      sampleRow.appendChild(b);
      return b;
    });

    var feed = el('div', 'saig-chat-feed');
    feed.setAttribute('aria-live', 'polite');

    /* 欢迎 */
    var welcome = el('div', 'saig-welcome-card zx-welcome');
    var avatar = el('span', 'zx-avatar', '知');
    avatar.setAttribute('aria-hidden', 'true');
    var wBody = el('div', 'zx-welcome-body');
    var eyebrow = el('div', 'saig-welcome-eyebrow', 'AI 顾问');
    var guidedBtn = btn('saig-primary-btn zx-guided-btn', 'list', '开始访谈', 'arrow');
    guidedBtn.id = 'zxGuidedBtn';
    wBody.append(
      eyebrow,
      el('h2', '', '从最费时的业务说起'),
      guidedBtn,
      el('div', 'saig-preset-label', '可直接描述现状，也可以按问题逐项回答。信息齐全后自动生成草稿。')
    );
    var presetGrid = el('div', 'saig-preset-grid');
    PRESETS.forEach(function (p) {
      var chip = el('button', 'saig-preset-chip');
      chip.type = 'button';
      chip.append(el('span', 'saig-preset-tag', p.tag), iconEl('strong', 'saig-preset-name', null, p.name, 'arrow'), el('span', 'saig-preset-meta', p.meta));
      chip.addEventListener('click', function () { handleUserSubmit(p.text, [], true); });
      presetGrid.appendChild(chip);
    });
    var examples=el('details','zx-examples')
    examples.append(el('summary','','查看三段口述样例'),presetGrid)
    wBody.appendChild(examples);
    welcome.append(avatar, wBody);
    feed.appendChild(welcome);

    /* 输入区 */
    var composer = el('div', 'saig-composer-wrap');
    var attachBar = el('div', 'saig-attach-bar');
    attachBar.hidden = true;
    var statusNote = el('div', 'saig-status-note');
    statusNote.hidden = true;
    statusNote.setAttribute('role', 'status');

    var textarea = el('textarea', 'saig-textarea');
    textarea.placeholder = '描述企业现状：行业、人数、在用系统、最头疼的事、预算与上线期望…';
    textarea.rows = 2;
    textarea.setAttribute('aria-label', '企业现状描述');
    textarea.setAttribute('enterkeyhint', 'send');

    var foot = el('div', 'saig-composer-foot');
    var toolRow = el('div', 'saig-tool-row');
    var fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.className = 'saig-file-input';
    fileInput.accept = '.txt,.md,.csv,.json';
    fileInput.multiple = true;
    fileInput.tabIndex = -1;
    fileInput.setAttribute('aria-hidden', 'true');
    var fileBtn = btn('saig-tool-btn', 'clip', '上传资料');
    fileBtn.title = '读取 .txt / .md / .csv / .json，仅在本机解析';
    var voiceBtn = btn('saig-tool-btn', 'mic', '语音');
    var metricBtn=btn('saig-tool-btn','list','经营指标')
    metricBtn.id='inputMetrics'
    metricBtn.onclick=function(){
      if(state.busy)return
      const initial=state.result?.metrics||state.metrics||metrics.calculate({})
      measure.open(initial,async function(m,id){
        if(state.recordId){
          const out=await apiPost('./api/diagnoses/'+encodeURIComponent(state.recordId)+'/metrics',{metrics:m.values,idempotencyKey:id})
          adoptRecord(out.record,false,null)
          window.dispatchEvent(new CustomEvent('saig:diagnosis-created',{detail:out}))
        }else{
          state.metrics=m
          showNotice(m.complete?'经营指标已录入，将随本次访谈核算。':'已保留填写的指标，缺项不计算回报率。')
          if(E.firstUnanswered(state.answers)<0)await runDiagnosisAndRender(false)
        }
      },!state.recordId)
    }
    toolRow.append(fileInput, fileBtn, metricBtn, voiceBtn, el('span', 'saig-composer-hint', '回车发送'));
    var sendBtn = btn('saig-primary-btn saig-send-btn', 'send', '发送');
    sendBtn.setAttribute('aria-label', '发送并诊断');
    foot.append(toolRow, sendBtn);
    composer.append(attachBar, statusNote, textarea, foot);

    shell.append(head, dimStrip, sampleRow, feed, composer);
    var mountTarget = document.getElementById('clientShellMount');
    (mountTarget || document.body).appendChild(shell);

    dom = {
      modeBar: modeBar, btnSplit: btnSplit, btnSimple: btnSimple, btnPro: btnPro, qrBtn: qrBtn,
      shell: shell, eyebrow: eyebrow, ring: ring, dimStatus: dimStatus, dimChips: dimChips, syncPill: syncPill,
      sampleBtns: sampleBtns, resetBtn: resetBtn, feed: feed, welcome: welcome, guidedBtn: guidedBtn,
      composer: composer, attachBar: attachBar, statusNote: statusNote, textarea: textarea,
      fileInput: fileInput, fileBtn: fileBtn, voiceBtn: voiceBtn, sendBtn: sendBtn
    };

    bindEvents();
    applyView(state.view, false);
    refreshHealthBadge();
    updateProgress();
    if(state.lockedRole==='client') checkEnterpriseSession()
    else maybeLoadClientRecordFromUrl();
  }

  async function checkEnterpriseSession(){
    let session
    try{session=await apiGet('./api/enterprise/session')}
    catch{showNotice('暂时无法连接账户服务，请刷新重试。');return}
    if(!session.commercialMode){maybeLoadClientRecordFromUrl();return}
    if(session.authenticated){
      const leave=el('button','zx-btn','退出')
      leave.type='button'
      leave.title='退出账户'
      leave.onclick=async()=>{await apiPost('./api/enterprise/logout',{});location.reload()}
      dom.resetBtn.after(leave)
      maybeLoadClientRecordFromUrl();return
    }
    const d=el('dialog')
    d.id='zxGate'
    d.setAttribute('aria-label','企业登录')
    d.innerHTML='<form><h2>登录企业端</h2><p>使用顾问分配给本企业的账户查看和填写诊断。</p><label>账户姓名<input name="name" autocomplete="username" maxlength="96" required></label><label>登录码<input name="pin" type="password" inputmode="numeric" autocomplete="current-password" minlength="4" maxlength="16" required></label><p role="alert"></p><button type="submit">登录</button></form>'
    document.body.append(d)
    d.oncancel=e=>e.preventDefault()
    d.onsubmit=async e=>{
      e.preventDefault()
      const form=e.target,go=form.querySelector('button')
      go.disabled=true
      try{
        await apiPost('./api/enterprise/login',{name:form.elements.namedItem('name').value.trim(),pin:form.elements.namedItem('pin').value})
        d.remove();checkEnterpriseSession()
      }catch(error){go.disabled=false;form.elements.namedItem('pin').value='';d.querySelector('p[role]').textContent=error.status===401?'账号或登录码有误。':'未能登录，请稍后重试。'}
    }
    d.showModal()
  }

  /* ---------- 6. 交互与双端同步 ---------- */
  function showNotice(msg) {
    if (!dom.statusNote) return;
    dom.statusNote.textContent = msg || '';
    dom.statusNote.hidden = !msg;
  }

  function updateProgress() {
    var ans = state.answers || {};
    var count = E.answeredCount(ans);
    var fg = dom.ring && dom.ring.querySelector('.zx-ring-fg');
    if (fg) fg.style.strokeDashoffset = String(RING_C * (1 - count / 10));
    var num = dom.ring && dom.ring.querySelector('.zx-ring-num b');
    if (num) num.textContent = String(count);
    if (dom.ring) { dom.ring.setAttribute('aria-valuenow', String(count)); dom.ring.classList.toggle('is-full', count >= 10); }
    var missing = [];
    D.QUESTIONS.forEach(function (q, i) {
      var hit = E.isAnswered(q.id, ans);
      var chip = dom.dimChips && dom.dimChips[i];
      if (chip) {
        chip.classList.toggle('is-hit', hit);
        chip.title = TOPICS[i] + '：' + (hit ? E.answerText(q.id, ans) : '待补充');
      }
      if (!hit) missing.push(DIM_SHORT[i]);
    });
    if (dom.dimStatus) {
      dom.dimStatus.textContent = count >= 10 ? '10 维信息已齐' : '已识别 ' + count + ' / 10 维' + (missing.length && missing.length <= 4 ? ' · 待补 ' + missing.join('、') : '');
    }
  }
  function updateDimBadge() { updateProgress(); }

  function updateSyncPill() {
    var p = dom.syncPill;
    if (!p) return;
    var sign = state.signOff || (state.aiVerdict && state.aiVerdict.sign_off) || null;
    if (!state.recordId) {
      p.className = 'zx-sync-pill is-idle';
      p.textContent = state.result ? '本地测算' : '未提交';
      return;
    }
    if (sign && sign.status === 'signed') {
      var ov = state.aiVerdict && state.aiVerdict.human_override;
      var dec = (ov && ov.decision) || sign.finalDecision || (state.aiVerdict && state.aiVerdict.decision);
      var m = DECISION_META[dec] || { short: '已确认' };
      p.className = 'zx-sync-pill is-ok';
      setIconLabel(p, 'check', '顾问已签发 · ' + m.short);
    } else {
      p.className = 'zx-sync-pill is-wait';
      setIconLabel(p, null, '待顾问签发');
    }
  }

  function markSample(j) {
    state.sampleIdx = j;
    (dom.sampleBtns || []).forEach(function (b, i) {
      b.setAttribute('aria-pressed', String(i === j));
      b.classList.toggle('is-on', i === j);
    });
  }

  function renderAttachments() {
    dom.attachBar.innerHTML = '';
    if (!state.attachments.length) { dom.attachBar.hidden = true; return; }
    dom.attachBar.hidden = false;
    state.attachments.forEach(function (att, idx) {
      var pill = el('span', 'saig-attach-pill');
      pill.appendChild(iconEl('span', 'saig-attach-name', 'doc', att.name));
      var rm = btn('saig-attach-rm', 'close', '');
      rm.setAttribute('aria-label', '移除附件 ' + att.name);
      rm.addEventListener('click', function () { state.attachments.splice(idx, 1); renderAttachments(); });
      pill.appendChild(rm);
      dom.attachBar.appendChild(pill);
    });
  }

  function readLocalFiles(fileList) {
    var files = Array.from(fileList || []);
    if (!files.length) return;
    var allowed = /\.(txt|md|csv|json)$/i;
    var validFiles = files.filter(function (f) { return allowed.test(f.name) && f.size < 2 * 1024 * 1024; });
    if (!validFiles.length) { showNotice('支持 .txt、.md、.csv、.json 文本资料（单个 2 MB 以内）。'); return; }
    showNotice('');
    validFiles.forEach(function (f) {
      var reader = new FileReader();
      reader.onload = function () {
        state.attachments.push({ name: f.name, text: tryParseStructuredFile(f.name, reader.result) });
        renderAttachments();
      };
      reader.readAsText(f, 'utf-8');
    });
  }

  function msgWrap(kind) {
    var wrap = el('div', 'saig-msg ' + (kind === 'user' ? 'saig-msg-user' : 'saig-msg-agent'));
    var bubble = el('div', kind === 'user' ? 'saig-bubble-user' : 'saig-bubble-agent');
    wrap.appendChild(bubble);
    dom.feed.appendChild(wrap);
    return { wrap: wrap, bubble: bubble };
  }

  function appendUserBubble(text, fileNames) {
    var m = msgWrap('user');
    if (fileNames && fileNames.length) m.bubble.appendChild(iconEl('div', 'saig-bubble-file-tag', 'clip', '已读取：' + fileNames.join('、')));
    m.bubble.appendChild(el('div', '', text));
    reveal(m.wrap);
    return m;
  }

  function createStepsRow(stepItems) {
    var row = el('div', 'saig-steps-row');
    stepItems.forEach(function (item) {
      var label = typeof item === 'string' ? item : item.label;
      var warn = typeof item === 'object' && item.warn;
      row.appendChild(iconEl('span', 'saig-step-pill ' + (warn ? 'is-warn' : 'is-done'), warn ? 'alert' : 'check', label));
    });
    return row;
  }

  function createPendingBubble(loadingText) {
    var m = msgWrap('agent');
    var row = el('div', 'saig-loading-row');
    row.append(el('span', 'saig-spinner'), el('span', '', loadingText || 'AI 顾问分析中…'));
    m.bubble.appendChild(row);
    reveal(m.wrap);
    return m;
  }

  function setBusy(flag) {
    state.busy = Boolean(flag);
    if (dom.sendBtn) {
      dom.sendBtn.disabled = state.busy;
      setIconLabel(dom.sendBtn, state.busy ? null : 'send', state.busy ? '分析中…' : '发送');
    }
    if (dom.shell) dom.shell.classList.toggle('is-busy', state.busy);
  }

  /* 企业端裁决卡：结论 + 置信度 + 依据（无覆写按钮，角色隔离） */
  function buildLlmVerdictCard(verdict) {
    if (!verdict) return null;
    var ov = verdict.human_override && OVERRIDABLE.indexOf(verdict.human_override.decision) >= 0 ? verdict.human_override : null;
    var finalDecision = ov ? ov.decision : verdict.decision;
    var meta = DECISION_META[finalDecision] || { short: '顾问研判', icon: 'bulb', tone: 'is-info', desc: '' };
    var box = el('div', 'saig-llm-verdict ' + meta.tone);
    box.setAttribute('data-decision', finalDecision || '');

    var top = el('div', 'saig-llm-top');
    var iconBox = el('span', 'saig-llm-icon');
    iconBox.appendChild(svgIcon(meta.icon));
    var main = el('div', 'saig-llm-main');
    var badges = el('div', 'saig-llm-badges');
    badges.appendChild(el('span', 'saig-llm-badge ' + meta.tone, meta.short));
    if (ov) badges.appendChild(iconEl('span', 'saig-llm-badge is-human', 'hand', '顾问已复核调整'));
    var title = ov ? '顾问复核：' + meta.desc : (verdict.verdict_label || meta.desc || '已完成 AI 顾问研判');
    main.append(badges, el('div', 'saig-llm-title', title));

    top.append(iconBox, main);
    box.appendChild(top);

    if (verdict.reasoning) box.appendChild(el('p', 'saig-llm-reason', verdict.reasoning));

    var hasEv = Array.isArray(verdict.evidence) && verdict.evidence.length;
    var hasRisk = Array.isArray(verdict.risk_flags) && verdict.risk_flags.length;
    if (hasEv) {
      var evList = el('ul', 'saig-llm-evidence');
      verdict.evidence.slice(0, 4).forEach(function (ev) { evList.appendChild(el('li', '', ev)); });
      box.appendChild(evList);
    }
    if (verdict.suggested_action) box.appendChild(iconEl('div', 'saig-llm-action', 'target', '下一步：' + verdict.suggested_action));

    var foot = el('div', 'saig-llm-foot');
    var srcRow = el('div', 'saig-llm-badges');
    srcRow.append(iconEl('span', 'saig-llm-badge is-line', 'engine', modelLabel(verdict)), iconEl('span', 'saig-llm-badge is-ok', 'shield', '不承诺收益'));
    if (hasRisk) verdict.risk_flags.slice(0, 3).forEach(function (rf) { srcRow.appendChild(iconEl('span', 'saig-llm-badge is-warn', 'alert', riskLabel(rf))); });
    foot.appendChild(srcRow);
    if (ov && ov.reason) foot.appendChild(el('div', 'saig-llm-ov-note', '顾问说明：' + ov.reason));
    box.appendChild(foot);
    return box;
  }

  /* 10 问答卷回显 */
  function createDimsBox(ans) {
    var box = el('div', 'saig-dims-box');
    var count = E.answeredCount(ans);
    var title = el('div', 'saig-dims-title');
    title.append(iconEl('span', '', 'list', '10 问答卷'), el('span', 'zx-num', count + ' / 10'));
    var grid = el('dl', 'saig-dims-grid');
    D.QUESTIONS.forEach(function (q, i) {
      var hit = E.isAnswered(q.id, ans);
      var row = el('div', 'saig-dim-chip ' + (hit ? 'is-hit' : 'is-miss'));
      row.append(el('dt', 'saig-dim-k', TOPICS[i]), el('dd', '', hit ? E.answerText(q.id, ans) : '待补充'));
      grid.appendChild(row);
    });
    box.append(title, grid);
    return box;
  }

  function saveBlob(text, type, name) {
    var url = URL.createObjectURL(new Blob([text], { type: type }));
    var link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 15000);
  }
  async function downloadReport(res,recordId,kind){
    if(!recordId)return showNotice('请连接服务端确认签发状态后再下载。')
    try{
      const file=await fetch('./api/diagnoses/'+encodeURIComponent(recordId)+'/export?format='+kind,{headers:clientHeaders(),cache:'no-store'})
      if(!file.ok)return showNotice((await file.json()).error||'报告尚未签发。')
      const body=await file.text()
      if(kind==='json'){
        const {id,result,aiVerdict,signOff}=JSON.parse(body)
        saveBlob(JSON.stringify({recordId:id,result,aiVerdict,signOff},null,2),'application/json;charset=utf-8',R.fileName(res).replace(/\.html$/i,'.json'))
      }else saveBlob(body,file.headers.get('content-type'),R.fileName(res).replace(/\.html$/i,'.'+kind))
    }catch{showNotice('无法核对报告状态，请恢复连接后重试。')}
  }

  function appendAdvisorQaBubble(questionText) {
    if (!state.result) return;
    var pending = createPendingBubble('结合本次诊断报告解答中…');
    setBusy(true);
    speakStart('正在核对本次报告的依据。')
    return apiPost('./api/chat/followup', {
      question: questionText,
      answers: state.answers,
      result: state.result,
      recordId: state.recordId
    }).then(function (res) {
      pending.bubble.innerHTML = '';
      pending.bubble.appendChild(createStepsRow(['读取本次诊断报告', modelLabel(res), '核对试点条件']));
      speakFinish((res.reasoning||res.verdict_label||'')+'。'+(res.suggested_action||''))
      var card = buildLlmVerdictCard(res);
      if (card) pending.bubble.appendChild(card);
      var shown=new Set([res.reasoning,...(res.evidence||[]),res.suggested_action].filter(Boolean).map(paper.text))
      var reference=Array.from(new Set((res.fallbackItems||[]).map(paper.text))).filter(x=>x&&!shown.has(x))
      if (reference.length) {
        var box = el('div', 'saig-qa-card');
        box.appendChild(iconEl('div', 'saig-qa-title', 'rule', '测算依据：' + (res.fallbackTitle || '报告规则')));
        var ul = el('ul', 'saig-qa-list');
        reference.forEach(function (it) { ul.appendChild(el('li', '', it)); });
        box.appendChild(ul);
        pending.bubble.appendChild(box);
      }
    }).catch(function () {
      var ans = R.answerFollowup(state.result, questionText);
      speakFinish(ans?.items?.slice(0,2).join('。')||'请补充具体问题。')
      pending.bubble.innerHTML = '';
      if (!ans) { pending.bubble.appendChild(el('p', '', '暂时无法解答，请换个问法或查看完整报告。')); return; }
      pending.bubble.appendChild(createStepsRow(['读取本次诊断报告', { label: '离线规则依据', warn: true }, '核对试点条件']));
      var box = el('div', 'saig-qa-card');
      box.appendChild(iconEl('div', 'saig-qa-title', 'bulb', ans.title));
      var ul = el('ul', 'saig-qa-list');
      ans.items.forEach(function (it) { ul.appendChild(el('li', '', it)); });
      box.appendChild(ul);
      pending.bubble.appendChild(box);
    }).finally(function () {
      setBusy(false);
      reveal(pending.wrap);
    });
  }

  function fmtTimeShort(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return (d.getMonth() + 1) + '-' + String(d.getDate()).padStart(2, '0') + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function buildSignOffBanner(aiVerdict, signOff, recordId) {
    var sign = signOff || (aiVerdict && aiVerdict.sign_off) || null;
    var ov = aiVerdict && aiVerdict.human_override && OVERRIDABLE.indexOf(aiVerdict.human_override.decision) >= 0 ? aiVerdict.human_override : null;
    var isSigned = Boolean(sign && sign.status === 'signed');
    var banner = el('div', 'saig-signoff-banner ' + (isSigned ? 'is-signed' : 'is-pending'));
    banner.setAttribute('data-record-id', recordId || '');
    var badge = iconEl('span', 'saig-signoff-pill ' + (isSigned ? 'is-ok' : 'is-wait'), isSigned ? 'check' : 'spark', isSigned ? '顾问已签发' : '待顾问复核签发');
    var text;
    if (isSigned) {
      var finalDec = (ov && ov.decision) || (sign && sign.finalDecision) || (aiVerdict && aiVerdict.decision) || '';
      var meta = DECISION_META[finalDec] || { short: '已确认' };
      text = '最终结论「' + meta.short + '」 · ' + (sign.operator || '知序资深顾问') + (sign.signedOffAt ? ' · ' + fmtTimeShort(sign.signedOffAt) : '') + (sign.reason ? ' · ' + sign.reason : '');
    } else {
      text = recordId ? '已送达顾问复核台，签发后此处自动更新' : '本地测算结果，联网后可提交顾问复核';
    }
    banner.append(badge, el('span', 'saig-signoff-text', text));
    return banner;
  }

  function buildReportCard(res, aiVerdict, signOff, recordId) {
    var card = el('div', 'saig-report-card');
    if (recordId) card.setAttribute('data-client-record-id', recordId);

    var head = el('div', 'saig-report-head');
    var left = el('div', 'saig-report-id');
    left.append(
      el('div', 'saig-report-company', res.company.name),
      el('div', 'saig-report-meta', res.company.industryLabel + ' · ' + res.company.sizeLabel + ' · 预算 ' + res.budget.label + ' · 第 ' + (res.review?.version||1)+' 版')
    );
    head.append(left, el('div', 'saig-stage-pill', res.readiness.stage + ' · ' + res.readiness.overall + ' 分'));

    var body = el('div', 'saig-report-body');
    body.appendChild(buildSignOffBanner(aiVerdict, signOff, recordId || state.recordId));
    var verdictSlot = el('div', 'saig-client-verdict-slot');
    var verdictNode = buildLlmVerdictCard(aiVerdict);
    if (verdictNode) verdictSlot.appendChild(verdictNode);
    body.appendChild(verdictSlot);
    body.appendChild(el('p', 'saig-summary-lead', res.summary));

    var kpis = el('dl', 'saig-kpi-strip');
    function kpi(k, v, s) {
      var box = el('div', 'saig-kpi-box');
      box.append(el('dt', 'saig-kpi-k', k), el('dd', 'saig-kpi-v', v));
      if (s) box.appendChild(el('dd', 'saig-kpi-s', s));
      kpis.appendChild(box);
    }
    kpi('综合准备度', res.readiness.overall + ' / 100', '短板：' + res.readiness.weakest.label);
    kpi('首年投入区间', E.wanRange(res.totals.totalLo, res.totals.totalHi), res.budget.phased ? '分 ' + res.plan.phases.length + ' 期推进' : '预算内同批推进');
    kpi('首个上线', res.timeline.firstLaunchLo + '–' + res.timeline.firstLaunchHi + ' 周', '总排期 ' + res.plan.totalWeeks + ' 周');
    body.appendChild(kpis);

    body.appendChild(el('div', 'saig-section-h', '三项可落地智能体'));
    var agentsGrid = el('ol', 'saig-agents-list');
    res.agents.forEach(function (ag, idx) {
      var item = el('li', 'saig-agent-mini');
      var top = el('div', 'saig-agent-top');
      top.append(el('span', 'saig-agent-num', String(idx + 1).padStart(2, '0')), el('span', 'saig-agent-title', ag.name), el('span', 'saig-agent-cat', ag.catLabel));
      var foot = el('div', 'saig-agent-foot');
      foot.append(el('span', '', ag.cost.weeks.lo + '–' + ag.cost.weeks.hi + ' 周'), el('span', '', '建设 ' + E.wanRange(ag.cost.buildLo, ag.cost.buildHi)));
      item.append(top, el('div', 'saig-agent-desc', ag.oneLine), foot);
      agentsGrid.appendChild(item);
    });
    body.appendChild(agentsGrid);

    body.appendChild(iconEl('div', 'saig-redline-box', 'shield', '不承诺任何收益、节省或增长数字；价格为假设单价表下的区间测算，供预算规划与比价参考。'));

    var qaRow = el('div', 'saig-qa-chips');
    qaRow.appendChild(el('span', 'saig-qa-label', '继续追问'));
    ['为什么推荐这 3 个智能体？', '首期怎么试点与验收？', '预算和工期怎么分期？', '人工审核边界有哪些？'].forEach(function (qText) {
      var qBtn = el('button', 'saig-choice-btn', qText);
      qBtn.type = 'button';
      qBtn.addEventListener('click', function () {
        if (state.busy) return;
        appendUserBubble(qText, []);
        appendAdvisorQaBubble(qText);
      });
      qaRow.appendChild(qBtn);
    });
    body.appendChild(qaRow);

    var calculation=el('details','zx-client-calculation')
    calculation.append(el('summary','','查看试点测算与依据'))
    var math=el('div','zx-mcalc')
    math.innerHTML=measure.detail(res.metrics)
    calculation.append(math)
    body.append(calculation)
    var actions = el('div', 'saig-report-actions');
    var dlBtn = btn('saig-primary-btn', 'download', '下载报告');
    dlBtn.addEventListener('click', function () { downloadReport(res,recordId,'html'); });
    var mdBtn = btn('saig-ghost-btn', 'doc', '文本');
    mdBtn.addEventListener('click', function () { downloadReport(res,recordId,'md'); });
    var jsonBtn = btn('saig-ghost-btn', 'braces', '数据');
    jsonBtn.addEventListener('click', function () { downloadReport(res,recordId,'json'); });
    var nextBtn = btn('saig-ghost-btn', 'refresh', '诊断下一家');
    nextBtn.addEventListener('click', function () { resetConversation(); });
    if((res.review?.strict||state.strict)&&signOff?.status!=='signed'){
      ;[dlBtn,mdBtn,jsonBtn].forEach(b=>b.disabled=true)
      actions.append(el('p','zx-review-needed','已开启人工审批，顾问签发后可下载。'))
    }
    actions.append(dlBtn, mdBtn, jsonBtn, nextBtn);
    body.appendChild(actions);

    card.append(head, body);
    return card;
  }

  /* ---------- 对话式 10 问 ---------- */
  function closeOpenQuestionCards() {
    dom.feed.querySelectorAll('.zx-qcard:not(.is-answered)').forEach(function (c) {
      c.classList.add('is-answered');
      var ctl = c.querySelector('.zx-qctl');
      if (ctl) ctl.remove();
    });
  }

  function choice(label, pressed, onClick, optId) {
    var b = el('button', 'saig-choice-btn' + (pressed ? ' is-selected' : ''), label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(Boolean(pressed)));
    if (optId) b.setAttribute('data-qopt', optId);
    b.addEventListener('click', onClick);
    return b;
  }

  function commitAnswer(card, q) {
    card.classList.add('is-answered');
    var ctl = card.querySelector('.zx-qctl');
    if (ctl) ctl.remove();
    state.isSample = false;
    updateProgress();
    appendUserBubble(E.answerText(q.id, state.answers) || '已回答', []);
    askNext(E.ack(q.id, state.answers));
  }

  function appendQuestionCard(idx, ackText) {
    closeOpenQuestionCards();
    var q = D.QUESTIONS[idx];
    var m = msgWrap('agent');
    var card = m.bubble;
    card.classList.add('zx-qcard');
    card.setAttribute('data-qid', q.id);
    if (ackText) card.appendChild(el('p', 'zx-ack', ackText));
    card.appendChild(el('div', 'zx-qmeta', '第 ' + String(idx + 1).padStart(2, '0') + ' / 10 问 · ' + TOPICS[idx]));
    card.appendChild(el('p', 'zx-qtitle', E.questionTitle(q, state.answers)));
    speakStart(ackText?ackText.replace(/[。！？]+$/,'')+'。':'')
    speakFinish(E.questionTitle(q,state.answers))
    if (q.hint) card.appendChild(el('p', 'zx-qhint', q.hint));

    var ctl = el('div', 'zx-qctl');
    var row = el('div', 'saig-choice-row');
    var confirm = null;
    var a = state.answers;

    function mkConfirm(label) {
      confirm = btn('saig-primary-btn zx-qconfirm', null, label || '确定', 'arrow');
      confirm.setAttribute('data-qconfirm', q.id);
      return confirm;
    }

    if (q.id === 'company') {
      var draft = { name: (a.company && a.company.name) || '', industry: (a.company && a.company.industry) || '' };
      var nameInput = el('input', 'zx-qinput');
      nameInput.type = 'text';
      nameInput.maxLength = 40;
      nameInput.placeholder = '企业名称或简称';
      nameInput.value = draft.name;
      nameInput.setAttribute('aria-label', '企业名称');
      nameInput.setAttribute('data-qinput', 'company');
      ctl.appendChild(nameInput);
      D.INDUSTRIES.forEach(function (ind) {
        row.appendChild(choice(ind.label, draft.industry === ind.id, function (ev) {
          draft.industry = ind.id;
          row.querySelectorAll('button').forEach(function (b) { b.classList.remove('is-selected'); b.setAttribute('aria-pressed', 'false'); });
          ev.currentTarget.classList.add('is-selected');
          ev.currentTarget.setAttribute('aria-pressed', 'true');
          sync();
        }, ind.id));
      });
      ctl.appendChild(row);
      mkConfirm('确定');
      var sync = function () { confirm.disabled = !(nameInput.value.trim() && draft.industry); };
      nameInput.addEventListener('input', sync);
      nameInput.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !confirm.disabled) { e.preventDefault(); confirm.click(); } });
      confirm.addEventListener('click', function () {
        state.answers.company = { name: nameInput.value.trim().slice(0, 40), industry: draft.industry };
        commitAnswer(card, q);
      });
      ctl.appendChild(confirm);
      sync();
    } else if (q.type === 'multi') {
      var picked = Array.isArray(a[q.id]) ? a[q.id].slice() : [];
      var opts = q.id === 'pains' ? (function () { var f = E.painOptions(a.company && a.company.industry); return f.relevant.concat(f.others); })() : (D[q.options] || []);
      var renderMulti = function () {
        row.innerHTML = '';
        opts.forEach(function (o) {
          var on = picked.indexOf(o.id) >= 0;
          row.appendChild(choice((q.id === 'pains' && on ? (picked.indexOf(o.id) + 1) + ' · ' : '') + o.label, on, function () {
            if (picked.indexOf(o.id) >= 0) picked = picked.filter(function (x) { return x !== o.id; });
            else if (o.id === 'none') picked = ['none'];
            else if (picked.length >= q.max) { showNotice('最多选择 ' + q.max + ' 项，请先取消一项。'); return; }
            else picked = picked.filter(function (x) { return x !== 'none'; }).concat(o.id);
            showNotice('');
            renderMulti();
          }, o.id));
        });
        if (confirm) confirm.disabled = !picked.length;
      };
      ctl.appendChild(row);
      var noteInput = null;
      if (q.id === 'pains') {
        noteInput = el('input', 'zx-qinput');
        noteInput.type = 'text';
        noteInput.maxLength = 200;
        noteInput.placeholder = '补充实际困难（选填）';
        noteInput.value = a.painNote || '';
        noteInput.setAttribute('aria-label', '补充实际困难');
        ctl.appendChild(noteInput);
      }
      mkConfirm('确定');
      confirm.addEventListener('click', function () {
        state.answers[q.id] = picked.slice();
        if (noteInput) state.answers.painNote = noteInput.value.trim();
        commitAnswer(card, q);
      });
      ctl.appendChild(confirm);
      renderMulti();
    } else if (q.type === 'budget') {
      D.BUDGETS.forEach(function (b) {
        row.appendChild(choice(b.label, a.budget && a.budget.tier === b.id, function () {
          state.answers.budget = { tier: b.id, custom: null };
          commitAnswer(card, q);
        }, b.id));
      });
      ctl.appendChild(row);
      var custom = el('label', 'zx-qnum');
      var numInput = el('input');
      numInput.type = 'number';
      numInput.min = '0.1';
      numInput.max = '99999';
      numInput.step = '0.1';
      numInput.placeholder = '或填上限';
      numInput.setAttribute('aria-label', '预算上限（万元）');
      custom.append(numInput, el('span', '', '万元'));
      mkConfirm('确定');
      confirm.disabled = true;
      numInput.addEventListener('input', function () { confirm.disabled = !(Number(numInput.value) > 0 && numInput.validity.valid); });
      numInput.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !confirm.disabled) { e.preventDefault(); confirm.click(); } });
      confirm.addEventListener('click', function () {
        state.answers.budget = { tier: null, custom: Math.round(Number(numInput.value) * 10) / 10 };
        commitAnswer(card, q);
      });
      var crow = el('div', 'zx-qrow');
      crow.append(custom, confirm);
      ctl.appendChild(crow);
    } else {
      (D[q.options] || []).forEach(function (o) {
        row.appendChild(choice(o.label, a[q.id] === o.id, function () {
          state.answers[q.id] = o.id;
          commitAnswer(card, q);
        }, o.id));
      });
      ctl.appendChild(row);
    }

    if (idx >= 2) {
      var skip = btn('zx-link-btn', 'spark', '其余按行业稳健默认值补齐，直接出报告');
      skip.addEventListener('click', function () {
        if (state.busy) return;
        closeOpenQuestionCards();
        state.guided = false;
        runDiagnosisAndRender(true);
      });
      ctl.appendChild(skip);
    }
    card.appendChild(ctl);
    reveal(m.wrap);
    var focusable = ctl.querySelector('input, button');
    if (focusable && window.matchMedia && window.matchMedia('(min-width: 901px)').matches) focusable.focus({ preventScroll: true });
  }

  function askNext(ackText) {
    dom.welcome.hidden=true
    var idx = E.firstUnanswered(state.answers);
    if (idx < 0) {
      state.guided = false;
      if (ackText) { var m = msgWrap('agent'); m.bubble.appendChild(el('p', 'zx-ack', ackText)); }
      return runDiagnosisAndRender(false);
    }
    appendQuestionCard(idx, ackText);
  }

  function startGuided() {
    if (state.busy) return;
    if (state.result) resetConversation(true);
    state.guided = true;
    state.isSample = false;
    markSample(-1);
    askNext();
  }

  /* ---------- 补齐关键信息的追问（自由口述路径） ---------- */
  function renderFollowupContent(bubble, missing, analyzeRes) {
    bubble.innerHTML = '';
    var isNeedInfo = Boolean(analyzeRes && (analyzeRes.isIrrelevant || analyzeRes.decision === 'NEED_ENTERPRISE_INFO'));
    bubble.appendChild(createStepsRow(isNeedInfo
      ? [modelLabel(analyzeRes) + ' 识别输入', { label: '缺少企业关键现状', warn: true }]
      : [modelLabel(analyzeRes) + ' 语义解析', '匹配痛点与系统', { label: '还差 ' + missing.length + ' 项关键信息', warn: true }]));

    var verdictNode = buildLlmVerdictCard(analyzeRes);
    if (verdictNode) bubble.appendChild(verdictNode);
    bubble.appendChild(createDimsBox(state.answers));

    var fu = el('div', 'saig-followup-box');
    fu.appendChild(el('div', 'saig-followup-q', isNeedInfo ? '请用一句话说说行业、人数、最头疼的事和预算，或点选补齐：' : '点选补齐关键信息，即可生成报告：'));

    var groups = {
      company: { t: '所属行业', list: D.INDUSTRIES, on: function (x) { return state.answers.company && state.answers.company.industry === x.id; }, set: function (x) { state.answers.company = state.answers.company || {}; state.answers.company.industry = x.id; if (!String(state.answers.company.name || '').trim()) state.answers.company.name = x.label.replace(/\s*[（(].*$/, '') + '示例企业'; } },
      pains: { t: '最核心的业务痛点', list: (function () { var id = (state.answers.company && state.answers.company.industry) || 'other'; var f = E.painOptions(id); return f.relevant.concat(f.others).slice(0, 6); })(), on: function (x) { return Array.isArray(state.answers.pains) && state.answers.pains.indexOf(x.id) >= 0; }, set: function (x) { state.answers.pains = [x.id]; } },
      budget: { t: '年度预算区间', list: D.BUDGETS, on: function (x) { return state.answers.budget && state.answers.budget.tier === x.id; }, set: function (x) { state.answers.budget = { tier: x.id, custom: null }; } },
      compliance: { t: '数据能否交给云端 AI 服务', list: D.COMPLIANCE, on: function (x) { return state.answers.compliance === x.id; }, set: function (x) { state.answers.compliance = x.id; } },
      size: { t: '员工规模', list: D.SIZES, on: function (x) { return state.answers.size === x.id; }, set: function (x) { state.answers.size = x.id; } },
      timeline: { t: '期望上线时间', list: D.TIMELINES, on: function (x) { return state.answers.timeline === x.id; }, set: function (x) { state.answers.timeline = x.id; } }
    };
    missing.slice(0, 2).forEach(function (dimKey) {
      var g = groups[dimKey];
      if (!g) return;
      var group = el('div', 'saig-followup-group');
      group.appendChild(el('div', 'saig-followup-sub', g.t));
      var rowC = el('div', 'saig-choice-row');
      g.list.forEach(function (x) {
        rowC.appendChild(choice(x.label, g.on(x), function () { g.set(x); onFollowupUpdated(); }, x.id));
      });
      group.appendChild(rowC);
      fu.appendChild(group);
    });

    var autoRow = el('div', 'saig-autofill-row');
    var guideBtn = btn('saig-ghost-btn', 'list', '逐项回答剩余问题');
    guideBtn.addEventListener('click', function () {
      if (state.busy) return;
      state.guided = true;
      askNext();
    });
    autoRow.append(guideBtn);
    fu.appendChild(autoRow);
    bubble.appendChild(fu);
  }

  function appendFollowupBubble(missing, analyzeRes) {
    var m = msgWrap('agent');
    renderFollowupContent(m.bubble, missing, analyzeRes);
    reveal(m.wrap);
  }

  function onFollowupUpdated() {
    if (state.busy) return;
    updateProgress();
    var miss = getMissingFollowups(state.answers);
    if (!miss.length) {
      state.answers = fillRobustDefaults(state.answers);
      runDiagnosisAndRender(false);
    } else {
      appendFollowupBubble(miss, null);
    }
  }

  /* ---------- 诊断结果渲染与签发同步 ---------- */
  function syncStamp(rec) {
    return JSON.stringify({
      strict:!!rec.strict,updatedAt: (rec && rec.updatedAt) || '',
      ov: (rec && rec.aiVerdict && rec.aiVerdict.human_override) || null,
      signOff: (rec && rec.signOff) || null
    });
  }

  function renderDiagnosisIntoBubble(bubble, usedDefaults, res, aiVerdict, isOfflineFallback, signOff, recordId) {
    bubble.innerHTML = '';
    bubble.classList.add('is-report');
    bubble.appendChild(createStepsRow([
      '10 项信息齐全',
      isOfflineFallback ? { label: '本机试算', warn: true } : '已核对工期与费用',
      isOfflineFallback ? '本地生成区间报告' : '已送达顾问复核台'
    ]));
    bubble.appendChild(buildReportCard(res, aiVerdict, signOff, recordId));
    updateSyncPill();
    updateProgress();
  }

  function refreshClientCardSync(record) {
    if (!record || !state.recordId || record.id !== state.recordId) return;
    state.strict=!!record.strict
    state.aiVerdict = record.aiVerdict || state.aiVerdict;
    state.signOff = record.signOff || null;
    if (record.result) state.result = record.result;
    dom.feed.querySelectorAll('.saig-report-card[data-client-record-id="' + record.id + '"]').forEach(function (card) {
      card.replaceWith(buildReportCard(record.result,state.aiVerdict,state.signOff,record.id))
    });
    updateSyncPill();
  }

  function pollClientDiagnosis() {
    if (!state.recordId || document.visibilityState === 'hidden') return;
    apiGet('./api/diagnoses/' + encodeURIComponent(state.recordId)).then(function (res) {
      var rec = res && res.record;
      if (!rec||rec.id!==state.recordId) return
      if(res.nextRecordId){
        return apiGet('./api/diagnoses/'+encodeURIComponent(res.nextRecordId)).then(next=>{
          if(state.recordId===rec.id&&next.record)adoptRecord(next.record,false,null)
        })
      }
      var stamp = syncStamp(rec);
      if (stamp !== state.lastSyncStamp) {
        state.lastSyncStamp = stamp;
        refreshClientCardSync(rec);
      }
    }).catch(function () {});
  }

  function adoptRecord(rec, usedDefaults, pendingBubble) {
    state.answers = clone(rec.answers || state.answers);
    state.metrics=rec.result.metrics;state.isSample=!!rec.sample;state.strict=!!rec.strict
    dom.welcome.hidden=true
    state.result = rec.result;
    state.aiVerdict = rec.aiVerdict || null;
    state.signOff = rec.signOff || null;
    state.recordId = rec.id;
    state.lastSyncStamp = syncStamp(rec);
    var bubble = pendingBubble || msgWrap('agent').bubble;
    renderDiagnosisIntoBubble(bubble, usedDefaults, rec.result, rec.aiVerdict, false, rec.signOff, rec.id);
    reveal(bubble.parentNode);
  }

  function maybeLoadClientRecordFromUrl() {
    var recId = readUrlFlag('recordId');
    if (!recId || !/^[a-zA-Z0-9_-]{1,40}$/.test(recId)) return;
    apiGet('./api/diagnoses/' + encodeURIComponent(recId)).then(function (res) {
      var rec = res && res.record;
      if (rec && rec.result) adoptRecord(rec, false, null);
    }).catch(function(e){showNotice(e.message||'无法读取档案，请核对企业专属链接')});
  }

  function runDiagnosisAndRender(usedDefaults, existingPending) {
    if(E.firstUnanswered(state.answers)>=0){
      state.guided=true;setBusy(false);return askNext()
    }
    updateProgress();
    const values=state.metrics?.values||{},content=JSON.stringify([state.answers,values,state.isSample])
    if(content!==draftContent||!draftKey){draftContent=content;draftKey=measure.key()}
    speakStart('访谈信息已齐，正在核算实施范围和成本。')
    var elapsed = Math.round((Date.now() - state.startedAt) / 1000);
    var pending = existingPending || createPendingBubble('AI 顾问裁决并生成诊断报告…');
    setBusy(true);
    return apiPost('./api/diagnose', {
      answers: state.answers,metrics:values,idempotencyKey:draftKey,
      opts: { sample: state.isSample, elapsedSec: elapsed }
    }).then(function (serverRes) {
      var res = serverRes.result || E.diagnose(state.answers, { sample: state.isSample, elapsedSec: elapsed });
      state.result = res;state.metrics=res.metrics;state.strict=!!res.review?.strict
      speakFinish(res.summary+'。'+(res.pilotActions?.[0]||''))
      state.aiVerdict = serverRes.aiVerdict || null;
      state.signOff = (serverRes.record && serverRes.record.signOff) || null;
      state.recordId = (serverRes.record && serverRes.record.id) || null;
      state.lastSyncStamp = syncStamp(serverRes.record);
      window.dispatchEvent(new CustomEvent('saig:diagnosis-created', { detail: serverRes }));
      renderDiagnosisIntoBubble(pending.bubble, usedDefaults, res, state.aiVerdict, false, state.signOff, state.recordId);
    }).catch(function (error) {
      if(error.status){
        pending.bubble.textContent=error.message
        speakFinish(error.message);return
      }
      var res = E.diagnose(state.answers, { sample: state.isSample, elapsedSec: elapsed });
      res.metrics=metrics.calculate(values,state.isSample)
      res.review={strict:true,status:'pending',version:1}
      state.result = res
      speakFinish('未能保存到服务端，当前仅供预览。'+res.summary)
      state.aiVerdict = null;
      state.signOff = null;
      state.recordId = null;
      renderDiagnosisIntoBubble(pending.bubble, usedDefaults, res, null, true, null, null);
    }).finally(function () {
      setBusy(false);
      reveal(pending.wrap);
    });
  }

  /* 3 家虚构样例：优先调取服务端已持久化的样例档案，与顾问复核台同步选中 */
  function loadSample(j) {
    if (state.busy) return;
    var s = D.SAMPLES[j];
    if (!s) return;
    resetConversation(true);
    markSample(j);
    state.isSample = true;
    state.answers = clone(s.answers);
    updateProgress();
    appendUserBubble('载入虚构样例企业：' + s.answers.company.name, []);
    var pending = createPendingBubble('调取该企业的诊断档案…');
    setBusy(true);
    apiGet('./api/diagnoses/sample-'+(j+1)).then(function (res) {
      if(!res.record)throw Error('样例不存在')
      return res
    }).then(function (res) {
      setBusy(false);
      adoptRecord(res.record, false, pending.bubble);
      window.dispatchEvent(new CustomEvent('saig:select-record', { detail: { id: res.record.id } }));
    }).catch(function () {
      setBusy(false);
      runDiagnosisAndRender(false, pending);
    });
  }

  function handleUserSubmit(rawText, extraFiles, isPreset) {
    if (state.busy) return;
    var text = String(rawText !== undefined ? rawText : dom.textarea.value || '').trim();
    var files = extraFiles !== undefined ? extraFiles : state.attachments.slice();
    if (!text && !files.length) {
      showNotice('请先描述企业现状，或上传企业资料文件。');
      dom.textarea.focus();
      return;
    }
    showNotice('');

    if (isPreset) {
      resetConversation(true);
      state.isSample = true;
    }
    markSample(-1);

    var combined = text;
    var fileNames = files.map(function (f) { return f.name; });
    if (files.length) combined += '\n' + files.map(function (f) { return f.text; }).join('\n');

    if (!isPreset) {
      dom.textarea.value = '';
      autoGrow();
      state.attachments = [];
      renderAttachments();
    }

    dom.welcome.hidden=true
    appendUserBubble(text || '（已上传企业资料）', fileNames);

    if (state.result && !isPreset && !files.length && /为什么|怎么验收|验收|审核|红线|风险|如何落地|工期怎么|预算怎么|怎么分期|凭什么|依据|roi|回报|盈亏|工时|能省|现金流/i.test(text) && !/(?:改成|改为|调整为|换成|重新诊断|预算\s*\d|私有化|人数|我们是)/.test(text)) {
      return appendAdvisorQaBubble(text);
    }

    var parsed = parseNaturalText(combined, state.answers);
    state.answers = parsed.answers;
    updateProgress();

    if (state.guided && !state.result) {
      var count = E.answeredCount(state.answers);
      return askNext(Object.keys(parsed.hits).length ? '已完成 '+count+' 问，接下来补齐剩余信息。' : '请用下方选项补充这一项。');
    }

    var miss = getMissingFollowups(state.answers);
    if (!miss.length&&(!state.result||Object.keys(parsed.hits).length>0)) return runDiagnosisAndRender(false)
    if (state.result) {
      return appendAdvisorQaBubble(text);
    }

    var pending = createPendingBubble('AI 顾问分析您的描述…');
    setBusy(true);
    var hitCount = E.answeredCount(state.answers);
    speakStart('正在整理访谈信息。')
    return apiPost('./api/chat/analyze', {
      text: combined,
      currentAnswers: state.answers,
      missingDims: miss,
      hitCount: hitCount
    }).then(function (analyzeRes) {
      // 仅把原话中明确识别的事实写入问卷，补问直接沿用十个维度。
      pending.bubble.replaceChildren()
      var facts=dimensionList(state.answers).filter(d=>d.val&&d.key!=='企业').slice(0,3).map(d=>d.key+'为'+d.val).join('，')
      var summary=el('p','zx-ack',hitCount||facts?((facts?facts+'。':'')+'已完成 '+hitCount+' 问，待补 '+miss.length+' 问。'):'请描述企业正在处理的业务，或从第一问开始。')
      pending.bubble.append(summary)
      if(hitCount)pending.bubble.append(createDimsBox(state.answers))
      state.guided=true;setBusy(false);return askNext(summary.textContent)
    }).catch(function(error) {
      pending.bubble.textContent=error.status?error.message:'已保留本次输入，请补充未填信息。'
      state.guided=true;setBusy(false);return askNext()
    });
  }

  /* 新消息可见：滚到底部，但不越过新消息的顶部（长报告从头读） */
  function reveal(node) {
    if (!node || !dom.feed) return;
    window.requestAnimationFrame(function () {
      var feed = dom.feed;
      var behavior = prefersReducedMotion() ? 'auto' : 'smooth';
      var scrollable = /(auto|scroll)/.test(window.getComputedStyle(feed).overflowY) && feed.scrollHeight > feed.clientHeight + 2;
      if (scrollable) {
        var top = node.offsetTop - 12;
        feed.scrollTo({ top: Math.max(0, Math.min(top, feed.scrollHeight - feed.clientHeight)), behavior: behavior });
      } else {
        var rect = node.getBoundingClientRect();
        var absTop = rect.top + window.scrollY - 72;
        var bottom = document.documentElement.scrollHeight - window.innerHeight;
        var composerH = dom.composer ? dom.composer.offsetHeight : 0;
        var target = Math.min(absTop, rect.bottom + window.scrollY + composerH + 16 - window.innerHeight);
        target = Math.max(window.scrollY, Math.min(Math.max(target, 0), bottom));
        if (rect.top < 64 || rect.bottom > window.innerHeight - composerH) window.scrollTo({ top: target, behavior: behavior });
      }
    });
  }
  function scrollToBottom() { var last = dom.feed && dom.feed.lastElementChild; reveal(last); }

  function resetConversation(silent) {
    if(state.busy)return;
    talk?.stop();state.metrics=null;draftKey='';draftContent=''
    dom.welcome.hidden=false
    state.answers = {};
    state.result = null;
    state.aiVerdict = null;
    state.signOff = null;
    state.recordId = null;
    state.lastSyncStamp = '';
    state.isSample = false;
    state.guided = false;
    state.attachments = [];
    state.startedAt = Date.now();
    renderAttachments();
    showNotice('');
    dom.feed.querySelectorAll('.saig-msg').forEach(function (m) { m.remove(); });
    if (!silent) markSample(-1);
    updateProgress();
    updateSyncPill();
    dom.feed.scrollTop = 0;
  }

  function autoGrow() {
    var t = dom.textarea;
    if (!t) return;
    t.style.height = 'auto';
    t.style.height = Math.min(160, Math.max(46, t.scrollHeight)) + 'px';
  }

  /* ---------- 7. 三视图切换与二维码 ---------- */
  function applyView(nextView) {
    var v = nextView === 'client' || nextView === 'simple' ? 'client'
      : nextView === 'consultant' || nextView === 'pro' ? 'consultant'
      : 'split';
    if(state.lockedRole==='client')v='client'
    if(v==='consultant')talk?.stop()
    state.view = v;
    state.mode = v === 'client' ? 'simple' : 'pro';
    document.body.classList.remove('saig-view-split', 'saig-view-client', 'saig-view-consultant', 'saig-mode-simple');
    document.body.classList.add('saig-view-' + v);
    if (v === 'client') document.body.classList.add('saig-mode-simple');
    [[dom.btnSplit, 'split'], [dom.btnSimple, 'client'], [dom.btnPro, 'consultant']].forEach(function (pair) {
      if (!pair[0]) return;
      pair[0].classList.toggle('is-active', v === pair[1]);
      pair[0].setAttribute('aria-selected', String(v === pair[1]));
    });
  }
  function applyMode(nextMode, syncWorkspace) { applyView(nextMode === 'simple' ? 'client' : 'consultant', syncWorkspace); }
  function switchMode(nextMode) { applyView(nextMode, true); }

  function renderQrCard(title, desc, targetUrl, svgMarkup, roleTag) {
    var card = el('div', 'saig-qr-card');
    card.appendChild(el('span', 'saig-qr-role-tag', roleTag));
    card.appendChild(el('strong', '', title));
    card.appendChild(el('p', 'saig-qr-desc', desc));
    var svgWrap = el('div', 'saig-qr-svg-wrap');
    svgWrap.innerHTML = svgMarkup || '';
    card.appendChild(svgWrap);
    var row = el('div', 'saig-qr-actions');
    var copyBtn = btn('saig-ghost-btn', null, '复制链接');
    copyBtn.addEventListener('click', function () {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(targetUrl).then(function () {
          copyBtn.textContent = '已复制';
          setTimeout(function () { copyBtn.textContent = '复制链接'; }, 1500);
        }).catch(function () {});
      }
    });
    var openLink = el('a', 'saig-ghost-btn', '新窗口打开');
    openLink.href = targetUrl;
    openLink.target = '_blank';
    openLink.rel = 'noopener';
    row.append(copyBtn, openLink);
    card.appendChild(row);
    return card;
  }

  function openQrDialog() {
    var dlg = document.getElementById('qrDialog');
    var grid = document.getElementById('qrGridMount');
    if (!dlg || !grid) return;
    grid.innerHTML = '<div class="saig-qr-card"><p>正在生成二维码…</p></div>';
    if (typeof dlg.showModal === 'function') { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute('open', '');
    var activeId=window.__DiagApp?.getActiveId()||state.recordId
    var recQuery=activeId?'&recordId='+encodeURIComponent(activeId):'';
    var baseClean = window.location.origin + window.location.pathname;
    Promise.all([
      apiGet('./api/qrcode?role=client' + recQuery).catch(function () {
        var u = baseClean + '?role=client' + recQuery;
        return { url: u, svg: window.SaigQr ? window.SaigQr.qrSvg(u, { label: '企业负责人端二维码' }) : '' };
      }),
      apiGet('./api/qrcode?role=consultant').catch(function () {
        var u = baseClean + '?role=consultant';
        return { url: u, svg: window.SaigQr ? window.SaigQr.qrSvg(u, { label: '顾问复核台二维码' }) : '' };
      })
    ]).then(function (pair) {
      grid.innerHTML = '';
      grid.appendChild(renderQrCard('企业负责人端', activeId ? '查看本次诊断与顾问签发状态' : '手机完成 10 问诊断', pair[0].url, pair[0].svg, '企业端'));
      grid.appendChild(renderQrCard('顾问复核台', '档案队列、预算重判、人工覆写与签发', pair[1].url, pair[1].svg, '顾问台'));
    });
  }

  /* ---------- 8. 语音输入与事件绑定 ---------- */
  function setupSpeech() {
    talk=window.SaigDialogue?.setup({input:dom.textarea,mic:dom.voiceBtn,notice:showNotice,
      send:text=>handleUserSubmit(text),authorize:()=>!state.busy})
  }

  function bindEvents() {
    if (dom.btnSplit) dom.btnSplit.addEventListener('click', function () { applyView('split', true); });
    if (dom.btnSimple) dom.btnSimple.addEventListener('click', function () { applyView('client', true); });
    if (dom.btnPro) dom.btnPro.addEventListener('click', function () { applyView('consultant', true); });
    if (dom.qrBtn) dom.qrBtn.addEventListener('click', openQrDialog);

    var qrDlg = document.getElementById('qrDialog');
    if (qrDlg) {
      qrDlg.addEventListener('click', function (e) {
        if (e.target === qrDlg || (e.target.closest && e.target.closest('[data-close]'))) {
          if (typeof qrDlg.close === 'function') qrDlg.close(); else qrDlg.removeAttribute('open');
        }
      });
    }

    dom.resetBtn.addEventListener('click', function () { resetConversation(); });
    dom.guidedBtn.addEventListener('click', startGuided);
    dom.sendBtn.addEventListener('click', function () { handleUserSubmit(); });
    dom.textarea.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); handleUserSubmit(); }
    });
    dom.textarea.addEventListener('input', autoGrow);
    dom.fileBtn.addEventListener('click', function () { dom.fileInput.click(); });
    dom.fileInput.addEventListener('change', function (e) { readLocalFiles(e.target.files); e.target.value = ''; });
    dom.composer.addEventListener('dragover', function (e) { e.preventDefault(); dom.composer.classList.add('is-dragover'); });
    dom.composer.addEventListener('dragleave', function () { dom.composer.classList.remove('is-dragover'); });
    dom.composer.addEventListener('drop', function (e) {
      e.preventDefault();
      dom.composer.classList.remove('is-dragover');
      if (e.dataTransfer && e.dataTransfer.files) readLocalFiles(e.dataTransfer.files);
    });
    setupSpeech();
    window.addEventListener('saig:metrics-saved',e=>{
      const rec=e.detail?.record
      if(rec&&rec.parentId===state.recordId)adoptRecord(rec,false,null)
    })
    window.addEventListener('saig:strict',()=>{
      state.strict=true
      dom.feed.querySelectorAll('.saig-report-card').forEach(card=>{
        if(!card.querySelector('.saig-signoff-banner.is-signed'))card.querySelectorAll('.saig-report-actions button:not(:last-child)').forEach(b=>b.disabled=true)
      })
    })

    window.addEventListener('saig:diagnosis-overridden', function (e) {
      var detail = e.detail || {};
      if (detail.record && state.recordId === detail.record.id) {
        state.lastSyncStamp = syncStamp(detail.record);
        refreshClientCardSync(detail.record);
      }
    });
    window.addEventListener('saig:new-diagnosis', function () {
      resetConversation(true);
      markSample(-1);
      if (state.view !== 'consultant') dom.textarea.focus({ preventScroll: true });
    });
    window.setInterval(pollClientDiagnosis, 2500);

    /* 演示接管时保证两端可见 */
    document.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('#saigAutoDemoBtn, #saigManualDemoBtn')) {
        if (state.view === 'client' && state.lockedRole !== 'client') applyView('split', false);
      }
    }, true);
  }

  /* ---------- 9. 挂载与对外接口 ---------- */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', buildShell);
  else buildShell();

  window.__SAIG_SIMPLE__ = {
    parseNaturalText: parseNaturalText,
    fillRobustDefaults: fillRobustDefaults,
    switchMode: switchMode,
    applyMode: applyMode,
    loadSample: loadSample,
    startGuided: startGuided,
    reset: function () { resetConversation(true); }
  };
})();
