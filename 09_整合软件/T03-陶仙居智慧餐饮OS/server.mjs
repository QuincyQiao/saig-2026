import http from 'node:http';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {realpathSync} from 'node:fs';
import {realpath, readFile} from 'node:fs/promises';
import {createEnterpriseKit} from './lib/enterprise-kit.mjs';
import {addDish,assertDiner,decideRefund,dinerKey,privateRecord,refundRequest,requestReceipt} from './lib/workflow.mjs';
import {prepNote,suitableCopy} from './lib/suggestions.mjs';
import {changeItems,decideOrder,changeTable,defaultTables,refreshTable,registerOrder,shiftClose} from './lib/operations.mjs';
import {exportCsv,importMenu} from './lib/business-csv.mjs';
import {createStore} from './lib/store.mjs';
import {createAI, judgeRequest} from './lib/ai-client.mjs';
import {audit,guard,lookup,maskPII,number,oneOf,requireThat,str,strings,cents,shopDate} from './lib/compliance.mjs';
import {getItemAllergens,normalizeAllergens,priceOrder,recommend} from './lib/dietary-solver.mjs';
import {forecast,parseVoice,reports,setWeather} from './lib/kitchen-forecast.mjs';
import {createReview,draftReply,publicReview,publishReview,reviewStats} from './lib/review-engine.mjs';
import {applyCopy,checkCopy,posters,renderSVG} from './lib/poster-engine.mjs';
import {callImageAI,isImageAiAvailable} from './lib/saig-image-ai.mjs';
import {available,consent,join,loyaltyStats,planCampaign,redeem,segment,sendCampaign} from './lib/loyalty-engine.mjs';

const ROOT=path.dirname(fileURLToPath(import.meta.url));
const PUBLIC=path.join(ROOT,'public');
const CSP="default-src 'self'; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
  '.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg',
  '.woff2':'font/woff2','.woff':'font/woff','.ico':'image/x-icon','.json':'application/json','.webmanifest':'application/manifest+json'};
async function staticFile(res,url) {
  let name;
  try {name=decodeURIComponent(url.pathname);} catch {requireThat(false,'路径不合法');}
  if (name==='/') name='/index.html';
  const type=types[path.extname(name)];
  requireThat(type && !name.split('/').some(p=>p.startsWith('.')),'资源不存在',404);
  const file=await realpath(path.join(PUBLIC,name)).catch(()=>null);
  requireThat(file?.startsWith(PUBLIC+path.sep),'资源不存在',404);
  const data=await readFile(file);
  res.writeHead(200,{'Content-Type':type,'Content-Length':data.length});
  res.end(data);
}
async function bodyOf(req,menuCsv=false) {
  const chunks=[];
  let size=0;
  for await (const chunk of req) {
    size+=chunk.length;
    requireThat(size<=(menuCsv?1048576:65536),'请求内容过长',413);
    chunks.push(chunk);
  }
  const text=Buffer.concat(chunks).toString();
  if (menuCsv && /^text\/(csv|plain)\b/i.test(req.headers['content-type'])) return {csv:text};
  let data;
  try {data=JSON.parse(text||'{}');} catch {requireThat(false,'无效 JSON');}
  requireThat(data && typeof data==='object' && !Array.isArray(data),'需要 JSON 对象');
  return data;
}
function customerMember(m) {
  if (!m) return null;
  const {id,nickname,consent,status,consentChannel,points,visitCount}=m;
  return {id,nickname,consent,status,consentChannel,points,visitCount,coupons:available(m)};
}
function customerOrder(order) {
  const {memberId,couponId,costCents,dinerHash,priorVisitAt,kitchenTickets,requestedMethod,items,...rest}=order;
  return {...rest,items:items.map(({itemId,name,qty,unitPriceCents,subtotalCents})=>
    ({itemId,name,qty,unitPriceCents,subtotalCents}))};
}
function kitchenOrder(order) {
  const {id,status,tableNo,diningType,items,boxQty,notes,dietaryAvoid,createdAt,updatedAt,kitchenTickets,voidedAt}=order;
  return {id,status,tableNo,diningType,items:items.map(({itemId,name,qty})=>({itemId,name,qty})),
    boxQty,notes,dietaryAvoid,createdAt,updatedAt,kitchenTickets,voidedAt,
    refundRequests:(order.refundRequests||[]).filter(r=>r.status==='pending').map(({name,qty,status})=>({name,qty,status}))};
}
function view(state,owner,params,key='',commercial=false) {
  const {revision,shop,categories,noteOptions,menu,orders,ledger,weather,reviews,posterCopy,members,campaigns,auditLogs}=state;
  const common={revision,shop,categories,noteOptions,menu:owner?menu:menu.map(({costCents,...dish})=>({...dish,soldOut:dish.soldOut||dish.stock===0}))};
  if (!owner) {
    const m=members.find(m=>m.id===params.get('memberId') && privateRecord(m,key,commercial));
    const table=params.get('table');
    return {role:'customer',...common,requiresApproval:!!state.requiresApproval,
      myOrders:orders.filter(o=>(!o.clearedAt||o.dinerHash) && privateRecord(o,key,commercial) &&
        (o.tableNo===table||o.dinerHash) && (!o.memberId||o.memberId===m?.id)).slice(0,30).map(customerOrder),
      messages:m?campaigns.filter(c=>c.memberIds.includes(m.id)).slice(0,10).map(({sentAt,message})=>({sentAt,message})):[],
      replies:reviews.filter(r=>r.status==='published'&&r.orderId&&orders.some(o=>o.id===r.orderId&&o.dinerHash&&o.dinerHash===key))
        .map(({orderId,replyText,publishedAt})=>({orderId,replyText,publishedAt})), 
      activeMember:customerMember(m),couponsForMember:m?available(m):[],publicRecentReviewsCount:reviews.filter(r=>!r.simulated).length};
  }
  const stats=reviewStats(reviews), report=reports(ledger), loyalty=loyaltyStats(members);
  const kpis={todayRevenueCents:report.daily.revenueCents,todayExpenseCents:report.daily.expenseCents,
    todayOrders:orders.filter(o=>!o.rejectedAt&&shopDate(0,Date.parse(o.createdAt))===report.daily.date).length,
    pendingOrders:orders.filter(o=>o.status!=='completed').length,urgentReviews:stats.urgent,repurchaseRate:loyalty.repurchaseRate};
  const f=forecast(state);
  return {role:'owner',...common,tables:state.tables,orders:orders.map(({dinerHash,...o})=>o),kpis,ledger,reports:report,
    forecast:f,weather,shiftClose:shiftClose(state),requiresApproval:!!state.requiresApproval,
    prepAdvice:state.prepAdvice?.date===f.date?state.prepAdvice.text:prepNote(f),
    reviews,reviewStats:stats,posters:posters(state),posterCopy,members:members.map(({dinerHash,...m})=>({...m,segment:segment(m)})),
    loyaltyStats:loyalty,campaigns,auditLogs};
}

