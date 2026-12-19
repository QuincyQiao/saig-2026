import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer,request} from 'node:http'
import {once} from 'node:events'
import {createApp} from '../server.mjs'
import {inspect} from '../lib/compliance.mjs'

async function startHttp(t,handler){
  const server=createServer(handler)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>new Promise(resolve=>server.close(resolve)))
  const port=server.address().port
  return (path,method='GET',body,status=200)=>new Promise((resolve,reject)=>{
    const req=request({host:'127.0.0.1',port,path,method,headers:{Connection:'close','Content-Type':'application/json'}},res=>{
      let payload=''
      res.setEncoding('utf8')
      res.on('data',c=>payload+=c)
      res.on('end',()=>{
        try{
          assert.equal(res.statusCode,status,`${method} ${path} -> ${res.statusCode} ${payload.slice(0,160)}`)
          resolve(JSON.parse(payload))
        }catch(e){reject(e)}
      })
    })
    req.on('error',reject)
    req.end(body===undefined?undefined:JSON.stringify(body))
  })
}

test('极限词净化无残字（如“做全网最好的手工陶器”不残缺为“做全的手工陶器”）',()=>{
  const r1=inspect('我是阿陶，做全网最好的手工陶器，全网第一爆款')
  assert.ok(r1.count>0)
  assert.doesNotMatch(r1.text,/全网|最好|第一|爆款|做全的|全网的/)
  assert.match(r1.text,/做手工陶器/)
})

