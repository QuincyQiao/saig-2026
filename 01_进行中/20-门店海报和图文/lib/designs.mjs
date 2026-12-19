// 9 张图的版式：2 张 A2 海报 + 1 张 A3 菜单 + 6 张小红书 3:4 图文（支持 AI 动态视觉主题：配色/版式/定制安全 SVG 纹样）
import { g, rect, circle, line, path, text, fitText, textBlock, lin, rad, tf, M, rectCmds } from './scene.mjs';
import { measure } from './fonts.mjs';
import { C, place, paperGrain, zhajiangBowl, hotDryBowl, plumGlass, luPlate, cityscape, seal, steam, icon, leader, frame, roeCluster, ZJ_ANCHORS } from './art.mjs';
import { aiBadge } from './aigc.mjs';
import { menuIndex, comboDetail } from './copy.mjs';
import { sanitizeSvgFragment, sanitizedSvgToSceneNodes, sanitizeHexColor } from './svg-sanitizer.mjs';
import { resolveHeroDataUrl, sanitizeHeroArtRef } from './artpack.mjs';

export const SPECS = {
  A2: { unit: 'mm', trimW: 420, trimH: 594, bleed: 3 },
  A3: { unit: 'mm', trimW: 297, trimH: 420, bleed: 3 },
  XHS: { unit: 'px', trimW: 900, trimH: 1200, bleed: 0 },
};
function mkDoc(id, kind, title, spec) {
  return { id, kind, title, ...spec, width: spec.trimW + 2 * spec.bleed, height: spec.trimH + 2 * spec.bleed, nodes: [] };
}
function featureArt(copy,opts) {
  switch(copy.poster1.priceItem){
    case 'hot-dry':return hotDryBowl(opts);
    case 'plum':return place(plumGlass(),300,-40,1);
    case 'lu-lotus':return place(luPlate(),50,175,1.5);
    default:return zhajiangBowl(opts);
  }
}
const yuan = (v) => `¥${Number(v.toFixed(2))}`;
const split = (p) => {
  const i = p.indexOf('：');
  return i < 0 ? [p, ''] : [p.slice(0, i), p.slice(i + 1)];
};

function hexLum(hex) {
  const h = sanitizeHexColor(hex, '#2B1D16').slice(1);
  const r = parseInt(h.slice(0, 2), 16);
  const gVal = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return 0.299 * r + 0.587 * gVal + 0.114 * b;
}

function contrastOn(hex, darkColor = '#2B1D16', lightColor = '#FFFBF2') {
  return hexLum(hex) > 160 ? darkColor : lightColor;
}

function resolveTheme(copy) {
  const raw = copy?.visualTheme;
  if (!raw || typeof raw !== 'object') return null;
  const p = raw.palette || {};
  const palette = {
    bg: sanitizeHexColor(p.bg, '#BF4B33'),
    bg2: sanitizeHexColor(p.bg2, '#7A2519'),
    accent: sanitizeHexColor(p.accent, '#C95A3C'),
    gold: sanitizeHexColor(p.gold, '#F2B84B'),
    ink: sanitizeHexColor(p.ink, '#2B1D16'),
    paper: sanitizeHexColor(p.paper, '#FAF1DF'),
    band: sanitizeHexColor(p.band, '#3A140C'),
  };
  const layoutStyle = ['classic_frame', 'editorial_split', 'modern_poster', 'warm_card'].includes(raw.layoutStyle)
    ? raw.layoutStyle
    : 'classic_frame';
  const promoBadge = String(raw.promoBadge || '招牌上新').trim().slice(0, 8) || '招牌上新';
  const motifName = String(raw.motifName || 'AI定制纹样').trim().slice(0, 20) || 'AI定制纹样';
  const clean = sanitizeSvgFragment(raw.motifSvg || '');
  const motifChildren = clean.svg ? sanitizedSvgToSceneNodes(clean.svg) : [];
  const heroArt = sanitizeHeroArtRef(raw.heroArt);
  const heroDataUrl = heroArt ? resolveHeroDataUrl(heroArt) : '';
  return {
    palette,
    layoutStyle,
    promoBadge,
    motifName,
    motifSvg: clean.svg,
    motifChildren,
    heroArt,
    heroDataUrl,
    onBg: contrastOn(palette.bg, palette.ink, '#FFFBF2'),
    onPaper: contrastOn(palette.paper, palette.ink, '#FFFBF2'),
    onBand: contrastOn(palette.band, palette.ink, palette.gold),
    onGold: contrastOn(palette.gold, palette.band, '#FFFBF2'),
  };
}

function placeMotif(vt, x, y, size, { op = 0.85, rot = 0 } = {}) {
  if (!vt || !vt.motifSvg) return null;
  const scale = size / 200;
  const mat = rot ? tf(M.t(x, y), M.r(rot), M.s(scale)) : tf(M.t(x, y), M.s(scale));
  return {
    t: 'rawSvg',
    svg: vt.motifSvg,
    children: vt.motifChildren,
    tf: mat,
    op,
    attrs: {
      'data-ai-motif': '1',
      'data-motif-name': vt.motifName,
      'data-layout-style': vt.layoutStyle,
    },
  };
}

