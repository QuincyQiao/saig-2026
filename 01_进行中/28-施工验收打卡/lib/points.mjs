// 预置活动布置点位清单（20 个点位 · 4 大区）+ 效果图规格 + 典型验收场景
// 所有人员均为虚拟施工班组代号，不含任何真实姓名或肖像
import { W, H } from './raster.mjs';

export const C = {
  blue: '#1F5FAF', orange: '#F27A1A', teal: '#138A7E', red: '#C8312B', yellow: '#E8B820',
  purple: '#6B4FA0', green: '#2E8B3E', gray: '#7A7F87', wood: '#9A6B3F', dark: '#2A2D33',
  wall: '#E6E1D7', floor: '#BDB6A8', white: '#FFFFFF', black: '#1E2228',
};
export const COLOR_NAME = {
  [C.blue]: '工程蓝', [C.orange]: '警示橙', [C.teal]: '青绿', [C.red]: '中国红', [C.yellow]: '明黄',
  [C.purple]: '紫', [C.green]: '安全绿', [C.gray]: '桁架灰', [C.wood]: '原木色', [C.dark]: '深灰',
};
// 「主色调偏差」演示：把主色换成明显不同的色系
export const SWAP = {
  [C.blue]: C.red, [C.orange]: C.blue, [C.teal]: C.red, [C.red]: C.blue, [C.yellow]: C.purple,
  [C.purple]: C.orange, [C.green]: C.red, [C.wood]: C.teal,
};

export const CREWS = [
  { code: 'TB-01', name: '舞台班组', zone: '主舞台区' },
  { code: 'TB-02', name: '门头班组', zone: '门头签到区' },
  { code: 'TB-03', name: '市集班组', zone: '市集摊位区' },
  { code: 'TB-04', name: '导视班组', zone: '导视牌区' },
];
export const MANAGER = { code: 'PM-01', name: '现场总控' };
export const ZONES = ['主舞台区', '门头签到区', '市集摊位区', '导视牌区'];

const BG = [{ x: 0, y: 0, w: W, h: 162, color: C.wall }, { x: 0, y: 162, w: W, h: H - 162, color: C.floor }];
const E = (key, label, x, y, w, h, color, extra = {}) => ({ key, label, x, y, w, h, color, ...extra });

