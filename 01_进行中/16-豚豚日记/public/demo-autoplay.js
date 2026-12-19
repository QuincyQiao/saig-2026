// 只读导览。只在自己的对话框中换页，不触发业务按钮或写入任何表单。
(()=>{
  const params=new URLSearchParams(location.search);
  if(params.has('embed')||location.hash.includes('join=')||params.has('role'))return;
  const steps=[
  [
    "先选一种性格",
    "同一件事，可以简短地说，也可以多留一点心情。豚豚从协商开始就按选定的性格表达。",
    "语气会变化，任务、积分和结果不变。"
  ],
  [
    "记下双方的约定",
    "预算内默认自动约定，3 秒内可撤销或改为手动。日记记下每轮报价，尚未交接时只写约定。",
    "已经答应帮忙，不能写成已经送达。"
  ],
  [
    "等本人确认结果",
    "帮忙的一方记录进度，委托人核实结果。如果双方说法不一致，日记保留分歧。",
    "有回报、待核实、已确认，按真实进展记。"
  ],
  [
    "把故事留成卡片",
    "打开日记，核对时间线和关键事实，再保存喜欢的分享图。两边可以各留一份。",
    "卡片记录这次互助，不自动对外发送。"
  ],
  [
    "只写有记录的事实",
    "没有完成的任务不能写成完成。公共分享前还请检查正文，移除个人联系方式。",
    "仅供个人记录和非商业分享。"
  ]
];
  const d=document.createElement('dialog');
  d.className='campus-walk ';
  d.setAttribute('aria-label','豚豚日记使用指南');
  d.innerHTML=`<div class="walk-inner"><header><b>豚豚日记 · 流程示例</b><button type="button" data-close data-do="close" aria-label="关闭指南">×</button></header>
    <div class="walk-points"></div><div class="walk-body" aria-live="polite"></div>
    <footer><button type="button" id="saigAutoDemoBtn">连续看</button><button type="button" id="saigManualDemoBtn">上一步</button><button type="button" id="saigRedlineDemoBtn">注意事项</button><button class="walk-next" type="button">下一步</button></footer>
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