function buildDynamicPoster1(copy, vt, doc) {
  const P = copy.poster1;
  const W = doc.width, H = doc.height;
  const pal = vt.palette;
  const item = menuIndex(copy).get(P.priceItem);
  const bandW = Math.min(310, measure(P.dish, 'sansBold', 21) + 28);
  const chipW = (396 - 3 * 6) / 4;

  // 1) 杂志分栏编辑风 editorial_split
  if (vt.layoutStyle === 'editorial_split') {
    const splitY = 232;
    const cardW = 190;
    doc.nodes = [
      g([
        rect(0, 0, W, H, { fill: pal.paper }),
        rect(0, 0, W, splitY, { fill: lin(0, 0, W, splitY, [[0, pal.bg], [1, pal.bg2]]) }),
        paperGrain(W, H, { color: pal.ink, op: 0.05, n: 1200, seed: 17, rmin: 0.2, rmax: 0.65 }),
        rect(0, splitY, W, 3.5, { fill: pal.gold }),
        // 右上角 AI 定制矢量纹样徽章
        circle(344, 126, 70, { fill: pal.accent, op: 0.26 }),
        circle(344, 126, 74, { fill: 'none', stroke: pal.gold, sw: 0.9, dash: [2, 2.5], op: 0.8 }),
        placeMotif(vt, 276, 58, 136, { op: 0.94 }),
        // 右下角浅色底纹回响
        placeMotif(vt, 260, 290, 148, { op: 0.16, rot: 12 }),
        frame(12, 12, 402, 576, pal.gold, 0.7, 10),
        // 顶部刊头与活动角标
        rect(26, 26, Math.min(112, measure(vt.promoBadge, 'sansBold', 8.5) + 18), 18, { rx: 9, fill: pal.gold }),
        fitText(35, 38, vt.promoBadge, 96, { size: 8.5, font: 'sansBold', fill: vt.onGold }),
        text(26, 62, P.kicker, { size: 8.6, font: 'sansMed', fill: vt.onBg, ls: 1.1, op: 0.9 }),
        fitText(24, 114, P.titleA, 250, { size: 40, font: 'display', fill: vt.onBg, wt: 0.02 }),
        fitText(24, 172, P.titleB, 258, { size: 54, font: 'display', fill: pal.gold, wt: 0.025, ls: 1 }),
        rect(24, 188, bandW, 30, { rx: 4, fill: pal.band }),
        fitText(36, 209, P.dish, bandW - 24, { size: 17.5, font: 'sansBold', fill: vt.onBand }),
        // 中部碗景跨栏构图 + 左侧标语与价格牌
        circle(165, 344, 124, { fill: pal.accent, op: 0.14 }),
        circle(165, 344, 136, { fill: 'none', stroke: pal.bg, sw: 0.7, dash: [2, 3], op: 0.45 }),
        place(featureArt(copy,{ withSteam: true }), 165 - 500 * 0.28, 286 - 164 * 0.28, 0.28),
        g([
          rect(294, 256, 108, 120, { rx: 8, fill: pal.band }),
          rect(294, 256, 108, 4, { fill: pal.gold }),
          text(348, 282, vt.promoBadge, { size: 8.5, font: 'sansBold', fill: pal.gold, anchor: 'middle', ls: 1 }),
          text(348, 318, item ? yuan(item.price) : '', { size: 28, font: 'sansBold', fill: '#FFFBF2', anchor: 'middle' }),
          text(348, 334, item ? `/ ${item.unit}` : '', { size: 7.5, font: 'sans', fill: pal.gold, anchor: 'middle' }),
          fitText(348, 360, P.slogan, 94, { size: 6.2, font: 'sansMed', fill: '#FFFBF2', anchor: 'middle', op: 0.9 }),
        ]),
        // 2x2 杂志卖点索引格
        ...P.chips.slice(0, 4).map((c, i) => {
          const x = 18 + (i % 2) * (cardW + 10);
          const y = 446 + Math.floor(i / 2) * 38;
          return g([
            rect(x, y, cardW, 32, { rx: 5, fill: '#FFFFFF', stroke: pal.gold, sw: 0.7 }),
            circle(x + 15, y + 16, 9, { fill: pal.bg }),
            text(x + 15, y + 19, `0${i + 1}`, { size: 6.5, font: 'sansBold', fill: vt.onBg, anchor: 'middle' }),
            fitText(x + 30, y + 14.5, c, cardW - 38, { size: 8.4, font: 'sansBold', fill: pal.ink }),
            fitText(x + 30, y + 25.5, P.chipsSub[i] || '', cardW - 38, { size: 5.2, font: 'sans', fill: pal.bg2 }),
          ]);
        }),
        fitText(410, 543, copy.store.name, 196, { size: 11, font: 'display', fill: pal.bg, anchor: 'end', wt: 0.02 }),
        fitText(410, 555, copy.store.service, 196, { size: 7, font: 'sansBold', fill: pal.ink, anchor: 'end' }),
        fitText(410, 565, copy.store.spice, 196, { size: 5.6, font: 'sans', fill: pal.ink, anchor: 'end', op: 0.8 }),
        fitText(410, 574, copy.store.note, 196, { size: 4.2, font: 'sans', fill: pal.ink, anchor: 'end', op: 0.65 }),
      ], { attrs: { 'data-layout-style': vt.layoutStyle } }),
    ];
    doc.nodes.push(aiBadge(doc, { corner: 'bl' }));
    return doc;
  }

  // 2) 现代几何海报 modern_poster
  if (vt.layoutStyle === 'modern_poster') {
    doc.nodes = [
      g([
        rect(0, 0, W, H, { fill: pal.bg2 }),
        path(`M0 0 L${W} 0 L${W} 310 L0 390 Z`, { fill: pal.bg }),
        path(`M0 390 L${W} 310 L${W} 324 L0 404 Z`, { fill: pal.gold, op: 0.9 }),
        circle(340, 120, 118, { fill: pal.accent, op: 0.28 }),
        circle(90, 440, 140, { fill: pal.accent, op: 0.16 }),
        // 居中大型 AI 定制几何纹样光轮
        placeMotif(vt, 88, 224, 250, { op: 0.44 }),
        // 四角现代细线标尺框
        line(20, 20, 406, 20, { stroke: pal.gold, sw: 0.7, op: 0.7 }),
        line(20, 580, 406, 580, { stroke: pal.gold, sw: 0.7, op: 0.7 }),
        // 顶部居中活动徽标
        rect(152, 28, 122, 20, { rx: 10, fill: pal.gold }),
        fitText(213, 41.5, vt.promoBadge, 108, { size: 9.2, font: 'sansBold', fill: vt.onGold, anchor: 'middle', ls: 1.2 }),
        fitText(213, 66, P.kicker, 360, { size: 8.6, font: 'sansMed', fill: vt.onBg, anchor: 'middle', ls: 1.4, op: 0.92 }),
        fitText(213, 118, P.titleA, 376, { size: 44, font: 'display', fill: vt.onBg, anchor: 'middle', wt: 0.02 }),
        fitText(213, 180, P.titleB, 384, { size: 60, font: 'display', fill: pal.gold, anchor: 'middle', wt: 0.025, ls: 1.2 }),
        // 居中菜名深色横带
        rect(213 - bandW / 2, 196, bandW, 32, { rx: 16, fill: pal.band, stroke: pal.gold, sw: 0.9 }),
        fitText(213, 218, P.dish, bandW - 30, { size: 19, font: 'sansBold', fill: vt.onBand, anchor: 'middle' }),
        // 碗景 + 左上独立纹样徽章 + 右侧几何价签
        place(featureArt(copy,{ withSteam: false }), 213 - 500 * 0.31, 274 - 164 * 0.31, 0.31),
        placeMotif(vt, 26, 240, 86, { op: 0.92 }),
        g([
          rect(322, 250, 80, 74, { rx: 8, fill: pal.gold }),
          rect(325, 253, 74, 68, { rx: 6, fill: 'none', stroke: pal.band, sw: 0.7, dash: [2, 2] }),
          text(362, 272, vt.promoBadge, { size: 6.5, font: 'sansBold', fill: vt.onGold, anchor: 'middle' }),
          text(362, 299, item ? yuan(item.price) : '', { size: 22, font: 'sansBold', fill: vt.onGold, anchor: 'middle' }),
          text(362, 313, item ? `/ ${item.unit}` : '', { size: 6.2, font: 'sansMed', fill: vt.onGold, anchor: 'middle' }),
        ]),
        // 底部深色通透卖点胶囊
        ...P.chips.slice(0, 4).map((c, i) => {
          const x = 15 + i * (chipW + 6);
          return g([
            rect(x, 492, chipW, 36, { rx: 10, fill: pal.band, stroke: pal.gold, sw: 0.75 }),
            fitText(x + chipW / 2, 507, c, chipW - 10, { size: 8.2, font: 'sansBold', fill: pal.gold, anchor: 'middle' }),
            fitText(x + chipW / 2, 520, P.chipsSub[i] || '', chipW - 10, { size: 5, font: 'sans', fill: '#FFFBF2', anchor: 'middle', op: 0.88 }),
          ]);
        }),
        fitText(410, 544, copy.store.name, 196, { size: 11, font: 'display', fill: pal.gold, anchor: 'end', wt: 0.02 }),
        fitText(410, 556, copy.store.service, 196, { size: 7, font: 'sansBold', fill: '#FFFBF2', anchor: 'end' }),
        fitText(410, 566, copy.store.spice, 196, { size: 5.6, font: 'sans', fill: '#FFFBF2', anchor: 'end', op: 0.85 }),
        fitText(410, 575, copy.store.note, 196, { size: 4.2, font: 'sans', fill: '#FFFBF2', anchor: 'end', op: 0.72 }),
      ], { attrs: { 'data-layout-style': vt.layoutStyle } }),
    ];
    doc.nodes.push(aiBadge(doc, { corner: 'bl' }));
    return doc;
  }

  // 3) 温润手账画卡 warm_card
  if (vt.layoutStyle === 'warm_card') {
    doc.nodes = [
      g([
        rect(0, 0, W, H, { fill: pal.paper }),
        paperGrain(W, H, { color: pal.ink, op: 0.06, n: 1400, seed: 29, rmin: 0.2, rmax: 0.65 }),
        // 内嵌手账大圆角色卡
        rect(18, 18, 390, 498, { rx: 16, fill: lin(0, 18, 0, 516, [[0, pal.bg], [0.58, pal.bg2], [1, pal.paper]]) }),
        rect(24, 24, 378, 486, { rx: 12, fill: 'none', stroke: pal.gold, sw: 0.8, dash: [3, 3], op: 0.8 }),
        // 手账胶带装饰角
        g([rect(-24, -6, 48, 12, { rx: 2, fill: pal.gold, op: 0.85 })], { tf: tf(M.t(44, 22), M.r(-28)) }),
        g([rect(-24, -6, 48, 12, { rx: 2, fill: pal.accent, op: 0.85 })], { tf: tf(M.t(382, 22), M.r(28)) }),
        // 右上角定制手账贴纸纹样
        circle(336, 118, 54, { fill: pal.paper, op: 0.94, stroke: pal.gold, sw: 1.2 }),
        placeMotif(vt, 286, 68, 100, { op: 0.95 }),
        // 主视觉底纹装饰
        placeMotif(vt, 118, 220, 190, { op: 0.24, rot: -8 }),
        // 标题与菜品胶囊
        rect(38, 42, Math.min(118, measure(vt.promoBadge, 'sansBold', 8.5) + 20), 19, { rx: 9.5, fill: pal.gold }),
        fitText(48, 54.5, vt.promoBadge, 100, { size: 8.5, font: 'sansBold', fill: vt.onGold }),
        text(38, 76, P.kicker, { size: 8.5, font: 'sansMed', fill: vt.onBg, ls: 1.1 }),
        fitText(36, 124, P.titleA, 244, { size: 38, font: 'display', fill: vt.onBg, wt: 0.02 }),
        fitText(36, 178, P.titleB, 250, { size: 52, font: 'display', fill: pal.gold, wt: 0.025 }),
        rect(36, 194, bandW, 30, { rx: 15, fill: pal.paper, op: 0.96 }),
        fitText(50, 214.5, P.dish, bandW - 28, { size: 17.5, font: 'sansBold', fill: pal.bg2 }),
        place(featureArt(copy,{ withSteam: true }), 213 - 500 * 0.31, 266 - 164 * 0.31, 0.31),
        // 手账圆标价格贴纸
        g([
          circle(0, 0, 31, { fill: pal.gold, stroke: pal.paper, sw: 2 }),
          text(0, -11, vt.promoBadge.slice(0, 4), { size: 5.8, font: 'sansBold', fill: vt.onGold, anchor: 'middle' }),
          text(0, 7, item ? yuan(item.price) : '', { size: 20, font: 'sansBold', fill: vt.onGold, anchor: 'middle' }),
          text(0, 18, item ? `/ ${item.unit}` : '', { size: 6, font: 'sansMed', fill: vt.onGold, anchor: 'middle' }),
        ], { tf: tf(M.t(74, 304), M.r(-12)) }),
        // 柔角手账卖点标签
        ...P.chips.slice(0, 4).map((c, i) => {
          const x = 32 + i * ((362 - 3 * 6) / 4 + 6);
          const cw = (362 - 3 * 6) / 4;
          return g([
            rect(x, 456, cw, 40, { rx: 10, fill: '#FFFFFF', stroke: pal.accent, sw: 0.8 }),
            circle(x + cw / 2, 464, 3, { fill: pal.accent }),
            fitText(x + cw / 2, 477, c, cw - 8, { size: 7.8, font: 'sansBold', fill: pal.ink, anchor: 'middle' }),
            fitText(x + cw / 2, 488.5, P.chipsSub[i] || '', cw - 8, { size: 4.8, font: 'sans', fill: pal.bg2, anchor: 'middle' }),
          ]);
        }),
        fitText(408, 542, copy.store.name, 196, { size: 11, font: 'display', fill: pal.bg2, anchor: 'end', wt: 0.02 }),
        fitText(408, 554, copy.store.service, 196, { size: 7, font: 'sansBold', fill: pal.ink, anchor: 'end' }),
        fitText(408, 564, copy.store.spice, 196, { size: 5.6, font: 'sans', fill: pal.ink, anchor: 'end', op: 0.82 }),
        fitText(408, 574, copy.store.note, 196, { size: 4.2, font: 'sans', fill: pal.ink, anchor: 'end', op: 0.68 }),
      ], { attrs: { 'data-layout-style': vt.layoutStyle } }),
    ];
    doc.nodes.push(aiBadge(doc, { corner: 'bl' }));
    return doc;
  }

  // 4) 经典国潮框景 classic_frame（动态配色 + AI 定制中心纹样光轮 + 活动角标）
  const s = 0.34, tx = 213 - 500 * s, ty = 252 - 164 * s;
  doc.nodes = [
    g([
      rect(0, 0, W, H, { fill: lin(0, 0, 0, H, [[0, pal.bg], [0.55, pal.accent], [1, pal.bg2]]) }),
      circle(213, 345, 178, { fill: pal.accent, op: 0.45 }),
      circle(213, 345, 196, { fill: 'none', stroke: pal.gold, sw: 0.9, op: 0.5 }),
      circle(213, 345, 208, { fill: 'none', stroke: pal.gold, sw: 0.55, dash: [1.5, 3], op: 0.4 }),
      // AI 定制主题纹样置入视觉中心背景光轮与右上徽章
      placeMotif(vt, 83, 215, 260, { op: 0.34 }),
      placeMotif(vt, 304, 72, 92, { op: 0.88 }),
      paperGrain(W, H, { color: pal.paper, op: 0.06, n: 1500, seed: 5, rmin: 0.2, rmax: 0.7 }),
      place(cityscape({ color: pal.band, op: 0.45 }), -12, 392, 0.225),
      frame(13, 13, 400, 574, pal.gold, 0.7, 12),
      text(26, 40, P.kicker, { size: 9, font: 'sansMed', fill: pal.gold, ls: 1.2 }),
      line(26, 47, 116, 47, { stroke: pal.gold, sw: 0.8 }),
      seal(366, 22, 38),
      fitText(24, 100, P.titleA, 320, { size: 44, font: 'display', fill: vt.onBg, wt: 0.02 }),
      fitText(22, 168, P.titleB, 340, { size: 62, font: 'display', fill: vt.onBg, wt: 0.025, ls: 1 }),
      rect(24, 186, bandW, 34, { rx: 3, fill: pal.band, op: 0.92 }),
      fitText(36, 211, P.dish, bandW - 24, { size: 21, font: 'sansBold', fill: pal.gold }),
      text(26, 233, P.dishEn, { size: 5.2, font: 'sans', fill: pal.paper, ls: 1.2, op: 0.8 }),
      steam([250, 283, 316], 205, 262, { sw: 4.5, op: 0.45 }),
      place(featureArt(copy,{ withSteam: false }), tx, ty, s),
      g([
        circle(0, 0, 33, { fill: pal.gold }),
        circle(0, 0, 29.5, { fill: 'none', stroke: pal.band, sw: 0.65, dash: [1, 1.6] }),
        text(0, 6, item ? yuan(item.price) : '', { size: 21, font: 'sansBold', fill: vt.onGold, anchor: 'middle' }),
        text(0, 17, item ? `/ ${item.unit}` : '', { size: 6, font: 'sansMed', fill: vt.onGold, anchor: 'middle' }),
        fitText(0, -13, vt.promoBadge, 46, { size: 5.8, font: 'sansBold', fill: vt.onGold, anchor: 'middle', ls: 0.6 }),
      ], { tf: tf(M.t(56, 300), M.r(-10)) }),
      text(401, 252, P.slogan.replace(/[，,]/g, ' '), { size: 9, font: 'display', fill: vt.onBg, dir: 'v', ls: 1.6, op: 0.9, wt: 0.015 }),
      ...P.chips.slice(0, 4).map((c, i) => {
        const x = 15 + i * (chipW + 6);
        return g([
          rect(x, 494, chipW, 34, { rx: 4, fill: pal.paper, op: 0.96 }),
          rect(x, 494, 3.5, 34, { fill: pal.gold }),
          fitText(x + chipW / 2, 508, c, chipW - 12, { size: 8.4, font: 'sansBold', fill: pal.bg2, anchor: 'middle' }),
          fitText(x + chipW / 2, 520.5, P.chipsSub[i] || '', chipW - 12, { size: 5, font: 'sans', fill: pal.ink, anchor: 'middle' }),
        ]);
      }),
      fitText(410, 543, copy.store.name, 196, { size: 11, font: 'display', fill: pal.gold, anchor: 'end', wt: 0.02 }),
      fitText(410, 555, copy.store.service, 196, { size: 7, font: 'sansBold', fill: vt.onBg, anchor: 'end' }),
      fitText(410, 565, copy.store.spice, 196, { size: 5.6, font: 'sans', fill: vt.onBg, anchor: 'end', op: 0.88 }),
      fitText(410, 574, copy.store.note, 196, { size: 4.2, font: 'sans', fill: vt.onBg, anchor: 'end', op: 0.75 }),
    ], { attrs: { 'data-layout-style': vt.layoutStyle } }),
  ];
  doc.nodes.push(aiBadge(doc, { corner: 'bl' }));
  return doc;
}

