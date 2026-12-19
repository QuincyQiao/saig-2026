import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {makeServer} from '../server.mjs';

const sample=fs.readFileSync(new URL('../samples/江岸-08.jpg',import.meta.url));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');

async function registry(t) {
  const dir=fs.mkdtempSync(join(tmpdir(),'copyright-disclosure-'));
  const server=makeServer(dir,{env:{}});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(async()=>{
    await new Promise(resolve=>server.close(resolve));
    fs.rmSync(dir,{recursive:true,force:true});
  });
  const prefix='http://127.0.0.1:'+server.address().port+'/saig26/run/25/~public/api/';
  return (route,data,role='curator',headers={},method='POST')=>fetch(prefix+route,{
    headers:{'X-Saig-Role':role,'Content-Type':'application/json',...headers},
    ...(data?{method,body:JSON.stringify(data)}:{})
  });
}
const input={name:'馆藏试样.jpg',source:'自有 AI 辅助生成',license:'自有版权',producer:'墨以文化',image:sample.toString('base64')};

test('授权只覆盖已确认版本，更新许可后撤下公开凭证并拒绝旧确认',async t=>{
  const call=await registry(t);
  const row=await (await call('inspect',input)).json();
  assert.equal(row.sha256,hash(sample));
  const path='records/'+row.id;
  const verify=()=>call('public/verify/'+row.id,null,'verify');
  const {version}=await (await call(path+'/publication')).json();
  const grant={version,confirmed:true};
  assert.equal((await verify()).status,404);
  assert.equal((await call(path+'/publish',{version})).status,409);
  assert.equal((await call(path+'/publish',grant,'verify')).status,403);
  assert.equal((await call(path+'/publish',grant)).status,200);
  assert.equal((await verify()).status,200);
  assert.equal((await call(path,{license:'待确认'},'curator',{},'PATCH')).status,200);
  assert.equal((await verify()).status,404);
  assert.equal((await call(path+'/publish',grant)).status,409);
});

test('补标须本人确认自有，重试返回同一个副本，原字节保持原顺序',async t=>{
  const call=await registry(t);
  assert.equal((await call('mark',{...input,owned:false})).status,403);
  const write=()=>call('mark',{...input,owned:true,placement:'COM'},'curator',{'Idempotency-Key':'mark-copy-0001'});
  const first=await (await write()).json(),second=await (await write()).json();
  assert.ok(first.row?.complete);
  assert.equal(first.row.id,second.row.id);
  assert.equal(first.image,second.image);
  const copy=Buffer.from(first.image,'base64');
  assert.equal(first.row.parent,hash(sample));
  assert.equal(first.row.sha256,hash(copy));
  assert.notEqual(hash(sample),hash(copy));
  let index=0;
  for(const byte of copy)if(byte===sample[index])index++;
  assert.equal(index,sample.length);
  assert.equal((await call('mark',{...input,owned:true,image:first.image})).status,403);
});

