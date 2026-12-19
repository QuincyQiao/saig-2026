import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

// 在目标目录独占创建，文件内容同步落盘后再原子替换。调用方在成功返回后发布新状态。
export function writeState(file, value) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = file + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(tmp, JSON.stringify(value), { flag: 'wx', mode: 0o600, flush: true });
    fs.renameSync(tmp, file);
  } catch (error) {
    fs.rmSync(tmp, { force: true });
    throw error;
  }
}
