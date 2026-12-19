import {storeClaims,inStock,validHours} from './store-facts.mjs';
import {createHash} from 'node:crypto';
import {audit, requireThat, lookup, oneOf, str, strings} from './compliance.mjs';

const themes={
  paper_vermilion:['#fbefd5','#38271f','#ac321d','#d79742'],
  ink_gold:['#162e2b','#fff2d7','#efbb63','#cd6945'],
  warm_brass:['#efb852','#3b211b','#892b1c','#ffdc92']
};
const layouts=[
  ['poster-a2-1','A2','一碗江城味','鱼籽入酱，趁热拌开','yuzi-zhajiang','paper_vermilion'],
  ['poster-a2-2','A2','烟火正当时','鲜虾与鱼籽，相逢在碗里','xia-yuzi','ink_gold'],
  ['menu-a3','A3','陶仙居菜单','面点 · 小菜 · 饮品','yuzi-zhajiang','paper_vermilion'],
  ['xhs-1','3:4','过早，拌一碗','武汉街头的一碗鱼籽炸酱面','yuzi-zhajiang','warm_brass'],
  ['xhs-2','3:4','虾仁遇见鱼籽','先尝鲜虾，再拌开酱汁','xia-yuzi','paper_vermilion'],
  ['xhs-3','3:4','红油拌粉记','米粉裹上红油，入口有辣意','chili-yuzi','ink_gold'],
  ['xhs-4','3:4','慢喝一口汤','牛肉切片，配一碗热汤','beef-soup','warm_brass'],
  ['xhs-5','3:4','芝麻酱的香气','萝卜丁添脆，热干面趁热拌','hot-dry','ink_gold'],
  ['xhs-6','3:4','一碗酸甜','番茄入汤，配上嫩鸡蛋','tomato-egg','paper_vermilion']
].map(([id,format,headline,subline,highlightDishId,themeKey])=>({id,format,headline,subline,highlightDishId,themeKey}));
const badge='AI 辅助生成';
const money = d=>'¥'+(d.priceCents/100).toFixed(2);
export function checkCopy(menu,b,shop={}) {
  const ids=strings(b.dishIds??(b.highlightDishId?[b.highlightDishId]:[menu[0].id]));
  const dishes=[...new Set(ids.length?ids:[menu[0].id])].map(id=>lookup(menu,id));
  requireThat(!dishes.some(d=>d.system),'请选择菜单菜品');
  const original={headline:str(b.headline,80,true),subline:str(b.subline,160,true),body:str(b.body??b.tagline,1500,true)};
  const check=text=>[...audit(text),...storeClaims(text,menu,shop,dishes).hits];
  const joined=Object.values(original).join('\n');
  const hits=check(joined);
  for(const d of dishes)if(!inStock(d)&&!hits.some(h=>h.category==='stock'&&h.word===d.name))
    hits.push({category:'stock',word:d.name,label:'主推菜已售罄，请先换菜'});
  const dish=dishes[0];
  const facts={headline:dish.name,subline:(shop.short||shop.name||'陶仙居')+' · 今日菜单',
    body:dishes.map(d=>d.name+' '+money(d)+'，'+d.desc).join('\n')};
  const cleanSuggestion={...original};
  for(const [k,text] of Object.entries(original)){
    if(!text&&k!=='headline')continue;
    if(!text||check(text).length)cleanSuggestion[k]=facts[k];
  }
  // 跨字段拼接也要重验。改写仅返回候选，不改已保存物料。
  if(check(Object.values(cleanSuggestion).join('\n')).length)Object.assign(cleanSuggestion,facts);
  return {ok:true,passed:!hits.length,compliant:!hits.length,hits,violations:hits,original,cleanSuggestion,
    dishIds:dishes.map(d=>d.id),priceLabel:dish.name+' '+money(dish),facts,available:dishes.every(inStock),
    hours:validHours(shop.hours)?shop.hours:null};
}
export function setHours(state,value){
  const hours=str(value,11,true);
  requireThat(!hours||validHours(hours),'营业时间请按 08:00-20:00 的格式填写。');
  state.shop={...state.shop,hours};
  return {shop:state.shop};
}
export function copyWork(result){
  const {facts,hits,hours,cleanSuggestion,original}=result;
  const options=[facts.body,result.priceLabel,
    ...(hours?['营业时间 '+hours+'，'+result.priceLabel]:[])].filter(s=>s&&s.length<=42);
  return {action:'rewrite_copy',input:{issues:hits.map(h=>h.category)},context:{options},
    schema:{choice:'从候选中选一个适合宣传语的序号，从 0 开始'},
    resolve:proposal=>Number.isInteger(proposal.choice)&&options[proposal.choice]&&cleanSuggestion.body!==original.body?
      {...result,rewritten:{...cleanSuggestion,body:options[proposal.choice]},usedHints:true}:null};
}
export function applyCopy(state,b) {
  const preset=lookup(layouts,b.posterId??'poster-a2-1');
  const old=state.posterCopy[preset.id]??preset;
  const highlightDishId=b.highlightDishId??old.highlightDishId;
  const themeKey=oneOf(b.themeKey??old.themeKey,Object.keys(themes));
  const copy={headline:str(b.headline??old.headline,24),subline:str(b.subline??old.subline,36,true),
    tagline:str(b.tagline??old.tagline,42,true),highlightDishId,themeKey};
  const check=checkCopy(state.menu,copy,state.shop);
  requireThat(check.passed,'请修改违规文案或核对菜单价格',422,checkError(check));
  state.posterCopy[preset.id]=copy;
  return preset.id;
}
function checkError({hits,cleanSuggestion}) {
  return {hits,violations:hits,cleanSuggestion};
}
export function posters(state) {
  return layouts.map((base,i)=>{
    const p={...base,...state.posterCopy[base.id]};
    const d=lookup(state.menu,p.highlightDishId);
    // 旧文案中即便含写死的价格，也必须随菜单更正。
    for(const key of ['headline','subline','tagline']){
      const text=p[key]||'';
      const {prices}=storeClaims(text,state.menu,state.shop,[d]);
      if(!prices.length)continue;
      let current=text.normalize('NFKC').replace(/\p{Cf}/gu,'').trim();
      for(const {at,end,dish} of prices.reverse()){
        if(dish)current=current.slice(0,at)+money(dish)+current.slice(end);
      }
      p[key]=current;
    }
    const soldOut=!inStock(d);
    const priceText=money(d)+(soldOut?' · 已售罄':'');
    const hours=validHours(state.shop.hours)?' 营业时间 '+state.shop.hours+'。':'';
    for(const key of ['headline','subline','tagline']){
      const mismatch=storeClaims(p[key],state.menu,state.shop,[d]).hits.some(h=>h.category==='hours');
      if(mismatch)p[key]=key==='headline'?d.name:'';
    }
    const body=[p.subline,d.name+' '+priceText,d.desc,soldOut?'已售罄，请留意门店菜单。':p.tagline||'欢迎到店尝尝。'].filter(Boolean).join('。')+
      (hours&&!Object.values(p).some(s=>String(s).includes(state.shop.hours))?hours:'');
    const kind=i<2?'poster':i===2?'menu':'xhs';
    const [width,height]=i<2?['420mm','594mm']:i===2?['297mm','420mm']:[1080,1440];
    return {...p,kind,type:kind,width,height,title:p.headline,dishName:d.name,priceCents:d.priceCents,priceText,
      soldOut,priceSynced:true,aiLabel:badge,compliant:!audit(p.headline+body).length&&
        !storeClaims(p.headline+'\n'+body,state.menu,state.shop,[d]).hits.some(h=>!(soldOut&&h.category==='stock'&&h.word===d.name)),
      svgUrl:'./api/posters/'+p.id+'/svg',body,xhsCopy:p.headline+'\n'+body+'\n#武汉过早 #陶仙居 #武汉美食 · '+badge};
  });
}

