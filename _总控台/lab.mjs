// 每请求一个短生命周期进程，只导入白名单内作品，在随机回环端口运行原有 HTTP 服务。
import { createServer } from 'node:http'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { projects, valid, describe } from './static/examples.mjs'
import { integrated } from './lab_suites.mjs'
import { community } from './lab_community.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const handlers = {...integrated, ...community}
function projectDir(id) {
  const dir = join(root, id.startsWith('T') ? '09_整合软件' : '01_进行中')
  const match = readdirSync(dir, {withFileTypes:true}).filter(d=>d.isDirectory() && d.name.startsWith(id+'-'))
  if (match.length !== 1) throw new Error('找不到唯一的项目目录')
  return join(dir,match[0].name)
}
function create(api, code, dataDir, clock) {
  switch (code) {
    case 'T01': return api.createServerApp({dataDir})
    case 'T02': case 'T03': case 'T04': return api.createServer({dataDir})
    case '30': return createServer(api.createApp({dataDir,ip:null}))
    case '34': return createServer(api.handler(api.persistent(dataDir, clock),{dataDir}))
    default: {
      const app = api.createAppServer({dataDir})
      return app.server || app
    }
  }
}
class CheckFailure extends Error {}
export async function run({id, value}, debug=false) {
  const project = projects.find(p => p.examples.some(e => e.id===id))
  const scenario = project?.examples.find(e => e.id===id)
  if (!scenario || !valid(scenario.field,value)) return {invalid:true,error:'范例或参数不在可用范围内'}
  const dataDir = mkdtempSync(join(tmpdir(),'saig-lab-'))
  // 生产环境下 Python 只传白名单环境变量。命令行复测也一律禁用外部服务。
  for (const k of Object.keys(process.env)) if (/SOCKET|WEBHOOK|API_KEY|_TOKEN|_URL|ENTERPRISE_LOCK/.test(k)) delete process.env[k]
  Object.assign(process.env,{DATA_DIR:dataDir, SAIG_DATA_DIR:dataDir, T02_DATA_DIR:dataDir, CAPSULE_DATA_DIR:dataDir, SAIG_AI_OFFLINE:'1'})
  const results = []
  let server, lastRoute = ''
  try {
    const folder = projectDir(project.id)
    const load = name => import(pathToFileURL(join(folder,name)).href)
    let now = Date.parse('2026-12-18T09:00:00+08:00')
    server = create(await load('server.mjs'),project.id,dataDir,()=>now)
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    const base = 'http://127.0.0.1:'+server.address().port+'/api/'
    async function request(route, body, headers={}, status=200, method=body===undefined?'GET':'POST') {
      lastRoute = route.split(/[/?]/)[0]
      const res = await fetch(base+route, {method, redirect:'error', headers:{'Content-Type':'application/json',...headers},
        body:JSON.stringify(body), signal:AbortSignal.timeout(9000)})
      const data = await res.text()
      if (res.status!==status) {
        if(debug) console.error(route,res.status,data.slice(0,180))
        throw new CheckFailure(`${lastRoute} 接口返回 HTTP ${res.status}，预期 ${status}`)
      }
      return res.headers.get('content-type')?.includes('json') ? JSON.parse(data) : data
    }
    function check(condition, detail) {
      if (!condition) throw new CheckFailure(detail || '实测与预期不一致')
      results.push({ok:true, detail})
    }
    await handlers[project.id]({id,x:value,scenario,text:describe(scenario,value),request,check,load,
      secret:()=>randomBytes(16).toString('hex'),advance:ms=>{now+=ms}})
    if(results.length!==scenario.steps.length) throw new Error('步骤数不一致')
  } catch (error) {
    if(debug) console.error(id,error.stack)
    const detail = error instanceof CheckFailure ? error.message : error.name==='TimeoutError' ? '接口响应超时' :
      (lastRoute ? lastRoute+' 返回结构与范例不匹配，请检查项目版本' : '未能载入本机项目，请检查项目文件和运行环境')
    results.push({ok:false,detail})
  } finally {
    try {
      if(server?.listening) {
        server.closeAllConnections()
        await new Promise(resolve=>server.close(resolve))
        await server.idle?.()
      }
    } finally { rmSync(dataDir,{recursive:true,force:true}) }
  }
  return {id,value,ok:results.length===scenario.steps.length && results.every(r=>r.ok),results}
}

if (process.argv[1] && realpathSync(process.argv[1])===fileURLToPath(import.meta.url)) {
  const raw = readFileSync(0,'utf8')
  const result = await run(JSON.parse(raw),process.argv.includes('--debug'))
  process.stdout.write(JSON.stringify(result))
}
