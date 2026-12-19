// 只读导览。只在自己的对话框中换页，不触发业务按钮或写入任何表单。
(()=>{
  const params=new URLSearchParams(location.search);
  if(params.has('embed')||location.hash.includes('join=')||params.has('role'))return;
  const steps=[
  [
    "把午餐说清楚",
    "告诉豚豚想吃什么、在哪儿交接、几点前送到。核对提取出的时间和积分再发出。",
    "中午十二点半前送一份鸡腿饭到桂园公共区，最多十二积分。"
  ],
  [
    "让顺路的伙伴报价",
    "豚豚会比较路线、时间和负重。发单人设预算上限，接单同学设接单底线。",
    "接单线 6 分 · 预算 12 分 · 双方都能看到让步过程"
  ],
  [
    "约定后留三秒",
    "双方都已授权且条件一致时，代理在约定范围内成交。三秒内可撤销，也能暂停改由双方确认。",
    "任一方关闭自动后，本单就等双方亲自回复。"
  ],
  [
    "当面交接，亲自收货",
    "接单人送到后报送达，发单人确认实际收到。评价等双方提交后再揭示。",
    "<span data-value=\"pass\">拿到餐后再确认，未见面可以暂缓。</span>"
  ],
  [
    "只交接约定的信息",
    "预算、地点或时间超出原约定时，由双方重新确认。全程使用虚拟积分。",
    "不需要转账，不交换手机号、门牌或私人账号。"
  ]
];
  const d=document.createElement('dialog');
  d.className='campus-walk ';
  d.setAttribute('aria-label','校园带饭使用指南');
  d.innerHTML=`<div class="walk-inner"><header><b>校园带饭 · 流程示例</b><button type="button" data-close data-do="close" aria-label="关闭指南">×</button></header>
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
