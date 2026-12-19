// SAIG 2026 #07 - Mobile Street Assist Card Frontend (100% Local Offline)
// Strictly appearance-only with mandatory 22% top head masking & zero identity output.

const $ = (sel) => document.querySelector(sel);

const assistState = {
  sessionId: null,
  card: null,
  cameras: []
};

function escHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

// Physically crops/masks top 22% head zone onto an offscreen canvas so zero head/face pixels are displayed
function buildMaskedAppearanceImage(srcUrl, cropRect, headMasked) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const iw = img.naturalWidth || 400;
        const ih = img.naturalHeight || 500;
        const bx = cropRect ? Math.max(0, cropRect.x * iw) : 0;
        const by = cropRect ? Math.max(0, cropRect.y * ih) : 0;
        const bw = cropRect ? Math.max(24, cropRect.w * iw) : iw;
        const bh = cropRect ? Math.max(24, cropRect.h * ih) : ih;

        // If headMasked is true, crop out top 22% of the target box completely!
        const maskCutRatio = headMasked ? 0.22 : 0;
        const sy = by + bh * maskCutRatio;
        const sh = Math.max(20, bh * (1 - maskCutRatio));

        const outW = 320;
        const bannerH = headMasked ? 28 : 0;
        const bodyH = Math.max(140, Math.min(340, Math.round((outW * sh) / Math.max(1, bw))));
        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = bannerH + bodyH;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#08101c';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        if (headMasked) {
          ctx.fillStyle = '#0f253d';
          ctx.fillRect(0, 0, outW, bannerH);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 3]);
          ctx.beginPath();
          ctx.moveTo(0, bannerH - 1);
          ctx.lineTo(outW, bannerH - 1);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#7dd3fc';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('▲ 顶部22%头部已强裁遮蔽 · 仅余衣着/箱包 ▲', outW / 2, 18);
        }

        ctx.drawImage(img, bx, sy, bw, sh, 0, bannerH, outW, bodyH);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(srcUrl);
      }
    };
    img.onerror = () => resolve(srcUrl);
    img.src = srcUrl;
  });
}

function renderCorridorSvg(card, cameras) {
  const svg = $('#miniCorridorSvg');
  if (!svg || !cameras?.length) return;
  const confirmedSet = new Set((card.confirmedNodes || []).map((n) => n.cameraId));
  const lastCamId = card.lastAppearance?.cameraId;
  const nextCamId = card.predictedRoute?.status==='neighbor-review' ? card.predictedRoute.nextCameraId : null;

  const points = cameras.map((c, idx) => ({
    id: c.id,
    name: c.name,
    x: 44 + idx * 90,
    y: 52
  }));

  let html = `
    <line x1="32" y1="52" x2="328" y2="52" stroke="#d1ddeb" stroke-width="8" stroke-linecap="round" />
  `;

  // Connect confirmed consecutive cameras
  const seqCams = (card.confirmedNodes || []).map((n) => n.cameraId);
  for (let i = 0; i < seqCams.length - 1; i++) {
    const a = points.find((p) => p.id === seqCams[i]);
    const b = points.find((p) => p.id === seqCams[i + 1]);
    if (a && b && a.id !== b.id) {
      html += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#34d399" stroke-width="4" />`;
    }
  }

  // Predicted dashed segment
  const lastPt = points.find((p) => p.id === lastCamId);
  const nextPt = points.find((p) => p.id === nextCamId);
  if (lastPt && nextPt) {
    html += `<line x1="${lastPt.x}" y1="${lastPt.y}" x2="${nextPt.x}" y2="${nextPt.y}" stroke="#f59e0b" stroke-width="3.5" stroke-dasharray="6 4" />`;
    html += `<text x="${(lastPt.x + nextPt.x) / 2}" y="30" text-anchor="middle" fill="#fde68a" font-size="10" font-weight="700">相邻点位，仅供对照</text>`;
  }

  for (const p of points) {
    const isLast = p.id === lastCamId;
    const isConf = confirmedSet.has(p.id);
    const isNext = p.id === nextCamId;
    const fill = isLast ? '#f59e0b' : isConf ? '#10b981' : isNext ? '#38bdf8' : '#334155';
    const ring = isLast ? `<circle cx="${p.x}" cy="${p.y}" r="14" fill="none" stroke="#f59e0b" stroke-width="2" opacity="0.7" />` : '';
    html += `
      ${ring}
      <circle cx="${p.x}" cy="${p.y}" r="9" fill="${fill}" stroke="#08101c" stroke-width="2" />
      <text x="${p.x}" y="80" text-anchor="middle" fill="${isConf || isNext ? '#144680' : '#526980'}" font-size="10" font-weight="700">${escHtml(sceneLabel(p.id))}</text>
      <text x="${p.x}" y="95" text-anchor="middle" fill="#536880" font-size="10">${escHtml(p.name.slice(0, 6))}</text>
    `;
  }
  svg.innerHTML = html;
}