function orderTransaction(state,b,owner,commercial,key) {
  const order={id:'O'+randomUUID(),createdAt:new Date().toISOString(),status:'pending',...priceOrder(state.menu,b)};
  const member=b.memberId?lookup(state.members,b.memberId):null;
  if(key) order.dinerHash=key;
  if (member && !owner) assertDiner(member,key,commercial);
  if (commercial && !owner && member) requireThat(key,'请在入会设备操作',403);
  guard(order.notes.join(' '));
  requireThat(!b.couponId||member,'使用优惠券需要会员身份');
  if (member) order.memberId=member.id;
  Object.assign(order,b.couponId?redeem(member,b.couponId,order.totalCents):{paidCents:order.totalCents,discountCents:0});
  if (b.expectedDueCents!==undefined) requireThat(b.expectedDueCents===order.paidCents,'订单金额已变，请重新核对',409);
  const before=forecast(state);
  if (commercial) requireThat(state.tables.some(t=>t.tableNo===order.tableNo),'桌号不存在',404);
  const method=!owner?(commercial||key?'unpaid':'cash'):b.paymentMethod??'cash';
  const memberUpdate=registerOrder(state,order,method,member);
  const after=forecast(state);
  const forecastDelta=after.items.flatMap((item,i)=>{
    const delta=Number((item.requiredQty-before.items[i].requiredQty).toFixed(2));
    if (item.todayQty===before.items[i].todayQty) return [];
    return [owner?{id:item.id,name:item.name,unit:item.unit,delta,qty:item.qty}:{id:item.id,updated:true}];
  });
  const {id,tableNo,diningType,items,notes,dietaryAvoid,boxQty,status,createdAt}=customerOrder(order);
  const ticket={id,orderId:id,tableNo,diningType,items,notes,dietaryAvoid,boxQty,status,createdAt,dispatched:!order.awaitingApproval};
  return {order:owner?order:customerOrder(order),ticket,memberUpdate,forecastDelta};
}
function updateMenu(next,id,b) {
  const item=lookup(next.menu,id);
  if (b.expectedPriceCents!==undefined) requireThat(b.expectedPriceCents===item.priceCents,'价格已有变更，请重新核对后保存',409);
  if (b.expectedCostCents!==undefined) requireThat(b.expectedCostCents===item.costCents,'成本已有变更，请重新盘点',409);
  if (b.priceCents!==undefined) item.priceCents=number(b.priceCents,1,100000);
  if (b.costCents!==undefined) item.costCents=number(b.costCents,0,100000);
  if (b.stock!==undefined) {
    if (b.expectedStock!==undefined) requireThat((item.stock??null)===b.expectedStock,'余量已变，请核对后更新',409);
    item.stock=b.stock===null?null:number(b.stock,0,1000000);
  }
  if (b.soldOut!==undefined) item.soldOut=oneOf(b.soldOut,[true,false]);
  if (b.name!==undefined) item.name=str(b.name,18);
  if (b.desc!==undefined) item.desc=str(b.desc,160,true);
  guard(item.name+' '+item.desc);
  requireThat(!next.menu.some(d=>d!==item&&d.name===item.name),'菜名重复',409);
  if (b.allergens!==undefined) item.allergens=normalizeAllergens(b.allergens);
  item.allergens=getItemAllergens(item);
  return {item,posters:posters(next)};
}

