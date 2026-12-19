// 把可选的文案整理绑定到其原始输入框。所有改写均先展示原文，再由用户选择是否采用。
(()=>{
  'use strict';
  const id=location.pathname.match(/^\/saig26\/run\/(\d\d)\//)?.[1];
  if(!id||id==='29')return;
  const target={'15':['#createBtn','#reqText'],'20':['#c-run','#c-text'],'30':['#desk > .row','#shop-story']}[id];
  function add({anchor,read,apply,validate}){
    if(!anchor?.isConnected||anchor.dataset.webAiButton)return;
    anchor.dataset.webAiButton='1';
    if(!target||!anchor.matches(target[0]))return;
    const input=document.querySelector(target[1]);
    if(!input)return;
    input.saigFormat={anchor,read,apply,validate};
    input.dispatchEvent(new Event('saig:format',{bubbles:true}));
  }
  window.saigAI={id,add};
})();