function renderAuditList(auditLog = []) {
  $('#auditCountChip').textContent = `${auditLog.length} 条`;
  $('#assistAuditLog').innerHTML = auditLog
    .map((item) => `
      <div class="audit-item">
        <time>${escHtml(actionTime(item.at))}</time>
        <span>${escHtml(auditText(item))}</span>
      </div>
    `)
    .join('');
}

async function renderAssistView(payload) {
  const { ready, confirmedCount, minRequired, assistCard, sessionSummary, cameras } = payload;
  assistState.sessionId = sessionSummary?.id || assistCard?.sessionId || null;
  assistState.cameras = cameras || [];
  $('#sessionChip').textContent = assistState.sessionId ? '已绑定协查记录' : '未绑定会话';

  if (!ready || !assistCard) {
    assistState.card=null;
    $('#waitingCard').classList.remove('hidden');
    $('#assistContent').classList.add('hidden');
    $('#waitingCard h2').textContent = '等待指挥席确认轨迹点位';
    $('#waitProgressBadge').textContent = `${confirmedCount ?? 0} / ${minRequired ?? 2}`;
    $('#waitingDesc').textContent = `当前会话（${sessionSummary?.anonymousLabel || '未指定'}）已确认 ${confirmedCount ?? 0} 个点位；需在中栏轨迹图确认 ≥2 个点位后生成街面协查卡。`;
    return;
  }

  assistState.card = assistCard;
  $('#waitingCard').classList.add('hidden');
  $('#assistContent').classList.remove('hidden');

  $('#targetLabel').textContent = assistCard.anonymousLabel;
  $('#cardIdChip').textContent = '协查卡 · '+actionTime(assistCard.generatedAt).slice(0,5);
  $('#confirmedBadge').textContent = `已确认 ${assistCard.confirmedCount} 点位`;

  const statusBadge = $('#cardStatusBadge');
  if (assistCard.status === 'intercepted_assist' || assistCard.status === 'item_recovered') {
    statusBadge.classList.add('is-resolved');
    statusBadge.textContent = `✓ ${assistCard.resolutionLabel}`;
  } else {
    statusBadge.classList.remove('is-resolved');
    statusBadge.textContent = '● 街面协查中';
  }

  $('#queryCaption').textContent = assistCard.headMasked ? '参考外观（头部22%强裁遮蔽）' : '目标参考外观（箱包/车辆）';
  $('#lastCapCaption').textContent = assistCard.headMasked ? '末次点位裁片（头部22%遮蔽）' : '末次点位外观裁片';

  // 品牌站：协查卡外观参考换成同场景 AI 摄影示意（原帧框位与照片不对应，不叠框不裁切）；本地保持遮头裁片。
  const plateUrl = file => {
    const key = window.StreetPlate?.traceKey(file);
    return key ? window.StreetPlate.url(key) : '';
  };
  const qPlate = plateUrl(assistCard.queryPreview);
  const lPlate = plateUrl(assistCard.lastAppearance?.imageFile || assistCard.queryPreview);
  if (qPlate || lPlate) {
    $('#queryCaption').textContent = qPlate ? '目标参考外观 · AI合成演练示意' : $('#queryCaption').textContent;
    $('#lastCapCaption').textContent = lPlate ? '末次点位 · AI合成演练示意（指标来自合成参数）' : $('#lastCapCaption').textContent;
  }
  const [maskedQueryUrl, maskedLastUrl] = await Promise.all([
    buildMaskedAppearanceImage(assistCard.queryPreview, null, assistCard.headMasked),
    buildMaskedAppearanceImage(
      assistCard.lastAppearance?.imageFile || assistCard.queryPreview,
      assistCard.lastAppearance?.bbox || null,
      assistCard.headMasked
    )
  ]);
  $('#assistQueryImg').src = qPlate || maskedQueryUrl;
  $('#assistLastImg').src = lPlate || maskedLastUrl;

  const tags = (assistCard.appearanceTags || []).filter((t) => !String(t).includes('头部22%'));
  $('#appearanceTags').innerHTML = [
    ...tags.map((t) => `<span class="tag">${escHtml(t)}</span>`),
    `<span class="tag">${assistCard.headMasked ? '头部22%强制遮蔽' : '纯物品外观特征'}</span>`
  ].join('');

  const last = assistCard.lastAppearance;
  $('#lastPointVal').textContent = last ? `${sceneLabel(last.cameraId)} · ${last.cameraName}` : '--';
  $('#lastTimeVal').textContent = last ? last.timestamp.slice(11) : '--';
  $('#confirmedChainText').textContent = `已确认轨迹链：${sceneLabel(assistCard.confirmedChain || '--')}`;

  const route = assistCard.predictedRoute;
  if (route?.status==='neighbor-review') {
    $('#routeEtaChip').textContent = '相邻参考';
    $('#routeHeadline').textContent = sceneLabel(route.headline);
    $('#routeAdvice').textContent = `${sceneLabel(route.patrolAdvice)}（${route.disclaimer}）`;
  } else {
    $('#routeEtaChip').textContent = '无后续观测';
    $('#routeHeadline').textContent = '仅展示已核对点位';
    $('#routeAdvice').textContent = '尚无可对照的后续点位，不能推断去向和到达时间。';
  }
  renderCorridorSvg(assistCard, cameras);

  const fb = $('#dispositionFeedback');
  for(const el of document.querySelectorAll('#btnInterceptAssist,#btnRecoverItem,#noteInput,#unitInput')) el.disabled=!!assistCard.resolvedAt;
  if (assistCard.resolvedAt) {
    fb.classList.remove('hidden');
    fb.textContent = `✓ 已于 ${actionTime(assistCard.resolvedAt)} 回传【${assistCard.resolutionLabel}】（${assistCard.unitLabel || '街面巡防组'}）${assistCard.resolutionNote ? `：${assistCard.resolutionNote}` : ''}`;
  } else {
    fb.classList.add('hidden');
  }

  renderAuditList(sessionSummary?.auditLog || []);
}

