import {readFileSync,openSync,closeSync,writeFileSync,fsyncSync,renameSync,unlinkSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {validateShape,createReference} from './audit.mjs'

// The path is selected at process startup, never by the browser.
export function draftStore(file,catalog) {
  if(!file) return null
  if(!file.endsWith('.json')) throw Error('草稿路径应以 .json 结尾')
  function validate(data) {
    validateShape(data.quote)
    if(data.reference) createReference(data.reference,catalog)
  }
  function read() {
    let data
    try {data=JSON.parse(readFileSync(file,'utf8'))}
    catch(e) {if(e.code==='ENOENT') return null; throw Error('无法读取本机草稿')}
    if(data.kind!=='quote-v1') throw Error('目标不是本工具的草稿')
    validate(data)
    return data
  }
  function save({quote,reference,revision,projectTitle,prices,budget,jobKey,publishKey,publishedId}) {
    validate({quote,reference})
    const current=read()
    if((current?.revision??null)!==(revision??null)) throw Error('草稿已更新，请先导出当前内容再读取最新草稿')
    const data={kind:'quote-v1',revision:randomUUID(),quote,reference,
      projectTitle:String(projectTitle||'').slice(0,60),
      prices:Array.isArray(prices)?prices.map(({code,name})=>({code:String(code||'').slice(0,60),name:String(name||'').slice(0,80)})):undefined,
      budget:String(budget??'').slice(0,20),jobKey,publishKey,publishedId}
    const temp=file+'.'+data.revision+'.tmp'
    const fd=openSync(temp,'wx',0o600)
    try {
      try {writeFileSync(fd,JSON.stringify(data));fsyncSync(fd)}
      finally {closeSync(fd)}
      renameSync(temp,file)
    } catch(e) {try {unlinkSync(temp)} catch {} throw e}
    return {revision:data.revision}
  }
  return {read,save}
}