// ================= 海报 1：一碗滚烫的江城老味道 · 招牌鱼籽炸酱面 =================
export function poster1(copy) {
  const P = copy.poster1;
  const doc = mkDoc('poster-1', 'poster', `海报1《${P.titleA}${P.titleB} · ${P.dish}》A2 竖版`, SPECS.A2);
  const vt = resolveTheme(copy);
  if (vt) return buildDynamicPoster1(copy, vt, doc);
  const W = doc.width, H = doc.height;
  const item = menuIndex(copy).get(P.priceItem);
  const s = 0.34, tx = 213 - 500 * s, ty = 252 - 164 * s;
  const bandW = Math.min(300, measure(P.dish, 'sansBold', 21) + 24);
  const chipW = (396 - 3 * 6) / 4;
  doc.nodes = [
    rect(0, 0, W, H, { fill: lin(0, 0, 0, H, [[0, '#BF4B33'], [0.55, '#A83B29'], [1, '#7A2519']]) }),
    circle(213, 345, 178, { fill: '#C95A3C', op: 0.55 }),
    circle(213, 345, 196, { fill: 'none', stroke: C.gold, sw: 0.8, op: 0.4 }),
    circle(213, 345, 208, { fill: 'none', stroke: C.gold, sw: 0.5, dash: [1.5, 3], op: 0.35 }),
    paperGrain(W, H, { color: '#FFE9C7', op: 0.07, n: 1800, seed: 5, rmin: 0.2, rmax: 0.7 }),
    place(cityscape({ color: '#5A1B12', op: 0.5 }), -12, 392, 0.225),
    frame(13, 13, 400, 574, C.gold, 0.6, 12),
    text(26, 40, P.kicker, { size: 9, font: 'sansMed', fill: '#F6DDB0', ls: 1.2 }),
    line(26, 47, 110, 47, { stroke: C.gold, sw: 0.8 }),
    seal(366, 22, 38),
    fitText(24, 100, P.titleA, 360, { size: 44, font: 'display', fill: C.paperLight, wt: 0.02 }),
    fitText(22, 168, P.titleB, 380, { size: 64, font: 'display', fill: C.paperLight, wt: 0.025, ls: 1 }),
    rect(24, 186, bandW, 34, { rx: 3, fill: '#3A140C', op: 0.88 }),
    fitText(36, 211, P.dish, bandW - 24, { size: 21, font: 'sansBold', fill: C.gold }),
    text(26, 233, P.dishEn, { size: 5.2, font: 'sans', fill: C.paper, ls: 1.2, op: 0.75 }),
    steam([250, 283, 316], 205, 262, { sw: 4.5, op: 0.45 }),
    place(featureArt(copy,{ withSteam: false }), tx, ty, s),
    // 价格角标
    g([
      circle(0, 0, 32, { fill: C.gold }),
      circle(0, 0, 28.5, { fill: 'none', stroke: C.terraDark, sw: 0.6, dash: [1, 1.6] }),
      text(0, 6, item ? yuan(item.price) : '', { size: 21, font: 'sansBold', fill: C.terraDark, anchor: 'middle' }),
      text(0, 17, item ? `/ ${item.unit}` : '', { size: 6, font: 'sansMed', fill: C.terraDark, anchor: 'middle' }),
      text(0, -13, '招牌', { size: 6, font: 'sansBold', fill: C.terraDark, anchor: 'middle', ls: 1 }),
    ], { tf: tf(M.t(56, 300), M.r(-10)) }),
    text(401, 252, P.slogan.replace(/[，,]/g, ' '), { size: 9, font: 'display', fill: C.paperLight, dir: 'v', ls: 1.6, op: 0.9, wt: 0.015 }),
    ...P.chips.slice(0, 4).map((c, i) => {
      const x = 15 + i * (chipW + 6);
      return g([
        rect(x, 494, chipW, 34, { rx: 4, fill: C.paper, op: 0.96 }),
        rect(x, 494, 3, 34, { fill: C.gold }),
        fitText(x + chipW / 2, 508, c, chipW - 12, { size: 8.4, font: 'sansBold', fill: C.terraDeep, anchor: 'middle' }),
        fitText(x + chipW / 2, 520.5, P.chipsSub[i] || '', chipW - 12, { size: 5, font: 'sans', fill: C.inkSoft, anchor: 'middle' }),
      ]);
    }),
    fitText(410, 543, copy.store.name, 196, { size: 11, font: 'display', fill: C.gold, anchor: 'end', wt: 0.02 }),
    fitText(410, 555, copy.store.service, 196, { size: 7, font: 'sansBold', fill: C.paperLight, anchor: 'end' }),
    fitText(410, 565, copy.store.spice, 196, { size: 5.6, font: 'sans', fill: C.paperLight, anchor: 'end', op: 0.88 }),
    fitText(410, 574, copy.store.note, 196, { size: 4.2, font: 'sans', fill: C.paperLight, anchor: 'end', op: 0.75 }),
  ];
  doc.nodes.push(aiBadge(doc, { corner: 'bl' }));
  return doc;
}