export function createServer({store=createStore(),assess=createAI()}={}) {
  const streams=new Set();
  const broadcast=event=>{
    for (const res of streams) {
      if (res.destroyed || res.writableLength>65536) {streams.delete(res);res.destroy();continue;}
      res.write('event: update\ndata: '+JSON.stringify(event)+'\n\n');
    }
  };
  // 备料量始终由账本计算。相同需求只请求一次建议，迟到的文字不能覆盖新数据。
  let prepMemo;
  const adviceText=(f,copy)=>copy && !/\d+|[一二三四五六七八九十]+(?:斤|份|公斤|碗|袋|盒)/.test(copy)?
    prepNote(f)+' '+copy:prepNote(f);
  function prepare(f) {
    const input={date:f.date,weather:f.weather,isWeekend:f.isWeekend,historyDays:f.historyDays,dishes:f.dishes};
    const stamp=JSON.stringify([input,f.items.map(i=>i.qty)]);
    if (prepMemo?.stamp!==stamp) {
      const pending=assess(18,'按当日销量更新明日备料',input,f,{work:true})
        .then(({copy})=>adviceText(f,copy)).catch(()=>prepNote(f));
      prepMemo={stamp,pending};
    }
    return prepMemo.pending;
  }
  const adminRoles=['owner','staff'];
  const enterpriseKit=createEnterpriseKit({
    appId:'T03',appTitle:'陶仙居 · AI 智慧餐饮门店经营系统',port:8903,dataDir:store.dir,
    roles:['owner','staff','kitchen','customer'],adminRoles:['owner'],syntheticOnly:false,
    webhookEvents:['order.created','review.created'],
    onGoLiveReset({keepCatalog}) {
      const next=structuredClone(store.state);
      for (const key of ['orders','ledger','reviews','campaigns','auditLogs']) next[key]=[];
      next.members=keepCatalog?next.members.filter(m=>!m.simulated):[];
      next.tables=defaultTables();
      next.operationReceipts=[];
      delete next.prepAdvice;
      next.overrides={};
      if (!keepCatalog) next.posterCopy={};
      broadcast(store.replace('enterprise.go-live','已切换正式营业',next));
    },
    getBackupPayload:()=>store.state,
    applyRestorePayload(data) {
      const arrays=['categories','noteOptions','menu','orders','tables','ledger','reviews','members','campaigns','auditLogs'];
      requireThat(data?.shop && data.posterCopy && data.overrides && arrays.every(k=>Array.isArray(data[k])) &&
        data.menu.some(d=>d?.id==='box') && data.tables.length && data.menu.every(d=>Number.isSafeInteger(d?.costCents)) &&
        data.orders.every(o=>Array.isArray(o?.items) && Number.isSafeInteger(o.paidCents)) &&
        data.members.every(m=>Array.isArray(m?.coupons)) &&
        data.tables.every(t=>t?.tableNo && ['free','occupied','settled'].includes(t.status)),
        '备份数据结构不完整',422);
      // 恢复前检查报表、物料及会员视图能否完整计算；失败时不覆盖当前门店。
      try {
        view(data,true);
        shiftClose(data);
      } catch { requireThat(false,'备份中的经营数据无效',422); }
      broadcast(store.replace('enterprise.restore','门店数据已恢复',data));
    }
  });
  function brand() {
    const {brandName,subtitle,address,contactPhone,businessHours,accentColor,paymentQrDataUrl}=enterpriseKit.getConfig();
    return {brandName,subtitle,address,contactPhone,businessHours,accentColor,paymentQrDataUrl};
  }
  function notify(type,{order,review}) {
    if (type==='order.created') {
      const {id,tableNo,totalCents}=order;
      void enterpriseKit.dispatchWebhook(type,{title:'后厨新订单',summary:tableNo+' · '+(totalCents/100).toFixed(2)+' 元',
        payload:{id,tableNo,totalCents}}).catch(()=>{});
    } else if (type==='review.created' && review.rating<=2) {
      void enterpriseKit.dispatchWebhook(type,{title:'低分评价提醒',summary:review.rating+' 星评价，请店长及时核实',
        severity:'warning',payload:{id:review.id,rating:review.rating}}).catch(()=>{});
    }
  }
  const heartbeat=setInterval(()=>{
    for (const res of streams) res.write(': ping\n\n');
  },25000);
  heartbeat.unref();

  async function handle(req,res) {
    const url=new URL(req.url,'http://localhost');
    const prefix=url.pathname.match(/^\/saig26\/suite\/T03(?:\/~[\w-]+)?(?=\/|$)/)?.[0];
    if (prefix && url.pathname===prefix) {res.writeHead(308,{Location:prefix+'/'+url.search});return res.end();}
    if (prefix) url.pathname=url.pathname.slice(prefix.length);
    const pathname=url.pathname, params=url.searchParams;
    if (pathname.startsWith('/api/enterprise/')) return enterpriseKit.handleRequest(req,res,pathname,url);
    const method=req.method;
    const role=req.headers['x-role']??params.get('role');
    const key=dinerKey(req);
    // The kitchen account sees production tickets and can only advance kitchen status.
    const kitchenRoute=pathname==='/api/state'||(method==='PATCH'&&/^\/api\/orders\/[\w-]+\/status$/.test(pathname));
    const staffRoute=/^\/api\/(?:menu(?:\/|$)|tables(?:\/|$)|orders\/[\w-]+\/(?:add-items|refund-item)$)/.test(pathname);
    const demoOwner=role==='owner' && params.getAll('role').every(v=>v==='owner');
    const authorize=()=>{
      if (enterpriseKit.getSession(req).commercialMode) {
        requireThat(role!=='customer'&&!params.getAll('role').includes('customer'),'请使用店内工作台',403);
        return enterpriseKit.enforceRole(req,res,kitchenRoute?[...adminRoles,'kitchen']:staffRoute?adminRoles:['owner']).allowed;
      }
      requireThat(demoOwner,'仅限店长',403);
      return true;
    };
    const send=(data,status=200)=>{
      const json=JSON.stringify(data);
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Content-Length':Buffer.byteLength(json)});
      res.end(json);
    };
    if (method==='GET'||method==='HEAD') {
      const s=store.state;
      if (pathname==='/api/health') {
        const counts=Object.fromEntries(['menu','orders','reviews','members'].map(k=>[k,s[k].length]));
        return send({ok:true,service:'taoxianju-os',suite:'T03',aiSocket:Boolean(process.env.SAIG_AI_SOCKET),version:'1.0.0',revision:s.revision,counts});
      }
      if (pathname==='/api/events' && method==='GET') {
        res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Connection':'keep-alive','X-Accel-Buffering':'no'});
        streams.add(res);
        res.on('close',()=>streams.delete(res));
        res.write('event: connected\ndata: '+JSON.stringify({revision:s.revision,ts:new Date().toISOString()})+'\n\n');
        return;
      }
      if (pathname==='/api/state') {
        const session=enterpriseKit.getSession(req);
        const owner=session.commercialMode ?
          role!=='customer' && (adminRoles.includes(role) || [...adminRoles,'kitchen'].includes(session.staff?.role)) : demoOwner;
        if (owner && !authorize()) return;
        if(owner && session.commercialMode && session.staff?.role==='staff') {
          return send({role:'staff',shop:s.shop,revision:s.revision,tables:s.tables,categories:s.categories,menu:s.menu,
            orders:s.orders.filter(o=>!o.clearedAt).map(o=>({...customerOrder(o),kitchenTickets:o.kitchenTickets})),enterpriseBrand:brand()});
        }
        if (owner && session.commercialMode && session.staff?.role==='kitchen') {
          return send({role:'kitchen',shop:s.shop,revision:s.revision,tables:s.tables,menu:s.menu.map(({costCents,...d})=>d),
            orders:s.orders.filter(o=>!o.clearedAt&&!o.awaitingApproval&&!o.rejectedAt).map(kitchenOrder),enterpriseBrand:brand()});
        }
        return send({...view(s,owner,params,key,session.commercialMode),enterpriseBrand:brand()});
      }
      if (pathname==='/api/forecast/advice') {
        if (!authorize()) return;
        const f=forecast(s);
        const text=s.prepAdvice?.date===f.date?s.prepAdvice.text:await prepare(f);
        if (!authorize()) return;
        return send({date:f.date,revision:s.revision,text});
      }
      if (pathname==='/api/posters' || pathname==='/api/tables' || pathname.startsWith('/api/tables/') ||
          pathname==='/api/reports/shift-close' || pathname.startsWith('/api/export/') || pathname.startsWith('/api/import/')) {
        if (!authorize()) return;
      }
      if (pathname==='/api/tables') return send({ok:true,tables:s.tables,revision:s.revision});
      if (pathname==='/api/reports/shift-close') return send({ok:true,...shiftClose(s)});
      const csv=pathname.match(/^\/api\/export\/(orders|ledger|members|menu-template|shift-close)\.csv$/);
      if (csv) {
        const data=exportCsv(s,csv[1]);
        res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8','Content-Length':Buffer.byteLength(data),
          'Content-Disposition':'attachment; filename="'+csv[1]+'.csv"'});
        return res.end(data);
      }
      if (pathname==='/api/posters') {
        return send({ok:true,posters:posters(s),posterCopy:s.posterCopy,revision:s.revision});
      }
      const svg=pathname.match(/^\/api\/posters\/([\w-]+)\/svg$/);
      if (svg) {
        const content=renderSVG(s,svg[1]);
        res.writeHead(200,{'Content-Type':'image/svg+xml; charset=utf-8'});
        return res.end(content);
      }
      requireThat(!pathname.startsWith('/api/'),'接口不存在',404);
      return staticFile(res,url);
    }

    const open=method==='POST' && (/^\/api\/(?:ai\/judge|recommend|orders|reviews|members\/join|loyalty\/redeem)$/.test(pathname) ||
      /^\/api\/orders\/[\w-]+\/(?:request-refund|extra)$/.test(pathname) ||
      /^\/api\/members\/[\w-]+\/consent$/.test(pathname));
    if (!open && !authorize()) return;
    requireThat(req.headers['sec-fetch-site']!=='cross-site','禁止跨站写入',403);
    const route=method+' '+pathname;
    const b=await bodyOf(req,route==='POST /api/import/menu-csv'),s=store.state;
    const session=enterpriseKit.getSession(req);
    if (!open && !authorize()) return;
    const kitchen=session.commercialMode&&session.staff?.role==='kitchen';
    if(kitchen&&open&&role!=='customer') requireThat(false,'后厨仅可处理已接单的小票',403);
    const owner=session.commercialMode ? role!=='customer' && adminRoles.includes(session.staff?.role) : demoOwner;
    const receipt=requestReceipt(req,route,b,owner?'staff:'+(session.staff?.id||'owner'):'diner:'+key);
    const replay=()=>{const hit=receipt?.read(store.state);if(!hit)return false; send(hit.data,hit.status);return true;};
    if (replay()) return;
    const commit=(type,summary,mutate)=>{
      if (!open && !authorize()) return;
      if (replay()) return;
      let data,status;
      const {event,result}=store.commit(type,summary,next=>{
        const result=mutate(next);
        if (/^(?:order\.(?:created|add-items|refund-item|refund-decision)|menu\.)/.test(type)) delete next.prepAdvice;
        const {audit,eventType,...response}=result;
        status=response.ok===false?403:200;
        data={ok:true,...response,revision:next.revision+1};
        receipt?.save(next,data,status);
        return result;
      });
      broadcast(event);
      notify(event.type,result);
      if (['order.created','order.add-items','order.refund-item','order.refund-decision'].includes(event.type)) {
        void prepare(forecast(store.state));
      }
      return send(data,status);
    };
    if (route==='POST /api/settings/approval') return commit('settings.updated','接单方式已更新',n=>{
      n.requiresApproval=oneOf(b.requiresApproval,[true,false]);
      return {requiresApproval:n.requiresApproval};
    });
    if (route==='POST /api/menu') return commit('menu.created','已新增菜品',n=>{
      const dish=addDish(n,b);
      return updateMenu(n,dish.id,b);
    });
    const action=route.match(/^POST \/api\/orders\/([\w-]+)\/(approve|request-refund|resolve-refund|extra)$/);
    if (action) {
      const [,id,op]=action,order=lookup(s.orders,id);
      if (op==='approve') return commit(b.decision==='approved'?'order.created':'order.rejected',
        b.decision==='approved'?'已接单并派往后厨':'已退回订单',n=>decideOrder(n,id,b.decision));
      if (op==='resolve-refund') return commit('order.refund-decision',b.decision==='approved'?'已同意退菜':'已拒绝退菜',n=>{
        const request=decideRefund(n,lookup(n.orders,id),b);
        const result=request.status==='approved'?changeItems(n,id,'refund-item',request):{};
        return {...result,request,audit:{...result.audit,orderId:id,requestId:request.id,decision:request.status}};
      });
      requireThat(key && !owner,'请在下单设备申请',403);
      assertDiner(order,key,session.commercialMode);
      if(op==='request-refund') return commit('order.refund-request','收到退菜申请',n=>refundRequest(n,id,b));
      requireThat(!s.requiresApproval && !order.paidAt && !order.clearedAt,'请联系店员加菜',409);
      return commit('order.add-items','后厨加菜',n=>{
        const {order,audit}=changeItems(n,id,'add-items',b);
        return {order:customerOrder(order),audit};
      });
    }
    if (route==='POST /api/import/menu-csv') return commit('menu.imported','菜单已导入',n=>importMenu(n,b.csv));
    const table=route.match(/^POST \/api\/tables\/([^/]+)\/(open|transfer|merge|clear)$/);
    if (table) {
      let no;
      try { no=decodeURIComponent(table[1]); } catch { requireThat(false,'桌号无效'); }
      return commit('table.'+table[2],'桌台已更新',n=>changeTable(n,no,table[2],b));
    }
    const edit=route.match(/^POST \/api\/orders\/([\w-]+)\/(add-items|refund-item)$/);
    if (edit) return commit('order.'+edit[2],edit[2]==='add-items'?'后厨加菜':'已退菜',n=>changeItems(n,edit[1],edit[2],b));
    if (route==='POST /api/ai/judge') return send(await judgeRequest(assess,s.menu,b));
    if (route==='POST /api/ai/override') {
      const audit=Object.fromEntries(['targetType','targetId','originalDecision','overrideDecision','reason'].map(k=>[k,maskPII(str(b[k],300))]));
      return commit('ai.override','店长已记录调整',()=>({audit}));
    }
    if (route==='POST /api/recommend') {
      const result=recommend(s.menu,b);
      const {aiJudge,copy}=await assess(17,'点单约束求解',{query:b.query,parsed:result.parsed,items:result.recommendation.items},result,{work:true});
      requireThat(store.state.menu.every((d,i)=>JSON.stringify(d)===JSON.stringify(s.menu[i])),'菜单有变，请重新推荐',409);
      if (copy && result.recommendation.budgetFit) result.recommendation.notes.push(copy);
      return send({ok:true,parsed:result.parsed,recommendation:result.recommendation,aiJudge});
    }
    if (route==='POST /api/orders') return commit(s.requiresApproval?'order.held':'order.created',
      s.requiresApproval?'等待店长接单':'后厨已收单',n=>orderTransaction(n,b,owner,session.commercialMode,key));
    let match=route.match(/^PATCH \/api\/orders\/([\w-]+)\/status$/);
    if (match) return commit('order.status','后厨进度已更新',next=>{
      const order=lookup(next.orders,match[1]);
      requireThat(!order.awaitingApproval && !order.rejectedAt && !order.voidedAt && !order.clearedAt,'该订单不能更新出餐进度',409);
      const steps=['pending','preparing','ready','completed'];
      oneOf(b.status,steps.slice(1));
      requireThat(steps.indexOf(b.status)>=steps.indexOf(order.status),'订单状态不可倒退',409);
      order.status=b.status;
      refreshTable(next,order.tableNo);
      order.updatedAt=new Date().toISOString();
      return {order:kitchen?kitchenOrder(order):order};
    });
    match=route.match(/^PATCH \/api\/menu\/([\w-]+)$/);
    if (match) return commit('menu.updated','菜单已更新',n=>updateMenu(n,match[1],b));

    if (route==='POST /api/ledger/voice'||route==='POST /api/forecast/recalc') {
      const voice=pathname.endsWith('/voice');
      if (voice && b.previewOnly!==undefined) oneOf(b.previewOnly,[true,false]);
      const parsed=voice?parseVoice(b.transcript,s.menu,b.date):null;
      const calculate=next=>{
        if (voice) next.ledger.unshift(...parsed.entries);
        else setWeather(next,b);
        const f=forecast(next);
        return voice?{...parsed,reports:reports(next.ledger,b.date),forecast:f}:{weather:f.weather,isWeekend:f.isWeekend,forecast:f};
      };
      const preview=calculate({...s,ledger:[...s.ledger]});
      const {aiJudge,copy}=await assess(18,voice?'口语记账核验':'明日备料决策',voice?
        {transcript:b.transcript,alerts:parsed.alerts}:{weather:preview.weather,isWeekend:preview.isWeekend,dishes:preview.forecast.dishes},
        parsed??preview.forecast,{work:true});
      const advice=adviceText(preview.forecast,copy);
      const extra={aiJudge,advice};
      if (replay()) return;
      if (voice && b.previewOnly) return send({ok:true,...preview,...extra,aiJudge:{...aiJudge,auto_executed:false}});
      requireThat(!voice || parsed.entries.length && !parsed.unresolved.length,'部分流水缺少品名、数量或金额，请补全',422,voice?{...parsed,aiJudge}:{});
      requireThat(store.state.revision===s.revision,'经营数据有变，请重新确认',409);
      return commit(voice?'ledger.added':'forecast.updated','备料数据已更新',next=>{
        const result=calculate(next);
        next.prepAdvice={date:result.forecast.date,text:advice};
        return {...result,...extra};
      });
    }

    if (route==='POST /api/reviews') {
      if (b.orderId) {
        const order=lookup(s.orders,b.orderId);
        if (!owner) assertDiner(order,key,session.commercialMode);
        requireThat(!order.rejectedAt && !order.awaitingApproval && !order.voidedAt,'该订单暂不能评价',409);
      }
      const r=createReview(b,s);
      const {aiJudge,copy}=await assess(19,'评价接收与合规草拟',{content:r.content,rating:r.rating,dish:r.attributedDish,
        painPoints:r.painPoints},r,{work:true});
      r.aiJudge=aiJudge;
      r.draftReply=draftReply(r,'sincere',store.state.reviews,copy);
      guard(r.draftReply);
      return commit('review.created','收到新评价',n=>{
        n.reviews.unshift(r);
        return {review:owner?r:publicReview(r)};
      });
    }
    match=route.match(/^POST \/api\/reviews\/([\w-]+)\/(draft|publish)$/);
    if (match) {
      const id=match[1];
      if (match[2]==='publish') return commit('review.replied','评价已回复',n=>{
        const review=lookup(n.reviews,id);
        publishReview(review,b);
        return {review,audit:{reviewId:id,ownerConfirmed:true}};
      });
      const r=lookup(s.reviews,id);
      requireThat(r.status!=='published','该评价已发布回复',409);
      const {aiJudge,copy}=await assess(19,'评价归因与回复',{content:r.content,rating:r.rating,tone:b.tone,dish:r.attributedDish},r,{work:true});
      return commit('review.drafted','评价处理进度已更新',n=>{
        const review=lookup(n.reviews,id);
        requireThat(review.status!=='published','该评价已发布回复',409);
        const draft=draftReply(review,b.tone,n.reviews,copy);
        review.previousDrafts=[review.draftReply,...(review.previousDrafts||[])].slice(0,5);
        review.draftReply=draft; review.aiJudge=aiJudge;
        guard(review.draftReply);
        return {review,aiJudge};
      });
    }
    if (route==='POST /api/posters/audit-copy') {
      const result=checkCopy(s.menu,b);
      const rewrite=b.autoRewrite===true && !result.passed;
      if (rewrite) result.rewritten=result.cleanSuggestion;
      const {aiJudge,copy}=await assess(20,'门店文案审核',result.original,result,{work:rewrite,context:{facts:result.cleanSuggestion}});
      if (rewrite) {
        if (copy) result.rewritten={...result.rewritten,body:copy};
        const after=checkCopy(s.menu,{...result.rewritten,dishIds:b.dishIds});
        requireThat(after.passed,'改写需要人工复核',422);
        result.after=after.original;
        result.rewritePassed=true;
      }
      return send({...result,aiJudge});
    }
    if (route==='POST /api/posters/apply') return commit('poster.updated','门店物料已更新',n=>{
      const id=applyCopy(n,b),all=posters(n);
      return {poster:lookup(all,id),posters:all,posterCopy:n.posterCopy};
    });
    if (route==='POST /api/posters/generate-image') {
      const promptText=str(b.prompt,320,true);
      const hits=audit(promptText);
      requireThat(!hits.length,'画面描述包含违禁词，请修改后再生成',422,{hits});
      const dish=b.dishId?s.menu.find(d=>d.id===b.dishId):null;
      const fullPrompt=`Authentic 35mm editorial Chinese noodle house food photography for Wuhan Taoxianju: ${promptText}${dish?`, featuring ${dish.name}`:''}. Warm morning sunlight, appetizing steam, handmade ceramic bowl on dark wood table, clean magazine framing, strictly no text, no watermark.`;
      const aiRes=await callImageAI('20',{prompt:fullPrompt,style:'editorial-food',aspect:'3:4'});
      if (aiRes.ok&&aiRes.b64) {
        return send({ok:true,generated:true,dataUrl:`data:${aiRes.mime||'image/png'};base64,${aiRes.b64}`,
          model:aiRes.model||'gpt-image-2',provider:aiRes.provider||'yizhan-codex',cached:Boolean(aiRes.cached),
          latencyMs:aiRes.latencyMs||0,aigcLabel:aiRes.aigcLabel||'AI辅助生成'});
      }
      return send({ok:true,generated:false,fallback:true,reason:aiRes.reason||'offline',
        imageUrl:dish?`./img/dishes/dish-${dish.id}.webp`:'./img/dishes/dish-yuzi-zhajiang.webp',
        model:'curated-gpt-image-2',provider:'local-curated',aigcLabel:'AI辅助生成'});
    }

    if (route==='POST /api/members/join'||/^POST \/api\/members\/[\w-]+\/consent$/.test(route)) {
      const joining=pathname.endsWith('/join');
      if (session.commercialMode && !(owner&&!joining&&b.consent===false)) requireThat(key && !owner,'请由顾客在本人设备操作',403);
      if (!joining&&!(owner&&b.consent===false)) assertDiner(lookup(s.members,pathname.split('/')[3]),key,session.commercialMode);
      return commit('member.updated','会员状态已更新',n=>{
        const m=joining?join(n,b):lookup(n.members,pathname.split('/')[3]);
        if (joining && key) m.dinerHash=key;
        if (!joining) consent(m,b);
        return {member:owner?m:customerMember(m),coupons:available(m),audit:{memberId:m.id,consent:m.consent,
          channel:m.consentChannel,reason:maskPII(str(b.reason,160,true)),action:joining?'join':'consent'}};
      });
    }
    if (route==='POST /api/loyalty/recommend') {
      const plan=planCampaign(s.members,b.segment,s.campaigns);
      const groups=plan.groups.filter(g=>g.count);
      const {aiJudge,copy,messages}=await assess(21,'分层触达建议',{segment:plan.segment,eligible:plan.memberIds.length,
        groups:groups.map(({segment,label,timing,count})=>({segment,label,timing,count})),
        blocked:plan.blockedMembers.length},plan,{work:!!plan.memberIds.length});
      if(!authorize())return;
      const used=s.campaigns.map(c=>c.message);
      for (const g of groups) {
        const text=messages?.[g.segment]||(g===groups[0]?copy:null);
        if(!suitableCopy(text) || /\d|优惠|免单|折扣|抵扣|赠品|送券/.test(text) || (g.segment!=='birthday'&&text.includes('生日')))continue;
        const msg=text.slice(0,180)+(/退订/.test(text)?'':' 会员页可随时退订。');
        if(!suitableCopy(msg,used))continue;
        g.message=msg;
        used.push(msg);
      }
      if(groups.length)plan.message=groups[0].message;
      return send({ok:true,plan,aiJudge});
    }
    if (route==='POST /api/loyalty/send') {
      return commit('campaign.sent','触达记录已更新',n=>{
        const r=sendCampaign(n,b);
        return {...r,eventType:r.ok?'campaign.sent':'campaign.blocked',audit:{campaignId:r.campaign?.id,blockedMembers:r.blockedMembers}};
      });
    }
    if (route==='POST /api/loyalty/redeem') return commit('member.updated','优惠券状态已更新',n=>{
      const m=lookup(n.members,b.memberId);
      if(!owner) assertDiner(m,key,session.commercialMode);
      return {...redeem(m,b.couponId,cents(b.orderAmountYuan)),member:owner?m:customerMember(m)};
    });
    requireThat(false,'接口不存在',404);
  }
  const server=http.createServer((req,res)=>{
    res.setHeader('Content-Security-Policy',CSP);
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cache-Control','no-store');
    handle(req,res).catch(err=>{
      if (res.headersSent || res.destroyed) return res.destroy();
      const status=err.status||500;
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify({ok:false,error:status===500?'服务暂时不可用':err.message,...err.extra}));
    });
  });
  server.on('close',()=>clearInterval(heartbeat));
  server.closeStreams=()=>{for(const res of streams) res.end();};
  return server;
}

if (process.argv[1] && realpathSync(path.resolve(process.argv[1]))===realpathSync(fileURLToPath(import.meta.url))) {
  const server=createServer();
  server.listen(Number(process.env.PORT||8903),process.env.HOST||'127.0.0.1');
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>{server.closeStreams();server.close();});
}
