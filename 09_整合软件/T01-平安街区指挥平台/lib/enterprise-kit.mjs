// Node.js 22+, ESM. Each app owns one kit and one private data directory.
import { createHash, createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import dns from 'node:dns';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { BlockList, isIP } from 'node:net';
import os from 'node:os';
import path from 'node:path';

export function parseCsv(text) {
  if (typeof text !== 'string') throw new TypeError('CSV 必须是字符串');
  text = text.replace(/^\uFEFF/, '');
  const headers = [], rows = [];
  let record = [], value = '', quoted = false, closed = false;
  const finishField = () => {
    record.push(value);
    value = '';
    closed = false;
  };
  const finishRecord = () => {
    finishField();
    if (!headers.length) {
      if (new Set(record).size !== record.length) throw new SyntaxError('CSV 表头重复');
      for (const field of record) headers.push(field);
    } else {
      if (record.length !== headers.length) throw new SyntaxError('CSV 列数不一致');
      rows.push(Object.fromEntries(headers.map((key, i) => [key, record[i]])));
    }
    record = [];
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') value += c;
      else if (text[i + 1] === '"') { value += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === ',') {
      finishField();
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[++i] !== '\n') throw new SyntaxError('CSV 行尾必须是 CRLF 或 LF');
      finishRecord();
    } else if (closed) {
      throw new SyntaxError('CSV 闭引号后有多余字符');
    } else if (c === '"') {
      if (value) throw new SyntaxError('CSV 非引号字段含引号');
      quoted = true;
    } else {
      value += c;
    }
  }
  if (quoted) throw new SyntaxError('CSV 引号未闭合');
  if (closed || value || record.length) finishRecord();
  return { headers, rows };
}

