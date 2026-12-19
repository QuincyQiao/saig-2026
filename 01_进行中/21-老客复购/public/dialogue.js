// Shared by the isolated shops. Business actions stay in each form's normal submit handler.
// Verbatim model streams are never read out loud before the domain's own compliance check.
const turns=new Map();
let listening=null, speaking=null, sequence=0, stream=null;
const textOf=t=>String(t||'').replace(/同胞\d{2}-/g,'').replace(/https?:\/\/\S+|(?:sha256:?)?\b[0-9a-f]{20,}\b|\b[A-Z]+(?:_[A-Z0-9]+)+\b|\b\d+\s*ms\b|(?:deepseek|gemini|astra|gpt[-\w]*|minimax)(?:[-.\w]+)?/gi,'').replace(/\s+/g,' ').replace(/。{2,}/g,'。').trim();
const icons={
  mic:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8"/>',
  speaker:'<path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14"/>',
  quiet:'<path d="M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5"/>',
  phone:'<path d="M5 3h3l2 5-2 2a15 15 0 0 0 6 6l2-2 5 2v3a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  stop:'<rect x="5" y="5" width="14" height="14" rx="2"/>'
};
const label=(btn,icon,text)=>{btn.innerHTML=`<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9" aria-hidden="true">${icons[icon]}</svg><span>${text}</span>`;};
function stopAudio(){
  sequence++;
  if(!speaking)return;
  speaking=null;
  stream?.stop();stream=null;
  try{window.saigTTS?.stop();window.speechSynthesis?.cancel();}catch{}
}
function readChunk(sentence){
  if(window.saigTTS?.speak) return Promise.resolve(window.saigTTS.speak(sentence,{lang:'zh-CN',queue:true})).catch(()=>false);
  if(!window.speechSynthesis || !window.SpeechSynthesisUtterance) return Promise.resolve(false);
  return new Promise(resolve=>{
    const u=new SpeechSynthesisUtterance(sentence);
    u.lang='zh-CN';u.onend=()=>resolve(true);u.onerror=()=>resolve(false);
    try{window.speechSynthesis.speak(u);}catch{resolve(false);}
  });
}
function setText(t,value){
  const input=t.field;
  input.value=value.slice(0,input.maxLength>0?input.maxLength:2048);
  input.dispatchEvent(new Event('input',{bubbles:true}));
}
function paint(t){
  t.mic.setAttribute('aria-pressed',String(!!t.record));
  t.mic.classList.toggle('talk-active',!!t.record);
  t.call.setAttribute('aria-pressed',String(t.live));
  t.read.setAttribute('aria-pressed',String(t.audio));
  label(t.call,t.live?'stop':'phone',t.live?'挂断':'通话');
  label(t.read,t.audio?'speaker':'quiet',t.audio?'播报开':'播报关');
}
function close(t,tip=''){
  clearTimeout(t.next);
  t.live=false;t.down=null;
  if(listening===t) listening=null;
  if(speaking===t)stopAudio();
  const x=t.record;
  t.record=null;
  if(x){
    try{x.rec.abort();}catch{}
    setText(t,x.base);
  }
  t.tip.textContent=tip;
  paint(t);
}
function listen(t,kind){
  if(t.record)return;
  if(t.busy?.()){if(t.live)close(t,'请等本次处理完成再继续');return;}
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  const sdk=!t.local?.() && window.SaigVoiceCall?.startDictation ? window.SaigVoiceCall : null;
  if(!SR&&!sdk){close(t,'此设备无法听写，可直接输入文字。');return;}
  if(listening&&listening!==t)close(listening);
  stopAudio();
  listening=t;
  let rec;
  try{
    rec=sdk?{}:new SR();
    if(t.local?.()){
      if(!('processLocally' in rec))throw Error();
      rec.processLocally=true;
    }
  }catch{close(t,'本机暂不支持离线听写，可输入文字，或选择浏览器识别。');return;}
  const x=t.record={rec,base:t.field.value,kind,mode:kind==='call'?'send':'edit',value:'',ended:false};
  t.tip.textContent=kind==='call'?'通话中，说完一句会自动提交。':kind==='hold'?'松开发送 · 左滑取消 · 右滑转文字':'正在听写，轻点麦克风结束。';
  paint(t);
  rec.lang='zh-CN';rec.interimResults=true;rec.continuous=false;
  rec.onresult=e=>{
    if(t.record!==x)return;
    x.value=Array.from(e.results,r=>r[0]?.transcript||'').join('').trim();
    setText(t,[x.base,x.value].filter(Boolean).join(' '));
  };
  rec.onerror=e=>{
    if(t.record!==x)return;
    const msg=e.error==='not-allowed'?'麦克风未获授权，可直接打字。':'没有听清，请重试或输入文字。';
    close(t,msg);
  };
  const finish=x.finish=()=>{
    x.ended=true;
    if(t.record!==x || t.down)return;
    t.record=null;
    if(!t.live)listening=null;
    paint(t);
    if(!x.value){close(t,'没有听清，本次未提交。');return;}
    if(x.mode==='send'){
      if(t.busy?.()){close(t,'请核对文字后手动提交。');return;}
      t.tip.textContent=t.live?'通话中，正在处理…':'';
      t.send();
    }else{
      t.tip.textContent='已转文字，核对后发送。';
      t.field.focus({preventScroll:true});
    }
  };
  rec.onend=finish;
  try{
    if(!sdk){rec.start();return;}
    sdk.unlockAudioSync?.();
    const receive=transcript=>rec.onresult({results:[[{transcript}]]});
    const input=sdk.startDictation({
      mode:'auto', continuous:false,autoStopOnSilence:true,lang:'zh',
      appId:location.pathname.match(/\/saig26\/(?:run|suite)\/(\w+)/)?.[1],
      onInterim:receive,onFinal:text=>{receive(text);finish();},onError:rec.onerror,
      onState:state=>{if(state==='recognizing'&&t.record===x)t.tip.textContent='正在转文字…';}
    });
    rec.stop=()=>input.stop();rec.abort=()=>input.cancel();
  }catch{close(t,'无法开启麦克风，请检查权限后重试。');}
}
function mount(name,opts){
  if(!opts.host?.append||!opts.field||!document.createElement)return;
  const existing=turns.get(name);
  if(existing?.field===opts.field && existing.tools.isConnected)return existing;
  const tools=document.createElement('div');
  tools.className='talk-tools';
  tools.innerHTML='<div class="talk-buttons"><button type="button" data-talk="call"></button><button type="button" data-talk="read"></button></div><span class="talk-tip" role="status"></span>';
  const buttons=tools.firstElementChild;
  const mic=opts.mic||document.createElement('button');
  if(!opts.mic){mic.type='button';label(mic,'mic','听写');buttons.prepend(mic);}
  mic.dataset.talk='mic';
  mic.title='轻点听写，长按松开发送，左滑取消，右滑转文字';
  mic.setAttribute('aria-label',mic.title);
  const t=existing||{name,live:false,audio:true};
  turns.set(name,t);
  const old=t.tip?.textContent;
  Object.assign(t,opts,{mic,tools,tip:tools.lastElementChild,call:tools.querySelector('[data-talk=call]'),read:tools.querySelector('[data-talk=read]')});
  t.tip.textContent=old||'';
  opts.host.append(tools);
  addConversation(buttons);
  paint(t);
  t.read.onclick=()=>{
    t.audio=!t.audio;
    if(!t.audio && speaking===t)stopAudio();
    if(!t.audio && t.live && !t.record)close(t,'播报已关，通话已结束。');
    paint(t);
  };
  t.call.onclick=()=>{
    if(t.live){close(t,'通话已结束');return;}
    if(t.record)close(t);
    if(t.field.value.trim()){t.tip.textContent='输入框里还有文字，请先发送或清空。';return;}
    t.live=true;t.audio=true;listen(t,'call');
  };
  const cancel=()=>{t.down=null;close(t,'已取消，未发送。');};
  mic.oncontextmenu=e=>e.preventDefault();
  mic.onpointerdown=e=>{
    if(e.button!==0 || !e.isPrimary)return;
    e.preventDefault();
    if(t.record){
      if(t.live)close(t,'通话已结束');
      else try{t.record.rec.stop();}catch{cancel();}
      return;
    }
    if(t.live)close(t);
    t.down={at:performance.now(),x:e.clientX,id:e.pointerId};
    try{mic.setPointerCapture(e.pointerId);}catch{}
    listen(t,'hold');
  };
  mic.onpointermove=e=>{
    if(!t.down||!t.record)return;
    const dx=e.clientX-t.down.x;
    t.tip.textContent=dx<-45?'松开取消':dx>45?'松开转文字':'松开发送 · 左滑取消 · 右滑转文字';
  };
  mic.onpointerup=e=>{
    const down=t.down,x=t.record;
    t.down=null;
    if(!down||!x)return;
    const dx=e.clientX-down.x;
    if(dx<-45){cancel();return;}
    const tap=performance.now()-down.at<350 && dx<45;
    x.mode=tap||dx>45?'edit':'send';
    if(x.ended)x.finish();
    else if(tap)t.tip.textContent='正在听写，轻点麦克风结束。';
    else try{x.rec.stop();}catch{cancel();}
  };
  mic.onpointercancel=cancel;
  mic.onclick=e=>{
    e.preventDefault();e.stopPropagation();
    if(e.detail!==0)return;
    if(t.record){try{t.record.rec.stop();}catch{cancel();}}
    else listen(t,'edit');
  };
  return t;
}
// The next utterance is queued as each complete, validated sentence becomes visible.
function answer(name,text,target){
  const t=turns.get(name);
  const clean=textOf(text), chunks=clean.match(/[^。！？！；\n]+[。！？；]*/g)||[];
  if(!t||!chunks.length)return;
  if(t.record)close(t);
  stopAudio();
  const turn=sequence, pending=[];
  if(target)target.textContent='';
  if(t.audio){
    speaking=t;
    if(window.SaigVoiceCall?.createStreamSpeaker) {
      try{
        let finish;
        const done=new Promise(resolve=>{finish=resolve;});
        stream=window.SaigVoiceCall.createStreamSpeaker({
          lang:'zh',role:'warm',rate:0,onEnd:meta=>finish(!meta?.interrupted),onError:()=>finish(false)
        });
        pending.push(done);
      }catch{stream=null;}
    }
  }
  let at=0;
  const step=()=>{
    if(turn!==sequence){if(target?.isConnected)target.textContent=clean;return;}
    const chunk=chunks[at++];
    if(target?.isConnected)target.textContent+=chunk;
    if(t.audio){
      if(stream)stream.push(chunk);
      else pending.push(readChunk(chunk));
    }
    if(at<chunks.length){setTimeout(step,Math.min(340,55+chunk.length*8));return;}
    if(t.audio)stream?.finish();
    Promise.all(pending).then(results=>{
      if(turn!==sequence)return;
      speaking=null;stream=null;
      if(t.live && results.includes(false)){close(t,'未能播放语音，已结束通话。可查看文字回复。');return;}
      if(t.live && t.tools.isConnected && !document.hidden){
        t.next=setTimeout(()=>{if(t.live&&!t.record&&!t.field.value.trim())listen(t,'call');else if(t.live)close(t);},280);
      }else t.tip.textContent='';
    });
  };
  step();
}
function end(){for(const t of turns.values())if(t.live||t.record||speaking===t)close(t);}
window.addEventListener?.('pagehide',end);
document.addEventListener('visibilitychange',()=>{if(document.hidden)end();});
document.addEventListener('keydown',e=>{if(e.key==='Escape')end();});
window.ShopTalk={mount,answer,end,ready:name=>turns.has(name),close:name=>{if(turns.has(name))close(turns.get(name));},active:name=>turns.get(name)?.live};


