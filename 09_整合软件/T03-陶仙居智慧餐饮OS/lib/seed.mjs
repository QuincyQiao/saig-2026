import { shopDate } from './compliance.mjs';
import { getItemAllergens } from './dietary-solver.mjs';
import { createReview } from './review-engine.mjs';
import { join } from './loyalty-engine.mjs';

// 来自单题 17 的示例菜单，统一编号供点单、语音和印刷使用。
const shop={"name":"陶仙居鱼籽炸酱面","short":"陶仙居","notice":"示例菜单与价格，店主后台可随时修改","tables":8};
const categories=[{"id":"noodle","name":"面·粉"},{"id":"wonton","name":"馄饨"},{"id":"side","name":"加码小菜"},{"id":"drink","name":"甜汤饮品"}];
const noteOptions=["免辣","微辣","少盐","面煮软一点","免葱蒜"];
const dishes=[
  {"id":"yuzi-zhajiang","name":"招牌鱼籽炸酱面","category":"noodle","priceCents":1800,"desc":"现炒鱼籽肉末酱，碱水面煮好拌开，咸鲜里带一点酱香","spice":0,"signature":true,"soup":false,"soft":false,"box":true,"art":"zhajiang","soldOut":false,"aliases":["鱼籽炸酱面","鱼籽面","炸酱面"],"allergens":["soy"]},
  {"id":"xia-yuzi","name":"鲜虾鱼籽拌面","category":"noodle","priceCents":2600,"desc":"整只鲜虾仁加鱼籽酱，拌面口感弹，虾仁现剥现炒","spice":0,"signature":true,"soup":false,"soft":false,"box":true,"art":"shrimp","soldOut":false,"aliases":["鲜虾拌面"],"allergens":["soy"]},
  {"id":"beef-soup","name":"原汤牛肉粉面","category":"noodle","priceCents":2200,"desc":"牛骨熬的清汤，配卤牛肉片，粉或面任选，汤是热的","spice":0,"signature":false,"soup":true,"soft":true,"box":true,"art":"beef","soldOut":false,"aliases":["牛肉面","红烧牛肉面","牛腩面"],"allergens":["cilantro"]},
  {"id":"hot-dry","name":"炸酱干拌热干面","category":"noodle","priceCents":1200,"desc":"芝麻酱加一勺鱼籽炸酱，配萝卜丁和葱花，默认微辣可免辣","spice":1,"signature":false,"soup":false,"soft":false,"box":true,"art":"reganmian","soldOut":false,"aliases":["热干面"],"allergens":["peanut","soy"]},
  {"id":"chili-yuzi","name":"红油鱼籽拌粉","category":"noodle","priceCents":2000,"desc":"鱼籽酱淋自炒红油，米粉吸汁，辣度中等","spice":2,"signature":false,"soup":false,"soft":false,"box":true,"art":"chili","soldOut":false,"aliases":["鱼籽拌粉"],"allergens":["soy"]},
  {"id":"tomato-egg","name":"番茄鸡蛋汤面","category":"noodle","priceCents":1600,"desc":"番茄炒出汁再下面，鸡蛋嫩，汤偏酸甜，可以煮软一点","spice":0,"signature":false,"soup":true,"soft":true,"box":true,"art":"tomato","soldOut":false,"aliases":["番茄面","鸡蛋面"],"allergens":[]},
  {"id":"wonton","name":"手工鲜肉馄饨","category":"wonton","priceCents":1500,"desc":"每天现包，一碗十二只，骨汤打底，皮薄好咬","spice":0,"signature":false,"soup":true,"soft":true,"box":true,"art":"wonton","soldOut":false,"aliases":["馄饨","抄手"],"allergens":["pork","scallion"]},
  {"id":"egg","name":"卤蛋","category":"side","priceCents":300,"desc":"卤汁里泡足一夜，蛋白入味","spice":0,"signature":false,"soup":false,"soft":true,"box":false,"art":"egg","soldOut":false,"aliases":["卤鸡蛋","茶叶蛋"],"allergens":["soy"]},
  {"id":"tofu","name":"卤兰花干","category":"side","priceCents":400,"desc":"豆干切成花刀，卤汁能钻进每道缝里","spice":0,"signature":false,"soup":false,"soft":true,"box":false,"art":"tofu","soldOut":false,"aliases":["卤豆干","豆干","秘卤豆干"],"allergens":["soy"]},
  {"id":"lotus","name":"卤藕片","category":"side","priceCents":600,"desc":"粉藕切厚片慢卤，咬下去会拉丝","spice":0,"signature":false,"soup":false,"soft":false,"box":false,"art":"lotus","soldOut":false,"aliases":["藕片"],"allergens":["soy"]},
  {"id":"cucumber","name":"拍黄瓜","category":"side","priceCents":600,"desc":"现拍现拌，蒜香醋香，带一点红油","spice":1,"signature":false,"soup":false,"soft":false,"box":false,"art":"cucumber","soldOut":false,"aliases":["黄瓜"],"allergens":["garlic"]},
  {"id":"rice-wine","name":"桂花糊米酒","category":"drink","priceCents":800,"desc":"糯米酒酿煮成糊，撒干桂花，温热微甜，含少量酒精","spice":0,"signature":false,"soup":true,"soft":true,"alcohol":true,"box":true,"art":"ricewine","soldOut":false,"aliases":["米酒","糊米酒","蛋酒"],"allergens":[]},
  {"id":"mungbean","name":"冰绿豆汤","category":"drink","priceCents":500,"desc":"绿豆煮开花加冰糖，冰镇或常温可选","spice":0,"signature":false,"soup":false,"soft":true,"box":true,"art":"mungbean","soldOut":false,"aliases":["绿豆汤"],"allergens":[]},
  {"id":"plum","name":"冰镇酸梅汤","priceCents":800,"category":"drink","desc":"乌梅与冰糖慢煮，冰镇后酸甜清爽","art":"plum","box":true,"aliases":["酸梅汤"],"allergens":[]},
  {"id":"doupi","name":"三鲜豆皮","priceCents":1200,"category":"side","desc":"糯米和肉丁铺上蛋皮，两面煎香","art":"doupi","aliases":["豆皮"],"allergens":["pork","egg"]},
  {"id":"box","name":"打包盒","category":"packaging","priceCents":100,"desc":"打包时每份面、粉、汤品、甜汤各用一个","spice":0,"signature":false,"soup":false,"soft":false,"box":false,"art":"box","soldOut":false,"system":true,"aliases":[],"allergens":[]},
];

