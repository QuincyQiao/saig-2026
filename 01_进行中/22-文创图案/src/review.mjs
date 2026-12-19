import http from 'node:http';

function socketReview(input) {
  return new Promise((resolve,reject)=>{
    const body=JSON.stringify({consent:true,scenario:'纹样主题适配与印刷载体工艺评审',input,
      context:{choices:['PROOF','REVIEW'],scope:'仅作小样建议，禁止授权量产或免除版权复核'}});
    // 套版已可预览。工艺复核在后台单独完成，不延迟设计操作。
    const limit=Number(process.env.SAIG_AI_TIMEOUT_MS || process.env.SAIG_AI_WORK_TIMEOUT_MS || 11000);
    const timeout=Math.min(12000,Math.max(1,Math.trunc(limit)||1250));
    const req=http.request({socketPath:process.env.SAIG_AI_SOCKET,path:'/judge/22',method:'POST',
      signal:AbortSignal.timeout(timeout),headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)}},res=>{
      let data='';
      res.setEncoding('utf8');
      res.on('error',reject);
      res.on('data',s=>{data+=s;if(data.length>32000)req.destroy(Error('oversize'));});
      res.on('end',()=>{
        try {
          const result=JSON.parse(data);
          if(res.statusCode!==200 || result.ok===false || typeof result.decision!=='string' ||
            typeof result.reasoning!=='string' || !result.reasoning.trim()) throw Error('invalid review');
          const legacy={APPROVE_DESIGN:'PROOF',ADJUST_MOTIF:'REVIEW',BLOCK_RISK:'REVIEW'};
          const code=result.decision.trim();
          const decision=Object.hasOwn(legacy,code)?legacy[code]:code;
          if(!['PROOF','REVIEW'].includes(decision)) throw Error('invalid review');
          resolve({...result,decision});
        } catch(e) {reject(e);}
      });
    });
    req.on('error',reject);
    req.end(body);
  });
}

function luminance(hex) {
  return hex.slice(1).match(/../g).reduce((sum,c,i)=>{
    const v=parseInt(c,16)/255;
    return sum+[0.2126,0.7152,0.0722][i]*(v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
  },0);
}

export async function review(project,spec,pattern) {
  const {themeSpec:t,palette}=project;
  const [lo,hi]=[palette.primary,palette.bg].map(luminance).sort((a,b)=>a-b);
  const contrast=(hi+0.05)/(lo+0.05);
  const risks=[];
  if(!t.matched) risks.push('地标待考');
  if(t.customCopy && spec.id==='postcard') risks.push('自填短注待核');
  if(contrast<3) risks.push('主色与底色对比度低');
  if(spec.id==='fridge_magnet') risks.push('小幅面细线及小字需实样确认');
  if(spec.id==='tote_bag' && pattern.styleId==='woodcut_engraving') risks.push('帆布纹理可能吞没排线');
  const evidence=[t.architecturalNote,pattern.styleName,spec.material,spec.safeNote,`主底色对比 ${contrast.toFixed(2)}:1`];
  let confidence=null, model_source='local-reasoning-engine';
  let reasoning=risks.join('、') || '地标已匹配，主底色可辨，构图在安全区内。请先按实物尺寸试印。';
  if(!risks.length && process.env.SAIG_AI_SOCKET && process.env.SAIG_AI_OFFLINE!=='1') {
    try {
      const response=await socketReview({landmark:t.shortName,product:spec.name,evidence});
      if(response.decision==='REVIEW'||response.needs_human_review) risks.push('工艺需复核');
      if(risks.length) reasoning='印前检查提示仍需核对，请以材料、尺寸与实物打样结果为准。';
      const score=response.confidence;
      if (response.confidence_available===true && Number.isFinite(score) && score>=0 && score<=1) confidence=score;
      model_source=response.model || 'gateway';
    } catch { /* Use local assessment when socket is unavailable. */ }
  }
  return {ok:true,decision:risks.length?'REVIEW':'PROOF',verdict_label:risks.length?'建议复核':'建议打小样',
    confidence:confidence??0,confidence_available:confidence!==null,reasoning,evidence,risk_flags:risks,model_source,needs_human_review:!!risks.length,auto_executed:true};
}
