(()=>{
  'use strict';
  const {id,add}=window.saigAI;
  const q=(s,root=document)=>root.querySelector(s);
  const all=(s,root=document)=>[...root.querySelectorAll(s)];
  const val=(node,value)=>{
    node.value=value;
    node.dispatchEvent(new Event('input',{bubbles:true}));
  };
  function bind(selector,options){
    const scan=()=>all(selector).filter(el=>!el.dataset.webAiButton).forEach(el=>add({anchor:el,...options(el)}));
    scan();
    new MutationObserver(scan).observe(document.body,{subtree:true,childList:true});
  }
  function field(node,label,read,before=()=>{},after=()=>{}){
    let original;
    return {label,read(){
      original=node.value;
      if(!original.trim()&&!read)throw Error('请先填写内容。');
      return {text:read?read():original};
    },apply(result){
      if(node.value!==original)throw Error('内容已变化，请重新生成。');
      before();val(node,result);after();
    }};
  }
  function note(anchor,title,result){
    let box=q('.ex-ai-note',anchor.parentElement);
    if(!box){
      box=document.createElement('section');
      box.className='ex-ai-note';
      anchor.nextElementSibling.after(box);
    }
    const strong=document.createElement('strong');
    strong.textContent='AI 生成 · '+title;
    box.replaceChildren(strong,document.createTextNode(result));
    box.scrollIntoView({block:'nearest'});
  }
  if(id==='16')bind('#page .gain',anchor=>({
    label:'AI 写一篇豚豚日记',
    read:()=>({text:[q('#page .pair').innerText,...all('#page .event .row').map(x=>x.innerText),anchor.innerText].join('\n')}),
    apply:result=>note(anchor,'豚豚手记 · 原对话与分享图保留',result)
  }));
  if(id==='19')bind('#editorBox .tone-toolbar',()=>{
    let review;
    const current=()=>q('.review-item.active')?.dataset.id;
    return {
      ...field(q('#draftTextarea'),'AI 拟回复',()=>{
        review=current();
        if(!review)throw Error('请先选择一条模拟评价。');
        const text=q('#detailBody').textContent.replace(/\d+\*{2,}\d+/g,'[已隐去]');
        return [q('#detailSentiment').textContent,q('#toneGroup .active')?.textContent,text].join('\n');
      },()=>{
        if(review!==current()||q('#editorBox').classList.contains('hidden'))throw Error('评价已变化。');
        q('#ownerConfirmStrip').classList.add('hidden');
      }),
      async validate(result){
        const res=await fetch('./api/compliance/check',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({reviewId:review,text:result,strict:true})});
        if(!res.ok||!(await res.json()).ok)throw Error('回复未通过店内检查，原草稿已保留。');
      }
    };
  });
  if(id==='22')bind('.saig-textarea',el=>field(el,'AI 构思主题和短文',null,()=>{},()=>{el.rows=4}));
  if(id==='24'){
    bind('#editXhsBody,#editMomentsBody',el=>field(el,'AI 改写文案',()=> (el.id==='editXhsBody'?'小红书正文':'朋友圈正文')+'\n'+el.value));
    bind('.saig-copy-excerpt',el=>{
      const panel=el.parentElement, isXhs=panel.dataset.copyPanel==='xhs';
      const copy=q('[data-copy-key]',panel);
      return {
        label:'AI 改写文案',
        read:()=>({text:(isXhs?'小红书正文':'朋友圈正文')+'\n'+el.textContent}),
        apply(result){
          el.textContent=result;
          el.classList.add('ex-ai-copy');
          copy.textContent='复制 AI 新版';
          copy.onclick=async event=>{
            event.stopPropagation();
            const title=isXhs?q('.saig-copy-title',panel).textContent+'\n\n':'';
            try{
              await navigator.clipboard.writeText(title+el.textContent);
              copy.textContent='已复制';
              setTimeout(()=>copy.textContent='复制 AI 新版',1800);
            }catch{copy.textContent='请选中上方文字复制'}
          };
        }
      };
    });
  }
  if(id==='31')bind('.saig-agents-list',anchor=>({
    label:'AI 生成试点清单',
    read:()=>({text:all('.saig-agent-title,.saig-agent-desc',anchor).map(el=>el.textContent).join('\n')}),
    apply:result=>note(anchor,'试点清单 · 仅供本次讨论',result)
  }));
  if(id==='33')bind('#anchorPreviewPane',()=>field(q('#letterEditTextarea'),'AI 润色模拟信件',null,
    ()=>q('#modeEditBtn').click(),()=>{
      q('#refreshFidelityBtn').click();
      q('#ownerConfirmCheckbox').checked=false;
    }));
})();
