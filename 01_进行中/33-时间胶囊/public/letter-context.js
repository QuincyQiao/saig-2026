/* The room's shared assistant receives guide topics only. Never read an author's
   form, NFC URL, title, answer or audit entry as conversational context. */
(() => {
  const safe = () => ({ title:'十年信笺', activeTab:'写信指南', summary:'仅提供写信方法、隐私与卡片使用说明。', urlPath:'' });
  const advice = {
    name:'信笺向导', subtitle:'只聊写信方法，不读取信件或访谈内容', badge:'口令和私信请留在信笺里',
    greeting:'想从哪里写起？我可以给你一个提问，或介绍怎样封存和写卡。请把你的私人回答留在信笺里。',
    quickPrompts:['怎样写下一个值得记住的瞬间？','有哪些适合问未来自己的问题？','如何把封好的信写进卡片？'],
    fillSelectors:[], readPageContext:safe,
  };
  function protect() {
    const profiles = window.SAIG_CHAT_PROFILES;
    if (!profiles) return;
    Object.assign(profiles.PROFILES?.['33'] || {}, advice);
    profiles.readSafePageContext = safe;
    document.querySelectorAll('#saig-ai-hub option').forEach(el=>{if(el.textContent.trim()==='English')el.textContent='英语';});
    profiles.executeSafeAction = async () => ({ok:false,message:'请回到信笺，亲自填写和确认。'});
  }
  document.addEventListener('load', e => {
    if (e.target?.tagName==='SCRIPT' && e.target.src.includes('ai-chat-profiles.js')) protect();
  }, true);
  document.addEventListener('DOMContentLoaded', protect, {once:true});
  window.addEventListener('pagehide', () => {
    document.getElementById('unlockedContent')?.replaceChildren();
    document.querySelectorAll('input[type=password]').forEach(el => {el.value='';});
  });
  window.addEventListener('pageshow', e => {if(e.persisted && document.getElementById('privateGate'))location.reload();});
})();
