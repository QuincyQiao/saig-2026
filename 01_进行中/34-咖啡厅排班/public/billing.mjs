// 演示费率。全程以分为单位，整笔签退时舍入一次。
export const hourlyCents = 6000
export const centsFor = ms => Math.round(ms * hourlyCents / 3600000)
export const money = cents => '¥' + (cents / 100).toFixed(2)
export const clockText = ms => [Math.floor(ms/3600000), Math.floor(ms/60000)%60, Math.floor(ms/1000)%60]
  .map(n=>String(n).padStart(2,'0')).join(':')
