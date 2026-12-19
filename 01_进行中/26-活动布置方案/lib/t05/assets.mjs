import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';

export const MAX_ASSET = 32 * 1024 ** 2;
const types = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml' };
const validId = id => typeof id === 'string' && /^(?:site-)?[a-f0-9-]{36}\.(?:png|jpeg|webp|svg)$/.test(id);
const fail = (message, status = 400) => { throw Object.assign(Error(message), { status }); };
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

export function decodeAsset(input, mime) {
  let bytes = input;
  if (!Buffer.isBuffer(input)) {
    if (typeof input !== 'string') fail('缺少图片');
    const header = /^data:([^;,]+);base64,/i.exec(input);
    if (header && mime && mime !== header[1]) fail('图片类型不一致', 415);
    mime ||= header?.[1];
    const base64 = input.slice(header?.[0].length || 0);
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || base64.length % 4 === 1) fail('图片编码无效');
    bytes = Buffer.from(base64, 'base64');
  }
  if (bytes.length > MAX_ASSET) fail('图片不能超过 32 MB', 413);
  const head = bytes.toString('hex', 0, 16);
  let ext;
  if (head === '89504e470d0a1a0a0000000d49484452' && bytes.length >= 45 &&
      bytes.readUInt32BE(16) && bytes.readUInt32BE(20) && bytes.subarray(-8).toString('hex') === '49454e44ae426082') ext = 'png';
  else if (head.startsWith('ffd8ff') && bytes.length > 12 && bytes.readUInt16BE(bytes.length - 2) === 0xffd9) ext = 'jpeg';
  else if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.readUInt32LE(4) + 8 === bytes.length &&
      /^WEBPVP8[ LX]$/.test(bytes.toString('ascii', 8, 16)) && bytes.length >= 25) ext = 'webp';
  else if (/^\s*(?:<\?xml[^>]*>\s*)?<svg[\s/>]/i.test(bytes.toString('utf8', 0, 1024))) {
    const svg = bytes.toString();
    if (!/(?:<\/svg>|\/>)\s*$/i.test(svg) ||
        /<!DOCTYPE|<!ENTITY|<\?xml-stylesheet|<(?:[\w-]+:)?(?:script|foreignObject|iframe|object|embed|animate\w*|set|style)\b|\bon\w+\s*=|(?:href|src)\s*=\s*["'](?!#)|url\(\s*(?!#)|@import/i.test(svg))
      fail('请上传不含脚本和外部引用的 SVG', 415);
    ext = 'svg';
  }
  if (!ext || (mime && mime !== 'application/octet-stream' && mime !== types[ext])) fail('请上传类型匹配的 PNG、JPEG、WebP 或 SVG', 415);
  return { bytes, ext, mime: types[ext], size: bytes.length };
}

// 文件只写一次。备份通过同盘硬链接保存原件，JSON 仅带清单，恢复前逐项核验。
function link(src, dest) {
  if (!fs.existsSync(dest)) fs.linkSync(src, dest);
}
export function assetStore(dir, backupDir) {
  const root = path.join(dir, 'blobs');
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  const list = () => fs.readdirSync(root).filter(validId);
  function file(id) {
    if (!validId(id)) fail('没有找到图片', 404);
    return path.join(root, id);
  }
  function read(id) {
    const name = file(id);
    if (!fs.existsSync(name)) fail('没有找到图片', 404);
    return { bytes: fs.readFileSync(name), mime: types[path.extname(id).slice(1)] };
  }
  function save({ bytes, mime, size, ext }, site = false) {
    if (site && ext === 'svg') fail('现场照片请用位图', 415);
    const assetId = (site ? 'site-' : '') + randomUUID() + '.' + ext;
    fs.writeFileSync(file(assetId), bytes, { mode: 0o600, flag: 'wx' });
    return { assetId, mime, size };
  }
  function backup() {
    fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });
    return list().map(id => {
      link(file(id), path.join(backupDir, id));
      return { id, sha256: hash(fs.readFileSync(file(id))) };
    });
  }
  function verify(manifest, check) {
    check(Array.isArray(manifest), '图片清单无效');
    for (const entry of manifest) {
      check(validId(entry?.id), '图片编号无效');
      const src = path.join(backupDir, entry.id);
      check(fs.existsSync(src) && hash(fs.readFileSync(src)) === entry.sha256, '备份图片缺失或已变更，请检查本机备份目录');
    }
  }
  function restore(manifest) {
    const keep = new Set(manifest.map(e => e.id));
    for (const id of list()) if (!keep.has(id)) fs.unlinkSync(file(id));
    for (const id of keep) link(path.join(backupDir, id), file(id));
  }
  function duplicate(target) {
    for (const id of list()) if (!id.startsWith('site-')) link(file(id), target.file(id));
  }
  return { file, read, save, backup, verify, restore, duplicate,
    remove(id) { if (validId(id) && id.startsWith('site-')) fs.rmSync(file(id), { force: true }); } };
}
