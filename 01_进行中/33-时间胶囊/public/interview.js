// Device-only analysis. The coaching endpoint is limited to a step and flags.
const features = {
  when: /现在|昨|今|明|前天|此刻|上周|那天|[年月日时点晚早晨]|周[一二三四五六日]|刚刚|刚才|最近|小时候/,
  place: /在.{1,12}[里边旁前后下上]|[站店路街桥园湖海山校馆场家院房屋台室]|窗[前边外]/,
  sense: /光|声|响|听|说|喊|风|雨|闻|味|香|色|凉|热|暖|烫|看见|看到|摸/,
  feeling: /心|想念|害怕|高兴|激动|期待|紧张|难过|兴奋|难忘|喜欢|安静|踏实|幸福|忐忑|累|担心|安心|平静|释然|放心|快乐|笑|哭|感动/,
  action: /做|走|跑|骑|给|带|帮|教|听|写|留|接|送|看|拉|推|捧|说|读|唱|举|抱|摸|牵|敲|吃|买|坐|递|放|画|打|拍|玩|笑|跟|捡/,
  future: /[？?]|希望|盼|愿|吗|会不会|是否|能不能|有没有|约定|记得|别忘|想要/,
};

export function describeStep(step, value) {
  return { step, filled: Boolean(value.trim()),
    ...Object.fromEntries(Object.entries(features).map(([key, re]) => [key,re.test(value)])) };
}

const probes = {
  when: '那是在一天里的什么时候？',
  place: '如果把当时的画面定格，你会站在哪里？',
  sense: '闭上眼，最先浮现的是哪种声音、颜色或气味？',
  feeling: '当时最想说、却没来得及说的是什么？',
  action: '把这一刻放慢一点，哪个小动作值得写进信里？',
  future: '想请十年后的自己替你记住什么？',
  meaning: '十年后再想起这一刻，你最怕忘了哪个细节？',
  change: '以后再打开信，怎么知道自己已经做到了？',
};

export function stepOptions(shape) {
  const order = shape.step === 4 ? ['future','change','meaning'] :
    shape.step === 2 ? ['action','sense','feeling','when','meaning'] :
    ['place','sense','feeling','when','meaning'];
  return order.filter(k => !shape[k]);
}
export function localQuestion(shape, previous) {
  const available = stepOptions(shape);
  return probes[available.find(k => k !== previous) || available[0]];
}

// Offer only short, contiguous words the writer actually used. Ignore URLs,
// Latin text, numerals and punctuation; never preselect, persist or post them.
export function letterWords(answers) {
  const pieces = [answers.step2_smallThing || '', answers.step1_moment || ''];
  if (typeof Intl.Segmenter !== 'function') return [];
  const split = new Intl.Segmenter('zh', { granularity:'word' });
  const seen = new Set();
  for (const text of pieces) {
    if (/(?:电话|账号|密码|银行卡|证件|身份证|地址|住址|邮箱|微信|口令|@|[0-9]{5})/u.test(text)) continue;
    for (const {segment:word} of split.segment(text.slice(0,700))) {
      if (/^[\p{Script=Han}]{2,6}$/u.test(word)
          && !/^(?:我在|他在|她在|正在|戴着|带着|看着|走着|想着|我们|自己|他们|就是|已经|一个|一次|不是|有人|可能|现在|此刻|今天|今年|那天|最近|突然|有点|因为|所以|时候|终于|还是|上次|真的|刚才|昨天|感觉|觉得|想要|没有|什么|这个|那里|一起|上周|明天|十年|希望|不想|那个|这里|一直|这样|之后|有些|好像|当时|然后|一点|刚刚|有个|结果|还有|开始|最想|不会|知道|可以|起来|这是)$/u.test(word)) {
        seen.add(word);
        if (seen.size === 6) return [...seen];
      }
    }
  }
  return [...seen];
}
