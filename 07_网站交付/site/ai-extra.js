(()=>{
  'use strict';
  const {id,add}=window.saigAI||{};
  if(!id||!add)return;
  const q=(s,root=document)=>root.querySelector(s);
  const all=(s,root=document)=>[...root.querySelectorAll(s)];
  const val=(node,value)=>{
    node.value=value;
    node.dispatchEvent(new Event('input',{bubbles:true}));
  };
  function bind(selector,options){
    const scan=()=>all(selector).filter(el=>!el.dataset.webAiButton).forEach(el=>{
      const cfg=options(el);
      if(cfg)add({anchor:el,...cfg});
    });
    scan();
    new MutationObserver(scan).observe(document.body,{subtree:true,childList:true});
  }
  function note(anchor,title,result){
    let box=q('.ex-ai-note',anchor.parentElement);
    if(!box){
      box=document.createElement('section');
      box.className='ex-ai-note';
      anchor.nextElementSibling?anchor.nextElementSibling.after(box):anchor.after(box);
    }
    const strong=document.createElement('strong');
    strong.textContent='AI 生成 · '+title;
    box.replaceChildren(strong,document.createTextNode(result));
    box.scrollIntoView({block:'nearest'});
  }
  if(id==='12')bind('#submit',()=>({
    label:'AI 润色试探问句',
    read:()=>{
      const inp=q('#question');
      const v=inp?.value.trim();
      if(!v)throw Error('请先输入一段模拟试探问句。');
      return {text:v};
    },
    apply:result=>{const inp=q('#question');if(inp)val(inp,result);}
  }));
  if(id==='14')bind('#play',anchor=>({
    label:'AI 解读信用规则',
    read:()=>{
      const scene=q('#scene')?.innerText.trim()||'校园互助双向互评与刷分拦截规则';
      return {text:scene.slice(0,800)};
    },
    apply:result=>note(anchor,'信用规则解读 · 仅限校园互助场景',result)
  }));
  if(id==='15')bind('#createBtn',()=>({
    label:'AI 整理求助需求',
    read:()=>{
      const inp=q('#reqText');
      const v=inp?.value.trim();
      if(!v)throw Error('请先输入虚拟同学求助内容。');
      return {text:v};
    },
    apply:result=>{const inp=q('#reqText');if(inp)val(inp,result);}
  }));
  if(id==='18')bind('#parseBtn',()=>({
    label:'AI 纠错语音文本',
    read:()=>{
      const inp=q('#voiceInput');
      const v=inp?.value.trim();
      if(!v)throw Error('请先输入或选择一句口语记账内容。');
      return {text:v};
    },
    apply:result=>{const inp=q('#voiceInput');if(inp)val(inp,result);}
  }));
  if(id==='20')bind('#x-copy, #c-run',anchor=>({
    label:anchor.id==='x-copy'?'AI 润色合规配文':'AI 合规改写文案',
    read:()=>{
      if(anchor.id==='c-run'){
        const v=q('#c-text')?.value.trim();
        if(!v)throw Error('请先输入待改写的文案。');
        return {text:v.slice(0,800)};
      }
      const txt=[(q('#x-title')?.textContent||''),(q('#x-body')?.textContent||''),(q('#x-tags')?.textContent||'')].join('\n').trim();
      if(!txt)throw Error('暂无正文内容，请稍后再试。');
      return {text:txt.slice(0,850)};
    },
    apply:result=>{
      if(anchor.id==='c-run'&&q('#c-text'))val(q('#c-text'),result);
      else note(anchor,'小红书合规配文 · 不含极限词与功效词',result);
    }
  }));
  if(id==='25')bind('#batch',anchor=>({
    label:'AI 解读标识合规要点',
    read:()=>{
      const txt=[q('#galleryTitle')?.textContent,q('#stats')?.textContent,q('#summary')?.textContent].filter(Boolean).join(' · ')
        ||'AIGC 作品显式角标、隐式元数据补标规范与版权登记要点';
      return {text:txt.slice(0,700)};
    },
    apply:result=>note(anchor,'AIGC 标识与版权合规参考 · 严禁去除标识',result)
  }));
  if(id==='21')bind('#btnIssueBirthdayBatch',anchor=>({
    label:'AI 拟老客回访语',
    read:()=>{
      const kpi=q('#kpiGrid')?.innerText.trim()||'陶仙居鱼籽炸酱面老顾客复购与生日回访';
      return {text:kpi.slice(0,700)};
    },
    apply:result=>note(anchor,'老客回访文案 · 可直接复制使用',result)
  }));
  if(id==='27')bind('#send, #check',anchor=>({
    label:anchor.id==='send'?'AI 整理核价物料':'AI 审价复核要点',
    read:()=>{
      if(anchor.id==='send'){
        const p=q('#prompt');
        const v=p?.value.trim();
        if(!v)throw Error('请先输入口语物料清单或核价需求。');
        return {text:v};
      }
      const txt=(q('#feed')?.innerText||'请说明活动布置报价的核对要点。').trim();
      return {text:txt.slice(0,800)};
    },
    apply:result=>{
      if(anchor.id==='send'&&q('#prompt'))val(q('#prompt'),result);
      else note(anchor,'核价复核参考 · 人工最终确认',result);
    }
  }));
  if(id==='28')bind('#csvBtn',anchor=>({
    label:'AI 生成整改催办',
    read:()=>{
      const kpis=['#kRate','#kDone','#kMiss','#kMis'].map(s=>q(s)?.textContent||'').join('/');
      const list=all('#plist .pc').slice(0,8).map(el=>el.innerText.replace(/\s+/g,' ')).join('\n');
      return {text:('完成率/已完成/缺项/不符：'+kpis+'\n'+list).slice(0,850)};
    },
    apply:result=>note(anchor,'班组整改催办 · 不含照片与外链',result)
  }));
  if(id==='34')bind('#voice, #large',anchor=>{
    if(document.querySelector('[data-web-ai-btn="34"]'))return null;
    anchor.dataset.webAiBtn='34';
    return ({
    label:'AI 解读排班规则',
    read:()=>{
      const txt=(q('#status')?.innerText||document.querySelector('main')?.innerText||'助残机器人咖啡厅远程排班与计时结算').trim();
      return {text:txt.slice(0,800)};
    },
    apply:result=>note(anchor,'无障碍排班助手解读',result)
  });});

  if(id==='13')bind('#jsonReport, #reconBadge, button.primary',anchor=>{
    if(document.querySelector('[data-web-ai-btn="13"]'))return null;
    anchor.dataset.webAiBtn='13';
    return {
      label:'AI 解读账目与仲裁',
      read:()=>{
        const txt=(document.querySelector('main')?.innerText||document.body.innerText||'校园互助虚拟积分担保结算').replace(/\s+/g,' ').trim();
        return {text:txt.slice(0,850)};
      },
      apply:result=>note(anchor,'担保账目与仲裁参考 · 仅限虚拟积分（单笔≤50）',result)
    };
  });
})();
