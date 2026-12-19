import { pick, day, now } from './common.mjs';

const names = '云朵 豆花 小桃子 森屿 阿栗 北风 月饼 糯米 柚茶 团团 水蓝 小满 啵啵 焦糖 星砂 夏至 泡芙 小麦 冬瓜 阿柠 荷包蛋 山竹 青禾 萤火'.split(' ');
export const gardens = [...'桂梅竹桃樱枫兰松'];
export const skills = ['带饭','快递','借还书','打印','搬运','数码','答疑','失物','代取','陪练'];
export const voices = { sun:'好呀，一起搭把手！', care:'我把细节核对了一遍。', save:'咱们精打细算。' };
export const opening = 300;
export function profile(i) {
  const n = i + 1;
  const garden = gardens[i % 8] + '园';
  return {
    id: 'p' + String(n).padStart(2,'0'), nickname: names[i], persona: Object.keys(voices)[i % 3],
    expression: 'natural', garden, building: garden + (i % 12 + 1) + '栋',
    windows: [['07:00','09:30'],[i % 2 ? '10:30':'11:00', i % 3 ? '14:00':'15:30'],
      [i % 3 ? '16:00':'14:00', i % 4 ? '21:30':'23:00']],
    willingness: 65 + (i * 17 % 36), skills: [skills[i % 10], skills[(i+3)%10],skills[(i+7)%10]],
    autoThreshold: 2 + i * 7 % 6, account: { available: opening, frozen: 0 },
    private: { phone: '虚拟短号-' + (600 + n), room: '模拟寝位-' + (200 + n), timetable: '虚构选修-' + n },
    policy: { whitelist:['nickname','skills','building'], blacklist:[], rateLimit: 8, sensitiveWords:[] },
    credit: 80, fulfillmentRate: 1
  };
}
export const profiles = () => names.map((_,i) => profile(i));
export function atDailyLimit(s,h) {
  const today=day(now());
  return s.orders.filter(o=>o.helperId===h.id && !o.id.startsWith('demo-') &&
    day(o.acceptedAt ?? o.createdAt)===today).length>=s.limits.dailyAcceptLimit;
}
export const voice = ({persona,expression}) => ({persona,expression});
export function say(p, text) {
  const intro = p.expression === 'brief' ? {sun:'好呀！',care:'已核对。',save:'算好了。'}[p.persona] : voices[p.persona];
  return intro + text + (p.expression === 'warm' ? ' 有需要就叫我。' : '');
}
export function setPersona(p,b) {
  p.persona = pick(b.persona ?? p.persona, Object.keys(voices));
  p.expression = pick(b.expression ?? p.expression, ['natural','brief','warm']);
  return voice(p);
}
export function publicProfile(p) {
  const {id,nickname,persona,skills,credit,fulfillmentRate} = p;
  return {id,nickname:p.policy.whitelist.includes('nickname') ? nickname : '同学'+id, persona,
    skills:p.policy.whitelist.includes('skills') ? skills : [],credit,fulfillmentRate};
}