// ================= 海报 2：晨起一碗热干面 · 鲜卤配酸梅汤 =================
export function poster2(copy) {
  const P = copy.poster2;
  const doc = mkDoc('poster-2', 'poster', `海报2《${P.titleA} · ${P.titleB}》A2 竖版`, SPECS.A2);
  const W = doc.width, H = doc.height;
  const vt = resolveTheme(copy);
  const pal = vt ? vt.palette : null;
  const idx = menuIndex(copy);
  const cb = (copy.menu.combos || []).find((c) => c.id === P.combo);
  const combo = cb ? comboDetail(copy, cb) : null;
  const items = P.items.map((id) => idx.get(id)).filter(Boolean);
  const ink = pal ? pal.ink : C.ink;
  const accent = pal ? pal.bg : C.terracotta;
  const gold = pal ? pal.gold : C.gold;
  const paper = pal ? pal.paper : '#FAF1DF';
  const intro = textBlock(26, 190, P.intro, 262, { size: 7.4, lh: 11.6, font: 'sans', fill: pal ? pal.ink : C.inkSoft, maxLines: 3 });
  const colW = 396 / Math.max(1, items.length);
  doc.nodes = [
    rect(0, 0, W, H, { fill: pal ? lin(0, 0, 0, H, [[0, paper], [0.75, paper], [1, pal.gold]]) : lin(0, 0, 0, H, [[0, '#FAF1DF'], [0.6, '#F3E5C9'], [1, '#E9D4AE']]) }),
    pal ? rect(0, 0, W, H, { fill: paper, op: 0.72 }) : null,
    paperGrain(W, H, { color: pal ? pal.ink : '#8A6A44', op: 0.07, n: 1800, seed: 9 }),
    circle(300, 282, 78, { fill: pal ? rad(300, 282, 78, [[0, pal.gold], [1, pal.accent]]) : rad(300, 282, 78, [[0, '#F7CF6E'], [1, '#EFA24A']]), op: 0.75 }),
    circle(300, 282, 96, { fill: 'none', stroke: pal ? pal.bg : C.goldDeep, sw: 0.6, op: 0.45 }),
    circle(300, 282, 110, { fill: 'none', stroke: pal ? pal.bg : C.goldDeep, sw: 0.5, dash: [1.5, 3], op: 0.35 }),
    vt ? placeMotif(vt, 224, 206, 152, { op: 0.45 }) : null,
    place(cityscape({ color: accent, op: 0.22 }), -12, 238, 0.225),
    frame(13, 13, 400, 574, accent, 0.65, 12),
    text(26, 40, P.kicker, { size: 9, font: 'sansMed', fill: accent, ls: 1.2 }),
    line(26, 47, 110, 47, { stroke: accent, sw: 0.8 }),
    seal(366, 22, 38),
    fitText(404, 76, P.slogan, 120, { size: 7, font: 'sansMed', fill: accent, anchor: 'end', ls: 0.8 }),
    fitText(24, 118, P.titleA, 382, { size: 52, font: 'display', fill: ink, wt: 0.025 }),
    fitText(26, 170, P.titleB, 300, { size: 38, font: 'display', fill: accent, wt: 0.02, ls: 1 }),
    intro.node,
    place(hotDryBowl(), 152 - 500 * 0.28, 306 - 172 * 0.28, 0.28),
    place(plumGlass(), 300, 500 - 870 * 0.27, 0.27),
    place(luPlate(), 190, 425, 0.26),
    line(15, 512, 411, 512, { stroke: accent, sw: 0.5, op: 0.5 }),
    ...items.map((it, i) => {
      const x = 15 + i * colW + 4;
      const nm = it.name.replace(/（.*）/, '');
      const nw = Math.min(measure(nm, 'sansBold', 8), colW - 40);
      return g([
        fitText(x, 526, nm, colW - 40, { size: 8, font: 'sansBold', fill: ink }),
        text(x + nw + 3, 526, yuan(it.price), { size: 10.5, font: 'sansBold', fill: accent }),
        text(x + nw + 4 + measure(yuan(it.price), 'sansBold', 10.5), 526, `/${it.unit}`, { size: 4.8, font: 'sans', fill: C.inkSoft }),
      ]);
    }),
    combo ? g([
      rect(212, 536, 198, 46, { rx: 4, fill: accent }),
      rect(212, 536, 4, 46, { fill: gold }),
      text(224, 553, combo.name, { size: 10, font: 'sansBold', fill: C.paperLight }),
      text(224 + measure(combo.name, 'sansBold', 10) + 4, 553, yuan(combo.price), { size: 13, font: 'sansBold', fill: gold }),
      fitText(224, 565, combo.desc, 178, { size: 5.2, font: 'sans', fill: C.paperLight }),
      fitText(224, 575, `单点合计 ${yuan(combo.sum)} · 套餐立省 ${yuan(combo.save)} · ${copy.store.service}`, 178, { size: 4.4, font: 'sans', fill: '#F6DDB0' }),
    ]) : null,
  ];
  doc.nodes.push(aiBadge(doc, { corner: 'bl' }));
  return doc;
}

