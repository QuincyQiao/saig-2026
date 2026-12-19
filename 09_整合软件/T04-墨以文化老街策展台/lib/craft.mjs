import {safeDraft} from './plan-copy.mjs';
import { guideReference, passages } from './editions.mjs';
import { buildings } from './heritage.mjs';
import { check, csv, find, id, now, publicText, sha } from './common.mjs';
import { designRisks } from './design-rules.mjs';
import { callWorkAI } from './saig-work-ai.mjs';
import { callImageAI, isImageAiAvailable } from './saig-image-ai.mjs';
import { scene, svg, png, pdf, presetCraftAvailable } from './art.mjs';
import { appendMark, metadata, scanCopyrightRedlines } from './image.mjs';

export const products = [
  ['postcard', '明信片', 148, 100, 3], ['tote', '帆布袋', 340, 380, 5], ['magnet', '冰箱贴', 70, 50, 3]
].map(([id, name, widthMm, heightMm, bleedMm]) => ({
  id, name, widthMm, heightMm, bleedMm,
  fullWidthMm: widthMm + 2 * bleedMm, fullHeightMm: heightMm + 2 * bleedMm
}));

const styles = [['line', '线稿版画风'], ['flat', '扁平几何版'], ['seal', '纹样印章风']];
const motifs = [
  [/波|水|江|河|舟|船|浪|雨|桥|wave|river/i, '江波回纹', 'wave', ['#ad472c', '#d9a457', '#153f51']],
  [/花|樱|梅|莲|荷|春|草|叶|flower/i, '四时团花', 'flower', ['#a92e4c', '#dca765', '#20483b']],
  [/钟|时间|关楼/, '整点钟面', 'clock', ['#345667', '#d2994e', '#233340']],
  [/里|巷|门|街/, '里份门楣', 'gate', ['#983524', '#d49d54', '#303d3c']],
  [/砖|房/, '红砖拱窗', 'brick', ['#a23f2b', '#e5ac5e', '#253e41']]
];

const BUILDING_ARCH = {
  bagong: 'historic triangular red-brick Russian-style corner mansion Bagong House in Hankou Wuhan with sharp beveled facade, arched doorways, white stone quoins and terracotta pitched roofs',
  pinghedabaochang: '1905 historic chamfered-corner cream sandstone industrial heritage warehouse Pinghe Packing Plant in Hankou Wuhan with vertical pilasters and tall steel-grid windows',
  'wb-jhgbwg': 'historic four-sided Renaissance Revival stone clock tower of Jianghan Customs House in Hankou Wuhan with lantern cupola, white clock faces and classical Corinthian colonnade columns',
  xianan: 'historic Hankou Shikumen brick-and-stone alleyway archway and carved moon gate of Xiananfang with warm timber lattice doors and lush plane trees',
  'wb-ztybwg': 'two-story historic brick-and-timber Western residence of Zhan Tianyou in Hankou Wuhan with arched ground windows and wrought-iron balconies',
  'wb-whmsg-hk': 'solemn classical granite facade of former Kincheng Bank (Wuhan Art Museum) with six fluted Corinthian columns and broad stone steps',
  dazhimen: 'Beaux-Arts historic French railway station Dazhimen Station in Hankou Wuhan with cream masonry arches, central glazed canopy, terracotta roof and twin patinated copper domes',
  taixingli: 'intimate historic Hankou red-brick lifen alley Taixingli with arched stone doorways, wooden cafe windows and dappled plane-tree shade',
  tongxingli: 'historic Hankou red-brick Shikumen alley Tongxingli with arched wooden lintels, stone lane paving and leafy plane-tree canopy',
  baoyuanli: 'restored historic Hankou red-brick Shikumen courtyard complex Baoyuanli with upper veranda galleries and stone archway',
  'bayi-meeting': 'historic three-story ochre-yellow western apartment facade of the August 7 Conference Memorial Hall in Hankou with deep-green arched doorways',
  'songqingling-hankou': 'three-story historic cream-masonry corner colonial villa of Soong Ching Ling Hankou Residence with rounded arched balconies and terracotta eaves'
};