// 单题 19 的合成标注集，仅保留评测所需字段，不把标签交给分类器。
export const reviewSamples=[
  ["negative",2,"面是不错,就是等了一小时坨成一团,筷子夹起来像一块面饼,拌都拌不开!",["招牌鱼籽炸酱面","五香卤蛋"]],
  ["negative",1,"真是太“贴心”了,炸酱袋破了洒得满袋子都是,连餐盒外头都帮我裹满酱,糊米酒也漏了一半,手都粘得没法拆!",["双倍鱼籽炸酱面","武汉糊米酒"]],
  ["negative",1,"鱼籽分量真“感人”,点的是双倍鱼籽炸酱面,翻遍整碗也就数得清那几粒,吃了个寂寞,而且加钱买的泡萝卜压根没放!",["双倍鱼籽炸酱面","爽口泡萝卜"]],
  ["negative",1,"少放了两个五香卤蛋也没给筷子,***门口放着就走,麻烦老板打我电话***处理一下!",["招牌鱼籽炸酱面","五香卤蛋"]],
  ["negative",2,"好评给骑手大哥,大雨天跑得挺辛苦,但这碗面我实在吃不下,又齁咸又坨,送到手都凉透了。",["招牌鱼籽炸酱面"]],
  ["negative",1,"下单备注写了三次不要香菜、多放油泼辣子,结果打开满碗都是香菜连一滴辣子都没有,完全不看备注,太敷衍了!",["招牌鱼籽炸酱面","油泼辣子"]],
  ["negative",1,"点的老武汉炸酱热干面,送错成了清汤鱼籽拌面,而且面条还有点夹生没煮熟,咬着硬邦邦的,第一次点就踩大雷。",["老武汉炸酱热干面","冰镇酸梅汤"]],
  ["negative",1,"今天的炸酱咸死人了,像打翻了盐罐子一样,喝了两大杯水都缓不过来,海带丝也有一股发酸的味道,不敢吃了。",["招牌鱼籽炸酱面","凉拌海带丝"]],
  ["negative",1,"在面碗底吃出一根长头发,瞬间没胃口了,直接整碗倒掉了,卫生能不能抓紧一点!",["招牌鱼籽炸酱面"]],
  ["negative",2,"谢谢老板帮我减肥,紫菜蛋花汤盒盖没扣紧全洒在袋子里,连带把面盒泡软压扁了,根本没法下口。",["招牌鱼籽炸酱面","紫菜蛋花汤"]],
  ["negative",1,"上次吃还觉得不错,今天这单缩水太严重了,面条不到半碗,炸酱也稀拉拉的,鱼籽还有点腥味重,非常失望,不会再点了。",["双倍鱼籽炸酱面"]],
  ["negative",1,"出餐也太慢了,卡单四十多分钟都没出餐,送到手里冰凉,面坨得一夹一整块,真后悔没换一家。",["招牌鱼籽炸酱面","武汉糊米酒"]],
  ["negative",2,"***的常客,联系手机***,这次居然把炸酱漏放了!光给我一碗白面条让我干嚼吗?",["招牌鱼籽炸酱面","五香卤蛋","爽口泡萝卜"]],
  ["negative",1,"这单体验真“惊喜”,丸子汤里面就一颗丸子还凉透了,面条也太油腻,吃两口腻得发慌,差评没商量。",["清汤鱼籽拌面","脆骨丸子汤"]],
  ["negative",1,"面条煮得太软烂了像糊糊一样,一点筋道都没有,酱又咸得发苦,实在不好吃,退钱吧。",["招牌鱼籽炸酱面"]],
  ["negative",2,"加购的冰镇酸梅汤没给,连筷子也没放一双,在公司对着一碗面干瞪眼,太影响午休心情了。",["招牌鱼籽炸酱面","冰镇酸梅汤"]],
  ["negative",1,"等了快一小时才到,热干面全结块拌不动,芝麻酱和炸酱都干在底下了,吃了一口就扔了。",["老武汉炸酱热干面"]],
  ["negative",2,"鱼籽炸酱吃起来有股腥味重,而且卤豆干忘了放,连基础的餐品核对都做不好,太失望了。",["双倍鱼籽炸酱面","卤豆干"]],
  ["neutral",3,"鱼籽炸酱香味还可以,就是整体略微偏咸一点,拌完后半碗口有点渴,建议酱料少放点盐。",["招牌鱼籽炸酱面"]],
  ["neutral",3,"味道挺不错的,泡萝卜也很爽脆,不过面条对我来说稍微有点软,下次备注要硬一点试试。",["招牌鱼籽炸酱面","爽口泡萝卜"]],
  ["neutral",3,"面挺好吃,分装也干净,就是冰镇酸梅汤送来已经不够冰了,变成常温,希望夏天和暖气房里多加点冰。",["清汤鱼籽拌面","冰镇酸梅汤"]],
  ["neutral",3,"总体中规中矩,不算惊艳但能吃饱,炸酱香味还行,就是男生吃的话分量稍微少了一点,不太够吃。",["招牌鱼籽炸酱面"]],
  ["neutral",3,"热干面味道可以,就是糊米酒偏甜了一点,而且午高峰送过来稍微慢了些,拿到手温温的不够烫。",["老武汉炸酱热干面","武汉糊米酒"]],
  ["neutral",3,"鱼籽咬起来脆脆的挺有意思,美中不足是辣度不够辣,爱吃辣的人觉得偏淡了些,建议单配一包辣油。",["招牌鱼籽炸酱面","油泼辣子"]],
  ["neutral",3,"卤蛋很入味,鱼籽炸酱也可以,但是原价买有点贵,没抢到优惠券的话性价比一般般。",["双倍鱼籽炸酱面","五香卤蛋"]],
  ["neutral",3,"面和酱分装挺好的没坨,味道还行吧,就是酱底稍微有点油,吃到碗底一层油,希望能稍微控一下油。",["招牌鱼籽炸酱面"]],
  ["neutral",3,"整体过得去,午饭等了半小时左右略慢,面条口感还行,海带丝稍微淡了一点,自己加了点醋刚好。",["招牌鱼籽炸酱面","凉拌海带丝"]],
  ["neutral",3,"清汤鱼籽拌面比较清淡,适合不想吃重口的时候,不过肉沫感觉少了一点,要是能多给点葱花和肉丁就更好了。",["清汤鱼籽拌面","紫菜蛋花汤"]],
  ["neutral",3,"***时餐盒边沿渗了一丁点油,面本身味道不错,就是稍微偏咸,建议换厚实一点的封口膜。",["招牌鱼籽炸酱面","爽口泡萝卜"]],
  ["neutral",3,"无功无过的一碗面,鱼籽口感不错,只是午高峰送来已经微温,拌酱的时候不太容易化开。",["招牌鱼籽炸酱面"]],
  ["neutral",3,"热干面还行,绿豆汤略微偏甜,整体味道中规中矩,当工作餐图个方便可以点。",["老武汉炸酱热干面","绿豆汤"]],
  ["neutral",3,"炸酱味道不错,就是煎蛋煎得稍微偏老了些,而且价格偏贵,有满减活动的时候再考虑回购。",["招牌鱼籽炸酱面","煎蛋"]],
  ["neutral",3,"鱼籽量确实比普通版多,但整体味道偏淡,不够鲜香,建议把肉酱再熬浓一点。",["双倍鱼籽炸酱面"]],
  ["neutral",3,"面条还行稍微软了点,丸子汤味道一般般,包装倒是挺严实没漏,整体给个三星吧。",["招牌鱼籽炸酱面","脆骨丸子汤"]],
  ["positive",5,"鱼籽给得大方,每口都能咬到咯吱咯吱爆珠的感觉!面酱分装得特别好,倒进去一拌根根分明一点都不坨,配泡萝卜太香了!",["双倍鱼籽炸酱面","爽口泡萝卜"]],
  ["positive",5,"出餐快送得也快,二十分钟就到手还热腾腾的!炸酱浓香不咸不淡刚好,再来一碗热乎的糊米酒,冬天午饭幸福感拉满。",["招牌鱼籽炸酱面","武汉糊米酒"]],
  ["positive",5,"老顾客无限回购了,每周办公室都要拼单两三次!五香卤蛋特别入味,面条筋道爽滑,鱼籽一点不腥,光盘行动!",["招牌鱼籽炸酱面","五香卤蛋"]],
  ["positive",5,"晚上九点多点单没想到还是热乎的,包装严实一点没洒,热干面裹满炸酱香迷糊了,酸梅汤解腻又爽口,强烈推荐!",["老武汉炸酱热干面","冰镇酸梅汤"]],
  ["positive",5,"备注了不要葱花多给点醋,老板真的认真看备注还手写了个小提示,太贴心了!面条劲道分量足,海带丝也爽脆好吃。",["招牌鱼籽炸酱面","凉拌海带丝"]],
  ["positive",5,"双倍鱼籽看着就过瘾,颗颗分明拌进面里巨好吃!脆骨丸子汤鲜香不油腻,汤面分离包装很讲究,五星好评!",["双倍鱼籽炸酱面","脆骨丸子汤"]],
  ["positive",5,"一直担心外卖拌面会坨,结果他家面条加了点底油分装,倒上炸酱轻轻松松就拌开了,口感和堂食差不多,非常满意!",["招牌鱼籽炸酱面"]],
  ["positive",5,"宝藏小店!炸酱肉丁很实在,鱼籽量很足,泡萝卜酸甜脆口特别解腻,一份吃得饱饱的,实惠又划算,下次还点!",["招牌鱼籽炸酱面","爽口泡萝卜","五香卤蛋"]],
  ["positive",5,"感冒刚想吃点不辣的,清汤鱼籽拌面鲜而不腻,面条软硬适中,热腾腾的紫菜蛋花汤喝下去浑身暖心,靠谱!",["清汤鱼籽拌面","紫菜蛋花汤"]],
  ["positive",5,"油泼辣子香而不呛,拌在鱼籽炸酱面里直接起飞,面条根根分明一点没坨,分量足男生一碗管饱,爆赞!",["招牌鱼籽炸酱面","油泼辣子"]],
  ["positive",5,"在汉口住了这么多年,这家的炸酱热干面确实地道够味,糊米酒桂花香很浓,出餐神速准时送到,满分!",["老武汉炸酱热干面","武汉糊米酒"]],
  ["positive",5,"给家里老人小孩一起点的,大家都说好吃!卤豆干咬开有汤汁很入味,炸酱不油不腻,干净卫生放心吃。",["招牌鱼籽炸酱面","卤豆干"]],
  ["positive",5,"第一次尝试鱼籽配炸酱,没想到这么惊艳!咸香里带着鱼籽的鲜脆,完全没有腥味,冰镇酸梅汤配着喝太爽了!",["双倍鱼籽炸酱面","冰镇酸梅汤"]],
  ["positive",5,"午高峰十几分钟就出餐送到了,煎蛋边沿焦脆蛋黄刚好,拌在面里香得不行,还会点!",["招牌鱼籽炸酱面","煎蛋"]],
  ["positive",5,"加班回到家来一碗热腾腾的鱼籽炸酱面太治愈了,面条筋道酱香浓郁,包装严实餐具纸巾齐全,很赞!",["招牌鱼籽炸酱面","武汉糊米酒"]],
  ["positive",5,"芝麻酱香混合肉酱香,一口下去满嘴留香,送的泡萝卜脆生生的特别开胃,已经安利给同事了!",["老武汉炸酱热干面","爽口泡萝卜"]],
  ["positive",5,"点了好多次从来没翻车过,品控稳定,份量足味道正,绿豆汤煮得起沙好喝,街坊实惠小馆值得五星!",["招牌鱼籽炸酱面","五香卤蛋","绿豆汤"]],
  ["positive",5,"鱼籽铺了厚厚一层,看着就超有食欲,面条爽滑弹牙,吃完连碗底的肉酱都用勺子挖干净了,太爱吃啦!",["双倍鱼籽炸酱面"]],
  ["positive",5,"外卖包装很用心,面和酱分开装一点没洒,倒进去拌匀还热乎着,海带丝酸辣爽口,性价比高!",["招牌鱼籽炸酱面","凉拌海带丝"]],
  ["positive",5,"跑完步回来点一碗,出餐快送得准时,面条不软不硬筋道好吃,炸酱香浓不咸,非常满意!",["招牌鱼籽炸酱面","五香卤蛋"]],
  ["positive",5,"不爱吃辣的闭眼冲清汤鱼籽拌面,鲜味很足鱼籽脆脆的,脆骨丸子汤也很鲜,吃完舒服又管饱,推荐!",["清汤鱼籽拌面","脆骨丸子汤"]],
  ["positive",5,"从小吃到大的味道风格,炸酱炒得特别香,鱼籽量足,泡萝卜爽口,送得又快又热乎,每次点都很靠谱!",["招牌鱼籽炸酱面","爽口泡萝卜","武汉糊米酒"]],
  ["negative",2,"汤洒了半袋,面也坨了,海带丝倒是挺爽口,可惜卤蛋压根没放,加我*** 给个说法。",["招牌鱼籽炸酱面","凉拌海带丝"]],
  ["negative",1,"厉害了,双倍鱼籽我数了三遍一共七粒,建议改名叫鱼籽传说面。",["双倍鱼籽炸酱面"]],
  ["negative",2,"夜宵点的,糊米酒没给,打电话也没人接,热干面送到已经凉了,体验很差。",["老武汉炸酱热干面","武汉糊米酒"]],
  ["neutral",3,"还行吧,没有朋友说的那么惊艳,面条偏软了一点,鱼籽倒是挺脆。",["招牌鱼籽炸酱面"]],
  ["neutral",4,"给孩子点的清汤拌面口味清淡挺合适,就是送得有点慢,等了半小时,汤到手温温的。",["清汤鱼籽拌面","紫菜蛋花汤"]],
  ["neutral",3,"口味可以,价格有点贵,卤豆干分量少了点,有满减再来。",["招牌鱼籽炸酱面","卤豆干"]],
  ["positive",5,"好吃,量足,下次还来。",["招牌鱼籽炸酱面"]],
  ["positive",5,"备注少辣多醋真的照做了,面条筋道,泡萝卜很下饭,细节到位。",["招牌鱼籽炸酱面","爽口泡萝卜"]],
];

