// Product menu, procurement catalog, and recipe BOM for 陶仙居鱼籽炸酱面

export const MENU_ITEMS = [
  {
    id: 'yuzi_zhajiangmian',
    name: '鱼籽炸酱面',
    category: '招牌面点',
    unit: '碗',
    price: 22,
    aliases: ['鱼籽炸酱面', '招牌鱼籽炸酱面', '鱼子炸酱面', '鱼籽面', '招牌炸酱面', '炸酱面']
  },
  {
    id: 'reganmian',
    name: '热干面',
    category: '传统面点',
    unit: '碗',
    price: 10,
    aliases: ['热干面', '武汉热干面', '招牌热干面', '全料热干面', '老味热干面']
  },
  {
    id: 'niuroumian',
    name: '红烧牛肉面',
    category: '汤面系列',
    unit: '碗',
    price: 24,
    aliases: ['红烧牛肉面', '牛肉面', '卤牛肉面', '牛腩面']
  },
  {
    id: 'sanxian_doupi',
    name: '三鲜豆皮',
    category: '特色小吃',
    unit: '份',
    price: 12,
    aliases: ['三鲜豆皮', '豆皮']
  },
  {
    id: 'suanmeitang',
    name: '冰镇酸梅汤',
    category: '饮品配餐',
    unit: '杯',
    price: 8,
    aliases: ['冰镇酸梅汤', '酸梅汤', '桂花酸梅汤', '乌梅汁']
  },
  {
    id: 'mijiu',
    name: '蛋酒',
    category: '饮品配餐',
    unit: '碗',
    price: 6,
    aliases: ['蛋酒', '糊米酒', '米酒', '甜酒']
  },
  {
    id: 'ludan',
    name: '卤蛋',
    category: '加料小菜',
    unit: '个',
    price: 3,
    aliases: ['卤蛋', '茶叶蛋', '虎皮蛋', '卤鸡蛋']
  },
  {
    id: 'dougan',
    name: '秘卤豆干',
    category: '加料小菜',
    unit: '份',
    price: 5,
    aliases: ['秘卤豆干', '卤豆干', '香干', '豆干']
  }
];

