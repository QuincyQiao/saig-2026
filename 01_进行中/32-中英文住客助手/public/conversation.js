/* Same-origin sentence stream and in-composer dictation. Audio never becomes a form field. */
(function (g) {
  'use strict';
  const channel = 'application/x-ndjson';
  function plain(input, en = false) {
    return String(input ?? '')
      .replace(/\bBagong_Guest\b/g,en?'Bagong (underscore) Guest':'Bagong（下划线）Guest')
      .replace(/\b(?:deepseek|gpt|gemini|qwen|astra|openai|chatgpt|claude|codex|doubao|minimax|local-reasoning-engine|local-kb-engine|local-privacy-guard|local-fallback|saig-socket)(?:[-_.][a-z\d]+)*\b/gi, en ? 'concierge' : '服务助手')
      .replace(/\b(?:\d+\.?\d*|NaN)\s*ms\b/gi, '')
      .replace(/\b(?:P[1-3]|[a-z]+(?:_[a-z\d]+)+)\b/gi, en ? 'service' : '服务')
      .replace(/\b[a-f0-9]{64}\b/gi, en ? 'verified record' : '验真记录')
      .replace(/(^|\n)---(?=\n|$)/g,'$1').replace(/\n{3,}/g,'\n\n');
  }
  function audible(s) {
    return s.replace(/\[(?:SRC|G|HB|DOC)[-:#\d, ]+\]|\*\*|[`#•>|_~]|^-+$/gmi,'').replace(/\s+/g,' ').trim();
  }
  function parts(text, lang) {
    if (Intl.Segmenter) return Array.from(new Intl.Segmenter(lang === 'en' ? 'en' : 'zh', {granularity:'sentence'}).segment(text),t=>t.segment);
    return text.match(/[^。？！.!?\n]*[。？！.!?\n]+|[^。？！.!?\n]+$/g)||[];
  }
  async function receive(res, piece) {
    if (!res.headers.get('content-type')?.includes(channel) || !res.body) return await res.json();
    const reader = res.body.getReader(), decoder = new TextDecoder();
    let buffer = '', response;
    for (;;) {
      const {value, done} = await reader.read();
      buffer += decoder.decode(value, {stream: !done});
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        if (!line) continue;
        const entry = JSON.parse(line);
        if (entry.type === 'sentence') {
          piece(entry.text,entry.lang);
          // A proxy can coalesce several NDJSON lines. Let the current sentence
          // reach the paint and speech queues before applying the next one.
          if (document.visibilityState === 'visible') {
            await new Promise(next=>{
              const timer=setTimeout(next,40);
              requestAnimationFrame(()=>{clearTimeout(timer);next();});
            });
          } else await Promise.resolve();
        } else if (entry.type === 'result') response = entry.data;
      }
      if (done) break;
    }
    if (!response) throw new Error('答复传输中断');
    return response;
  }
  function bind(opts) {
    const {input,send,lang} = opts;
    const actions = document.createElement('span');
    actions.className = 'dialog-actions';
    const hint = document.createElement('span');
    hint.className = 'dialog-hint'; hint.setAttribute('role','status');
    actions.append(hint);
    const button = (kind,path) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'dialog-btn dialog-'+kind;
      b.innerHTML = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" aria-hidden="true">'+path+'</svg>';
      actions.append(b);return b;
    };
    const mic = button('mic','<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6"/>');
    const call = button('call','<path d="M7.7 3.1 10 8.6l-2.2 2.1a15 15 0 0 0 5.6 5.6l2.2-2.3 5.4 2.3-.2 3.3c0 1-1.1 1.7-2 1.5A19.3 19.3 0 0 1 3 5.3c-.2-1.1.5-2 1.6-2.1z"/>');
    const toggle = opts.toggle || button('toggle','<path d="M3 9h4l5-4v14l-5-4H3zM16 9a4.2 4.2 0 0 1 0 6M19 6a8.5 8.5 0 0 1 0 12"/>');
    if (opts.container) opts.container.append(actions); else input.after(actions);
    let callSession=null;
    let auto = true, calling = false, reader = null, idle = 0, hold = null, turn = 0, busy = false;
    let pending = [], playing = false, muteTurn = false, noticeTimer = 0;
    const en = () => lang()==='en';
    const t = (zh,eng) => en()?eng:zh;
    const announce = (zh = '',eng = '',once = false) => {
      clearTimeout(noticeTimer);
      hint.textContent = t(zh,eng);
      hint.hidden = !hint.textContent;
      if (once) noticeTimer = setTimeout(()=>announce(),3600);
    };
    const label = (b,title,active) => {
      b.title = title;
      b.setAttribute('aria-label', title);
      b.setAttribute('aria-pressed', String(active));
    };
    function refresh() {
      label(mic,t('轻点听写，按住说话，松开发送。左滑取消，右滑转文字','Tap to dictate. Hold to send, swipe left to discard or right to edit.'),!!reader);
      label(call,calling?t('挂断语音通话','End voice call'):t('开始语音通话','Start voice call'),calling);
      label(toggle,auto?t('关闭自动播报','Turn off spoken replies'):t('开启自动播报','Turn on spoken replies'),auto);
      opts.onToggle?.(auto);
    }
    function stopAudio() {
      muteTurn = true; pending.length = 0; playing = false;
      opts.stop?.();
    }
    function abortInput() {
      clearTimeout(idle);clearTimeout(hold?.timer);
      if (reader) {
        const rec=reader; reader=null;
        try { rec.abort(); } catch {}
      }
      hold=null; refresh();
    }
    function hangup() {
      const current=callSession;callSession=null;
      calling = false; abortInput(); stopAudio(); announce();
      current?.end();
    }
    function resume() {
      if(callSession){
        if(!busy&&!playing&&!pending.length)callSession.ready();
        return;
      }
      if (calling && !busy && !playing && !pending.length && !reader) {
        clearTimeout(idle);
        idle = setTimeout(()=>{if (calling && !busy && !playing && !reader) listen('call');},260);
      }
    }
    function pump() {
      if (playing) return;
      if (!pending.length) return resume();
      const [text,language,owner] = pending.shift(), id = turn;
      playing = true;
      Promise.resolve().then(()=>opts.speak(text,language,owner)).catch(()=>{}).finally(()=>{
        if (id !== turn) return;
        playing = false; pump();
      });
    }
    function begin() {
      ++turn; busy = true; abortInput(); stopAudio(); muteTurn = false; announce();
      opts.unlock?.(); return turn;
    }
    function say(text, language = lang(), owner = '', id = turn) {
      if (id !== turn || !auto || muteTurn) return;
      const clean = audible(plain(text,language === 'en'));
      if (!clean) return;
      pending.push([clean,language,owner]); pump();
    }
    function finish(id = turn) {
      if (turn !== id) return;
      busy = false; resume();
    }
    function listen(mode) {
      const API = g.SpeechRecognition || g.webkitSpeechRecognition;
      const unavailable = () => {
        calling=false; abortInput();
        announce('语音识别暂不可用，请打字或使用系统听写。','Dictation is unavailable. Type or use keyboard dictation.',true);
        input.focus({preventScroll:true});
      };
      if (reader || busy) return;
      if (!API) return unavailable();
      stopAudio();
      const rec = new API();
      if (opts.localOnly) {
        if (!('processLocally' in rec)) return unavailable();
        rec.processLocally = true;
      }
      reader=rec; rec.lang=en()?'en-US':'zh-CN';
      rec.interimResults=true; rec.continuous=mode==='hold';
      let result='', choice=mode, done=false;
      const before=input.value;
      const fill = (value) => {
        input.value=value;
        input.dispatchEvent(new Event('input',{bubbles:true}));
      };
      const complete = () => {
        if (reader!==rec || done) return;
        if (mode==='hold' && hold && choice==='hold') { hold.ended=true; return; }
        done = true; reader=null; refresh(); announce();
        const spoken=result.trim();
        if (choice==='cancel') return fill(before);
        if (!spoken) {
          if (mode==='call') calling = false;
          refresh(); announce('未听清，请再试一次。','I didn’t catch that. Please try again.',true); return;
        }
        if (opts.guard?.(spoken)) { calling=false; refresh(); fill(''); return; }
        if (choice==='edit') {
          fill([before,spoken].filter(Boolean).join(en()?' ':''));
          input.focus({preventScroll:true});
        } else {
          fill('');
          Promise.resolve(send(spoken)).catch(()=>{}).finally(resume);
        }
      };
      rec.onresult=e=>{
        if (reader !== rec) return;
        result=Array.from(e.results,r=>r[0]?.transcript||'').join('');
        if (mode!=='hold' && e.results[e.results.length-1].isFinal) {
          try { rec.stop(); } catch {}
        }
      };
      rec.onend=complete;
      rec.onerror=()=>{ if (reader===rec) unavailable(); };
      rec.dictate=()=>{mode='edit';choice='edit'; if (hold?.ended) complete();};
      rec.release=next=>{
        choice=next;
        if (next==='cancel') { abortInput(); announce();return; }
        try { rec.stop(); } catch {}
        if (hold?.ended) complete();
      };
      refresh();
      announce(mode==='call'?'通话中，请说话':'正在听写，停顿后可编辑',mode==='call'?'Listening…':'Listening. Pause to edit.');
      try { rec.start(); } catch { unavailable(); }
    }
    const dictate = () => {
      if (reader) { try { reader.stop(); } catch {} return; }
      if (calling) hangup();
      listen('edit');
    };
    mic.addEventListener('contextmenu',e=>e.preventDefault());
    mic.addEventListener('pointerdown',e=>{
      if (e.button!==0 || busy || !e.isPrimary) return;
      e.preventDefault();mic.setPointerCapture(e.pointerId);
      if (reader || calling) {hangup(); return;}
      hold={x:e.clientX,at:performance.now(),choice:'send'};
      listen('hold');
      if (hold) hold.timer=setTimeout(()=>{
        if (hold) announce('左滑取消 · 松开发送 · 右滑转文字','← Discard · Release to send · Edit →');
      },310);
    });
    mic.addEventListener('pointermove',e=>{
      if (!hold) return;
      const dx=e.clientX-hold.x;
      hold.choice=dx < -44?'cancel':dx>44?'edit':'send';
      if (hold.choice==='cancel') announce('松开取消','Release to discard');
      else if (hold.choice==='edit') announce('松开转文字','Release to edit');
      else if (performance.now()-hold.at>=310) announce('松开发送','Release to send');
    });
    mic.addEventListener('pointerup',()=>{
      if (!hold) return;
      clearTimeout(hold.timer);
      if (hold.choice==='send' && performance.now()-hold.at<310) {
        reader?.dictate();hold=null;return;
      }
      reader?.release(hold.choice);hold=null;
    });
    mic.addEventListener('pointercancel',()=>{abortInput();announce();});
    mic.addEventListener('click',e=>{if(e.detail===0)dictate();});
    call.addEventListener('click',()=>{
      if (calling) return hangup();
      if (busy) return;
      abortInput();calling=true;auto=true;refresh();opts.unlock?.();
      const voice=g.SaigVoiceCall;
      if(voice?.openBusinessCall&&(!opts.localOnly||opts.publicCall?.())){
        stopAudio();
        callSession=voice.openBusinessCall({
          lang,status:line=>announce(line,line),present:()=>call.isConnected&&calling,
          busy:()=>busy,ownsPlayback:()=>busy||playing||pending.length>0,
          interrupt:stopAudio,
          onWords:words=>{
            if(opts.guard?.(words)){hangup();return}
            return send(words);
          },
          onEnd:line=>{
            if(!calling)return;
            callSession=null;hangup();
            if(line)announce(line,line,true);
          }
        });
      }
      if(!callSession)listen('call');
    });
    toggle.addEventListener('click',()=>{
      auto=!auto; if (!auto) hangup(); else opts.unlock?.();refresh();
    });
    document.addEventListener('visibilitychange',()=>{if(document.hidden) hangup();});
    g.addEventListener('pagehide',hangup);
    g.addEventListener('keydown',e=>{if(e.key==='Escape'&&(calling||reader))hangup();});
    refresh();announce();
    return {begin, say, finish, hangup, stop:stopAudio, refresh, current:id=>id===turn,
      get auto(){return auto;}, get calling(){return calling;}};
  }
  g.SaigDialog = {bind, channel, receive, parts, plain, audible};
})(window);
