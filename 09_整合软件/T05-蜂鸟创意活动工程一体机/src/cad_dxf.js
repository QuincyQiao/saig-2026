// 工业级 AutoCAD DXF (R12 ASCII) 施工平面图与强弱电走线路由生成器（零外部依赖，毫米单位 1m = 1000mm）
import { codeCategory, inspectProduction, markedAisles } from './design.js';

/**
 * 计算从配电箱到强电设备（舞台/桁架/灯光/音箱）和弱电设备（AV控台/演讲台）的正交地面过线槽路由
 * 坐标系：平面图米制，x ∈ [0, s.w], y ∈ [0, s.d]
 */
export function computeCableRoutes(s) {
  const powerPt = s.pt.find((p) => p.type === 'power');
  const origin = powerPt
    ? { x: powerPt.x, y: powerPt.y, id: powerPt.id }
    : null;
  if (!origin) return { origin, routes: [], totalPowerM: 0, totalSignalM: 0, totalCableM: 0, trenchCount: 0 };

  const powerTargets = s.pt.filter((p) =>
    ['washlight', 'parlight', 'tracklight', 'speaker', 'truss', 'stage', 'arch'].includes(p.type)
  );
  const signalTargets = s.pt.filter((p) => ['avdesk', 'podium', 'desk'].includes(p.type));

  const routes = [];
  let totalPowerM = 0;
  let totalSignalM = 0;

  // 沿场地边缘贴墙主干道走线，避免斜穿人流主通道
  const wallX = origin.x >= s.w / 2 ? Math.max(0.35, s.w - 0.35) : 0.35;

  for (const t of powerTargets) {
    const pts = [
      { x: origin.x, y: origin.y },
      { x: wallX, y: origin.y },
      { x: wallX, y: t.y },
      { x: t.x, y: t.y }
    ];
    const len = polylineLength(pts);
    totalPowerM += len;
    routes.push({ kind: 'power', from: origin.id, to: t.id, toName: t.name, lengthM: round2(len), points: pts });
  }

  const av = s.pt.find((p) => p.type === 'avdesk');
  for (const t of signalTargets) {
    const src = av && t.id !== av.id ? { x: av.x, y: av.y, id: av.id } : origin;
    const edgeX = src.x <= s.w / 2 ? 0.45 : Math.max(0.45, s.w - 0.45);
    const pts = [
      { x: src.x, y: src.y },
      { x: edgeX, y: src.y },
      { x: edgeX, y: t.y },
      { x: t.x, y: t.y }
    ];
    const len = polylineLength(pts);
    totalSignalM += len;
    routes.push({ kind: 'signal', from: src.id, to: t.id, toName: t.name, lengthM: round2(len), points: pts });
  }

  return {
    origin,
    routes,
    totalPowerM: round2(totalPowerM),
    totalSignalM: round2(totalSignalM),
    totalCableM: round2(totalPowerM + totalSignalM),
    trenchCount: Math.max(2, Math.ceil((totalPowerM + totalSignalM) / 10))
  };
}

