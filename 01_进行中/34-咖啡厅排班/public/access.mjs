import {parseCommand} from './commands.mjs'
export {commands} from './commands.mjs'
export function interpret(words,run) {
  const command=parseCommand(words)
  if(!command) throw Error('没有识别到口令，请使用下方示例')
  return run(command.op,command)
}
export function largeMode(root,button,on) {
  root.classList.toggle('large',on)
  button.setAttribute('aria-pressed',String(on))
}
let aiRun=0,aiAudio=null,aiUrl=''
export function stopSpeak(env) {
  aiRun+=1
  try{env?.saigTTS?.stop?.()}catch{}
  if(aiAudio){try{aiAudio.pause();aiAudio.removeAttribute('src');aiAudio.load()}catch{}}
  if(aiUrl){try{env?.URL?.revokeObjectURL?.(aiUrl)}catch{};aiUrl=''}
  try{env?.speechSynthesis?.cancel?.()}catch{}
}
function browserSpeak(env,text,bypassAi=false) {
  if(!env.speechSynthesis||!env.SpeechSynthesisUtterance) throw Error('浏览器未提供语音朗读，请使用系统读屏')
  const utterance=new env.SpeechSynthesisUtterance(text)
  utterance.lang='zh-CN'
  if(bypassAi)utterance._saigBypassAi=true
  const voices=env.speechSynthesis.getVoices?.()??[]
  const local=voices.find(v=>v.localService&&/^zh/i.test(v.lang))
  if(local)utterance.voice=local
  else if(voices.length)throw Error('未找到本机中文语音，请检查语音包或使用系统读屏')
  env.speechSynthesis.cancel()
  env.speechSynthesis.speak(utterance)
  return utterance
}
export function speak(env,text) {
  const clean=String(text??'').trim()
  if(env?.saigTTS?.available) {
    const handle={text:clean,onerror:null,cancel(){stopSpeak(env)}}
    env.saigTTS.speak(clean,{
      lang:'zh',role:'warm',rate:0,playbackRate:1,endpoint:'./api/tts',
      onError:ev=>{handle.onerror?.(ev||{error:'synthesis-failed'})}
    })
    return handle
  }
  if(typeof env?.Audio==='function'&&typeof env?.fetch==='function'&&typeof env?.URL?.createObjectURL==='function') {
    stopSpeak(env)
    const runId=aiRun
    const handle={text:clean,onerror:null,cancel(){stopSpeak(env)}}
    if(!clean)return handle
    env.fetch('./api/tts',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({text:clean.slice(0,560),lang:'zh',role:'warm',rate:0})
    }).then(async res=>{
      if(runId!==aiRun)return
      if(!res.ok||!String(res.headers.get('content-type')||'').includes('audio'))throw Error('fallback')
      const blob=await res.blob()
      if(runId!==aiRun||!blob||blob.size<128)throw Error('fallback')
      if(!aiAudio)aiAudio=new env.Audio()
      aiUrl=env.URL.createObjectURL(blob)
      aiAudio.src=aiUrl
      await aiAudio.play()
    }).catch(()=>{
      if(runId!==aiRun)return
      try{
        const u=browserSpeak(env,clean,true)
        u.onerror=ev=>handle.onerror?.(ev)
      }catch(err){handle.onerror?.({error:err.message})}
    })
    return handle
  }
  return browserSpeak(env,text,false)
}
export function listen(env,onText,fail,browserMode=false) {
  const Recognition=env.SpeechRecognition||env.webkitSpeechRecognition
  if(!Recognition) throw Error('此浏览器不支持麦克风识别，请模拟口令')
  const rec=new Recognition()
  rec.lang='zh-CN'
  rec.interimResults=false
  if(!browserMode){
    if(!('processLocally' in rec)) throw Error('浏览器不支持离线识别，请选择浏览器识别或模拟口令')
    rec.processLocally=true
  }
  rec.onresult=event=>onText(event.results[0][0].transcript)
  rec.onerror=()=>fail('未能识别，请检查麦克风权限和中文语音包，或使用模拟口令')
  rec.start()
  return rec
}