export function toCsv(headers, rows) {
  function cell(input) {
    let s = String(input ?? '');
    if (/^[=+@\t\r\n-]/.test(s)) s = "'" + s;
    return !s || /[",\r\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
  }
  const lines = [headers.map(cell).join(',')];
  for (const row of rows) {
    lines.push(headers.map((key, i) => cell(Array.isArray(row) ? row[i] :
      Object.hasOwn(row, key) ? row[key] : '')).join(','));
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

class RequestError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function check(condition, message, status = 422) {
  if (!condition) throw new RequestError(status, message);
}
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const now = () => new Date().toISOString();
const sha = value => createHash('sha256').update(value).digest('hex');
const opaque = bytes => randomBytes(bytes).toString('hex');
function equal(a, b) {
  if (!a || !b || typeof a !== 'string' || typeof b !== 'string') return false;
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
function stringField(value, max = 256) {
  check(typeof value === 'string' && value.length <= max, '字段类型或长度有误');
  return value.trim();
}
function flag(value) {
  check(typeof value === 'boolean', '请提供布尔值');
  return value;
}

function atomicWrite(file, content) {
  const tmp = file + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(tmp, content, { mode: 0o600, flag: 'wx', flush: true });
    fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}
function load(file, fallback) {
  try { return fs.readFileSync(file, 'utf8'); }
  catch (err) { if (err.code === 'ENOENT') return fallback; throw err; }
}
function storage(dataDir, id) {
  const source = path.resolve(dataDir);
  let dir = source;
  function prepare() {
    const backup = path.join(dir, 'backups');
    for (const folder of [dir, backup]) {
      fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
      if (!(fs.statSync(folder).mode & 0o222)) {
        throw Object.assign(new Error('目录为只读'), { code: 'EROFS' });
      }
      fs.accessSync(folder, fs.constants.W_OK);
    }
  }
  try { prepare(); }
  catch (err) {
    if (!['EACCES', 'EPERM', 'EROFS'].includes(err.code)) throw err;
    dir = path.join(os.tmpdir(), 'saig-ent-' + sha(source + ':' + id).slice(0, 24));
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const stat = fs.lstatSync(dir);
    if (!stat.isDirectory() || (process.getuid && stat.uid !== process.getuid())) throw err;
    prepare();
    // Never silently unlock an existing read-only installation.
    for (const name of ['enterprise.json', '.session-secret', 'webhook-log.json']) {
      const target = path.join(dir, name);
      const old = load(path.join(source, name), null);
      if (old !== null && !fs.existsSync(target)) atomicWrite(target, old);
    }
  }
  return name => path.join(dir, name);
}

const imageKey = /logo|image|photo|picture|avatar|thumbnail|img|screenshot|qr.?code|paymentqr|(?:pic|icon|cover)(?:[_-]?(?:url|data|path|base64|file|src)|$)|海报图|图片|照片|头像|二维码/i;
const imageData = /data\s*:\s*image\s*\//i;
function forbidImages(obj) {
  if (typeof obj === 'string') check(!imageData.test(obj), '仅支持合成样例，禁止图片数据');
  else if (obj && typeof obj === 'object') {
    for (const [key, value] of Object.entries(obj)) {
      check(!imageKey.test(key) && !imageData.test(key), '仅支持合成样例，禁止图片字段');
      forbidImages(value);
    }
  }
}

function reply(res, status, body, headers = {}) {
  const data = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers,
  });
  res.end(data);
}
function failure(res, status, message) {
  reply(res, status, { ok: false, error: message });
}
async function readInput(req, helpers, limit) {
  try {
    const reader = helpers?.readJson ?? helpers?.readBody;
    let body = req.body;
    if (body === undefined && reader) body = await reader(req);
    if (body === undefined && req[Symbol.asyncIterator]) {
      const chunks = [];
      let size = 0;
      for await (const part of req) {
        const bytes = Buffer.from(part);
        size += bytes.length;
        check(size <= limit, '请求体过大', 413);
        chunks.push(bytes);
      }
      body = Buffer.concat(chunks).toString('utf8');
    }
    if (typeof body === 'string' || Buffer.isBuffer(body)) body = JSON.parse(String(body) || '{}');
    if (body === undefined) body = {};
    check(isObject(body), '请求体必须是 JSON 对象', 400);
    return body;
  } catch (err) {
    if (err instanceof RequestError) throw err;
    throw new RequestError(err.status === 413 ? 413 : 400, '请求体无效');
  }
}

// Check IP literals before connecting. DNS answers are checked inside the socket
// lookup itself, so no second resolution or redirect can change the destination.
const restricted = new BlockList();
for (const cidr of [
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8',
  '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24',
  '192.88.99.0/24', '192.168.0.0/16', '198.18.0.0/15', '198.51.100.0/24',
  '203.0.113.0/24', '224.0.0.0/3', '::/96', '64:ff9b::/96', '64:ff9b:1::/48',
  '100::/64', '2001::/32', '2001:db8::/32', '2002::/16', 'fc00::/7',
  'fe80::/10', 'fec0::/10', 'ff00::/8',
]) {
  const [address, prefix] = cidr.split('/');
  restricted.addSubnet(address, Number(prefix), 'ipv' + isIP(address));
}
function localAddress(host) {
  return isIP(host) ? restricted.check(host, 'ipv' + isIP(host)) :
    /(^|\.)(localhost|local|internal|home|lan)$/.test(host) || !host.includes('.');
}
function endpoint(raw, allowLan, ai = false) {
  let url;
  try { url = new URL(stringField(raw, 4096)); }
  catch { throw new RequestError(422, 'URL 无效'); }
  check(['http:', 'https:'].includes(url.protocol) && !url.username && !url.password &&
    !url.hash && (!ai || !url.search), '请提供无身份凭据的 HTTP(S) 地址');
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  check(allowLan || !localAddress(host), '禁止访问本机或内网地址');
  return url;
}
function publicLookup(host, options, done) {
  dns.lookup(host, { all: true, verbatim: true }, (err, answers) => {
    if (err) return done(err);
    if (!answers.length || answers.some(a => localAddress(a.address))) {
      return done(new RequestError(422, '域名解析至受限地址'));
    }
    if (options.all) done(null, answers);
    else done(null, answers[0].address, answers[0].family);
  });
}
function postJson(url, body, allowLan, timeout, key) {
  const data = JSON.stringify(body);
  const client = url.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const request = client.request(url, {
      method: 'POST', agent: false, lookup: allowLan ? undefined : publicLookup,
      signal: AbortSignal.timeout(timeout),
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data),
        ...(key ? { Authorization: 'Bearer ' + key } : {}) },
    }, response => {
      let output = '';
      response.setEncoding('utf8');
      response.on('data', chunk => {
        output += chunk;
        if (output.length > 2 ** 20) response.destroy(new Error('响应过大'));
      });
      response.on('error', reject);
      response.on('end', () => {
        let json;
        try { json = JSON.parse(output); } catch { /* Custom hooks may return plain text. */ }
        resolve({ status: response.statusCode, json });
      });
    });
    request.on('error', reject);
    request.end(data);
  });
}

const channels = ['wecom', 'wechat', 'qywx', 'dingtalk', 'ding', 'feishu', 'lark', 'custom'];
function hookMessage(channel, event, { title, summary, severity = 'info', payload = {} }) {
  const text = [title, summary].filter(Boolean).join('\n');
  switch (channel) {
    case 'wecom': case 'wechat': case 'qywx':
      return { msgtype: 'markdown', markdown: { content: '**' + title + '**\n' + summary } };
    case 'ding': case 'dingtalk':
      return { msgtype: 'markdown', markdown: { title, text } };
    case 'feishu': case 'lark':
      return { msg_type: 'text', content: { text } };
    default:
      return { event, title, summary, severity, payload };
  }
}

