// 版次只保存馆藏出处的引用和顺序。两种语言和语音均由同一批摘录重建。
import { check, find, id, now, sha } from './common.mjs';

export function passages(site) {
  return site.sources.filter(s => s.factSummary?.trim() && s.factSummaryEn?.trim())
    .map(s => ({
      key: sha(JSON.stringify([site.id, s.id, s.page, s.doc, s.factSummary, s.factSummaryEn])).slice(0, 24),
      id: s.id, label: s.label || s.doc, page: s.page,
      zh: s.factSummary.trim(), en: s.factSummaryEn.trim()
    }));
}

function assemble(site, keys) {
  const available = passages(site);
  check(Array.isArray(keys) && keys.length > 0 && keys.length <= available.length &&
    new Set(keys).size === keys.length, '请选取不重复的双语史料', 422);
  const refs = keys.map(key => available.find(ref => ref.key === key));
  check(refs.every(Boolean), '引文已变动，请重新核对馆藏出处', 409);
  const compose = lang => [...new Set(refs.map(ref => ref[lang]))].join(lang === 'zh' ? '\n' : ' ');
  return { summary: { zh: compose('zh'), en: compose('en') }, sourceIds: refs.map(r => r.id) };
}

export function publishedCatalog(sites, editions) {
  return sites.map(site => {
    const live = editions.find(e => e.buildingId === site.id)?.published;
    if (!live) return site;
    // A revised source invalidates its dependent edition, never borrow another recording.
    if (!live.keys.every(k => passages(site).some(p => p.key === k))) return site;
    const {summary, sourceIds} = assemble(site, live.keys);
    return {...site, summary, audio: {zh: [], en: []},
      edition: {id: live.id, at: live.at, sourceIds, sourceIndexes: live.keys.map(key=>site.sources.findIndex(s=>passages({id:site.id,sources:[s]})[0]?.key===key)), version: live.version}};
  });
}

export function editor(db, buildingId) {
  const site = find(db.buildings, buildingId);
  const row = db.data.flow.editions.find(e => e.buildingId === buildingId);
  return {buildingId, passages: passages(site), draft: row?.draft || null, published: row?.published || null};
}

export function saveEdition(db, body, publish) {
  const {buildingId} = body;
  const site = find(db.buildings, buildingId);
  const flow = db.data.flow;
  const current = flow.editions.find(e => e.buildingId === buildingId) || {buildingId};
  let next;
  if (publish) {
    check(body.confirmed === true, '须本人核对中英文摘录并确认发布', 422);
    check(current.draft && current.draft.id === body.draftId, '草稿已更新，请重新核对后再发布', 409);
    assemble(site, current.draft.keys);
    next = {buildingId, published: {...current.draft, version: (current.published?.version || 0) + 1, at: now()}};
  } else {
    assemble(site, body.keys);
    check((body.previousId || null) === (current.draft?.id || current.published?.id || null), '版次已更新，请重新打开编辑', 409);
    next = {...current, draft: {keys: body.keys, id: id('edition'), at: now()}};
  }
  db.save('flow', {...flow, editions: [...flow.editions.filter(e => e !== current), next]});
  if (publish) db.change('catalog_published', {buildingId}, {buildingId, craftProjectId: null, assetId: null, activityId: null});
  return {...editor(db, buildingId), building: find(db.buildings, buildingId)};
}
