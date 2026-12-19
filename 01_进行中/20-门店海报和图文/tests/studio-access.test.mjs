import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomBytes,randomUUID} from 'node:crypto'

async function room(t) {
  const dir=mkdtempSync(join(tmpdir(),'saig-20-'))
  const pin=String(100000+randomBytes(2).readUInt16BE())
  process.env.DATA_DIR=dir
  process.env.DELIVERABLES_DIR=join(dir,'assets')
  process.env.SAIG_20_OWNER_PIN=pin
  process.env.SAIG_AI_OFFLINE='1'
  const {start}=await import('../server.mjs')
  const server=await start(0,'127.0.0.1')
  t.after(()=>{server.closeAllConnections();server.close();rmSync(dir,{recursive:true,force:true})})
  const url='http://127.0.0.1:'+server.address().port+'/saig26/run/20/~review/api/'
  const call=async(path,body,status=200,auth={},method=body==null?'GET':'POST')=>{
    const r=await fetch(url+path,{method,body:body==null?undefined:JSON.stringify(body),
      headers:{'content-type':'application/json','idempotency-key':randomUUID(),...auth}})
    const data=await r.json()
    assert.equal(r.status,status,path+' '+JSON.stringify(data).slice(0,110))
    return data
  }
  return {call,pin}
}

test('手机只读、违禁拦截、保存幂等与多端冲突保护',async t=>{
  const {call,pin}=await room(t)
  const {token}=await call('owner/session',{pin})
  const owner={authorization:'Bearer '+token,'idempotency-key':'poster-retry'}
  const guest={'x-store-role':'customer'}
  const {meta}=await call('copy',null,200,guest)
  await call('ai/judgements',null,401)
  const body={expectedRev:meta.rev,patch:{poster1:{titleB:'今日面香'}}}
  await call('copy',body,403,guest,'PATCH')
  await call('copy',body,401,{},'PATCH')
  await call('copy',{patch:{poster1:{titleB:'最正宗，养胃'}}},422,owner,'PATCH')
  const next=await call('copy',body,200,owner,'PATCH')
  assert.equal(next.rev,meta.rev+1)
  const replay=await call('copy',body,200,owner,'PATCH')
  assert.ok(replay.replayed)
  assert.equal(replay.rev,next.rev)
  await call('copy',{...body,patch:{}},409,owner,'PATCH')
  await call('copy',body,409,{...owner,'idempotency-key':'another'},'PATCH')
  const publicView=await call('copy',null,200,guest)
  assert.equal(publicView.copy.poster1.titleB,'今日面香')
  assert.equal(publicView.meta.write,undefined)
  await call('owner/session',null,200,owner,'DELETE')
  await call('copy/reset',{},401,owner)
})