function polylineLength(pts) {
  let sum = 0;
  for (let i = 1; i < pts.length; i++) {
    sum += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }
  return sum;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function asciiSafe(str) {
  // DXF R12 标准文本尽量保留可读 ASCII + 编号，避免旧版 CAD 乱码；同时附带干净名称
  return String(str || '').replace(/[\r\n]/g, ' ').trim();
}

/**
 * 生成标准 AutoCAD DXF R12 文件内容（单位：毫米 mm，Y 轴向上，左下角为入口侧 (0,0)）
 * 坐标映射：CAD_X = x * 1000, CAD_Y = (s.d - y) * 1000
 */
export function buildConstructionDXF(s, revision = s.version) {
  const prod = inspectProduction(s);
  const cables = computeCableRoutes(s);
  const W = s.w * 1000;
  const D = s.d * 1000;
  const toX = (x) => (x * 1000).toFixed(1);
  const toY = (y) => ((s.d - y) * 1000).toFixed(1);

  const out = [];
  const push = (...pairs) => {
    for (let i = 0; i < pairs.length; i += 2) {
      out.push(String(pairs[i]), String(pairs[i + 1]));
    }
  };

  // HEADER
  push(0, 'SECTION', 2, 'HEADER');
  push(9, '$ACADVER', 1, 'AC1009');
  push(9, '$INSUNITS', 70, 4); // Millimeters
  push(9, '$EXTMIN', 10, -2500, 20, -2500, 30, 0);
  push(9, '$EXTMAX', 10, (W + 3000).toFixed(1), 20, (D + 3000).toFixed(1), 30, 0);
  push(0, 'ENDSEC');

  // TABLES (LAYERS)
  const layers = [
    ['0_WALL', 7],          // 白色：建筑墙体边界
    ['1_GRID', 8],          // 深灰：1m 工程轴网与尺寸标尺
    ['2_STAGE_TRUSS', 3],   // 绿色：舞台/桁架/主视觉
    ['3_FURNITURE', 5],     // 蓝色：桌椅/座席/展陈
    ['4_MEP_POWER', 30],    // 橙色：灯光/音响/强弱电走线
    ['5_FIRE_LANE', 1],     // 红色：消防通道与禁放区
    ['6_TEXT_DIM', 2]       // 黄色：编号、坐标、图签标注
  ];
  push(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER', 70, layers.length);
  for (const [name, color] of layers) {
    push(0, 'LAYER', 2, name, 70, 0, 62, color, 6, 'CONTINUOUS');
  }
  push(0, 'ENDTAB', 0, 'ENDSEC');

  // ENTITIES
  push(0, 'SECTION', 2, 'ENTITIES');

  const addLine = (layer, x1, y1, x2, y2, color) => {
    push(0, 'LINE', 8, layer);
    if (color != null) push(62, color);
    push(10, x1.toFixed(1), 20, y1.toFixed(1), 30, '0.0', 11, x2.toFixed(1), 21, y2.toFixed(1), 31, '0.0');
  };

  const addRect = (layer, cx, cy, rw, rd, color) => {
    const x1 = cx - rw / 2;
    const x2 = cx + rw / 2;
    const y1 = cy - rd / 2;
    const y2 = cy + rd / 2;
    addLine(layer, x1, y1, x2, y1, color);
    addLine(layer, x2, y1, x2, y2, color);
    addLine(layer, x2, y2, x1, y2, color);
    addLine(layer, x1, y2, x1, y1, color);
  };

  const addCircle = (layer, cx, cy, r, color) => {
    push(0, 'CIRCLE', 8, layer);
    if (color != null) push(62, color);
    push(10, cx.toFixed(1), 20, cy.toFixed(1), 30, '0.0', 40, r.toFixed(1));
  };

  const addText = (layer, x, y, height, text, color) => {
    push(0, 'TEXT', 8, layer);
    if (color != null) push(62, color);
    push(10, x.toFixed(1), 20, y.toFixed(1), 30, '0.0', 40, height.toFixed(1), 1, asciiSafe(text));
  };

  // 1. 工程轴网（1m 或 2m）
  const stepM = s.w > 24 ? 2 : 1;
  for (let gx = 0; gx <= s.w + 1e-6; gx += stepM) {
    const mx = gx * 1000;
    addLine('1_GRID', mx, 0, mx, D);
    addText('1_GRID', mx - 120, D + 320, 180, `${gx}m`);
  }
  for (let gy = 0; gy <= s.d + 1e-6; gy += stepM) {
    const my = (s.d - gy) * 1000;
    addLine('1_GRID', 0, my, W, my);
    addText('1_GRID', -760, my - 70, 180, `${gy}m`);
  }

  // 未测量墙厚与入口位置时仅画场地边界。
  addRect('0_WALL', W / 2, D / 2, W, D);

  // 总尺寸标注线
  addLine('6_TEXT_DIM', 0, D + 950, W, D + 950);
  addText('6_TEXT_DIM', W / 2 - 900, D + 1150, 320, `WIDTH = ${W.toFixed(0)} mm (${s.w} m)`);
  addLine('6_TEXT_DIM', -1150, 0, -1150, D);
  addText('6_TEXT_DIM', -2200, D / 2, 300, `DEPTH=${D.toFixed(0)}mm`);
  const aisles = markedAisles(s);
  addText('5_FIRE_LANE', 0, -680, 190, aisles.length ? `通道连续净宽估算 ${prod.aisle} m · 须复核出入口与净空` : '出入口与通道待现场确认');
  for (const {path} of aisles) {
    addRect('5_FIRE_LANE', Number(toX(path.x)), Number(toY(path.y)), path.length * 1000, path.depth * 1000);
  }

  // 4. 所有点位与禁放区
  for (const p of [...(s.zones || []), ...s.pt]) {
    const cx = Number(toX(p.x));
    const cy = Number(toY(p.y));
    const rw = p.length * 1000;
    const rd = p.depth * 1000;
    const cat = codeCategory(p.material);
    const layer =
      p.type === 'zone'
        ? '5_FIRE_LANE'
        : ['stage', 'truss', 'back', 'carpet'].includes(p.type)
          ? '2_STAGE_TRUSS'
          : cat === 'L' || ['power', 'speaker', 'avdesk'].includes(p.type)
            ? '4_MEP_POWER'
            : '3_FURNITURE';

    addRect(layer, cx, cy, rw, rd);

    // 构件专属工程图例
    if (p.type === 'truss' || p.type === 'zone') {
      addLine(layer, cx - rw / 2, cy - rd / 2, cx + rw / 2, cy + rd / 2);
      addLine(layer, cx - rw / 2, cy + rd / 2, cx + rw / 2, cy - rd / 2);
    } else if (['washlight', 'parlight', 'tracklight', 'lounge'].includes(p.type)) {
      addCircle(layer, cx, cy, Math.min(rw, rd) * 0.35);
    } else if (p.type === 'power') {
      addCircle('4_MEP_POWER', cx, cy, Math.min(rw, rd) * 0.4, 1);
    }

    // 工程编号与尺寸标注
    const dimLabel = `${p.id} ${p.name || "禁放区"} ${(p.length * 1000).toFixed(0)}x${Number.isFinite(p.width) ? (p.width * 1000).toFixed(0)+"x" : ""}${(p.depth * 1000).toFixed(0)}mm`;
    const coordLabel = `(${p.x.toFixed(3)}m, ${p.y.toFixed(3)}m) ${p.qty ?? ""}${p.unit ?? ""}`;
    addText('6_TEXT_DIM', cx - Math.min(rw / 2, 700), cy + 120, 150, dimLabel);
    addText('6_TEXT_DIM', cx - Math.min(rw / 2, 700), cy - 160, 120, coordLabel);
  }

  // 5. 强弱电地面过线槽路由
  for (const r of cables.routes) {
    const col = r.kind === 'power' ? 30 : 4; // 橙色强电 / 青色弱电
    for (let i = 1; i < r.points.length; i++) {
      addLine(
        '4_MEP_POWER',
        Number(toX(r.points[i - 1].x)),
        Number(toY(r.points[i - 1].y)),
        Number(toX(r.points[i].x)),
        Number(toY(r.points[i].y)),
        col
      );
    }
  }

  // 6. 工程图签栏（Title Block）
  const tbY = -1800;
  addRect('6_TEXT_DIM', W / 2, tbY, W, 1100);
  addText('6_TEXT_DIM', 250, tbY + 260, 220, `${s.title} · ${s.venue} · 第 ${revision || 1} 版 · 标注坐标以左上为原点`);
  addText('6_TEXT_DIM', 250, tbY - 40, 180, `${s.w}x${s.d} m (${prod.area} ㎡) | ${prod.seats} 席 | 估算 ${prod.powerKw} kW · 供电由电工复核`);
  const route = cables.origin ? `估算走线 · 强电 ${cables.totalPowerM} m · 弱电 ${cables.totalSignalM} m` : '未设置配电点，走线待核';
  addText('6_TEXT_DIM', 250, tbY - 340, 160, route + ' | 布置示意，进场前复尺并确认安全');

  push(0, 'ENDSEC', 0, 'EOF');
  return out.join('\n') + '\n';
}
