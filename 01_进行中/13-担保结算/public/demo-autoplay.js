// 只读导览。只在自己的对话框中换页，不触发业务按钮或写入任何表单。
(()=>{
  const params=new URLSearchParams(location.search);
  if(params.has('embed')||location.hash.includes('join=')||params.has('role'))return;
  const steps=[
  [
    "下单只冻结",
    "发单时先核对约定积分与每日额度。下单只把可用积分转为冻结，接单人还没有收到。",
    "冻结 12.50 分，可用减少 12.50 分，冻结增加 12.50 分。"
  ],
  [
    "自动接单，亲自签收",
    "留在接单页，符合条件时自动接单，3 秒内可撤销。也可以关闭自动。交接后由接单人填写说明，发单人核实后放款。",
    "送达回报与本人签收是两件事。"
  ],
  [
    "无人接单及时退回",
    "等待接单超过设定时限时，冻结积分会按规则退回。流水保留冻结和退回两笔。",
    "可用积分恢复，冻结积分归零。"
  ],
  [
    "有争议就暂停",
    "争议期间积分继续冻结。管家核对双方说明和分配金额，再亲自确认处理方式。",
    "10.01 分平分时，双方合计仍是 10.01 分。"
  ],
  [
    "从流水核对每一分",
    "查看订单记录和复式流水，逐行核对借贷与可用余额。仅限虚拟积分，单笔最多 50 分。",
    "没有充值、提现或真实支付。"
  ]
];
  const d=document.createElement('dialog');
  d.className='campus-walk ';
  d.setAttribute('aria-label','互助担保使用指南');
  d.innerHTML=`<div class="walk-inner"><header><b>互助担保 · 流程示例</b><button type="button" data-close data-do="close" aria-label="关闭指南">×</button></header>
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
