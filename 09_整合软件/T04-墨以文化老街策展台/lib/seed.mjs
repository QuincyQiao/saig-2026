import { brief, makeProject } from './craft.mjs';
import { processFile } from './compliance.mjs';
import { lookup, register, seedEvent } from './events.mjs';

export function seed(db) {
  db.reset();
  const examples=[
    ['bagong','红砖窗影','黎黄陂路红砖老里份建筑摄影沙龙','洞庭街巴公房子外集合',16],
    ['wb-jhgbwg','江汉关 · 一刻钟','江汉关百年钟声历史走读','沿江大道江汉关博物馆外集合',24]
  ];
  const projects=examples.map(([buildingId,theme])=>makeProject(brief({buildingId,theme})));
  db.save('projects',projects);
  let first;
  examples.forEach(([buildingId,,title,location,capacity],i)=>{
    const craftProjectId=projects[i].id;
    const asset=processFile(db,{craftProjectId,variant:i?'line':'flat',approvedForEvent:true},'stamp');
    const day=new Date(Date.now()+(7+i)*86400000+8*3600000).toISOString().slice(0,10);
    const event=seedEvent(db,{title,location,capacity,dateText:day+' 14:30',buildingIds:[buildingId],approvedAssetIds:[asset.id]});
    for(const name of (i?['云帆','听澜']:['石榴','浅秋','青桐'])){
      const row=register(db,event,{name,consent:true});
      if(name==='云帆'||name==='石榴')lookup(db,event,row.ticketCode,true);
    }
    first??={buildingId,craftProjectId,assetId:asset.id,activityId:event.id};
  });
  db.change('workspace_updated',{},first);
}
