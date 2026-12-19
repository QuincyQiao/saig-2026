/**
 * 扩展验证集：40 条与预置评价库措辞不同、单独编写的虚构外卖评价（仅用于分类准确率自测，不入库、不展示为真实评价）。
 * 覆盖短评、长评、方言口语、反讽、多议题混合、先抑后扬、星级与文本矛盾等情形。
 * 声明：全部为虚构测试文本，不含任何真实顾客信息。
 */

export const VALIDATION_SET = [
  // ---------- 好评 14 ----------
  { text: '好吃，下次还来', rating: 5, label: 'positive' },
  { text: '鱼籽脆脆的，酱香浓郁，满分', rating: null, label: 'positive' },
  { text: '第三次点了，味道一直很稳，老板人也好，推荐给同事了', rating: 5, label: 'positive' },
  { text: '雨天骑手送得很快，面还是热乎的，包装严实一点没洒，好评！', rating: 5, label: 'positive' },
  { text: '本来担心外卖面会坨，结果拌开根根分明，口感跟店里差不多，满意', rating: null, label: 'positive' },
  { text: '泡萝卜太下饭了，配鱼籽炸酱面绝了，量也足', rating: 5, label: 'positive' },
  { text: '清汤拌面很清爽，适合中午不想吃太油的时候，很满意', rating: 5, label: 'positive' },
  { text: '糊米酒甜度刚好，炸酱面香得不行，又是光盘的一天', rating: null, label: 'positive' },
  { text: '一开始觉得价格不便宜，吃完觉得值，鱼籽给得很大方', rating: 5, label: 'positive' },
  { text: '作为武汉伢觉得炸酱热干面很地道，芝麻酱和肉酱都香，会回购', rating: 5, label: 'positive' },
  { text: '公司楼下点的，十五分钟就到了，卤蛋入味，面条筋道，靠谱', rating: null, label: 'positive' },
  { text: '给孩子点的不辣版本，小朋友吃得干干净净，谢谢老板', rating: 5, label: 'positive' },
  { text: '没想到外卖也能这么好吃，鱼籽一口一个爆，强烈推荐', rating: 5, label: 'positive' },
  { text: '备注少辣真的照做了，味道刚好，细节到位', rating: 5, label: 'positive' },

  // ---------- 中评 12 ----------
  { text: '还行吧，没有想象中惊艳', rating: 3, label: 'neutral' },
  { text: '面不错，就是酱有点偏咸，下次备注少盐', rating: 4, label: 'neutral' },
  { text: '味道可以，但是分量对男生来说稍微少了点', rating: 3, label: 'neutral' },
  { text: '整体中规中矩，鱼籽挺脆，面条偏软了一点', rating: 3, label: 'neutral' },
  { text: '口味还可以，价格有点贵，等有满减再点', rating: 3, label: 'neutral' },
  { text: '送得有点慢，等了半小时，不过面没坨，味道还行', rating: 3, label: 'neutral' },
  { text: '炸酱香，可惜酸梅汤送来不够冰了', rating: 4, label: 'neutral' },
  { text: '一般般，不难吃也说不上多好吃', rating: 3, label: 'neutral' },
  { text: '鱼籽比想象中少一点，炸酱味道倒是挺正的', rating: 3, label: 'neutral' },
  { text: '面条口感不错，汤底略淡，建议再加点料', rating: 4, label: 'neutral' },
  { text: '午高峰送来温温的，拌起来有点费劲，味道本身可以', rating: 3, label: 'neutral' },
  { text: '海带丝偏辣了一点，其他都挺好，凑合吃', rating: 3, label: 'neutral' },

  // ---------- 差评 14（含 5 条反讽） ----------
  { text: '太难吃了，酱又咸又腥，吃两口就扔了', rating: 1, label: 'negative' },
  { text: '一个半小时才送到，面全坨了，退款', rating: 1, label: 'negative' },
  { text: '汤洒了一袋子，面盒都泡软了，怎么打包的', rating: 1, label: 'negative' },
  { text: '点了两份卤蛋一个都没有，打电话也没人接', rating: 1, label: 'negative' },
  { text: '面里吃出一块塑料片，太恶心了', rating: 1, label: 'negative' },
  { text: '明明备注不要葱，结果满满一层葱花，看备注很难吗', rating: 2, label: 'negative' },
  { text: '面是夹生的，硬得咬不动，不会再点了', rating: 1, label: 'negative' },
  { text: '吃完肚子疼了一下午，食材是不是不新鲜', rating: 1, label: 'negative' },
  { text: '送来全凉透了，炸酱都凝成块了，体验很差', rating: 2, label: 'negative' },
  // 反讽
  { text: '鱼籽真“大方”，一共五粒，我数了三遍', rating: 2, label: 'negative' },
  { text: '谢谢老板让我体验了一把等外卖等到下午茶的快乐，面已经坨成面饼了', rating: 1, label: 'negative' },
  { text: '五星给骑手，面太咸了实在吃不下', rating: 5, label: 'negative' },
  { text: '厉害了，一碗面能做到又凉又坨又咸，也是一种本事', rating: 2, label: 'negative' },
  { text: '建议改名叫白面馆，炸酱压根没放', rating: 1, label: 'negative' }
];
