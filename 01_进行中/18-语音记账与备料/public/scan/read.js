// 独立线程只接收一次缩放过的图片，只读取同目录的识别程序与字库，识别完成即销毁。
self.onmessage=async ({data})=>{
  try {
    importScripts('./core.js')
    const load=async file=>{
      const res=await fetch(file,{credentials:'omit',referrerPolicy:'no-referrer'})
      if(!res.ok)throw Error()
      return res
    }
    const [wasm,lang]=await Promise.all([load('./core.wasm'),load('./chi-sim.txt')])
    const core=await TesseractCore({wasmBinary:new Uint8Array(await wasm.arrayBuffer()),print(){},printErr(){}})
    const fs=core.FS
    fs.writeFile('chi_sim.traineddata',Uint8Array.from(atob(await lang.text()),c=>c.charCodeAt(0)))
    const api=new core.TessBaseAPI()
    if(api.Init(null,'chi_sim',1,undefined)!==0)throw Error()
    fs.writeFile('/input',new Uint8Array(data))
    api.SetVariable('tessedit_pageseg_mode','6')
    api.SetVariable('user_defined_dpi','250')
    if(api.SetImageFile(1,0)===1)throw Error()
    api.Recognize(null)
    const text=api.GetUTF8Text()
    api.End()
    fs.unlink('/input')
    self.postMessage({text})
  }catch{
    self.postMessage({error:true})
  }
  self.close()
}
