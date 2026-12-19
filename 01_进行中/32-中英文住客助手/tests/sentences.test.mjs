import test from 'node:test'
import assert from 'node:assert/strict'
import {sentences,answerStream} from '../lib/sentence-stream.mjs'
test('中英文逐句输出保留原文、年代、引号与小数',async()=>{
 const text='江汉关大楼于1924年建成。“看钟楼！”\nNo. 3, St. James Road is 1.5 km away. Is it open?'
 const rows=sentences(text)
 assert.equal(rows.join(''),text)
 assert.equal(rows.length,4)
 const frames=[]
 await answerStream({headers:{accept:'application/x-ndjson'}},{
  writeHead(n){assert.equal(n,200)},write(s){frames.push(JSON.parse(s))},end(s){frames.push(JSON.parse(s))}
 },{lang:'zh',answer:text},()=>assert.fail())
 assert.equal(frames.at(-1).data.answer,text)
 assert.deepEqual(frames.slice(0,-1).map(x=>x.text),rows)
})
