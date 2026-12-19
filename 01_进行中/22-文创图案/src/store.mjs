import { SqlState } from '../sqlite-store.mjs';
import { AIGC_LABEL, ALLOWED_SOURCE_TYPES, HERITAGE_PRESETS } from './presets.mjs';
import path from 'node:path';

export class ProjectStore {
  constructor(dataDir) {
    this.projects = new SqlState(path.join(dataDir,'projects.json'));
    this.assets = new SqlState(path.join(dataDir,'assets.json'));
    for (const [table,key] of [[this.projects,'projects'],[this.assets,'assets']]) {
      const saved=table.read({[key]:[]});
      if (!Array.isArray(saved[key])) throw new Error('文创项目台账无法读取');
    }
    this.seen = new WeakMap();
  }

  listProjects() {
    const data = this.projects.read({projects:[]});
    for(const p of data.projects)this.seen.set(p, this.projects.revision);
    return data.projects;
  }

  getProject(id) {
    return this.listProjects().find((p) => p.id === id) || null;
  }

  saveProject(project) {
    const data = this.projects.read({projects:[]});
    const list = data.projects || [];
    const idx = list.findIndex((p) => p.id === project.id);
    if (idx >= 0) {
      list[idx] = project;
    } else {
      list.unshift(project);
    }
    data.projects = list;
    this.projects.write(data,this.seen.get(project));
    this.seen.set(project,this.projects.revision);
    return project;
  }

  listAssets() {
    const data = this.assets.read({assets:[]});
    const builtins=Object.values(HERITAGE_PRESETS).map((p,i)=>({
      id:'AST-BUILTIN-0'+(i+1),title:p.name,sourceType:'original_procedural_vector',
      sourceLabel:ALLOWED_SOURCE_TYPES.original_procedural_vector,proof:p.historicalSource,
      aiLabel:AIGC_LABEL,createdAt:'2026-12-18T00:00:00.000Z'
    }));
    return [...data.assets.filter(a=>!a.id.startsWith('AST-BUILTIN-')),...builtins];
  }

  addAsset(asset) {
    const data = this.assets.read({assets:[]});
    const list = data.assets || [];
    list.unshift(asset);
    data.assets = list.slice(0, 100);
    this.assets.write(data);
    return asset;
  }
}