async function loadAssistCard() {
  const params = new URLSearchParams(window.location.search);
  const sid = params.get('session');
  const url = sid ? `/api/sessions/${encodeURIComponent(sid)}/assist` : '/api/assist/latest';
  const res = await fetch(url);
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  await renderAssistView(data);
}

async function submitDisposition(action) {
  if (!assistState.sessionId || !assistState.card || assistState.card.resolvedAt || assistState.sending) return;
  if (!confirm(action==='item_recovered' ? '已现场核对并寻回物品，确认回传？' : '已在现场提供协助，确认回传？')) return;
  assistState.sending = true;
  const btnA = $('#btnInterceptAssist');
  const btnR = $('#btnRecoverItem');
  btnA.disabled = true;
  btnR.disabled = true;
  try {
    const unit = $('#unitInput').value.trim() || '街面巡防组-01';
    const note = $('#noteInput').value.trim();
    const res = await fetch(`/api/sessions/${encodeURIComponent(assistState.sessionId)}/assist-action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, unit, note, cardId:assistState.card.cardId, updatedAt:assistState.card.updatedAt })
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || '回传失败');
    await renderAssistView({
      ready: true,
      confirmedCount: data.assistCard.confirmedCount,
      minRequired: 2,
      assistCard: data.assistCard,
      sessionSummary: {
        id: data.session.id,
        anonymousLabel: data.session.anonymousLabel,
        category: data.session.category,
        headMasked: data.session.headMasked,
        auditLog: data.session.auditLog
      },
      cameras: assistState.cameras
    });
  } catch (err) {
    alert(`回传失败：${messageFor(err)}`);
    await loadAssistCard().catch(()=>{});
  } finally {
    assistState.sending=false;
    btnA.disabled = btnR.disabled = !!assistState.card?.resolvedAt;

  }
}

$('#btnReloadAssist')?.addEventListener('click', () => loadAssistCard().catch((e) => alert(messageFor(e))));
$('#btnInterceptAssist')?.addEventListener('click', () => submitDisposition('intercepted_assist'));
$('#btnRecoverItem')?.addEventListener('click', () => submitDisposition('item_recovered'));

loadAssistCard().catch((err) => {
  $('#waitingCard h2').textContent = '未能同步协查记录';
  $('#waitProgressBadge').textContent = '—';
  $('#waitingCard').classList.remove('hidden');
  $('#waitingDesc').textContent = `加载街面协查卡失败：${messageFor(err)}`;
});

function sceneLabel(value) {
  return String(value??'')
    .replace(/CAM-?(\d+)/gi,'机位 $1')
    .replace(/CAP-?(\d+)/gi,'抓拍 $1')
    .replace(/SEQ-?(\d+)/gi,'序列 $1')
    .replace(/(?:TRK|TRACK)-?(\d+)/gi,'轨迹 $1')
    .replace(/(?:CLUE-07|AST|CARD|ASSIST|SES)-[0-9A-Za-z-]+/g,'本次记录')
    .replace(/(?:IMG|SHOT|FRAME)-?(\d+)/gi,'画面 $1')
    .replace(/no_entry/g,'禁行区').replace(/pedestrian/g,'行人')
    .replace(/non_motor_vehicle/g,'非机动车').replace(/motor_vehicle/g,'机动车')
    .replace(/high_speed_weaving/g,'高速穿行').replace(/(?:non_)?motor_intrusion/g,'进入禁行区')
    .replace(/(\d+)\s*km\/h/gi,'$1 千米/时')
    .replace(/(\d+)\s*m\b/g,'$1 米').replace(/(\d+)\s*s\b/g,'$1 秒')
    .replace(/(\d\d:\d\d:\d\d)\.\d{3}/g,'$1');
}

function auditText(entry) {
  if (entry.action === 'SEARCH_CREATED') {
    return entry.detail?.match(/命中 \d+ 张候选抓拍图/)?.[0] || '完成外观检索，候选点待人工核对';
  }
  if (entry.action === 'ASSIST_CARD_GENERATED') return '已生成协查卡，仅保留人工确认的关联点。';
  if (entry.action === 'PUSH_TO_BOARD_10') return /已实时送达/.test(entry.detail) ? '统一看板已接收合成线索摘要。' : '已在本机保留线索，统一看板尚未回执。';
  return sceneLabel(entry.detail);
}
function messageFor(error){
  const message = String(error?.message || '');
  return /^[\u4e00-\u9fff]/.test(message) && !/(?:[a-z]{3,}|\/|毫秒|引擎)/i.test(message)
    ? message : '连接中断，请刷新核对当前记录后重试。';
}

function actionTime(value) {
  if (!Number.isFinite(Date.parse(value))) return '待核对';
  return new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(new Date(value));
}

// 在没有主站语音服务的独立视图，使用同站展览资料和设备语音。
if (typeof window !== 'undefined' && window.self === window.top &&
    window.location?.pathname?.startsWith('/saig26/') &&
    new URLSearchParams(window.location.search).get('embed') !== '1') {
  const mountExhibitGuide = () => {
    if (window.__SAIG_AI_CHAT_MOUNTED__ || window.SAIG_CHAT_PROFILES) return;
    import('/saig26/ai-chat-profiles.js?v=20261219i').then(() => window.SAIG_CHAT_PROFILES.installGuide()).catch(() => {});
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountExhibitGuide, { once: true });
  else mountExhibitGuide();
}
