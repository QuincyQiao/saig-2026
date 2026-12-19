// 极简 JSON 落盘（原子写入），用于工作台项目、报价核对、施工打卡与印刷记录
import fs from 'node:fs';
import path from 'node:path';

export class JsonFile {
  constructor(dir, name, fallback) {
    this.file = path.join(dir, name);
    this.fallback = fallback;
    fs.mkdirSync(dir, { recursive: true });
  }
  read() {
    try { return JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return structuredClone(this.fallback);
    }
  }
  write(data) {
    const tmp = `${this.file}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
    fs.renameSync(tmp, this.file);
    return data;
  }
}
