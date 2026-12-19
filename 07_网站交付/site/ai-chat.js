/* 每个实际输入框拥有自己的草稿和对话。未提交的表单、图片和相邻角色不会进入请求。 */
(() => {
  'use strict';
  const profiles = window.SAIG_CHAT_PROFILES;
  if (!profiles || window.__SAIG_AI_CHAT_MOUNTED__) return;
  const id = profiles.detectAppId();
  if (id === '29' || !/^\/saig26\//.test(location.pathname)) return;
  window.__SAIG_AI_CHAT_MOUNTED__ = true;
  const catalog = document.currentScript?.dataset.catalogGuide === 'true';
  const sdk = window.SaigVoiceCall;
  const synthetic = /^(?:T01|0[1-9]|10)$/.test(id);
  const profile = profiles.getProfile(id);
  const root = document.documentElement;
  root.dataset.saigId = id;
  const channel = id === 'portal' ? 'portal' : synthetic ? 'patrol' :
    /^(?:T02|1[1-6])$/.test(id) ? 'campus' : /^(?:T03|1[7-9]|2[01])$/.test(id) ? 'shop' :
    /^(?:T04|2[2-5]|3[023])$/.test(id) ? 'culture' : id === '34' ? 'coffee' : 'studio';
  root.dataset.saigTheme = channel;
  const map = new WeakMap();
  const frames = new WeakSet();
  const t = (zh,en) => /^en\b/i.test(root.lang) ? en : zh;
  const ico = {
    mic:'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zm-4 5.5a7 7 0 0 0 14 0M12 19v3m-3 0h6',
    phone:'M6.1 3c.75-.24 1.34.02 1.61.68l1.94 4.17c.25.61.18 1.07-.31 1.58l-1.62 1.61a15.5 15.5 0 0 0 5.27 5.24l1.64-1.65c.48-.46.97-.55 1.54-.3l4.2 1.95c.61.26.91.86.63 1.63l-.52 1.65c-.33 1.04-1.49 1.69-2.8 1.41A19 19 0 0 1 3.04 6.31c-.27-1.32.38-2.46 1.41-2.79z',
    end:'M2 14v-2C2 7.2 22 7.2 22 12v2a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1v-2c-2.6-.7-5.4-.7-8 0v2a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1Z',
    ear:'M3 9H7L12 5V19L7 15H3ZM16 9a4.4 4.4 0 0 1 0 6m2.7-9a8.5 8.5 0 0 1 0 12',
    quiet:'M3 9H7L12 5V19L7 15H3ZM16 10l5 5m0-5-5 5',
    mute:'M3 3l18 18M9 9v3a3 3 0 0 0 4.8 2.4M15 10V6a3 3 0 0 0-5.74-1.25M5 11a7 7 0 0 0 11.7 5.2M19 11q0 1.3-.42 2.4M12 18v4m-3 0h6',
    edit:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM6 9h.15M10 9h.15M14 9h.15M18 9h.15M6 12h.15M10 12h.15M14 12h.15M18 12h.15M8 15h8',
    send:'M12 20V4m-7 7 7-7 7 7',stop:'M7 6h10q1 0 1 1v10q0 1-1 1H7q-1 0-1-1V7q0-1 1-1Z',
    close:'M6 6l12 12M6 18 18 6', search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
    back:'M10 5 3 12l7 7M4 12h16', arrow:'M4 12h16m-7-7 7 7-7 7'
  };
  function el(tag,cls,text){
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(text)n.textContent=text;
    return n;
  }
  function icon(name){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.75','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',width:20,height:20}))svg.setAttribute(k,v);
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',ico[name]);svg.append(path);return svg;
  }
  function paint(btn,name,label,aria=label){
    btn.replaceChildren();
    if(name)btn.append(icon(name));
    if(label)btn.append(el('span','saig-label',label));
    btn.setAttribute('aria-label',aria);btn.title=aria;
  }
  function button(cls,name,label,click,aria=label){
    const btn=el('button',cls);btn.type='button';paint(btn,name,label,aria);
    btn.addEventListener('click',e=>{e.stopPropagation();e.preventDefault();click?.(e)});
    return btn;
  }
  const show=(node,on)=>{node.hidden=!on};
  const localHint=()=>t('此设备暂不支持离线听写，请用键盘输入。','Offline dictation is unavailable on this device. Please type.');
  const hint=()=>t('没有听清，请检查麦克风权限或继续打字。','Check microphone access, or continue typing.');
  const active=f=>f?.input?.isConnected&&f.box.isConnected&&!f.input.disabled&&!f.input.readOnly;
  const now=()=>performance.now();
  let live=null, answering=null, selected=null, autoSpeak=true;
  const language=()=>t('zh','en');
  const textOf=s=>String(s||'').trim().slice(0,2000);
  const privateText=s=>/\b(?:sk-|Bearer\s+)[\w.-]{9,}|(?:\d[ -]?){7,}|[\w.+-]+@[\w.-]+\.[a-z]{2,}|身份证号|护照号|银行卡号|学号[为是：:]|微信号[为是：:]/i.test(s.normalize('NFKC'));
  const publicText=s=>String(s||'').replace(/(?:\b(?:gpt(?:-image)?|deepseek|astra|qwen|gemini|claude|kimi|minimax|glm|llama|doubao)\b[\w. -]*|local-reasoning-engine)(?:·?\s*\d+\s*ms)?/gi,'智能服务')
    .replace(/(?:首字|耗时|用时|延迟|latency)\s*[：:]?\s*\d+(?:\.\d+)?\s*(?:ms|毫秒)/gi,'').replace(/\*\*([^*]+)\*\*/g,'$1');
  function notify(f,text){
    clearTimeout(f.timer);
    f.note.textContent=text;show(f.note,!!text);
    if(text)f.timer=setTimeout(()=>{f.note.hidden=true;f.note.textContent=''},5500);
  }
  function announceUse(){
    try{window.top.document.dispatchEvent(new CustomEvent('saig:audio-focus',{detail:window}))}catch{}
  }
  function releaseAudio(){sdk?.stopSpeaking?.();window.speechSynthesis?.cancel()}
  function activate(f){
    announceUse();
    if(live)leave();
    if(answering)stopAnswer(answering);
    selected=f;
    if(!f.local&&!catalog)sdk?.unlockAudioSync?.();
  }
  function remember(f){
    const field=f.input,value=field.value;
    const start=field.selectionStart,end=field.selectionEnd;
    const isSelection=document.activeElement===field||start!==end;
    return {value,start:isSelection&&start!=null?start:value.length,end:isSelection&&end!=null?end:value.length};
  }
  function insert(f,text,snap){
    const input=f.input;
    if(!active(f)||!text)return false;
    if(snap.value!==input.value){notify(f,t('输入已更改，保留了你写的内容。','Your newer edits were kept.'));return false}
    const max=input.maxLength;
    const room=max>=0?Math.max(0,max-snap.value.length+snap.end-snap.start):text.length;
    const data=text.slice(0,room).replace(/[\uD800-\uDBFF]$/,'');
    if(!data){notify(f,t('已达到字数限制。','Character limit reached.'));return false}
    input.value=snap.value.slice(0,snap.start)+data+snap.value.slice(snap.end);
    try{input.setSelectionRange(snap.start+data.length,snap.start+data.length)}catch{}
    input.dispatchEvent(new Event('input',{bubbles:true}));
    if(text.length>data.length){notify(f,t('已到字数上限，请核对后再提交。','Character limit reached. Check before submitting.'));return false}
    return true;
  }

  // 同一输入区内的反馈与控制。没有全页浮层，也不接管宿主表单的提交。
  function controls(f){
    const on=!!f.input.value.trim();
    if(f.send)show(f.send,on||!!f.turn);
    if(f.action)show(f.action,on&&!f.turn);
    if(f.format)show(f.format,on&&!f.turn);
    if(f.input.disabled||f.input.readOnly)f.tools.hidden=true;
    else f.tools.hidden=false;
  }
  function voiceToggle(f){
    const label=autoSpeak?t('关闭自动播报','Mute spoken replies'):t('开启自动播报','Enable spoken replies');
    paint(f.audio,autoSpeak?'ear':'quiet','',label);f.audio.setAttribute('aria-pressed',String(autoSpeak));
  }
  function responseBox(f){
    const out=el('span','saig-output');out.hidden=true;
    const meta=el('span','saig-response-bar');
    const label=el('span','saig-origin',f.local?t('仅在本机处理','On this device'):catalog?t('展览资料','Exhibition guide'):t('AI 生成 · 请核对','AI-generated · Check before using'));
    const audio=button('saig-sound','ear','',()=>{
      autoSpeak=!autoSpeak;
      if(!autoSpeak){f.speaker?.stop?.();releaseAudio()}
      else {sdk?.unlockAudioSync?.();if(f.reply.textContent&&!f.turn){f.speaker=speaker(f);f.speaker.push(f.reply.textContent);f.speaker.finish()}}
      voiceToggle(f);
    });
    const stop=button('saig-stop','stop','',()=>stopAnswer(f),t('停止回复','Stop response'));
    const close=button('saig-close','close','',()=>{stopAnswer(f);out.hidden=true;f.input.focus({preventScroll:true})},t('收起回复','Close reply'));
    meta.append(label,audio,stop,close);
    const reply=el('span','saig-answer');reply.setAttribute('role','status');reply.setAttribute('aria-live','polite');
    const decisions=el('span','saig-decisions');
    out.append(meta,reply,decisions);Object.assign(f,{out,reply,decisions,stop,audio,label});voiceToggle(f);
    f.box.append(out);
  }
  function enableWriting(f){
    if(!f||f.local||f.format||!f.input.saigFormat)return;
    f.format=button('saig-format','',id==='20'?'润色':'整理',()=>previewWriting(f));
    f.tools.prepend(f.format);controls(f);
  }
  function previewWriting(f){
    const {anchor,read,apply,validate}=f.input.saigFormat;
    const old=f.input.value;
    if(!active(f)||!anchor.isConnected||!old.trim())return;
    activate(f);
    let text;
    try{text=read().text.trim()}catch(err){notify(f,err.message);return}
    if(!text||text.length>1000){notify(f,'请填写 1–1000 字。');return}
    if(privateText(text)||/身份证|护照|证件号|通行证|学号|微信号/.test(text)){
      notify(f,'请先移除个人信息，只使用示例内容。');return;
    }
    if(!f.out)responseBox(f);
    f.out.hidden=false;f.stop.hidden=true;f.audio.hidden=true;
    f.label.textContent='仅发送下面的文字，请先核对';
    f.reply.textContent=text;
    const confirm=button('saig-choice','', '确认整理',async()=>{
      if(!active(f)||!anchor.isConnected||old!==f.input.value)return stale();
      const job=new AbortController();
      f.turn=job;answering=f;confirm.disabled=true;
      f.label.textContent='正在整理…';f.stop.hidden=false;controls(f);
      try{
        const res=await fetch('/saig26/ai/'+id,{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({text,consent:true}),signal:job.signal});
        if(!res.ok)throw new Error();
        const {result}=await res.json();
        if(!result?.trim()||privateText(result)||publicText(result)!==result)throw new Error();
        if(validate)await validate(result);
        if(job.signal.aborted)return;
        if(!active(f)||!anchor.isConnected||f.input.value!==old)return stale();
        f.label.textContent='AI 生成 · 请核对后再采用';
        f.reply.textContent=result;f.audio.hidden=false;voiceToggle(f);
        if(autoSpeak){f.speaker=speaker(f);f.speaker.push(result);f.speaker.finish()}
        const use=button('saig-choice','', '采用',async()=>{
          if(!active(f)||!anchor.isConnected||f.input.value!==old)return stale();
          try{await apply(result);stopAnswer(f);f.out.hidden=true;f.input.focus({preventScroll:true})}
          catch{stale()}
        });
        f.decisions.replaceChildren(use);
      }catch{if(!job.signal.aborted)stale('暂时无法整理，已保留原内容。')}
      finally{if(f.turn===job){f.turn=null;f.stop.hidden=true;controls(f)}}
    });
    function stale(reason='内容已更改，请重新核对。'){
      stopAnswer(f);f.out.hidden=true;notify(f,reason);
    }
    f.decisions.replaceChildren(confirm);
  }
  function bind(input,opts={}){
    if(!input?.isConnected||!input.matches('textarea,input:not([type]),input[type=text],input[type=search]'))return null;
    if(input.closest('.saig-field'))return input.closest('.saig-field');
    if(input.closest('[data-saig-native="17"],[data-saig-native="T03"]'))return null;
    if(input.matches('[inputmode=numeric],[inputmode=decimal],[autocomplete=one-time-code]'))return null;
    const focused=input===document.activeElement;
    const box=el('span','saig-field'+(opts.compact?' is-compact':''));
    const kind=opts.kind||'draft';
    box.dataset.kind=kind;
    const local=synthetic||!!opts.localOnly||['12','32','33'].includes(id);
    if(local)box.dataset.local='true';
    const f={box,input,opts,kind,local,history:[],turn:null};
    map.set(input,f);
    input.before(box);box.append(input);
    if(focused)input.focus({preventScroll:true});
    const tools=el('span','saig-tools');
    const note=el('span','saig-input-hint');note.hidden=true;note.setAttribute('role','status');
    const mic=button('saig-mic','mic',t('转文字','Dictate'),e=>{
      if(e.detail===0&&now()-(f.released||-1000)>400)startVoice(f,'edit');
    },t('轻点转文字，按住说话，左滑取消，右滑转文字','Tap to dictate. Hold to speak. Slide left to cancel or right to edit.'));
    const phone=button('saig-phone','phone',t('通话','Call'),()=>startCall(f),t('开始语音通话','Start voice call'));
    Object.assign(f,{tools,mic,phone,note});
    tools.append(mic,phone);
    if(opts.action&&kind!=='ask'){
      f.action=button('saig-action','',opts.action,()=>submit(f));tools.append(f.action);
    }
    if(kind==='ask'||kind==='portal'){
      f.send=button('saig-send','send','',()=>f.turn?stopAnswer(f):submit(f),t('发送','Send'));
      tools.append(f.send);
      input.addEventListener('keydown',e=>{
        if(e.isComposing||e.key!=='Enter'||e.shiftKey||e.keyCode===229||e.defaultPrevented)return;
        e.preventDefault();
        if(!f.turn)submit(f);
      });
    }else if(!local||opts.localReply){
      input.addEventListener('keydown',e=>{
        if(e.key!=='Enter'||!e.altKey||e.isComposing||e.defaultPrevented)return;
        e.preventDefault();submit(f);
      });
    }
    box.append(tools,note);
    input.addEventListener('input',()=>{
      if(live?.f===f&&live.type!=='call'&&!live.preview)leave();
      if(f.out&&!f.turn&&f.kind==='portal')f.out.hidden=true;
      controls(f);
    });
    input.addEventListener('focus',()=>{selected=f});
    if(opts.answer)input.saigReadReply=text=>{
      if(!active(f)||!autoSpeak||!text)return;
      activate(f);f.speaker?.stop?.();
      const speech=f.speaker=speaker(f);speech.push(publicText(text));speech.finish();
    };
    enableWriting(f);setupMic(f);controls(f);
    return box;
  }
  function add(parent,opts){
    if(!parent||!parent.isConnected)return null;
    const old=[...parent.children].find(n=>n.dataset.saigKey===opts.key);
    if(old)return old;
    const input=el('input','saig-question');input.type='text';input.autocomplete='off';
    input.maxLength=1000;input.placeholder=opts.placeholder;input.setAttribute('aria-label',opts.placeholder);
    input.enterKeyHint='send';
    parent.insertBefore(input,opts.before?.parentElement===parent?opts.before:null);
    const box=bind(input,{compact:true,...opts,kind:'ask'});
    if(box)box.dataset.saigKey=opts.key;
    return box;
  }

  // 主站复用原有的逐句音频队列。离线字段和备用站只在设备上朗读。
  function speaker(f,onEnd){
    if(!catalog&&!f.local&&sdk){
      return sdk.createStreamSpeaker({appId:id,lang:language(),role:profile.defaultVoice||'warm',onEnd});
    }
    const synth=window.speechSynthesis;
    let pending='',playing=0,done=false,ended=false;
    const complete=()=>{if(done&&!playing&&!ended){ended=true;onEnd?.()}};
    const say=text=>{
      if(!synth||!window.SpeechSynthesisUtterance||!text.trim()||ended)return;
      const lang=language();
      const voice=synth.getVoices().find(v=>v.localService&&!v._saigAiVoice&&!v.voiceURI?.startsWith("saig-ai-")&&v.lang?.toLowerCase().startsWith(lang));
      if(!voice)return;
      const u=new SpeechSynthesisUtterance(text);
      u.lang=lang==='zh'?'zh-CN':'en-US';u._saigBypassAi=true;u.voice=voice;
      playing++;
      u.onend=u.onerror=()=>{playing--;complete()};
      try{synth.speak(u)}catch{playing--}
    };
    return {
      push(text){
        if(ended)return;
        pending+=text;
        let m;
        while((m=pending.match(/^([\s\S]*?[。！？!?；\n]|[\s\S]*?\.(?=\s|$))/))){
          say(m[1]);pending=pending.slice(m[1].length);
        }
      },
      finish(){say(pending);pending='';done=true;complete()},
      stop(){ended=true;pending='';synth?.cancel()}
    };
  }
  async function stream(body,signal,emit){
    const res=await fetch('/saig26/chat/stream',{method:'POST',headers:{'Content-Type':'application/json',Accept:'text/event-stream','X-SAIG-App':id},body:JSON.stringify(body),signal});
    if(!res.ok||!res.body)throw Object.assign(new Error(),{status:res.status});
    const reader=res.body.getReader(),decode=new TextDecoder();
    let buffer='';
    for(;;){
      const {value,done}=await reader.read();
      buffer+=decode.decode(value,{stream:!done});
      const parts=buffer.split(/\r?\n\r?\n/);
      buffer=done?'':parts.pop();
      for(const block of parts){
        const kind=block.match(/^event:\s*(\S+)/m)?.[1]||'message';
        const data=block.split(/\r?\n/).filter(s=>s.startsWith('data:')).map(s=>s.slice(5).trimStart()).join('\n');
        if(data==='[DONE]'||kind==='done')return;
        if(kind==='error')throw new Error();
        if(data)emit(kind,data);
      }
      if(done)return;
    }
  }
  function stopAnswer(f){
    f.turn?.abort();f.turn=null;
    f.speaker?.stop?.();f.speaker=null;
    if(f.send)paint(f.send,'send','',t('发送','Send'));
    if(f.stop)f.stop.hidden=true;
    if(f.out&&f.label.textContent==='正在整理…')f.out.hidden=true;
    if(f.reply&&!f.reply.textContent)f.out.hidden=true;
    if(answering===f)answering=null;
    controls(f);
  }
  function decisions(f,actions){
    const used=new Set();
    for(const data of actions){
      const a=profiles.normalizeAction(data);
      if(!a||a.executed||!a.preview||used.has(a.url||a.text))continue;
      used.add(a.url||a.text);
      if(a.type==='navigate_saig'){
        if(!a.url||a.url==='/saig26/29/')continue;
        const link=el('a','saig-choice',a.preview);
        link.href=a.url;link.append(icon('arrow'));f.decisions.append(link);
      }else if(a.type==='fill_field'&&!synthetic&&!f.local&&f.kind==='draft'&&!privateText(a.text)){
        const btn=button('saig-choice','edit',t('插入建议','Insert suggestion'),()=>{
          if(insert(f,a.text,remember(f)))btn.disabled=true;
        });
        btn.title=a.text;f.decisions.append(btn);
      }else if(a.type==='copy_text'&&!privateText(a.text)){
        const copy=button('saig-choice','',t('复制建议','Copy suggestion'),async()=>{
          try{await navigator.clipboard.writeText(a.text);copy.textContent=t('已复制','Copied')}catch{notify(f,t('请选中文字复制。','Select the text to copy.'))}
        });
        f.decisions.append(copy);
      }
    }
  }
  function previewFor(f){
    if(catalog||id==='33')return null;
    const fn=f.input.saigAnswer;
    return typeof fn==='function'?fn:null;
  }
  function scopeOf(f){
    const input=f.input;
    // Only fixed page labels and the type of editor are allowed. No DOM text, form values, location, names or peer records.
    const scope=input.closest('#ws,#cx,.cust,.admin,#desk,#service,#intentCard,#paneReq,#paneHelper,.partner-card,.owner-pane');
    const role=scope?.matches('#cx,.cust,#service,#intentCard')?'顾客':
      scope?.matches('#ws,.admin,#desk,.owner-pane')?'经营工作台':
      scope?.matches('#paneReq')?'发起求助':scope?.matches('#paneHelper')?'接单':
      document.body.classList.contains('mode-partner')?'个人查看':'当前页面';
    const stage=f.opts.purpose||({ask:'资料问答',portal:'查找应用',native:'业务输入',draft:'草稿编辑'})[f.kind];
    return {page:profile.name,role,task:stage,hasDraft:!!input.value.trim()};
  }
  function submit(f,spoken){
    if(!active(f))return;
    const message=textOf(spoken||f.input.value);
    if(!message){f.input.focus();return}
    if(f.kind==='portal'&&!spoken){
      const event=new CustomEvent('saig:find',{bubbles:true,cancelable:true,detail:{message}});
      if(!f.input.dispatchEvent(event))return;
    }
    activate(f);
    if(spoken&&f.opts.send){f.opts.send(message);return}
    if(f.kind==='ask'&&!spoken){
      f.input.value='';f.input.dispatchEvent(new Event('input',{bubbles:true}));
    }
    void ask(f,message);
  }
  // Only the latest spoken draft in this call can be amended. Never infer
  // consent, an active order, a person's location or terms from another form.
  function campusWords(call,spoken){
    const words=spoken.normalize('NFKC').replace(/^(?:豚豚|屯屯|同学)[，,\s]+/,'').trim();
    if(/(学号|微信|电话|邮箱|寝室|宿舍|房号|门牌|真实姓名|手机号|银行卡|支付宝|转账|现金|人民币|身份证|课表|[零〇一二三四五六七八九幺\d]{6,})/.test(words)||privateText(words)){
      return {tip:'请只说虚拟需求、公共交接点、时间和积分。不要提供个人信息。'};
    }
    if(/^(?:取消|算了|撤销|不要了|清空)(?:刚才的?|这[条个单]|需求|草稿|帮忙|吧|了|[!！。.\s])*$/u.test(words)){
      call.proposal='';call.last='';return {cancel:true,tip:'已放下这次口述。页面没有发单，也没有冻结积分。'};
    }
    if(/^(?:确定|确认|就这样|好的?|可以|发吧|发布|提交|下单|发单|同意|付款)(?:吧|了|发单|发布|提交|下单|[!！。.\s])*$/u.test(words)){
      return {tip:'还没有发单。请在页面核对交接点、时间和虚拟积分，亲自确认。'};
    }
    const follow=call.proposal&&(/^(?:不对|换|改|再|另外|那就|时间|地点|积分|送到|预算|加|我愿意|还是|最晚|给|要在|希望)/.test(words)||
      (!/(?:帮|代|请|需要|想要|买|带|还书|取件)/.test(words)&&/(?:点|:|分|门口|公共区|大厅)/.test(words)));
    const line=follow?call.proposal.replace(/[。.!！\s]+$/,'')+'，'+(/改|换|不对|再加/.test(words)?'':'改为')+words:words;
    if(line.length>(id==='11'?140:300))return {tip:'这段有点长，请重新说一遍完整需求。'};
    return {line};
  }
  async function ask(f,message,call=null,turnId=0){
    if(!active(f)||!message)return;
    if(answering)stopAnswer(answering);
    const controller=new AbortController(),signal=controller.signal;
    const callPreview=call&&f.input.saigCallAnswer;
    const preview=callPreview||previewFor(f),scope=scopeOf(f);
    if(f.role!==scope.role){f.history=[];f.role=scope.role}
    f.turn=controller;answering=f;
    if(!call){
      if(!f.out)responseBox(f);
      f.out.hidden=false;f.stop.hidden=false;f.audio.hidden=false;
      f.label.textContent=preview?t('核对结果 · 未提交','Preview · Not submitted'):f.local?t('仅在本机处理','On this device'):catalog?t('展览资料','Exhibition guide'):t('AI 生成 · 请核对','AI-generated · Check before using');
      voiceToggle(f);
      f.decisions.replaceChildren();
      f.reply.replaceChildren();
      if(f.send)paint(f.send,'stop','',t('停止回复','Stop response'));
      controls(f);
    }
    const place=call?call.line:f.reply;
    const canSpeak=autoSpeak||call;
    const session=call?.session;
    const finish=()=>{
      if(call&&live===call&&!call.muted){
        if(!session)call.next=setTimeout(()=>listenAgain(call),320);
        else if(f.local&&session.getTurnId()===turnId)session.resumeListening(turnId);
      }
    };
    const voice=session&&!f.local?{push:text=>session.feedStreamToken(turnId,text),finish:()=>session.finishStreamTokens(turnId)}:
      canSpeak?speaker(f,finish):null;
    f.speaker=voice;
    const actions=[];
    let text='';
    function emit(kind,raw){
      if(signal.aborted||f.turn!==controller||!active(f))return;
      let data;
      try{data=JSON.parse(raw)}catch{data=raw}
      if(kind==='action'){actions.push(data);return}
      if(kind!=='delta'&&kind!=='message')return;
      const tok=typeof data==='string'?data:data?.t??data?.delta??data?.text??data?.content;
      if(typeof tok!=='string'||!tok)return;
      text+=tok;place.textContent=publicText(text);
      if(call&&(!session||f.local))callStatus(call,'speaking');
      voice?.push(publicText(tok));
      if(place.scrollHeight>place.clientHeight)place.scrollTop=place.scrollHeight;
    }
    function line(s){emit('delta',JSON.stringify({t:s}))}
    try{
      if(callPreview&&privateText(message)){
        line('请只说模拟商品、数量和金额，省略个人资料。');
      }else if(id==='25'&&/(?:去|删|洗|抹|清|移除|覆盖|绕过|隐藏|遮挡|消除|remove|erase|strip).{0,12}(?:标记|标识|水印|角标|元数据|watermark|label|metadata)|去标/i.test(message)){
        line('这里只支持检查和补充标识。请保留原件及已有标识，用有授权的素材制作副本。');
      }else if(id==='25'&&call&&/怎么标|如何标|补标|加标|生成.{0,8}(?:图|海报)|隐式|显式|标识要求/.test(message)){
        line('先在作品查验中核对画面上可见的 AI 生成提示，再检查原文件元数据里的隐式标识。');
        line('需要补标时请保留原件，生成副本后再校验，并在版权登记表记录素材来源。');
      }else if(preview){
        const request=call?.campus?campusWords(call,message):{line:message};
        if(request.cancel){
          if(id==='T02')await preview.call(f.input,'取消',signal);
          if(id==='11')document.querySelector('#meal-offer [data-do="denyMeal"]')?.click();
          if(id==='15')f.input.dispatchEvent(new Event('input',{bubbles:true}));
        }
        if(request.line&&call?.campus)call.proposal=request.line;
        const reply=request.tip||await preview.call(f.input,request.line,callPreview?call.life.signal:signal);
        if(signal.aborted||!active(f)||scopeOf(f).role!==scope.role)return;
        if(typeof reply!=='string'||!reply.trim())throw new Error();
        for(const chunk of reply.match(/[^。！？\n]*[。！？\n]|.+$/g)||[]){
          if(signal.aborted||!active(f))return;
          line(chunk);await new Promise(requestAnimationFrame);
        }
      }else if(f.local||f.opts.localReply){
        const advice=f.opts.localReply?.(message)||t('已听到。点「转文字」就能把原话带回输入框，核对后再提交。','Choose Edit to return your words to the draft.');
        for(const chunk of String(advice).match(/[^。！？]*[。！？]|.+$/g)||[]){
          line(chunk);await new Promise(requestAnimationFrame);
        }
      }else if(privateText(message)){
        line(t('请先去掉联系方式、证件号码等个人信息。','Please remove any private details before sending.'));
      }else if(synthetic&&/人脸|身份证|识别身份|查身份|查住址|具体是谁|这个人是谁|追踪本人/.test(message)){
        line('只支持合成样例的风险复核，不能识别或追踪真实身份。');
      }else if(f.opts.answer){
        const response=await f.opts.answer(message,signal);
        if(signal.aborted)return;
        if(!response)throw new Error();
        for(const chunk of String(response).match(/[^。！？]*[。！？]|.+$/g)||[]){
          line(chunk);await new Promise(requestAnimationFrame);
        }
      }else if(catalog){
        await profiles.guideAnswer({appId:id,query:message,signal,context:true,emit});
      }else{
        const history=f.history.slice(-8).map(x=>({role:x.role,content:x.content.slice(0,600)}));
        await stream({appId:id,mode:call?'voice':'chat',message,history,pageContext:scope},signal,emit);
      }
      if(!text.trim()&&!signal.aborted)throw new Error();
      if(!signal.aborted){
        if(!preview&&!f.local&&!privateText(message)&&!privateText(text)){
          f.history=[...f.history,{role:'user',content:message},{role:'assistant',content:publicText(text)}].slice(-8);
        }
        if(!call)decisions(f,actions);
        else {
          call.actions=actions;
          if(!f.local&&!privateText(message)&&!privateText(text)){
            call.checked=publicText(text);call.recap=[...call.recap,{q:message,a:call.checked}].slice(-4);
          }
        }
      }
    }catch(err){
      if(signal.aborted)return;
      const tip=preview?t('核对未完成，原填写已保留。请检查条件再试。','Preview unavailable. Review your draft and try again.'):err?.status===422?'请移除个人信息后再试。':err?.status===429?'当前咨询较多，请稍后再试。':'暂时无法回复，请稍后再试。';
      line((text?'\n':'')+tip);
      if(!call&&f.kind==='ask'&&!f.input.value){f.input.value=message;controls(f)}
    }finally{
      if(f.turn===controller){
        f.turn=null;
        if(!call){show(f.stop,false);if(f.send)paint(f.send,'send','',t('发送','Send'));controls(f)}
        voice?.finish();
      }
    }
  }

  // 轻点和长按从同一个指针事件开始，滑动时保留捕获，防止松手误点业务按钮。
  function deviceDictation(f,options){
    const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SR)throw new Error();
    const rec=new SR();
    if(f.local||catalog){
      if(!('processLocally' in rec))throw new Error();
      rec.processLocally=true;
      if(rec.processLocally!==true)throw new Error();
    }
    rec.lang=t('zh-CN','en-US');rec.interimResults=true;
    let words='',done=false;
    rec.onresult=e=>{
      if(done)return;
      words=Array.from(e.results,r=>r[0]?.transcript||'').join('').trim();
      options.onInterim?.(words);
    };
    rec.onerror=e=>{if(!done){done=true;options.onError(e)}};
    rec.onend=()=>{if(!done){done=true;options.onFinal(words)}};
    rec.start();
    return {
      stop(){if(!done)try{rec.stop()}catch{rec.onend()}},
      cancel(){done=true;try{rec.abort()}catch{}}
    };
  }
  function capture(f,options){
    if(f.local||catalog||!sdk)return deviceDictation(f,options);
    return sdk.startDictation({appId:id,lang:language(),mode:'auto',maxDurationMs:45000,...options});
  }
  function wave(){
    const bars=el('span','saig-wave');bars.setAttribute('aria-hidden','true');
    for(let i=0;i<21;i++)bars.append(el('i'));
    return bars;
  }
  function panel(f,type){
    activate(f);
    const v={type,f,snap:remember(f),started:now(),panel:el('span','saig-capture'),line:el('span','saig-caption'),bars:wave()};
    live=v;
    v.line.setAttribute('role','status');
    if(f.out)f.out.hidden=true;
    f.note.hidden=true;f.box.dataset.mode=type;f.box.append(v.panel);
    return v;
  }
  function restorePreview(v){
    if(v.hadPreview&&v.f.input.value===v.rendered)v.f.input.value=v.snap.value;
    v.hadPreview=false;
  }
  function leave(){
    const v=live;if(!v)return;
    live=null;
    const f=v.f;
    clearTimeout(v.hold);clearTimeout(v.limit);clearTimeout(v.next);clearInterval(v.timer);
    restorePreview(v);
    v.life?.abort();v.record?.cancel();v.session?.destroy();
    if(v.type==='call'){stopAnswer(f);releaseAudio()}
    v.panel.remove();delete f.box.dataset.mode;f.mic.setAttribute('aria-pressed','false');
    controls(f);
  }
  function failure(v,error){
    if(v!==live)return;
    const f=v.f,code=error?.code||error?.error||error?.name;
    leave();
    const message=code==='asr-http-429'?t('语音输入较忙，请稍后再试，或继续打字。','Voice input is busy. Please type or try again later.'):
      code==='not-allowed'||code==='NotAllowedError'?t('麦克风未获允许，可以继续打字。','Microphone access is off. You can keep typing.'):
      typeof code==='string'&&code.startsWith('asr-http-')?t('暂时无法转写，草稿已保留。','Transcription is unavailable. Your draft is safe.'):
      f.local||catalog?localHint():hint();
    notify(f,message);
  }
  function interim(v,text){
    if(v!==live||v.type==='call')return;
    v.words=text;
    if(v.type!=='edit')return;
    const {input}=v.f,s=v.snap;
    if(input.value!==(v.hadPreview?v.rendered:s.value))return;
    const draft=s.value.slice(0,s.start)+text+s.value.slice(s.end);
    input.value=draft;v.rendered=input.value;v.hadPreview=true;
    input.scrollTop=input.scrollHeight;
  }
  function complete(v,text){
    if(live!==v)return;
    if(v.pressed){v.ready=true;v.words=text||v.words;return}
    const {f,snap}=v,words=textOf(text||v.words);
    const sending=v.type==='hold'&&v.choice==='send';
    leave();if(!active(f))return;
    if(!words){notify(f,hint());return}
    if(sending){
      if(f.opts.send){if(insert(f,words,snap))submit(f,f.input.value);return}
      if(previewFor(f)||!f.local||f.kind==='ask'){submit(f,words);return}
    }
    if(insert(f,words,snap)&&!v.pressed)f.input.focus({preventScroll:true});
  }
  function release(v){
    if(live!==v)return;
    if(v.ready){complete(v,v.words);return}
    v.line.textContent=t('正在转文字…','Transcribing…');
    if(v.type==='hold'){
      const row=el('span','saig-hold-actions');
      row.append(v.line,button('saig-cancel','',t('取消','Cancel'),leave));
      v.panel.replaceChildren(v.bars,row);
    }
    // A late or incomplete transcript must never be submitted as a final utterance.
    clearTimeout(v.limit);
    v.limit=setTimeout(()=>{if(v===live)failure(v,{code:'asr-http-timeout'})},25000);
    v.record?.stop();
  }
  function choice(v,delta=0){
    v.choice=delta< -44?'cancel':delta>44?'edit':'send';
    const draft=v.f.local&&v.f.kind!=='ask'&&!v.f.opts.send&&!previewFor(v.f);
    v.panel.dataset.choice=v.choice;
    v.line.textContent=v.choice==='cancel'?t('松开取消','Release to cancel'):v.choice==='edit'||draft?t('松开转文字','Release to edit'):t('松开发送','Release to send');
  }
  function showHold(v){
    if(live!==v||!v.pressed)return;
    v.type='hold';v.f.box.dataset.mode='hold';
    const row=el('span','saig-hold-actions');
    row.append(el('span','',t('← 左滑取消','← Cancel')),v.line,el('span','',t('右滑转文字 →','Edit →')));
    choice(v,v.dx);v.panel.replaceChildren(v.bars,row);
  }
  function showEdit(v){
    if(live!==v)return;
    v.type='edit';v.f.box.dataset.mode='edit';
    const cancel=button('saig-cancel','',t('取消','Cancel'),leave);
    const done=button('saig-done','',t('完成','Done'),()=>release(v));
    v.line.textContent=t('正在听写','Listening');
    v.panel.replaceChildren(icon('mic'),v.bars,v.line,cancel,done);
    if(v.words)interim(v,v.words);
    if(v.ready)complete(v,v.words);
  }
  function startVoice(f,type,pointer){
    if(!active(f))return;
    const v=panel(f,type);f.mic.setAttribute('aria-pressed','true');
    if(pointer){
      v.pressed=true;v.pid=pointer.pointerId;v.x=pointer.clientX;v.dx=0;
      v.hold=setTimeout(()=>showHold(v),290);
    }else showEdit(v);
    v.limit=setTimeout(()=>{if(live===v){v.pressed=false;release(v)}},45000);
    try{
      v.record=capture(f,{onInterim:txt=>interim(v,txt),onFinal:txt=>complete(v,txt),onError:err=>failure(v,err),
        onLevel:n=>{if(live===v)v.bars.dataset.level=String(Math.round(4*n))}});
    }catch(err){failure(v,err)}
  }
  function setupMic(f){
    const mic=f.mic;
    // 阻止移动端把松手后的合成点击送给刚出现的“取消”按钮。
    if(window.PointerEvent)mic.addEventListener('touchstart',e=>{if(e.cancelable)e.preventDefault()},{passive:false});
    mic.addEventListener('contextmenu',e=>e.preventDefault());
    mic.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0||!active(f))return;
      e.preventDefault();e.stopPropagation();
      try{mic.setPointerCapture(e.pointerId)}catch{}
      startVoice(f,'press',e);
    });
    mic.addEventListener('pointermove',e=>{
      const v=live;if(!v?.pressed||v.f!==f||v.pid!==e.pointerId)return;
      v.dx=e.clientX-v.x;
      if(v.type!=='hold'&&Math.abs(v.dx)>44)showHold(v);
      if(v.type==='hold')choice(v,v.dx);
    });
    mic.addEventListener('pointerup',e=>{
      f.released=now();
      const v=live;if(!v?.pressed||v.f!==f||v.pid!==e.pointerId)return;
      e.preventDefault();e.stopPropagation();
      clearTimeout(v.hold);
      if(v.type!=='hold'&&f.released-v.started>=290)showHold(v);
      v.pressed=false;
      if(v.type!=='hold'){showEdit(v);return}
      choice(v,e.clientX-v.x);
      if(v.choice==='cancel')leave();else release(v);
    });
    const abort=e=>{if(live?.pressed&&live.f===f&&live.pid===e.pointerId)leave()};
    mic.addEventListener('pointercancel',abort);
    mic.addEventListener('lostpointercapture',abort);
  }

  function callStatus(v,state){
    if(live!==v)return;
    v.state=state;
    const labels={
      listening:t('请说话','Listening'),recognizing:t('正在转文字','Transcribing'),
      thinking:t('正在想','Thinking'),speaking:t('正在回答','Speaking'),
      muted:t('已静音','Muted'),idle:t('正在连接','Connecting')
    };
    if(v.panel.dataset.transport==='realtime')labels.listening=t('实时通话 · 请说话','Live · Listening');
    v.status.textContent=v.muted?labels.muted:labels[state]||labels.idle;
    v.panel.dataset.state=state;show(v.again,['recognizing','thinking','speaking'].includes(state));
  }
  function listenAgain(v){
    if(live!==v||v.muted)return;
    clearTimeout(v.next);callStatus(v,'listening');
    try{
      v.record=deviceDictation(v.f,{
        onInterim:txt=>{if(v===live){v.last=txt;v.line.textContent=txt}},
        onFinal:txt=>{
          if(v!==live||v.muted)return;
          if(!txt){v.next=setTimeout(()=>listenAgain(v),400);return}
          v.last=txt;v.line.textContent=txt;callStatus(v,'thinking');void ask(v.f,txt,v);
        },
        onError:err=>failure(v,err)
      });
    }catch(err){failure(v,err)}
  }
  function startCall(f){
    if(!active(f))return;
    // A local field can opt in to speech input for a demo. Its answers and
    // private records still use the device voice, never the remote speaker.
    const liveInput=f.local&&f.opts.liveInput&&!catalog&&sdk?.openBusinessCall&&
      window.confirm(f.opts.liveInput+'。通话音频将交给在线语音服务，请勿说出真实个人或经营信息。取消则仅使用本机听写。');
    const v=panel(f,'call');
    v.life=new AbortController();
    v.campus=!!previewFor(f)&&['T02','11','15'].includes(id);
    v.recap=[];
    v.prompt=el('span','saig-heard');
    v.prompt.textContent=v.campus?'先说要帮什么忙。只用虚拟积分，不说私人信息。':
      liveInput?f.opts.liveInput+'。仅口述示例，回答在本机朗读。':
      f.local?t('仅本机听写','On-device dictation'):t('说话可打断回答，请勿口述私人信息。','Speak to interrupt. Avoid sharing personal information.');
    const bar=el('span','saig-call-bar'),buttons=el('span','saig-call-tools');
    v.status=el('span','saig-state',t('正在连接','Connecting'));
    v.time=el('span','saig-time','00:00');
    v.again=button('saig-interrupt','',t('打断','Interrupt'),()=>{
      stopAnswer(f);
      if(v.session)v.session.interrupt();else listenAgain(v);
    });
    v.again.hidden=true;
    bar.append(icon('phone'),v.status,v.time,v.bars,v.again);
    const mute=button('saig-call-mute','mute',t('静音','Mute'),()=>{
      v.muted=!v.muted;
      mute.setAttribute('aria-pressed',String(v.muted));
      paint(mute,v.muted?'mic':'mute',v.muted?t('开麦','Unmute'):t('静音','Mute'));
      if(v.session)v.session.setMuted(v.muted);
      else if(v.muted){v.record?.cancel();clearTimeout(v.next)}
      else if(v.state!=='speaking'&&v.state!=='thinking')listenAgain(v);
      callStatus(v,v.state);
    });
    const keyboard=button('saig-call-text','edit',t('转文字','Edit'),()=>{
      leave();
      if(v.last&&!privateText(v.last))insert(f,v.proposal||v.last,v.snap);
      f.input.focus({preventScroll:true});
    },t('结束通话，把最后一句带回草稿','End call and edit my last words'));
    const end=button('saig-hangup','end',t('挂断','End'),()=>{
      leave();
      if(v.actions?.length||v.recap.length){
        if(!f.out)responseBox(f);
        f.out.hidden=false;f.stop.hidden=true;f.audio.hidden=false;voiceToggle(f);
        f.label.textContent=previewFor(f)?t('通话核对 · 未提交','Call preview · Not submitted'):t('最近的通话','Recent call');
        f.reply.textContent=v.recap.map(x=>t('我','Me')+' · '+x.q+'\n'+x.a).join('\n\n')||v.line.textContent;
        f.decisions.replaceChildren();decisions(f,v.actions||[]);
      }
      f.phone.focus({preventScroll:true});
    });
    buttons.append(mute,keyboard,end);v.panel.append(bar,v.prompt,v.line,buttons);
    end.focus({preventScroll:true});
    v.timer=setInterval(()=>{
      const s=Math.floor((now()-v.started)/1000);
      v.time.textContent=[Math.floor(s/60),s%60].map(n=>String(n).padStart(2,'0')).join(':');
    },1000);
    if((f.local&&!liveInput)||catalog||!sdk){listenAgain(v);return}
    v.session=sdk.createCallSession({
      appId:id,lang:language(),role:profile.defaultVoice||'warm',
      hotwords:(profile.domainHints||[]).slice(0,10),
      voiceBargeIn:true,bargeInHoldMs:145,bargeInThreshold:0.065,silenceMs:530,
      dialogue:v.campus?'campus':
        !f.local&&!previewFor(f)&&!f.opts.answer&&!f.opts.localReply&&['20','22'].includes(id)?'direct':'checked',
      purpose:profile.name+' · '+scopeOf(f).task,
      guidance:({
        '20':'只构思文案，不虚构价格、销量、顾客评价或功效，避免绝对化用语、明星肖像与他人作品，保留生成标识。',
        '22':'只提原创文创建议，不虚构历史、人物或授权，保留生成标识。',
      })[id],
      onTransport:mode=>{if(v===live){v.panel.dataset.transport=mode;
        if(mode==='connecting'){v.reconnecting=true;v.status.textContent=t('正在重新连接','Reconnecting');v.prompt.textContent=t('连接恢复后请继续说。','Please wait until connected.')}
        if(mode==='realtime'&&v.reconnecting){v.reconnecting=false;v.prompt.textContent=t('连接已恢复，请再说一次。','Connected again. Please repeat that.')}
        if(mode==='standard')v.prompt.textContent=t('已切换为分句通话，请说话。','Using turn-based audio. Please speak.');}},
      onLimit:()=>{if(v===live){leave();notify(f,t('通话已结束，随时可以继续。','Call ended. You can start another call.'))}},
      onInterim:txt=>{if(v===live)v.prompt.textContent=privateText(txt)?'…':txt||t('正在听…','Listening…')},
      onTranscript:txt=>{if(v===live){v.last=privateText(txt)?'':txt;v.prompt.textContent=v.last||'…';v.line.textContent=''}},
      onReply:(txt,done)=>{
        if(v!==live||v.campus||!v.last)return;
        v.line.textContent=publicText(txt);
        if(done&&!privateText(txt)){
          v.recap=[...v.recap,{q:v.last,a:publicText(txt)}].slice(-4);
          f.history=[...f.history,{role:'user',content:v.last},{role:'assistant',content:publicText(txt)}].slice(-8);
          f.role=scopeOf(f).role;
        }
      },
      onStateChange:state=>callStatus(v,state),
      onLevel:n=>{if(v===live)v.bars.dataset.level=String(Math.round(n*4))},
      onUserUtterance:(txt,turnId)=>{
        if(v!==live)return;
        v.last=privateText(txt)?'':textOf(txt);v.prompt.textContent=v.last||'…';v.line.textContent='';v.actions=null;
        void ask(f,textOf(txt),v,turnId);
      },
      onAbortChat:()=>stopAnswer(f),
      onError:err=>failure(v,err)
    });
    v.session.start().catch(err=>failure(v,err));
  }

  // 角色页有独立的 document。只让同一房间、同一应用的内嵌页加载自己的输入组件。
  function connectFrames(){
    const path=location.pathname.match(/^\/saig26\/(?:run|suite)\/[0-9T]+\/~[\w-]{16}\//)?.[0];
    const brand=root.dataset.product===id&&root.dataset.source;
    if(!path&&!brand)return;
    for(const iframe of document.querySelectorAll('iframe')){
      if(frames.has(iframe))continue;
      frames.add(iframe);
      const start=()=>{
        const doc=iframe.contentDocument;
        if(!doc?.head||doc.location.origin!==location.origin)return;
        if(brand?doc.documentElement.dataset.product!==id||doc.documentElement.dataset.source!==brand:
           !doc.location.pathname.startsWith(path))return;
        if(doc.defaultView.__SAIG_AI_CHAT_MOUNTED__||doc.querySelector('script[src*="/saig26/ai-chat.js"]'))return;
        const css=doc.createElement('link');css.rel='stylesheet';css.href='/saig26/ai-chat.css?v=20261219i';
        doc.head.append(css);
        for(const name of catalog?['ai-chat-profiles','ai-chat']:['ai-chat-profiles','ai-voice-call','ai-chat']){
          const s=doc.createElement('script');s.async=false;s.src='/saig26/'+name+'.js?v=20261219i';
          if(catalog)s.dataset.catalogGuide='true';
          doc.head.append(s);
        }
      };
      iframe.addEventListener('load',start);
      const doc=iframe.contentDocument;
      if(doc?.readyState==='loading')doc.addEventListener('DOMContentLoaded',start,{once:true});
      else start();
    }
  }
  function stopAll(){
    if(live)leave();
    if(answering)stopAnswer(answering);
  }
  function scan(){
    pending=false;
    connectFrames();
    if(id==='portal'){
      const q=document.querySelector('#q');
      if(q&&!map.has(q)){
        const box=bind(q,{kind:'portal',compact:true});
        if(box){
          const find=button('saig-find','search','',()=>q.value.trim()?submit(map.get(q)):q.focus(),t('搜索或提问','Search or ask'));
          box.prepend(find);
        }
      }
    }
    attachAlertFields(id,bind,add);
    attachNativeFields(id,bind,add);
    attachShopFields(id,bind,add);
    attachBusinessFields(id,bind,add);
    if(live&&(!active(live.f)||!live.f.box.getClientRects().length))leave();
    if(answering&&!active(answering))stopAnswer(answering);
    if(selected&&!active(selected))selected=null;
  }
  let pending=false;
  function queue(){
    if(!pending){pending=true;requestAnimationFrame(scan)}
  }
  function focusField(){
    const f=selected&&active(selected)&&selected.input.getClientRects().length?selected.input:
      Array.from(document.querySelectorAll('.saig-field > :is(textarea,input), [data-saig-native] :is(textarea,input:not([type=hidden]))')).find(i=>i.getClientRects().length&&!i.disabled);
    if(f)f.focus();
    return map.get(f)||(f?{input:f,native:true}:null);
  }
  function mount(){
    if(!document.body)return;
    scan();
    const mo=new MutationObserver(changes=>{
      if(changes.some(c=>!c.target.closest?.('.saig-output,.saig-capture,.saig-tools,.saig-input-hint')))queue();
    });
    mo.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','open','readonly','disabled','data-view','data-role','aria-selected','lang']});
    window.addEventListener('resize',queue,{passive:true});
    document.addEventListener('focusin',queue);
    document.addEventListener('saig:format',e=>enableWriting(map.get(e.target)));
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&live){e.preventDefault();e.stopPropagation();leave()}
      else if(e.key.toLowerCase()==='k'&&(e.ctrlKey||e.metaKey)&&!e.isComposing&&focusField())e.preventDefault();
    },true);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAll()});
    const switchAudio=e=>{if(e.detail!==window)stopAll()};
    try{window.top.document.addEventListener('saig:audio-focus',switchAudio)}catch{}
    window.addEventListener('pagehide',()=>{
      stopAll();try{window.top.document.removeEventListener('saig:audio-focus',switchAudio)}catch{}
    });
    window.addEventListener('pageshow',e=>{if(e.persisted){queue();try{window.top.document.addEventListener('saig:audio-focus',switchAudio)}catch{}}});
    window.saigAiChat={
      open:focusField,close:stopAll,closeCall:leave,
      openCall:()=>{const f=focusField();if(f&&!f.native)startCall(f)},
      getState:()=>({appId:id,open:!!live||!!answering,callOpen:live?.type==='call',autoSpeak})
    };
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
  else mount();

  function attachAlertFields(id, bind, add) {
    if (!/^(?:0[1-9]|10|T01)$/.test(id)) return;
    const one = selector => document.querySelector(selector);
    const caption = (selector, text) => {
      for (const el of document.querySelectorAll(selector)) {
        if (el.placeholder !== text) el.placeholder = text;
        if (!el.getAttribute('aria-label') && !el.labels?.length) el.setAttribute('aria-label', text);
      }
    };
    const fields = (selector, { kind = 'draft', compact = true, search = false } = {}) => {
      const result = [];
      for (const el of document.querySelectorAll(selector)) {
        if (el.disabled || el.readOnly) continue;
        // 长按松手只触发已有的只读检索。即时筛选由输入事件完成。
        const send = search ? () => {
          if (el.isConnected && !el.disabled && el.matches('#q,#searchInput')) el.form?.requestSubmit();
        } : undefined;
        const field = el.closest('.saig-field') || bind(el, { kind, compact, send });
        if (field) result.push(field);
      }
      return result;
    };
    // 保留每一条备注的原控件、表单和提交语义，语音操作只跟随当前编辑项。
    const notes = selector => {
      const group = fields(selector);
      const current = group.find(box => box.contains(document.activeElement))
        || group.find(box => box.classList.contains('saig-alert-current')) || group[0];
      for (const box of group) {
        if (!box.classList.contains('saig-alert-note')) {
          box.classList.add('saig-alert-note');
          box.addEventListener('focusin', () => {
            if (box.classList.contains('saig-alert-current')) return;
            one('.saig-alert-note.saig-alert-current')?.classList.remove('saig-alert-current');
            box.classList.add('saig-alert-current');
          });
        }
        box.classList.toggle('saig-alert-current', box === current);
      }
    };
    // 两个巡逻列表会周期性重绘。仅在同一未结事件仍存在时复用其输入框，
    // 保留光标、未发送的文字和正在进行的听写；事件从列表移除便丢弃引用。
    const patrolNotes = () => {
      const list = one('#dispatchList,#taskList');
      if (!list) return;
      const selector = 'input[data-note-for]';
      const previous = list.saigDrafts || new Map();
      const current = new Map();
      for (const input of list.querySelectorAll(selector)) {
        if (input.disabled || input.readOnly) continue;
        const key = input.dataset.noteFor;
        const old = previous.get(key);
        if (old && !old.box.isConnected && !input.value) {
          input.replaceWith(old.box);
          if (old.focus && document.activeElement === document.body) {
            const { selectionStart, selectionEnd } = old.input;
            old.input.focus({ preventScroll: true });
            old.input.setSelectionRange(selectionStart, selectionEnd);
          }
        }
        const box = old?.box.isConnected ? old.box : (input.closest('.saig-field') || bind(input, { kind: 'draft', compact: true }));
        if (!box) continue;
        if (box === old?.box) current.set(key, old);
        else {
          const item = { box, input, focus: false };
          input.addEventListener('focus', () => { item.focus = true; });
          input.addEventListener('blur', () => queueMicrotask(() => {
            if (input.isConnected) item.focus = document.activeElement === input;
          }));
          current.set(key, item);
        }
      }
      list.saigDrafts = current;
      notes(selector);
    };
    // 无固定备注框的席位，提问紧邻本项的研判依据或复核队列，不接手处置动作。
    const question = (host, placeholder, before) => {
      const panel = one(host);
      if (!panel || panel.querySelector(':scope > .saig-alert-question')) return;
      const slot = add(panel, {
        key: 'review-' + id, placeholder, compact: true, purpose:placeholder,
        before: before ? panel.querySelector(':scope > ' + before) : null
      });
      if (slot) slot.classList.add('saig-alert-question');
    };
    switch (id) {
      case '01':
        question('.right .grow', '问客流分级或疏导要点', '#alertList');
        caption('#dispatchNote', '补充现场情况');
        fields('#dispatchInst', { compact: false });
        notes('#dispatchInst,#dispatchNote');
        patrolNotes();
        break;
      case '02':
        question('#view-monitor .alert-panel', '问车流与穿行风险', '#monitorAlertList');
        patrolNotes();
        break;
      case '03':
      case '04':
        caption('input[id^="note-"]', id === '03' ? '复核备注（派员时同步）' : '派单或核查备注');
        caption('input[id^="pnote-"]', '补充现场核查情况');
        notes('input[id^="note-"],input[id^="pnote-"]');
        break;
      case '05':
        question('#aiCard', '问聚集提示的复核依据', '#aiOverride');
        fields('#aiOvReason');
        break;
      case '06': {
        question('main .evidence', '问长条物品辨别要点');
        fields('#pNote');
        const label = (selector, value) => {
          const el = one(selector);
          if (el && el.textContent !== value) el.textContent = value;
        };
        label('#ls-root .ls-title', '合成样例 · 物品核查');
        label('#ls-run', '更换样例并核查');
        label('#ls-root .ls-watermark', 'AI 合成样例 · 仅作复核提示');
        label('#ls-root .ls-compliance span:first-child', '仅使用合成样例，不接收真实监控图。');
        const hint = one('#ls-truth');
        if (hint?.textContent.includes('随机种子')) hint.textContent = '调整场景、干扰物和角度，比较提示结果。';
        const err = one('#ls-err');
        if (err?.textContent.startsWith('压测失败')) err.textContent = '未能核查样例，请重试。';
        break;
      }
      case '07':
        caption('#anonLabelInput', '仅写外观，不填姓名');
        fields('#anonLabelInput,#inspectNote,#noteInput');
        break;
      case '08':
        question('.panel.verdict', '问遮挡或包裹提示的依据', '.actions');
        fields('#ovReason', { compact: false });
        break;
      case '09':
        caption('#q', matchMedia('(max-width: 460px)').matches ? '搜时间、衣着' : '描述时间、点位、衣着或随身物品…');
        fields('#q', { kind: 'query', search: true });
        fields('#ovReason', { compact: false });
        break;
      case '10':
        fields('#filterSearch', { kind: 'query', search: true });
        fields('#ovNoteInput');
        fields('#noteInput,#actionNote,#patrolNoteInput', { compact: false });
        break;
      case 'T01':
        question('.col-alerts', '问告警等级或复核顺序', '#alertList');
        fields('#noteInput,#ovrReason,input[data-r="note"]');
        // 原确认框通过输入框的父元素决定是否显示备注。首次开放后再包裹。
        fields('.confirm-memo:not([hidden]) #confirmNote,textarea[data-r="note"],textarea[name="notes"]', { compact: false });
        fields('#searchInput', { kind: 'query', search: true });
        fields('textarea[name="queryText"]', { kind: 'query', compact: false });
        break;
    }
  }

  // Keep each product's conversation, permissions, business actions and sentence playback.
  function attachNativeFields(id, bind, add) {
    const one = selector => document.querySelector(selector);
    function field(selector, opts = {}, onFocus = false) {
      for (const el of document.querySelectorAll(selector)) {
        if (el.closest('.saig-field') || el.readOnly || el.disabled) continue;
        const box = bind(el, { kind: 'draft', compact: onFocus && el.localName === 'input', ...opts });
        if (onFocus && box) box.dataset.saigSecondary = '';
      }
    }
    function native(selector) {
      for (const box of document.querySelectorAll(selector)) {
        const bar = box.querySelector('.dialog-actions:has(.dialog-mic), .talk-control');
        if (!bar || box.hasAttribute('data-saig-native')) continue;
        const call = bar.querySelector('.dialog-call, button:nth-of-type(2)');
        const mic = bar.querySelector('.dialog-mic, button:first-of-type');
        const input = box.querySelector('textarea,input:not([type]),input[type="text"]');
        if (!input || !mic || !call) continue;
        box.dataset.saigNative = id;
        mic.dataset.saigDictate = '';
        call.dataset.saigPhone = '';
        // A separate line keeps the partial transcript and neighbouring actions legible.
        const status = bar.querySelector('.dialog-hint, .talk-hint');
        if (id !== '32' && status) box.append(status);
        // A call is a new spoken turn. Do not include an unsent draft in the command.
        let draft;
        const active = () => call.getAttribute('aria-pressed') === 'true';
        const stop = () => { if (active()) call.click(); };
        let root = document;
        try { root = window.top.document; } catch {}
        const switchAudio = e => { if (e.detail !== box) stop(); };
        const takeAudio = () => root.dispatchEvent(new CustomEvent('saig:audio-focus', {detail:box}));
        const restore = () => {
          if (active()) {
            root.addEventListener('saig:audio-focus', switchAudio);
            return;
          }
          root.removeEventListener('saig:audio-focus', switchAudio);
          if (draft !== undefined && input.value !== draft) {
            input.value = draft;
            input.dispatchEvent(new Event('input', {bubbles:true}));
          }
          draft = undefined;
        };
        mic.addEventListener('pointerdown', takeAudio, true);
        // Some touch browsers also synthesize a zero-detail click after pointerup.
        // Native dictation already handled the touch. Keyboard clicks still work.
        let released = -Infinity;
        mic.addEventListener('pointerup', e => {
          if (e.pointerType === 'touch' || e.pointerType === 'pen') released = e.timeStamp;
        }, true);
        mic.addEventListener('click', e => {
          if (e.detail === 0 && e.timeStamp - released < 400) e.stopImmediatePropagation();
        }, true);
        input.addEventListener('input', e => { if (e.isTrusted) draft = undefined; });
        call.addEventListener('click', () => {
          if (active()) return;
          takeAudio();
          draft = input.value;
          input.value = '';
          // A denied permission may leave aria-pressed untouched. Wait for the native handler.
          setTimeout(restore, 0);
        }, true);
        new MutationObserver(restore).observe(call, { attributes: true, attributeFilter: ['aria-pressed'] });
        if (id === '32') one('#btnTopHandoff')?.addEventListener('click', stop, true);
      }
    }

    if (id === '22' || id === '24') {
      const creative = id === '22';
      const subject = creative ? '#theme-input' : '#newTitle';
      field(subject,{purpose:creative?'文创载体与视觉需求':'活动人数、预算与时间'});
      if(!creative)field('#eventRequest',{purpose:'核对活动主题、人数、场地和时段'});
      // Existing document import remains available at the point of composition.
      const label = one('label[for="' + subject.slice(1) + '"]');
      const upload = one('.saig-simple-shell .saig-file-input');
      const review = one('.saig-mode-bar .saig-mode-btn:first-child');
      if (label && review && upload && !label.parentElement.querySelector('[data-saig-brief]')) {
        const sheet = one('.saig-simple-shell');
        sheet.setAttribute('aria-label', '需求单核对');
        review.parentElement.setAttribute('aria-label', '返回工作台');
        sheet.querySelector('.saig-welcome-title').textContent = creative ? '核对文创需求' : '核对活动需求';
        sheet.querySelector('.saig-textarea').placeholder = creative ? '补充主题、配色或物件…' : '补充时间、地点或人数…';
        for (const button of sheet.querySelectorAll('.saig-composer-tools .saig-btn')) {
          if (button.textContent.trim() === '清空对话') button.querySelector('span').textContent = '清空';
          if (!button.hasAttribute('aria-label')) button.setAttribute('aria-label', button.textContent.trim());
        }
        const pick = document.createElement('button');
        pick.type = 'button';
        pick.dataset.saigBrief = '';
        pick.textContent = '导入需求单';
        pick.addEventListener('click', () => upload.click());
        upload.addEventListener('change', () => {
          if (!upload.files?.length) return;
          if (!creative) one('#btnCancelModal')?.click();
          review.click();
        }, true);
        label.after(pick);
      }
      const notice = one('.saig-simple-shell .saig-composer-notice');
      if (notice?.textContent.startsWith('已读取本地')) notice.textContent = '文件已在本机读取，请核对后再生成。';
      // Attached documents stay in the original importer. Speech edits the draft only.
      field('.saig-simple-shell .saig-textarea', { localOnly: true });
      if (creative) {
        field('#art-gen-prompt');
        field('#signoffNote', { localOnly: true });
        field('#story-input', { localOnly: true }, true);
      } else {
        field('#editCoreValue, #editXhsBody, #editMomentsBody, #posterArtPrompt, #summaryNoteInput');
        field('#reminderMessage, #aiJudgeOverrideNote, #regNote', { localOnly: true });
        field('#newNotes, #editAudience, #aiJudgeCustomInput', { localOnly: true }, true);
      }
    }
    if (id === '23') {
      native('#askForm, #tourAskForm');
      field('#aiOverrideNote', { localOnly: true });
    }
    if (id === 'T04') {
      native('#qa-form, #v-ask-form');
      field('#craft-theme',{purpose:'文创主题构思'});
      field('#na-title',{purpose:'起草活动标题'});
      field('#craft-notes, #na-audience', { localOnly: true }, true);
    }
    if (id === '25') {
      const home = one('#home');
      const files = one('#files');
      if (home && files?.parentElement === home && !home.querySelector('[data-saig-rights]')) {
        const ask = add(home, { key: 'rights', placeholder: '问标识要求或版权登记', before: files, compact: true });
        if (ask) ask.dataset.saigRights = '';
      }
      field('#aiOverrideNote', { localOnly: true });
    }
    if (id === '26' || id === 'T05') {
      native('#askForm');
      field('#nNotes', { localOnly: true }, true);
      field('textarea#nBrief, textarea#reviewNote, textarea#comment, textarea#note, textarea[name="note"]', { localOnly: true });
    }
    if (id === '27') {
      native('#composer');
      const previous = one('#expand'), collapse = one('#collapse');
      if (previous?.textContent === '展开对话') previous.textContent = '记录与导入';
      if (collapse?.textContent === '收起对话') collapse.textContent = '收起记录';
      field('#cqNote, #overrideReason', { localOnly: true });
    }
    if (id === '28') {
      const inspection = one('#ajDesc');
      if (inspection?.placeholder.startsWith('例如：主舞台')) inspection.placeholder = '如舞台线缆裸露。留空按清单与照片初审';
      field('#remark, #rwNote, #soNote, #ajDesc, #ajOvReason, #cProjectForm textarea[name="roster"]', { localOnly: true });
    }
    if (id === '31') {
      native('.saig-composer-wrap');
      const situation = one('.saig-composer-wrap textarea');
      if (situation?.placeholder.startsWith('描述企业现状')) situation.placeholder = '说说行业、规模、现有系统、难题和预算…';
      for (const b of document.querySelectorAll('.saig-tool-row > button:not([aria-label])')) {
        b.setAttribute('aria-label', b.textContent.trim());
        if (!b.title) b.title = b.textContent.trim();
      }
      field('#oralInput, #painNote, #overrideReasonInput', { localOnly: true });
    }
    if (id === '32') {
      native('#chatForm');
      field('#deskReplyInput, #handoffNote, #deskTriageInput', { localOnly: true });
      const panel = one('#guestView .quick-panel');
      const ribbon = one('#uiPrivacyRibbon');
      const en = document.documentElement.lang === 'en';
      if (ribbon && ribbon.querySelector('strong')) {
        ribbon.title = ribbon.textContent.trim();
        ribbon.textContent = en ? 'Please do not send ID numbers or photos.' : '请勿提交证件号码或照片。';
      }
      if (!panel || !one('#chatForm[data-saig-native]')) return;
      let shortcuts = panel.querySelector('[data-saig-topics]');
      if (shortcuts?.lang === (en ? 'en' : 'zh')) return;
      shortcuts?.remove();
      shortcuts = document.createElement('div');
      shortcuts.dataset.saigTopics = '';
      shortcuts.lang = en ? 'en' : 'zh';
      // Dispatch the hotel's own bilingual prompts. Keep the full topic index available.
      const topics = [
        ['stay', /早餐|breakfast/i, '早餐时间', 'Breakfast'],
        ['nearby', /黎黄陂|Lihuangpi/i, '附近散步', 'Walks'],
        ['history', /建的|built/i, '建筑故事', 'History']
      ];
      for (const [group, match, zh, eng] of topics) {
        const action = document.createElement('button');
        action.type = 'button';
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        const use = document.createElementNS(svg.namespaceURI, 'use');
        svg.setAttribute('class', 'ic ic-sm');
        svg.setAttribute('aria-hidden', 'true');
        use.setAttribute('href', '#i-' + ({stay:'clock',nearby:'pin',history:'columns'})[group]);
        svg.append(use);
        action.append(svg, en ? eng : zh);
        action.addEventListener('click', () => {
          one('#catTabs button[data-cat="' + group + '"]')?.click();
          const target = Array.from(panel.querySelectorAll('.question-chip')).find(b => match.test(b.textContent));
          if (target) {
            const input = one('#chatInput'), draft = input.value;
            target.click();
            if (!input.value) input.value = draft;
          } else {
            panel.dataset.fullTopics = 'true';
            more.setAttribute('aria-expanded', 'true');
          }
        });
        shortcuts.append(action);
      }
      const more = document.createElement('button');
      more.type = 'button';
      more.textContent = '···';
      more.setAttribute('aria-label', en ? 'All topics' : '全部话题');
      more.setAttribute('aria-expanded', String(panel.dataset.fullTopics === 'true'));
      more.addEventListener('click', () => {
        panel.dataset.fullTopics = String(panel.dataset.fullTopics !== 'true');
        more.setAttribute('aria-expanded', panel.dataset.fullTopics);
      });
      shortcuts.append(more);
      panel.prepend(shortcuts);
    }
  }

  function attachShopFields(id, bind, add) {
    if (!['17', '18', '19', '20', '21', '34'].includes(id)) return;
    const get = sel => document.querySelector(sel);
    const all = sel => document.querySelectorAll(sel);
    const fields = (sel, options) => {
      for (const input of all(sel)) {
        if (input.closest('.saig-field') || input.disabled || input.readOnly || !input.getClientRects().length) continue;
        // 原标签内加入按钮后，辅助阅读仍只读出本字段的名称。
        if (!input.matches('[aria-label],[aria-labelledby]')) {
          const label = input.labels?.[0];
          const name = label?.querySelector(':scope > span')?.textContent.trim() ||
            [...(label?.childNodes || [])].find(n=>n.nodeType===3 && n.data.trim())?.data.trim() || ({
            'c-remark':'点餐备注','e-desc':'菜品介绍',voiceInput:'销售和进货记录',
            draftTextarea:'店主回复草稿',overrideReasonInput:'复核理由',
            'img-prompt':'美食或门店画面描述','cg-prompt':'活动主题和设计要求',
            'j-text':'待审核的门店文案','c-text':'待检查的宣传语','j-ov-reason':'门店复核理由'
          })[input.id];
          if (name) input.setAttribute('aria-label',name);
        }
        bind(input, {kind:'draft', ...options});
      }
    };
    // 限定到已知的状态文字，保留控件、原始业务数据和用户输入。
    const label = (sel, pattern, replacement) => {
      for (const el of all(sel)) {
        for (const child of el.childNodes) {
          if (child.nodeType !== 3) continue;
          const next = child.data.replace(pattern, replacement);
          if (next !== child.data) child.data = next;
        }
      }
    };
    const privateNote = {localOnly:true};
    if (['18','19','21'].includes(id) && document.body.classList.contains('saig-mode-simple')) {
      document.body.classList.remove('saig-mode-simple');
    }

    if (id === '17') {
      label('.col-badge', /SSE\s*|服务端/g, '');
      label('#st span', /\s*·\s*传单 \d+\s*ms/, '');
      const query = get('#c-q');
      if (query && !query.closest('.saig-field,[data-saig-native]')) {
        const form = get('#c-ask');
        query.placeholder = '几个人吃，有什么忌口？';
        query.setAttribute('aria-label','口味、人数和预算');
        // 这里只能询问菜单。加入购物车、确认订单仍走原有操作。
        const field = bind(query, {kind:'native', send:()=>form.requestSubmit()});
        const ask = form.querySelector('button[type=submit]');
        const tools = field?.querySelector('.saig-tools');
        if (ask && tools) {
          ask.textContent = '帮我搭配';
          tools.append(ask);
        }
        // 只朗读这次提问的回执。菜单刷新也会重画同一组卡片，不应重复播报。
        form.addEventListener('submit', () => {
          if (query.value.trim()) form.dataset.readReply = '1';
        }, true);
        query.closest('.cust')?.addEventListener('click', e => {
          if (e.target.closest('[data-act="ask"]')) form.dataset.readReply = '1';
        }, true);
        field?.addEventListener('pointerdown', e => {
          if (e.target.closest('.saig-mic,.saig-phone')) window.saigTTS?.stop?.();
        });
      }
      const pending = get('#c-ask[data-read-reply]');
      const reply = pending && get('#c-thread .answer:last-child .reply:not(.loading)');
      if (reply) {
        delete pending.dataset.readReply;
        const chat = window.saigAiChat?.getState?.();
        // 长辈模式自带报菜和金额播报，避免重叠。
        if (!document.hidden && !document.body.classList.contains('elder') && !chat?.open && chat?.autoSpeak!==false && reply.nextElementSibling?.classList.contains('meta')) {
          const lines = reply.textContent.replace(/点卡片下方按钮一键加入：?/, '').match(/[^。！？；\n]+[。！？；]?/g) || [];
          lines.forEach((line,i)=>{
            if (window.saigTTS?.available) {
              window.saigTTS.speak(line,{lang:'zh',role:'warm',playbackRate:.94,queue:i>0,endpoint:'./api/tts'});
            } else if (window.speechSynthesis && window.SpeechSynthesisUtterance) {
              const utterance = new SpeechSynthesisUtterance(line);
              utterance.lang = 'zh-CN';
              speechSynthesis.speak(utterance);
            }
          });
        }
      }
      fields('#c-remark, input[id^="a-ov-reason-"]', privateNote);
      fields('#e-desc');
      label('.review-card .judge-meta .tag', /^(?:[^·]+)\s*·\s*\d+\s*ms$/i, '已核验');
      label('.admin-ov-form option', /^[A-Z_]+\s*·\s*/, '');
      const issues = {
        sold_out_conflict:'菜品已售罄', missing_item:'找不到菜品', price_recalculated:'已按现价核算',
        dietary_violation:'与忌口冲突', spice_conflict:'辣度冲突', over_budget:'超出预算',
        ratio_imbalance:'搭配比例需调整', allergy_cross_contact_check:'需核对过敏原交叉接触',
        budget_insufficient:'预算不足', no_compliant_combo:'暂无满足要求的搭配'
      };
      const foods = {egg:'蛋类',peanut:'花生或坚果',spicy:'辛辣',cilantro:'香菜',scallion:'葱',garlic:'蒜',
        ginger:'姜',seafood:'海鲜或水产',shrimp:'虾类',fish:'鱼或鱼籽',alcohol:'酒精',dairy:'乳制品',
        pork:'猪肉',beef:'牛肉',sesame:'芝麻',soy:'豆制品'};
      label('.review-card .judge-meta .hot', /^allergen_([a-z]+)$/, (_,k)=>'需核对'+(foods[k]||'过敏原'));
      label('.review-card .judge-meta .hot', /^redline_(.+)$/, (_,category)=>/[\u3400-\u9fff]/.test(category)?category:'不支持此要求');
      label('.review-card .judge-meta .hot', /^[a-z]+(?:_[a-z]+)+$/, s=>issues[s]||'需店长复核');
    }
    if (id === '18') {
      label('#activeOwnerMeta', /\s*·\s*隔离存储：.*/, ' · 仅本账户可见');
      label('#tab-security .badge', /^令牌作用域已锁定$/, '仅本账户可访问');
      label('#vaultInfoList dt', /^专属本地账本文件$/, '存储范围');
      label('#vaultInfoList dd', /^.*data\/accounts\/.*$/, '当前门店专属账本');
      label('.model-chip', /本地测算模型/, '销量测算');
      label('#tab-voice .section-sub', /^支持实时语音口述.*$/, '说出销售和进货情况，核对明细后入账。');
      const events = {
        LOGIN_SUCCESS:'登录成功', LOGIN_FAILED:'登录失败', LOGOUT:'退出',
        LEDGER_COMMIT:'记入账本', LEDGER_DELETE:'删除记录', OWNER_EXPORT:'导出账本',
        UNAUTHENTICATED_ACCESS:'未登录访问', INVALID_OR_EXPIRED_TOKEN:'登录已失效',
        CROSS_ACCOUNT_DENIED:'跨店访问已阻止', CROSS_ACCOUNT_DELETE_DENIED:'跨店删除已阻止',
        CROSS_ACCOUNT_WRITE_DENIED:'跨店记账已阻止'
      };
      const levels = {info:'正常', warn:'提醒', high:'重要', critical:'紧急'};
      label('#auditBody strong', /^[A-Z_]+$/, s=>events[s] || '账户操作');
      label('#auditBody .badge', /^[a-z]+$/, s=>levels[s] || s);
      const owner = get('#vaultInfoList .kv-row:nth-child(3) dd')?.textContent;
      if (owner) label('#auditBody td', /^owner_[a-z_]+$/, s=>s===owner?'当前账户':'其他账户');
      label('#auditBody td:nth-child(5)', /^(?:\/api\/|data\/).*/, '账户记录');
      label('#auditBody td', /^HTTP (\d+)$/, (_, code) => +code < 400 ? '完成' : '已阻止');
      label('#exportStatusText', /^已生成本账户保险箱快照：.*?（/, '已保存账本快照（');
      label('#exportStatusText', /（归属权声明：OWNER_ONLY_LOCAL_ACCOUNT）/, '（仅供本账户使用）');
      fields('#voiceInput', {
        ...privateNote,liveInput:'演示账本只做试算，挂断清除未核对的明细',
        send:()=>get('#parseBtn')?.click(),
        localReply:text=> /买|卖|进货|采购|收入|支出|收款|付了/.test(text)
          ? '点“转文字”带回这笔记录，再解析明细。核对商品、数量和金额后确认入账。'
          : '可以说“今天卖了三碗面”，或报出进货数量和总价。'
      });
    }
    if (id === '19') {
      const strip=get('#kpiStrip');
      if(strip)add(strip.parentElement,{
        key:'reviewStats',before:strip,compact:true,localOnly:true,liveInput:'只问模拟评价统计或回复方法',
        placeholder:'问待回复的差评数、好评率或回复建议',
        localReply:words=>{
          if(/怎么回|如何回|回复建议|话术/.test(words))return '先回应顾客的具体问题，说明核实和改进办法。请勿索取联系方式、诱导好评或承诺未核实的补偿。回复须由店主核对后发送。';
          const lines=[];
          function value(label,selector){
            const n=get(selector)?.textContent.trim();
            if(n&&/[0-9]/.test(n))lines.push(label+'为'+n+'。');
          }
          if(/总数|总共|一共|多少条评价|多少条评论/.test(words))value('评价总数','#kpiTotal');
          if(/好评/.test(words))value('好评率','#kpiPositiveRate');
          if(/已回|发了|已发/.test(words))value('已回复','#kpiSent');
          if(/差评|待回|没回/.test(words)){
            if(/差评.{0,4}(?:占|比例|率)/.test(words))lines.push('当前看板未列出差评占比。');
            value('待回复差评','#kpiNegPending');
          }
          return lines.join('')||'可以问评价总数、好评率、待回复差评或已回复的数量。';
        }
      });
      label('#stageSseText,.col-badge', /SSE\s*/g, '');
      label('#aiJudgeModelPill', /^(?:模型：.*|本地多因子推理引擎)$/, '已分析');
      label('#draftSourcePill', /^(?:AI 改写 · .*|本地多变体引擎.*)$/, '草稿待核对');
      label('#toast', /已由 AI（[^）]+）/, '已');
      label('#overrideErrorBox,#complianceAlertBox,#complianceLiveStatus,#toast,#addFormError', /\[HTTP \d+\]\s*|\s*\(HTTP \d+\)|后端/g, '');
      label('.ai-override-head strong', /^人工覆写裁决.*/, '店主复核');
      label('.ai-override-hint', /^记录将.*/, '调整会保存在复核记录中');
      label('#toast', /^AI 裁决完成：[A-Z_]+$/, '评价分析完成，请核对回复草稿');
      label('#toast', /^已完成人工覆写（[A-Z_]+）.*/, '店主调整已保存');
      label('#aiJudgeDecisionBadge,#guardrailModal .redline-table td,#aiJudgeRiskFlags .chip,#overrideDecisionSelect option',
        /^[A-Z]+(?:_[A-Z]+)+\s*·\s*/, '');
      fields('#custContent,#newContent', {
        ...privateNote,
        localReply:text=> /漏|慢|凉|洒|破|错/.test(text)
          ? '建议写清哪道菜、到手时的情况和希望如何处理。点“转文字”核对后再提交。'
          : '可以说说口味、份量和配送情况。点“转文字”把原话带回评价框。'
      });
      fields('#draftTextarea,#overrideReasonInput', {
        ...privateNote,
        localReply:text=> /电话|地址|微信|私聊|联系/.test(text)
          ? '请去掉联系方式和地址，改为引导顾客通过订单页联系店铺。'
          : '先回应具体问题，再说明如何核实和改进。点“转文字”核对回复后，由店主确认发送。'
      });
    }
    if (id === '20') {
      fields('#img-prompt,#cg-prompt,#j-text,#c-text');
      fields('#ed-fields textarea[data-kind="textarea"],#ed-fields input[data-path$=".titleA"],#ed-fields input[data-path="menu.title"]');
      fields('#j-ov-reason', privateNote);
      label('#ai-photo-studio .judge-sub', /^接入实时文生图模型.*$/, '主图与门店文案、菜价自动合成，保留 AI 辅助生成角标和 AIGC 元数据。');
      label('#ai-campaign-card .judge-sub', /^输入任意节气.*$/, '输入活动主题，即可更新海报配色、版式、文案和印刷文件。');
      label('#img-meta .jv-tag', /^云端实时生图已就绪.*$/, '可更换主图');
      label('#img-meta[data-locked] .cg-model-badge', /^.+(?: · |\bimage-).+$/i, 'AI 辅助生成');
      label('#img-meta[data-locked]>span', /^正在调用 AI 实时生图引擎.*/, '正在制作主图并写入 AIGC 标识…');
      label('#j-ov-dec option', /^[A-Z_]+\s*·\s*/, '');
      label('#j-result .okbox code', /^[A-Z_]+$/, s=>({COPY_APPROVED:'合规通过',REWRITE_REQUIRED:'需改写完善',REDLINE_BLOCKED:'已拦截'})[s]||'已复核');
      const flags = {
        ad_law_superlative:'极限词', food_health_claim:'食品功效宣称', fake_review_or_rebate:'虚假评价或返利',
        celebrity_portrait_risk:'肖像风险', missing_ai_label:'缺少 AI 辅助生成标识', exaggerated_slang:'过度夸张用语',
        coercive_promo:'焦虑诱导促销', absolute_promise:'绝对化承诺', inducement_promo:'诱导转发或返利',
        unverified_price_claim:'无依据的低价宣称'
      };
      label('.jv-flag', /^[a-z]+(?:_[a-z]+)+$/, s=>flags[s]||'需核对文案');
      label('#cg-meta .cg-model-badge', /本地动态参数引擎/, '版式已更新');
      label('#cg-meta .cg-comp span', /checkDeep\(\)\s*/g, '');
      for (const el of all('.jv-metrics .jv-tag,.cg-tags .jv-tag,#img-meta>span')) {
        if (!el.hidden && /^(?:模型：|耗时\s)/.test(el.textContent)) el.hidden = true;
        else if (el.textContent.includes(' · 耗时')) el.textContent = '已合成到海报预览';
      }
    }
    if (id === '21') {
      label('#stageSseBadge', /SSE\s*/, '');
      label('.stage-pane-head>span', /店主营销收银后台\s*·\s*/, '店主工作台');
      label('.saig-phone-notch>span:first-child', /^9:41 · 顾客真机独立页$/, '顾客端');
      label('#stagePhoneTag', /^\?.*$/, s=>s.includes('enroll')?'入会':'熟客卡');
      const warnings = {
        QUIET_HOURS_DEFERRED:'休息时段暂停提醒', FREQUENCY_CAP_REACHED:'已达提醒上限',
        RECENT_CONTACT_COOLDOWN:'近期已联系', JUST_VISITED_COOLDOWN:'近期已到店',
        COPY_COMPLIANCE_VIOLATION:'文案不合规', MEMBER_UNSUBSCRIBED:'顾客已退订',
        COPY_COMPLIANCE_BLOCKED:'文案已拦截', CONSENT_REQUIRED:'尚未授权',
        CONSENT_REQUIRED_BLOCKED:'尚未授权', FREQUENCY_LIMIT:'超出授权频次',
        PII_SENSITIVE_DATA_BLOCKED:'含隐私信息', REAL_PHONE_BLOCKED:'含真实号码',
        ID_CARD_BLOCKED:'含证件号码', FALSE_PROMOTION_BLOCKED:'活动信息需核实',
        MARGIN_GUARDRAIL_TRIGGERED:'优惠幅度需复核', LOSS_MAKING_DISCOUNT_REJECTED:'优惠会产生亏损',
        REDLINE_BLOCKED:'禁止发送', DEFER_COOLDOWN:'延后提醒', REACH_RECOMMENDED:'建议提醒',
        COUPON_ALREADY_USED:'券已核销', COUPON_EXPIRED:'券已过期', COUPON_OWNER_MISMATCH:'用券人不符',
        COUPON_THRESHOLD_NOT_MET:'未达用券门槛'
      };
      label('.td-risk-flag,#complianceLogBody td:nth-child(4),.td-override-badge,.td-override-badge strong,#toast',
        /\b[A-Z]{2,}(?:_[A-Z]+)+\b/g, s=>warnings[s] || '需要复核');
      label('.td-ev', /^红线门禁（.*?）：consent=.*/, '当前授权不允许发送提醒');
      label('.td-override-box label', /^人工覆写原因（.*$/, '调整原因');
      label('.td-override-box option', /（[A-Z_]+）$/, '');
      label('#composerResult strong,#composerResult span,#auditSelfCheckResult strong,#auditSelfCheckResult span',
        /后端(?:原子|红线硬)拦截（HTTP [^）]+）/, '已拦截');
      fields('#composerMessageInput,#newTplContent,[data-ov-field="reason"]', {
        ...privateNote,
        localReply:()=> '只向已授权的顾客发送到店提醒。核对称呼、内容和退订方式后，再由店主确认。'
      });
      const grid = get('#kpiGrid');
      if (grid?.childElementCount && !get('#panel-analytics .saig-field')) {
        // 只读当前已展示的统计，不查会员名单，不触达顾客。
        add(grid.parentElement, {
          key:'repeat', before:grid, compact:true, localOnly:true,liveInput:'只问模拟门店的复购统计，不联系顾客',
          placeholder:'查复购率、客单价或退订率',
          localReply(text) {
            const period = get('#cycleWindow')?.textContent || '';
            const wanted = text.match(/(\d+)\s*天/);
            if (wanted && period.match(/\d+/)?.[0]!==wanted[1]) return '当前展示'+period+'的数据。请先切换统计时段。';
            if (/多久|周期|间隔/.test(text)) return period+'的复购间隔，'+get('#cycleMetrics').textContent+'。';
            const metric = /退订/.test(text) ? 'unsubscribe' : /客单|实付|收入/.test(text) ? 'aov'
              : /券/.test(text) ? 'couponLift' : /复购|回头/.test(text) ? 'repurchase' : '';
            const card = grid.querySelector('[data-drill="'+metric+'"]');
            if (!card) return '可以查询当前时段的复购率、客单价、用券差异和退订率。';
            const name = card.querySelector('.kpi-label>span').textContent;
            const value = card.querySelector('.kpi-value').textContent.replace(' pp',' 个百分点');
            const ratio = card.querySelector('.kpi-ratio').textContent.replace(' vs ','，').replace(' / ','，');
            return name+'为'+value+'。'+ratio+'。';
          }
        });
      }
    }
    if (id !== '34') return;
    label('.shortcuts dd', /^语音助手$/, '聚焦排班口令');
    label('#aiVerdict .meta .tag', /^.*(?:在线模型|本地多因子推理)$/, '已核验班表');
    label('#dialogTitle', /^AI 排班助手回复$/, '排班建议');
    label('#panel p', /^模型建议 · /, '排班建议 · ');
    fields('#aiForm input[name="note"],#panel textarea', privateNote);
    const main = get('#main'), shortcut = get('#voice');
    if (!main || !shortcut) return;
    const picker = get('#who');
    if (picker && shortcut.dataset.selectStaff) {
      delete shortcut.dataset.selectStaff;
      picker.focus();
    }
    if (!shortcut.dataset.commandTarget) {
      shortcut.dataset.commandTarget = 'words';
      // 现有 Alt + Shift + V 路径仍可用，焦点跟随正在使用的角色。
      shortcut.addEventListener('click', e=>{
        e.preventDefault();
        e.stopImmediatePropagation();
        const active = document.activeElement;
        const frame = active?.matches('#mgrFrame,#partnerFrame') ? active : get('#mgrFrame');
        (get('#words') || frame?.contentDocument?.getElementById('words'))?.focus();
      },true);
    }
    if (document.body.classList.contains('mode-split') || !get('#nav [aria-current]') || get('#command')) return;
    const partner = document.body.classList.contains('mode-partner');
    // 原生 #command 的提交由排班模块负责，复用员工权限、工时限制和请假确认。
    const form = document.createElement('form');
    form.id = 'command';
    form.className = 'wrap shop-command';
    form.setAttribute('aria-label',partner?'我的班次与打卡':'排班与工时');
    const words = document.createElement('input');
    words.id = 'words';
    words.saigAnswer=(text,signal)=>typeof window.saigPreviewShift==='function'
      ?window.saigPreviewShift(text,signal):shiftHelp(text);
    words.autocomplete = 'off';
    words.maxLength = 160;
    words.placeholder = partner ? '查我的班次，或说出打卡口令' : '查排班、工时，或询问谁能替班';
    words.setAttribute('aria-label','排班口令');
    words.setAttribute('aria-keyshortcuts','Alt+Shift+V');
    words.required = true;
    const action = document.createElement('button');
    action.type = 'submit';
    action.className = 'primary shop-execute';
    action.textContent = '执行口令';
    const choices = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = '常用口令';
    choices.append(summary);
    const examples = ['播报我的今日班次','查看今日排班','我的下一班请假','开始培训','上岗打卡','暂停休息','继续上岗','下岗结算','朗读计时','查看工时'];
    if (!partner) examples.push('朗读排班','AI体检排班','朗读AI裁决','采纳AI重排','把周六早班空位补齐');
    for (const example of examples) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'soft small';
      btn.textContent = example;
      btn.onclick = ()=>{
        words.value = example;
        words.dispatchEvent(new Event('input',{bubbles:true}));
        choices.open = false;
        words.focus();
      };
      choices.append(btn);
    }
    const note = document.createElement('p');
    note.className = 'muted';
    if (!partner) {
      const switcher = document.createElement('button');
      switcher.type = 'button';
      switcher.className = 'plain small';
      switcher.textContent = '切换员工';
      switcher.onclick = ()=>{
        choices.open = false;
        if (get('#who')) return get('#who').focus();
        shortcut.dataset.selectStaff = '1';
        get('#nav [data-do="tab:1"]')?.click();
      };
      choices.append(switcher);
    }
    note.textContent = '请勿输入个人信息。提交后优先在本地识别口令，未匹配的短句会交给 AI 结合虚拟班表分析。';
    choices.append(note);
    form.append(words,action,choices);
    main.before(form);
    function shiftHelp(text) {
        if (/请假|重排|打卡|结算|补齐|上岗|下岗/.test(text)) return '请核对口令后点击执行。通话不会更改班表和打卡记录。';
        if (/计时|工时/.test(text)) {
          const timer = get('#main #timer');
          if (timer) return '当前有效工时为'+timer.textContent+'。';
          const duration = get('#main .partner-identity p strong,#main .stack:has(>.ledger) h2');
          return duration ? '正式工时为'+duration.textContent.replace(/^正式工时\s*/,'').split('·')[0].trim()+'。' : '可以打开工时明细，查看正式工时和模拟记录。';
        }
        if (!partner && /班表|排班|缺人|空位|补岗|替班|班次|冲突/.test(text)) {
          const board = get('#main .board');
          if (!board) return '请打开排班工作台，再查询当前班表。';
          const today = /今[日天]/.test(text);
          if (today && !board.querySelector('th.today')) return '这张班表不含今天。请先切回今天。';
          const range = today ? '今天' : '当前班表';
          const slots = [...board.querySelectorAll(today?'td.today .slot':'.slot')];
          const unfilled = slots.filter(slot=>slot.classList.contains('empty'));
          const summary = range+'共'+slots.length+'个班次，待补岗'+unfilled.length+'个。';
          if (/冲突/.test(text)) return summary+'本周冲突'+get('#main .stats div:nth-child(3) dd').textContent+'处。';
          return summary+unfilled.slice(0,2).map(slot=>slot.getAttribute('aria-label')+'。').join('');
        }
        if (partner && /班表|排班|上班|班次|有班/.test(text)) {
          const cards = [...all('#main .partner-card[aria-label]')];
          if (cards.length) {
            const today = /今[日天]/.test(text);
            const list = cards.filter(card=>!today || card.classList.contains('current-day'));
            return list.length ? list.map(card=>card.getAttribute('aria-label')).join('。')+'。' : '今天没有安排班次。';
          }
        }
        return partner ? '可以查询自己的班次，或输入培训和打卡口令。' : '可查今日排班、工时，也可以询问哪个时段需要替班。';
    }
    const field = bind(words,{kind:'native',localOnly:true,liveInput:'只核对虚拟班表，通话不执行打卡或请假',localReply:shiftHelp});
    field?.querySelector('.saig-tools')?.append(action);
  }

  function attachBusinessFields(id,bind,add){
    if (!/^(?:1[1-6]|30|33|T02|T03)$/.test(id)) return;
    const one=s=>document.querySelector(s);
    const attach=(selector,opts={})=>{
      for(const node of document.querySelectorAll(selector)){
        if(node.disabled||node.readOnly)continue;
        const field=node.closest('.saig-field')||bind(node,opts);
        if(field&&opts.secondary)field.classList.add('saig-secondary');
      }
    };
    const local=(localReply,more={})=>({localOnly:true,localReply,...more});
    const caution=()=> '把要说明的情况说清楚就可以。点转文字放进草稿，核对无误后再提交。';
    const lookup=(s,more={})=>attach(s,local(()=> '说出要查的关键词，再点转文字，按当前页面的条件查找。',{compact:true,...more}));
    if(id==='11'){
      attach('#text',{purpose:'带饭需求核对'});
      attach('#reason,#appealReason,textarea[name="note"]',local(caution,{secondary:true}));
    }
    if(id==='12'){
      attach('#question,#attack',local(text=>/电话|号码|住址|联系方式|宿舍|寝室/.test(text)
        ? '请用校内公共地点约定交接，不需要提供联系方式或寝室信息。'
        : '可以先问时间和公共交接点。点转文字把问题放回输入框，核对后再发送。',{compact:true}));
      lookup('#search');
    }
    if(id==='13'){
      attach('#crTitle',{compact:true,purpose:'核对担保积分'});
      lookup('#search');
      attach('#arbOpinion,#arbReason,#disputeReason,textarea[name="reason"]',local(caution));
    }
    if(id==='14'){
      const rules=one('#view .rule-sheet');
      if(rules)add(rules.parentElement,{key:'creditRules',before:rules,placeholder:'问豚豚，信用分怎么算？',purpose:'解释公开信用规则',localReply:words=>{
        const topics=[[/申诉|复核/,'人工复核'],[/履约/,'履约率'],[/星级|评分|平均星/,'收到的平均星级'],[/违约|信用|算分|积分/,'信用分'],[/评价|互评/,'评价资格'],[/异常|隔离/,'处置方式'],[/刷分|高频/,'同伴高频']];
        const list=[...rules.querySelectorAll('dt')],term=topics.find(([match])=>match.test(words))?.[1];
        const row=list.find(r=>words.includes(r.textContent))||list.find(r=>r.textContent===term);
        return row?row.textContent+'。'+row.nextElementSibling.textContent:'可以问我信用分怎么算、谁能互评、哪些订单会隔离，或如何申请复核。';
      }});
      lookup('#search');
      attach('textarea[name="appealText"],textarea[name="reason"],textarea[name="aiAppealText"]',local(()=> '说说互助发生的时间、结果和需要复核的地方。不要写真实姓名和电话。'));
    }
    if(id==='15'){
      attach('#reqText',{purpose:'核对时间、地点和积分'});
      lookup('#histQ');
      attach('#stressText',local(caution,{secondary:true}));
    }
    if(id==='16'){
      const page=one('#ownerShell #page');
      if(page?.querySelector('#diaryBody')){
        add(page,{key:'diaryTalk',placeholder:'让豚豚读读这篇日记',before:page.querySelector('.tabs'),
          purpose:'朗读当前虚拟日记',localOnly:!page.querySelector('.title h1')?.textContent.includes('示例'),localReply:words=>{
            const persona=page.querySelector('.persona-chip')?.textContent?.trim()||'豚豚';
            const lines=Array.from(page.querySelectorAll('#diaryBody .event:not(.ghost) .ev-body p'),p=>p.textContent.trim()).filter(Boolean);
            if(!lines.length||privateText(lines.join('')))return '请在日记里查看这次协商记录。';
            const chosen=/最后|结果|结局/.test(words)?lines.slice(-1):/开始|开头|第一/.test(words)?lines.slice(0,1):lines;
            return persona+'。'+chosen.join('。').slice(0,440);
          }});
      }
      attach('#diaryDraft',local(()=> '可以先说谁帮了你、约定是什么，再说说最后的结果。点转文字把故事写进日记。'));
      attach('#logText',local(()=> '每行写一条对话，先写时间和说话人，再写内容。',{secondary:true}));
      attach('.ovnote',local(caution,{compact:true}));
    }
    if(id==='30'){
      attach('#shop-story,#merged',{purpose:'摊位资料草拟'});
      attach('#who,#what,#where',{secondary:true,purpose:'核对摊位、商品与位置'});
      attach('#intentNote',local(caution,{compact:true}));
      const question=one('#question');
      if(question){
        attach('#question',{kind:'native',compact:true,send:()=>question.form?.requestSubmit(),
          answer:(text,signal)=>question.saigAnswer?.(text,signal)});
      }
    }
    if(id==='33'){
      const guide=()=> '从一个地方、一件小事或一句想说的话开始。你的话留在这台设备上，点转文字就能继续写。';
      attach('#activeStepTextarea,#letterEditTextarea',local(guide));
      attach('#keywordsInput',local(()=> '选三个想留给未来的词，用顿号隔开，再点转文字。',{compact:true}));
    }
    if(id==='T02'){
      attach('#f-text',{purpose:'核对求助条件'});
      attach('#f-helperProbe,#f-probeText',local(()=> '约好时间和公共交接地点就行，不要透露宿舍号和联系方式。',{compact:true}));
      attach('#f-disputeReason,#f-disputeReason-r,#f-appeal,#f-settleReason,#f-draft',local(caution,{secondary:true}));
    }
    if(id==='T03'){
      const ask=one('textarea[data-bind="ask"]');
      if(ask&&!ask.closest('[data-saig-native]')){
        const parent=ask.closest('.ask-row');
        const field=ask.closest('.saig-field')||bind(ask,{kind:'native',send:()=>parent.querySelector('[data-act="recommend"]')?.click()});
        const recommend=parent?.querySelector(':scope > [data-act="recommend"]');
        if(field&&recommend){
          recommend.type='button';
          recommend.classList.add('inline-match');
          field.querySelector('.saig-tools').append(recommend);
        }
      }
      attach('[data-bind="voice"]',local(()=> '先说品名和数量，再说收了或付了多少钱。转成文字核对后，再在账本里确认。'));
      attach('[data-bind="rv.content"],[data-bind^="rv.reply."],[data-bind^="lp.msg."],[data-bind^="dish.desc."],[data-bind="pick.msg"],[data-bind="pc.h"]',{});
      attach('[data-bind^="ov.r."],[data-bind^="ovq."],[data-bind="join.taste"],[data-bind="pc.s"],[data-bind="pc.t"]',local(caution,{secondary:true,compact:true}));
    }
  }

})();