export const INGREDIENTS = [
  {
    id: 'fresh_noodles',
    name: '手工碱面/鲜面条',
    prepLabel: '鲜面条（手工碱面）',
    category: '主料采购',
    unit: '份',
    purchaseUnit: '斤',
    portionsPerPurchaseUnit: 3, // 1斤鲜面条约出3碗
    refUnitPrice: 4.5, // 元/斤
    defaultPrepUnit: '份',
    aliases: ['手工碱面', '碱面', '鲜面条', '鲜碱面', '面条', '生面', '水面']
  },
  {
    id: 'fish_roe_sauce',
    name: '鱼籽酱料',
    prepLabel: '鱼籽酱料',
    category: '核心浇头',
    unit: '份',
    purchaseUnit: '盒',
    portionsPerPurchaseUnit: 20,
    refUnitPrice: 78,
    defaultPrepUnit: '份',
    aliases: ['鱼籽酱', '鱼子酱', '鱼籽原料', '鱼籽', '鱼子', '鱼籽酱料', '秘制鱼籽酱']
  },
  {
    id: 'pork_belly',
    name: '五花肉/肉臊原料',
    prepLabel: '五花肉（炸酱肉臊）',
    category: '肉禽采购',
    unit: '斤',
    purchaseUnit: '斤',
    portionsPerPurchaseUnit: 1,
    refUnitPrice: 16,
    defaultPrepUnit: '斤',
    aliases: ['五花肉', '猪肉', '肉馅', '前腿肉', '肉末', '肉臊', '五花肉丁']
  },
  {
    id: 'beef_brisket',
    name: '牛腩/卤牛肉',
    prepLabel: '牛腩原料',
    category: '肉禽采购',
    unit: '斤',
    purchaseUnit: '斤',
    portionsPerPurchaseUnit: 1,
    refUnitPrice: 38,
    defaultPrepUnit: '斤',
    aliases: ['牛腩', '牛肉', '鲜牛肉', '牛腱子']
  },
  {
    id: 'sesame_paste',
    name: '纯芝麻酱',
    prepLabel: '芝麻酱',
    category: '调味干货',
    unit: '斤',
    purchaseUnit: '桶',
    portionsPerPurchaseUnit: 10,
    refUnitPrice: 120,
    defaultPrepUnit: '斤',
    aliases: ['芝麻酱', '麻酱', '纯芝麻酱', '黑芝麻酱']
  },
  {
    id: 'plum_concentrate',
    name: '酸梅汤原浆',
    prepLabel: '酸梅汤原浆',
    category: '饮品原料',
    unit: '杯份',
    purchaseUnit: '壶',
    portionsPerPurchaseUnit: 15,
    refUnitPrice: 28,
    defaultPrepUnit: '杯份',
    aliases: ['酸梅汤原浆', '乌梅原浆', '酸梅原浆', '酸梅原料', '乌梅干', '酸梅粉']
  },
  {
    id: 'scallion_veg',
    name: '小葱香菜配菜',
    prepLabel: '小葱/黄瓜/萝卜丁',
    category: '生鲜蔬菜',
    unit: '斤',
    purchaseUnit: '斤',
    portionsPerPurchaseUnit: 1,
    refUnitPrice: 4,
    defaultPrepUnit: '斤',
    aliases: ['小葱', '香葱', '香菜', '黄瓜', '青菜', '萝卜丁', '酸豆角', '葱蒜', '配菜', '葱姜蒜', '蔬菜']
  },
  {
    id: 'eggs_tofu',
    name: '鸡蛋与豆制品',
    prepLabel: '鸡蛋/豆干',
    category: '生鲜蛋豆',
    unit: '斤',
    purchaseUnit: '板',
    portionsPerPurchaseUnit: 1,
    refUnitPrice: 22,
    defaultPrepUnit: '个',
    aliases: ['鸡蛋', '土鸡蛋', '豆干', '豆腐皮', '豆皮原料', '糯米']
  },
  {
    id: 'seasoning_oil',
    name: '食用油与酱料',
    prepLabel: '黄豆酱/甜面酱/菜籽油',
    category: '调味干货',
    unit: '桶',
    purchaseUnit: '桶',
    portionsPerPurchaseUnit: 1,
    refUnitPrice: 65,
    defaultPrepUnit: '斤',
    aliases: ['甜面酱', '黄豆酱', '豆瓣酱', '生抽', '老抽', '酱油', '陈醋', '食用油', '菜籽油', '色拉油', '辣椒油', '调料', '香料']
  },
  {
    id: 'takeaway_boxes',
    name: '外卖打包盒与餐具',
    prepLabel: '外卖打包盒（汤面分离）',
    category: '包装耗材',
    unit: '套',
    purchaseUnit: '箱',
    portionsPerPurchaseUnit: 100,
    refUnitPrice: 85,
    defaultPrepUnit: '套',
    aliases: ['打包盒', '外卖打包盒', '餐盒', '外卖盒', '打包袋', '一次性筷子', '一次性餐具', '纸杯', '杯子']
  },
  {
    id: 'utilities_misc',
    name: '水电燃气与杂费',
    prepLabel: '水电燃气',
    category: '门店杂费',
    unit: '项',
    purchaseUnit: '项',
    portionsPerPurchaseUnit: 1,
    refUnitPrice: 100,
    defaultPrepUnit: '项',
    aliases: ['煤气', '天然气', '液化气', '燃气费', '电费', '水费', '水电费', '洗洁精', '纸巾', '抽纸', '垃圾袋']
  }
];

