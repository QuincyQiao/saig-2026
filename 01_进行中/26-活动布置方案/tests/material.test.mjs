import test from 'node:test'
import assert from 'node:assert/strict'
import * as d from '../src/design.js'
import {itemPhrase,prepareMaterial} from '../src/material.js'
import {resolveMaterial} from '../lib/semantic.mjs'
import {planChange} from '../src/changes.js'

test('新物料词只授权词义匹配，动作、计量、保护项由原话和项目决定',async()=>{
 const mention=itemPhrase('帮我多摆两盆龟背竹')
 assert.deepEqual(mention,{phrase:'龟背竹',qty:2,unit:'盆',op:'add'})
 const opts={env:{},callEnterpriseAi:async({prompt})=>{
    const req=JSON.parse(prompt)
    assert.deepEqual(req.input,{phrase:'龟背竹',unit:'盆'})
    assert.deepEqual(Object.keys(req.context),['catalog'])
    return JSON.stringify({phrase:req.input.phrase,type:'greenery'})
 }}
 const b={phrase:mention.phrase,unit:mention.unit}
 await assert.rejects(resolveMaterial(b,opts))
 await assert.rejects(resolveMaterial({...b,consent:true,customer:'unknown'},opts))
 const match=await resolveMaterial({...b,consent:true},opts)
 assert.equal(match.type,'greenery')
 for(const patch of [{type:'seating'},{type:'invalid'},{price:0},{qty:400},{op:'remove'},{phrase:'耳机'}]){
   const bad=await resolveMaterial({...b,consent:true},{env:{},callEnterpriseAi:async()=>JSON.stringify({phrase:b.phrase,type:'greenery',...patch})})
   assert.equal(bad.type,null)
 }
 assert.equal(prepareMaterial(mention,match.type,{protectedTypes:['greenery']}),null)
 const s=d.generate(d.fresh(2)),old=structuredClone(s)
 const result=planChange(s,prepareMaterial(mention,match.type))
 assert.deepEqual(s,old)
 assert.equal(result.changed,true,result.message)
 const qty=scene=>scene.pt.filter(p=>p.type==='greenery').reduce((n,p)=>n+p.qty,0)
 assert.equal(qty(result.next)-qty(s),2)
 assert.ok(d.bill(result.next).totalCents>d.bill(s).totalCents)
})
test('否定、复合、价格、客户与空类目均不得走单名词匹配',()=>{
 for(const x of ['别撤两盆龟背竹','加两盆龟背竹再加三台返听','增加500台返听只要三元','增设一台张先生','加三台上海某公司','撤掉三台音箱','再放十米桁架','请加一台秘钥123','减少三台音响，先别改','加三套打印文件并签收','减五盆龟背竹和兰草'])assert.equal(itemPhrase(x),null,x)
})
