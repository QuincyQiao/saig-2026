// Insert an uncompressed iTXt provenance chunk after PNG's fixed-size IHDR.
export async function markedPNG(blob,label){
 const data=new TextEncoder().encode('AIGC\0\0\0\0\0'+label)
 const chunk=new Uint8Array(data.length+12), view=new DataView(chunk.buffer)
 view.setUint32(0,data.length)
 chunk.set([105,84,88,116],4)
 chunk.set(data,8)
 let crc=0xffffffff
 for(const byte of chunk.subarray(4,-4)){
  crc^=byte
  for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)
 }
 view.setUint32(8+data.length,crc^0xffffffff)
 return new Blob([blob.slice(0,33),chunk,blob.slice(33)],{type:'image/png'})
}
