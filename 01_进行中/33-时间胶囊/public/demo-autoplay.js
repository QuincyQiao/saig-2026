// 只读导览。只在自己的对话框中换页，不触发业务按钮或写入任何表单。
(()=>{
  const params=new URLSearchParams(location.search);
  if(params.has('embed')||location.hash.includes('join=')||params.has('role'))return;
  const steps=[
  [
    "给此刻留一行字",
    "从眼前的一件小事写起。用自己的话回答五个问题，空白纸页慢慢就有了轮廓。",
    "今天，窗台上的薄荷冒了两片新叶。"
  ],
  [
    "给未来的自己提个问题",
    "选几个想留住的词，再给十年后的自己留一个真的想问的问题。",
    "你还记得给那盆薄荷浇水吗？"
  ],
  [
    "逐句读一遍",
    "把整理稿和原话放在一起看。哪里不像自己，就直接修改。编辑后需要重新确认。",
    "这一步只是草稿，还没有封存。"
  ],
  [
    "确认后再封存",
    "设置只有自己知道的口令，核对信件和开启日期，由本人勾选并确认封存。",
    "请把口令或专属凭证单独保管。"
  ],
  [
    "卡片只带信封地址",
    "下载写卡文件后，可用兼容的读写工具写入卡片。触碰或扫码只会打开信封。",
    "口令留给自己。拿到卡片的人看不到正文。"
  ]
];
  const d=document.createElement('dialog');
  d.className='campus-walk walk-paper';
  d.setAttribute('aria-label','十年信笺使用指南');
  d.innerHTML=`<div class="walk-inner"><header><b>十年信笺 · 流程示例</b><button type="button" data-close data-do="close" aria-label="关闭指南">×</button></header>
    <div class="walk-points"></div><div class="walk-body" aria-live="polite"></div>
    <footer><button type="button" id="saigAutoDemoBtn">连续看</button><button type="button" id="saigManualDemoBtn">上一步</button><button class="walk-next" type="button">下一步</button></footer>
    <small>只读示例，不会提交任何操作。</small></div>`;
  const find=k=>d.querySelector(k), auto=find('#saigAutoDemoBtn'), prev=find('#saigManualDemoBtn'), next=find('.walk-next');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let index=0,manual=false,timer,speed=1;
  const stop=()=>{clearTimeout(timer);d.close();d.remove()};
  const speedTo=v=>speed=Math.max(.5,Math.min(2,Number(v)||1));
  speedTo(params.get('speed'));
  function render(){
    clearTimeout(timer);
    const last=index===steps.length-1;
    const [label,note,example]=steps[index];
    find('.walk-points').innerHTML=steps.map((_,i)=>`<i class="${i<=index?'read':''}"></i>`).join('');
    find('.walk-body').innerHTML=`<span>第 ${index+1} 步 · 共 ${steps.length} 步</span><h2>${label}</h2>
      <p>${note}</p><div class="walk-case">${example}</div>`;
    auto.textContent=last?'从头看':manual?'连续看':'暂停';
    prev.disabled=index===0;next.textContent=last?'开始使用':'下一步';
    if(!manual&&!last)timer=setTimeout(()=>{index++;render()},7000/speed);
  }
  function start(i=0,opts={}){
    index=Math.max(0,Math.min(steps.length-1,Math.trunc(Number(i)||0)));
    manual=Boolean(opts.manual||reduce.matches);
    if(!d.open){document.body.append(d);d.showModal()}
    render();
  }
  function setManual(v){manual=Boolean(v);if(d.open)render()}
  auto.onclick=()=>index===steps.length-1?start():setManual(!manual);
  prev.onclick=()=>start(index-1,{manual:true});
  next.onclick=()=>index===steps.length-1?stop():start(index+1,{manual:true});
  const boundaries=()=>start(steps.length-1,{manual:true});
  const caution=find('#saigRedlineDemoBtn');
  if(caution)caution.onclick=boundaries;
  find('[data-close]').onclick=stop;
  d.addEventListener('click',e=>{e.stopPropagation();if(e.target===d)stop()});
  d.addEventListener('close',()=>{clearTimeout(timer);d.remove()});
  reduce.addEventListener?.('change',e=>{if(e.matches)setManual(true)});
  window.__SAIG_DEMO__={start,stop,startRedline:boundaries,next:next.onclick,prev:prev.onclick,
    setSpeed:v=>{speedTo(v);if(d.open)render()},getSpeed:()=>speed,setManual,isManual:()=>manual,
    isRunning:()=>d.open,isFinished:()=>index===steps.length-1,getStep:()=>index+1,totalSteps:steps.length,redlineStep:steps.length};
  if(params.get('redline')==='1')boundaries();
  else if(params.get('autodemo')==='1'||params.get('manual')==='1')start(Number(params.get('step'))-1,{manual:params.get('manual')==='1'});
})();
