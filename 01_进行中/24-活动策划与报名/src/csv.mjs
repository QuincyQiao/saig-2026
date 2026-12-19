/**
 * 极简 CSV 读写（RFC 4180 子集）：支持 BOM、引号包裹、转义双引号、字段内换行，
 * 以 `#` 开头的整行视为用途声明注释（导出时写入、导入时解析活动 ID）。
 */

export function csvCell(value) {
  const s = value === null || value === undefined ? '' : String(value);
  // 防 CSV 公式注入：以 = + - @ 开头的单元格前置单引号
  const safe = /^(?:[\t\r\n]|[\s\uFEFF]*[=+\-@])/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(rows) {
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}

export function parseCsv(text) {
  const src = String(text || '').replace(/^﻿/, '');
  const comments = [];
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  let atLineStart = true;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (atLineStart && !inQuotes && ch === '#') {
      const end = src.indexOf('\n', i);
      const line = (end === -1 ? src.slice(i) : src.slice(i, end)).replace(/\r$/, '');
      comments.push(line);
      i = end === -1 ? src.length : end;
      continue;
    }
    atLineStart = false;
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
      atLineStart = true;
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    if (row.some((c) => c.trim() !== '')) rows.push(row);
  }
  return { comments, rows };
}

/**
 * 从导出时写入的用途声明注释里提取活动 ID：「…」(act-xxx) 或 activityId=act-xxx
 */
export function extractDeclaredActivityId(comments = []) {
  for (const line of comments) {
    const m = line.match(/activityId=([A-Za-z0-9_-]+)/) || line.match(/\((act-[A-Za-z0-9_-]+)\)/);
    if (m) return m[1];
  }
  return null;
}

/**
 * 解析签到列：返回 'ontime' | 'late' | null（null = 未签到 / 留空）
 */
export function parseCheckInCell(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (!v) return null;
  if (/迟到|补录|late/.test(v)) return 'late';
  if (/待签|未签|未到|缺席|请假|^否$|^no$|^n$|^0$|^false$|^×$|^x$/.test(v)) return null;
  if (/签到|准点|到场|ontime|^是$|^yes$|^y$|^1$|^true$|^✓$|^√$/.test(v)) return 'ontime';
  return undefined; // 无法识别
}
