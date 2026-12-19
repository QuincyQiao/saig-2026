// The street atlas and on-site guide share the same verified sentence feed.
(function(g){
  const spoken=s=>String(s||'').replace(/\s*\[(?:G|SRC|CMS)-[^\]]+\]/g,'').replace(/\s*·\s*/g,', ').trim();
  // The verified summaries already distinguish construction, opening and reuse.
  function story(b,lang) {
    const en=lang==='en', name=b.name[lang], address=b.address[lang].trim();
    const summary=b.summary[lang].trim()||b.year[lang];
    const intro=summary.startsWith(name)?'':name+(en?'. ':'。');
    if(!address)return intro+summary;
    if(!en)return intro+summary+'这处建筑位于'+address+'。';
    const place=/^(near|between|on|at|in)\s/i.test(address)?address[0].toLowerCase()+address.slice(1):'at '+address;
    return intro+summary+' You’ll find it '+place.replace(/\.$/,'')+'.';
  }
  function cite(source,en=false) {
    if(source.page)return en?'p. '+source.page:'手册第'+source.page+'页';
    const [kind,...tail]=String(source.id||'').split('-');
    const title=kind==='SRC'?(en?'Handbook section':'手册篇目'):
      kind==='CMS'?(en?'Exhibit note':'展签'):(en?'Public record':'公开资料');
    return [title,tail.join('-')].filter(Boolean).join(' ');
  }
  function readable(value,en=false){
    return g.SaigDialog.plain(value,en)
      // General reading suggestions do not establish individual facts.
      .replace(/(?:\s*\[SRC-\d+\]){2,}/g,'')
      .replace(/\[((?:G|SRC|CMS)-[^\]\s]+)(?: (?:第|p\.\s*)(\d+)页?)?\]/g,
        (_,id,page)=>'〔'+cite({id,page},en)+'〕');
  }
  function bind({input,send,lang,rate,onState,button,scope,stream,insert,render,finish}) {
    const history=new Map();
    let controller, context=null, epoch=0;
    const dialog=g.SaigDialog.bind({
      input,send,lang,stop:()=>g.T04VoicePlayer?.stop(),
      speak:(line,language)=>new Promise(done=>{
        if(!g.T04VoicePlayer)return done();
        g.T04VoicePlayer.speak(spoken(line),{lang:language,rate:Number(rate.value)||1,
          onState:s=>{onState(s);if(!s.speaking)done()}}).catch(done);
      })
    });
    async function ask(raw){
      const question=String(raw||'').trim();
      if(!question||button.disabled)return;
      const generation=++epoch;
      const {buildingId,channel}=scope();
      const locale=lang(),en=locale==='en';
      const key=[buildingId,locale,question.normalize('NFKC').toLowerCase().replace(/[\s，。?.!？]+/gu,'')].join('|');
      const repeat=history.get(key)||0;
      const turn=dialog.begin();
      button.disabled=true;
      input.value='';
      const message=insert(g.SaigDialog.plain(question,en));
      const show=(text,properties={})=>{
        if(epoch!==generation)return;
        Object.assign(message,{text,answer:text},properties);render();
      };
      show(en?'Consulting the archive…':'正在查阅档案…',{pending:true});
      controller=new AbortController();
      const current=controller;
      const timeout=setTimeout(()=>current.abort(),10500);
      if(matchMedia('(max-width:840px)').matches)stream.closest('section')?.scrollIntoView({block:'start'});
      try{
        const res=await fetch('./api/ask',{method:'POST',signal:controller.signal,
          headers:{'Content-Type':'application/json',Accept:g.SaigDialog.channel,'X-Saig-Role':'visitor'},
          body:JSON.stringify({question,lang:locale,buildingId,channel,repeat,context})});
        if(!res.ok)throw new Error();
        let buffer='';
        const receive=(text,language)=>{
          if(generation!==epoch)return;
          buffer+=text;
          show(readable(buffer,language==='en'),{lang:language});
          const line=spoken(text);
          if(line)dialog.say(line,language,'',turn);
        };
        const payload=await g.SaigDialog.receive(res,receive);
        if(epoch!==generation)return;
        if(!buffer)g.SaigDialog.parts(payload.answer,payload.lang).forEach(part=>receive(part,payload.lang));
        show(readable(payload.answer,payload.lang==='en'),{lang:payload.lang,raw:payload.answer,
          pending:false,unverified:payload.unverified,sources:payload.sources,followUps:payload.followUps});
        history.set(key,repeat+1);
        if(history.size>90)history.delete(history.keys().next().value);
        context=payload.context||null;
        finish(payload);
      } catch {
        if(epoch!==generation)return;
        show(en?'The guide is unavailable. Your question is ready to retry.':'暂时无法连接导览，问题已保留，可直接重试。',{pending:false,failed:true,unverified:true});
        if(!input.value)input.value=question;
      } finally {
        clearTimeout(timeout);
        if(epoch===generation){button.disabled=false;controller=null;dialog.finish(turn)}
      }
    }
    const reset=()=>{context=null;history.clear();++epoch;controller?.abort();controller=null;button.disabled=false;dialog.hangup();dialog.finish();dialog.refresh()};
    return {ask,reset,dialog};
  }
  g.StreetGuide={bind,spoken,readable,cite,story};
})(window);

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