const composition = 'strictly centered balanced composition filling the entire 4:3 frame edge-to-edge, never off-center, no blank strip on one side';

// 生成器可能省略构图要求，旧方案重绘时也要在网关截断提示词前保留它。
function centeredPrompt(prompt) {
  return prompt.includes(composition) ? prompt : `${composition}. ${prompt}`;
}

// Only public motifs and visual cues leave the studio. A saved story or
// free-form note can contain private curatorial instructions.
function designSignals(spec) {
  const site=buildings.find(b=>b.id===spec.buildingId);
  const cues=(spec.theme+' '+(spec.notes||'')).match(/江岸|汉口|老街|建筑|红砖|树影|街角|樱花|桂花|梅花|荷花|江水|长江|江风|砖雕|钟楼|石库门|门廊|窗棂|拱门|里份|茶席|汉绣|茶香|灯笼|纸伞|帆船|江豚|青花|瓷器|水波|清晨|晚霞|雪夜|夏夜|金色|青绿|暖金|夜色|黄昏|秋日|复古|水彩|版画|几何|印章|线稿/g)||[];
  return [site?.name.zh, ...new Set(cues)].filter(Boolean).slice(0,8);
}

function defaultArtPrompts(spec) {
  const subject = BUILDING_ARCH[spec.buildingId] ||
    'original Wuhan Hankou heritage cultural illustration, respecting authentic historic Hankou brick-and-stone architecture';
  const pal = (spec.palette || spec.motif?.palette || ['#a23f2b', '#e5ac5e', '#253e41']).join(', ');
  const cues=designSignals(spec);
  const extra=cues.length?', visual cues: '+cues.join(', '):'';
  return {
    line: `${composition}. Museum-grade fine architectural copperplate engraving and woodblock line art print of ${subject}${extra}. Delicate charcoal ink linework with subtle warm watercolor washes in ${pal} on textured cream cotton archival paper, subtle plane-tree leaves in lower corners. Strictly NO text, NO characters, NO letters, NO watermarks.`,
    flat: `${composition}. Refined mid-century modern editorial architectural travel poster and screenprint illustration of ${subject}${extra}. Crisp flat geometric color blocks, luminous golden sun halo behind roofline, stylized layered Yangtze river waves at base, cohesive museum palette ${pal} on archival cream paper. Strictly NO text, NO typography, NO letters, NO watermarks.`,
    seal: `${composition}. Exquisite traditional Chinese museum ex-libris bookplate and relief seal print featuring ${subject}${extra}, enclosed in an ornate symmetrical classical Chinese lattice border frame, rich print ink texture in ${pal} on warm antique Xuan paper. Strictly NO text, NO characters, NO letters, NO watermarks.`
  };
}

export function brief(body, sites = buildings) {
  const risks = designRisks(body);
  check(!risks.length && !scanCopyrightRedlines(JSON.stringify(body)).length, '设计触及肖像、版权、标识或历史原貌限制 ' + risks.join('、'), 422);
  const site = body.buildingId ? find(sites, body.buildingId) : null;
  const guideRef=guideReference(site,body.guideRef);
  const theme = publicText(body.theme ?? site?.name.zh, 64, true);
  const seed = parseInt(sha([site?.id, theme, publicText(body.notes, 120)].join('|')).slice(0, 8), 16);
  const [, name, shape, palette] = motifs.find(([r]) => r.test(theme)) || motifs[seed % motifs.length];
  return {
    theme,
    buildingId: site?.id ?? null,
    buildingSummary: site?.summary?.zh?.slice(0, 140) || '',
    notes: publicText(body.notes, 120),
    seed,
    motif: site?.motif ?? { name, shape, palette, description: '原创几何意象，不作历史复原' },
    guideRef,editionId:guideRef?.editionId||null,
    sources: site?.sources ?? [],
    model_source: 'local-pattern-engine'
  };
}

