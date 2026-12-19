import test from 'node:test'
import assert from 'node:assert/strict'
import { setup } from './http.mjs'
import { selectBoxes, mergeTiles } from '../public/street/measure.mjs'

test('街景接口不接收媒体、自由文本或未确认的请求，离线不生成',async t=>{
  const {post}=await setup(t)
  const route='/api/street/generate'
  const choice={scene:'crowd',place:'bagong',light:'day',density:'medium',consent:true}
  for(const other of [{imageBase64:'abc'},{other:{file:'reject'}},{prompt:'任意文字'},{consent:false},{place:'未知'}]){
    await post(route,{...choice,...other},400)
  }
  await post(route,choice,503)
})

test('重叠分区合并同一个目标，保留同位置的不同类物品，排除边缘残片',()=>{
  const score=new Float32Array(90*3)
  score[0]=.9;score[90+26]=.8;score[180]=.12
  const raw=selectBoxes(score,new Float32Array([.2,.1,.8,.2,.2,.1,.8,.2,.4,.1,.9,.7]))
  const half=raw.map(b=>({...b,x:b.x*2,w:b.w*2}))
  const edge={...raw[0],x:0}
  const r=mergeTiles([raw,half,[edge]],[[0,0,1,1],[0,0,.5,1],[.5,0,.5,1]])
  assert.deepEqual(r.map(x=>x.label),['行人','双肩包'])
})
