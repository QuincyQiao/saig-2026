import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as D from '../src/design.js';
import { parseIntent } from '../src/intent.js';
import { adviseScene } from '../src/advisor.js';
import { designSvg } from '../src/prepress-design.js';
import { books } from '../src/books.js';
import { zipSync, strToU8 } from '../src/zip.js';
import { buildConstructionDXF } from '../src/cad_dxf.js';
import { auditQuote } from '../lib/t05/quote.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const total = (s) => D.bill(s).totalCents;

describe('① 活动方案：模型、报价与一句话改方案', () => {
  it('三个内置场地生成的方案无越界无重叠，报价与 #27 口径一致', () => {
    for (const i of [0, 1, 2]) {
      const s = D.generate(D.fresh(i));
      assert.deepEqual(D.errors(s), [], `场地 ${i}: ${D.errors(s).join('；')}`);
      const b = D.bill(s);
      assert.ok(b.totalCents > 0 && /元/.test(b.uppercase));
      assert.equal(auditQuote(D.auditBase(s), D.quoteDraft(s)).ok, true, '方案自动生成的报价单应零差错');
    }
  });

  it('口语能拆成结构化动作，且每次输入都会让方案真实变化（绝不拒单）', () => {
    const cases = {
      '加拍照打卡墙和暖色氛围灯': (x) => x.actions.some((a) => a.type === 'arch') && x.actions.some((a) => a.type === 'fairylight') && x.lighting === 'warm',
      '换舞台灯光': (x) => x.lighting === 'stage' && !x.actions.some((a) => a.type === 'stage'),
      '再加一套更省钱的方案': (x) => x.createVariant && x.flavor === 'cheaper',
      '加一个方案': (x) => x.createVariant,
      '加20把椅子': (x) => x.actions[0].type === 'seating' && x.actions[0].qty === 20,
      '预算压到 15000': (x) => x.budget === 15000 && x.trim,
      '换蓝色': (x) => x.theme === 1,
      '整体换成黑白金色': (x) => x.theme === 4,
      '更好看一点': (x) => x.beautify,
      '加LED大屏和两组绿植花艺': (x) => x.actions[0].type === 'ledscreen' && x.actions[0].qty == null && x.actions[1].qty === 2,
      '椅子少10把': (x) => x.actions[0].op === 'remove' && x.actions[0].qty === 10,
      '随便看看': (x) => x.beautify && x.fallback
    };
    for (const [text, ok] of Object.entries(cases)) assert.ok(ok(parseIntent(text)), text);
    for (const text of ['加拍照打卡墙和暖色氛围灯', '换舞台灯光', '更好看一点', '随便看看', '加茶歇台', '换红色', '加LED大屏']) {
      const s = D.generate(D.fresh(0));
      const before = JSON.stringify([s.pt, s.lighting, s.theme]);
      const changes = D.applyIntent(s, parseIntent(text, s));
      assert.ok(changes.length > 0, text);
      assert.notEqual(JSON.stringify([s.pt, s.lighting, s.theme]), before, `${text} 应让方案变化`);
      assert.deepEqual(D.errors(s).filter((e) => e.includes('超出')), [], text);
    }
  });

  it('新增元素齐全：打卡墙、绿植花艺、LED 大屏、茶歇台、氛围串灯，加入后计价正确', () => {
    const s = D.generate(D.fresh(2));
    const t0 = total(s);
    for (const type of ['arch', 'greenery', 'ledscreen', 'refreshment', 'fairylight']) {
      D.addItem(s, type);
      assert.ok(s.pt.some((p) => p.type === type), type);
    }
    assert.ok(total(s) > t0);
    assert.equal(auditQuote(D.auditBase(s), D.quoteDraft(s)).ok, true);
  });

  it('压预算与“更省钱的方案 B”会真实降价，AI 建议说人话并给出一键调整', () => {
    const s = D.generate(D.fresh(0));
    D.applyIntent(s, parseIntent('加拍照打卡墙和暖色氛围灯，加LED大屏'));
    const over = adviseScene(s);
    assert.equal(over.decision, 'OVER_BUDGET');
    assert.match(over.verdict_label, /^超出预算 ¥[\d,]+，建议/);
    assert.ok(over.fix.actions.length);
    D.applyActions(s, over.fix.actions);
    assert.ok(total(s) <= s.budget * 100);
    assert.equal(adviseScene(s).decision, 'LOOKS_GOOD');
    assert.match(adviseScene(s).verdict_label, /主通道 [\d.]+ 米/);

    const a = D.generate(D.fresh(2));
    const { variant, changes } = D.makeVariant(a, 'B', 'cheaper');
    assert.equal(variant.name, '方案 B');
    assert.ok(total(variant) < total(a) && changes.length);
    const rich = D.makeVariant(a, 'C', null).variant;
    assert.notEqual(rich.theme, a.theme);
  });

  it('5 套配色、3 种灯光与印刷尺寸联动', () => {
    assert.equal(D.themes.length, 5);
    assert.deepEqual(Object.keys(D.lightings), ['daylight', 'warm', 'stage']);
    const s = D.generate(D.fresh(0));
    D.addItem(s, 'arch');
    const rows = D.printItems(s);
    assert.ok(rows.length >= 10);
    const back = s.pt.find((p) => p.type === 'back');
    assert.equal(rows[0].w, Math.round(back.length * 1000));
    assert.equal(rows[1].linked, s.pt.find((p) => p.type === 'arch').id);
    const svg = designSvg(rows[0], D.themes[3], s.title, s.kind);
    assert.ok(svg.includes(D.themes[3][1]) && svg.includes(s.title));
  });

  it('导出：Excel（PK 头）与 DXF 完整', () => {
    const s = D.generate(D.fresh(0));
    D.addItem(s, 'greenery');
    const b = D.bill(s);
    const out = books({ ...b, materials: b.rows }, zipSync, strToU8);
    assert.equal(out.quote[0], 0x50); assert.equal(out.quote[1], 0x4b);
    const dxf = buildConstructionDXF(s);
    assert.ok(dxf.includes('SECTION') && dxf.includes('EOF'));
  });
});

