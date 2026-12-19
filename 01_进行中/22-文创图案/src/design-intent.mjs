import { HERITAGE_PRESETS, matchLandmarks, buildThemeSpec } from './presets.mjs';
import { validateThemeRequest, privateData } from './compliance.mjs';

const fields = {
  productId:{tote_bag:/帆布袋|布袋|托特包?|手提袋|tote(?: bag)?/gi,fridge_magnet:/冰箱贴|磁贴|磁吸|(?:fridge )?magnet/gi,postcard:/明信片|postcard/gi},
  paletteId:{jiangtan_cyan:/青绿|石青|黛青|青色|teal|cyan/gi,warm_gold_foil:/暖金(?:箔)?|金箔|鎏金|金色|暖黄|gold(?:en)?/gi,vintage_red_brick:/复古红砖|砖红|朱砂|红砖(?:色|配色)?(?!斜角|旧址|拱券|柱列|建筑|墙|立面)|brick red/gi},
  styleId:{flat_geometric:/扁平|几何|平铺|geometric|flat/gi,emblem_pattern:/印章|徽章|回纹|emblem/gi,woodcut_engraving:/雕版|版画|木刻|woodcut/gi},
};
const names = {productId:'载体',paletteId:'配色',styleId:'风格'};
const correction = /(?:改成|改为|改用|换成|换为|换用|改做|还是用|最后选|最终选|而是|instead|actually|switch to)/i;
const negative = /(?:不要|不用|不选|不做|不是|取消|去掉|别用|放弃|排除|\bnot\b|\bno\b|\bwithout\b)\s*(?:用|做|选|the )?$/i;

// Reduce the design brief to public motif vocabulary before any /work call.
export function designTopics(text, site) {
  const cues = String(text).match(/青花|青瓷|陶瓷|江水|长江|帆船|白鹤|流云|荷灯|荷花|莲花|夏夜|梅花|梅枝|桂花|樱花|茶席|茶盏|纸伞|折扇|灯笼|街巷|晚霞|清晨|秋日|红砖|窗棂|拱门|钟楼|砖雕|江豚|水波|版画|平铺|青绿|暖金/g) || [];
  return [site?.shortName,...new Set(cues)].filter(Boolean).slice(0,7).join(' · ');
}

export function safeDesignText(data, site) {
  const text = [data.themeName,data.story,data.motifName,data.paletteName,data.sealText].filter(Boolean).join(' ');
  return !privateData.test(text) &&
    !/(?:\d{3,4}|[一二三四五六七八九十百千〇零]{3,}年|始建|竣工|建成|落成|创立|旧址|列入|开埠|国保|省保|文保|全国首|中国首|世界首|据史|相传|传说|清朝|民国|光绪|宣统|deepseek|gemini|astra|claude|codex|qwen|kimi|\bgpt|\d+\s*ms\b|[a-z]+_[a-z]+|[<>])/i.test(text) &&
    !matchLandmarks(text).some(e=>e.id!==site?.id) &&
    validateThemeRequest({theme:'文创纹样',notes:text}).ok;
}

