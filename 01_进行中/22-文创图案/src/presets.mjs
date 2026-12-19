export const AIGC_LABEL = 'AI 辅助生成矢量图案标识（SAIG-AIGC）';
export const AIGC_SHORT = 'SAIG-AIGC';
export const AIGC_REGULATION = '《人工智能生成合成内容标识办法》';

export const ALLOWED_SOURCE_TYPES = {
  original_procedural_vector: '选手原创程序矢量绘制',
  public_domain_survey: '公有领域历史测绘参考'
};

export const PALETTES = {
  vintage_red_brick: {
    id: 'vintage_red_brick',
    name: '复古红砖',
    subtitle: '巴公清水砖 · 宣纸鎏金',
    bg: '#FAF7F2',
    paper: '#F3ECE1',
    primary: '#9B3B2B',
    secondary: '#5E2820',
    accent: '#B58A4A',
    ink: '#2B2320',
    light: '#F2EAE0',
    muted: '#7B6A5E',
    sky: '#EDE4D6',
    foliage: '#586953'
  },
  jiangtan_cyan: {
    id: 'jiangtan_cyan',
    name: '江滩青绿',
    subtitle: '长江黛青 · 古典石青',
    bg: '#F6F8F6',
    paper: '#E9F0EC',
    primary: '#2A5C55',
    secondary: '#1D3E3A',
    accent: '#B58A4A',
    ink: '#1E2A29',
    light: '#EEF4F0',
    muted: '#5D736E',
    sky: '#E2ECE7',
    foliage: '#3C6E5F'
  },
  warm_gold_foil: {
    id: 'warm_gold_foil',
    name: '暖金箔',
    subtitle: '金笺鎏彩 · 朱砂印泥',
    bg: '#FBF8F1',
    paper: '#F4EBD7',
    primary: '#966B2B',
    secondary: '#5B3F1B',
    accent: '#9B3B2B',
    ink: '#2D2318',
    light: '#F8F2E4',
    muted: '#7E6B52',
    sky: '#EFE5CE',
    foliage: '#6B724E'
  }
};

// 只采用手册中的史实与地标特征，不嵌入原图或仿制题字。
function landmark(id, motif, shortName, name, englishTitle, location, builtYear, sealText,
                  defaultPalette, page, architecturalNote, postcardStory) {
  return { id, motif, shortName, name, englishTitle, location, builtYear, sealText,
    defaultPalette, architecturalNote, postcardStory,
    historicalSource: `《武汉旅游产品手册2026》PDF 第${page}页 · ${shortName}（史实参考，原创纹样非测绘图）` + (id==='bagong_house'?' · 武汉市政府《巴公房子复活记》':id==='xianan_fang'?' · 武汉市政府《历史街区的变迁与新生》':'') };
}