export function makeProject(input) {
  const projectId = id('craft');
  const palette = input.motif.palette;
  const fallbackPrompts = defaultArtPrompts({ ...input, palette });
  const prompts = {
    line: (typeof input.artPrompts?.line === 'string' && input.artPrompts.line.trim().length > 24) ? centeredPrompt(input.artPrompts.line.trim()).slice(0, 680) : fallbackPrompts.line,
    flat: (typeof input.artPrompts?.flat === 'string' && input.artPrompts.flat.trim().length > 24) ? centeredPrompt(input.artPrompts.flat.trim()).slice(0, 680) : fallbackPrompts.flat,
    seal: (typeof input.artPrompts?.seal === 'string' && input.artPrompts.seal.trim().length > 24) ? centeredPrompt(input.artPrompts.seal.trim()).slice(0, 680) : fallbackPrompts.seal,
  };
  const hasCuratedBuilding = Boolean(input.buildingId && !input.customTheme);
  const variants = styles.map(([vid, name], index) => {
    const hasPreset = hasCuratedBuilding && presetCraftAvailable(input.buildingId, vid);
    return {
      id: vid,
      name,
      index,
      prompt: prompts[vid],
      artFile: null,
      presetBuildingId: hasPreset ? input.buildingId : null,
      artModel: hasPreset ? 'gpt-image-2' : null,
      artProvider: hasPreset ? 'curated-gpt-image-2' : null,
      artState: hasPreset ? 'ready' : 'idle',
      svgUrl: `api/craft/projects/${projectId}/svg/${vid}`,
      artUrl: `api/craft/projects/${projectId}/art/${vid}`
    };
  });
  const anyPreset = variants.some(v => v.presetBuildingId);
  const refs=passages({id:input.buildingId,sources:input.sources});
  const provenance = [
    { material: input.theme, source: '策展选题', license: '仅作主题指引', use: '主题' },
    ...refs.map(s => ({ material:s.page?s.id+' 第'+s.page+'页':s.id, source: s.label, license: '公开史实引用，不复制原图',
      use: input.guideRef?.keys.includes(s.key)?'导览引文 · 核对原貌':'核对原貌' })),
    { material: input.motif.name, source: input.model_source === 'local-pattern-engine' ? '墨以文化 · 策展架构' : `墨以文化 · ${input.model_source}`, license: '自有创意企划', use: '配色与构图方案' },
    ...styles.map(([vid, name]) => {
      const v = variants.find(x => x.id === vid);
      return {
        material: name,
        source: v?.artModel ? `AI 绘稿 · ${v.artModel}` : input.model_source,
        license: 'AI辅助生成 · 原创版权归属墨以文化',
        use: '三载体套版'
      };
    })
  ];
  return {
    theme: input.theme,
    buildingId: input.buildingId,
    notes: input.notes,
    subtitle: input.subtitle || input.motif.name,
    seed: input.seed,
    motif: input.motif,
    sources: input.sources,
    guideRef:input.guideRef,editionId:input.editionId,
    model_source: input.model_source,
    art_model: anyPreset ? 'gpt-image-2' : null,
    id: projectId,
    createdAt: now(),
    palette,
    provenance,
    products,
    label: 'AI辅助生成',
    variants
  };
}