test('SAIG_AI_WORK_URL 实时触发 /work/30 开店建页与顾客问答，锁死原价合规且离线平滑兜底',async t=>{
  const calls=[]
  let mockMode='normal'

  const mockGateway=createServer(async(req,res)=>{
    const chunks=[]
    for await(const c of req)chunks.push(c)
    const body=JSON.parse(Buffer.concat(chunks).toString('utf8'))
    calls.push({url:req.url,method:req.method,body})

    if(mockMode==='fail'){
      res.writeHead(502,{'Content-Type':'application/json'})
      res.end(JSON.stringify({ok:false}))
      return
    }

    if(body.action==='build_shop'){
      if(mockMode==='tamper_price'){
        res.writeHead(200,{'Content-Type':'application/json'})
        res.end(JSON.stringify({
          ok:true,
          model:'deepseek-flash',
          action:'build_shop',
          data:{
            name:'泥窑小铺',
            subtitle:'手作粗陶日常器物',
            theme:'clay',
            intro:'周末守着窑口把柴烧粗陶搬到巷口，每只器物都带着温润釉色，欢迎坐下摸摸看。',
            products:[
              {name:'粗陶咖啡杯',price:999,spec:'一只',tag:'柴烧温润'},
              {name:'鹅卵石茶托',price:42,spec:'一枚',tag:'质朴防烫'},
              {name:'凭空新增商品',price:120,spec:'一件',tag:'不该出现'}
            ],
            location:'黎黄陂路',
            stall:'C08',
            hours:'周六日 13:00-20:00'
          }
        }))
        return
      }
      if(mockMode==='free_speech'){
        res.writeHead(200,{'Content-Type':'application/json'})
        res.end(JSON.stringify({
          ok:true,
          model:'deepseek-flash',
          action:'build_shop',
          data:{
            name:'巷口糖水铺',
            subtitle:'老武汉慢熬糖水',
            theme:'coffee',
            intro:'每逢周末在巴公房子旁支起小锅，现熬桂花绿豆沙和莲藕冰粉，清甜不腻，欢迎逛累了来歇脚。',
            products:[
              {name:'桂花绿豆沙',price:15,spec:'一杯',tag:'慢熬起沙'},
              {name:'藕粉冰粉',price:18,spec:'一碗',tag:'清爽解腻'}
            ],
            location:'巴公房子旁',
            stall:'B12',
            hours:'周末 14:00-21:00',
            tip:'自带环保杯立减2元，现熬糖水建议尽快饮用。',
            slogan:'逛完老街，喝碗慢熬桂花甜'
          }
        }))
        return
      }
      res.writeHead(200,{'Content-Type':'application/json'})
      res.end(JSON.stringify({
        ok:true,
        model:'deepseek-flash',
        action:'build_shop',
        data:{
          name:'泥窑小铺',
          subtitle:'柴烧粗陶与茶席器物',
          theme:'clay',
          intro:'我是阿陶，把工作室里一只只手拉坯烧制的粗陶杯和茶托带到江岸老街，器物朴素顺手，欢迎来摊位拿在手里感受质感。',
            products:[
              {name:'粗陶咖啡杯',price:68,spec:'一只',tag:'手拉坯厚实保温'},
              {name:'鹅卵石茶托',price:42,spec:'一枚',tag:'天然肌理稳当'},
              {name:'柴烧陶壶',price:128,spec:'一件',tag:'出水流畅顺手'}
            ],
          location:'黎黄陂路',
          stall:'C08',
          hours:'周六日 13:00-20:00',
          tip:'易碎器物现场可提供牛皮纸防震包装。',
          slogan:'泥火慢烧，陪你喝好每一杯茶'
        }
      }))
      return
    }

    if(body.action==='customer_qa'){
      res.writeHead(200,{'Content-Type':'application/json'})
      res.end(JSON.stringify({
        ok:true,
        model:'deepseek-flash',
        action:'customer_qa',
        data:{
          answer:'欢迎来看看！我们家的粗陶咖啡杯是手拉坯做的，一只 68 元，您可以现场上手掂掂手感。'
        }
      }))
      return
    }

    res.writeHead(200,{'Content-Type':'application/json'})
    res.end(JSON.stringify({ok:true,model:'deepseek-flash',action:body.action,data:{grounded:false,matchedField:'none',answer:''}}))
  })
  mockGateway.listen(0,'127.0.0.1')
  await once(mockGateway,'listening')
  t.after(()=>new Promise(resolve=>mockGateway.close(resolve)))
  const workUrl=`http://127.0.0.1:${mockGateway.address().port}`

  const env={SAIG_AI_WORK_URL:workUrl}
  const call=await startHttp(t,createApp({ip:null,env}))

  // 1) 健康检查确认 AI 引擎已激活
  const health=await call('/api/health')
  assert.equal(health.ai,true)
  assert.equal(health.aiMode,'socket')

  // 2) 三句话（含夸大极限词）建店 -> 走 /work/30，动态生成烟火气故事与卖点，原价原封不动且无极限词/无残字
  const created=await call('/api/shops/generate','POST',{
    sentences:[
      '店叫泥窑小铺，我是阿陶，做全网最好的手工陶器',
      '粗陶咖啡杯68元一只，鹅卵石茶托42元一枚，柴烧陶壶128元一件',
      '黎黄陂路 C08，周六日 13:00-20:00'
    ]
  })
  assert.equal(created.mode,'assisted')
  assert.equal(created.model,'deepseek-flash')
  assert.deepEqual(created.products.map(p=>[p.name,p.price]),[['粗陶咖啡杯',68],['鹅卵石茶托',42],['柴烧陶壶',128]])
  assert.equal(created.products[0].tag,'手拉坯厚实保温')
  assert.match(created.intro,/江岸老街/)
  assert.doesNotMatch(created.intro,/全网|最好|做全的/)
  assert.equal(calls.length,1)
  assert.equal(calls[0].url,'/work/30')
  assert.equal(calls[0].body.consent,true)
  assert.equal(calls[0].body.action,'build_shop')

  // 3) 若模型试图改价（68->999）或凭空新增商品，服务端强制锁定原价与原商品清单，绝不被篡改！
  mockMode='tamper_price'
  const guarded=await call('/api/shops/generate','POST',{
    sentences:[
      '店叫泥窑小铺，我是阿陶',
      '粗陶咖啡杯68元一只，鹅卵石茶托42元一枚，柴烧陶壶128元一件',
      '黎黄陂路 C08，周六日 13:00-20:00'
    ]
  })
  assert.equal(guarded.products.length,3)
  assert.deepEqual(guarded.products.map(p=>[p.name,p.price]),[['粗陶咖啡杯',68],['鹅卵石茶托',42],['柴烧陶壶',128]])

  // 4) 自由随意口语介绍（本地死板断句无法直接切分）-> AI 理解拆解，且服务端核验价格均出自原文
  mockMode='free_speech'
  const freeText='嗨大家好，我周末在巴公房子旁 B12 摆个小摊叫做巷口糖水铺，主要是现熬糖水给大家逛街解渴，招牌桂花绿豆沙卖十五块钱一杯，还有藕粉冰粉卖18元一碗，下午两点出摊到晚上九点，自带杯能便宜两块'
  const freeShop=await call('/api/shops/generate','POST',{text:freeText,brief:true})
  assert.equal(freeShop.mode,'assisted')
  assert.equal(freeShop.name,'巷口糖水铺')
  assert.deepEqual(freeShop.products.map(p=>[p.name,p.price]),[['桂花绿豆沙',15],['藕粉冰粉',18]])
  assert.equal(freeShop.stall,'B12')

  // 5) 顾客自然问答走 /work/30，完整保留原价；医疗功效拒答绝不外发模型
  mockMode='normal'
  const qa=await call(`/api/shops/${created.slug}/ask`,'POST',{question:'粗陶咖啡杯多少钱？'})
  assert.equal(qa.mode,'assisted')
  assert.match(qa.answer,/68 元/)
  assert.match(qa.answer,/手拉坯/)
  const callsBeforeMed=calls.length
  const med=await call(`/api/shops/${created.slug}/ask`,'POST',{question:'这个杯子喝水能治失眠养生吗？'})
  assert.equal(med.mode,'offline')
  assert.equal(calls.length,callsBeforeMed,'医疗功效拒答绝不发送给 /work/30')

  // 6) 网关故障与离线模式平滑兜底本地引擎
  mockMode='fail'
  const fallbackShop=await call('/api/shops/generate','POST',{
    sentences:[
      '店叫泥窑小铺，我是阿陶',
      '粗陶咖啡杯68元一只，鹅卵石茶托42元一枚，柴烧陶壶128元一件',
      '黎黄陂路 C08，周六日 13:00-20:00'
    ]
  })
  assert.equal(fallbackShop.mode,'offline')
  assert.deepEqual(fallbackShop.products.map(p=>p.price),[68,42,128])

  const offCall=await startHttp(t,createApp({ip:null,env:{SAIG_AI_WORK_URL:workUrl,SAIG_AI_OFFLINE:'1'}}))
  const callsBeforeOff=calls.length
  const offRes=await offCall('/api/shops/generate','POST',{
    sentences:[
      '店叫巷尾手记，手工纸张',
      '书签5元、明信片10元、帆布包20元',
      '黎黄陂路A09，周末14点到20点'
    ]
  })
  assert.equal(offRes.mode,'offline')
  assert.equal(calls.length,callsBeforeOff,'离线模式绝不请求 /work/30')
})