const xml = x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function text(x,y,size,value,color,width,anchor='start',weight=500) {
  const fs=Math.min(size,Math.floor(width/Math.max(1,[...value].length)));
  return '<text x="'+x+'" y="'+y+'" font-size="'+fs+'" fill="'+color+'" text-anchor="'+anchor+'" font-weight="'+weight+'">'+xml(value)+'</text>';
}
function series(n,render) {return Array.from({length:n},(_,i)=>render(i)).join('');}
function bowl(d,ink,accent,gold,variant) {
  const soup=d.soup, spicy=d.spice>0;
  const topping=d.id==='tomato-egg'?'#ce4524':d.id==='beef-soup'?'#75422d':'#943418';
  const swirl=series(19,i=>'<path d="M -340 '+(i*16-140)+' q 86 -76 170 0 t 170 0 t 170 0 t 170 0" fill="none" stroke="'+(i%2?'#edac46':'#ffdc83')+'" stroke-width="12"/>');
  const grains=series(108,i=>{
    const a=i*2.4,x=Math.round(Math.cos(a)*Math.sqrt(i)*16),y=Math.round(Math.sin(a)*Math.sqrt(i)*9);
    return '<circle cx="'+x+'" cy="'+y+'" r="'+(8+i%6)+'" fill="'+['#cd581e','#ed8021','#ffb23e','#a93312'][i%4]+'"/><circle cx="'+(x-3)+'" cy="'+(y-4)+'" r="2.8" fill="#ffd583"/>';
  });
  const slices=series(5,i=>'<path transform="translate('+(i*48-135)+' 0) rotate('+(i*8-24)+')" d="M-45 -52 Q15 -90 57 -36 L40 60 Q-15 93 -58 40Z" fill="'+topping+'" stroke="#e99b55" stroke-width="7"/>');
  const garnish=series(25,i=>'<rect x="'+(Math.cos(i*4)*220)+'" y="'+(Math.sin(i*4)*115)+'" width="24" height="13" fill="'+(i%2?'#63903e':'#376538')+'" transform="rotate('+(i%5-2)*7+')"/>');
  const shrimp=d.id==='xia-yuzi'?series(3,i=>'<path transform="translate('+(i*75-60)+' 80)" d="M0 0 C-55 5 -55 -74 5 -50" fill="none" stroke="#ffac76" stroke-linecap="round" stroke-width="32"/>'):'';
  return '<g transform="translate(540 760) rotate('+(variant%2?5:-5)+')">'+
    '<ellipse cy="287" rx="325" ry="37" fill="#381d13" opacity=".19"/>'+
    '<g stroke="'+ink+'" stroke-width="6" fill="none" opacity=".6">'+
    series(3,i=>'<path d="M'+(i*80-92)+' -190 q-55 -42 0 -82 t0 -76"/>')+'</g>'+
    '<g stroke="'+ink+'" stroke-width="18" stroke-linecap="round"><path d="M100 -30 L420 -338 M108 -10 L465 -306"/></g>'+
    '<path d="M-409 0 Q-352 286 0 299 Q352 286 409 0Z" fill="#f6dec1" stroke="#502e23" stroke-width="9"/>'+
    '<path d="M-365 116 Q0 411 365 116 Q0 470 -365 116" fill="'+accent+'"/>'+
    '<path d="M-316 185 Q0 417 316 185" stroke="#9a4226" fill="none" stroke-width="6"/>'+
    '<ellipse rx="410" ry="202" fill="#ffedcd" stroke="#4a2b1e" stroke-width="9"/>'+
    '<ellipse rx="387" ry="181" fill="none" stroke="'+gold+'" stroke-width="5"/>'+
    '<clipPath id="rim"><ellipse rx="361" ry="164"/></clipPath><g clip-path="url(#rim)">'+
    '<ellipse rx="361" ry="164" fill="'+(soup?'#bd6732':spicy?'#ba3918':'#ac5721')+'"/>'+
    '<g transform="rotate('+(variant*31%75-35)+')">'+swirl+'</g>'+
    (soup?slices:'<ellipse rx="169" ry="97" fill="'+topping+'"/>'+grains)+garnish+shrimp+'</g></g>';
}
export function renderSVG(state,id) {
  const all=posters(state), p=lookup(all,id), i=all.indexOf(p);
  requireThat(p.compliant,'物料文案需重新审核',422);
  const [paper,ink,accent,gold]=themes[p.themeKey];
  const dish=lookup(state.menu,p.highlightDishId), H=p.kind==='xhs'?1440:1527;
  const menu=state.menu.filter(d=>!d.system).map(d=>({...d,soldOut:d.soldOut||d.stock===0}));
  const hash=createHash('sha256').update(JSON.stringify([p,menu])).digest('hex');
  const metadata={AIGC:{Label:'1',LabelText:badge,ContentProducer:'陶仙居图文工坊',ProduceID:id+'-'+hash.slice(0,16),
    ReservedCode1:hash.slice(0,32),ContentPropagator:'陶仙居',PropagateID:id,ReservedCode2:''},
    menu:menu.map(({id,name,priceCents,soldOut})=>({id,name,priceCents,soldOut}))};
  const center=(y,size,label,color=ink,w=914)=>text(540,y,size,label,color,w,'middle',700);
  const art=p.kind==='menu' ?
    center(250,82,p.headline)+center(317,35,p.subline,accent)+
    menu.map((d,j)=>{
      const columns=Math.ceil(menu.length/24),rows=Math.ceil(menu.length/columns);
      const colWidth=932/columns,step=Math.min(63,934/rows);
      const x=78+Math.floor(j/rows)*colWidth,y=395+(j%rows)*step;
      const priceWidth=columns===1?285:colWidth*.4;
      const font=Math.min(38,step*.62,colWidth/19);
      return (columns===1?text(x,y,font*.72,String(j+1).padStart(2,'0'),accent,70):'')+
        text(columns===1?166:x,y,font,d.name,ink,columns===1?530:colWidth-priceWidth-30)+
        text(x+colWidth-15,y,font*.92,(d.soldOut?'售罄  ':'')+money(d),accent,priceWidth,'end',700)+
        '<path d="M'+x+' '+(y+step*.25)+' h'+(colWidth-17)+'" stroke="'+ink+'" opacity=".24"/>';
    }).join('')+center(1354,28,p.tagline||'外带餐盒 '+money(lookup(state.menu,'box'))+' / 个') :
    center(285,122,p.headline)+center(365,44,p.subline,accent)+
    '<circle cx="540" cy="741" r="355" fill="'+gold+'" opacity=".22"/>'+bowl(dish,ink,accent,gold,i)+
    center(1165,64,p.dishName+'  '+p.priceText,accent)+center(1240,32,p.tagline||dish.desc,ink);
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+p.width+'" height="'+p.height+'" viewBox="0 0 1080 '+H+'" font-family="STKaiti, Kaiti SC, PingFang SC, serif">'+
    '<title>'+xml(p.headline)+'</title><metadata>'+xml(JSON.stringify(metadata))+'</metadata>'+
    '<rect width="1080" height="'+H+'" fill="'+paper+'"/><rect x="32" y="32" width="1016" height="'+(H-64)+'" fill="none" stroke="'+ink+'" stroke-width="3"/>'+
    '<path d="M75 142 H1005 M75 '+(H-157)+' H1005" stroke="'+ink+'" stroke-width="3"/>'+
    '<rect x="75" y="61" width="66" height="66" rx="9" fill="'+accent+'"/>'+text(108,112,45,'陶',paper,55,'middle',800)+
    text(165,111,42,'陶仙居鱼籽炸酱面',ink,560,'start',700)+text(1005,109,30,p.kind==='xhs'?'江城 · 0'+(i-2)+' / 06':'武 汉  ·  过 早',ink,320,'end')+art+
    text(76,H-81,31,'陶仙居  /  武汉',ink,420)+
    '<g data-aigc-badge="'+badge+'"><rect x="575" y="'+(H-134)+'" width="428" height="82" rx="10" fill="'+ink+'"/>'+
    text(789,H-73,56,badge,paper,410,'middle',700)+'</g></svg>';
}
