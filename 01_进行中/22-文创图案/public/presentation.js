/* Human-facing labels. Raw receipts, metadata and downloaded source bytes stay intact. */
(function () {
  'use strict';
  const labels = {
    protected_original_bytes:'原件只读',mark_removal_prohibited:'禁止去除标识',celebrity_or_unauthorized_portrait:'肖像许可待核',
    protected_trademark_ip:'商标或作品权利风险',commercial_stock_unlicensed:'图库授权待核',
    COMPLIANT_PASS:'画面与文件标识齐全', LABEL_REQUIRED:'待补标', ORIGINAL_VERIFIED:'原创待核源', HIGH_RISK_BLOCKED:'高风险拦截',
    AUTO_ALLOW:'自动通过', AUTO_BLOCK:'已拦截', REVIEW:'需复核', AUTO_DECIDED:'已研判', ALLOW_WITH_GUIDE:'可按说明使用',
    HIGH:'高', MEDIUM:'中', LOW:'低', UNVERIFIED:'待核实',
    Label:'生成属性', ContentProducer:'生成服务方', ProduceID:'内容编号', ReservedCode1:'生成预留项',
    ContentPropagator:'传播服务方', PropagateID:'传播编号', ReservedCode2:'传播预留项',
    not_in_verified_archive:'超出已核验档案', missing_field:'档案缺少对应记载', missing_theme:'缺少主题', unknown_building:'未收录建筑',
    print_size:'印刷尺寸不符', missing_vault_evidence:'未登记原件', copyright:'版权风险', label_required:'需要补标',
    manual_review:'请人工核源', capacity:'人数超限', missing_event_detail:'活动要素不齐', venue_conflict:'场地冲突',
    asset_unapproved:'物料未授权', audience_conflict:'人群与场地不符', purpose_violation:'超出报名用途',
    unverified:'未核实', true:'有', false:'无', unknown:'待确认', curator:'策展人', visitor:'游客',
    inspect:'查验', stamp:'补标', postcard:'明信片', tote:'帆布袋', magnet:'冰箱贴', flat:'扁平几何', line:'线稿版画', seal:'纹样印章'
  };
  function text(input) {
    let value = String(input ?? '');
    if (Object.hasOwn(labels,value)) return labels[value];
    return value
      .replace(/七字段 有|七字段完整|国标7字段完整/g,'必填项已检出')
      .replace(/可直接合规发布|可直接发布|合规放行/g,'使用前须核对许可')
      .replace(/(?:gpt(?:[- .]?(?:image|astra|[0-9]+)){0,5}|stable\s*diffusion|midjourney|dall[- ]?e|astra|deepseek|qwen|gemini|kimi|glm|claude|(?:local|fallback)[-\w]+-engine|yizhan-codex|openai|codex)(?:[-._][a-z0-9]+)*/gi,'AI 辅助')
      .replace(/\b\d+(?:\.\d+)?\s*ms\b/gi,'')
      .replace(/(?:SHA[- ]?256[：: ]*)?\b[a-f0-9]{64}\b/gi,'原件指纹已登记')
      .replace(/\b(?:true|false|[a-z]+(?:_[a-z\d]+)+|[A-Z]{3,}_[A-Z_]+)\b/gi, k=>labels[k]||'待核对')
      .replace(/(?:AI 辅助[ ·]*)+(?:AI辅助生成|AI 辅助生成)/g,'AI辅助生成')
      .replace(/(?:AI 辅助[ ·]*){2,}/g,'AI 辅助').replace(/已合规双标 AI 作品/g,'画面角标与文件元数据均已检出').replace(/合规双标/g,'两项标识齐全').trim();
  }
  window.MoyiDisplay = {text};
})();

// 仅在展厅未注入对话时加载同站作品导览，分屏里的子页面共用外层入口。
if (typeof window !== 'undefined' && window.self === window.top &&
    window.location?.pathname?.startsWith('/saig26/') &&
    new URLSearchParams(window.location.search).get('embed') !== '1') {
  const mountExhibitGuide = () => {
    if (document.querySelector('script[src*="/saig26/ai-chat.js"]')) return;
    import('/saig26/ai-chat-profiles.js?v=20261219i').then(() => window.SAIG_CHAT_PROFILES.installGuide()).catch(() => {});
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountExhibitGuide, { once: true });
  else mountExhibitGuide();
}
