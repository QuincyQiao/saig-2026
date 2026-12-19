import { writeTogether } from '../../sqlite-store.mjs';
import { createHash, randomUUID, randomBytes, timingSafeEqual } from 'node:crypto';
import { assetStore } from './assets.mjs';
import { validateState } from '../prepress/table.mjs';
import path from 'node:path';
import { ProposalStore } from '../proposals.mjs';
import { totals } from '../../src/quote27/calc.mjs';
import { ProjectData } from './store.mjs';
import { updateCatalog } from './baseline.mjs';

const files = {
  ledger: 'revisions.json',
  prepress: 'prepress.json', project: 'project.json', quotes: 'quote-audits.json', checkins: 'checkins.json',
  audit: 'ai-audit.json', print: 'prepress-log.json', signoffs: 'signoffs.json'
};
const now = () => new Date().toISOString();
const digest = order => createHash('sha256').update(JSON.stringify(order)).digest('hex');
export function requireField(valid, message, status = 422) {
  if (!valid) throw Object.assign(new Error(message), { status });
}
function field(value = '', max = 120) {
  requireField(typeof value === 'string' && value.trim().length <= max, '字段格式或长度不正确');
  return value.trim();
}
function metadata(input, id = randomUUID()) {
  const name = field(input.name), eventDate = field(input.eventDate);
  requireField(name, '请填写项目名称');
  if (eventDate) {
    const date = new Date(eventDate);
    requireField(/^\d{4}-\d{2}-\d{2}$/.test(eventDate) && Number.isFinite(+date) &&
      date.toISOString().startsWith(eventDate), '活动日期无效');
  }
  const extras = {};
  for (const key of ['eventType', 'budget', 'people', 'status', 'notes']) {
    const v = input[key];
    if (v != null) extras[key] = Number.isFinite(v) ? v : field(v, key === 'notes' ? 2000 : 120);
  }
  return { id, name, ...extras, clientName: field(input.clientName), venue: field(input.venue), eventDate, createdAt: now(), archived: false };
}
function emptyData() {
  return { proposals: { seq: 0, latestId: null, proposals: {} },
    prepress: { customRows: [], selectedIds: [], designAssets: {} }, project: null, ledger: [], quotes: [], checkins: [], audit: [], print: [], signoffs: [] };
}

