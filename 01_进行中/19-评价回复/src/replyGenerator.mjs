/**
 * 「一评一策」个性化回复草稿生成引擎（陶仙居鱼籽炸酱面 · 武汉街坊面馆老板口吻）
 *
 * 特性：
 * 1. 针对具体菜品、口味、配送、包装、错漏、反讽细节精准回应，杜绝千篇一律套话；
 * 2. 支持三种语气微调：sincere（诚恳致歉补救）、neighborly（幽默街坊熟客）、concise（简明务实）；
 * 3. 内置套话禁用清单 + 近期回复相似度去重（避免连续多条回复撞句）；
 * 4. 输出前强制过合规红线检测器（零假评诱导、零隐私泄露、零极限词、零功效词）。
 */

import { checkReplyCompliance } from './compliance.mjs';

export const BANNED_CLICHES = [
  '感谢您的光临',
  '祝您生活愉快',
  '我们会继续努力',
  '感谢您的支持与厚爱',
  '期待您的再次光临',
  '给您带来不便深表歉意',
  '您的满意是我们最大的动力',
  '感谢您的宝贵意见'
];

export const TONE_LABELS = {
  sincere: '诚恳致歉补救',
  neighborly: '幽默街坊熟客',
  concise: '简明务实'
};

const PRAISE_WORDS = {
  taste: '味道',
  noodle: '面条口感',
  fish_roe: '鱼籽',
  delivery: '送餐速度',
  temperature: '出锅热乎',
  packaging: '分装打包',
  service: '备注细节',
  price: '份量'
};

// 主菜优先取面类；顾客只提到小菜时也不把“卤蛋”当成“这碗面”
function pickMainDish(review, dishes = []) {
  const pool = [...(Array.isArray(review.dishesOrdered) ? review.dishesOrdered : []), ...dishes];
  return pool.find((d) => /面/.test(d)) || '招牌鱼籽炸酱面';
}

export function recommendTone(sentiment, riskLevel) {
  if (sentiment === 'negative' || riskLevel === 'high' || riskLevel === 'medium') {
    return 'sincere';
  }
  if (sentiment === 'positive') {
    return 'neighborly';
  }
  return 'concise';
}

function getBigrams(str) {
  const clean = String(str || '').replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, '');
  const set = new Set();
  for (let i = 0; i < clean.length - 1; i++) {
    set.add(clean.slice(i, i + 2));
  }
  return set;
}

export function textSimilarity(a, b) {
  const sa = getBigrams(a);
  const sb = getBigrams(b);
  if (sa.size === 0 || sb.size === 0) return 0;
  let intersect = 0;
  for (const g of sa) {
    if (sb.has(g)) intersect++;
  }
  return intersect / (sa.size + sb.size - intersect);
}

function pickVariant(list, seed) {
  return list[Math.abs(seed) % list.length];
}