// The site optionally mounts its streaming assistant after the app has rendered.
// Keep that drawer reachable from the same composer, clear of payments and consent.
function siteConversation(){
  if (window.saigAiChat) return window.saigAiChat;
  try {
    if (window.parent!==window && window.parent.location.pathname===location.pathname)
      return window.parent.saigAiChat;
  } catch { return null; }
}
function addConversation(host) {
  const chat=siteConversation();
  if (!host || !chat?.open || host.querySelector('[data-talk=more]')) return;
  const b=document.createElement('button');
  b.type='button';b.dataset.talk='more';b.textContent='更多问答';
  b.setAttribute('aria-haspopup','dialog');
  b.addEventListener('click',()=>{
    end();
    b.closest('dialog[open]')?.close();
    chat.open();
    const root=(window.saigAiChat===chat?document:window.parent.document).getElementById('saig-ai-hub');
    if(!root || !chat.getState)return;
    const watcher=new MutationObserver(()=>{
      const state=chat.getState();
      if (state.open || state.callOpen) return;
      watcher.disconnect();
      const back=b.closest('dialog:not([open])')||!b.isConnected?document.getElementById('voice'):b;
      back?.focus({preventScroll:true});
    });
    watcher.observe(root,{attributes:true,attributeFilter:['class']});
  });
  host.append(b);
}
function connectConversation(){
  const hub=document.getElementById('saig-ai-hub');
  if(!siteConversation()?.open)return;
  hub?.querySelector('.saig-ai-dock')?.setAttribute('hidden','');
  document.querySelectorAll('.talk-buttons').forEach(addConversation);
  if(window.parent===window){
    for(const frame of document.querySelectorAll('iframe[src*="embed"]')){
      if(frame.contentDocument?.location.pathname===location.pathname)
        frame.contentDocument.querySelectorAll('.talk-buttons').forEach(host=>frame.contentWindow.ShopTalk?.addConversation(host));
    }
  }
}
window.addEventListener?.('load',connectConversation,{once:true});
window.ShopTalk.addConversation=addConversation;
