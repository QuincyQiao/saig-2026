// 输入、听写、按住说话、连续对话和逐句播报共用一次会话。
;(function(){
  'use strict'
  const icons={
    mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3"/>',
    call:'<path d="M4 3h4l2 5-3 2a15 15 0 0 0 7 7l2-3 5 2v4c0 1-1 2-2 2A19 19 0 0 1 2 5c0-1 1-2 2-2Z"/>',
    on:'<path d="M3 9h4l5-4v14l-5-4H3ZM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14"/>',
    off:'<path d="M3 9h4l5-4v14l-5-4H3ZM16 9l6 6M22 9l-6 6"/>'
  }
  const ico=k=>'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[k]+'</svg>'
  function paint(button,key,label,pressed){
    button.setAttribute('aria-label',label);button.title=label
    button.innerHTML=ico(key);button.type='button'
    if(pressed!=null)button.setAttribute('aria-pressed',String(pressed))
  }
  const newBtn=()=>document.createElement('button')
  const clean=s=>String(s||'').replace(/\b[a-f0-9]{48,}\b/ig,'').replace(/\b[A-Z]{2,}_[A-Z_]+\b/g,'').replace(/(?:deepseek|gpt|gemini|qwen|astra|local-reasoning|byok|claude)[\s_.\w-]*|\d+\s*(?:ms|毫秒)|模型|引擎/gi,'').replace(/[\x00-\x1f*_#`]/g,' ').trim()
  function setup({input,mic,before,notice,send,authorize,group,onCall}){
    if(!input)return null
    const parent=group||mic?.parentElement||before?.parentElement
    if(!parent)return null
    if(parent._conversation)return parent._conversation
    const voice=document.createElement('span');voice.className='talk-control'
    parent.insertBefore(voice,mic||before||null)
    mic=mic||newBtn()
    const call=newBtn(),sound=newBtn(),hint=document.createElement('span')
    hint.setAttribute('role','status');hint.className='talk-hint';hint.hidden=true
    voice.append(mic,call,sound,hint)
    let callSession=null
    let muted=false,live=false,rec=null,waiting=false,writing=false,turn=0,down=null,next=null
    let active=false,parts='',speaking=0,last=''
    const sr=window.SpeechRecognition||window.webkitSpeechRecognition
    const synth=window.speechSynthesis
    const status=msg=>{hint.hidden=!msg;hint.textContent=msg||''}
    function buttons(){
      paint(mic,'mic','轻点听写，按住说话，左滑取消，右滑转为文字',Boolean(rec))
      paint(call,'call',live?'结束通话':'实时语音通话',live)
      paint(sound,muted?'off':'on',muted?'开启播报':'关闭播报',!muted)
      voice.classList.toggle('calling',live)
      voice.classList.toggle('listening',Boolean(rec))
    }
    function silence(){
      turn++;parts='';last='';speaking=0
      if(active)synth?.cancel()
      active=false
    }
    function resume(){
      clearTimeout(next)
      if(!live||rec||waiting||speaking||writing||document.hidden)return
      if(callSession){callSession.ready();return}
      next=setTimeout(()=>{if(live&&!rec&&!waiting&&!speaking)listen('call')},290)
    }
    function speak(sentence){
      const value=clean(sentence)
      if(!/[\p{L}\p{N}]/u.test(value)||value===last||muted||!synth||!window.SpeechSynthesisUtterance||document.hidden)return
      last=value;active=true
      const request=new SpeechSynthesisUtterance(value.slice(0,240)),token=turn
      request.lang='zh-CN';request.rate=1.04
      const local=synth.getVoices().find(v=>v.localService&&/^zh[-_](?:CN|Hans)/i.test(v.lang))
      if(local)request.voice=local
      speaking++
      request.onstart=()=>{if(token===turn&&live)status('正在播报 · 轻点麦克风可打断')}
      request.onend=request.onerror=()=>{if(token!==turn)return;speaking=Math.max(0,speaking-1);if(!speaking){active=false;resume()}}
      try{synth.speak(request)}catch{request.onerror()}
    }
    // 可直接接收分片。遇到首个完整句子就进入浏览器语音队列。
    function write(delta,final=false){
      parts+=String(delta||'')
      let match
      while((match=parts.match(/^[\s\S]*?[。！？!?；\n]/))){
        speak(match[0]);parts=parts.slice(match[0].length)
      }
      if(final){speak(parts);parts='';writing=false;resume()}
    }
    const start=()=>{silence();writing=true}
    const finish=text=>write(text,true)
    function stop(){
      const current=callSession;callSession=null
      clearTimeout(next);live=false;current?.end();down=null;waiting=false;writing=false
      silence()
      if(rec){rec.cancelled=true;try{rec.abort()}catch{}rec=null}
      status('');buttons()
    }
    async function dispatch(text){
      waiting=true;status('正在处理…')
      try{await (live&&onCall?onCall(text):send(text))}
      catch(e){notice(e.message||'发送未完成，请重试')}
      finally{waiting=false;if(!live)status('');resume()}
    }
    function listen(mode){
      if(!sr){stop();return notice('当前浏览器暂不能使用听写，可以直接输入文字。')}
      if(rec||waiting)return
      if(authorize&&!authorize()){stop();return}
      silence();writing=false
      const r=new sr(),base=input.value
      rec=r;r.lang='zh-CN';r.interimResults=true;r.continuous=false;r.mode=mode
      let spoken='',cancelled=false,ended=false
      const show=value=>{input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}))}
      const process=()=>{
        if(!ended||r.mode==='holding'||rec!==r)return
        rec=null;buttons();status('')
        const words=spoken.trim()
        if(cancelled||r.cancelled||r.mode==='cancel'){show(base);resume();return}
        if(!words){show(base);if(live)stop();notice('没有听清，请再试一次。');return}
        if(r.mode==='dictate'){show(base+words);input.focus();return}
        show(base+words);dispatch(input.value)
      }
      r.onresult=e=>{
        if(rec!==r||r.cancelled)return
        spoken=Array.from(e.results).map(x=>x[0]?.transcript||'').join('')
        if(r.mode!=='cancel')show(base+spoken)
      }
      r.onerror=e=>{
        if(rec!==r||r.cancelled)return
        cancelled=true;live=false;r.mode='cancel'
        notice(e.error==='not-allowed'?'未获得麦克风权限，请改用文字输入。':'语音暂不可用，已保留原有文字。')
      }
      r.onend=()=>{r.ended=true;ended=true;process()}
      r.finish=mode=>{r.mode=mode;if(ended)process();else if(mode==='cancel'){r.cancelled=true;show(base);try{r.abort()}catch{}}else try{r.stop()}catch{}}
      try{r.start();status(mode==='call'?'通话中 · 请说话':'正在听写…');buttons()}
      catch{stop();notice('麦克风未能启动，可以直接输入。')}
    }
    mic.addEventListener('pointerdown',e=>{
      if(e.button!==0||waiting)return
      if(callSession){e.preventDefault();callSession.interrupt();return}
      e.preventDefault()
      if(rec&&!live){rec.finish('dictate');return}
      if(rec){rec.cancelled=true;try{rec.abort()}catch{}rec=null}
      const x=e.clientX,id=e.pointerId
      try{mic.setPointerCapture(id)}catch{}
      const point=down={id,x,mode:'dictate'}
      listen('holding')
      point.timer=setTimeout(()=>{if(down===point&&rec){point.mode='send';status('松开发送 · 左滑取消 · 右滑转文字')}},340)
    })
    mic.addEventListener('pointermove',e=>{
      if(!down||down.id!==e.pointerId||!rec)return
      const dx=e.clientX-down.x
      if(Math.abs(dx)>36||down.mode!=='dictate'){
        clearTimeout(down.timer)
        down.mode=dx<-36?'cancel':dx>36?'dictateEnd':'send'
        status(down.mode==='cancel'?'松开取消':down.mode==='dictateEnd'?'松开转为文字':'松开发送 · 左滑取消 · 右滑转文字')
      }
    })
    function release(e){
      if(!down||down.id!==e.pointerId)return
      clearTimeout(down.timer)
      const mode=down.mode;down=null
      if(!rec)return
      if(e.type==='pointercancel'){rec.finish('cancel');return}
      if(mode==='dictate'){
        rec.mode='dictate'
        if(rec.onend&&rec.ended)rec.finish('dictate')
        return
      }
      rec.finish(mode==='dictateEnd'?'dictate':mode)
    }
    mic.addEventListener('pointerup',release);mic.addEventListener('pointercancel',release)
    mic.addEventListener('click',e=>{if(e.detail===0&&!rec){if(callSession)callSession.interrupt();else listen('dictate')}})
    mic.addEventListener('contextmenu',e=>e.preventDefault())
    call.onclick=()=>{
      if(live){stop();return}
      stop()
      if(authorize&&!authorize())return
      live=true;muted=false;buttons()
      if(window.SaigVoiceCall?.openBusinessCall){
        callSession=window.SaigVoiceCall.openBusinessCall({
          status,present:()=>call.isConnected&&live,
          busy:()=>waiting,ownsPlayback:()=>!!(speaking||writing||waiting),
          interrupt:silence,
          onWords:async text=>{
            if(authorize&&!authorize()){stop();return}
            if(!onCall)return dispatch(text)
            waiting=true
            try{await onCall(text)}
            finally{waiting=false;resume()}
          },
          onEnd:line=>{if(live){callSession=null;stop();if(line)notice(line)}}
        })
      }
      if(!callSession)listen('call')
    }
    sound.onclick=()=>{muted=!muted;if(muted)silence();buttons();resume()}
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
    window.addEventListener('pagehide',stop)
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&live)stop()})
    const out={write,start,finish,stop}
    parent._conversation=out;buttons()
    return out
  }
  window.SaigDialogue={setup,clean}
})()

// 仅在展厅未注入对话时加载同站作品导览，分屏里的子页面共用外层入口。
if (typeof window !== 'undefined' && window.self === window.top &&
    window.location?.pathname?.startsWith('/saig26/') &&
    new URLSearchParams(window.location.search).get('embed') !== '1') {
  const mountExhibitGuide = () => {
    if (document.querySelector('script[src*="/saig26/ai-chat.js"]')) return;
    import('/saig26/ai-chat-profiles.js?v=20261219i').then(() => window.SAIG_CHAT_PROFILES.installGuide()).catch(() => {});
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountExhibitGuide, { once: true });
  else mountExhibitGuide();
}