export function createWorkspaces(dataDir, disconnect) {
  const indexFile = new ProjectData(dataDir, 'projects-index.json', null);
  const catalog = new ProjectData(dataDir, 'custom-baseline.json', null);
  let index = indexFile.read();
  if (!index) {
    // 默认项目沿用原分区名，兼容已发出的 P26-001 等链接。
    index = indexFile.write({ activeProjectId: 'default', projects: [metadata({ name: '默认项目' }, 'default')] });
  }
  const cache = new Map();
  function open(id) {
    if (cache.has(id)) return cache.get(id);
    requireField(id === 'default' || /^[a-f0-9-]{36}$/.test(id), '项目编号无效');
    const dir = id === 'default' ? dataDir : path.join(dataDir, 'projects', id);
    const space = { id, store: new ProposalStore(dir, id, dataDir), tokens: new ProjectData(dir, 'tokens.json', null, dataDir),
      assets: assetStore(dir, path.join(dataDir, 'backups', 'blobs', id)) };
    for (const [key, file] of Object.entries(files)) {
      space[key] = new ProjectData(dir, file, emptyData()[key], dataDir);
    }

    cache.set(id, space);
    return space;
  }
  function find(id, archived = false) {
    const item = index.projects.find(p => p.id === id);
    requireField(item, '没有找到项目', 404);
    requireField(archived || !item.archived, '项目已归档', 409);
    return item;
  }
  function byId(id) { return open(find(id).id); }
  function tokens(space, rotate = false) {
    const pair = space.tokens.read();
    if (pair && !rotate) return pair;
    if (rotate) disconnect(space.id);
    const token = () => randomBytes(32).toString('base64url');
    return space.tokens.write({ clientToken: token(), crewToken: token() });
  }
  function accepts(space, role, value) {
    if (typeof value !== 'string' || !/^[\w-]{43}$/.test(value)) return false;
    const saved = space.tokens.read()?.[role + 'Token'];
    return Boolean(saved && timingSafeEqual(Buffer.from(saved), Buffer.from(value)));
  }
  function active() { return open(find(index.activeProjectId).id); }
  function forProposal(pid) {
    const id = /^P26-([a-f0-9-]{36})-\d+$/.exec(pid)?.[1] || 'default';
    return open(find(id).id);
  }
  function saveIndex(projects, activeProjectId) {
    index = indexFile.write({ projects, activeProjectId });
  }
  function readData(id) {
    const space = open(id);
    const data = { assets: space.assets.backup(), proposals: structuredClone(space.store.db) };
    for (const key of Object.keys(files)) data[key] = space[key].read();
    return data;
  }
  function writes(space,data) {
    return [[space.store.state,data.proposals], ...Object.keys(files).map(key=>{
      const part=space[key];
      if (!part.revision) part.read();
      return [part,data[key]];
    })];
  }
  function create(input, sourceId) {
    const src = sourceId && find(sourceId, true);
    const item = metadata(src ? { ...src, name: src.name.slice(0, 115) + ' 副本', ...input } : input);
    const target = open(item.id);
    if (src) {
      // 复用方案及报价。副本重新编号，客户确认、施工实绩和日志只归原单。
      const source = open(src.id);
      const data = emptyData();
      data.project = source.project.read();
      data.quotes = source.quotes.read();
      data.prepress = source.prepress.read();
      // 复制沿用仅本机标记及已加严的规则，不沿用原项目的放行。
      data.ledger = (source.ledger.read()||[]).filter(r=>r.type==='localArt'||r.type==='strict'||r.type==='block');
      source.assets.duplicate(target.assets);
      if (data.project) {
        const oldBase = './api/t05/projects/' + src.id + '/assets/';
        data.project = JSON.parse(JSON.stringify(data.project).replaceAll(oldBase, './api/t05/projects/' + item.id + '/assets/'));
      }
      const remap = pid => 'P26-' + item.id + '-' + pid.slice(source.store.prefix.length);
      const db = data.proposals;
      db.seq = source.store.db.seq;
      if (source.store.db.latestId) db.latestId = remap(source.store.db.latestId);
      if (data.project) data.project.proposalId = db.latestId || remap(source.store.prefix + '001');
      for (const p of Object.values(source.store.db.proposals)) {
        const id = remap(p.id);
        db.proposals[id] = { ...structuredClone(p), id, version: 1, status: 'pending_review',
          createdAt: now(), updatedAt: now(), feedbackHistory: [], latestFeedback: null, approvedAt: null };
      }
      writeTogether(writes(target,data));
      target.store.db=data.proposals;
    }
    saveIndex([...index.projects, item], item.id);
    return item;
  }
  function change(id, action) {
    const item = find(id);
    if (action === 'activate') {
      saveIndex(index.projects, id);
      return item;
    }
    const archived = { ...item, archived: true, archivedAt: now() };
    const projects = index.projects.map(p => p.id === id ? archived : p);
    if (!projects.some(p => !p.archived)) projects.push(metadata({ name: '空白项目' }));
    saveIndex(projects, index.activeProjectId === id ? projects.find(p => !p.archived).id : index.activeProjectId);
    disconnect(id);
    return archived;
  }
  function sign(id, body, staff) {
    const project = find(id);
    const space = open(id);
    const proposal = space.store.getRaw(body.proposalId || space.store.db.latestId);
    requireField(proposal && proposal.totalCents > 0, '请先发布含报价的方案', 409);
    const signerName = field(body.signerName), company = field(body.company), note = field(body.note, 500);
    requireField(signerName && company, '请填写签署人及公司');
    const proposalVersion = Number(body.proposalVersion);
    requireField(Number.isSafeInteger(proposalVersion) && proposalVersion > 0, '请填写方案版本');
    requireField(proposal.version === proposalVersion, '方案版本已变更，请重新核对', 409);
    const variant = body.variantId == null ? null : proposal.variants?.find(v => v.id === body.variantId);
    requireField(body.variantId == null || variant?.totalCents > 0, '请重新选择方案', 409);
    const totalCents = variant?.totalCents ?? proposal.totalCents;
    const chosen = variant && proposal.internal?.variantQuotes?.[variant.id]
    if (chosen) requireField(totals(chosen.rows, chosen.taxRate).totalCents === totalCents, '选定方案金额已变更', 409)
    const history = space.signoffs.read();
    const existing = history.find(r => r.proposalId === proposal.id && r.proposalVersion === proposalVersion)
    if(existing){
      requireField(existing.signerName===signerName && existing.company===company && existing.variantId===variant?.id && existing.totalCents===totalCents, '该版本已有签收回执，变更需重新发版',409)
      const {order, ...receipt}=existing
      return receipt
    }
    requireField(body.totalCents == null || body.totalCents === totalCents, '报价已更新，请重新核对', 409);
    requireField(!body.updatedAt || body.updatedAt === proposal.updatedAt, '方案已更新，请重新核对', 409);
    const quote = proposal.internal?.quote;
    if (quote) {
      let computed;
      try { computed = totals(quote.rows, quote.taxRate); }
      catch { requireField(false, '报价明细无效，请重新发布', 409); }
      requireField(computed.totalCents === proposal.totalCents && quote.totalCents === proposal.totalCents &&
        Number(quote.taxRate) === proposal.taxRate, '报价明细与发布金额或税率不一致', 409);
    }
    const { id: projectId, name, venue, clientName, eventDate } = project;
    const receipt = { id: randomUUID(), projectId: id, proposalId: proposal.id, proposalVersion,
      ...(variant && { variantId: variant.id, variantName: variant.name }),
      signerName, company, note, signedAt: now(), staffId: staff?.id ?? null, totalCents };
    const order = { project: { id: projectId, name, venue, clientName, eventDate }, proposal, receipt };
    const signature = { ...receipt, sha256: digest(order) };
    const next={projects:index.projects.map(p=>p.id===id ? {...p,latestSignoff:signature} : p),activeProjectId:index.activeProjectId};
    // 只有被确认的方案仍是该版本时，才一起提交签收原件和项目摘要。
    writeTogether([[space.signoffs,[...history,{...signature,order}]],[indexFile,next]], [space.store.state.guard()]);
    index=next;
    return signature;
  }
  function getBackupPayload() {
    return { index, catalog: catalog.read(), workspaces: index.projects.map(({ id }) => ({ id, ...readData(id) })) };
  }
  function applyRestorePayload(data, check) {
    const projects = data?.index?.projects, spaces = data?.workspaces;
    check(Array.isArray(projects) && Array.isArray(spaces) && projects.length === spaces.length &&
      new Set(projects.map(p => p?.id)).size === projects.length &&
      projects.some(p => p?.id === data.index.activeProjectId && !p.archived), '项目索引无效');
    for (const [i, space] of spaces.entries()) {
      const id = space?.id;
      check(typeof id === 'string' && (id === 'default' || /^[a-f0-9-]{36}$/.test(id)) &&
        projects[i]?.id === id && typeof projects[i].name === 'string', '项目编号或名称无效');
      space.ledger ??= [];
      const db = space.proposals;
      const prefix = id === 'default' ? 'P26-' : 'P26-' + id + '-';
      check(db && Number.isSafeInteger(db.seq) && db.seq >= 0 && db.proposals && typeof db.proposals === 'object' &&
        !Array.isArray(db.proposals) && (db.latestId === null || Object.hasOwn(db.proposals, db.latestId)) &&
        Object.entries(db.proposals).every(([key, p]) => key.startsWith(prefix) && /^\d{3,}$/.test(key.slice(prefix.length)) &&
          p?.id === key && Array.isArray(p.feedbackHistory)), '方案数据无效');
      check((space.project === null || Array.isArray(space.project?.variants)) &&
        Object.keys(files).every(k => k === 'project' || k === 'prepress' || Array.isArray(space[k])), '项目数据无效');
      const manifest = space.assets ?? [];
      open(id).assets.verify(manifest, check);
      const ids = new Set(manifest.map(a => a.id));
      check(space.checkins.every(r => !r?.assetId || ids.has(r.assetId) && r.assetId.startsWith('site-')), '现场照片缺失');
      try { space.prepress = validateState(space.prepress ?? emptyData().prepress, a => ids.has(a) && !a.startsWith('site-')); }
      catch { check(false, '印刷设置无效'); }
      check(space.signoffs.every(s => s?.order && s.projectId === id && digest(s.order) === s.sha256 &&
        (!s.order.receipt || Object.entries(s.order.receipt).every(([k, v]) => s[k] === v))), '签署记录校验失败');
      const last = space.signoffs.at(-1);
      if (last) {
        const { order, ...summary } = last;
        projects[i].latestSignoff = summary;
      } else delete projects[i].latestSignoff;
    }
    let restored = null;
    if (data.catalog !== null) {
      try { restored = updateCatalog(data.catalog); }
      catch { check(false, '基准价库无效'); }
    }
    const nextIndex={projects,activeProjectId:data.index.activeProjectId};
    catalog.read();
    const changes=[[catalog,restored],[indexFile,nextIndex]];
    const media=[];
    for (const id of new Set([...index.projects, ...projects].map(p => p.id))) {
      const next = spaces.find(w=>w.id===id);
      const space = open(id);
      space.tokens.read();
      changes.push([space.tokens,null],...writes(space,next ?? emptyData()));
      media.push([space.assets,next?.assets ?? []]);
    }
    writeTogether(changes);
    disconnect();
    cache.clear();
    index=nextIndex;
    for (const [assets,list] of media) assets.restore(list);
  }
  function onGoLiveReset({ keepCatalog }) {
    const item = metadata({ name: '空白项目' });
    applyRestorePayload({ index: { projects: [item], activeProjectId: item.id },
      workspaces: [{ id: item.id, ...emptyData() }], catalog: keepCatalog ? catalog.read() : null }, requireField);
  }
  return { active, byId, find, tokens, accepts, forProposal, create, change, sign, catalog, get index() { return index; },
    getBackupPayload, applyRestorePayload, onGoLiveReset };
}