// ================= 新菜单（A3 竖版） =================
export function menu(copy) {
  const Mn = copy.menu;
  const doc = mkDoc('menu', 'menu', `门店新菜单《${Mn.title}》A3 竖版`, SPECS.A3);
  const W = doc.width, H = doc.height;
  const vt = resolveTheme(copy);
  const pal = vt ? vt.palette : null;
  const primary = pal ? pal.bg : C.terracotta;
  const primaryDeep = pal ? pal.bg2 : C.terraDeep;
  const gold = pal ? pal.gold : C.gold;
  const secById = Object.fromEntries(Mn.sections.map((s) => [s.id, s]));
  const colW = 129;
  function section(x, y, sec) {
    if (!sec) return { node: null, h: 0 };
    const out = [
      icon(sec.icon || 'bowl', x, y - 1, 10, primary),
      text(x + 13, y + 7.5, sec.name, { size: 9, font: 'sansBold', fill: primaryDeep }),
      text(x + 15 + measure(sec.name, 'sansBold', 9), y + 7.5, sec.en || '', { size: 3.4, font: 'sans', fill: C.inkSoft, ls: 0.6 }),
      line(x, y + 11.5, x + colW, y + 11.5, { stroke: primary, sw: 0.5 }),
    ];
    sec.items.forEach((it, i) => {
      const yy = y + 21 + i * 14;
      const price = yuan(it.price);
      const pw = measure(price, 'sansBold', 6.6);
      const uw = measure(`/${it.unit}`, 'sans', 3.6);
      const nameMax = colW - pw - uw - 10;
      const nm = fitText(x, yy, it.name, nameMax, { size: 6.2, font: 'sansMed', fill: pal ? pal.ink : C.ink });
      const nw = measure(nm.text, 'sansMed', nm.size);
      out.push(nm, leader(x + nw + 2, x + colW - pw - uw - 2.5, yy - 1), text(x + colW - uw, yy, price, { size: 6.6, font: 'sansBold', fill: primary, anchor: 'end' }), text(x + colW, yy, `/${it.unit}`, { size: 3.6, font: 'sans', fill: C.inkSoft, anchor: 'end' }));
      if (it.desc) out.push(fitText(x, yy + 5.6, it.desc, colW - 4, { size: 3.6, font: 'sans', fill: C.inkSoft }));
    });
    return { node: g(out), h: 16 + sec.items.length * 14 };
  }
  const n1 = section(16, 108, secById.noodles);
  const n2 = section(158, 108, secById.snacks);
  const n3 = section(16, 112 + Math.max(n1.h, n2.h), secById.drinks);
  // 其它自定义分类（如现场新增）放在右栏插画位置
  const extra = Mn.sections.filter((s) => !['noodles', 'snacks', 'drinks'].includes(s.id));
  const n4 = extra.length ? section(158, 112 + Math.max(n1.h, n2.h), extra[0]) : null;
  const combos = (Mn.combos || []).slice(0, 3).map((c) => comboDetail(copy, c));
  const cw = (271 - 2 * 6) / Math.max(1, combos.length);
  const cy = 280;
  doc.nodes = [
    rect(0, 0, W, H, { fill: pal ? pal.paper : lin(0, 0, 0, H, [[0, '#FAF2E2'], [1, '#EEDDBB']]) }),
    paperGrain(W, H, { color: pal ? pal.ink : '#8A6A44', op: 0.06, n: 1300, seed: 13, rmin: 0.12, rmax: 0.45 }),
    g([
      rect(0, 0, W, 96, { fill: pal ? lin(0, 0, 0, 96, [[0, pal.bg], [1, pal.bg2]]) : lin(0, 0, 0, 96, [[0, '#BF4B33'], [1, '#93311F']]) }),
      place(cityscape({ color: pal ? pal.band : '#5A1B12', op: 0.38 }), -6, 40, 0.16),
      vt ? placeMotif(vt, 198, 14, 72, { op: 0.38 }) : null,
      paperGrain(W, 96, { color: '#FFE9C7', op: 0.08, n: 300, seed: 2 }),
    ], { clip: rectCmds(0, 0, W, 96) }),
    rect(0, 96, W, 2, { fill: gold }),
    fitText(18, 46, Mn.title, 220, { size: 24, font: 'display', fill: C.paperLight, wt: 0.02 }),
    fitText(18, 62, Mn.subtitle, 220, { size: 7, font: 'sansMed', fill: gold, ls: 1 }),
    text(18, 77, 'MENU · TAOXIANJU · WUHAN', { size: 4.2, font: 'sans', fill: C.paperLight, ls: 1.4, op: 0.7 }),
    seal(252, 22, 34),
    n1.node, n2.node, n3.node, n4 ? n4.node : null,
    n4 ? null : place(luPlate(), 160, 228, 0.17),
    n4 ? null : place(plumGlass(), 254, 202, 0.074),
    // 套餐
    frame(16, cy, 271, 76, primary, 0.5, 6),
    rect(16 + 271 / 2 - 38, cy - 5, 76, 10, { rx: 5, fill: primary }),
    text(16 + 271 / 2, cy + 2, '实惠双人套餐', { size: 6.4, font: 'sansBold', fill: C.paperLight, anchor: 'middle', ls: 0.8 }),
    ...combos.map((cb, i) => {
      const x = 22 + i * (cw + 6);
      const descLines = cb.partsDetail.map((p) => `${p.name.replace(/（.*）/, '')} ×${p.qty}`);
      return g([
        i ? line(x - 3, cy + 12, x - 3, cy + 68, { stroke: primary, sw: 0.3, dash: [0.6, 1.2] }) : null,
        fitText(x + 2, cy + 16, cb.name, cw - 6, { size: 7, font: 'sansBold', fill: pal ? pal.ink : C.ink }),
        ...descLines.slice(0, 5).map((d, k) => fitText(x + 2, cy + 23 + k * 4.9, d, cw - 6, { size: 3.6, font: 'sans', fill: C.inkSoft })),
        text(x + 2, cy + 66, yuan(cb.price), { size: 12, font: 'sansBold', fill: primary }),
        text(x + 4 + measure(yuan(cb.price), 'sansBold', 12), cy + 66, `单点 ${yuan(cb.sum)} 省 ${yuan(cb.save)}`, { size: 3.6, font: 'sans', fill: C.inkSoft }),
      ]);
    }),
    fitText(16 + 271 / 2, 368, (Mn.notes || []).join('  ｜  '), 271, { size: 4, font: 'sans', fill: C.inkSoft, anchor: 'middle' }),
    fitText(287, 392, copy.store.name, 130, { size: 9, font: 'display', fill: primary, anchor: 'end', wt: 0.02 }),
    fitText(287, 401, copy.store.service, 130, { size: 5, font: 'sansMed', fill: pal ? pal.ink : C.ink, anchor: 'end' }),
    fitText(287, 409, copy.store.note, 130, { size: 3.2, font: 'sans', fill: C.inkSoft, anchor: 'end' }),
  ];
  doc.nodes.push(aiBadge(doc, { corner: 'bl' }));
  return doc;
}