describe('红线、界面文案与部署底线', () => {
  const files = [];
  const walk = (dir) => { for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { if (!/vendor/.test(p)) walk(p); } else if (/\.(js|mjs|html|css)$/.test(e.name)) files.push(p); } };
  walk('src'); walk('lib'); walk('public'); files.push('server.mjs', 'build.mjs');

  it('效果图与 3D 永久带“效果图示意 · AI 生成合成”水印，且不再使用写死的效果图', () => {
    assert.match(read('src/design.js'), /效果图示意 · AI 生成合成/);
    assert.match(read('src/draw.js'), /stamp\(g, W, H, WATERMARK\)/);
    assert.match(read('src/model3d.js'), /stamp\(g, c\.width, c\.height, WATERMARK\)/);
    assert.match(read('public/index.html'), /效果图示意 · AI 生成合成/);
    assert.match(read('public/client.html'), /效果图示意 · AI 生成合成/);
    for (const f of files) assert.ok(!/效果_(市集|画廊|发布会)|effect-market/.test(read(f)), `${f} 不应引用静态效果图`);
    assert.ok(!fs.existsSync(path.join(ROOT, 'public/assets/effect-market.jpg')));
  });

  it('零黑话、零 emoji 图标、零外链与本机路径', () => {
    const banned = /AI 空间工程思考|5 ?维工程推演|自动裁决|APPROVE_3D_BUILD|置信度|人工覆写|稳重级|Prompt ?工程台|按变更重算|脱敏快照推送|施工 ?BIM|生产全链路|工程精调|一键下发下游生产/;
    for (const f of files) {
      const t = read(f);
      assert.ok(!banned.test(t), `${f} 含黑话：${t.match(banned)?.[0]}`);
      assert.ok(!/\p{Extended_Pictographic}/u.test(t.replace(/[©®™]/g, '')), `${f} 含 emoji`);
      assert.ok(!/\/Users\/|\/Volumes\/|file:\/\//.test(t), `${f} 含本机路径`);
      const urls = (t.match(/https?:\/\/[^\s'"`)<]+/g) || []).filter((u) => !/w3\.org\/2000\/svg|openxmlformats|schemas\.microsoft|purl\.org|\$\{|\/\/(127\.0\.0\.1|localhost)/.test(u));
      assert.deepEqual(urls, [], `${f} 含外链`);
    }
    const idx = read('public/index.html');
    assert.ok(!/<script[^>]+src="\//.test(idx) && !/href="\//.test(idx), '前端资源必须用 ./ 相对路径');
    for (const id of ['steps', 'variants', 'viewSeg', 'origToggle', 'askInput', 'chips', 'advice', 'shareBtn', 'exportPop', 'venueSel']) assert.ok(idx.includes(`id="${id}"`), id);
    for (const w of ['活动方案', '报价核对', '施工打卡', '印刷出图', '3D 视角', '平面图', '立即更新', '存为新方案']) assert.ok(idx.includes(w), w);
    for (const w of ['快速提案', '接单模式', '双端实时协同三步走']) assert.ok(!idx.includes(w), w);
  });

  it('私有仓排除现场稿，经合成内容生成 PDF，保留 Three.js 本地依赖', async () => {
    assert.equal(fs.existsSync(path.join(ROOT, 'assets/prepress', 'designs')), false);
    const { defaults, makePdf } = await import('../lib/prepress/index.mjs');
    const doc = makePdf(defaults[0], { title: '合成测试', kind: '活动' }).pdf;
    assert.equal(Buffer.from(doc).subarray(0, 5).toString(), '%PDF-');
    for (const f of ['assets/prepress/NotoSansSC-Medium.ttf', 'assets/prepress/标准尺寸表.csv', 'public/vendor/three/three.module.js', 'public/vendor/three/OrbitControls.js', 'public/assets/venue/hall.jpg']) {
      assert.ok(fs.existsSync(path.join(ROOT, f)), f);
    }
    const m3 = read('src/model3d.js');
    assert.match(m3, /entry: '入口', overview: '全景', front: '正面'/);
  });
});
