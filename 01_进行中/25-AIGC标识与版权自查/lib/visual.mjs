// Only the server's decoder supplies pixels. The database stores coarse
// gradient signs for previously marked artwork, never an image or exportable thumbnail.
export const visualKey=Symbol('local image comparison')
export function gradients(gray,w,h){
  if(w<64||h<64)return null
  const cells=new Float64Array(16*16)
  const counts=new Uint32Array(256)
  const step=Math.max(1,Math.floor(Math.min(w,h)/192))
  for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step){
    const i=Math.floor(y*16/h)*16+Math.floor(x*16/w)
    cells[i]+=gray[y*w+x]
    counts[i]++
  }
  for(let i=0;i<cells.length;i++)cells[i]/=counts[i]||1
  // Two bits per edge. Weak gradients are ignored to avoid matching flat designs.
  const key=Buffer.alloc(120)
  let bit=0,edges=0
  function edge(delta){
    if(Math.abs(delta)>=6){
      const shift=bit+Number(delta>0)
      key[shift>>3]|=1<<(shift&7)
      edges++
    }
    bit+=2
  }
  for(let i=0;i<256;i++){
    if(i%16)edge(cells[i]-cells[i-1])
    if(i>=16)edge(cells[i]-cells[i-16])
  }
  return edges>=68?key:null
}

const ones=Array.from({length:256},(_,i)=>i.toString(2).split('1').length-1)
export function closest(key,rows){
  let best=.85,ref=null
  for(const {id,pattern} of rows){
    const saved=Buffer.from(pattern,'hex')
    if(saved.length!==key.length)continue
    let total=0,common=0
    for(let i=0;i<key.length;i++){
      common+=ones[key[i]&saved[i]]
      total+=ones[key[i]|saved[i]]
    }
    if(common>best*total){best=common/total;ref=id}
  }
  return ref
}
