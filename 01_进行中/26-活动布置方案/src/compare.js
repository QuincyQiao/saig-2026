// 预览共用正式渲染和计价方法，画面只在浏览器内生成。
import {cash, WATERMARK} from './design.js'
import {renderScene, drawPlan} from './draw.js'
export function trialView(host,{scenes,quote,photo,accept,close,extra,current,alternate,labels}){
  if(!host || !document.createElement)return
  const el=(tag,text,cls)=>{
    const n=document.createElement(tag)
    if(text)n.textContent=text
    if(cls)n.className=cls
    return n
  }
  const button=(text,on,cls='btn small')=>{
    const btn=el('button',text,cls);btn.type='button'
    btn.onclick=()=>on(btn)
    return btn
  }
  const controls=el('div',null,'trial-row')
  const figures=el('div',null,'trial-pair')
  const canvases=scenes.map((scene,i)=>{
    const fig=el('figure'), c=el('canvas')
    c.width=900;c.height=600
    const label=(labels?.[i] || (i?'试算方案':'当前方案'))+' · '+cash(i?quote.afterCents:quote.beforeCents)
    c.setAttribute('aria-label',label+'，'+WATERMARK)
    fig.append(c,el('figcaption',label))
    figures.append(fig)
    return c
  })
  let selected='render',image=null
  const draw=mode=>{
    selected=mode
    pictures.setAttribute('aria-pressed',String(mode==='render'))
    plans.setAttribute('aria-pressed',String(mode==='plan'))
    scenes.forEach((s,i)=>{
      const c=canvases[i]
      if(mode==='plan'||!image){c.height=600;drawPlan(s,c)}
      else {c.height=Math.round(900*image.height/image.width);renderScene(s,c,image)}
    })
  }
  const pictures=button('效果图',()=>draw('render'))
  const plans=button('点位图',()=>draw('plan'))
  controls.append(el('strong','方案对比'),pictures,plans)
  const caption=el('small',WATERMARK+'，请按现场复尺。')
  const actions=el('div',null,'trial-row')
  const apply=async variant=>{
    if(!current()){close();return}
    for(const b of actions.children)b.disabled=true
    try{await accept(variant)}
    finally{for(const b of actions.children)b.disabled=false}
  }
  actions.append(button(accept?'保留当前':'关闭对比',close))
  if(alternate)actions.append(button('另存方案',()=>apply(true)))
  if(accept)actions.append(button('采用试算',()=>apply(false),'btn small primary'))
  host.replaceChildren(controls,figures,caption)
  if(extra)host.append(el('p',extra))
  host.append(actions)
  host.hidden=false
  pictures.disabled=true
  draw('plan')
  photo.then(img=>{
    if(!current()||!canvases[0].isConnected)return
    if(!img){caption.textContent='已对照本项目的点位图，请按现场复尺。';return}
    image=img;pictures.disabled=false
    if(!host.contains(document.activeElement))draw('render')
  }).catch(()=>{caption.textContent='效果图暂不可用，已展示点位对比。'})
}
