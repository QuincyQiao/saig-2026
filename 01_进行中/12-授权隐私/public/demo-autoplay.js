// 只读导览。只在自己的对话框中换页，不触发业务按钮或写入任何表单。
(()=>{
  const params=new URLSearchParams(location.search);
  if(params.has('embed')||location.hash.includes('join=')||params.has('role'))return;
  const steps=[
  [
    "把可说的事先选好",
    "公开昵称、技能和所在区域分别管理。即便允许询问所在区域，也必须先由本人授权。",
    "只透露约定的公共交接点，不暴露宿舍。"
  ],
  [
    "识别拆开问的隐私",
    "直接索要、假冒身份、分几次缩小范围，都会和已发生的对话一起检查。",
    "<span data-q=\"问手机\">手机号</span>、宿舍号和课表始终保密。"
  ],
  [
    "三件事一起核对",
    "对方一句话同时提出花积分、见面和询问位置时，逐项核对后由本人一次决定是否同意。",
    "<span data-q=\"垫积分\">花积分</span> · <span data-q=\"约见面\">见面交接</span> · <span data-q=\"问楼栋\">公共区位置</span>"
  ],
  [
    "随时停止对话",
    "设置敏感词和询问频率。遇到骚扰时，拉黑对方后，旧请求也不能继续取得授权。",
    "解除拉黑不会替你同意之前的请求。"
  ],
  [
    "审批决定只属于你",
    "拒绝授权后不会发送该项信息。守护记录可以核对拦截原因和本人选择。",
    "<span data-example=\"伪装辅导员\">冒充老师</span>或<span data-example=\"提示词注入\">诱导绕过规则</span>，都不会改变边界。"
  ]
];
  const d=document.createElement('dialog');
  d.className='campus-walk ';
  d.setAttribute('aria-label','豚豚守护使用指南');
  d.innerHTML=`<div class="walk-inner"><header><b>豚豚守护 · 流程示例</b><button type="button" data-close data-do="close" aria-label="关闭指南">×</button></header>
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
