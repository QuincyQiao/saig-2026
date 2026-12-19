// 把导师随手输入的一句求助解析成结构化需求：类别 / 地点 / 时段 / 积分
import {readTerms,clock} from './terms.mjs';
import { CATEGORIES } from './domain.mjs';
import { findBuildingInText } from './campus.mjs';

export const toMin = (hhmm) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm).trim());
  if (!m) return NaN;
  return Math.min(24 * 60, Number(m[1]) * 60 + Number(m[2]));
};
export const toHHMM = (min) => {
  const v = Math.max(0, Math.min(24 * 60 - 1, Math.round(min)));
  return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
};

const TECH_FAULT_RE = /打印机.{0,4}(?:故障|卡纸|坏了|坏掉|连不上|没反应|报错|维修|修一下|驱动|打不出来)|(?:故障|报错|蓝屏|卡纸|连不上|装驱动|重装系统)/;

export function inferCategory(text = '') {
  if (TECH_FAULT_RE.test(text)) return 'tech';
  let best = null;
  let bestScore = 0;
  for (const c of CATEGORIES) {
    const score = c.kw.reduce((s, k) => s + (text.includes(k) ? k.length : 0), 0);
    if (score > bestScore) {
      best = c.id;
      bestScore = score;
    }
  }
  return best;
}

const PERIODS = [
  ['早上', '07:00', '09:00'], ['早饭', '07:00', '08:30'], ['早八', '07:30', '08:30'], ['上午', '09:00', '11:30'],
  ['中午', '11:30', '13:30'], ['午饭', '11:30', '13:00'], ['饭点', '11:45', '13:15'], ['下午', '14:00', '17:00'],
  ['课间', '09:40', '10:20'], ['傍晚', '17:00', '19:00'], ['晚饭', '17:00', '19:00'], ['下晚自习', '21:15', '22:30'],
  ['晚上', '19:00', '22:00'], ['夜宵', '21:30', '23:30'], ['深夜', '22:00', '23:59']
];

function hm(h, m, pm) {
  let hh = Number(h);
  if (pm && hh < 12) hh += 12;
  return toHHMM(hh * 60 + Number(m || 0));
}

function normalizeCnTime(text = '') {
  const map = { 零: '0', 〇: '0', 一: '1', 二: '2', 两: '2', 三: '3', 四: '4', 五: '5', 六: '6', 七: '7', 八: '8', 九: '9', 十: '10', 十一: '11', 十二: '12' };
  return String(text).replace(/(十一|十二|[一二两三四五六七八九十])点(半|一刻|[0-9]{1,2}分?)?/g, (_, h, m) => {
    const hh = map[h] || h;
    if (m === '半') return `${hh}:30`;
    if (m === '一刻') return `${hh}:15`;
    if (m) return `${hh}:${String(m.replace('分', '')).padStart(2, '0')}`;
    return `${hh}:00`;
  });
}

export function inferWindow(rawText = '', now = new Date()) {
  const text = normalizeCnTime(String(rawText).normalize('NFKC'));
  const v=readTerms(rawText);
  const at=v.deadline;
  if(at&&clock.test(at)){
    const end=toMin(at)
    if (/(?:前|之前|以前|截至|截止|最晚|不晚于|最迟)(?:送|到|给|要|交|取|有|帮|拿|去|$|[.,，。\s])/.test(text)||/(?:截至|截止|最晚|最迟|不晚于)/.test(text)){
      return {start:toHHMM(end-60),end:at,source:'文本截止时间，向前匹配一小时'}
    }
    if(v.corrected)return {start:at,end:toHHMM(end+60),source:'文本更正时间'}
  }
  const pm = /(下午|傍晚|晚上|今晚|明晚|夜里|夜宵|晚(?=[0-9]))/.test(text);
  const range = /(\d{1,2})(?:[:：点](\d{2}|半)?)?\s*(?:-|~|～|到|至|—|–)\s*(\d{1,2})(?:[:：点](\d{2}|半)?)?/.exec(text);
  if (range && Number(range[1]) <= 24 && Number(range[3]) <= 24 && /[:：点]|到|-|~/.test(range[0]) && !/栋/.test(text.slice(range.index + range[0].length, range.index + range[0].length + 1))) {
    const m1 = range[2] === '半' ? 30 : range[2];
    const m2 = range[4] === '半' ? 30 : range[4];
    const start = hm(range[1], m1, pm);
    let end = hm(range[3], m2, pm);
    if (toMin(end) <= toMin(start)) end = toHHMM(toMin(start) + 60);
    return { start, end, source: '文本时段' };
  }
  const single = /(\d{1,2})[:：点](\d{2}|半)?/.exec(text);
  if (single && Number(single[1]) <= 23) {
    const start = hm(single[1], single[2] === '半' ? 30 : single[2], pm);
    return { start, end: toHHMM(toMin(start) + 60), source: '文本时刻+1小时' };
  }
  for (const [kw, s, e] of PERIODS) if (text.includes(kw)) return { start: s, end: e, source: `关键词「${kw}」` };
  const campus=new Date(now.getTime()+8*3600000);
  const n = Math.min(1438,campus.getUTCHours() * 60 + campus.getUTCMinutes());
  return { start: toHHMM(n), end: toHHMM(n + 60), source: '默认：现在起 1 小时' };
}

function parseCnSmall(s) {
  if (!s) return NaN;
  if (/^\d+$/.test(s)) return Number(s);
  const d = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  if (s === '十') return 10;
  if (s.includes('十')) {
    const [a, b] = s.split('十');
    return (a ? d[a] : 1) * 10 + (b ? d[b] : 0);
  }
  return d[s] ?? NaN;
}

export function parseRequestText(text = '', now = new Date()) {
  text=String(text).normalize('NFKC');
  const b = findBuildingInText(text);
  const stated=readTerms(text)
  const range=/(?:\d|点|半|刻|时)\s*[-~～到至—–]\s*(?:上午|下午|中午|晚上)?[\d零一二三四五六七八九十两]/.test(text)
  const conflict=stated.allValues.some(n=>!Number.isInteger(n)||n<1||n>50)?'请核对原话中的积分，每单限 1 至 50 分。':
    stated.error&&(!range||!stated.error.includes('多个时间'))&&!stated.error.includes('日期')?stated.error:
    stated.deadline&&!clock.test(stated.deadline)?'请核对需求中的时间。':''
  const ptsDigit = /(-?\d+(?:\.\d+)?)\s*(?:个)?(?:虚拟)?积分/.exec(text);
  const ptsCn = /([一二两三四五六七八九十]{1,3})\s*(?:个)?(?:虚拟)?积分/.exec(text);
  const ptsFen = /(?:给|付|出|奖励|悬赏|愿出)\s*(\d{1,2})\s*分(?![钟秒])/.exec(text);
  let points = null;
  if (ptsDigit) points = Number(ptsDigit[1]);
  else if (ptsCn) {
    const v = parseCnSmall(ptsCn[1]);
    if (Number.isFinite(v)) points = v;
  } else if (ptsFen) {
    points = Number(ptsFen[1]);
  }
  return {
    ...(conflict?{conflict}:{}),
    category: inferCategory(text),
    building: b ? b.id : null,
    window: inferWindow(text, now),
    points:stated.budget!=null && !(ptsDigit&&ptsDigit[1].includes('.'))?stated.budget:points
  };
}
