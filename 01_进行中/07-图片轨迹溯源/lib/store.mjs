import { SqlState } from '../sqlite-store.mjs';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// Local Offline Persistence & Red-Line Output Sanitizer
// Stores review sessions, audit logs, and mentor-uploaded local query crops inside data/

const FORBIDDEN_KEYS = new Set([
  'idCard',
  'idNumber',
  'personName',
  'realName',
  'faceId',
  'faceEmbedding',
  'identityMatch',
  'citizenId',
  'gender',
  'ageEstimate'
]);

export function assertNoRedLineViolation(payload) {
  const stack = [payload];
  while (stack.length) {
    const cur = stack.pop();
    if (!cur || typeof cur !== 'object') continue;
    if (Array.isArray(cur)) {
      for (const item of cur) stack.push(item);
    } else {
      for (const [k, v] of Object.entries(cur)) {
        if (FORBIDDEN_KEYS.has(k)) {
          throw new Error(`RED_LINE_VIOLATION: Forbidden identity field "${k}" detected`);
        }
        if (v && typeof v === 'object') stack.push(v);
      }
    }
  }
  return payload;
}

export class LocalStore {
  constructor(rootDir, customDataDir = null) {
    this.rootDir = rootDir;
    this.dataDir = customDataDir || path.join(rootDir, 'data');
    this.uploadsDir = path.join(this.dataDir, 'uploads');
    this.sessions=new SqlState(path.join(this.dataDir,'sessions.json'));
    this.outbox=new SqlState(path.join(this.dataDir,'board10-outbox.json'));
    this.loaded=new WeakMap();
    fs.mkdirSync(this.uploadsDir, { recursive: true });
  }

  listSessions() {
    const {sessions}=this.sessions.read({sessions:[]});
    if (!Array.isArray(sessions)) throw Error('复核记录格式错误');
    for(const row of sessions) this.loaded.set(row,JSON.stringify(row));
    return sessions;
  }

  getSession(id) { return this.listSessions().find(row=>row.id===id)??null; }

  saveSession(session,basis=session) {
    assertNoRedLineViolation(session);
    const before=this.loaded.get(basis);
    this.sessions.update(data=>{
      const at=data.sessions.findIndex(row=>row.id===session.id);
      if (JSON.stringify(data.sessions[at])!==before)
        throw Object.assign(Error('复核记录已更新，请刷新后重试'),{status:409});
      if(at>=0)data.sessions[at]=session;
      else data.sessions.unshift(session);
      data.sessions.length=Math.min(data.sessions.length,60);
    },{sessions:[]});
    this.loaded.set(session,JSON.stringify(session));
    return session;
  }

  saveUploadDataUrl(dataUrl) {
    const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl || '');
    if (!match) {
      throw new Error('仅支持 PNG / JPEG / WebP 本地图片上传');
    }
    const mime = match[1].toLowerCase();
    const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
    const buf = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
    if (buf.length > 12 * 1024 * 1024) {
      throw new Error('图片体积超过 12MB 限制');
    }
    const id = `upload-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const filename = `${id}.${ext}`;
    const absPath = path.join(this.uploadsDir, filename);
    fs.writeFileSync(absPath, buf,{mode:0o600});
    return {
      id,
      absPath,
      relPath: `data/uploads/${filename}`
    };
  }

  listBoard10Outbox() { return this.outbox.read({clues:[]}).clues; }

  appendBoard10Clue(packet) {
    assertNoRedLineViolation(packet);
    this.outbox.update(data=>{
      data.clues=[packet,...data.clues.filter(c=>c.clueId!==packet.clueId)].slice(0,100);
    },{clues:[]});
    return packet;
  }
}
