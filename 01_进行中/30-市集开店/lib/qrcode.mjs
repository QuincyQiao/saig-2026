// QR Model 2, versions 1–9, error correction L. [blocks, data/block, parity/block]
const levels=[[1,19,7],[1,34,10],[1,55,15],[1,80,20],[1,108,26],[2,68,18],[2,78,20],[2,97,24],[2,116,30]]
function mul(a,b){
  let x=0
  while(b){
    if(b&1)x^=a
    a=(a<<1)^((a&128)?0x11d:0)
    b>>=1
  }
  return x
}
function parity(data,n){
  let g=[1],root=1
  for(let i=0;i<n;i++){
    const next=[...g,0]
    g.forEach((x,j)=>next[j+1]^=mul(x,root))
    g=next
    root=mul(root,2)
  }
  const w=[...data,...Array(n).fill(0)]
  for(let i=0;i<data.length;i++){
    const k=w[i]
    g.forEach((x,j)=>w[i+j]^=mul(k,x))
  }
  return w.slice(-n)
}
function encode(text){
  const bytes=new TextEncoder().encode(text)
  const utf=bytes.some(x=>x>127)
  const ver=1+levels.findIndex(([b,d])=>bytes.length+(utf?3:2)<=b*d)
  if(!ver||!bytes.length)throw Error('二维码内容为空或过长（限 230 字节，含中文限 229 字节）')
  const [blocks,d,e]=levels[ver-1], bits=[]
  function put(x,n){for(let i=n-1;i>=0;i--)bits.push((x>>i)&1)}
  if(utf){put(7,4);put(26,8)}
  put(4,4);put(bytes.length,8)
  bytes.forEach(x=>put(x,8))
  put(0,Math.min(4,blocks*d*8-bits.length))
  while(bits.length%8)bits.push(0)
  const data=[]
  for(let i=0;i<bits.length;i+=8)data.push(parseInt(bits.slice(i,i+8).join(''),2))
  for(let i=0;data.length<blocks*d;i++)data.push(i%2?17:236)
  const chunks=Array.from({length:blocks},(_,i)=>{
    const chunk=data.slice(i*d,(i+1)*d)
    return chunk.concat(parity(chunk,e))
  })
  bits.length=0
  for(let j=0;j<d+e;j++)for(const chunk of chunks)put(chunk[j],8)
  return {ver,bits}
}
const masks=[
  (x,y)=>(x+y)%2, (x,y)=>y%2, x=>x%3, (x,y)=>(x+y)%3,
  (x,y)=>((y>>1)+Math.floor(x/3))%2, (x,y)=>x*y%2+x*y%3,
  (x,y)=>(x*y%2+x*y%3)%2, (x,y)=>((x+y)%2+x*y%3)%2
]
function bch(value,shift,poly){
  let r=value<<shift
  for(let i=31-Math.clz32(r);i>=shift;i--)if((r>>i)&1)r^=poly<<(i-shift)
  return (value<<shift)|r
}
function place(ver,bits,mask){
  const n=17+4*ver, a=Array.from({length:n},()=>Array(n).fill(null))
  for(let i=0;i<n;i++)a[6][i]=a[i][6]=1-i%2
  function target(x,y,r){
    for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){
      const dist=Math.max(Math.abs(j),Math.abs(i))
      if(a[y+j]?.[x+i]!==undefined)a[y+j][x+i]=Number(r===4?dist!==4&&dist!==2:dist!==1)
    }
  }
  target(3,3,4);target(n-4,3,4);target(3,n-4,4)
  const points=ver<2?[]:ver<7?[6,n-7]:[6,(n-1)/2,n-7]
  for(const x of points)for(const y of points)if(!((x===6&&(y===6||y===n-7))||(y===6&&x===n-7)))target(x,y,2)
  if(ver>=7){
    const v=bch(ver,12,0x1f25)
    for(let i=0;i<18;i++){
      const x=n-11+i%3,y=Math.floor(i/3)
      a[x][y]=a[y][x]=(v>>i)&1
    }
  }
  const fmt=bch(8|mask,10,0x537)^0x5412
  for(let i=0;i<15;i++){
    const b=(fmt>>i)&1
    if(i<8)a[i<6?i:i+1][8]=b
    else a[8][i===8?7:14-i]=b
    if(i<8)a[8][n-1-i]=b
    else a[n-15+i][8]=b
  }
  a[n-8][8]=1
  let k=0, up=true
  for(let right=n-1;right>=1;right-=2){
    if(right===6)right--
    for(let j=0;j<n;j++){
      const y=up?n-j-1:j
      for(let x=right;x>right-2;x--)if(a[y][x]===null)
        a[y][x]=(bits[k++]||0)^Number(masks[mask](x,y)===0)
    }
    up=!up
  }
  return a
}
function penalty(a){
  let cost=0,black=0
  for(const [y,row] of a.entries()){
    for(const [x,b] of row.entries()){
      black+=b
      if(x&&y&&b===row[x-1]&&b===a[y-1][x]&&b===a[y-1][x-1])cost+=3
    }
    for(const line of [row,a.map(r=>r[y])]){
      const s=line.join('')
      for(const m of s.matchAll(/0{5,}|1{5,}/g))cost+=m[0].length-2
      cost+=40*[...s.matchAll(/(?=10111010000|00001011101)/g)].length
    }
  }
  return cost+10*Math.floor(Math.abs(black*20/(a.length**2)-10))
}
export function qrMatrix(text){
  const {ver,bits}=encode(text)
  let best,score=Infinity
  for(let m=0;m<8;m++){
    const a=place(ver,bits,m),cost=penalty(a)
    if(cost<score){best=a;score=cost}
  }
  return best
}
export function qrSvg(text){
  const a=qrMatrix(text),size=a.length+8
  let d=''
  a.forEach((row,y)=>row.forEach((v,x)=>{if(v)d+='M'+(x+4)+' '+(y+4)+'h1v1h-1z'}))
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+size+' '+size+'" width="'+size*10+'" height="'+size*10+'" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="'+d+'"/></svg>'
}
