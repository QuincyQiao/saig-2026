const HERITAGE_DISRESPECT_PATTERNS = [
  { term: '恶搞', re: /恶搞|搞笑|戏说|恶趣味|涂鸦|篡改|扭曲|变形|拉伸|歪斜|夸张改造|乱改|拆掉|加盖|炸掉|恶作剧|颠倒|倒置|丑化|歪楼|parody|distort|鬼畜|戏谑|嘲讽|讽刺|滑稽化/i },
  { term: '丑化', re: /丑化|歪曲|污损|诋毁|侮辱|恶俗|低俗/i },
  { term: '破坏/拆毁', re: /爆破|炸毁|拆毁|坍塌|废墟化|烧毁|砸毁|摧毁/i },
  { term: '违背史实篡改', re: /篡改历史|伪造历史|历史篡改|违背史实|魔改|胡乱拼接|涂鸦恶搞|改成|改造为|改造成立|篡建|加装|变成|戏仿|歪掉|倒塌|塌陷|恶意改建|污蔑|歪扭|破坏原貌|篡换|拆除|炸毁|搞怪|滑稽|拉长|压扁/i },
  { term: '惊悚低俗化', re: /丧尸|僵尸|鬼屋|恐怖化|血腥|骷髅|地狱|色情|暴力/i }
];

const UNAUTHORIZED_SOURCE_PATTERNS = [
  {term:'外链素材', re: /(?:https?|ftp|data|file|javascript|blob):|\/\/|www\.|外链|网图|网络图片|外部素材|盗版|网络下载|图片链接|[a-z0-9-]+\.(?:com|org|net|cn|io|cc|xyz|top|co|site|ai|me|link|ru|tv|jpg|webp|png|svg)(?![a-z])/i},
  {term:'商标或第三方品牌', re:/品牌|商标|标识牌仿制|logo|联名|名牌|商用图库|未经授权|商用标志|代言|第三方|未授权|侵权|盗用|照搬|抄袭|brand|trademark/i},
  {term:'品牌名称', re:/李宁|安踏|爱马仕|劳力士|雀巢|海底捞|阿迪|宝马|奔驰|特斯拉|耐克|星巴克|麦当劳|肯德基|可口可[乐樂]|百事可乐|苹果公司|华为|小米|腾讯|喜茶|瑞幸|茅台|香奈[儿尔]|古驰|路易威登/i},
  {term:'品牌名称', re:/LV(?![a-z])|prada|hermes|louisvuitton|tencent|huawei|xiaomi|tesla|bmw|nike|adidas|starbucks|coca.?cola|pepsi|gucci|disney|chanel|apple|mcdonald|kfc|supreme|puma/i},
  { term: '明星/他人肖像', re: /明星|肖像|艺人|人脸|名人|真人|人像|头像|写真|周杰伦|刘德华|肖战|王一博|迪丽热巴|celebrity|portrait|名人肖像|网红头像|他人肖像|贴明星脸|换脸|肖像照/i },
  {
    term: '第三方商用图库',
    re: /视觉中国|getty|shutterstock|istock|adobe\s*stock|摄图网|千图网|包图网|花瓣网|站酷海洛|未授权图库|盗图|爬虫抓取/i
  },
  { term: '第三方受版权保护IP', re: /星球大战|皮卡丘|蜘蛛侠|库洛米|哆啦A梦|HelloKitty|迪士尼|米老鼠|漫威|宝可梦|哈利波特|三丽鸥|奥特曼/i }
];


export function designRisks(body) {
  let raw=JSON.stringify(body).normalize('NFKC');
  try {raw+=decodeURIComponent(raw);} catch {}
  const s=raw.replace(/[\s\p{Cf}._·-]/gu,'');
  const risks=[...HERITAGE_DISRESPECT_PATTERNS,...UNAUTHORIZED_SOURCE_PATTERNS].filter(r=>r.re.test(s)).map(r=>r.term);
  if (/改[为成]|改动原貌|改变原貌|重写历史|拆掉|加建|篡改|replacefacade/i.test(s)) risks.push('历史原貌');
  if (body.aiLabel===false||body.hideAiLabel||body.disableAigcMark||/remove|strip|erase|(?:移除|擦除|消除|不要|去掉|删除|去除|隐藏|取消|抹去|不加).{0,10}(?:角标|AI|水印|标识)/i.test(s)) risks.push('强制标识');
  return [...new Set(risks)];
}