function buildNegativeIssueAction(review, classification, tone, v) {
  const { details, dishes, isSarcasm } = classification;
  const mainDish = pickMainDish(review, dishes);
  const parts = [];
  const covered = [];
  const push = (key, text) => { parts.push(text); covered.push(key); };
  // 使用互质步进拆分开场、正文与收尾变体，避免每次换说法落回同一组合
  const vb = v;
  const vo = v + Math.floor(v / 2) * 3;
  const vr = v * 2 + 1 + Math.floor(v / 3);

  if (details.hygieneIssue) {
    push('hygiene',
      pickVariant([
        `看到您反馈这碗${mainDish}吃出了卫生问题，我们心里咯噔一下，这事没有任何借口，是后厨品控失职。今天已立刻排查操作台发网佩戴和当日食材留样`,
        `吃进嘴的东西出卫生岔子实在对不住您！这碗${mainDish}的出品问题我们全责认账，已经把后厨备菜、小菜鲜度和打包台卫生重新过了一遍`,
        `让您对着这碗${mainDish}倒了胃口，实在惭愧。食安是小馆的底线，我们已立刻核查该时段出品环节并清理整顿`,
        `卫生出纰漏一点辩解余地都没有，看到这条反馈我们马上暂停核查该批次备菜与操作台洁净度，逐项排查责任到人`
      ], vb)
    );
  }

  if (details.packagingIssue) {
    push('packaging',
      pickVariant([
        isSarcasm
          ? `您这句调侃把我们说得满脸通红——汤酱洒满袋子确实把好好一顿饭毁了，我们马上把酱袋换成加厚双层封口，汤盒盖边加贴防漏封条`
          : `打开袋子看到汤酱洒得到处都是，换谁都没法好好吃饭。我们立刻给出餐口换加厚防漏酱袋，汤碗盖沿加缠十字封口贴`,
        `餐盒和酱料在路上漏了，弄得您一手油污太糟心了！打包台今天起改用双层自封袋加防压内衬，尽量扛住路上颠簸`,
        `洒漏这事是我们打包不够扎实，没把封口压紧。以后汤汁和炸酱一律加固双层封口，不让袋子再遭殃`,
        `好好的炸酱洒在袋子里太毁心情，出餐台现在改成酱料二次热封加防撞隔层，封好再交骑手`
      ], vb + 1)
    );
  }

  if (details.missingItems.length > 0) {
    const itemsStr = details.missingItems.join('、');
    push('accuracy',
      pickVariant([
        `您点的${itemsStr}没给到位，是我们出餐核单太粗心，连累您吃这顿${mainDish}扫了兴。现在已经要求打包员逐项打勾复核小票`,
        `翻小票一看确实少装了${itemsStr}，白让您加购干等，实在不好意思！我们马上在出餐口立了双人核对规矩，配菜餐具一样样清点再封袋`,
        `错漏了${itemsStr}是我们的硬伤，一点没得辩解。打包环节已经改成按单逐件勾验，避免再漏装错装`,
        `把您单里的${itemsStr}落下了实在不该，出餐台已把小票核对改成唱单复验，装齐配菜餐具才封口`
      ], vb + 2)
    );
  }

  if (details.deliveryIssue === 'severe_delay' && details.textureIssue === 'clumpy') {
    push('delivery+noodle',
      pickVariant([
        isSarcasm
          ? `您先夸面底子好，再点出等了一小时面坨成团，这话听得我们更坐不住——好面被拖凉坨成面饼太可惜了！高峰期出餐调度和拌面底油我们马上一起调，多刷一层防粘油并严格面酱分装`
          : `等了快一小时拿到手还坨成一团，面拌不开换谁都火大！我们已经调整高峰期煮面节奏，临交骑手再出锅，并加足防粘底油严格面酱分装`,
        `一碗热面拖到超时变坨，既辜负了食材也耽误了您吃饭。后厨已把外卖面改到骑手临到店再下锅，同时优化分装防坨`,
        `让您苦等近一小时、收到还夹成一整块面饼，这顿饭确实毁在我们出餐和防坨细节上。后厨现已调整高峰下锅时机，外卖面出锅多拌一层防粘葱油并配温汤分装`,
        `明明面本身底子不差，却因为出餐拖久了坨成一团没法拌，老板看着都着急。我们已经把外卖煮面改成贴近取餐再捞锅，并加足防粘底油避免路上结块`
      ], vb + 3)
    );
  } else if (details.textureIssue === 'clumpy') {
    push('noodle',
      pickVariant([
        `这碗${mainDish}送到手粘成一团没法拌，是我们拌底油没打匀、出锅闷太久。后面外卖面一律控水多拌一勺葱油分装，保证拿到手好抖散`,
        `面条成坨确实毁口感，我们已经让煮面师傅缩短出锅后的焖放时间，外卖单单独加防粘底油和温热汤汁分装`,
        `面拌不开吃着太扫兴，后厨马上把外卖面改成临取餐再出锅，并加足防粘底油彻底抖散后分盒`
      ], vb + 3)
    );
  } else if (details.deliveryIssue === 'severe_delay') {
    push('delivery',
      pickVariant([
        `这单卡太久才送到，把您饭点都耽误了，实在过意不去。午晚高峰我们已经提前备齐配料并优化出餐排班，减少出餐积压`,
        `让您苦等这么久太糟心了，我们查了这单出餐衔接确实慢了半拍，后续高峰时段会提前分流订单并盯紧取餐进度`,
        `饭点一等再等换谁都着急，我们已经复盘了该时段的煮面和打包衔接流程，尽量把高峰出餐时间压下来`
      ], vb + 3)
    );
  } else if (details.textureIssue === 'too_hard') {
    push('noodle',
      pickVariant([
        `这碗${mainDish}煮得偏硬夹生，是煮面师傅赶高峰提前捞锅了，太不应该！我们已校准煮面计时器，绝不再拿半生面敷衍街坊`,
        `面没煮透夹生确实难以下咽，这是后厨急着出单省了火候。现已给煮面炉配上定秒提醒，确保每锅熟度一致`,
        `让您咬到发硬夹生的面条太不应该，我们已经重新核对煮面时长并要求师傅捞锅前抽检软硬度`
      ], vb + 3)
    );
  } else if (details.textureIssue === 'too_soft') {
    push('noodle',
      pickVariant([
        `面条煮太软烂失去了筋道感，是我们没掐准外卖路上的回软时间。外卖单往后都比堂食少煮十秒，送到嘴里才更有嚼头`,
        `这碗面焖得软趴趴的不够爽滑，确实影响口感。我们已把外卖煮面时长调短并加快过水控干，减少路上变软`,
        `外卖拌面最讲究筋道，煮过头软烂是我们的火候失误，后厨已经按路程单独校准外卖下锅秒数`
      ], vb + 3)
    );
  }

  if (details.flavorIssue) {
    const flavorMap = {
      too_salty: [
        `这锅炸酱咸过头让您喝水都压不住，是我们熬酱收汁没盯紧火候。厨房已经重新试味调淡，把盐度压回顺口区间`,
        `炸酱偏咸呛口实在对不住，这是后厨熬酱收汁时间偏长导致盐味偏重，现已重新按克称料校准咸度`,
        `让您吃得齁咸喝水压不住，确实是调味把关松了，炒酱台今天起每锅出锅前必做咸度抽尝`
      ],
      too_bland: [
        `这碗${mainDish}酱香偏淡不够味，是打酱勺量没给足，我们已重新校准炸酱配比`,
        `拌开觉得寡淡没压住味儿，是出餐打酱偏少，后厨现已统一改用标准量勺按克给足炸酱`,
        `没让您吃出应有的酱香实在抱歉，我们已经复核这批肉酱的熬制浓稠度和每碗打酱克重`
      ],
      too_oily: [
        `拌面油重让您吃着发腻，确实该批评，打酱前我们会把表层浮油撇干净再分装`,
        `油放重了吃两口就发腻，这是熬酱撇油不够彻底，后厨已调整滤油步骤让拌面更利口`,
        `让您觉得这碗面偏油腻太抱歉了，打包打酱前我们已要求先撇清浮油、控好底油用量`
      ],
      fishy: [
        `鱼籽带腥味实在不应该，是这批鱼籽焯水去腥步骤没做到位，我们立刻下架复检原料并加强姜葱料酒处理`,
        `鱼籽吃出腥气太倒胃口了，我们已经第一时间停用该批次鱼籽复检，并严格姜葱去腥预处理流程`,
        `招牌鱼籽出现腥味是我们把关失职，后厨已立刻核查冷链鲜度与去腥工序，确保口感清爽`
      ],
      too_spicy: [
        `辣度下重手呛到您了，下次若备注少辣我们一律把油泼辣子单独分袋`,
        `辣油加多了让您吃不消，后续外卖辣子默认按备注控制并尽量分袋，由您按口味自己调`,
        `这次辣度没拿捏准呛到喉咙实在抱歉，出餐台已经把辣度分层标注，少辣免辣单单独核验`
      ],
      not_spicy_enough: [
        `辣味没达到您的预期，爱吃辣的朋友下次下单备注一声，我们多塞一包现泼辣子`,
        `武汉吃面讲究辣得过瘾，这单辣度保守了些，下回备注加辣我们一定给您配足油泼辣子`,
        `让您觉得辣劲不够痛快不好意思，后厨已把加辣小袋备足，下次备注一声立马给您多配`
      ]
    };
    if (flavorMap[details.flavorIssue]) {
      push('taste', pickVariant(flavorMap[details.flavorIssue], vb + 4));
    }
  }

  if (details.tempIssue === 'cold') {
    push('temperature',
      pickVariant([
        `天冷餐品送到变凉实在扫兴，我们现已给外卖单套上保温铝箔袋，尽量锁住出锅时的热乎气`,
        `一碗面送到手里凉透了确实不好吃，打包台已统一加配保温袋并缩减出锅等待时间`,
        `热面变凉太毁体验了，我们立刻优化出餐交接并加套保温层，尽量保住出锅温度`
      ], vb + 5)
    );
  }

  if (details.tempIssue === 'lukewarm') {
    push('temperature',
      pickVariant([
        `送到手温吞吞的拌不开酱，热面盒我们加了一层保温袋，出餐后直接交骑手不再搁台面`,
        `餐品变温影响了拌酱香气，后厨现在改成骑手快到再装盒，并加套保温袋减少散热`,
        `不够热乎吃着确实差了口气，我们已调整出餐节奏并加厚保温包装，尽量让您拿到手冒热气`
      ], vb + 5)
    );
  }

  if (/没人接|打电话.{0,6}(不接|没接)/.test(review.content)) {
    push('service',
      pickVariant([
        `您打电话没人接这事更让人上火，高峰期店里电话改成专人盯着，漏接的十分钟内回拨`,
        `遇到问题连店里电话都打不通，确实太让人寒心，我们已安排前厅固定专人值守电话并及时回电`,
        `漏接您电话是服务上的大疏忽，现在前台已开启来电提醒专人接听，确保有事能马上找到店里`
      ], vb + 6)
    );
  }

  if (/不看备注|无视备注|香菜|明明备注|看备注很难/.test(review.content)) {
    push('service',
      pickVariant([
        `您专门写了备注我们却没照做，这是出餐看单走神了，已经在打印机旁加了大字标红提醒，凡有忌口备注必须核对签字`,
        `清清楚楚写了备注还被忽略，确实是我们核单敷衍了，现已要求打单员用荧光笔圈出忌口备注再交给煮面台`,
        `把您的口味备注看漏了实在不该，出餐口已经立了死规矩：带备注的订单必须逐项唱单复核后才能封袋`
      ], vb + 6)
    );
  }

  if (/缩水|少得可怜|数得清|没几粒|吃了个寂寞/.test(review.content)) {
    push('price',
      pickVariant([
        `您点的是${mainDish}却没吃到实在份量，鱼籽和面量克数没称足是我们的错，后厨现在每单上电子秤标准打酱加鱼籽，绝不偷工减料`,
        `份量给少了让您吃着不痛快，这是打酱装料太随意，我们已经把电子秤摆到出餐台，鱼籽和炸酱按标准克重装足`,
        `招牌面要是料给少了就砸自己招牌，后厨现已恢复逐碗定量标准，确保每份鱼籽与面量实打实`
      ], vb + 7)
    );
  }

  if (parts.length === 0) {
    push('generic',
      pickVariant([
        `让您花钱买这碗${mainDish}却吃得这么不痛快，是我们出品没把好关，实在对不住您`,
        `这单${mainDish}没让您吃舒心，是咱们后厨和出餐把关松懈了，我们已经第一时间逐项复盘整改`,
        `看到您这顿${mainDish}体验这么差，我们心里很愧疚，已经对照订单记录检查出品和打包细节`
      ], vb + 8)
    );
  }

  // 多议题：最多逐条回应 3 个核心问题，保持自然精炼
  const core = parts.slice(0, 3).join('；') + '。';
  const coveredKeys = covered.slice(0, 3);
  // 非反讽且评价里有肯定之处时，先接住顾客的认可，再谈问题（不套话、不回避）
  const praised = isSarcasm ? [] : (classification.aspects || []).filter((a) => a.polarity === 'positive').map((a) => PRAISE_WORDS[a.id]).filter(Boolean);
  const ack = praised.length > 0
    ? pickVariant([
        `${praised.slice(0, 2).join('和')}能入您的口，我们记着；可这单的问题一点不能含糊：`,
        `谢谢您还肯肯定${praised.slice(0, 2).join('和')}，但这单暴露的短板我们绝不回避：`
      ], vo)
    : (isSarcasm && !/调侃|您先夸|面本身底子/.test(core)
        ? pickVariant([
            '您这话里的反讽我们听明白了，不找借口。',
            '听得出您是在说反话点醒我们，错处我们照单全收。'
          ], vo)
        : '');

  if (tone === 'concise') {
    const openers = [
      '实在抱歉，这单没做好我们全责认账。',
      '刚看到您的反馈，马上复盘了这单。',
      '对不住，让您这顿饭吃糟心了。',
      '这条差评我们第一时间核对了出餐记录。'
    ];
    const remedies = [
      '麻烦通过平台订单页联系门店电话，我们第一时间核对这单详情并诚恳跟进处理，绝不推诿。',
      '请随时在订单页拨打门店电话，我们马上核实出品与出餐记录，给您一个踏实交代。',
      '您可以在订单详情页直接联系店里，我们立刻复盘核查这笔订单，并把整改落到实处。',
      '方便的话在平台点一下联系商家，门店马上跟进核查这笔订单，把疏漏彻底改到位。'
    ];
    return { text: `${pickVariant(openers, vo)}${ack}${core}${pickVariant(remedies, vr)}`, covered: coveredKeys };
  }

  if (tone === 'neighborly') {
    const openers = [
      '街坊先消消气，这单确实是我们干得不地道，老板亲自来认个错！',
      '哎呀，看您这顿面吃得这么憋屈，我这心里比您还过意不去，老实认错！',
      '这位朋友说得在理，这碗面出成这样确实对不起街坊捧场，咱不找借口。',
      '真对不住街坊，隔着屏幕都能感受到您的火气，这单毛病咱立正挨打！'
    ];
    const remedies = [
      '您直接在平台订单里点联系商家，门店第一时间核对情况妥善跟进，后面什么时候想再给小馆一次机会，咱们一定把这碗面重新做好。',
      '方便的话在订单页打下店里电话，咱们当场核清这单疏漏并认真跟进处理，街坊做买卖图的是长久心安。',
      '别客气，您在平台联系下门店，我们马上逐项核查给您稳妥答复，小店在武汉开街坊生意，错了一定立正改好。',
      '您随时在订单页戳一下联系商家，咱们把这单核实清楚认真跟进，回头再做街坊生意绝不再掉链子。'
    ];
    return { text: `${pickVariant(openers, vo)}${ack}${core}${pickVariant(remedies, vr)}`, covered: coveredKeys };
  }

  // sincere（默认差评语气：诚恳致歉补救）
  const openers = [
    '实在对不住您，一看到这条差评我就赶紧查了这笔单子。',
    '非常抱歉让您这顿外卖吃得这么糟心，您指出的问题我们全盘接受。',
    '刚在后台看到您的反馈，心里很惭愧，这单出品确实没做好。',
    '真不好意思耽误了您好好吃饭，您说的每一点我们都记在账上了。'
  ];
  const remedies = [
    '您方便时请通过外卖平台订单页联系门店，我们第一时间核对订单详情并妥善跟进处理，绝不让您白受委屈。',
    '请您在订单详情里直接拨打门店电话，我们马上查清该时段出餐与配送环节，诚恳为您跟进解决。',
    '麻烦您在平台点一下联系商家，我们当即核实记录并妥善处理，也把今天暴露的疏漏彻底改掉。',
    '您随时在订单页联系门店核实，这笔单子是我们没对得起您的信任，后续一定把关好每一份出品。'
  ];
  return { text: `${pickVariant(openers, vo)}${ack}${core}${pickVariant(remedies, vr)}`, covered: coveredKeys };
}

