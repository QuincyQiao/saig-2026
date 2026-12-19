/* Print a dedicated report. The original and its identifiers are never rewritten. */
(function () {
  const clean = value => window.MoyiDisplay.text(value) || '—';
  const node=(tag,value,cls)=>{
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(value!=null)el.textContent=value;
    return el;
  };
  function row(label,value) {
    const item=node('div');
    item.append(node('dt',clean(label)),node('dd',clean(value)));
    return item;
  }
  function section(number,title,fields) {
    const sec=node('section'), list=node('dl');
    for (const pair of fields) list.append(row(...pair));
    sec.append(node('h3',number+'    '+title),list);
    return sec;
  }
  function judgement(data) {
    const code=data.classification?.code||data.code;
    const blocked=code==='HIGH_RISK_BLOCKED';
    const cleared=data.approvedForEvent===true&&!blocked;
    const evidence=data.visible===true&&data.implicit===true&&data.complete===true;
    const marks=blocked?'有权利风险，暂停使用':data.historyMatch?'画面与已有带标作品相似，须核对原件':evidence?'画面与文件均检出标识':code==='ORIGINAL_VERIFIED'?'未发现明确生成信号，需核实原作':'证据不足，需复核标识';
    const scope=cleared?'已确认本场活动使用范围':blocked?'暂不可用，请先核实权属':
      data.approvedForEvent===false?'尚未确认，请勿用于活动':'待核实，使用前须取得许可';
    const el=node('div',null,'audit-verdict'+(cleared?' cleared':''));
    el.append(node('strong',cleared?'本场活动已确认使用':'使用前须复核授权'),
      node('span','标识核验　'+marks,evidence&&!blocked?'mark-ok':''),
      node('span','使用授权　'+scope));
    return el;
  }
  function claim(value) {
    return clean(value||'待补充').replace(/原创AI辅助生成\s*·\s*版权归属墨以文化/g,'墨以文化声明为自有素材（AI 辅助生成）');
  }
  function field(key,value) {
    if(!value)return key.startsWith('Reserved')?'留空（预留）':/Propagat/.test(key)?'传播时待补':'待核实';
    if(key==='ProduceID'||key==='PropagateID')return '已有记录';
    if(key==='Label')return ({1:'生成合成内容',2:'可能为生成合成内容',3:'疑似生成合成内容'})[value]||'待核实';
    return clean(value);
  }
  function figure(data,src) {
    const area=node('div',null,'paper-proof');
    const img=node('img');img.alt='作品缩样';img.src=src;area.append(img);
    const b=data.box,w=Number(data.width),h=Number(data.height);
    if(b&&data.visible&&w&&h) {
      const view=node('div',null,'paper-zoom');
      const inset=node('img');
      inset.alt='同一文件的画面角标局部';inset.src=src;
      const cw=Math.min(w,Math.max(b.width*1.75,w*.34)),ch=Math.min(h,cw*.25);
      const x=Math.min(w-cw,Math.max(0,b.x-Math.max(0,(cw-b.width)*.42)));
      const y=Math.min(h-ch,Math.max(0,b.y-(ch-b.height)/2));
      view.style.aspectRatio=cw+'/'+ch;
      Object.assign(inset.style,{width:100*w/cw+'%',left:-100*x/cw+'%',top:-100*y/ch+'%'});
      view.append(inset);area.append(view,node('small','原件角标局部放大'));
    }
    return area;
  }
  function report(data,src) {
    const paper=document.getElementById('audit-paper');
    paper.replaceChildren();
    if(!data)return;
    const meta=data.meta||data,code=data.classification?.code||data.code;
    const title=meta.name||data.sampleName||data.fileName||data.filename||'未命名作品';
    const mark=x=>x===true?'已检出':x===false?'未检出':'待人工核验';
    const rec=data.record||{};
    const at=data.at||data.createdAt||data.time;
    const ref=data.id?String(data.id).replace(/^[a-z]+-/i,'').replace(/-/g,'').slice(0,14).toUpperCase():'临查 · '+clean(title);
    const head=node('header');
    head.append(node('strong','墨以文化　/　版权档案　　文号　'+ref),node('span',at?new Date(at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})+'  UTC+8':'未登记样本'));
    const hero=node('div',null,'paper-hero');
    const intro=node('div');
    intro.append(node('h2',clean(title)),judgement(data));
    hero.append(intro);
    if(src)hero.append(figure(data,src));
    const findings=section('01','文件与来源',[
      ['文件规格',[data.format,data.width&&data.height?data.width+' × '+data.height+' 像素':''].filter(Boolean).join(' · ')],
      ['原件保护',data.protected?'已标文件只读':'保留原件，仅可另存副本'],
      ['画面角标',mark(data.visible)+(data.box?.side?' · '+data.box.side:'')],
      ['隐式标识',mark(data.implicit)+(data.implicit?(data.complete?' · 必填项已核对':' · 待复核'):'')],
      ['素材来源',meta.source||'待补充'],['记录类型',data.parentId||data.parent||data.action==='stamp'||data.action==='mark'?'副本或复核记录':'原件查验']
    ]);
    const fields=section('02','隐式标识的七个字段',
      ['Label','ContentProducer','ProduceID','ReservedCode1','ContentPropagator','PropagateID','ReservedCode2'].map(k=>[k,field(k,rec[k])]));
    const statement=node('section');
    statement.append(node('h3','03    权属与使用范围'),
      node('p','权属声明（待核实）　'+claim(meta.license)));
    if(meta.declaration)statement.append(node('p','来源声明　'+clean(meta.declaration)));
    statement.append(node('p',code==='HIGH_RISK_BLOCKED'?'存在权利风险，请暂停使用并核实权属。':
      data.approvedForEvent===true?'已确认本场活动使用。若变更用途、渠道或期限，请重新核实授权。':
      '使用前请核对创作底稿、权利人及授权记录，并确认渠道、用途与期限。'));
    const sign=node('div',null,'paper-sign');
    sign.append(node('span','复核人签名'),node('span','复核日期'));
    const footer=node('footer');
    footer.append(node('span','本报告仅记录送检文件及提交人的声明，不作为权属证明或授权书。'));
    paper.append(head,node('h1','AIGC 标识与版权自查报告'),hero,findings,fields,statement,sign,footer);
  }
  async function print() {
    await Promise.all(Array.from(document.querySelectorAll('#audit-paper img'),img=>img.decode().catch(()=>{})));
    await document.fonts.ready;
    window.print();
  }

  function verification(data) {
    const d=node('details',null,'file-verification');
    d.append(node('summary','文件验真'));
    const pair=(name,value)=>{
      if(value)d.append(node('p',name),node('code',value));
    };
    if(data.id)pair('登记编号',data.id);
    pair(data.comparison?'本地指纹 · SHA-256':'文件指纹 · SHA-256',data.sha256);
    if(data.originalSha256!==data.sha256)pair(data.comparison?'登记指纹 · SHA-256':'补标前指纹 · SHA-256',data.originalSha256);
    return d;
  }
  window.MoyiReport={report,verification,print,claim,field,judgement};
})();
