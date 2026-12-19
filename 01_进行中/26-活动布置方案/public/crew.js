import { pointThumb, toAnalysisPng, board } from './app/draw.js';

const $ = id => document.getElementById(id);
const qs = new URLSearchParams(location.search);
const key = qs.get('k');
let project = qs.get('project'), tasks, target, photo, stream, timer, imageVersion = 0, revision = 0;
const headers = key ? { 'X-Crew-Token': key } : {};
const route = path => './api/t05/' + path + (project ? '?project=' + encodeURIComponent(project) : '');
const esc = value => String(value ?? '').replace(/[<>&"']/g, c => '&#' + c.charCodeAt(0) + ';');
function message(id, text = '') {
  $(id).textContent = text;
  $(id).hidden = !text;
}
function toast(text) {
  clearTimeout(timer);
  message('toast', text);
  timer = setTimeout(() => message('toast'), 3200);
}
async function api(path, body) {
  const r = await fetch(route(path), body ? { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(body) } : { headers });
  const data = await r.json();
  if (!r.ok) throw Error(data.error || '请检查网络后重试');
  return data;
}

function render(data) {
  tasks = data;
  project = data.projectId;
  $('name').textContent = data.projectName;
  $('venue').textContent = [data.venue, data.eventDate, data.variantName].filter(Boolean).join(' · ');
  $('power').textContent = [data.powerSpec, data.powerKw + ' kW', '通道 ' + data.aisleWidth + ' 米'].join(' · ');
  const { done, total } = data.summary;
  $('progress').textContent = '已装好 ' + done + ' / ' + total;
  $('percent').textContent = (total ? Math.round(done / total * 100) : 0) + '%';
  $('bar').max = total || 1;
  $('bar').value = done;
  const group = (title, className, filter) => {
    const rows = data.points.filter(p => filter(p.latestCheckin?.status));
    const buttons = rows.map(p => {
      const last = p.latestCheckin;
      const info = last ? [last.label, last.remark || last.note].filter(Boolean).join(' · ') : p.length + ' × ' + p.depth + ' 米';
      return '<button class="row" data-id="' + esc(p.id) + '"><strong>' + esc(p.id) + '</strong><span>' +
        esc(p.name) + '<small>' + esc(info) + '</small></span><em>' + esc(p.qty + p.unit) +
        '</em><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button>';
    }).join('');
    return '<section class="' + className + '"><h2>' + title + '<span>' + rows.length + '</span></h2>' +
      (buttons ? '<div class="group">' + buttons + '</div>' : '') + '</section>';
  };
  $('groups').innerHTML = total ? group('待安装', 'pending', status => !status) +
    group('需整改', 'repair', status => status === 'missing' || status === 'mismatch') +
    group('已装好', 'done', status => status === 'done') : '<p class="empty">还没有点位，请联系设计师保存施工方案。</p>';
}
async function refresh() {
  const turn = ++revision;
  try {
    const data = await api('crew/tasks');
    if (turn !== revision) return;
    message('message');
    render(data);
  } catch (err) {
    if (turn !== revision) return;
    message('message', err.message);tasks=null;$('groups').replaceChildren();
    $('online').textContent = '连接中断';
    $('online').classList.remove('live');
  }
}
function locate(raw) {
  const value = String(raw).trim().toUpperCase();
  const code = value.match(/(?:^|[^A-Z0-9])(P\d+)(?:$|[^A-Z0-9])/)?.[1] || value;
  const point = tasks?.points.find(p => p.id.toUpperCase() === code);
  if (!point) return toast('未找到该点位，请核对编号');
  target = { point, scene: tasks };
  imageVersion++;
  photo = null;
  const operator = $('operator').value;
  $('work').reset();
  $('operator').value = operator;
  $('submit').disabled = false;
  $('preview').hidden = true;
  $('preview').removeAttribute('src');
  $('point').textContent = point.id + '　' + point.name + ' × ' + point.qty;
  $('dimensions').textContent = '长 ' + point.length + ' · 高 ' + point.width + ' · 深 ' + point.depth +
    ' 米　坐标 X ' + point.x + ' / Y ' + point.y + ' 米';
  message('remark', point.latestCheckin?.remark || point.latestCheckin?.note);
  message('warning');
  $('sheet').showModal();
  $('sheet').scrollTop = 0;
}
$('finder').onsubmit = e => { e.preventDefault(); locate($('code').value); };
$('groups').onclick = e => {
  const row = e.target.closest('button');
  if (row) locate(row.dataset.id);
};
$('scan').onclick = () => window.SaigQrScanner.open({ title: '扫点位码', placeholder: '手动输入 P01', onScan: locate });
$('close').onclick = () => $('sheet').close();

async function compress(e) {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = '';
  const turn = ++imageVersion;
  const url = URL.createObjectURL(file);
  $('submit').disabled = true;
  photo = null;
  $('preview').hidden = true;
  message('warning');
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (turn !== imageVersion) return;
    const ratio = Math.min(1, 1920 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = board(Math.round(image.naturalWidth * ratio), Math.round(image.naturalHeight * ratio));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    photo = { idempotencyKey:globalThis.crypto?.randomUUID?.()||String(Date.now())+Math.random(),photo: canvas.toDataURL('image/jpeg', 0.84) };
    const ref = pointThumb(target.scene, target.point, 320, 240);
    photo.photo160 = toAnalysisPng(canvas);
    photo.ref160 = toAnalysisPng(ref);
    $('preview').src = photo.photo;
    $('preview').hidden = false;
  } catch {
    if (turn === imageVersion) { photo = null; message('warning', '图片处理失败，请重新拍照或选择其他图片'); }
  } finally {
    URL.revokeObjectURL(url);
    if (turn === imageVersion) $('submit').disabled = false;
  }
}
$('camera').onchange = $('album').onchange = compress;
$('work').onsubmit = async e => {
  e.preventDefault();
  if(!$('operator').value.trim())return message('warning','请填写实际打卡人')
  if (!photo) return message('warning', '请先拍照或从相册选择现场照片');
  if ($('submit').disabled) return;
  $('submit').disabled = true;
  $('close').disabled = true;
  $('submit').textContent = '提交中…';
  try {
    const { point, scene } = target;
    const { record } = await api('checkins', { pointId: point.id,revisionKey:scene.revisionKey, variant: scene.variantId, realPhoto: true, ...photo,
      manualStatus: $('work').elements.status.value, note: $('note').value, operatorName: $('operator').value });
    $('sheet').close();
    $('code').value = '';
    toast(point.id + ' 已提交 · ' + record.label);
    await refresh();
  } catch (err) { message('warning', err.message); }
  finally {
    $('submit').textContent = '提交打卡';
    $('submit').disabled = false;
    $('close').disabled = false;
  }
};

async function connect() {
  await refresh();
  if (!window.EventSource || !project) {
    $('online').textContent = '定时更新';
    setInterval(refresh, 5000);
    return;
  }
  stream = new EventSource(route('checkins/events') + (key ? '&k=' + encodeURIComponent(key) : ''));
  stream.onopen = () => { $('online').textContent = '实时同步'; $('online').classList.add('live'); refresh(); };
  stream.addEventListener('checkin_updated', refresh);
  stream.onerror = () => {
    $('online').textContent = '重新连接中';
    $('online').classList.remove('live');
    refresh();
  };
}
connect();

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