// —— 8 类模板：每类给出元素、关键物料以及 5 种典型偏差场景的目标元素 ——
const T = {
  backdrop: (p) => ({
    elements: [
      E('trussL', '桁架立柱(左)', 30, 20, 10, 150, C.gray, { group: '桁架立柱' }),
      E('trussR', '桁架立柱(右)', 280, 20, 10, 150, C.gray, { group: '桁架立柱' }),
      E('backdrop', '背景喷绘板', 44, 28, 232, 122, p.main),
      E('banner', '主题横幅', 70, 38, 180, 30, p.accent, { text: p.text, tilt: true }),
      E('lb1', '侧灯箱#1', 60, 92, 40, 44, p.box, { group: '灯箱' }),
      E('lb2', '侧灯箱#2', 220, 92, 40, 44, p.box, { group: '灯箱' }),
      E('platform', '舞台台面', 20, 170, 280, 34, C.dark),
    ],
    targets: { missing: ['lb2'], color: ['backdrop'], tilt: 'banner', shift: ['lb1', [60, 0]], text: 'banner' },
  }),
  lightboxWall: (p) => ({
    elements: [
      E('header', '顶部标题条', 30, 12, 260, 28, p.main, { text: p.text, tilt: true }),
      E('lb1', '灯箱#1', 30, 50, 70, 70, p.box, { group: '灯箱' }),
      E('lb2', '灯箱#2', 125, 50, 70, 70, p.box, { group: '灯箱' }),
      E('lb3', '灯箱#3', 220, 50, 70, 70, p.box, { group: '灯箱' }),
      E('base', '底座踢脚', 30, 148, 260, 14, C.dark),
    ],
    targets: { missing: ['lb3'], color: ['lb1', 'lb2', 'lb3'], tilt: 'header', shift: ['lb2', [0, 32]], text: 'header' },
  }),
  bannerWall: (p) => ({
    elements: [
      E('postL', '支架立杆(左)', 20, 30, 10, 140, C.gray, { group: '支架立杆' }),
      E('postR', '支架立杆(右)', 290, 30, 10, 140, C.gray, { group: '支架立杆' }),
      E('banner', '主横幅', 34, 40, 252, 56, p.main, { text: p.text, tilt: true }),
      E('sub', '副标语条', 60, 108, 200, 28, p.accent, { text: p.sub, tilt: true }),
      E('wL', '配重块(左)', 14, 172, 24, 16, C.dark, { group: '配重块' }),
      E('wR', '配重块(右)', 282, 172, 24, 16, C.dark, { group: '配重块' }),
    ],
    targets: { missing: ['wR'], color: ['banner'], tilt: 'banner', shift: ['sub', [0, 34]], text: 'banner' },
  }),
  counter: (p) => ({
    elements: [
      E('panel', '背板', 40, 24, 240, 100, p.main),
      E('logo', '标识牌', 70, 38, 80, 40, p.accent, { text: p.logo }),
      E('desk', '台面', 50, 118, 220, 52, C.wood),
      E('skirt', '台裙文字条', 50, 146, 220, 24, p.accent, { text: p.text, tilt: true }),
      E('pad', p.padLabel || '签到平板', 230, 96, 30, 22, C.dark),
    ],
    targets: { missing: ['pad'], color: ['panel'], tilt: 'skirt', shift: ['logo', [60, 0]], text: 'skirt' },
  }),
  arch: (p) => ({
    elements: [
      E('pillarL', '拱门立柱(左)', 40, 40, 30, 132, p.main, { group: '拱门立柱' }),
      E('pillarR', '拱门立柱(右)', 250, 40, 30, 132, p.main, { group: '拱门立柱' }),
      E('beam', '门头横梁', 40, 16, 240, 36, p.accent, { text: p.text, tilt: true }),
      E('carpet', '迎宾地毯', 90, 180, 140, 40, p.carpet),
      E('standee', '迎宾立牌', 196, 88, 34, 70, p.box),
    ],
    targets: { missing: ['standee'], color: ['pillarL', 'pillarR'], tilt: 'beam', shift: ['standee', [-60, 0]], text: 'beam' },
  }),
  standeeRow: (p) => ({
    elements: [
      E('st1', '立牌#1', 40, 60, 56, 98, p.main, { group: '立牌' }),
      E('st2', '立牌#2', 132, 60, 56, 98, p.main, { group: '立牌' }),
      E('st3', '立牌#3', 224, 60, 56, 98, p.main, { group: '立牌' }),
      E('topper', '顶部标语条', 40, 24, 240, 26, p.accent, { text: p.text, tilt: true }),
      E('sticker', '地贴导向', 60, 184, 200, 24, p.box),
    ],
    targets: { missing: ['st3'], color: ['st1', 'st2', 'st3'], tilt: 'topper', shift: ['st2', [0, 44]], text: 'topper' },
  }),
  sign: (p) => ({
    elements: [
      E('pole', '立杆', 150, 40, 14, 132, C.gray),
      E('board', '导视牌面', 80, 44, 160, 56, p.main, { text: p.text, tilt: true }),
      E('arrow', '方向箭头', 196, 106, 44, 22, p.accent),
      E('base', '配重底座', 126, 168, 62, 14, C.dark),
    ],
    targets: { missing: ['arrow'], color: ['board'], tilt: 'board', shift: ['arrow', [0, 40]], text: 'board' },
  }),
  booth: (p) => ({
    elements: [
      E('poleL', '帐篷立杆(左)', 36, 56, 8, 114, C.gray, { group: '帐篷立杆' }),
      E('poleR', '帐篷立杆(右)', 276, 56, 8, 114, C.gray, { group: '帐篷立杆' }),
      E('canopy', '店招顶棚', 30, 18, 260, 40, p.main, { text: p.text, tilt: true }),
      E('panel', '背景KT板', 50, 64, 220, 70, p.accent),
      E('table', '展台', 60, 130, 200, 40, C.wood),
      E('lightbox', '灯箱价目牌', 216, 76, 44, 44, p.box),
    ],
    targets: { missing: ['lightbox'], color: ['canopy'], tilt: 'canopy', shift: ['lightbox', [-60, 0]], text: 'canopy' },
  }),
};

