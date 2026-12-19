// 巷口市集 · 原创矢量图版。以几何轮廓、套色与纸面颗粒画出街景和静物。
const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
const group=(t,body)=>'<g transform="'+t+'">'+body+'</g>'
const path=(d,c,s='none',w=1)=>'<path d="'+d+'" fill="'+c+'" stroke="'+s+'" stroke-width="'+w+'" stroke-linejoin="round" stroke-linecap="round"/>'
const line=(d,c,w=1)=>path(d,'none',c,w)
const ellipse=(x,y,rx,ry,c)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+c+'"/>'
const rect=(x,y,w,h,c,r=0)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+c+'"/>'
const wrap=(view,body,id)=>'<svg preserveAspectRatio="xMidYMid slice" role="img" aria-label="原创插画 · AI 生成" xmlns="http://www.w3.org/2000/svg" viewBox="'+view+'"><defs><filter id="'+id+'"><feTurbulence type="fractalNoise" baseFrequency=".67" numOctaves="3" stitchTiles="stitch"/></filter></defs>'+body+'<rect width="100%" height="100%" filter="url(#'+id+')" opacity=".105"/></svg>'
const ivory='#fff2d6',ink='#403833',brick='#ab4f32',brass='#db993d',olive='#686e48',slate='#335060'
const palettes={clay:['#f3e9d7','#bc623b'],coffee:['#f4e6cf','#925533'],print:['#f0e6d6','#914437'],dye:['#e6ece6','#355e73'],leather:['#ede3cd','#a45930'],market:['#efe8d3','#96723c']}
function facade(x,y,w,h,wall,shade,roof,cols){
  const col=w/cols
  const window=rect(-4,0,8,17,ink,3)+rect(-4,7,8,10,ink)+line('M0 1v16M-4 7h8M-5 17h10M-4 4q4-8 8 0',ivory,1)
  return group('translate('+x+' '+y+')',
    rect(0,0,w,h,wall)+rect(w,0,20,h,shade)+
    path('M-4 1L6 -12H'+(w-4)+'L'+(w+3)+' 1Z',roof)+path('M'+(w-4)+' -12h14l14 13h-21Z',ink)+
    seq(Math.floor(h/27),r=>group('translate(0 '+(27*r)+')',
      rect(0,0,w,3,shade)+rect(-1,0,w+2,1.6,ivory)+
      seq(cols,i=>group('translate('+(i+.5)*col+' 6)',window+rect(-col/2,0,1,19,ivory)))+
      group('translate('+(w+9)+' 6)',window)))+
    seq(18,i=>rect(i*31%w,i*17%h,3,1,shade)))
}
function tree(x,y,scale){
  return group('translate('+x+' '+y+') scale('+scale+')',
    path('M-2 6L0-51L4 6Z',ink)+line('M1-18L-14-38M0-22L12-41',ink,2)+
    seq(19,i=>ellipse(Math.sin(i*7)*16,-44+Math.cos(i*9)*12,7+i%6,9+i%8,[olive,'#798050','#9a9a5c','#555f43'][i%4]))+
    seq(31,i=>line('M'+(Math.sin(i*19)*18)+' '+(-45+Math.cos(i*17)*17)+'l2 -1','#ced187',1.3)))
}
export function street(theme,id='street'){
  const [bg,accent]=palettes[theme]||palettes.market
  return wrap('0 0 380 180',
    ellipse(227,64,46,46,'#eab36c')+
    path('M0 175L47 158V137H69V114L80 108L98 115V106H111V82H118V99H134V122H172V180H0Z','#dad0b9')+
    line('M2 69Q192 145 380 17M75 43Q245 110 380 8','#786956',.75)+
    seq(4,i=>group('translate('+(95+17*i)+' '+[46,31,41,21][i]+')',path('M-8-3Q-3-4 0 0Q3-4 9-4L0 2Z',ink)))+
    facade(77,126,49,60,'#c99062','#986548',brick,3)+facade(126,100,60,90,'#ebc498','#976044',ink,4)+
    facade(179,80,59,110,'#d08758','#955234',brick,4)+
    facade(257,66,99,125,'#cf734e','#9f5036','#713c2b',6)+
    group('translate(229 0)',
      path('M-4 53L20 19L45 53Z',ink)+line('M20 8V22M17 11H25',ink,1.4)+
      rect(-1,51,42,139,'#f2cd94')+rect(32,51,9,130,'#bd8150')+
      rect(-4,51,48,4,'#764d34')+rect(-4,54,48,2,ivory)+
      ellipse(18,74,13,13,brick)+ellipse(18,74,10,10,ivory)+line('M18 67V74L24 77',ink,1.8)+
      seq(2,i=>group('translate(0 '+(92+i*31)+')',rect(-4,0,48,3,ivory)+seq(3,j=>rect(2+11*j,6,8,20,ink,4)+rect(5+11*j,6,1,20,ivory)))))+
    tree(92,180,.67)+tree(152,183,1.1)+tree(193,178,.85)+tree(359,174,1.75)+
    rect(257,140,85,41,'#604532')+rect(264,142,70,28,'#38332c')+
    seq(9,i=>path('M'+(260+i*8.6)+' 119h8.7l'+(i-3)+' 20q-5 9-10 0Z',i%2?ivory:accent))+
    rect(256,166,86,14,accent)+rect(252,164,95,4,'#f2cf97')+
    seq(7,i=>ellipse(269+i*9,159-i%3,5,4,['#e8b969',ivory,'#c77038'][i%3]))+
    line('M72 179H380',ink,2),id)
}
const leaf=(x,y,r,c)=>group('translate('+x+' '+y+') rotate('+r+')',path('M0 0Q-13-12 0-28Q12-16 0 0Z',c)+line('M0 0V-23','#d2c68b',.8))
function twig(x,y,rotation){
  return group('translate('+x+' '+y+') rotate('+rotation+')',
    line('M0 0Q-5-37 19-72',olive,1.6)+leaf(3,-33,-43,olive)+leaf(1,-22,64,'#929052')+leaf(12,-58,32,olive)+leaf(8,-47,-25,'#848347')+
    seq(11,i=>flower(14+8*Math.cos(i*8),-57+10*Math.sin(i*5))))
}
const flower=(x,y)=>group('translate('+x+' '+y+')',seq(4,i=>ellipse(Math.sin(i*1.57)*2.7,Math.cos(i*1.57)*2.7,2.6,2.6,'#efa634'))+ellipse(0,0,1.7,1.7,'#b0591c'))
const specks=(x,y,w,h,n,c)=>seq(n,i=>ellipse(x+(i*17.7%w),y+(i*i*13.43%h),.55+i%3*.22,.55+i%2*.35,c))
const shadow=ellipse(127,123,77,11,'#47302025')
function mug(){
  return twig(64,117,-43)+path('M147 60C210 32 199 110 152 106', 'none','#673e26',15)+
    line('M150 56C207 33 193 108 152 102','#b1764d',9)+
    rect(80,108,67,17,'#523429',8)+
    path('M57 43Q56 64 66 110Q109 134 156 111Q165 92 163 43Z','#a95c37',ink,1.5)+
    path('M61 49L75 108Q96 119 121 118L116 52Z','#bd7042')+
    path('M140 55L135 118L156 111Q165 92 163 43Z','#79462f')+
    path('M58 46L61 70Q70 68 83 73T106 74Q120 71 132 78T162 71L163 47Z','#dfba87')+
    line('M67 98Q110 113 157 100M69 104Q108 120 155 105','#e6b06b',1.3)+
    specks(68,56,87,51,106,'#502f2499')+
    ellipse(110,43,53,15,ivory)+ellipse(110,43,49,12,'#75462e')+ellipse(110,46,45,9,'#3c251d')+
    line('M78 44Q102 36 137 42','#cc894b',2)+flower(173,122)+flower(186,113)
}
function dish(){
  return twig(167,99,24)+rect(83,103,73,17,'#655c40',7)+
    path('M48 74Q53 116 119 116T192 74Z','#898562',ink,1.3)+
    path('M49 76Q68 117 133 115L159 107Z','#b6b48b')+
    ellipse(120,74,73,32,'#665838')+ellipse(120,73,72,31,'#fff1cc')+ellipse(120,73,66,27,'#b3ae82')+ellipse(120,77,61,23,'#e2d7a9')+
    specks(75,61,84,32,40,'#896a4c')+seq(24,i=>flower(121+Math.cos(i*9)*i*1.2,75+Math.sin(i*11)*i*.6))+
    flower(57,120)+flower(67,125)+flower(50,109)
}
function stone(){
  const pebble=(c,d)=>path('M-53 0Q-49-21-15-25C12-27 45-17 51-6Q55 18 29 26C-20 36-54 22-53 0Z',d,ink,1.1)+
    path('M-53-2C-49-24-20-35 18-24S62-1 38 13S-56 26-53-2Z',c)+
    ellipse(-2,-4,30,13,d)+ellipse(-2,-1,26,10,c)+specks(-38,-14,75,25,53,'#44393088')
  return twig(73,111,-21)+group('translate(137 63) rotate(10)',pebble('#87877a','#514e45'))+group('translate(102 96) rotate(-8)',pebble('#d1a579','#85573c'))+leaf(180,124,57,olive)
}
function drink(soda){
  return (soda?ellipse(65,98,26,26,'#df882a')+ellipse(65,98,22,22,ivory)+seq(8,i=>group('translate(65 98) rotate('+i*45+')',path('M0-2L-7-18Q0-22 7-18Z','#efae35'))):twig(66,124,-35))+
    line('M125 75L161 12',ink,5)+path('M77 34L89 122Q120 131 151 122L163 34Z','#fff7e3',ink,1.4)+
    path('M81 46L92 118Q120 125 148 118L159 46Z',soda?'#e7a549':'#864027')+ellipse(120,45,39,10,'#4f2417')+
    seq(5,i=>group('translate('+(94+13*i)+' '+(37+i%3*5)+') rotate('+(i*79)+')',rect(-9,-9,18,18,'#ffda9299',4)))+
    (soda?specks(96,63,46,49,24,ivory):rect(90,76,60,24,'#ffeaca',3)+flower(120,88)+flower(168,115))+
    line('M84 40L94 113M90 50L92 69','#ffffffa3',3)
}
function paper(x,y,r,c,building){
  return group('translate('+x+' '+y+') rotate('+r+')',rect(-41,-49,85,103,'#523b2544')+rect(-44,-52,85,103,c,2)+
    (building?facade(-32,-15,46,49,'#ce8357',brick,ink,3)+rect(-32,34,66,2,ink)+ellipse(17,-29,9,9,brick):
      ellipse(0,-7,24,24,brick)+path('M-22 1L-7-14L1-5L12-16L25 2Z',ivory)+rect(-24,25,48,3,ink)+rect(-15,32,30,2,ink)))
}
function bag(c){
  return line('M94 55V36C94 4 144 4 144 36V55',c,7)+path('M66 45H174L180 123Q118 129 60 123Z',c,ink,1)+
    line('M72 50H168M97 45V57M143 45V57','#af8a57',2)+facade(91,80,36,30,brick,'#9d4c39',ink,3)
}
function cloth(mat){
  return group('translate(120 80) rotate(-14)',rect(-63,-38,127,88,slate,5)+rect(-61,-42,127,85,mat?'#708681':'#436b8b',3)+
    seq(10,i=>rect(-54+i*12,43,3,8,ivory))+
    (mat?seq(6,i=>rect(-59+i*5,-42,2,84,ivory)):
    seq(18,i=>group('translate('+(-51+i%6*20)+' '+(-29+Math.floor(i/6)*27)+')',path('M0-10Q2-2 9 0Q2 2 0 10Q-2 2-9 0Q-2-2 0-10',ivory))))+
    line('M-56 37H61V-36',ivory,1.2))+(mat?ellipse(152,72,26,17,ivory)+ellipse(152,70,23,14,'#95562d'):leaf(181,130,42,olive))
}
function sachet(){
  return twig(78,125,-29)+path('M95 23L143 20L135 44C186 115 154 125 120 125S54 115 101 44Z',slate,ink,1.6)+
    path('M112 45Q86 108 109 124L145 119Q154 86 127 45Z','#486a83')+line('M96 44L141 41Q189 8 167 57L137 43Q84 28 92 55L125 43L163 81',brass,3)+
    seq(8,i=>group('translate(119 87) rotate('+i*45+')',ellipse(0,-12,4,8,ivory)))+ellipse(119,87,5,5,brass)
}
function leather(key){
  return group('translate(120 79) rotate(-19)',key?
    line('M15-35C15-75-45-75-45-35S15 5 15-35','#a37021',8)+line('M12-35C12-71-43-71-43-35','#f3c771',3)+
    rect(-27,-20,44,80,'#75381f',9)+rect(-25,-22,40,76,'#b15b2b',8)+ellipse(-5,-5,7,7,brass):
    rect(-61,-40,122,84,'#60311f',8)+rect(-61,-43,120,80,'#a7552c',8)+rect(-49,-34,98,55,ivory,4)+
    path('M-61-18Q-4 6 59-22V32Q59 40 50 40H-54Q-61 40-61 34Z','#8f4022')+
    '<path d="M-56-11V34H54V-14" fill="none" stroke="#f4c48a" stroke-dasharray="4 3" stroke-width="2"/>'+ellipse(33,14,7,7,brass))
}
export function illustration(art,i){
  const pics={mug,dish,stone,cold:()=>drink(false),soda:()=>drink(true),drip:()=>paper(113,74,-9,ivory,false),
    post:()=>paper(95,71,-18,'#efc796',false)+paper(137,75,10,ivory,true),book:()=>paper(120,75,-7,ivory,false),
    tote:()=>bag('#edce9b'),scarf:()=>cloth(false),sachet,mat:()=>cloth(true),wallet:()=>leather(false),key:()=>leather(true),
    stamp:()=>rect(52,84,134,36,'#8d4326',7)+rect(101,18,32,73,brass,4)+rect(98,14,38,10,'#926434',3)+line('M112 111L118 97L124 111M114 106H122','#e8b073',2),
    paper:()=>paper(120,75,6,ivory,false),bag:()=>bag('#dbab72'),parcel:()=>rect(59,54,123,70,'#c6884f',5)+rect(52,41,137,22,'#a05b30',4)+rect(112,41,15,83,ivory)+twig(117,53,58)}
  const bg=['#eedcc2','#dde3d2','#ebcdb6','#d3e2dc','#f2dfb6','#e8d3c2'][i%6]
  return wrap('0 0 240 150',rect(0,0,240,150,bg)+shadow+(Object.hasOwn(pics,art)?pics[art]:pics.parcel)(),'grain'+i)
}
