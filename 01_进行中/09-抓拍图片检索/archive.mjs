import {crc32} from 'node:zlib'
// ZIP "store" method. PNG is already compressed.
export function zip(files){
  const entries=[],directory=[]
  let offset=0
  for(const [name,bytes] of files){
    const n=Buffer.from(name),local=Buffer.alloc(30),central=Buffer.alloc(46)
    local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4)
    local.writeUInt16LE(0x800,6);local.writeUInt16LE(33,12)
    local.writeUInt32LE(crc32(bytes),14)
    local.writeUInt32LE(bytes.length,18); local.writeUInt32LE(bytes.length,22)
    local.writeUInt16LE(n.length,26)
    central.writeUInt32LE(0x02014b50);central.writeUInt16LE(20,4)
    local.copy(central,6,4);central.writeUInt32LE(offset,42)
    entries.push(local,n,bytes);directory.push(central,n)
    offset+=local.length+n.length+bytes.length
  }
  const end=Buffer.alloc(22),dir=Buffer.concat(directory)
  end.writeUInt32LE(0x06054b50)
  end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10)
  end.writeUInt32LE(dir.length,12);end.writeUInt32LE(offset,16)
  return Buffer.concat([...entries,dir,end])
}
