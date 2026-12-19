import { AIGC_LABEL, ALLOWED_SOURCE_TYPES, HERITAGE_PRESETS } from './presets.mjs';
import fs from 'node:fs';
import path from 'node:path';

export class ProjectStore {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.projectsFile = path.join(dataDir, 'projects.json');
    this.assetsFile = path.join(dataDir, 'assets.json');
    this.ensureDir();
  }

  ensureDir() {
    fs.mkdirSync(this.dataDir, { recursive: true });
    if (!fs.existsSync(this.projectsFile)) {
      this._writeJson(this.projectsFile, { projects: [] });
    }
    if (!fs.existsSync(this.assetsFile)) {
      this._writeJson(this.assetsFile, {assets:[]});
    }
  }

  _readJson(filePath) {
    // Never treat an unreadable ledger as an empty history.
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  }

  _writeJson(filePath, data) {
    const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, filePath);
  }

  listProjects() {
    const data = this._readJson(this.projectsFile);
    return data.projects || [];
  }

  getProject(id) {
    return this.listProjects().find((p) => p.id === id) || null;
  }

  saveProject(project) {
    const data = this._readJson(this.projectsFile);
    const list = data.projects || [];
    const idx = list.findIndex((p) => p.id === project.id);
    if (idx >= 0) {
      list[idx] = project;
    } else {
      list.unshift(project);
    }
    data.projects = list;
    this._writeJson(this.projectsFile, data);
    return project;
  }

  listAssets() {
    const data = this._readJson(this.assetsFile);
    const builtins=Object.values(HERITAGE_PRESETS).map((p,i)=>({
      id:'AST-BUILTIN-0'+(i+1),title:p.name,sourceType:'original_procedural_vector',
      sourceLabel:ALLOWED_SOURCE_TYPES.original_procedural_vector,proof:p.historicalSource,
      aiLabel:AIGC_LABEL,createdAt:'2026-12-18T00:00:00.000Z'
    }));
    return [...data.assets.filter(a=>!a.id.startsWith('AST-BUILTIN-')),...builtins];
  }

  addAsset(asset) {
    const data = this._readJson(this.assetsFile);
    const list = data.assets || [];
    list.unshift(asset);
    data.assets = list.slice(0, 100);
    this._writeJson(this.assetsFile, data);
    return asset;
  }
}