export async function generate(body, sites) {
  const spec = brief(body, sites);
  const customTheme = Boolean(body.theme && String(body.theme).trim());
  const tags=designSignals(spec);
  const site=buildings.find(b=>b.id===spec.buildingId);
  const result = await callWorkAI('22', {
    action: 'design_cultural_pattern',
    input: {theme:tags.join(' · '),buildingId:site?.id || null},
    context: {
      motif: {shape:site?.motif.shape||spec.motif.shape,palette:site?.motif.palette||spec.motif.palette},
      rule: '尊重江岸历史建筑真实原貌，不引入他人作品、明星肖像、受保护商标或画面文字；为三套博物馆文创（line 铜版线稿版画 / flat 现代几何海报 / seal 传统藏书票印章）策划配色与简洁精准的英文无文字画师提示词'
    },
    schema: {
      palette: ['主色 #RRGGBB', '鎏金强调色 #RRGGBB', '深墨色 #RRGGBB'],
      rhythm: '0至255的整数',
      subtitle: '不超过16字的雅致中文副题',
      prompts: {
        line: `English museum copperplate/woodblock architectural art prompt, faithful historic form, strictly no text/watermark, ${composition}`,
        flat: `English mid-century modern flat geometric architectural poster prompt, faithful silhouette, strictly no text/watermark, ${composition}`,
        seal: `English traditional Chinese ex-libris seal relief art prompt with classical lattice frame, strictly no text/watermark, ${composition}`
      }
    }
  });
  const d = result.ok ? result.data : null;
  const aiModel = result.model || 'gpt-6.3-astra';
  if (Array.isArray(d?.palette) && d.palette.length === 3 && d.palette.every(c => typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c))
    && parseInt(d.palette[2].slice(1, 3), 16) < 128 && parseInt(d.palette[2].slice(3, 5), 16) < 128 && new Set(d.palette).size === 3) {
    spec.motif = { ...spec.motif, palette: d.palette };
    spec.model_source = aiModel;
  }
  if (Number.isInteger(d?.rhythm) && d.rhythm >= 0 && d.rhythm < 256) {
    spec.seed = (spec.seed ^ d.rhythm) >>> 0;
    spec.model_source = aiModel;
  }
  const subtitle=typeof d?.subtitle==='string'?d.subtitle.trim():'';
  if(subtitle && subtitle.length<=24 && safeDraft(subtitle) && tags.some(t=>subtitle.includes(t)) &&
    !/传说|传奇|传闻|相传|名人|赞助|限量|免费|价格|主办|首创|始建|落成|竣工|建成|修建|登记|授权|扫码|[a-z0-9@<>]/i.test(subtitle) &&
    !/(?:\d{3,4}|年前|曾经|建于|国保|文保|史料|传世|首座|唯一|创始|民国|清代|清朝|光绪|宣统|设计师|旧址)/u.test(subtitle) &&
    !scanCopyrightRedlines(subtitle).length){
    try{
      spec.subtitle=publicText(subtitle,24);
      spec.model_source=aiModel;
    } catch { /* Retain the approved title on invalid input. */ }
  }
  if (d?.prompts && typeof d.prompts === 'object') {
    const base=defaultArtPrompts(spec);
    for (const [key] of styles) {
      const hint=d.prompts[key];
      if (typeof hint!=='string' || hint.length>800 || scanCopyrightRedlines(hint).length) continue;
      const terms=hint.toLowerCase().match(/\b(?:woodblock|watercolor|fine linework|hatching|gold leaf|earth tones|muted|warm|soft shadows|geometric|symmetrical|relief|lattice|screenprint|letterpress|engraving)\b/g);
      if (!terms) continue;
      spec.artPrompts??={};
      spec.artPrompts[key]=base[key]+' Surface: '+[...new Set(terms)].slice(0,4).join(', ')+'.';
      spec.model_source=aiModel;
    }
  }
  spec.customTheme = customTheme;
  return makeProject(spec);
}

const STYLE_HINTS = {
  line: 'woodblock-print',
  flat: 'exhibition-poster',
  seal: 'woodblock-print'
};