const deployNames = {
  dockerfile: 'Dockerfile', compose: 'docker-compose.yml', env: '.env.example',
  sh: 'start-enterprise.sh', doc: 'README_ENTERPRISE.md',
};
function deployFiles(appId, brandName, port) {
  const clean = text => String(text).replace(/\/+(?:Users|Volumes)\/\S*|s[k]-\S*/gi, '[已隐藏]')
    .replace(/[\x00-\x1f\x7f]/g, ' ').replace(/[<>]/g, '');
  const label = clean(brandName) + ' (' + clean(appId) + ')';
  const name = appId.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 48);
  const banner = '# ' + label + ' · ' + port + '\n';
  return {
    Dockerfile: `# syntax=docker/dockerfile:1
${banner}FROM node:22-alpine
WORKDIR /app
# Only copy application code and static resources into the image.
RUN --mount=type=bind,source=.,target=/source,ro \\
    cd /source && test -f server.mjs && cp ./*.mjs /app/ && \\
    for item in lib public src assets samples package.json; do \\
      if [ -e "$item" ]; then cp -R "$item" /app/; fi; \\
    done && mkdir /app/data && chown node:node /app/data
ENV NODE_ENV=production HOST=0.0.0.0 PORT=${port} DATA_DIR=/app/data ENTERPRISE_LOCK=1
USER node
EXPOSE ${port}
CMD ["node", "server.mjs"]
`,
    'docker-compose.yml': banner + `name: saig-${name}
services:
  app:
    build: .
    env_file: .env
    environment:
      ENTERPRISE_LOCK: "1"
      ENTERPRISE_ADMIN_PIN: "\${ENTERPRISE_ADMIN_PIN:?Set ENTERPRISE_ADMIN_PIN in .env}"
      HOST: "0.0.0.0"
      PORT: "${port}"
      DATA_DIR: /app/data
    ports:
      - "127.0.0.1:${port}:${port}"
    volumes:
      - enterprise-data:/app/data
    restart: unless-stopped
volumes:
  enterprise-data: {}
`,
    '.env.example': banner + `PORT=${port}
HOST=127.0.0.1
DATA_DIR=./data
ENTERPRISE_LOCK=1
# 必填，使用独立的 4 至 16 位数字 PIN。
ENTERPRISE_ADMIN_PIN=
ENTERPRISE_API_TOKEN=
SAIG_AI_OFFLINE=1
ENTERPRISE_AI_BASE_URL=
ENTERPRISE_AI_MODEL=
ENTERPRISE_AI_API_KEY=REPLACE_WITH_YOUR_API_KEY
ENTERPRISE_ALLOW_LAN_AI=0
ENTERPRISE_ALLOW_LAN_WEBHOOK=0
`,
    'start-enterprise.sh': '#!/bin/sh\n' + banner + `set -eu
cd "$(dirname "$0")"
umask 077
test -f server.mjs || { echo "请将脚本放在应用 server.mjs 旁" >&2; exit 1; }
test -f .env || { echo "请复制 .env.example 为 .env 并设置管理员 PIN" >&2; exit 1; }
export ENTERPRISE_LOCK=1
node --env-file=.env -e '
  if (Number(process.versions.node.split(".")[0]) < 22 || !/^[0-9]{4,16}$/.test(process.env.ENTERPRISE_ADMIN_PIN || "")) {
    console.error("需要 Node.js 22 以上版本及 4 至 16 位数字管理员 PIN")
    process.exit(1)
  }'
exec node --env-file=.env server.mjs
`,
    'README_ENTERPRISE.md': banner + `
将部署文件与已接入企业底座的 server.mjs 放在同一目录。服务应读取 HOST、PORT 和 DATA_DIR。
使用独立数据目录，单实例运行。构建目录只放应用代码与公开资源，排除凭据、日志和业务数据。

1. 复制 .env.example 为 .env，设置 ENTERPRISE_ADMIN_PIN，执行 chmod 600 .env。
2. 本机使用 Node.js 22 或更高版本执行 sh start-enterprise.sh。容器部署执行 docker compose up -d --build。
3. 在本机访问 http://127.0.0.1:${port}/api/health 验证服务。对外提供服务时使用 HTTPS 反向代理。
4. 首次使用 admin 和已设置的 PIN 登录。正式营业前导出备份，并单独妥善保管账号与密钥。
5. 默认离线运行。如需启用模型，请填写地址、模型及密钥后设置 SAIG_AI_OFFLINE=0。
`,
  };
}

const defaults = {
  brandName: '', subtitle: '', address: '', contactPhone: '', businessHours: '',
  accentColor: '#2563eb', onboardingCompleted: false,
};
const aiDefaults = { enabled: false, provider: 'openai', baseUrl: '', model: '', apiKey: '' };
const images = ['logoDataUrl', 'paymentQrDataUrl'];
const pinValid = pin => typeof pin === 'string' && /^\d{4,16}$/.test(pin);
function credential(pin) {
  const pinSalt = opaque(16);
  return { pinSalt, pinHash: scryptSync(pin, pinSalt, 32).toString('hex') };
}
function identity({ id, name, role }) { return { id, name, role }; }
function staffView(person) {
  return { ...identity(person), active: person.active, createdAt: person.createdAt };
}
function hookView({ id, name, channel, url, events, enabled }) {
  return { id, name, channel, events, enabled, urlMasked: new URL(url).origin + '/***' };
}
function configPatch(current, patch, syntheticOnly) {
  check(isObject(patch), '配置格式错误');
  const next = { ...current };
  for (const key of Object.keys(defaults)) {
    if (!Object.hasOwn(patch, key)) continue;
    next[key] = key === 'onboardingCompleted' ? flag(patch[key]) : stringField(patch[key], 512);
  }
  check(next.brandName && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(next.accentColor), '品牌名或主题色有误');
  if (!syntheticOnly) {
    for (const key of images) {
      if (!Object.hasOwn(patch, key)) continue;
      const v = patch[key];
      check(typeof v === 'string' && v.length <= 131072 &&
        (!v || /^data:image\/(?:png|jpeg|webp|svg\+xml)(?:;charset=[\w-]+|;utf8)?(?:;base64)?,.+$/is.test(v)),
      '图片格式不支持或长度超过 131072');
      next[key] = v;
    }
  }
  return next;
}

