import assert from 'node:assert/strict';
import {Duplex} from 'node:stream';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {createServer} from '../server.mjs';
import {createStore} from '../lib/store.mjs';

// 让 Node 的 HTTP/1.1 解析器读写完整的报文，无需占用端口。SSE 使用同一条长连接。
function connect(server,method,url,data,owner) {
  const chunks=[];
  const stream=new Duplex({
    read(){},
    write(bytes,enc,cb){chunks.push(bytes);this.emit('part');cb();}
  });
  const contentType=typeof data==='string' && url.startsWith('/api/import/')?'text/csv':'application/json';
  const body=data===undefined?'':typeof data==='string'?data:JSON.stringify(data);
  const headers=['Host: localhost','Connection: close','Content-Type: '+contentType,'Content-Length: '+Buffer.byteLength(body)];
  if (typeof owner==='string') headers.push('Authorization: Bearer '+owner);
  else if (owner!==undefined) headers.push('X-Role: '+(owner?'owner':'customer'));
  server.emit('connection',stream);
  stream.push([method+' '+url+' HTTP/1.1',...headers,'',body].join('\r\n'));
  return {stream,read:()=>Buffer.concat(chunks).toString()};
}
export function fixture(t,options={}) {
  const dir=mkdtempSync(path.join(tmpdir(),'txj-test-'));
  let server=createServer({store:createStore(dir),...options});
  const close=()=>{server.closeStreams();server.close();};
  t.after(()=>{close();rmSync(dir,{recursive:true,force:true});});
  async function request(method,url,data,owner,expected=200) {
    const {stream,read}=connect(server,method,'/api/'+url,data,owner);
    if (!stream.writableFinished) await once(stream,'finish',{signal:AbortSignal.timeout(3000)});
    stream.destroy();
    const raw=read(), split=raw.indexOf('\r\n\r\n');
    const headers=raw.slice(0,split);
    const body=raw.slice(split+4).replace(/^[\da-f]+\r\n/i,'').replace(/\r\n0\r\n\r\n$/,'');
    assert.equal(Number(headers.split(' ')[1]),expected,method+' '+url+' '+body.slice(0,250));
    assert.match(headers,/Content-Security-Policy: default-src 'self'.*frame-ancestors 'none'/);
    if (headers.includes('text/csv') || headers.includes('image/svg+xml')) return body;
    return JSON.parse(body);
  }
  return {dir,request,
    get:(url,owner,status)=>request('GET',url,undefined,owner,status),
    post:(url,b,owner,status)=>request('POST',url,b,owner,status),
    patch:(url,b,status)=>request('PATCH',url,b,true,status),
    state:()=>request('GET','state',undefined,true),
    events:()=>connect(server,'GET','/api/events?role=customer'),
    restart(){close();server=createServer({store:createStore(dir),...options});}
  };
}