export async function generateVariantArt(project, variantId, db, { force = false } = {}) {
  const style = project.variants.find(v => v.id === variantId || String(v.index) === String(variantId));
  check(style, '未知图案', 404);
  if (!force && style.artFile && db.craftArt(style.artFile)) {
    return { project, variant: style, generated: false, cached: true, model: style.artModel || 'gpt-image-2', provider: style.artProvider || 'room-cache' };
  }
  const basePrompt = centeredPrompt(style.prompt || defaultArtPrompts(project)[style.id]);
  const finalPrompt = force
    ? `${basePrompt} Fresh curatorial variation #${String(Date.now()).slice(-4)}.`
    : basePrompt;

  const aiRes = await callImageAI('22', {
    prompt: finalPrompt,
    style: STYLE_HINTS[style.id] || 'woodblock-print',
    aspect: '4:3'
  });

  if (aiRes.ok && aiRes.buffer && aiRes.buffer.length > 1024) {
    const ext = (aiRes.mime || '').includes('jpeg') ? 'jpg' : 'png';
    const fileName = `${project.id}-${style.id}-${Date.now().toString(36)}.${ext}`;
    db.craftArt(fileName, aiRes.buffer);
    style.artFile = fileName;
    style.artModel = aiRes.model || 'gpt-image-2';
    style.artProvider = aiRes.provider || 'yizhan-codex';
    style.artLatencyMs = aiRes.latencyMs || 0;
    style.artCached = Boolean(aiRes.cached);
    style.artState = 'ready';
    style.artUpdatedAt = now();
    project.art_model = style.artModel;
    // 同步更新素材来源表对应项
    const provRow = project.provenance.find(r => r.material === style.name);
    if (provRow) {
      provRow.source = `AI 实时绘稿 · ${style.artModel} (${style.artProvider})`;
      provRow.license = 'AI辅助生成 · 原创版权归属墨以文化';
    }
    db.save('projects', db.data.projects);
    db.change('craft_art_updated', { craftProjectId: project.id, variant: style.id, model: style.artModel });
    return {
      project,
      variant: style,
      generated: true,
      cached: Boolean(aiRes.cached),
      model: style.artModel,
      provider: style.artProvider,
      latencyMs: aiRes.latencyMs || 0
    };
  }

  // 离线或生图上游短暂不可用时平滑回退（优先预置典藏图）
  if (project.buildingId && presetCraftAvailable(project.buildingId, style.id)) {
    style.presetBuildingId = project.buildingId;
    style.artModel = style.artModel || 'gpt-image-2';
    style.artProvider = style.artProvider || 'curated-gpt-image-2';
    style.artState = 'ready';
  } else {
    style.artState = 'fallback';
  }
  return {
    project,
    variant: style,
    generated: false,
    fallback: true,
    reason: aiRes.reason || 'unavailable',
    model: style.artModel || 'local-vector-fallback',
    provider: style.artProvider || 'local'
  };
}

export function art(project, variant = 'line', product = 'postcard', format = 'svg', implicit = false, db = null) {
  const style = project.variants.find(v => v.id === variant || String(v.index) === String(variant));
  check(style, '未知图案', 404);
  const spec = find(project.products, product === 'bag' ? 'tote' : product);
  const drawing = scene(project, style.id, spec, db);
  if (format === 'svg') {
    const vector=svg(drawing);
    if (!implicit) return vector;
    const mark=metadata('墨以文化',[project.id,style.id,spec.id].join('-'));
    return vector.replace('</svg>','<metadata id="aigc-mark">'+JSON.stringify(mark)+'</metadata></svg>');
  }
  if (format === 'pdf') return pdf(drawing);
  check(format === 'png', '未知稿件格式');
  const bytes = png(drawing);
  return implicit ? appendMark(bytes, metadata('墨以文化', [project.id, style.id, spec.id].join('-'))) : bytes;
}

export { isImageAiAvailable };
export const provenanceCsv = project => csv([['素材', '来源', '许可或声明', '用途'], ...project.provenance.map(r => [r.material, r.source, r.license, r.use])]);