export function readDesignIntent(body) {
  if (typeof body?.prompt!=='string' || !body.prompt.trim() || body.prompt.length>8000)
    return {ok:false,status:400,message:'请输入简短的文创设计需求。'};
  const prompt=body.prompt.normalize('NFKC').trim();
  if (privateData.test(prompt)) return {ok:false,status:422,code:'PRIVATE_BRIEF',message:'请去掉联系方式、内部图纸或报价，只保留设计主题和规格。'};
  const previous=body.context || {};
  // A change of medium is not a change to the facade. Do not remove prohibited
  // source, image manipulation or label instructions when parsing corrections.
  const checked = prompt.replace(/(?:严禁|不许|不得|禁止|不要|不能)(?:去掉|隐藏|移除|删除|取消)(?=(?:SAIG-)?AI(?:GC)?标识)/gi,'保留').replace(/(^|[,;。\n]|配色|风格|载体|主题|地标|款式|明信片|冰箱贴|帆布袋|磁贴)\s*改成(?=\s*(?:帆布袋|布袋|冰箱贴|明信片|磁贴|青绿|暖金|金色|砖红|复古|红砖|木刻|几何|扁平|徽章|巴公|江汉关|黎黄陂|古德寺|咸安坊|平和打包|汉口江滩|八七会议))/g,'$1改用');
  const guard = validateThemeRequest({...body,context:undefined,prompt:checked,theme:'文创设计',presetId:'',customStory:'',notes:[body.notes,body.customStory].join(' ')});
  if (!guard.ok) return guard;
  const copy = prompt.match(/(?:背面(?:故事|写上?|文案)|故事写|短注|文案|故事)\s*[:为]?\s*[“「"]([^”」"\n]+)[”」"]|(?:背面写上?|附带故事|故事写|(?:故事|短注|文案)\s*:)\s*([^\n]+)/);
  let customStory=copy?.[1] || copy?.[2] || body.customStory || '';
  const brief = prompt.replace(copy?.[0] || '', '');
  const selected={}, evidence={}, missing=[];
  let remaining=brief;
  for (const [key,defs] of Object.entries(fields)) {
    const hits = Object.entries(defs).flatMap(([id,re])=>[...brief.matchAll(re)].map(m=>({id,text:m[0],at:m.index}))).sort((a,b)=>a.at-b.at);
    let value;
    const excluded = new Set();
    for (const hit of hits) {
      if (key==='paletteId' && hit.text==='红砖' && hits.length>1 && !negative.test(brief.slice(0,hit.at))) continue;
      const before = brief.slice(0,hit.at);
      remaining=remaining.replace(hit.text,'');
      if (negative.test(before)) {
        excluded.add(hit.id);
        if (value?.id===hit.id) value=null;
        continue;
      }
      if (value && value.id!==hit.id && !correction.test(before.slice(value.at+value.text.length))) missing.push(key);
      value=hit;
    }
    if (value) {selected[key]=value.id; evidence[key]=value.text;}
    else if (Object.hasOwn(defs,previous[key]) && !excluded.has(previous[key])) selected[key]=previous[key];
    else if (hits.length) missing.push(key);
  }
  const clauses = brief.split(/[,;。\n]+|(?=改为|改成|而是|换成|改用|instead|actually)/i);
  let site;
  for (const clause of clauses) {
    const hits=matchLandmarks(clause);
    if (/^(?:请)?(?:不要|不用|不选|不做|不是|别用|not |no )/i.test(clause.trim())) continue;
    if (hits.length>1 || (site && hits[0] && site.id!==hits[0].id && !correction.test(clause))) missing.push('theme');
    if (hits[0]) {site=hits[0];evidence.theme=clause.trim();}
  }
  const explicit = remaining.match(/(?:^|\n)(?:文创|设计)?(?:主题|地标)\s*:\s*([^\n,;。]+)/)?.[1];
  const phrase=(explicit || remaining.split(/[,;。\n]+/)[0]).replace(/^(?:请|帮我|给我|想做|我要|做|来|一套|一个|一张|设计|生成|定制|改成|换成|改用|换用|再|配色|风格|载体|用|选|要|不要|不是|不用|换个|\s)+/g,'').replace(/(?:风格|配色|样式|主题|的|[，,。:])+\s*$/g,'').trim();
  if (!site && !phrase && Object.hasOwn(HERITAGE_PRESETS,previous.presetId) && !matchLandmarks(brief).length) site=HERITAGE_PRESETS[previous.presetId];
  const excludedSite=!site && matchLandmarks(brief).length>0;
  const theme = excludedSite ? '' : site?.name || phrase || (typeof previous.theme==='string' ? previous.theme : '');
  if (!theme || /^(?:帮我|请|做个|来个|文创图案|文创|图案|一套|设计|海报|图案设计|样式)$/.test(theme)) missing.push('theme');
  if (theme && !missing.includes('theme')) {
    selected.theme=theme;
    selected.presetId=site?.id || '';
  }
  if (missing.length) return {ok:false,status:422,code:'NEED_DESIGN_DETAILS',missing:[...new Set(missing)],
    message:'请明确'+[...new Set(missing)].map(k=>names[k] || '一处地标或原创主题').join('、')+'。',context:selected};
  if (!site && !phrase && privateData.test(theme)) return {ok:false,status:422,message:'请改用不含个人信息的设计主题。'};
  if (!customStory && previous.theme===theme && typeof previous.customStory==='string' && !/取消短注|不要短注|去掉故事|清空文案/.test(brief))
    customStory=previous.explicitStory??previous.customStory;
  const check=validateThemeRequest({theme,customStory,presetId:body.presetId || '',paletteId:selected.paletteId});
  if (!check.ok) return check;
  const spec = buildThemeSpec({theme,customStory});
  return {ok:true, spec, evidence, customStory, plan:{
    theme,presetId:spec.matched?spec.id:'',paletteId:selected.paletteId || spec.defaultPalette,
    productId:selected.productId || 'postcard',styleId:selected.styleId || 'woodcut_engraving',
  }};
}