// ================= 小红书 6 张（900×1200） =================
const XHS_NAMES = ['封面', '这一碗里有什么', '拌面四步走', '晨起热干面', '价格速览', '到店小贴士'];
function xhsBase(copy, i, { dark = false } = {}) {
  const card = copy.xhs.cards[i];
  const doc = mkDoc(`xhs-${String(i + 1).padStart(2, '0')}`, 'xhs', `小红书图文 ${i + 1}/6 ${XHS_NAMES[i]}`, SPECS.XHS);
  const W = 900, H = 1200;
  const vt = resolveTheme(copy);
  const pal = vt ? vt.palette : null;
  const fg = dark ? (vt ? vt.onBg : C.paperLight) : (pal ? pal.ink : C.ink);
  const accent = pal ? pal.bg : C.terracotta;
  const gold = pal ? pal.gold : C.gold;
  const bg = dark
    ? [
        rect(0, 0, W, H, { fill: pal ? lin(0, 0, 0, H, [[0, pal.bg], [0.55, pal.accent], [1, pal.bg2]]) : lin(0, 0, 0, H, [[0, '#BF4B33'], [0.6, '#A83B29'], [1, '#7A2519']]) }),
        paperGrain(W, H, { color: '#FFE9C7', op: 0.07, n: 1500, seed: 20 + i, rmin: 0.4, rmax: 1.4 }),
      ]
    : [
        rect(0, 0, W, H, { fill: pal ? pal.paper : lin(0, 0, 0, H, [[0, '#FAF2E2'], [1, '#F0E0C2']]) }),
        pal ? rect(0, 0, W, 16, { fill: pal.bg }) : null,
        pal ? rect(0, 16, W, 4, { fill: pal.gold }) : null,
        vt ? placeMotif(vt, 690, 108, 150, { op: 0.22 }) : null,
        paperGrain(W, H, { color: pal ? pal.ink : '#8A6A44', op: 0.07, n: 1500, seed: 20 + i, rmin: 0.4, rmax: 1.4 }),
      ].filter(Boolean);
  const kw = measure(card.kicker, 'sansBold', 24) + 44;
  const head = [
    rect(60, 52, kw, 48, { rx: 24, fill: dark ? (pal ? pal.gold : C.paperLight) : accent }),
    text(82, 85, card.kicker, { size: 24, font: 'sansBold', fill: dark ? (vt ? vt.onGold : C.terraDeep) : C.paperLight }),
    text(840, 88, copy.store.short, { size: 34, font: 'display', fill: dark ? gold : accent, anchor: 'end', wt: 0.02 }),
    text(868, 1150, `${String(i + 1).padStart(2, '0')} / 06`, { size: 26, font: 'sansMed', fill: dark ? fg : C.inkSoft, anchor: 'end', op: 0.85 }),
    fitText(868, 1112, copy.store.name, 380, { size: 22, font: 'sans', fill: dark ? fg : C.inkSoft, anchor: 'end', op: 0.7 }),
  ];
  return { doc, card, bg, head, fg, vt, pal };
}
function titleBlock(card, fg, y = 200) {
  const lines = card.title.split('\n');
  const subFill = hexLum(fg) < 120 ? C.inkSoft : C.paper;
  return [
    ...lines.map((l, k) => fitText(60, y + k * 76, l, 780, { size: 66, font: 'display', fill: fg, wt: 0.025 })),
    fitText(62, y + (lines.length - 1) * 76 + 50, card.subtitle || '', 780, { size: 26, font: 'sans', fill: subFill, op: 0.9 }),
  ];
}

