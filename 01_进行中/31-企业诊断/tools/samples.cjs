// 由引擎重新生成 3 份样例报告（HTML / Markdown / JSON），出具日期固定为 data.SAMPLE_DATE
const E=require('../assets/engine'), R=require('../assets/report'), fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(__dirname,'../samples');
fs.mkdirSync(dir,{recursive:true});
function build(s){return E.diagnose(s.answers,{sample:true,date:E.data.SAMPLE_DATE})}
function main(){
for(const s of E.data.SAMPLES){
  const r=build(s),base=s.file.replace(/\.html$/,'');
  fs.writeFileSync(path.join(dir,s.file),R.renderDocument(r));
  fs.writeFileSync(path.join(dir,base+'.md'),R.toMarkdown(r));
  fs.writeFileSync(path.join(dir,base+'.json'),R.toJSON(r));
  console.log(s.file,r.meta.id,E.wanRange(r.totals.totalLo,r.totals.totalHi),R.selfCheck(r).passed?'红线自检通过':'红线自检未通过');
}
}
if(require.main===module)main();
module.exports={build};