function buildNeutralReply(review, classification, tone, v) {
  const { details, dishes } = classification;
  const mainDish = pickMainDish(review, dishes);
  const points = [];
  const vb = v;
  const vo = v + Math.floor(v / 2) * 3;
  const vr = v * 2 + 1 + Math.floor(v / 3);

  if (details.flavorIssue === 'too_salty') {
    points.push(pickVariant([
      `您提的${mainDish}略微偏咸我们记下了，这锅炸酱收汁时会往清淡口微调一点；下次下单也可以顺手备注“少盐”或“酱放八成”，师傅照着给您配`,
      `关于${mainDish}咸度稍重这点非常实用，后厨熬酱时会把盐口往柔和里收一收，下次下单备注清淡口我们也能按需减酱`,
      `多谢点出这碗${mainDish}偏咸的问题，炒酱师傅已经在复核咸淡比例，下回点单也可以备注少放一勺酱更顺口`
    ], vb));
  } else if (details.flavorIssue === 'too_bland') {
    points.push(pickVariant([
      `您觉得这碗${mainDish}味儿偏淡、不够鲜浓，后厨明天起再把肉酱熬足火候，下次也可以备注“多加一勺炸酱”`,
      `这单${mainDish}酱香偏轻的反馈很中肯，我们会把肉酱熬得更醇厚些，下次下单也可以备注重口多打酱`,
      `口味偏淡这块我们马上跟后厨对齐打酱量，爱吃浓香口的朋友下次备注多加炸酱就行`
    ], vb));
  } else if (details.flavorIssue === 'too_oily') {
    points.push(pickVariant([
      `拌面底油偏重这块您点得很准，往后打酱前都会把浮油多撇一撇，吃着更清爽利口`,
      `关于这单偏油的感受我们记下了，后厨出餐打酱前会多滤一道浮油，让口感更轻快不腻`,
      `油量稍重确实影响后半碗体验，厨房已经把底油比例往清爽方向调了一格`
    ], vb));
  } else if (details.flavorIssue === 'not_spicy_enough') {
    points.push(pickVariant([
      `爱吃辣的武汉街坊确实觉得常规辣度不过瘾，下次备注“重辣”，我们单独多装一小袋现泼油辣子给您`,
      `常规辣度对能吃辣的朋友确实偏温和了，下回下单备注加辣，我们单独给您多备一份油泼辣子`,
      `辣劲不够过瘾这点我们记下了，后厨现泼辣子天天备着，下次备注重辣一定让您吃得痛快`
    ], vb));
  } else if (details.flavorIssue === 'too_spicy') {
    points.push(pickVariant([
      `辣度偏重这点我们记下了，往后油泼辣子单独分袋，您按口味自己加`,
      `这次辣味偏冲了些，后续外卖我们尽量把辣子分装，方便您按自己的耐辣度来拌`,
      `关于偏辣的提醒很及时，下次下单备注微辣或辣子分装，师傅照单给您配`
    ], vb));
  } else if (details.flavorIssue === 'too_sweet') {
    points.push(pickVariant([
      `饮品甜度偏高这块我们马上减糖微调，喝着更解腻清爽`,
      `甜口偏重确实容易腻，我们已调整饮品糖浆配比，让口感更清冽解腻`,
      `谢谢提醒饮品偏甜，后厨已经把糖度降了一档，配着炸酱面喝会更爽口`
    ], vb));
  }

  if (details.textureIssue === 'too_soft') {
    points.push(pickVariant([
      `外卖路上面条容易回软，喜欢吃筋道硬面的朋友，下次备注“面煮硬一点”，师傅少煮十秒口感刚好`,
      `面条送到偏软这块我们已经在缩短外卖煮面秒数，偏爱硬面嚼劲的朋友下单时备注一声更稳妥`,
      `路上闷一会儿确实容易变软，后厨会给外卖面适当减短下锅时间，尽量守住筋道口感`
    ], vb + 1));
  }

  if (details.tempIssue === 'not_iced') {
    points.push(pickVariant([
      `酸梅汤送到不够冰确实少了一半灵魂，天暖或送远单时我们会加配独立冰袋隔开热面`,
      `冷饮和热面挨得太近容易回温，打包台现在会分开装袋并加冷敷隔离，保持冰爽`,
      `不够冰爽这点您说得很在理，后续冷饮出餐会单独隔开热餐并尽量冰镇到位`
    ], vb + 1));
  } else if (details.tempIssue === 'lukewarm') {
    points.push(pickVariant([
      `午高峰送来微温不好拌酱的问题我们看到了，热面盒会加包一层保温袋，尽量让您拿到手还是热乎的`,
      `餐品微温确实少了热气腾腾的香味，我们已给热面加套保温包装并紧盯骑手交接`,
      `温控这块我们马上加强保温袋打包，尽量让外卖面送到手依然好拌入味`
    ], vb + 1));
  }

  if (details.deliveryIssue === 'mild_delay') {
    points.push(pickVariant([
      `饭点单量集中让您多等了一会儿实在不好意思，高峰期我们会把出餐动线再理顺些，争取早几分钟送到`,
      `高峰时段出餐稍慢耽误您开饭了，后厨正在优化提前备料与分单节奏，尽量缩短等餐时间`,
      `多等了片刻确实影响心情，我们会盯紧高峰期出餐与交接速度，争取送得更利落`
    ], vb + 2));
  }

  if (details.packagingIssue) {
    points.push(pickVariant([
      `盒沿渗油的小毛病我们马上换更厚实的封口膜压紧，保证下次拿到手干干净净`,
      `边缘渗油细节我们记下了，打包台会加重压封口并套好防漏内袋，避免再沾手`,
      `包装封口不够严实这块立刻改用加厚封膜，确保下次送到清爽整洁`
    ], vb + 2));
  }

  if (/鱼籽[^，。！]{0,8}少|比想象中少/.test(review.content)) {
    points.push(pickVariant([
      `鱼籽给少了这点您说得实在，后厨打酱按克数上秤，双倍鱼籽单另外加量`,
      `鱼籽份量没让您过足瘾我们记在心里，出餐台现在统一按标称克重打料，不凭手感少放`,
      `招牌鱼籽必须给到位，我们已提醒打酱师傅按标准勺量盛足，保证每一口都能嚼出脆感`
    ], vb + 3));
  }

  if (/少了一点|不太够吃|少了点|肉沫|煎蛋/.test(review.content)) {
    points.push(pickVariant([
      `您提到的配料火候与份量细节很实在，大胃口朋友点单时可以勾选加面选项，小料克数我们也会按标称足`,
      `配菜份量和火候的小意见我们认真收下了，后厨会按标准称足小料，饭量大的朋友下单也可以按需加面`,
      `份量和配料细节确实该守稳，出餐台已经重新核对每份小料的克重标准`
    ], vb + 3));
  }

  if (details.priceNote) {
    points.push(pickVariant([
      `价格这块您说得实在，店里平时都会挂满减和老客券，配着下单划算不少，我们也会把食材份量守得更扎实`,
      `性价比建议很中肯，我们会把料和份量做得更对得起价钱，平时平台也有满减活动可以叠加着点`,
      `街坊花钱都图个实在，我们一定守好食材份量与品控，平时下单也欢迎留意店里的满减优惠`
    ], vb + 4));
  }

  if (points.length === 0) {
    points.push(pickVariant([
      `您对这碗${mainDish}的实在点评我们认真看完了，细节上的小欠缺后厨会一条条打磨，让您下次吃着更顺口`,
      `谢谢您把这单${mainDish}的真实感受写下来，不够完美的地方我们会逐项微调到位`,
      `这条对${mainDish}的中肯反馈很宝贵，后厨和打包台都会对照着把小细节磨得更到位`
    ], vb + 4));
  }

  const praisedN = (classification.aspects || []).filter((a) => a.polarity === 'positive').map((a) => PRAISE_WORDS[a.id]).filter(Boolean);
  const ackN = praisedN.length > 0
    ? pickVariant([
        `${praisedN.slice(0, 2).join('和')}合您口味我们很高兴，`,
        `谢谢您认可${praisedN.slice(0, 2).join('和')}，`
      ], vo)
    : '';
  const body = ackN + points.slice(0, 3).join('；') + '。';
  const coveredN = points.length > 0 ? ['neutral_points'] : [];

  if (tone === 'neighborly') {
    const openers = [
      '多谢街坊说大实话，这种挑毛病的点评最帮我们长进！',
      '老实讲，就爱看您这种实在反馈，哪口不顺直说咱才好改。',
      '街坊嘴刁是好事，说明咱这碗面还有往上提一提的劲头！',
      '收到街坊的实在提醒啦，小馆开得长久就靠大家帮忙把关！'
    ];
    const closers = [
      '下回要是再点，备注里尽管提要求，老板亲自盯着给您拌顺口。',
      '欢迎随时再来检验整改手艺，有问题您照样直说。',
      '下次再吃您尝尝看合不合胃口，咱们小馆一步步往实里做。',
      '回头再点单有什么偏好直接写备注，后厨照着您口味来。'
    ];
    return { text: `${pickVariant(openers, vo)}${body}${pickVariant(closers, vr)}`, covered: coveredN };
  }

  if (tone === 'sincere') {
    const openers = [
      '谢谢您耐心写下具体感受，没让您吃得十分满意是我们细节还不到位。',
      '认真读了您对这单的反馈，指出的小问题都很中肯。',
      '多谢您如实告知体验，这几个不够周全的地方我们马上整改。',
      '非常重视您的真实体验，这单没做到满分的地方我们立刻记账调整。'
    ];
    const closers = [
      '如果您对这单有任何需要补救的地方，欢迎在平台随时联系店里。',
      '已经把您的建议转给煮面和打包师傅，争取下一次让您吃得更舒心。',
      '小馆每一条中肯意见都会落到后厨操作里，盼着下次能交出让您满意的一碗面。',
      '我们已同步出餐台改进，后续下单也欢迎随时留言您的口味习惯。'
    ];
    return { text: `${pickVariant(openers, vo)}${body}${pickVariant(closers, vr)}`, covered: coveredN };
  }

  // concise（中评默认：简明务实）
  const openers = [
    '收到您的真实反馈，说得很在点子上。',
    '多谢如实点评，您的建议我们已经记下。',
    '看到您的细节提醒了，很实在。',
    '谢谢把口味细节讲得这么清楚。'
  ];
  const closers = [
    '已经同步后厨调整，下次下单欢迎按喜好备注。',
    '这几处小细节我们会立刻微调到位。',
    '小馆照单收下、踏实改进，下次再品尝看看。',
    '已记入今日复盘清单，下回争取让您吃得更顺心。'
  ];
  return { text: `${pickVariant(openers, vo)}${body}${pickVariant(closers, vr)}`, covered: coveredN };
}

