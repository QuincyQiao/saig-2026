import {toCsv} from './enterprise-kit.mjs'
import {check, localDate, startMs, endMs, robots} from '../scheduling.mjs'
import {hourlyCents, centsFor} from '../public/billing.mjs'

const yuan = cents => (cents / 100).toFixed(2)
const hours = ms => (ms / 3600000).toFixed(4)

function payroll(db, slots, month, now, subsidy, employeeId) {
  check(Number.isSafeInteger(subsidy) && subsidy >= 0, '每班补贴须为非负整数分')
  const settled = new Map(db.sessions.filter(t => t.shiftId && t.endedAt).map(t => [t.shiftId, t]))
  const rows = db.employees.filter(e => employeeId == null || e.id === employeeId).map(e => {
    const mine = slots.filter(s => s.employeeId === e.id)
    let plannedMs = 0, actualMs = 0, actualCents = 0, pendingCents = 0, completed = 0, pending = 0
    for (const s of mine) {
      const ms = (s.end - s.start) * 60000
      plannedMs += ms
      const t = settled.get(s.id)
      // 已签退沿用逐笔结算的分值。未结束班次按计划预估，过期未签到不计薪。
      if (t) {
        completed++
        actualMs += t.effectiveMs
        actualCents += t.amountCents
      } else if (endMs(s) > now) {
        pending++
        pendingCents += centsFor(ms)
      }
    }
    const allowance = (completed + pending) * subsidy
    const total = actualCents + pendingCents + allowance
    check(Number.isSafeInteger(total), '薪资金额超出可精确计算的范围')
    return [month, e.id, e.name.trimStart(), mine.length, hours(plannedMs), completed, actualMs,
      hours(actualMs), yuan(hourlyCents), yuan(actualCents), pending, yuan(pendingCents),
      yuan(allowance), yuan(total)]
  })
  return toCsv(['月份','员工编号','虚拟演示员工','排班班次','排班工时（小时）','已结算班次','有效毫秒',
    '有效工时（小时）','时薪（元）','已结算工资（元）','未结束班次','未结束班次预估工资（元）',
    '预估补贴（元）','预估应发薪资（元）'], rows)
}

const utc = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
const escapeText = s => s.replace(/([\\,;])/g, '\\$1').replace(/\r\n|\r|\n/g, '\\n')
function fold(line) {
  let out = '', length = 0
  for (const char of line) {
    const bytes = Buffer.byteLength(char)
    if (length + bytes > 75) {
      out += '\r\n '
      length = 1
    }
    out += char
    length += bytes
  }
  return out
}

function calendar(db, slots, now) {
  const names = new Map(db.employees.map(e => [e.id, e.name]))
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SAIG//Cafe 34//ZH','CALSCALE:GREGORIAN']
  for (const s of slots.sort((a,b) => startMs(a) - startMs(b))) {
    lines.push('BEGIN:VEVENT', 'UID:cafe34-' + s.day + '-' + s.id + '@saig.local',
      'DTSTAMP:' + utc(now), 'DTSTART:' + utc(startMs(s)), 'DTEND:' + utc(endMs(s)),
      'SUMMARY:' + escapeText(names.get(s.employeeId) + ' · ' + robots[s.robot]), 'END:VEVENT')
  }
  return [...lines, 'END:VCALENDAR', ''].map(fold).join('\r\n')
}

export function exportMonth(db, now, params, isPayroll, partnerId, subsidy) {
  const month = params.get('month') ?? localDate(now).slice(0,7)
  check(/^\d{4}-(0[1-9]|1[0-2])$/.test(month), '月份须为 YYYY-MM')
  const employeeId = params.has('employeeId') ? Number(params.get('employeeId')) : partnerId
  if (employeeId != null) {
    check(db.employees.some(e => e.id === employeeId), '员工编号无效')
    check(partnerId == null || partnerId === employeeId, '仅可导出本人日历', 403)
  }
  // 只读取已排入班表的班次，避免为了导出而自动生成未排班的周。
  const slots = Object.values(db.weeks).flat().filter(s => s.employeeId && s.day.startsWith(month + '-')
    && (employeeId == null || s.employeeId === employeeId))
  return isPayroll ? payroll(db, slots, month, now, subsidy, employeeId) : calendar(db, slots, now)
}