export function createEnterpriseKit({
  appId, appTitle = appId, defaultBrand = appTitle, dataDir, port = 8900,
  roles = ['admin', 'staff'], adminRoles = ['admin'], syntheticOnly = false,
  webhookEvents = [], csvSchemas = [], deploymentDir, onGoLiveReset, getBackupPayload, applyRestorePayload,
}) {
  check(typeof appId === 'string' && appId && dataDir && adminRoles.length &&
    adminRoles.every(r => roles.includes(r)), '请设置应用标识、数据目录及有效管理员角色');
  port = Number(port);
  check(Number.isInteger(port) && port > 0 && port < 65536, '端口无效');
  const safeAppId = appId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const cookie = 'saig_ent_' + safeAppId;
  const file = storage(dataDir, appId);
  const env = process.env;
  const allowAi = () => env.ENTERPRISE_ALLOW_LAN_AI === '1';
  const allowHooks = () => env.ENTERPRISE_ALLOW_LAN_WEBHOOK === '1';
  const envPin = env.ENTERPRISE_ADMIN_PIN;
  if (envPin) check(pinValid(envPin), '管理员 PIN 必须是 4 至 16 位数字');
  const locked = env.ENTERPRISE_LOCK === '1' || Boolean(envPin);
  const isAdmin = person => person.active && adminRoles.includes(person.role);
  const guard = value => { if (syntheticOnly) forbidImages(value); };
  const brand = isObject(defaultBrand) ? defaultBrand : { brandName: defaultBrand };
  guard({ appId, appTitle, brand, roles, webhookEvents, csvSchemas });
  const initial = configPatch({ ...defaults, brandName: appTitle,
    ...(!syntheticOnly && { logoDataUrl: '', paymentQrDataUrl: '' }) }, brand, syntheticOnly);
  let state = JSON.parse(load(file('enterprise.json'), 'null')) ?? {
    commercialMode: false, staff: [], config: initial, ai: aiDefaults, webhooks: [],
  };
  let logs = JSON.parse(load(file('webhook-log.json'), '[]')).slice(0, 50);
  let secret = load(file('.session-secret'), null);
  if (!secret) {
    secret = opaque(32);
    atomicWrite(file('.session-secret'), secret);
  }
  function save(patch) {
    const next = { ...state, ...patch };
    guard(next);
    atomicWrite(file('enterprise.json'), JSON.stringify(next));
    state = next;
  }
  function admin(pin) {
    return { id: 'admin', name: '管理员', role: adminRoles[0], active: true,
      createdAt: now(), ...credential(pin) };
  }
  if (locked) {
    state.commercialMode = true;
    if (!state.staff.some(isAdmin)) {
      // With lock alone the admin has no guessable PIN. Set one via the environment.
      state.staff.push(admin(envPin || opaque(32)));
    } else if (envPin) {
      const first = state.staff.find(p => p.id === 'admin' && isAdmin(p));
      if (first && !equal(first.pinHash, scryptSync(envPin, first.pinSalt, 32).toString('hex'))) {
        Object.assign(first, credential(envPin));
      }
    }
  }
  guard(logs);
  save({});
  atomicWrite(file('webhook-log.json'), JSON.stringify(logs));

  const ttl = 12 * 3600 * 1000;
  const revoked = new Map();
  const failures = new Map();
  function sign(payload, person) {
    return createHmac('sha256', secret).update(JSON.stringify([appId, person.pinSalt, payload])).digest('base64url');
  }
  function issue(person) {
    const payload = Buffer.from(JSON.stringify([person.id, Date.now() + ttl, opaque(12)])).toString('base64url');
    return payload + '.' + sign(payload, person);
  }
  function credentials(req) {
    const bearer = /^Bearer\s+(\S+)$/i.exec(req.headers?.authorization || '')?.[1];
    const pair = req.headers?.cookie?.split(/;\s*/).find(v => v.startsWith(cookie + '='));
    return { bearer, token: bearer ?? pair?.slice(cookie.length + 1) };
  }
  function verified(token) {
    if (!token || token.length > 2048 || revoked.has(token)) return null;
    const [payload, sig, ...extra] = token.split('.');
    if (!payload || !sig || extra.length) return null;
    try {
      const [id, expiry] = JSON.parse(Buffer.from(payload, 'base64url').toString());
      const person = state.staff.find(p => p.id === id && p.active);
      if (person && expiry > Date.now() && equal(sign(payload, person), sig)) return { person, expiry };
    } catch { /* Invalid sessions are anonymous. */ }
    return null;
  }
  function getSession(req) {
    const { bearer, token } = credentials(req);
    const staff = equal(bearer, env.ENTERPRISE_API_TOKEN)
      ? { id: 'api', name: 'API', role: adminRoles[0] } : verified(token)?.person;
    return { commercialMode: state.commercialMode, authenticated: Boolean(staff), staff: staff ? identity(staff) : null };
  }
  function authorize(req, res, allowedRoles) {
    const { staff } = getSession(req);
    if (!staff) failure(res, 401, '请先登录');
    else if (allowedRoles && !allowedRoles.includes(staff.role)) failure(res, 403, '权限不足');
    else return { allowed: true, staff };
    return { allowed: false };
  }
  function enforceRole(req, res, allowedRoles) {
    if (!state.commercialMode) return { allowed: true, bypassed: true };
    return authorize(req, res, allowedRoles);
  }
  function cookieHeader(req, token) {
    const secure = req.headers?.['x-forwarded-proto'] === 'https' || req.socket?.encrypted;
    return { 'Set-Cookie': cookie + '=' + token + '; Path=/; HttpOnly; SameSite=Lax' +
      (secure ? '; Secure' : '') + (token ? '' : '; Max-Age=0') };
  }
  function login(req, body) {
    const ip = req.socket?.remoteAddress || 'unknown';
    const cutoff = Date.now() - 120000;
    for (const [key, times] of failures) if (times.at(-1) <= cutoff) failures.delete(key);
    const attempts = (failures.get(ip) ?? []).filter(t => t > cutoff);
    check(attempts.length < 8, '尝试次数过多，请稍后再试', 429);
    const id = body.staffId ?? body.id;
    const person = state.staff.find(p => p.active && (id ? p.id === id :
      body.name ? p.name === body.name : p.id === 'admin'));
    const pin = String(body.pin ?? '');
    const hash = scryptSync(pinValid(pin) ? pin : '', person?.pinSalt ?? secret, 32).toString('hex');
    if (!person || !pinValid(pin) || !equal(hash, person.pinHash)) {
      failures.set(ip, [...attempts, Date.now()]);
      throw new RequestError(401, '账号或 PIN 错误');
    }
    failures.delete(ip);
    return person;
  }
  function changeStaff(body, remove = false) {
    const previous = state.staff.find(p => p.id === body.id);
    const updated = state.staff.filter(p => p !== previous);
    let person;
    if (remove) {
      check(previous, '员工不存在', 404);
    } else {
      const name = stringField(body.name ?? body.dutyCode ?? previous?.name, 80);
      const role = body.role ?? previous?.role ?? roles.at(-1);
      check(name && roles.includes(role), '员工姓名或角色无效');
      const id = previous?.id ?? body.id ?? randomUUID();
      check(typeof id === 'string' && /^[\w-]{1,96}$/.test(id) && id !== 'api', '员工编号无效');
      check(id !== 'admin' || adminRoles.includes(role), '管理员账号须保留管理员角色');
      person = { ...previous, id, name, role, active: flag(body.active ?? previous?.active ?? true),
        createdAt: previous?.createdAt ?? now() };
      if (!previous || body.pin !== undefined) {
        const pin = String(body.pin ?? '');
        check(pinValid(pin), 'PIN 必须是 4 至 16 位数字');
        Object.assign(person, credential(pin));
      }
      updated.push(person);
    }
    check(!state.staff.some(isAdmin) || updated.some(isAdmin), '须保留至少一名在职管理员', 409);
    save({ staff: updated });
    return person && staffView(person);
  }

  function effectiveAi(saved = state.ai) {
    const apiKey = env.ENTERPRISE_AI_API_KEY;
    const managed = apiKey && apiKey !== 'REPLACE_WITH_YOUR_API_KEY';
    const baseUrl = env.ENTERPRISE_AI_BASE_URL || saved.baseUrl;
    const model = env.ENTERPRISE_AI_MODEL || saved.model;
    // Never send a server-managed key to an endpoint supplied by a client.
    const key = managed ? (env.ENTERPRISE_AI_BASE_URL ? apiKey : '') :
      env.ENTERPRISE_AI_BASE_URL && saved.baseUrl !== baseUrl ? '' : saved.apiKey;
    return { provider: saved.provider, baseUrl, model, apiKey: key,
      enabled: saved.enabled || Boolean(managed && baseUrl && model && key) };
  }
  function aiPatch(input) {
    check(isObject(input), '模型配置无效');
    const next = { ...state.ai };
    for (const key of ['provider', 'model', 'baseUrl', 'apiKey']) {
      if (Object.hasOwn(input, key)) next[key] = stringField(input[key], key === 'model' ? 256 : 4096);
    }
    if (Object.hasOwn(input, 'enabled')) next.enabled = flag(input.enabled);
    if (next.baseUrl) endpoint(next.baseUrl, allowAi(), true);
    if (next.baseUrl !== state.ai.baseUrl && !input.apiKey) next.apiKey = '';
    if (input.apiKey === '' && next.baseUrl === state.ai.baseUrl) next.apiKey = state.ai.apiKey;
    if (input.clearApiKey === true || next.apiKey === 'REPLACE_WITH_YOUR_API_KEY') next.apiKey = '';
    return next;
  }
  function aiView() {
    const { enabled, provider, baseUrl, model, apiKey } = effectiveAi();
    // Environment values haven't necessarily gone through the configuration route.
    let visibleUrl = '';
    if (baseUrl) {
      try { endpoint(baseUrl, true, true); visibleUrl = baseUrl; }
      catch { /* Do not expose credentials embedded in a malformed base URL. */ }
    }
    return { enabled, provider, baseUrl: visibleUrl, model, hasApiKey: Boolean(apiKey), apiKeyMasked: apiKey ? '********' : '' };
  }
  async function completion(ai, { system, prompt, maxTokens = 800, timeoutMs = 12000 }) {
    if (env.SAIG_AI_OFFLINE === '1' || !ai.enabled || !ai.baseUrl || !ai.model || !ai.apiKey) return null;
    try {
      guard({ system, prompt, ai });
      const lan = allowAi();
      const url = endpoint(ai.baseUrl, lan, true);
      url.pathname = url.pathname.replace(/\/+$/, '').replace(/\/chat\/completions$/, '') + '/chat/completions';
      const messages = [];
      if (system) messages.push({ role: 'system', content: system });
      messages.push({ role: 'user', content: prompt });
      const { status, json } = await postJson(url, { model: ai.model, messages, max_tokens: maxTokens },
        lan, timeoutMs, ai.apiKey);
      const answer = json?.choices?.[0]?.message?.content;
      if (status >= 200 && status < 300 && typeof answer === 'string' && answer.trim()) {
        guard(answer);
        return answer;
      }
    } catch { /* The caller continues with the local inference path. */ }
    return null;
  }
  function callEnterpriseAi(input) { return completion(effectiveAi(), input); }
  async function testAi(input) {
    const next = aiPatch(input);
    const ai = effectiveAi(next);
    endpoint(ai.baseUrl, allowAi(), true);
    if (env.SAIG_AI_OFFLINE === '1') {
      return { ok: true, offline: true, message: '当前处于离线模式(SAIG_AI_OFFLINE=1)，格式校验通过' };
    }
    check(ai.apiKey && ai.model, '请填写模型和 API Key');
    const output = await completion({ ...ai, enabled: true }, { prompt: '请回复 OK', maxTokens: 8 });
    check(output, '模型连通性测试失败', 502);
    return { ok: true, message: '模型连通性测试通过' };
  }
  const ingestSecret = () => env.T01_INGEST_SECRET || state.ingestSecret || '';
  function configView() {
    const view = { ok: true, appId, appTitle, commercialMode: state.commercialMode, syntheticOnly,
      roles, adminRoles, webhookEvents, csvSchemas, hasIngestSecret: Boolean(ingestSecret()), config: state.config, ai: aiView(),
      webhooks: state.webhooks.map(hookView) };
    guard(view);
    return view;
  }

  function buildHook(input, current) {
    const channel = input.channel ?? current?.channel ?? 'custom';
    const events = input.events ?? current?.events ?? [];
    check(channels.includes(channel) && Array.isArray(events) &&
      events.every(e => typeof e === 'string' && e.length <= 120), '推送渠道或事件无效');
    const url = endpoint(input.url || current?.url, allowHooks()).href;
    return { id: current?.id ?? randomUUID(), name: stringField(input.name ?? current?.name ?? channel, 80),
      channel, events, url, enabled: flag(input.enabled ?? current?.enabled ?? true) };
  }
  async function deliver(hook, event, message) {
    let ok = false, status = 0;
    try {
      const lan = allowHooks();
      const url = endpoint(hook.url, lan);
      const result = await postJson(url, hookMessage(hook.channel, event, message), lan, 5000);
      status = result.status;
      const code = result.json?.errcode ?? result.json?.code ?? result.json?.StatusCode;
      ok = status >= 200 && status < 300 && (hook.channel === 'custom' || code == null || Number(code) === 0);
    } catch (err) { status = err instanceof RequestError ? err.status : 0; }
    const entry = { at: now(), webhookId: hook.id, channel: hook.channel, event, ok, status };
    logs = [entry, ...logs].slice(0, 50);
    atomicWrite(file('webhook-log.json'), JSON.stringify(logs));
    return entry;
  }
  async function dispatchWebhook(eventName, message = {}) {
    guard({ eventName, message });
    const event = stringField(eventName, 120);
    const targets = state.webhooks.filter(h => h.enabled &&
      (!h.events.length || h.events.includes('*') || h.events.includes(event)));
    return Promise.all(targets.map(h => deliver(h, event, { title: event, summary: '', ...message })));
  }

  // Only restore white-label preferences. Credentials, authorization and live
  // delivery destinations stay bound to the receiving installation.
  function exportedData(value) {
    const sensitive = /^(?:.*(?:apikey|accesstoken|refreshtoken|apitoken|password|secret|pinhash|pinsalt|webhookurl)|pin|adminpin|token|authorization|cookie)$/i;
    const hidden = new Set([secret, ingestSecret(), env.ENTERPRISE_API_TOKEN, state.ai.apiKey, effectiveAi().apiKey,
      ...state.staff.flatMap(p => [p.pinHash, p.pinSalt]), ...state.webhooks.map(h => h.url)].filter(Boolean));
    return JSON.parse(JSON.stringify(value, (key, v) =>
      sensitive.test(key.replace(/[-_]/g, '')) || hidden.has(v) ? undefined : v));
  }
  function digest({ schemaVersion, appId, exportedAt, enterpriseConfig, data }) {
    return sha(JSON.stringify({ schemaVersion, appId, exportedAt, enterpriseConfig, data }));
  }
  // Synthetic snapshots are signed locally. A client-supplied checksum alone
  // cannot attest that a ledger was created by this installation.
  const backupMac = hash => createHmac('sha256', secret).update('backup:' + hash).digest('hex');
  async function backup() {
    const raw = getBackupPayload ? await getBackupPayload() : {};
    check(raw !== undefined, '业务备份内容为空', 500);
    guard(raw);
    const snapshot = { schemaVersion: 1, appId, exportedAt: now(),
      enterpriseConfig: syntheticOnly ? Object.fromEntries(
        ['brandName', 'subtitle', 'businessHours', 'accentColor', 'onboardingCompleted'].map(k => [k, state.config[k]])
      ) : { ...state.config, ai: aiView(), webhooks: state.webhooks.map(hookView) },
      data: exportedData(raw) };
    guard(snapshot);
    const sha256 = digest(snapshot);
    return { ...snapshot, sha256, ...(syntheticOnly && { mac: backupMac(sha256) }) };
  }
  let lastBackup = 0;
  let busy = false;
  async function withBackup(action, change) {
    check(!busy, '正在处理备份或恢复，请稍后再试', 409);
    check(typeof getBackupPayload === 'function', '应用尚未接入业务备份', 501);
    busy = true;
    try {
      const snapshot = await backup();
      lastBackup = Math.max(Date.now(), lastBackup + 1);
      const filename = 'pre-' + action + '-' + lastBackup + '.json';
      atomicWrite(file(path.join('backups', filename)), JSON.stringify(snapshot));
      await change();
      return { ok: true, backup: filename, config: state.config };
    } finally { busy = false; }
  }
  async function goLive(body) {
    check(body.confirm === true, '请明确确认切换正式营业');
    check(typeof onGoLiveReset === 'function', '应用尚未接入正式营业重置', 501);
    const keepCatalog = flag(body.keepCatalog ?? true);
    return withBackup('golive', async () => {
      await onGoLiveReset({ keepCatalog });
      save({ config: { ...state.config, onboardingCompleted: true } });
    });
  }
  async function restore(input) {
    if (syntheticOnly && isObject(input) && Object.hasOwn(input, 'localBackup')) {
      check(typeof input.localBackup === 'string' && /^(?:latest|pre-(?:restore|golive)-[0-9]+)\.json$/.test(input.localBackup),
        '本地备份名称无效');
      const raw = load(file(path.join('backups', input.localBackup)), null);
      check(raw, '本地备份不存在', 404);
      input = JSON.parse(raw);
      guard(input);
    }
    check(isObject(input) && input.appId === appId, '备份应用不匹配');
    check(input.schemaVersion === 1 && Object.hasOwn(input, 'data'), '备份格式或版本不支持');
    if (Object.hasOwn(input, 'sha256')) check(equal(input.sha256, digest(input)), '备份 SHA256 校验失败');
    if (syntheticOnly) check(equal(input.mac, backupMac(digest(input))), '请使用本机签发的合成备份');
    check(typeof applyRestorePayload === 'function', '应用尚未接入业务恢复', 501);
    const config = configPatch(state.config, input.enterpriseConfig ?? {}, syntheticOnly);
    return withBackup('restore', async () => {
      await applyRestorePayload(input.data);
      save({ config });
    });
  }

  async function handleRequest(req, res, pathname, url, helpers) {
    const prefix = '/api/enterprise/';
    if (!pathname.startsWith(prefix)) return false;
    const route = pathname.slice(prefix.length);
    const method = req.method || 'GET';
    const key = method + ' ' + route;
    try {
      const open = ['GET session', 'POST login', 'POST logout', 'GET config'].includes(key);
      const writing = !['GET', 'HEAD'].includes(method);
      if (!open && writing && state.commercialMode && !enforceRole(req, res, adminRoles).allowed) return true;
      if (writing) check(req.headers?.['sec-fetch-site'] !== 'cross-site', '禁止跨站写入', 403);
      const body = writing ? await readInput(req, helpers, (route === 'restore' ? 32 : 1) * 1024 ** 2) : {};
      guard(body);
      // Check after reading the request so a concurrent switch cannot grant a stale bypass.
      if (!open && !enforceRole(req, res, adminRoles).allowed) return true;
      if (!state.commercialMode && state.staff.some(isAdmin) &&
          (route === 'lock-mode' || (writing && /^staff(?:\/|$)/.test(route))) &&
          !authorize(req, res, adminRoles).allowed) return true;
      if (busy && writing && !open) throw new RequestError(409, '正在切换数据，请稍后再试');
      let result = { ok: true }, headers = {};
      switch (key) {
        case 'GET session':
          result = { ok: true, ...getSession(req) };
          break;
        case 'POST login': {
          const person = login(req, body);
          const token = issue(person);
          headers = cookieHeader(req, token);
          result = { ok: true, authenticated: true, commercialMode: state.commercialMode, staff: identity(person), token };
          break;
        }
        case 'POST logout': {
          const { token } = credentials(req);
          const session = verified(token);
          for (const [key, expires] of revoked) if (expires <= Date.now()) revoked.delete(key);
          if (session) revoked.set(token, session.expiry);
          headers = cookieHeader(req, '');
          break;
        }
        case 'POST lock-mode': {
          const commercialMode = flag(body.commercialMode ?? body.enabled);
          let staff = state.staff;
          if (commercialMode && !staff.some(isAdmin)) {
            const pin = String(body.adminPin ?? '');
            check(pinValid(pin), '首次启用请提供 4 至 16 位数字管理员 PIN');
            staff = [...staff.filter(p => p.id !== 'admin'), admin(pin)];
          }
          save({ staff, commercialMode });
          result = { ok: true, commercialMode };
          break;
        }
        case 'GET staff':
          result = { ok: true, staff: state.staff.map(staffView), roles, adminRoles };
          break;
        case 'POST staff':
          result = { ok: true, staff: changeStaff(body) };
          break;
        case 'GET config':
          result = configView();
          break;
        case 'PUT config': {
          const patch = body.config ?? body;
          const config = configPatch(state.config, patch, syntheticOnly);
          const ai = body.ai ?? patch.ai;
          const patchSecret = body.ingestSecret ?? patch.ingestSecret;
          const changes = { config, ...(ai !== undefined && { ai: aiPatch(ai) }) };
          if (patchSecret !== undefined) {
            if (!authorize(req, res, adminRoles).allowed) return true;
            changes.ingestSecret = stringField(patchSecret, 256);
          }
          save(changes);
          result = configView();
          break;
        }
        case 'POST go-live':
          result = await goLive(body);
          break;
        case 'POST ai/test':
          result = await testAi(body.ai ?? body);
          break;
        case 'GET webhooks':
          result = { ok: true, webhooks: state.webhooks.map(hookView), webhookEvents };
          break;
        case 'POST webhooks': {
          const old = state.webhooks.find(h => h.id === body.id);
          check(!body.id || old, '推送配置不存在', 404);
          const hook = buildHook(body, old);
          save({ webhooks: [...state.webhooks.filter(h => h !== old), hook] });
          result = { ok: true, webhook: hookView(hook), webhooks: state.webhooks.map(hookView) };
          break;
        }
        case 'POST webhooks/test': {
          const id = body.id ?? body.webhookId;
          const old = state.webhooks.find(h => h.id === id);
          check(!id || old, '推送配置不存在', 404);
          const hook = buildHook(body, old);
          const entry = await deliver(hook, 'test', { title: state.config.brandName, summary: '企业群推送测试' });
          check(entry.ok, '推送失败，请检查接收地址', entry.status === 422 ? 422 : 502);
          result = { ok: true, entry };
          break;
        }
        case 'GET webhooks/logs':
          result = { ok: true, logs };
          break;
        case 'GET backup':
          result = await backup();
          if (syntheticOnly && Buffer.byteLength(JSON.stringify(result)) > 65536) {
            atomicWrite(file(path.join('backups', 'latest.json')), JSON.stringify(result));
            headers['X-Local-Backup'] = 'latest.json';
          }
          headers = { ...headers, 'Content-Disposition': 'attachment; filename="' + safeAppId + '-backup.json"' };
          break;
        case 'POST restore':
          result = await restore(body.backup ?? body);
          break;
        case 'GET deploy-kit': {
          const format = (url?.searchParams ?? new URL(req.url, 'http://localhost').searchParams).get('format') || 'json';
          const files = deployFiles(appId, state.config.brandName, port);
          if (deploymentDir) {
            for (const name of Object.values(deployNames)) {
              if (name !== deployNames.doc) files[name] = fs.readFileSync(path.join(deploymentDir, name), 'utf8');
            }
          }
          if (format === 'json') {
            result = { ok: true, appId, brandName: state.config.brandName, port, files };
          } else {
            check(Object.hasOwn(deployNames, format), '部署文件格式不支持', 400);
            const name = deployNames[format];
            headers = { 'Content-Disposition': 'attachment; filename="' + name + '"',
              'Content-Type': 'text/plain; charset=utf-8' };
            result = files[name];
          }
          break;
        }
        default: {
          const match = /^(staff|webhooks)\/([\w-]+)$/.exec(route);
          if (method !== 'DELETE' || !match) throw new RequestError(404, '接口不存在');
          const [, resource, id] = match;
          if (resource === 'staff') changeStaff({ id }, true);
          else {
            const webhooks = state.webhooks.filter(h => h.id !== id);
            check(webhooks.length < state.webhooks.length, '推送配置不存在', 404);
            save({ webhooks });
          }
        }
      }
      guard(result);
      reply(res, 200, result, headers);
    } catch (err) {
      if (err instanceof RequestError) failure(res, err.status, err.message);
      else failure(res, 500, '企业服务操作失败');
    }
    return true;
  }

  return { getSession, enforceRole, ingestSecret, callEnterpriseAi, dispatchWebhook, handleRequest };
}