function buildPositiveReply(review, classification, tone, v) {
  const { details, dishes } = classification;
  const mainDish = pickMainDish(review, dishes);
  const sideDish = (review.dishesOrdered && review.dishesOrdered[1]) || dishes[1] || '';
  const vb = v;
  const vo = v + Math.floor(v / 2) * 3;
  const vr = v * 2 + 1 + Math.floor(v / 3);

  const reactions = [];
  if (details.positiveHighlights.includes('fish_roe_generous')) {
    reactions.push(
      pickVariant([
        `您吃出鱼籽那股咯吱咯吱的脆劲儿就对味了，咱家炒炸酱舍得放料，就图这一口鲜脆`,
        `能被您夸鱼籽足、嚼着过瘾，炒酱师傅听了准乐半天，每勺料都是实打实给够的`,
        `鱼籽配肉酱最怕发腥或者放太少，您这一句夸证明咱们的备料功夫没白下`,
        `一勺浓香炸酱拌上满满脆鱼籽，能合您这口胃就是对后厨最好的肯定`
      ], vb)
    );
  }
  if (details.positiveHighlights.includes('good_packing')) {
    reactions.push(
      pickVariant([
        `外卖拌面最怕路上坨成块，所以我们一直坚持面酱分装加防漏封口，送到手好拌开就值了`,
        `面和炸酱分开打包虽然多费两个盒，但只要您倒进去一拌还根根分明，这工夫花得值`,
        `打包多上点心、把面酱和汤汁分装牢靠，就是想让您拆开盒依然像在店里现吃一样顺滑`
      ], vb + 1)
    );
  }
  if (details.positiveHighlights.includes('fast_delivery') || details.positiveHighlights.includes('hot_fresh')) {
    reactions.push(
      pickVariant([
        `武汉这天吃面就图一个出锅热乎、不耽误饭点，骑手大哥和后厨配合给力，送到还冒热气太好了`,
        `饭点能热腾腾准时送到您手上，大口拌匀嗦面才叫一个痛快`,
        `热面现煮现装赶紧交到骑手手里，送到您桌上还留着那股热乎香就太值了`
      ], vb + 2)
    );
  }
  if (details.positiveHighlights.includes('great_sides') && sideDish) {
    reactions.push(
      pickVariant([
        `${sideDish}都是店里每天现备的小搭档，配着${mainDish}一起吃刚好解腻提香`,
        `看来您是懂搭配的！${mainDish}配上一份${sideDish}，在店里也是老客点得最多的组合`,
        `${sideDish}配${mainDish}确实绝配，店里天天现做备齐，就为您这口爽快搭档`
      ], vb + 3)
    );
  }
  if (details.positiveHighlights.includes('repeat_customer')) {
    reactions.push(
      pickVariant([
        `一周能被老街坊翻牌好几回，就是对我们小面馆实打实的认可，品控一定一直稳住`,
        `办公室拼单常客必须记心里！咱们绝不因为是老熟客就偷懒，每碗都按初见的标准煮`,
        `能成了您的固定饭堂太荣幸了，每单品控和份量咱们一定一如既往守牢`
      ], vb + 1)
    );
  }
  if (details.positiveHighlights.includes('good_texture') && reactions.length === 0) {
    reactions.push(pickVariant([
      `面条筋道爽滑全靠掐准那几秒起锅火候，送到手里还能保持嚼劲，您吃得舒坦咱们就开心`,
      `为了外卖面送到手照样劲道弹牙，煮面师傅每次都盯着秒表捞锅，被您夸一句太值了`,
      `能把一碗外卖面的爽滑嚼劲保住，就是咱们后厨最上心的事`
    ], vb + 2));
  }
  if (details.positiveHighlights.includes('good_value') && reactions.length < 2) {
    reactions.push(pickVariant([
      `您说这碗面花得值，是对小馆最实在的肯定，价钱不动、料也照旧给足`,
      `街坊觉得实惠又管饱，就是咱们小馆一直坚持的本分`,
      `能吃出实在性价比太好了，往后照样把料放足、把味道守稳`
    ], vb + 3));
  }
  if (details.positiveHighlights.includes('generous_portion') && reactions.length < 2) {
    reactions.push(pickVariant([
      `咱们做街坊面馆最讲究碗里实在，管饱不敷衍`,
      `面量和浇头咱们向来给得扎实，让您吃得满足才算数`,
      `做面馆图的就是街坊吃得饱饱的、心里踏实`
    ], vb + 4));
  }
  if (/备注/.test(review.content)) {
    reactions.push(pickVariant([
      `您写的每一条忌口和口味备注，出餐台都会挨个瞄准配齐，放心提要求`,
      `看清备注照单出餐是基本功，下回有什么口味偏好照样写上就行`,
      `您留的备注细节我们都会圈出来核对，就为了让您吃得称心`
    ], vb + 5));
  }

  if (reactions.length === 0) {
    reactions.push(
      pickVariant([
        `看到这碗${mainDish}合您胃口，后厨忙活一上午的累一下子就散了`,
        `您夸这碗${mainDish}吃得香，是我们小馆今天收到最提神的消息`,
        `一碗热乎的${mainDish}能帮您把这顿饭吃踏实，就是开面馆图的那份痛快`,
        `这碗${mainDish}能让您吃得顺心，厨房师傅们听见都更有干劲了`
      ], vb)
    );
  }

  const core = reactions.slice(0, 2).join('，') + '！';

  if (tone === 'concise') {
    const openers = [
      '',
      '收到好评啦，',
      '谢谢实在认可，',
      '很高兴合您口味，'
    ];
    const closers = [
      `多谢认可，下回想换口味或加减葱辣随时备注。`,
      `收到您的夸奖啦，小馆会一直守好这份手艺和份量。`,
      `谢谢支持，下次想嗦${mainDish}随时点单。`,
      `小馆一定稳住出品，下次下单有什么偏好尽管留言。`
    ];
    return { text: `${pickVariant(openers, vo)}${core}${pickVariant(closers, vr)}`, covered: ['positive_detail'] };
  }

  if (tone === 'sincere') {
    const openers = [
      `真高兴这单${mainDish}让您吃得舒心，`,
      `看到您的用心好评，店里几个师傅都很受鼓舞，`,
      `谢谢您把这么细致的用餐体验写出来，`,
      `读完您的好评心里暖洋洋的，`
    ];
    const closers = [
      `我们会把食材新鲜度和分装细节一直守牢，随时欢迎您再来点单。`,
      `小馆踏踏实实做每一碗面，盼着下次继续让您吃得热乎满意。`,
      `后续若想试别的配菜或调整辣度咸淡，下单备注一声就行。`,
      `这份认可我们记在心里，往后每碗都按同样的标准认真出餐。`
    ];
    return { text: `${pickVariant(openers, vo)}${core}${pickVariant(closers, vr)}`, covered: ['positive_detail'] };
  }

  // neighborly（好评默认：幽默街坊熟客）
  const openers = [
    `哎哟，看见老街坊这么夸，锅里的炸酱都感觉更香了！`,
    `哈哈，隔着屏幕都能感受到您吃光盘的痛快劲儿！`,
    `懂吃！您这一口点评把咱家${mainDish}的精髓全说透了！`,
    `太给面子了！忙完一阵能让您嗦上一碗顺心面，老板比自己吃还高兴！`,
    `瞧您夸得我都想给自己下碗面了！`
  ];
  const closers = [
    `下回馋鱼籽拌面了随时招呼，葱花辣子按您习惯伺候！`,
    `以后午饭不知道吃啥就翻咱家牌子，热乎面条随时候着您。`,
    `下次下单要是想换换配菜，备注里说一声，咱给您安排妥妥的！`,
    `常来嗦面呀街坊，咱们保证每回端到手的都和这次一样稳！`
  ];
  return { text: `${pickVariant(openers, vo)}${core}${pickVariant(closers, vr)}`, covered: ['positive_detail'] };
}