const CHECK = {
  主舞台区: ['桁架/背板结构固定牢靠', '线缆收纳无裸露', '画面无破损褶皱', '灯光通电测试'],
  门头签到区: ['门头结构配重到位', '签到物料齐备', '画面无破损褶皱', '通道宽度≥1.5m'],
  市集摊位区: ['帐篷四角配重', '摊位编号/店招齐全', '展台稳固无晃动', '消防通道未占用'],
  导视牌区: ['导视方向核对正确', '立杆配重到位', '牌面无反光遮挡', '夜间反光条完好'],
};

const DEF = [
  // 主舞台区 · TB-01
  ['S01', '主舞台区', '主舞台背景板', 'backdrop', '8m×4m', ['桁架', '背景喷绘布', '侧灯箱×2', '舞台台面'], { main: C.blue, accent: C.orange, box: C.yellow, text: '江岸冬日市集2026' }, '江岸冬日布集2026'],
  ['S02', '主舞台区', '舞台左侧灯箱墙', 'lightboxWall', '6m×3m', ['超薄灯箱×3', '标题条', '踢脚'], { main: C.teal, box: C.yellow, text: '蜂鸟创意市集' }, '蜂鸟创意布集'],
  ['S03', '主舞台区', '舞台口主横幅', 'bannerWall', '10m×1.2m', ['横幅布', '支架', '配重块×2'], { main: C.red, accent: C.blue, text: '欢迎来到江岸市集', sub: '冬日限定' }, '欢迎来到江汉市集'],
  ['S04', '主舞台区', '嘉宾席背景板', 'backdrop', '6m×3m', ['背景板', '主题横幅', '灯箱×2'], { main: C.teal, accent: C.red, box: C.yellow, text: '嘉宾席' }, '嘉宾位'],
  ['S05', '主舞台区', '音控台围挡', 'counter', '2.4m×1.1m', ['背板', '台裙', '控台'], { main: C.purple, accent: C.orange, logo: 'AV', text: '音控区', padLabel: '调音台' }, '音空区'],
  // 门头签到区 · TB-02
  ['G01', '门头签到区', '入口门头拱门', 'arch', '6m×4.5m', ['拱门立柱×2', '门头横梁', '迎宾立牌', '地毯'], { main: C.blue, accent: C.orange, box: C.yellow, carpet: C.red, text: '江岸冬日市集' }, '江岸冬曰市集'],
  ['G02', '门头签到区', '签到台', 'counter', '2.4m×1.1m', ['背板', '台裙', '签到平板'], { main: C.blue, accent: C.yellow, logo: 'SAIG', text: '签到处' }, '答到处'],
  ['G03', '门头签到区', '签到背景墙', 'backdrop', '5m×2.5m', ['背景墙', '横幅', '灯箱×2'], { main: C.orange, accent: C.blue, box: C.purple, text: '打卡留念' }, '打卡纪念'],
  ['G04', '门头签到区', '迎宾立牌组', 'standeeRow', '0.8m×1.8m×3', ['立牌×3', '标语条', '地贴'], { main: C.teal, accent: C.orange, box: C.yellow, text: '欢迎光临' }, '欢迎光监'],
  ['G05', '门头签到区', '安检通道导视', 'sign', '1.2m×0.6m', ['导视牌', '立杆', '箭头', '底座'], { main: C.green, accent: C.orange, text: '安检通道' }, '安检通遁'],
  // 市集摊位区 · TB-03
  ['M01', '市集摊位区', 'A01 咖啡摊位', 'booth', '3m×3m', ['帐篷', '店招', 'KT背板', '展台', '灯箱价目牌'], { main: C.orange, accent: C.teal, box: C.yellow, text: '咖啡' }, '加啡'],
  ['M02', '市集摊位区', 'A02 文创摊位', 'booth', '3m×3m', ['帐篷', '店招', 'KT背板', '展台', '灯箱价目牌'], { main: C.blue, accent: C.orange, box: C.yellow, text: '文创' }, '文刨'],
  ['M03', '市集摊位区', 'A03 手作摊位', 'booth', '3m×3m', ['帐篷', '店招', 'KT背板', '展台', '灯箱价目牌'], { main: C.teal, accent: C.purple, box: C.yellow, text: '手作' }, '手做'],
  ['M04', '市集摊位区', 'A04 非遗摊位', 'booth', '3m×3m', ['帐篷', '店招', 'KT背板', '展台', '灯箱价目牌'], { main: C.red, accent: C.blue, box: C.yellow, text: '非遗' }, '非贵'],
  ['M05', '市集摊位区', 'A05 美食摊位', 'booth', '3m×3m', ['帐篷', '店招', 'KT背板', '展台', '灯箱价目牌'], { main: C.purple, accent: C.orange, box: C.yellow, text: '美食' }, '美实'],
  // 导视牌区 · TB-04
  ['D01', '导视牌区', '主入口总导视', 'sign', '1.8m×0.8m', ['导视牌面', '立杆', '箭头', '配重底座'], { main: C.blue, accent: C.orange, text: '主入口' }, '主人口'],
  ['D02', '导视牌区', '舞台方向导视', 'sign', '1.2m×0.6m', ['导视牌面', '立杆', '箭头', '配重底座'], { main: C.teal, accent: C.orange, text: '主舞台' }, '主午台'],
  ['D03', '导视牌区', '洗手间导视', 'sign', '1.2m×0.6m', ['导视牌面', '立杆', '箭头', '配重底座'], { main: C.purple, accent: C.yellow, text: '洗手间' }, '洗手问'],
  ['D04', '导视牌区', '市集分区立牌', 'standeeRow', '0.6m×1.6m×3', ['分区立牌×3', '标语条', '地贴'], { main: C.orange, accent: C.blue, box: C.teal, text: '市集A区' }, '市集B区'],
  ['D05', '导视牌区', '应急出口导视', 'sign', '1.2m×0.4m', ['导视牌面', '立杆', '箭头', '配重底座'], { main: C.green, accent: C.yellow, text: '安全出口' }, '安全岀口'],
];

