import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomBytes,randomUUID} from 'node:crypto'
import {copyFileSync} from 'node:fs'

async function room(t) {
  const dir=mkdtempSync(join(tmpdir(),'saig-17-'))
  const pin=String(100000+randomBytes(2).readUInt16BE())
  const {startServer}=await import('../server.mjs')
  copyFileSync(new URL('../data/menu.json',import.meta.url),join(dir,'menu.json'))
  const {server}=await startServer({port:0,host:'127.0.0.1',dataDir:dir,persist:true,adminPin:pin,quiet:true,ai:{SAIG_AI_OFFLINE:'1'}})
  t.after(()=>{server.closeAllConnections();server.close();rmSync(dir,{recursive:true,force:true})})
  const url='http://127.0.0.1:'+server.address().port+'/saig26/run/17/~review/api/'
  const call=async(path,body,status=200,auth={},method=body==null?'GET':'POST')=>{
    const r=await fetch(url+path,{method,body:body==null?undefined:JSON.stringify(body),
      headers:{'content-type':'application/json','idempotency-key':randomUUID(),...auth}})
    const data=await r.json()
    assert.equal(r.status,status,path+' '+JSON.stringify(data).slice(0,110))
    return data
  }
  return {call,pin}
}

test('设备回执、仅加严的人工接单及后厨确认，原单重试不重复出票',async t=>{
  const {call,pin}=await room(t)
  const staff={'x-admin-pin':pin}
  const guest={'x-diner-key':randomBytes(16).toString('hex')}
  await call('settings/approval',{requiresApproval:true},401,guest)
  await call('settings/approval',{requiresApproval:true},200,staff)
  const body={requestId:randomUUID(),mode:'dine',table:3,items:[{id:'egg',qty:1,unitCents:300}],clientTotalCents:300}
  const {order}=await call('orders',body,201,guest)
  assert.ok(order.awaitingApproval&&!order.ackAt)
  assert.equal(order.deviceHash,undefined)
  assert.equal(order.requestHash,undefined)
  assert.equal((await call('orders',body,200,guest)).order.id,order.id)
  await call('orders',{...body,table:5},409,guest)
  const path='orders/'+order.id
  await call(path,null,403,{'x-diner-key':randomBytes(16).toString('hex')})
  await call(path+'/ack',{},401,guest)
  await call(path+'/ack',{},409,staff)
  await call(path+'/status',{status:'cooking'},401,guest,'PATCH')
  const updated=(await call(path+'/status',{status:'cooking'},200,staff,'PATCH')).order
  assert.ok(updated.ackAt&&!updated.awaitingApproval)
  assert.equal((await call(path+'/status',{status:'cooking'},200,staff,'PATCH')).order.ackAt,updated.ackAt)
  assert.equal((await call(path,null,200,guest)).order.status,'cooking')
})