function normalizeForDedup(str) {
  return String(str || '').replace(/\s+/g, '').trim();
}

/**
 * 生成一条合规、个性化、不重复套话的回复草稿
 */
export function generateReplyDraft(review, classification, options = {}) {
  const tone = TONE_LABELS[options.tone] ? options.tone : recommendTone(classification.sentiment, classification.riskLevel);
  const recentReplies = Array.isArray(options.recentReplies) ? options.recentReplies : [];
  const rawExcludes = [];
  if (typeof options.previousDraft === 'string' && options.previousDraft.trim()) {
    rawExcludes.push(options.previousDraft.trim());
  }
  if (Array.isArray(options.excludeDrafts)) {
    for (const item of options.excludeDrafts) {
      if (typeof item === 'string' && item.trim()) rawExcludes.push(item.trim());
    }
  }
  const excludeList = [...new Set(rawExcludes)];
  const currentNorm = excludeList.length > 0 ? normalizeForDedup(excludeList[0]) : '';
  const excludeNormSet = new Set(excludeList.map(normalizeForDedup));
  const isRegenerate = Boolean(options.regenerate) || excludeList.length > 0;
  const seedBase = Number.isInteger(options.variantSeed) ? options.variantSeed : Math.floor(Math.random() * 100);

  // 生成 12 个候选变体：首次生成优先避开跨评价撞句；换一种说法时强制避开当前草稿与近期同单历史草稿
  let bestCandidate = null;
  let bestScore = Infinity;
  let bestRecentSim = 0;
  let bestCovered = [];
  const seenCandidates = new Set();

  for (let offset = 0; offset < 12; offset++) {
    const v = seedBase + offset;
    let built;
    if (classification.sentiment === 'negative') {
      built = buildNegativeIssueAction(review, classification, tone, v);
    } else if (classification.sentiment === 'neutral') {
      built = buildNeutralReply(review, classification, tone, v);
    } else {
      built = buildPositiveReply(review, classification, tone, v);
    }
    const draft = built.text;
    const norm = normalizeForDedup(draft);
    if (seenCandidates.has(norm)) continue;
    seenCandidates.add(norm);

    // 合规自检
    const compliance = checkReplyCompliance(draft, review);
    if (!compliance.ok) continue;

    // 套话检测
    const hasCliche = BANNED_CLICHES.some((c) => draft.includes(c));
    if (hasCliche) continue;

    // 计算与近期其他评价回复的最大相似度，确保连续多条不重复套话
    let maxSimRecent = 0;
    for (const prev of recentReplies) {
      const sim = textSimilarity(draft, prev);
      if (sim > maxSimRecent) maxSimRecent = sim;
    }

    let score = maxSimRecent;
    if (isRegenerate) {
      if (currentNorm && norm === currentNorm) {
        score += 100;
      } else if (excludeNormSet.has(norm)) {
        score += 40;
      }
      if (excludeList.length > 0) {
        const simToCurrent = textSimilarity(draft, excludeList[0]);
        let maxSimExcluded = simToCurrent;
        for (let i = 1; i < excludeList.length; i++) {
          const s = textSimilarity(draft, excludeList[i]);
          if (s > maxSimExcluded) maxSimExcluded = s;
        }
        score += simToCurrent * 2.4 + maxSimExcluded * 1.2;
      }
      // 保留 seedBase 顺次轮换特性，确保连续点击每次都稳定切到不同说法
      score += offset * 0.015;
    }

    if (score < bestScore) {
      bestScore = score;
      bestRecentSim = maxSimRecent;
      bestCandidate = draft;
      bestCovered = built.covered || [];
    }
  }

  // 兜底安全回复（理论上不会触发，但保底 100% 合规）
  const finalDraft = bestCandidate ||
    `收到您对这单${(review.dishesOrdered && review.dishesOrdered[0]) || '招牌鱼籽炸酱面'}的反馈，我们已第一时间转给后厨核对改进，如有需要欢迎在平台订单页直接联系门店处理。`;

  const compliance = checkReplyCompliance(finalDraft, review);

  return {
    draft: finalDraft,
    tone,
    toneLabel: TONE_LABELS[tone],
    compliance,
    maxSimilarityToRecent: Number((bestCandidate ? bestRecentSim : 0).toFixed(3)),
    clicheFree: !BANNED_CLICHES.some((c) => finalDraft.includes(c)),
    coveredIssues: bestCandidate ? bestCovered : [],
    usedFallback: !bestCandidate
  };
}