const CREW_BY_ZONE = Object.fromEntries(CREWS.map((c) => [c.zone, c.code]));

export const POINTS = DEF.map(([id, zone, name, kind, size, materials, params, wrongText], i) => {
  const t = T[kind](params);
  const checklist = CHECK[zone].map((label, k) => ({ id: `${id}-c${k + 1}`, label }));
  const tg = t.targets;
  const keyLabel = (k) => t.elements.find((e) => e.key === k).label;
  return {
    id, zone, name, kind, size, materials, crew: CREW_BY_ZONE[zone], order: i,
    mainColor: params.main,
    spec: { bg: BG, elements: t.elements },
    checklist,
    scenarios: {
      ok: { label: '合格样例', expect: 'pass', opts: {} },
      missing: { label: `缺项：${keyLabel(tg.missing[0])}`, expect: 'missing', opts: { drop: tg.missing } },
      color: { label: `色偏：${keyLabel(tg.color[0]).replace(/#\d|\(.\)/g, '')}`, expect: 'mismatch', opts: { recolor: Object.fromEntries(tg.color.map((k) => [k, SWAP[t.elements.find((e) => e.key === k).color]])) } },
      tilt: { label: `歪斜：${keyLabel(tg.tilt)}`, expect: 'mismatch', opts: { rotate: { [tg.tilt]: (i % 2 ? -1 : 1) * 8 } } },
      shift: { label: `偏移：${keyLabel(tg.shift[0])}`, expect: 'mismatch', opts: { move: { [tg.shift[0]]: tg.shift[1] } } },
      text: { label: `错字：${keyLabel(tg.text)}`, expect: 'mismatch', opts: { text: { [tg.text]: wrongText } } },
    },
  };
});

export const POINT_MAP = new Map(POINTS.map((p) => [p.id, p]));

/** 生成模拟现场照片的拍摄扰动（光照/噪点/轻微抖动），确定性随机 */
export function shotOpts(pointId, scenario, n = 0) {
  let s = 7;
  for (const ch of `${pointId}|${scenario}|${n}`) s = (Math.imul(s, 31) + ch.charCodeAt(0)) >>> 0;
  const r = (k) => ((Math.imul(s ^ (k * 0x9e3779b1), 2246822519) >>> 0) % 1000) / 1000;
  const g = 0.9 + r(1) * 0.16;
  return {
    seed: s || 1,
    noise: 9,
    gain: [g * (0.97 + r(2) * 0.06), g * (0.97 + r(3) * 0.06), g * (0.97 + r(4) * 0.06)],
    jitter: [Math.round(r(5) * 4 - 2), Math.round(r(6) * 4 - 2)],
  };
}