export const HERITAGE_PRESETS = {
  bagong_house: landmark('bagong_house','bagong','巴公房子','巴公房子红砖斜角','BA GONG HOUSE · 1910',
    '江岸区洞庭街78号附近','1910年','巴公红砖','vintage_red_brick',65,
    '俄式公寓的红砖双翼在街角收拢，以浅色檐带和圆顶强调转角。','巴诺夫兄弟于1901年开始兴建巴公房子，1910年建成。顺着两侧红砖墙望向街角，可以看见茶商留在老街的印记。'),
  jianghan_customs: landmark('jianghan_customs','jianghan','江汉关','江汉关百年钟楼','JIANGHAN CUSTOMS · 1924',
    '江岸区沿江大道129号','1924年','江汉钟声','jiangtan_cyan',19,
    '以钟面为中轴，保留钟楼、石质柱廊与水平檐口的层次。','江汉关大楼于1924年建成。沿江走到柱廊前，听见整点钟曲响起，便知道到了老汉口的江边。'),
  lihuangpi_archway: landmark('lihuangpi_archway','lihuangpi','黎黄陂路','黎黄陂路里份拱门','LIHUANGPI ROAD · 1900',
    '江岸区黎黄陂路','1900年修路','黎黄陂路','warm_gold_foil',76,
    '街区意象以砖墙、券拱、百叶窗与树影组合，门楼为装饰纹样。','黎黄陂路修建于1900年，街道两旁保留着多处近代建筑。穿过斑驳树影，慢慢读这座街头博物馆。'),
  xianan_fang: landmark('xianan_fang','xianan','咸安坊','咸安坊石库门里份','XIANAN FANG · HANKOU',
    '江岸区胜利街58号','1915年始建','咸安里份','vintage_red_brick',64,
    '两层砖木里份住宅，提取石库门框、双扇门与红砖墙。','咸安坊始建于1915年。二十余栋两层石库门住宅围出街巷，今天的展览与音乐会把人们带回里份。'),
  gude_temple: landmark('gude_temple','gude','古德寺','古德寺圆通宝殿','GUDE TEMPLE · HANKOU',
    '武汉市江岸区古德寺','近代寺院','古德清风','jiangtan_cyan',183,
    '圆通宝殿的塔群、尖券与圆窗形成层次，保留中轴及对称关系。','走近古德寺，先在荷花池畔远看大殿，再沿着回廊辨认尖券和花窗。不同建筑风格在光影中相遇。'),
  pinghe_factory: landmark('pinghe_factory','pinghe','平和打包厂','平和打包厂红砖旧址','PINGHE PACKING HOUSE · 1905',
    '江岸区青岛路10号','1905年','平和红砖','warm_gold_foil',66,
    '老棉花打包厂的弧形街角、横向格窗、红砖柱列与浅色基座。','平和打包厂始建于1905年。青岛路上的棉花打包厂见证汉口近代工业变迁，如今老厂房里有了艺术展厅。'),
  hankou_jiangtan: landmark('hankou_jiangtan','jiangtan','汉口江滩','汉口江滩荻花','HANKOU RIVERFRONT',
    '江岸区沿江大道汉口江滩','滨江景观','江滩荻影','jiangtan_cyan','48、61',
    '取江面、堤岸与荻花的横向层次，按自然景观表现。','从沿江大道走向汉口江滩，春天能看见樱花映着江水，秋天则有荻花随风起伏。'),
  baqi_site: landmark('baqi_site','baqi','八七会议会址','八七会议会址','AUGUST 7 · 1927',
    '江岸区鄱阳街139号','1920年建','江岸铭记','vintage_red_brick',91,
    '怡和新房的浅色壁柱、深色分格窗与门廊。保留门额位置，不仿题字。','1927年8月7日，八七会议在鄱阳街的怡和新房召开。1978年，会址恢复原貌并设立纪念馆。')
};

export const PATTERN_STYLES = [
  {
    id: 'woodcut_engraving',
    name: '线稿版画风',
    englishName: 'COPPERPLATE LINE',
    description: '细腻建筑立面线稿与砖瓦版画排线，庄重典雅，适合特种纸明信片与线描帆布袋。'
  },
  {
    id: 'flat_geometric',
    name: '扁平几何版',
    englishName: 'HERITAGE POSTER',
    description: '尊重历史立面比例的几何光影块面与层次构图，色彩鲜明，适合海报级明信片与套色印花。'
  },
  {
    id: 'emblem_pattern',
    name: '纹样印章风',
    englishName: 'SEAL & MEDALLION',
    description: '中心建筑徽章结合江岸传统回纹与砖雕边框，四方对称，最适合冰箱贴与帆布袋主纹。'
  }
];

