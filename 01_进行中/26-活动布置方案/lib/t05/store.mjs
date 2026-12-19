import path from 'node:path';
import { SqlState } from '../../sqlite-store.mjs';

// 所有项目共用数据库，保留旧文件名作分区键，首次打开时导入原记录。
export class ProjectData extends SqlState {
  constructor(dir, name, fallback, root=dir) {
    super(path.join(dir,name),root);
    this.fallback = fallback;
  }
  read() { return super.read(structuredClone(this.fallback)); }
}
