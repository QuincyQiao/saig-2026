// 诊断草稿和打印报告共用同一份经营测算。金额单位元，工时单位小时。
// 只接受主动填写的参数。成本、复核用时、覆盖率都没有隐含默认值。
;(function(root){
  'use strict'
  const fields=[
    {key:'process',label:'业务环节',maxLength:36,placeholder:'如 询价单复核'},
    {key:'period',label:'基准月份',type:'month'},
    {key:'source',label:'取数依据与假设来源',maxLength:160,placeholder:'如 工单月报、抽样计时记录、试点报价单及日期'},
    {key:'volume',label:'每月业务量',unit:'件',max:1e8,whole:true},
    {key:'before',label:'原处理时间',unit:'分钟 / 件',max:43200},
    {key:'rate',label:'综合人工成本',unit:'元 / 小时',max:1e5},
    {key:'coverage',label:'试点覆盖比例',unit:'%',max:100},
    {key:'after',label:'试点后人工用时（含复核）',unit:'分钟 / 件',max:43200},
    {key:'usable',label:'可转用工时比例',unit:'%',max:100},
    {key:'initial',label:'一次性试点投入',unit:'元',max:1e10},
    {key:'monthly',label:'每月运行费用',unit:'元',max:1e9}
  ]
  const demoInputs=[
    ['询价单复核','2026-10','虚构样例 · 询价登记表、销售组计时样本与试点费用假设',820,22,86,65,7,70,46000,880],
    ['门店差评分类','2026-10','虚构样例 · 门店评价台账、督导抽样计时与工具费用假设',1950,6.5,54,72,2.5,60,18000,380],
    ['报修工单分派','2026-10','虚构样例 · 物业工单月报、派工抽查与运行费用假设',3680,5,47,80,1.5,75,29500,680]
  ]
  const example=i=>Object.fromEntries(fields.map(({key},j)=>[key,demoInputs[i][j]]))
  const bounded=(n,max)=>Number.isFinite(n)&&n>=0&&n<=max
  const format=(n,places=2)=>n==null?'待核算':Number(n).toLocaleString('zh-CN',{maximumFractionDigits:places})
  const round=n=>Math.round((n+Number.EPSILON)*100)/100
  function calculate(input={},sample=false){
    if(!input||typeof input!=='object'||Array.isArray(input))throw Error('经营指标格式不正确')
    const values={}, missing=[]
    for(const f of fields){
      const raw=input[f.key]
      if(raw==null||typeof raw==='string'&&!raw.trim()){missing.push(f.label);continue}
      const value=String(raw).trim()
      if(f.unit){
        if(!['number','string'].includes(typeof raw)||!/^\d+(?:\.\d{1,2})?$/.test(value)||!bounded(Number(value),f.max)||f.whole&&!Number.isSafeInteger(Number(value)))
          throw Error(f.label+'应为 0 到 '+format(f.max)+(f.whole?' 的整数':'，最多两位小数'))
        values[f.key]=Number(value)
      }else if(f.type==='month'){
        if(!/^(19|20)\d{2}-(0[1-9]|1[0-2])$/.test(value))throw Error('请选择有效基准月份')
        values.period=value
      }else{
        if(typeof raw!=='string'||value.length>f.maxLength||/[\x00-\x1f]/.test(value))throw Error('请检查'+f.label+'的长度与格式')
        values[f.key]=value
      }
    }
    const out={values,sample:!!sample,missing,complete:!missing.length,formulaVersion:1}
    if(missing.length)return out
    const {volume,before,after,rate,coverage,usable,initial,monthly}=values
    const hours=volume*coverage/100*(before-after)/60
    // 额外增加的人工必须全额计入，只有正向可转用工时才折算。
    const useful=hours*(hours>0?usable/100:1)
    const value=useful*rate*12, cost=initial+monthly*12
    if(![value,cost].every(n=>Number.isSafeInteger(Math.round(n*100))))throw Error('测算金额超出范围，请按单个业务环节填报')
    const annualValue=round(value),annualCost=round(cost)
    const balance=round(annualValue-annualCost)
    return {...out,hours:round(hours),usableHours:round(useful),annualValue,annualCost,balance,
      roi:annualCost>0?round(balance/annualCost*100):null,
      breakEven:rate&&usable&&coverage&&before>after&&annualCost>0?Math.ceil(annualCost*60/(12*rate*(usable/100)*(coverage/100)*(before-after))):null}
  }
  function lines(m){
    if(!m?.complete)return ['缺少'+(m?.missing?.join('、')||'经营数据与来源')+'，暂不计算投资回报。']
    const a=m.values
    return [
      a.period+' · '+a.process+' · '+a.source,
      '每月工时差 = '+format(a.volume)+' 件 × '+a.coverage+'% × ('+a.before+' − '+a.after+') 分钟 ÷ 60 = '+format(m.hours)+' 小时',
      '年化工时价值 = 每月工时差 × '+(m.hours<0?'100%（新增工时全额计入）':a.usable+'%')+' × '+format(a.rate)+' 元/小时 × 12 = '+format(m.annualValue)+' 元',
      '首年试点投入 = '+format(a.initial)+' 元 + '+format(a.monthly)+' 元 × 12 = '+format(m.annualCost)+' 元',
      '首年差额 = '+format(m.annualValue)+' − '+format(m.annualCost)+' = '+format(m.balance)+' 元',
      m.roi==null?'分母为零，投资回报率不适用。':'情景投资回报率 = 首年差额 ÷ 首年试点投入 × 100% = '+format(m.roi)+'%',
      m.breakEven!=null?'同一组假设下，月业务量达到 '+format(m.breakEven,0)+' 件时，年化工时价值方可覆盖首年试点投入。':'当前假设无法给出有意义的盈亏平衡业务量。',
      '按连续运行十二个月折算，按未舍入工时计算。工时价值未必形成现金流，测算仅用于比较试点假设，不承诺收益。'
    ]
  }
  const api={fields,example,calculate,format,lines}
  if(typeof module==='object'&&module.exports)module.exports=api
  else root.ZxMetrics=api
})(typeof window!=='undefined'?window:globalThis)
