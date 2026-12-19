(function(){
  const actions={
    raw_sensitive_credential_detected:'含敏感凭据',excessive_pii_collection:'信息采集超出需要',
    excessive_pii_id_card:'请勿收集证件信息',excessive_pii_bank_card:'请勿收集银行卡信息',
    excessive_pii_other:'请移除无关个人信息',third_party_export_blocked:'已阻止转交第三方',
    cross_activity_reuse_blocked:'已阻止跨场复用',secondary_marketing_redline:'禁止二次营销',
    reminder_secondary_marketing:'请从提醒中移除营销内容',registration_over_capacity:'报名超过名额',
    venue_capacity_overload:'人数超过场地容量',venue_schedule_overlap:'场地时段冲突',
    staff_schedule_overlap:'工作人员排班冲突',schedule_weekday_mismatch:'日期与星期不符',
    schedule_invalid_range:'起止时间有误',crowd_schedule_intensity_conflict:'请核对活动强度与人群',
    outdoor_extreme_weather_no_backup:'恶劣天气缺少备选方案',absolute_superlative_words:'请修改绝对化表述',
    false_guarantee_claim:'请移除无依据的保证',missing_ai_disclosure:'请补充 AI 标识',
    fix_required:'待修改',EVENT_APPROVED:'核查通过',CONFLICT_ADJUST_NEEDED:'冲突需调整',
    COPY_FIX_REQUIRED:'文案需修改',REDLINE_BLOCKED:'已拦截',
    REGISTERED:'完成本场登记',CHECKED_IN:'已完成签到',CHECK_IN_REVOKED:'撤销本场签到',
    REMINDER_DISPATCHED:'已写入票内通知',REGISTRATION_ACCEPTED:'已创建本场电子票',
    ACTIVITY_CREATED:'已创建活动',PUBLISHED:'主办方确认发布',SCOPED_EXPORT_ALLOWED:'已导出本场核验单',
    SECONDARY_MARKETING_BLOCKED:'已拒绝营销用途',CAPACITY_FULL:'名额已满',CONSENT_REQUIRED:'缺少本人授权',
    CHECKIN_IMPORTED:'已导入本场签到记录',CROSS_ACTIVITY_ACCESS_DENIED:'已拒绝跨场访问',DUPLICATE_REGISTRATION:'重复报名'
  };
  function text(value){
    const raw=String(value??'');
    return Object.hasOwn(actions,raw)?actions[raw]:window.SaigDialog.plain(raw).replace(/\b(?:local-plan-engine|local-event-engine|local-[a-z-]+-engine|saig-gateway|model_source|scopeToken|latency_ms|gpt[-.\w]*|deepseek[-.\w]*)\b/ig,'活动助手')
      .replace(/\b(?:[a-z]+_)+[a-z_]+\b/gi,'本场记录').replace(/(?:\d+(?:\.\d+)?\s*ms|[a-f0-9]{64})\b/gi,'');
  }
  window.MoyiDisplay={text,actions};
})();
