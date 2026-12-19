import {check, find, id, now, sha} from './common.mjs';
import {guideReference} from './editions.mjs';
import {generate, products} from './craft.mjs';
import {processFile} from './compliance.mjs';

// Persist references, never a second copy of guest details, original file bytes or credentials.
const flights = new WeakMap();
export const initialFlow = () => ({requireApproval: false, editions: [], actions: []});
export function policy(db, body) {
  check(typeof body.requireApproval === 'boolean', '请明确审批偏好', 422);
  db.save('flow', {...db.data.flow, requireApproval: body.requireApproval});
  db.change('workspace_updated');
  return {requireApproval: body.requireApproval};
}
function saveAction(db, row) {
  const flow = db.data.flow;
  const actions = flow.actions.filter(a => a.key !== row.key);
  actions.push(row);
  db.save('flow', {...flow, actions});
}
const stable = x => JSON.stringify(x, (_,v) => v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k,v[k]])) : v);

// All authorization, purpose and role checks take place before looking up a receipt.
export async function once(db, req, route, body, {run, restore, routine = false, required = false}) {
  const header = req.headers['idempotency-key'];
  const strict = routine && db.data.flow.requireApproval;
  if (!header && !required && !strict) { const {ref, ...data} = await run(); return data; }
  check(typeof header === 'string' && /^[a-zA-Z0-9._:-]{8,128}$/.test(header), '缺少有效的操作凭据', 422);
  const key = sha(route + '\n' + header), digest = sha(stable(body));
  const prev = db.data.flow.actions.find(r => r.key === key);
  check(!prev || prev.digest === digest, '操作凭据已用于其他内容，请重新提交', 409);
  if (prev?.done) return restore(prev.ref);
  const inFlight = flights.get(db) || new Map();
  flights.set(db, inFlight);
  const same = inFlight.get(key);
  if (same) {
    check(same.digest === digest, '提交内容已变动', 409);
    return same.promise;
  }
  if (strict || prev?.approvalId) {
    if (!prev) {
      const entry = {key, digest, at: now(), approvalId: id('review')};
      saveAction(db, entry);
      return {pending: true, approvalId: entry.approvalId};
    }
    if (req.headers['x-approval-id'] !== prev.approvalId) return {pending: true, approvalId: prev.approvalId};
  }
  const promise = Promise.resolve().then(run).then(result => {
    const {ref, ...data} = result;
    saveAction(db, {key, digest, ref, done: true, at: now(), ...(prev ? {approvedAt: now()} : {})});
    return data;
  }).finally(() => inFlight.delete(key));
  inFlight.set(key, {digest, promise});
  return promise;
}

export function prepared(db, {projectId, originalId, assetId}) {
  const project = find(db.data.projects, projectId);
  const original = find(db.data.ledger, originalId);
  const asset = find(db.data.ledger, assetId);
  db.vault(original);
  if (asset !== original) db.vault(asset);
  return {project, original, asset};
}

// Never send a user upload through automatic marking. Only a newly composed in-house print
// can receive a new, read-back checked copy. Event use still needs the curator's consent.
export async function prepare(db, body) {
  const {variant = 'flat', product = 'postcard'} = body;
  check(['line','flat','seal'].includes(variant) && products.some(p => p.id === product), '请选择稿型和载体', 422);
  const site = body.buildingId ? find(db.buildings, body.buildingId) : null;
  let project = body.craftProjectId && find(db.data.projects, body.craftProjectId);
  if (project && site) check(project.buildingId === site.id, '作品和建筑不匹配', 409);
  if (!project) {
    const spec = {buildingId: site?.id, theme: body.theme, notes: body.notes, guideRef:guideReference(site,body.guideRef)};
    const sourceVersion = sha(stable([spec, site?.summary, site?.sources, site?.edition?.id]));
    project = db.data.projects.find(p => p.sourceVersion === sourceVersion);
    if (!project) {
      const created = await generate(spec, db.buildings);
      if (site) {
        const current = find(db.buildings, site.id);
        check(stable([site.summary,site.edition,site.sources]) === stable([current.summary,current.edition,current.sources]), '导览已更新，请重新打样', 409);
      }
      project = db.data.projects.find(p => p.sourceVersion === sourceVersion);
      if (!project) {
        project = {...created, sourceVersion, editionId: site?.edition?.id || null};
        db.save('projects', [project,...db.data.projects]);
        db.change('craft_created', {craftProjectId: project.id});
      }
    }
  }
  const origin = {craftProjectId: project.id, variant, product};
  const artwork = project.variants.find(v => v.id === variant);
  const stampOfArt = artwork?.artUpdatedAt || project.createdAt;
  const original = db.data.ledger.find(r => !r.parentId && r.action === 'inspect' && r.at >= stampOfArt &&
    Object.keys(origin).every(k => r.origin[k] === origin[k])) || processFile(db, origin);
  db.vault(original);
  let asset = original;
  if (original.visible === true && !original.protected && original.code === 'LABEL_REQUIRED') {
    asset = db.data.ledger.find(r => r.parentId === original.id && r.action === 'stamp') ||
      processFile(db, {inspectionId: original.id, owned: true}, 'stamp');
  }
  asset = db.data.ledger.find(r => r.approvedForEvent && r.sha256 === asset.sha256 &&
    Object.keys(origin).every(k => r.origin[k] === origin[k])) || asset;
  const ref = {projectId: project.id, originalId: original.id, assetId: asset.id};
  db.change('compliance_updated', {assetId:asset.id, code:asset.code, approvedForEvent:asset.approvedForEvent},
    {craftProjectId:project.id, assetId:asset.id, buildingId:project.buildingId, activityId:null});
  return {ref,...prepared(db,ref)};
}
