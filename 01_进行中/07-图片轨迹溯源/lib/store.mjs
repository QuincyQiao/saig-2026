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
    this.sessionsPath = path.join(this.dataDir, 'sessions.json');
    this.outboxPath = path.join(this.dataDir, 'board10-outbox.json');
    fs.mkdirSync(this.uploadsDir, { recursive: true });
    if (!fs.existsSync(this.sessionsPath)) {
      fs.writeFileSync(this.sessionsPath, JSON.stringify({ sessions: [] }, null, 2), 'utf8');
    }
    if (!fs.existsSync(this.outboxPath)) {
      fs.writeFileSync(this.outboxPath, JSON.stringify({ clues: [] }, null, 2), 'utf8');
    }
  }

  _readSessionsFile() {
    try {
      const raw = fs.readFileSync(this.sessionsPath, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed.sessions) ? parsed.sessions : [];
    } catch {
      return [];
    }
  }

  _writeSessionsFile(sessions) {
    const tmp = `${this.sessionsPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ sessions: sessions.slice(0, 60) }, null, 2), 'utf8');
    fs.renameSync(tmp, this.sessionsPath);
  }

  listSessions() {
    return this._readSessionsFile();
  }

  getSession(id) {
    return this._readSessionsFile().find((s) => s.id === id) || null;
  }

  saveSession(session) {
    assertNoRedLineViolation(session);
    const sessions = this._readSessionsFile();
    const idx = sessions.findIndex((s) => s.id === session.id);
    if (idx >= 0) sessions[idx] = session;
    else sessions.unshift(session);
    this._writeSessionsFile(sessions);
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
    fs.writeFileSync(absPath, buf);
    return {
      id,
      absPath,
      relPath: `data/uploads/${filename}`
    };
  }

  listBoard10Outbox() {
    try {
      const raw = fs.readFileSync(this.outboxPath, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed.clues) ? parsed.clues : [];
    } catch {
      return [];
    }
  }

  appendBoard10Clue(packet) {
    assertNoRedLineViolation(packet);
    const clues = this.listBoard10Outbox().filter(v=>v.clueId!==packet.clueId);
    clues.unshift(packet);
    const tmp = `${this.outboxPath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ clues: clues.slice(0, 100) }, null, 2), 'utf8');
    fs.renameSync(tmp, this.outboxPath);
    return packet;
  }
}