export const PRODUCT_SPECS = {
  postcard: {
    id: 'postcard',
    name: '明信片',
    englishName: 'POSTCARD',
    trimWidthMm: 148,
    trimHeightMm: 100,
    bleedMm: 3,
    totalWidthMm: 154,
    totalHeightMm: 106,
    safeInsetMm: 5,
    cornerRadiusMm: 0,
    material: '350g 荷兰白卡 / 美术棉纸，CMYK 双面四色印刷',
    printNote: '成品 148×100mm，四边 3mm 出血（总画布 154×106mm），含背面邮票框与建筑故事短注',
    safeNote: '内缩 5mm 文字与印章安全区'
  },
  tote_bag: {
    id: 'tote_bag',
    name: '帆布袋',
    englishName: 'CANVAS TOTE BAG',
    trimWidthMm: 340,
    trimHeightMm: 380,
    bleedMm: 5,
    totalWidthMm: 350,
    totalHeightMm: 390,
    safeInsetMm: 5,
    seamInsetMm: 15,
    cornerRadiusMm: 0,
    material: '12安加密原色棉帆布，水性丝网 / 高清直喷印花',
    printNote: '印花主区 340×380mm，四边 5mm 出血（总画布 350×390mm），含 15mm 缝份安全线提示',
    safeNote: '安全印区内缩 5mm，缝份安全线内缩 15mm，避开袋口包边与侧缝车线'
  },
  fridge_magnet: {
    id: 'fridge_magnet',
    name: '冰箱贴',
    englishName: 'FRIDGE MAGNET',
    trimWidthMm: 60,
    trimHeightMm: 80,
    bleedMm: 3,
    totalWidthMm: 66,
    totalHeightMm: 86,
    safeInsetMm: 4,
    cornerRadiusMm: 4,
    magnetInsetMm: 4,
    material: '2mm 亚克力/锌合金烤漆面板 + 1.5mm 软磁背贴',
    printNote: '成品 60×80mm，四边 3mm 出血（总画布 66×86mm），含 R4mm 圆角裁切线与背磁提示',
    safeNote: 'R4mm 圆角模切线 + 52×72mm 背磁贴合提示区'
  }
};

export function resolvePalette(paletteId = 'vintage_red_brick', customColors = null) {
  const base = Object.hasOwn(PALETTES, paletteId) ? PALETTES[paletteId] : PALETTES.vintage_red_brick;
  if (!customColors || typeof customColors !== 'object') {
    return { ...base };
  }
  const hexRe = /^#[0-9a-fA-F]{6}$/;
  return {
    ...base,
    id: base.id,
    name: customColors.name ? String(customColors.name).slice(0, 24) : `${base.name}（自定）`,
    primary: hexRe.test(customColors.primary || '') ? customColors.primary : base.primary,
    accent: hexRe.test(customColors.accent || '') ? customColors.accent : base.accent,
    bg: hexRe.test(customColors.bg || '') ? customColors.bg : base.bg
  };
}

const aliases = {
  bagong_house: /巴公|巴宫房子|bagong(?:house|mansion)/i, jianghan_customs: /江汉关|江汉路钟楼|jianghan(?:guan|customs)/i,
  lihuangpi_archway: /黎黄陂|黎黃陂|lihuangpi/i, xianan_fang: /咸安坊|xianan(?:fang|lane)/i,
  gude_temple: /古德寺|圆通宝殿|gudetemple/i, pinghe_factory: /平和打包|平和厂|pinghepacking/i,
  hankou_jiangtan: /汉口江滩|江滩公园|江滩荻花/, baqi_site: /(?:八七|87|8[.·]7)会议|怡和新房/
};

export function matchLandmarks(text) {
  const key = String(text).normalize('NFKC').replace(/[\s\p{Cf}]/gu, '');
  return Object.values(HERITAGE_PRESETS).filter(p => aliases[p.id].test(key));
}

export function buildThemeSpec({ presetId = '', theme = '', customStory = '' }) {
  const name = theme.trim();
  const hits = matchLandmarks(name);
  const base = hits.length === 1 ? hits[0] :
    !name && Object.hasOwn(HERITAGE_PRESETS, presetId) ? HERITAGE_PRESETS[presetId] : null;
  const fallback = {
    id: 'custom_theme', shortName: '江岸意象', motif: 'abstract', englishTitle: 'JIANG AN · WUHAN',
    location: '自定主题', builtYear: '史实待核', sealText: '江岸印记',
    defaultPalette: 'jiangtan_cyan', historicalSource: '未唯一匹配地标，待提供史料',
    architecturalNote: '仅绘江水与窗棂纹样，不代入具体建筑。请复核地标和文案。',
    postcardStory: '江风穿过窗棂，水纹映着街巷。'
  };
  const spec = base || fallback;
  const custom = customStory.trim();
  return { ...spec, name: name || spec.name || '江岸意象', matched: !!base,
    customCopy: !!custom && custom !== spec.postcardStory,
    postcardStory: custom || spec.postcardStory };
}

export function inferMotifFromTheme(theme, presetId = '') {
  return buildThemeSpec({theme, presetId}).motif;
}
