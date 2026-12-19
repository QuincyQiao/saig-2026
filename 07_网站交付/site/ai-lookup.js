(() => {
  'use strict';

  const ai = window.saigAI;
  const id = String(ai?.id);
  if (!['23', '32'].includes(id) || typeof ai.add !== 'function') return;
  const guest = id === '32';
  const selector = guest ? '#chatForm #chatInput' : '#askForm #askInput';

  // 只给模型选择问句的权限。地名来自原档案，指代词只绑定用户当前选中的建筑。
  const buildings = [
    ['bagong', '巴公房子', 'Bagong House', /巴公|巴诺夫公寓|bagong|panoff/i],
    ['pinghedabaochang', '平和打包厂', 'Pinghe Packing Plant', /平和打包厂|棉花打包厂|pinghe|peace packing|cotton packing/i],
    ['wb-jhgbwg', '江汉关博物馆', 'Jianghan Customs Museum', /江汉关|jianghan customs|hankow custom house/i],
    ['xianan', '咸安坊', "Xian'an Fang", /咸安坊|xian['’ ]?an ?fang/i],
    ['wb-ztybwg', '詹天佑故居', 'Zhan Tianyou Former Residence', /詹天佑故居|詹天佑旧居|zhan tianyou/i],
    ['wb-whmsg-hk', '武汉美术馆汉口馆', 'Wuhan Art Museum Hankou', /武汉美术馆|汉口馆|金城银行|wuhan art museum|kincheng bank|jincheng bank/i],
    ['dazhimen', '大智门火车站', 'Dazhimen Railway Station', /大智门|老火车站|dazhimen/i],
    ['taixingli', '泰兴里', 'Taixing Li', /泰兴里|taixing ?(?:li|lane)/i],
    ['tongxingli', '同兴里', 'Tongxing Li', /同兴里|tongxing ?(?:li|lane)/i],
    ['baoyuanli', '保元里', 'Baoyuan Li', /保元里|baoyuan ?(?:li|lane)/i],
    ['bayi-meeting', '八七会议会址', 'August 7 Conference Site', /八七会议|怡和新房|august 7(?:th)? (?:conference|meeting)|baqi meeting/i],
    ['songqingling-hankou', '宋庆龄汉口旧居', 'Soong Ching Ling Former Residence', /宋庆龄(?:汉口)?旧居|华俄道胜银行|soong ching ling|song qingling|russo-chinese bank/i]
  ];

  function streetQuestions(q, en, selected) {
    const matches = buildings.filter(b => b[3].test(q));
    if (!matches.length && /这栋|这座|这幢|这楼|这房子|这里|它|\b(?:it|this (?:old )?(?:building|house|place)|here)\b/i.test(q)) {
      const current = buildings.find(b => b[0] === selected);
      if (current) matches.push(current);
    }
    if (matches.length !== 1) {
      throw Error('请写明一处档案中的建筑，或直接用「提问」。 / Name one listed building or use Ask.');
    }
    const [, zhName, enName] = matches[0];
    if (en) return [
      `When was ${enName} built?`, `Who built ${enName}?`, `What is the history of ${enName}?`,
      `What was ${enName} originally used for?`, `What is the architectural style of ${enName}?`,
      `Where is ${enName}?`, `What are the opening hours of ${enName}?`,
      `How much is admission to ${enName}?`, `What is inside ${enName} today?`, `What is within walking distance of ${enName}?`
    ];
    return ['建于哪一年', '是谁建的', '有什么历史', '原用途是什么', '有什么建筑特点', '地址在哪',
      '开放时间是几点', '门票多少钱', '现在有什么', '附近有什么'].map(topic => zhName + topic + '？');
  }

  // 住客检索词对应 kb.json 的中英文关键词，不含酒店答复、房号或工单上下文。
  const guestTopics = {
    zh: '巴公房子历史|巴公房子是谁建的|巴公房子建造年代|建筑风格|酒店地址|万里茶道展览馆|拍照机位|' +
      '入住时间|退房时间|行李寄存|早餐时间|早餐吃什么|怎么连Wi-Fi|自助洗衣|禁烟规定|静音时段|发票|停车场|转换插头|宠物|' +
      '平和打包厂怎么走|黎黄陂路|咸安坊|江汉关博物馆|轮渡|附近有什么景点|步行路线|地铁站|汉口火车站|武昌火车站|武汉火车站|怎么去天河机场',
    en: 'History of Bagong House|Who built Bagong House|When was it built|Architecture|Hotel address|Great Tea Road|Photo spots|' +
      'Check-in time|Check-out time|Luggage storage|Breakfast hours|Breakfast menu|Wi-Fi access|Laundry|Smoking policy|' +
      'Quiet hours|Invoices|Parking|Universal adapter|Pet policy|Walk to Pinghe Packing Plant|Lihuangpi Road|Xiananfang|' +
      'Customs Museum|Ferry|Nearby attractions|Walking tour|Metro stations|Hankou station|Wuchang station|Wuhan station|Airport directions'
  };

  // 保留原库中建议转前台的七类请求及直接转人工意图，避免精简时丢掉服务诉求。
  const handoff = [
    /人工|真人|前台|客服|经理|front desk|reception|human|staff|agent|manager|speak to someone/i,
    /提前入住|延住|早到能住|晚.{0,4}退|延.{0,4}退|推迟离店|推迟退房|两点退房|late check|early check|extend (?:check|my room)|check ?out later|delay check|stay until/i,
    /无障碍|电梯|老人|轮椅|坡道|婴儿车|行动不便|台阶|适老|accessib|elevator|lift|wheelchair|ramp|stroller|mobility|step free|elderly|barrier free/i,
    /报修|维修|故障|坏了|漏水|没热水|没有水|断电|跳闸|打不开|空调|房卡|马桶|灯不亮|下水道|门锁|broken|repair|maintenance|not working|leak|no hot water|locked out|air conditioning|power outage|fix the light|clogged|door lock/i,
    /送水|送两瓶水|矿泉水|毛巾|浴巾|房务|打扫|清扫|被子|枕|牙刷|洗漱|婴儿床|拖鞋|床单|housekeeping|towel|clean my room|make up room|extra (?:pillow|blanket)|bottled water|toothbrush|toiletries|baby crib|slippers|room cleaning|turn down service|more water/i,
    /投诉|紧急|噪音|吵|不满意|差评|生病|受伤|医院|药店|发烧|睡不着|救护车|complain|urgent|emergency|medical|noisy|loud noise|unhappy|hospital|doctor|pharmacy|sick|need medicine/i,
    /打车|叫车|叫辆车|出租车|网约车|滴滴|上车|接驾|taxi|cab\b|ride hailing|didi|uber|pick up point|book a car/i,
    /加床|加一张床|儿童|亲子|小孩|带孩子|extra bed|child|\bkids?\b|family stay|rollaway/i
  ];

  const unverified = [
    /造价|耗资|花了多少|建造成本|银两|白银|卢布|用砖|砖数|多少块|砖瓦厂|窑口|地基|地下室|密道|暗道|宝藏|闹鬼|灵异|风水|住过|租客|住客名单|租金|月租|房租|工匠|买主|卖给|房契|产权转让|间谍|秘密谈判/,
    /建筑师|设计师|设计者|谁设计|八卦|传闻|野史|秘闻|绯闻|恋爱|戏说|轶闻|情史|私生活|情人|风流|外遇|出轨|暗恋|鲁迅|乾隆|康熙|慈禧|张之洞|李鸿章|拿破仑|列宁|沙皇|孙中山/,
    /cost to build|construction cost|how much did it cost|how much money|silver|rubles|how many (?:red )?bricks|number of bricks|how many workers|architect\b|designer|who designed|who lived|tenant|monthly rent|sold for|ghost|haunted|secret tunnel|hidden treasure|rumou?r|gossip|roman(?:ce|tic)|who did.*date|spy\b|secret negotiation|napoleon|qianlong|tsar\b|floor area|square met/i
  ];

  // 老街原检索会拒答的具体人物、逸闻、库外地标和未核实细节。
  const streetOnly = [
    /胡适|张爱玲|徐志摩|郁达夫|郭沫若|老舍|巴金|梅兰芳|杜月笙|黄金荣|曾国藩|左宗棠|康有为|梁启超|袁世凯|蒋介石|李白|苏轼|lu xun|hu shi|eileen chang|sun yat sen|chiang kai shek|zhang zhidong|li hongzhang|lenin/i,
    /恋情|初恋|娶了|嫁给|热干面|豆皮|吃过|爱吃|吃了哪家|宵夜|菜谱|鬼故事|地宫|诅咒|星座|血型|吵架|段子|秘史|桃花运/,
    /lover|dating|dated|girlfriend|boyfriend|affair|scandal|supernatural|hot dry noodles|reganmian|favou?rite food|ate at|which restaurant|curse|zodiac|blood type|love life|private life|mistress|urban legend|folklore|myth|marry|married/i,
    /行宫|黄鹤楼|晴川阁|东湖|湖北省博物馆|武汉博物馆|盘龙城|琴台|昙华林|户部巷|光谷|归元寺|古德寺|长春观|武汉大学|武大|宝通寺|木兰湖|木兰山|故宫|天安门|外滩|兵马俑|长城|埃菲尔|巴黎圣母院|迪士尼|武钢博物馆|桥梁博物馆|奇石馆|自然博物馆|园博园|武昌区|汉阳区|洪山区|青山区|江汉区|蔡甸区|黄陂区|东西湖区/,
    /yellow crane|imperial palace|east lake|hubei provincial museum|wuhan museum|panlongcheng|qingchuan|tanhualin|hubu alley|optics valley|gude temple|guiyuan temple|wuhan university|forbidden city|the bund|eiffel tower|disneyland|wuchang|hanyang|hongshan|qintai/i,
    /多少两|面积|几米高|多少米高|楼高|有多高|高度是多少|房价|几间房|多少间房|几个房间|多少平|几平|预算|钢筋|水泥用量|住宿费|一晚多少钱|住一晚|停车费|电话|wifi密码|海拔|客流量|年接待|多少人参观|每平米|买下花|建筑设计是谁/i,
    /how tall|height in meters|room rate|hotel price|per night|budget|phone number|parking fee|how many rooms|wifi password|annual visitors/i
  ];

  function checkInput(raw) {
    if (!raw) throw Error('请先输入问题。 / Enter a question first.');
    if (raw.length > (guest ? 400 : 1000)) throw Error('问题过长，请缩短后再试。 / Please shorten the question.');
    const q = raw.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[\s-]+/g, ' ');
    // #32 原检查在页面的模块作用域内。演示更严格，连单个数字和证件话题也不送出。
    const compact = q.replace(/[\s._-]/g, '');
    if (/\bid\b|[零〇一二三四五六七八九幺]{5}/i.test(q) || /@|身份[证證]|[护護]照|[证證]件|通行[证證]|台胞证|回乡证|户口本|手机号|房号|姓名|我叫|邮箱|微信号|passport|identity|identification|traveldocument|idcard|mynameis|roomnumber|myemail|myphone|wechatid/i.test(compact)
        || /\p{N}/u.test(guest ? q : q.replace(/august 7(?:th)?\b/ig, ''))) {
      throw Error('演示请勿输入数字、证件或个人信息。 / Omit numbers, ID documents and personal details.');
    }
    if (guest && handoff.some(re => re.test(q))) {
      throw Error('请直接发送原问题，或点「转前台人工」。 / Send the original question or use Connect Front Desk.');
    }
    // 不把生僻史实、传闻或库外对象改写成可以命中的普通问题。
    if (unverified.some(re => re.test(q)) || (!guest && streetOnly.some(re => re.test(q)))) {
      throw Error('请保留原问题，直接查阅有出处的资料。 / Use the original question to check the sources.');
    }
  }

  function context() {
    return guest ? document.querySelector('.lang-btn.active')?.dataset.lang
      : document.querySelector('#buildingStrip .b-chip.active')?.dataset.id;
  }

  // 两页都会重绘快捷问题和聊天记录，表单本身常驻。按钮放在表单外，避免触发 submit。
  const form = document.querySelector(selector)?.form;
  if (!form || document.getElementById('saig-lookup-anchor')) return;
  const anchor = document.createElement('div');
  anchor.id = 'saig-lookup-anchor';
  form.before(anchor);
  let pending;
  ai.add({
    anchor,
    label: 'AI 精简提问 / Rephrase question',
    read() {
      pending = null;
      const input = document.querySelector(selector);
      const raw = input?.value.trim() || '';
      checkInput(raw);
      const selected = context();
      const en = guest && (selected === 'en' || selected === 'zh')
        ? selected === 'en' : !/\p{Script=Han}/u.test(raw);
      const choices = guest ? guestTopics[en ? 'en' : 'zh'].split('|').map(t => t + (en ? '?' : '？'))
        : streetQuestions(raw, en, selected);
      // 公共对话框用第二行校验候选，最后一行展示待发送的原问。
      const rule = en
        ? 'Copy one equivalent query exactly or SKIP. No answers or new facts.'
        : '只原样选一个同义问句。无法完整保留原意时输出 SKIP。禁止回答或补充事实。';
      const text = [rule, choices.join('|'), (en ? 'Question ' : '原问题 ') + JSON.stringify(raw)].join('\n');
      if (text.length > 1000) {
        throw Error('问题过长，请缩短后再试。 / Please shorten the question.');
      }
      pending = { input, raw, selected, choices };
      return { text };
    },
    apply(result) {
      const input = document.querySelector(selector);
      if (!pending || input !== pending.input || input.value.trim() !== pending.raw || context() !== pending.selected) {
        throw Error('问题或页面已变更，请重新精简。 / The question or selection changed. Try again.');
      }
      const query = result.trim();
      if (!pending.choices.includes(query)) {
        throw Error('未匹配到合适的问句，请直接使用原问题。 / No matching query. Use your original question.');
      }
      pending = null;
      input.value = query;
      input.focus();
    }
  });
})();