// BOM: how much of each prep ingredient is consumed per 1 unit of dish sold
export const RECIPE_BOM = {
  yuzi_zhajiangmian: {
    fresh_noodles: 1.0, // 1 份鲜面条
    fish_roe_sauce: 1.0, // 1 份鱼籽酱
    pork_belly: 0.16, // 0.16 斤五花肉做炸酱肉臊
    scallion_veg: 0.08 // 0.08 斤黄瓜丝/小葱
  },
  reganmian: {
    fresh_noodles: 1.0,
    sesame_paste: 0.09, // 0.09 斤芝麻酱
    scallion_veg: 0.07 // 酸豆角/萝卜丁/小葱
  },
  niuroumian: {
    fresh_noodles: 1.0,
    beef_brisket: 0.22, // 0.22 斤牛腩
    scallion_veg: 0.06
  },
  sanxian_doupi: {
    pork_belly: 0.08,
    eggs_tofu: 0.5,
    scallion_veg: 0.04
  },
  suanmeitang: {
    plum_concentrate: 1.0 // 1 杯份原浆
  },
  mijiu: {
    eggs_tofu: 0.5
  },
  ludan: {
    eggs_tofu: 1.0
  },
  dougan: {
    eggs_tofu: 0.5
  }
};

export const MENU_BY_ID = Object.fromEntries(MENU_ITEMS.map((item) => [item.id, item]));
export const INGREDIENT_BY_ID = Object.fromEntries(INGREDIENTS.map((item) => [item.id, item]));

export const WEATHER_SCENARIOS = {
  sunny_warm: {
    id: 'sunny_warm',
    label: '晴暖微风',
    tempRange: '16°C ~ 24°C',
    summary: '天气晴朗舒适，街面客流平稳偏旺，冷饮酸梅汤点单走高',
    dineInFactor: 1.04,
    takeawayFactor: 0.96,
    dishFactors: {
      yuzi_zhajiangmian: 1.02,
      reganmian: 1.0,
      niuroumian: 0.95,
      sanxian_doupi: 1.03,
      suanmeitang: 1.28,
      mijiu: 0.95,
      ludan: 1.0,
      dougan: 1.02
    }
  },
  cloudy_cool: {
    id: 'cloudy_cool',
    label: '降温转阴',
    tempRange: '5°C ~ 11°C',
    summary: '明显降温偏冷，热汤牛肉面与热干面需求升温，冰饮明显回落',
    dineInFactor: 1.02,
    takeawayFactor: 1.12,
    dishFactors: {
      yuzi_zhajiangmian: 1.08,
      reganmian: 1.12,
      niuroumian: 1.24,
      sanxian_doupi: 1.06,
      suanmeitang: 0.68,
      mijiu: 1.26,
      ludan: 1.08,
      dougan: 1.04
    }
  },
  rainy: {
    id: 'rainy',
    label: '阴转小雨',
    tempRange: '8°C ~ 13°C',
    summary: '降雨导致部分步行客转线上，外卖单量预计上行约 20%~24%，堂食略缓但面食刚需稳健',
    dineInFactor: 0.92,
    takeawayFactor: 1.24,
    dishFactors: {
      yuzi_zhajiangmian: 1.05,
      reganmian: 1.04,
      niuroumian: 1.18,
      sanxian_doupi: 0.98,
      suanmeitang: 0.72,
      mijiu: 1.18,
      ludan: 1.05,
      dougan: 1.0
    }
  },
  hot_sunny: {
    id: 'hot_sunny',
    label: '闷热晴天',
    tempRange: '24°C ~ 32°C',
    summary: '气温偏高，拌面类与冰镇酸梅汤点单大增，热汤面适当控量防剩',
    dineInFactor: 0.98,
    takeawayFactor: 1.08,
    dishFactors: {
      yuzi_zhajiangmian: 1.10,
      reganmian: 0.96,
      niuroumian: 0.78,
      sanxian_doupi: 0.95,
      suanmeitang: 1.48,
      mijiu: 0.72,
      ludan: 0.96,
      dougan: 1.06
    }
  }
};
