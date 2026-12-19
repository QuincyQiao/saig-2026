import {notice,ai,people,styles,stamp,owner,friends,tasks,entries,outcome,credit,declaration,signature,peerDiaryView} from './model.mjs'
const ink='#194e59'
export const label=JSON.stringify({Label:'1',ContentProducer:'SAIG-16',ProduceID:'TuntunDiary',ReservedCode1:'',ContentPropagator:'',PropagateID:'',ReservedCode2:''})
const meta='<metadata>AI生成示意图 | SAIG #16 | '+notice+' | AIGC: '+label+'</metadata>'
const svg=(w,h,body)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" stroke-linecap="round" stroke-linejoin="round">${meta}${body}</svg>`
const star=(x,y,s=1,c='#ffbe49')=>`<path transform="translate(${x} ${y}) scale(${s})" d="M0 -12Q1 -2 9 0Q1 2 0 12Q-1 2 -9 0Q-1 -2 0 -12" fill="${c}" stroke="${c}" stroke-width="2"/>`
const text=(x,y,size,str,color=ink,bold=500,align='start')=>`<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-weight="${bold}" text-anchor="${align}" font-family="PingFang SC, Microsoft YaHei, sans-serif">${str}</text>`
const hats={
 sun:`<g transform="translate(81 28) rotate(-23)" stroke="#894d23" stroke-width="3.1">
 <path fill="#ffb029" d="M-20 -5l-6 -11 14 1 3 -13 10 10 10 -10 3 14 13 -2 -6 13 9 7 -15 4 -27 -1 -16 -3Z"/>
 <path fill="#ffdf61" d="M-18 6C-23 -24 23 -24 18 7Q0 2 -18 6Z"/>
 <path d="M-6 -6v2m12 -2v2M-2 -2q2 3 4 0" stroke-width="2.2"/></g>`,
 care:`<g stroke="#504e72"><path fill="#ad91dd" d="M49 41Q26 27 65 15Q93 5 112 16Q120 23 106 28Q72 28 49 41Z"/><path d="M77 11l-4 -6" stroke-width="7"/><path d="M52 39q23 -14 52 -12l2 6Q79 32 54 46Z" fill="#f2dff9"/></g>`,
 save:`<g stroke="#1f665e"><path d="M49 40Q54 5 90 14Q106 16 112 32Q75 30 49 40" fill="#5aca95"/><path d="M88 30C69 25 26 32 34 44Q39 49 55 44Z" fill="#ffdb64"/><circle cx="74" cy="13" r="5" fill="#49be96"/></g>`
}
function porpoise(key){
 const eye=(x,y)=>`<g transform="translate(${x} ${y})" stroke="none"><ellipse rx="7.6" ry="10.5" fill="#123f52"/><circle cx="-2" cy="-4" r="3.4" fill="white"/><circle cx="2" cy="4" r="1.8" fill="#9aeeff"/></g>`
 return `<g stroke="#184e66" stroke-width="4">
 <path fill="#57c5f0" d="M144 112Q184 124 206 94C184 79 197 55 196 53Q216 54 223 76Q238 64 255 73Q252 93 226 100Q208 147 148 152"/>
 <path fill="#209ccf" stroke="none" d="M196 118Q219 106 221 86Q229 94 250 76Q243 95 224 97Q210 132 178 140Z"/>
 <path fill="#50c3f1" d="M193 109C160 109 183 39 107 29C64 23 22 46 19 89C17 130 50 161 106 161Q190 160 211 116"/>
 <path fill="#239ed4" stroke="none" d="M111 32Q159 45 160 101Q159 120 189 122Q199 121 213 109Q195 151 119 157Q164 132 135 98Q154 51 111 32"/>
 <path fill="#fffdf1" stroke="none" d="M22 105Q50 83 91 104C124 118 153 145 195 133C149 168 44 176 22 105Z"/>
 <path fill="#5ecaf2" d="M131 104Q155 89 176 111Q175 134 137 123"/>
 <path d="M139 103q13 -5 24 2M49 54q10 -9 24 -11M82 41l3 -.3" stroke="#b2eeff" stroke-width="6"/>
 <path d="M39 111Q9 112 11 138Q25 145 49 130" fill="#52bdea"/>
 <g stroke="none" fill="#ff9c9f"><ellipse cx="38" cy="98" rx="11" ry="6"/><ellipse cx="116" cy="98" rx="14" ry="7"/></g>
 <path d="M32 99l3 -4m4 5 3 -4m67 4 3 -5m4 5 3 -4m4 5 3 -4" stroke="#ffd1bd" stroke-width="2"/>
 ${eye(48,83)}
 ${key==='save'?'<path d="M92 87q10 -14 19 -2" stroke-width="5"/>':eye(102,82)}
 ${key==='care'?'<g stroke="#454455" stroke-width="3.5"><circle cx="48" cy="84" r="18"/><circle cx="102" cy="83" r="18"/><path d="M66 82q8 -6 18 0m36 0 16 -8M61 103q12 12 26 -1"/></g>':'<path d="M60 99Q74 106 89 98Q85 121 74 120Q65 120 60 99" fill="#843642" stroke-width="3.5"/><path d="M66 110Q74 105 84 110Q75 125 66 110" fill="#ff8d86" stroke="none"/>'}
 ${hats[key]}
 </g>`
}
export function portrait(key){
 const sky={sun:'#a8e7fb',care:'#d5d9ff',save:'#aeefdc'}[key]
 const wave={sun:'#4dbedb',care:'#8b99dc',save:'#4fc6ac'}[key]
 return svg(360,220,`<rect width="360" height="220" fill="${sky}"/>
 <g fill="white" opacity=".85"><path d="M0 66Q20 49 29 67Q46 67 49 80H0M258 43Q260 32 277 32C284 8 319 7 323 32Q335 24 348 43Z"/>
 <circle cx="43" cy="28" r="4"/><circle cx="32" cy="38" r="2"/></g>
 <g stroke="#408fa6" stroke-width="2.4"><path d="M214 36q7 0 9 6 2 -8 10 -8m5 -12q5 -1 7 4 1 -5 6 -5"/></g>
 <path fill="white" opacity=".56" d="M0 136Q30 107 60 124T130 132L277 137Q306 110 328 120T360 107V191H0"/>
 <path fill="${wave}" d="M0 151Q34 133 71 152T157 149T252 150T360 145V220H0"/>
 <path fill="#fff" d="M0 181Q22 162 49 170Q41 141 80 158L266 156Q308 132 295 164Q334 149 326 170Q341 164 360 176V211H0"/>
 <g transform="translate(60 17) rotate(-8 125 90) scale(.94)">${porpoise(key)}</g>
 <path d="M0 185Q41 163 99 181T231 181T360 177V220H0" fill="#dcfaf8"/>
 <path d="M70 174q16 -6 29 0m134 -3q10 -5 26 -2m49 6 8 -1M46 159l-11 -6m19 -3 -6 -12m244 4 10 -9" stroke="#fff" stroke-width="5"/>
 ${star(54,108,1.1)}${star(302,72,.8)}${star(322,95,.5,'#fff')}
 ${text(180,199,10.8,notice,'#35636d',500,'middle')}${text(180,213,10,ai,'#35636d',500,'middle')}`)
}
const drawings={
 print:`<rect x="31" y="7" width="58" height="46" rx="4" fill="white"/><rect x="9" y="34" width="102" height="52" rx="12" fill="#a49be5"/><path d="M26 56h9" stroke="#fff"/><path d="M23 71h74"/><rect x="31" y="71" width="58" height="39" rx="3" fill="#fffef5"/><path d="M43 84h32M43 96h18" stroke="#9b88be" stroke-width="3"/>`,
 meal:`<path fill="#ee7960" d="M14 52L19 87Q22 95 35 96L87 99Q100 99 102 91L109 56"/>
 <path fill="#ffb387" d="M14 60L19 76Q52 88 105 78L108 60"/>
 <path fill="#ff9168" d="M14 37Q14 27 27 26H97Q109 26 109 37V59Q109 70 97 70H26Q14 70 14 58Z"/>
 <rect x="20" y="32" width="83" height="32" rx="9" fill="#ffeed2"/>
 <path fill="#fffef6" stroke-width="2.5" d="M28 61Q20 59 25 52Q19 44 28 42Q26 34 36 35Q40 26 49 33Q59 29 61 40L61 62Z"/>
 <path d="M61 34V63" stroke-width="3"/>
 <g stroke-width="2.8"><path fill="#69bb74" d="M69 60Q59 56 67 48Q62 38 72 39Q77 28 83 38Q93 33 94 43Q105 47 97 56Q90 65 69 60"/>
 <circle cx="89" cy="51" r="10" fill="#ff6545"/><path d="M87 46l3 -3 4 2" stroke="#4f8148"/>
 <path fill="#fff9df" d="M33 56C24 43 43 31 53 40S50 65 33 56Z"/><circle cx="42" cy="48" r="6" fill="#ffc243" stroke="#e79c31"/></g>
 <path d="M50 76v16m20 -16v16" stroke="#ffcf76" stroke-width="5"/>
 <path d="M39 19L99 4M43 22L104 13" stroke="#8e5337" stroke-width="5"/>
 <path d="M30 84l5 1" stroke="white"/>`,
 rain:`<path d="M58 14V6M58 37V95Q60 114 74 105Q79 102 79 95" stroke-width="6"/>
 <path d="M5 60C7 -1 110 -1 114 60Q98 46 87 61Q75 46 58 61Q44 47 31 61Q18 47 5 60Z" fill="#79bffc"/>
 <path fill="#c5eaff" d="M31 61Q31 24 58 14Q86 23 87 61Q73 47 58 61Q46 47 31 61Z"/>
 <path d="M18 41Q21 33 29 29" stroke="white"/>
 <path d="M16 77l-4 8m26 -13 -4 8m69 -7 -4 8" stroke="#58b7e7" stroke-width="5"/>`,
 box:`<path d="M11 34L58 10L109 32V85L62 110L11 86Z" fill="#ffce7b"/>
 <path d="M62 58L109 32V85L62 110Z" fill="#ee9a52"/><path d="M11 34L62 58L109 32L58 10Z" fill="#ffdf97"/>
 <path d="M30 24L80 48V68L94 61V41L44 17Z" fill="#fff1c2" stroke-width="2.7"/>
 <path d="M22 56L48 68V85L22 73Z" fill="white" stroke-width="2.5"/><path d="M28 65l13 6" stroke-width="2"/>`,
 car:`<rect x="16" y="70" width="19" height="28" rx="6" fill="#598591"/><rect x="84" y="70" width="19" height="28" rx="6" fill="#598591"/>
 <path d="M12 58L26 24Q31 16 41 16H79Q92 15 96 27L107 58Q114 64 110 84H10Q5 65 12 58Z" fill="#6dd6bd"/>
 <path d="M24 53L34 28H85L95 53Z" fill="#fafff7"/><path d="M42 45L52 34m4 11 9 -10" stroke="#93e7e8"/>
 <circle cx="27" cy="68" r="8" fill="#ffdf7e"/><circle cx="93" cy="68" r="8" fill="#ffdf7e"/><path d="M50 70h20"/>`
}
function draw(id){return `<g stroke="${ink}" stroke-width="4.3">${drawings[id]}</g>`}
export const item=id=>svg(120,120,draw(id))
export const sticker=id=>svg(210,140,`<ellipse cx="105" cy="82" rx="76" ry="50" fill="${tasks[id].color}"/><g transform="translate(45 12) rotate(9 60 60)">${draw(id)}</g>${star(30,56)}${star(172,99,.65)}<path stroke="#f8ad43" stroke-width="5" d="M164 36l11 -9m-4 20 16 -2M56 103l-7 7"/>`)
const width=str=>[...str].reduce((n,c)=>n+(c.charCodeAt(0)>255?1:.62),0)
function prose(str,y){
 const chars=[...str]
 if(width(str)<=28)return text(138,y,21,str)
 // Balance two lines at a clause boundary. Keep timestamps intact.
 const candidates=[]
 for(let i=1;i<chars.length;i++){
  const left=chars.slice(0,i).join(''),right=chars.slice(i).join('')
  if(/[月日]$/.test(left)||/^[，。！～、）月日]/.test(right)||/[0-9:]$/.test(left)&&/^[0-9:]/.test(right))continue
  const diff=Math.abs(width(left)-width(right))
  const penalty=/[，。！～]/.test(chars[i-1])?0:/^\d+月/.test(right)?1:8
  candidates.push({left,right,score:diff+penalty})
 }
 const {left,right}=candidates.sort((a,b)=>a.score-b.score)[0]
 const fit=Math.min(22,Math.floor(590/Math.max(width(left),width(right))))
 return text(138,y,fit,left)+text(138,y+28,fit,right)
}
export function card(d,{perspective='owner'}={}){
 const isPeer=perspective==='peer'
 const pv=isPeer?peerDiaryView(d):null
 const t=stamp(d.start),s=isPeer?pv.entries:entries(d)
 const personaKey=isPeer?d.peer:d.persona
 const accent=styles[personaKey].color
 const pairLabel=isPeer?friends[d.peer]+' × '+owner+' · 伙伴视角':owner+' × '+friends[d.peer]+' · 虚拟同学'
 const cardOutcome=isPeer?pv.outcome:outcome(d)
 const cardSign=isPeer?pv.signature:signature(d)
 const step=612/s.length
 return svg(800,1080,`<title>豚豚日记 · ${tasks[d.task].title}</title>
 <defs><pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse"><rect width="32" height="32" fill="#adede3"/><path d="M32 0H0V32" stroke="#8ddbd1" stroke-width="2"/></pattern></defs>
 <rect width="800" height="1080" fill="url(#grid)"/>
 <rect x="38" y="38" width="732" height="1021" rx="32" fill="#7ecdc2"/>
 <rect x="32" y="29" width="732" height="1020" rx="32" fill="#fffdf4" stroke="#387478" stroke-width="3"/>
 <g transform="rotate(-4 400 32)"><path d="M291 10H509V55H291" fill="#ffdc80" opacity=".93"/>${Array.from({length:9},(_,i)=>`<path d="M${316+i*22} 13l-16 39" stroke="#fff1b3" stroke-width="8"/>`).join('')}</g>
 ${text(78,96,24,'豚豚日记  /  '+t.date+'  '+t.week,'#117975',700)}
 <path d="M83 158l329 -6" stroke="#ffe196" stroke-width="22"/>
 ${text(74,158,53,tasks[d.task].title,ink,800)}
 <rect x="76" y="181" width="159" height="38" rx="19" fill="${accent}" opacity=".33"/>
 <circle cx="97" cy="200" r="8" fill="${accent}"/>
 ${text(114,208,21,people[personaKey],ink,700)}${text(253,208,21,pairLabel)}
 <g transform="translate(497 49) rotate(-7 125 90) scale(.88)">${porpoise(personaKey)}</g>${star(478,139,1.3)}${star(698,73)}
 <path d="M77 240H720" stroke="#abd4cf" stroke-width="3" stroke-dasharray="7 11"/>
 <path d="M95 274V${274+(s.length-1)*step}" stroke="#85cdc5" stroke-width="4"/>
 ${s.map((r,i)=>{
  const heading=r.title+'   /   '+r.line
  const time=stamp(r.at),day=time.date===t.date?'':time.day
  return `<g transform="translate(0 ${274+i*step})"><circle cx="95" r="20" fill="${i===s.length-1?'#ffcb60':'#a0e4db'}"/>${text(95,7,20,i+1,ink,700,'middle')}<rect x="55" y="23" width="80" height="${day?48:25}" rx="10" fill="#fffdf4"/>${text(95,42,17,time.hm,ink,600,'middle')}${day?text(95,63,14,day,ink,500,'middle'):''}${text(138,6,Math.min(19,Math.floor(590/width(heading))),heading,'#117975',700)}${prose(r.story,40)}</g>`
 }).join('')}
 <rect x="69" y="866" width="660" height="90" rx="18" fill="#fff0c7"/>
 <g transform="translate(84 873) scale(.63)">${draw(d.task)}</g>
 ${text(184,902,Math.min(21,Math.floor(530/width(cardOutcome))),cardOutcome,'#855217',700)}${text(700,936,Math.min(22,Math.floor(508/width(cardSign))),cardSign,'#815427',600,'end')}
 ${text(400,982,17,declaration+' · '+ai,'#456b72',500,'middle')}
 ${text(400,1008,19,credit,'#214a50',700,'middle')}
 ${text(400,1032,16,notice,'#456b72',500,'middle')}`)
}