function history(menu) {
  const ledger=[];
  const typical=[38,9,14,26,10,8,11,29,9,7,5,13,10,15,9];
  for (let day=1; day<=30; day++) {
    const date=shopDate(-day), factor=[0,6].includes(new Date(date).getUTCDay())?1.16:1;
    const items=typical.map((avg,i)=>({itemId:menu[i].id,qty:Math.round(avg*factor*(1+0.15*Math.sin(i+day*0.8)))}));
    const boxQty=Math.round(items.slice(0,7).reduce((n,x)=>n+x.qty,0)*0.23);
    const amountCents=items.reduce((n,x,i)=>n+x.qty*menu[i].priceCents,boxQty*100);
    const cost=Math.round(amountCents*(0.37+(day%4)*0.03));
    ledger.push({id:'S'+day,source:'history',date,type:'revenue',itemName:'模拟营业汇总',items,boxQty,amountCents,amount:amountCents/100},
      {id:'P'+day,source:'history',date,type:'expense',itemName:'模拟采购汇总',amountCents:cost,amount:cost/100});
  }
  return ledger;
}
export function createSeed() {
  const menu=dishes.map(d=>({spice:0,box:false,soldOut:false,...d,allergens:getItemAllergens(d)}));
  const state={revision:0,shop,categories,noteOptions,menu,orders:[],ledger:history(menu),
    weather:'sunny',isWeekend:null,overrides:{},members:[],campaigns:[],auditLogs:[],posterCopy:{},reviews:[]};
  state.reviews=reviewSamples.map(([,rating,content,dishesOrdered],i)=>({
    ...createReview({content,rating,dishesOrdered,author:'食客'},state),id:'REV-'+String(i+1).padStart(3,'0'),
    createdAt:new Date(Date.now()-i*1800000).toISOString(),simulated:true
  }));
  const month=Number(shopDate().slice(5,7));
  for (let i=0;i<30;i++) {
    const m=join(state,{nickname:['青竹','圆圆','江风','阿橙','米粒','小满'][i%6]+(i+1),
      favoriteDish:menu[i%9].name,consent:i%6!==1,consentChannel:i%2?'sms':'wechat',
      birthdayMonth:i%5===2?month:month%12+1});
    for (const c of m.coupons) c.memberId='M'+(1001+i);
    const visits=[9,1,4,5,3][i%5];
    const joinedAt=new Date(Date.now()-(90+i)*86400000).toISOString();
    Object.assign(m,{id:'M'+(1001+i),simulated:true,visitCount:visits,points:i===0?92:20+2*i,
      totalSpentCents:visits*2100,joinedAt,consentAt:m.consent?joinedAt:null,
      lastVisitAt:new Date(Date.now()-(i%5===3?42:i%12)*86400000).toISOString()});
  }
  state.members.reverse();
  return state;
}
