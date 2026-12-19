export const artFor=style=>'./art/'+({market:'24-riverfront-market',exhibition:'24-bayi-study',magazine:'24-salon-lhuangpi'}[style]||'24-salon-lhuangpi')+'.jpg';
export const isDraft=a=>a?.publication?.state==='draft';
export const eventLabel=a=>a.sample?'样例活动':isDraft(a)?'草稿 · 未开放报名':'已发布';
export const localTime=value=>new Date(value).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});

export function download(blob,name){
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),12000);
}

export async function picture(url){
  const image=new Image();image.src=url;
  await image.decode();
  return image;
}
function textRows(ctx,value,limit){
  const lines=[];
  let row='';
  for(const c of value){
    if(row && ctx.measureText(row+c).width>limit){lines.push(row);row=''}
    row+=c;
  }
  if(row)lines.push(row);
  return lines;
}

// The illustrated version uses only the existing gallery. Both poster
// formats carry the actual event URL and the original attribution.
export async function paint(canvas,a,style,art){
  const [img,qr]=await Promise.all([picture(art),picture(`api/activities/${encodeURIComponent(a.id)}/qrcode.svg`)]);
  const ctx=canvas.getContext('2d');
  const dark=style==='exhibition',paper=dark?'#132e38':'#fdf6e7';
  const ink=dark?'#fbf2dc':'#2b271f',accent=dark?'#f1c681':style==='market'?'#ac4122':'#8c3023';
  const display=window.MoyiDisplay.text;
  const font=(size,serif=false,bold=false)=>{ctx.font=(bold?'650 ':'500 ')+size+'px '+(serif?'"Songti SC",STSong,serif':'"PingFang SC",system-ui')};
  const rule=(y)=>{ctx.strokeStyle=accent;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(38,y);ctx.lineTo(712,y);ctx.stroke()};
  canvas.width=1500;canvas.height=2100;ctx.scale(2,2);
  ctx.fillStyle=paper;ctx.fillRect(0,0,750,1050);
  ctx.fillStyle=accent;font(20,false,true);ctx.fillText(display(a.host)+'   /   文化现场',38,53,514);
  ctx.fillStyle=ink;ctx.fillRect(585,25,127,38);
  ctx.fillStyle=paper;font(16,false,true);ctx.fillText('AI 辅助生成',603,50);
  rule(76);
  const title=display(a.title);let size=61,lines;
  // Keep short names on one line. For longer names balance the lines
  // at punctuation where possible without dropping any title characters.
  do{
    font(size,true,true);lines=textRows(ctx,title,670);
    if(lines.length===1||size<=46&&lines.length===2||size<=26)break;
    size--;
  }while(size>0);
  if(lines.length===2){
    const chars=Array.from(title);let best=Infinity;
    for(let i=1;i<chars.length;i++){
      const left=chars.slice(0,i).join('').trim(),right=chars.slice(i).join('').trim();
      if(!left||!right||/^[.，。、：！？丨·）】」]/.test(right)||/[（【「]$/.test(left))continue;
      const w1=ctx.measureText(left).width,w2=ctx.measureText(right).width;
      const penalty=Math.abs(w1-w2)-(/[，、：·。]/.test(chars[i-1])?size:0);
      if(w1<=670&&w2<=670&&penalty<best){lines=[left,right];best=penalty}
    }
  }
  ctx.fillStyle=ink;
  const first=lines.length===1?165:143;
  lines.slice(0,2).forEach((s,i)=>ctx.fillText(i===1?lines.slice(1).join(''):s,38,first+i*68,670));
  ctx.fillStyle=accent;font(24);ctx.fillText(display((a.subtitle||a.plan.positioning.categoryLabel).replace(/ · 限额 \d+ 人$/, '')),40,lines.length>1?254:221,668);
  const top=lines.length>1?282:254, height=785-top;
  const scale=Math.max(750/img.naturalWidth,height/img.naturalHeight);
  ctx.save();ctx.beginPath();ctx.rect(0,top,750,height);ctx.clip();
  ctx.drawImage(img,(750-img.naturalWidth*scale)/2,top+(height-img.naturalHeight*scale)*.48,img.naturalWidth*scale,img.naturalHeight*scale);
  ctx.restore();
  const phase=isDraft(a)?'草稿预览':a.sample?'样例活动':'扫码报名';
  ctx.fillStyle=ink;font(25,false,true);ctx.fillText(display(a.dateText),38,839,465);
  font(22);const address=textRows(ctx,display(a.location),463);
  ctx.fillText(address[0]||'',38,884,462);
  if(address.length>1)ctx.fillText(address.slice(1).join(''),38,915,462);
  ctx.fillStyle=accent;font(20,false,true);
  ctx.fillText(phase+'   ·   限 '+a.capacity+' 席',38,963,460);
  ctx.fillStyle='white';ctx.fillRect(531,808,180,180);
  ctx.imageSmoothingEnabled=false;ctx.drawImage(qr,535,812,172,172);
  rule(1000);font(16);ctx.fillStyle=ink;
  ctx.fillText('报名信息仅限本活动签到与提醒使用',38,1031);
  ctx.fillText('AI生成合成内容 · AI辅助排版标识',448,1031,266);
}

export async function savePoster(canvas,svgUrl,name,useVector){
  const res=await fetch(svgUrl);
  if(!res.ok)throw Error('海报载入失败，请重试');
  const svg=await res.text();
  const metadata=JSON.parse(new DOMParser().parseFromString(svg,'image/svg+xml').querySelector('metadata#aigc-label').textContent);
  if(useVector){
    const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
    try{
      const img=await picture(url);
      canvas=document.createElement('canvas');canvas.width=1500;canvas.height=2100;
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
    }finally{URL.revokeObjectURL(url)}
  }
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  const data=new Uint8Array(await blob.arrayBuffer());
  download(new Blob([data.slice(0,33),itxt(metadata),data.slice(33)],{type:'image/png'}),name+'.png');
}


  // PNG iTXt 非压缩 UTF-8，CRC 覆盖块类型和数据，不含长度字段。
  function itxt(record) {
    const data = new TextEncoder().encode('iTXtAIGC\0\0\0\0\0' + JSON.stringify(record));
    const chunk = new Uint8Array(8 + data.length);
    const view = new DataView(chunk.buffer);
    view.setUint32(0, data.length - 4);
    chunk.set(data, 4);
    let crc = 0xffffffff;
    for (const byte of data) {
      crc ^= byte;
      for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    view.setUint32(chunk.length - 4, crc ^ 0xffffffff);
    return chunk;
  }