export function xhs1(copy) {
  const { doc, card, bg, head, vt, pal } = xhsBase(copy, 0, { dark: true });
  const s = 0.62, tx = 450 - 500 * s, ty = 300 - 164 * s;
  const lines = card.title.split('\n');
  const gold = pal ? pal.gold : C.gold;
  const fg = vt ? vt.onBg : C.paperLight;
  doc.nodes = [
    ...bg,
    circle(450, 470, 330, { fill: pal ? pal.accent : '#C95A3C', op: 0.5 }),
    circle(450, 470, 352, { fill: 'none', stroke: gold, sw: 2, op: 0.45 }),
    circle(450, 470, 374, { fill: 'none', stroke: gold, sw: 1.4, dash: [4, 8], op: 0.35 }),
    vt ? placeMotif(vt, 190, 210, 520, { op: 0.36 }) : null,
    place(cityscape({ color: pal ? pal.band : '#5A1B12', op: 0.45 }), -60, 520, 0.52),
    ...head,
    text(92, 250, vt ? vt.promoBadge : '热面趁热拌', { size: 36, font: 'display', fill: fg, dir: 'v', ls: 8, op: 0.92, wt: 0.02 }),
    place(featureArt(copy), tx, ty, s),
    ...lines.map((l, k) => fitText(450, 830 + k * 96, l, 780, { size: 84, font: 'display', fill: fg, anchor: 'middle', wt: 0.025 })),
    (() => {
      const st = card.subtitle || '';
      const w = Math.min(760, measure(st, 'sansBold', 28) + 60);
      return g([rect(450 - w / 2, 958, w, 56, { rx: 28, fill: gold }), fitText(450, 996, st, w - 40, { size: 28, font: 'sansBold', fill: vt ? vt.onGold : C.terraDark, anchor: 'middle' })]);
    })(),
  ];
  doc.nodes.push(aiBadge(doc, { corner: 'bl' }));
  return doc;
}

export function xhs2(copy) {
  const { doc, card, bg, head, fg, pal } = xhsBase(copy, 1);
  const accent = pal ? pal.bg : C.terracotta;
  const s = 0.5, tx = 200, ty = 300;
  const anchors = [ZJ_ANCHORS.noodles, ZJ_ANCHORS.sauce, ZJ_ANCHORS.roe, ZJ_ANCHORS.greens];
  doc.nodes = [
    ...bg, ...head, ...titleBlock(card, fg),
    circle(450, 520, 270, { fill: pal ? pal.accent : C.paperDeep, op: pal ? 0.18 : 0.55 }),
    place(zhajiangBowl(), tx, ty, s),
    ...anchors.slice(0, card.points.length).map(([ax, ay], k) => g([
      circle(tx + ax * s, ty + ay * s, 24, { fill: accent, stroke: C.paperLight, sw: 4 }),
      text(tx + ax * s, ty + ay * s + 9, String(k + 1), { size: 26, font: 'sansBold', fill: C.paperLight, anchor: 'middle' }),
    ])),
    ...card.points.slice(0, 4).map((p, k) => {
      const [t1, t2] = split(p);
      const y = 790 + k * 68;
      const tw = measure(t1, 'sansBold', 30);
      return g([
        circle(84, y - 10, 21, { fill: accent }),
        text(84, y - 1, String(k + 1), { size: 24, font: 'sansBold', fill: C.paperLight, anchor: 'middle' }),
        text(120, y, t1, { size: 30, font: 'sansBold', fill: pal ? pal.ink : C.ink }),
        fitText(136 + tw, y - 1, t2, 840 - 136 - tw, { size: 24, font: 'sans', fill: C.inkSoft }),
        k < 3 ? line(120, y + 24, 840, y + 24, { stroke: pal ? pal.gold : C.paperDeep, sw: 1.5, op: pal ? 0.5 : 1 }) : null,
      ]);
    }),
  ];
  doc.nodes.push(aiBadge(doc, { corner: 'bl' }));
  return doc;
}

export function xhs3(copy) {
  const { doc, card, bg, head, fg, pal } = xhsBase(copy, 2);
  const accent = pal ? pal.bg : C.terracotta;
  const gold = pal ? pal.gold : C.goldDeep;
  const icons = [
    (x, y) => icon('bowl', x, y, 96, accent),
    (x, y) => icon('swirl', x, y, 96, accent),
    (x, y) => g([roeCluster(x + 48, y + 52, 40, 26, 16, 9, 3)]),
    (x, y) => place(plumGlass(), x + 22, y - 6, 0.12),
  ];
  doc.nodes = [
    ...bg, ...head, ...titleBlock(card, fg),
    ...card.points.slice(0, 4).map((p, k) => {
      const [t1, t2] = split(p);
      const px = 60 + (k % 2) * 405, py = 300 + Math.floor(k / 2) * 375;
      const tb = textBlock(px + 30, py + 228, t2, 315, { size: 25, lh: 38, font: 'sans', fill: C.inkSoft, maxLines: 3 });
      return g([
        rect(px, py, 375, 350, { rx: 20, fill: '#FFFFFF', stroke: pal ? pal.gold : C.paperDeep, sw: 2 }),
        text(px + 28, py + 92, String(k + 1).padStart(2, '0'), { size: 76, font: 'display', fill: gold, wt: 0.02 }),
        text(px + 32, py + 120, 'STEP', { size: 18, font: 'sansMed', fill: accent, ls: 3 }),
        icons[k](px + 250, py + 30),
        fitText(px + 30, py + 182, t1, 315, { size: 36, font: 'sansBold', fill: pal ? pal.ink : C.ink }),
        tb.node,
      ]);
    }),
  ];
  doc.nodes.push(aiBadge(doc, { corner: 'bl' }));
  return doc;
}

