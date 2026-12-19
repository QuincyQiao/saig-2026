// COCO class ids, deliberately excluding identity, faces and attributes of people.
const types = {1:'行人',2:'自行车',3:'汽车',4:'摩托车',6:'公交车',8:'货车',27:'双肩包',28:'雨伞',31:'手提包',33:'行李箱'}
export function selectBoxes(scores, coords) {
  const candidates = []
  for (let i=0;i<coords.length/4;i++) {
    let id=0, score=0.44
    for (const k in types) {
      const value = scores[i*90+Number(k)-1]
      if(value>score) { id=Number(k); score=value }
    }
    if (!id) continue
    const [y,x,b,r] = Array.from(coords.subarray(i*4,i*4+4),v=>Math.min(1,Math.max(0,v)))
    if(r>x && b>y) candidates.push({kind:id===1?'person':id<=8?'vehicle':'item',label:types[id],score,x,y,w:r-x,h:b-y})
  }
  return candidates
}
export function mergeTiles(results,tiles) {
  const candidates=results.flatMap((rows,i)=>{
    const [x,y,w,h]=tiles[i]
    return rows.filter(b=>!(x>0&&b.x<.02 || x+w<.999&&b.x+b.w>.98 || y>0&&b.y<.01 || y+h<.999&&b.y+b.h>.99)).map(b=>({
      ...b,x:x+w*b.x,y:y+h*b.y,w:w*b.w,h:h*b.h
    }))
  })
  const keep=[]
  for (const a of candidates.sort((a,b)=>b.score-a.score)) {
    if(keep.some(b=>{
      if(a.kind!==b.kind) return false
      const area = Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)) *
                   Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y))
      return area > .48*(a.w*a.h+b.w*b.h-area)
    })) continue
    keep.push(a)
    if(keep.length>=100) break
  }
  return keep
}