export function xhs4(copy) {
  const { doc, card, bg, head, fg, pal } = xhsBase(copy, 3);
  const accent = pal ? pal.bg : C.terracotta;
  const byName = new Map();
  for (const s of copy.menu.sections) for (const it of s.items) byName.set(it.name, it);
  doc.nodes = [
    ...bg,
    circle(560, 470, 120, { fill: pal ? rad(560, 470, 120, [[0, pal.gold], [1, pal.accent]]) : rad(560, 470, 120, [[0, '#F7CF6E'], [1, '#EFA24A']]), op: 0.7 }),
    place(cityscape({ color: accent, op: 0.2 }), -40, 380, 0.5),
    ...head, ...titleBlock(card, fg),
    place(hotDryBowl(), 330 - 500 * 0.46, 360 - 172 * 0.46, 0.46),
    place(plumGlass(), 650, 680 - 870 * 0.36, 0.36),
    place(luPlate(), 420, 590, 0.4),
    ...card.points.slice(0, 3).map((p, k) => {
      const [t1, t2] = split(p);
      const it = byName.get(t1);
      const y = 800 + k * 82;
      const price = it ? `${yuan(it.price)}/${it.unit}` : '';
      const pw = measure(price, 'sansBold', 34);
      const tw = measure(t1, 'sansBold', 32);
      return g([
        rect(60, y - 44, 6, 56, { fill: accent }),
        text(84, y - 4, t1, { size: 32, font: 'sansBold', fill: pal ? pal.ink : C.ink }),
        fitText(84, y + 26, t2, 560, { size: 22, font: 'sans', fill: C.inkSoft }),
        leader(100 + tw, 830 - pw, y - 14, C.inkSoft, 2, 7),
        text(840, y - 4, price, { size: 34, font: 'sansBold', fill: accent, anchor: 'end' }),
      ]);
    }),
  ];
  doc.nodes.push(aiBadge(doc, { corner: 'bl' }));
  return doc;
}

export function xhs5(copy) {
  const { doc, card, bg, head, fg, pal } = xhsBase(copy, 4);
  const accent = pal ? pal.bg : C.terracotta;
  const accentDeep = pal ? pal.bg2 : C.terraDeep;
  const gold = pal ? pal.gold : C.gold;
  const sig = copy.menu.sections.find((s) => s.id === 'noodles') || copy.menu.sections[0];
  const combos = (copy.menu.combos || []).slice(0, 3).map((c) => comboDetail(copy, c));
  const cw = (780 - 2 * 22) / Math.max(1, combos.length);
  doc.nodes = [
    ...bg, ...head, ...titleBlock(card, fg),
    text(60, 330, sig.name, { size: 30, font: 'sansBold', fill: accent }),
    line(60, 346, 840, 346, { stroke: accent, sw: 2 }),
    ...sig.items.slice(0, 5).map((it, k) => {
      const y = 396 + k * 50;
      const price = yuan(it.price);
      const pw = measure(price, 'sansBold', 30);
      const nm = fitText(60, y, it.name, 520, { size: 28, font: 'sansMed', fill: pal ? pal.ink : C.ink });
      return g([nm, leader(70 + measure(nm.text, 'sansMed', nm.size), 830 - pw, y - 9, C.inkSoft, 2, 7), text(840, y, price, { size: 30, font: 'sansBold', fill: accent, anchor: 'end' })]);
    }),
    ...combos.map((cb, k) => {
      const x = 60 + k * (cw + 22), y = 650;
      const parts = cb.partsDetail.map((p) => `${p.name.replace(/（.*）/, '')} ×${p.qty}`);
      return g([
        rect(x, y, cw, 390, { rx: 22, fill: k === 0 ? accent : accentDeep }),
        fitText(x + 22, y + 58, cb.name, cw - 44, { size: 32, font: 'sansBold', fill: C.paperLight }),
        line(x + 22, y + 78, x + cw - 22, y + 78, { stroke: gold, sw: 1.5, op: 0.7 }),
        ...parts.slice(0, 5).map((t, j) => fitText(x + 22, y + 116 + j * 34, t, cw - 44, { size: 21, font: 'sans', fill: C.paperLight, op: 0.92 })),
        text(x + 22, y + 340, yuan(cb.price), { size: 58, font: 'sansBold', fill: gold }),
        fitText(x + 24, y + 372, `单点 ${yuan(cb.sum)} · 省 ${yuan(cb.save)}`, cw - 44, { size: 20, font: 'sans', fill: C.paperLight }),
      ]);
    }),
  ];
  doc.nodes.push(aiBadge(doc, { corner: 'bl' }));
  return doc;
}

export function xhs6(copy) {
  const { doc, card, bg, head, fg, pal } = xhsBase(copy, 5);
  const accent = pal ? pal.bg : C.terracotta;
  const gold = pal ? pal.gold : C.gold;
  const kinds = ['chili', 'bag', 'info', 'ai'];
  doc.nodes = [
    ...bg, ...head,
    fitText(60, 200, card.title.split('\n')[0], 780, { size: 66, font: 'display', fill: fg, wt: 0.025 }),
    ...card.points.slice(0, 4).map((p, k) => {
      const [t1, t2] = split(p);
      const y = 290 + k * 150;
      const tb = textBlock(184, y + 92, t2, 650, { size: 26, lh: 38, font: 'sans', fill: C.inkSoft, maxLines: 2 });
      return g([
        rect(60, y, 780, 130, { rx: 20, fill: '#FFFFFF', stroke: pal ? pal.gold : C.paperDeep, sw: 2 }),
        circle(122, y + 65, 46, { fill: pal ? pal.paper : '#F6E2C4' }),
        icon(kinds[k] || 'info', 86, y + 29, 72, accent),
        text(184, y + 52, t1, { size: 32, font: 'sansBold', fill: pal ? pal.ink : C.ink }),
        tb.node,
      ]);
    }),
    fitText(450, 1000, card.subtitle || '', 780, { size: 44, font: 'display', fill: accent, anchor: 'middle', wt: 0.02 }),
    line(260, 1026, 640, 1026, { stroke: gold, sw: 3 }),
  ];
  doc.nodes.push(aiBadge(doc, { corner: 'bl' }));
  return doc;
}

export const ASSETS = [
  { id: 'poster-1', kind: 'poster', name: '海报1 · 一碗滚烫的江城老味道', file: '01-海报-江城老味道-A2', build: poster1, folder: '海报' },
  { id: 'poster-2', kind: 'poster', name: '海报2 · 晨起一碗热干面', file: '02-海报-晨起热干面-A2', build: poster2, folder: '海报' },
  { id: 'menu', kind: 'menu', name: '门店新菜单', file: '03-新菜单-A3', build: menu, folder: '菜单' },
  { id: 'xhs-01', kind: 'xhs', name: '小红书 1 · 封面', file: 'xhs-01-封面', build: xhs1, folder: '小红书' },
  { id: 'xhs-02', kind: 'xhs', name: '小红书 2 · 这一碗里有什么', file: 'xhs-02-一碗四样', build: xhs2, folder: '小红书' },
  { id: 'xhs-03', kind: 'xhs', name: '小红书 3 · 拌面四步走', file: 'xhs-03-拌面四步', build: xhs3, folder: '小红书' },
  { id: 'xhs-04', kind: 'xhs', name: '小红书 4 · 晨起热干面', file: 'xhs-04-晨起热干面', build: xhs4, folder: '小红书' },
  { id: 'xhs-05', kind: 'xhs', name: '小红书 5 · 价格速览', file: 'xhs-05-价格速览', build: xhs5, folder: '小红书' },
  { id: 'xhs-06', kind: 'xhs', name: '小红书 6 · 到店小贴士', file: 'xhs-06-到店小贴士', build: xhs6, folder: '小红书' },
];
export const assetById = (id) => ASSETS.find((a) => a.id === id);
