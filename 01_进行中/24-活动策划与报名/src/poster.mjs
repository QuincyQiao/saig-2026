import crypto from 'node:crypto';
import { renderQrGroup } from './qrcode.mjs';

function escapeXml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * 智能中文/英文混合折行，确保任意长度标题在 SVG 中不溢出
 */
function wrapText(text, maxCharsPerLine = 10, maxLines = 3) {
  const str = String(text || '').trim();
  if (!str) return [''];
  const lines = [];
  let current = '';
  let weight = 0;

  for (const ch of str) {
    const chWeight = /[\u4e00-\u9fa5\u3000-\u303f\uff00-\uffef]/.test(ch) ? 1 : 0.56;
    if (weight + chWeight > maxCharsPerLine && current.length > 0) {
      lines.push(current);
      if (lines.length >= maxLines) break;
      current = ch;
      weight = chWeight;
    } else {
      current += ch;
      weight += chWeight;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  // 若文本超长截断末尾补省略号
  const joinedLen = lines.join('').length;
  if (joinedLen < str.length && lines.length > 0) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] = `${last.slice(0, Math.max(1, last.length - 1))}…`;
  }
  return lines;
}

export const POSTER_STYLES = [
  { id: 'magazine', name: '杂志风', desc: '江岸红砖 · 人文刊物排版' },
  { id: 'exhibition', name: '展陈风', desc: '深靛宣纸 · 美术馆特展网格' },
  { id: 'market', name: '市集手绘风', desc: '江风票根 · 朱砂印章市集感' }
];

function renderMagazinePoster(activity, registerUrl) {
  const titleLines = wrapText(activity.title, 9, 3);
  const subtitleLines = wrapText(activity.subtitle || activity.plan?.positioning?.tone || '江岸在地文化雅集', 22, 2);
  const locationLines = wrapText(activity.location, 22, 2);
  const highlights = (activity.plan?.positioning?.highlights || []).slice(0, 2);

  const titleStartY = titleLines.length === 1 ? 565 : titleLines.length === 2 ? 545 : 532;
  const titleSvg = titleLines
    .map(
      (line, i) =>
        `<text x="68" y="${titleStartY + i * 58}" font-family="'Songti SC','STSong','Noto Serif SC','PingFang SC',serif" font-size="46" font-weight="700" fill="#1E1B18" letter-spacing="2">${escapeXml(line)}</text>`
    )
    .join('');

  const subStartY = titleStartY + titleLines.length * 58 + 8;
  const subSvg = subtitleLines
    .map(
      (line, i) =>
        `<text x="68" y="${subStartY + i * 28}" font-family="'PingFang SC','Hiragino Sans GB',sans-serif" font-size="19" fill="#635B53" letter-spacing="1">${escapeXml(line)}</text>`
    )
    .join('');

  const qrGroup = renderQrGroup(registerUrl, { x: 540, y: 822, sizePx: 132, fg: '#1E1B18', bg: '#FFFFFF', quietZone: 2 });

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 750 1050" width="750" height="1050">
  <defs>
    <pattern id="paperGrain" width="24" height="24" patternUnits="userSpaceOnUse">
      <circle cx="4" cy="6" r="0.7" fill="#D9CFC0" opacity="0.45"/>
      <circle cx="18" cy="15" r="0.6" fill="#C9BEB0" opacity="0.35"/>
      <circle cx="11" cy="21" r="0.5" fill="#D9CFC0" opacity="0.3"/>
    </pattern>
    <linearGradient id="brickSky" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#A83C2E"/>
      <stop offset="100%" stop-color="#7E2A20"/>
    </linearGradient>
    <linearGradient id="warmGlow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#F2D7B6" stop-opacity="0.95"/>
      <stop offset="100%" stop-color="#D99B66" stop-opacity="0.35"/>
    </linearGradient>
  </defs>

  <!-- 米白人文纸底 -->
  <rect width="750" height="1050" fill="#FAF7F2"/>
  <rect width="750" height="1050" fill="url(#paperGrain)"/>

  <!-- 杂志双框线 -->
  <rect x="28" y="28" width="694" height="994" fill="none" stroke="#D8CEBF" stroke-width="1.5"/>
  <rect x="36" y="36" width="678" height="978" fill="none" stroke="#E8E0D4" stroke-width="1"/>

  <!-- 顶部刊头 -->
  <text x="68" y="84" font-family="'PingFang SC',sans-serif" font-size="14" font-weight="600" fill="#A83C2E" letter-spacing="4">JIANG&apos;AN CULTURAL JOURNAL · 墨以文化</text>
  <text x="682" y="84" text-anchor="end" font-family="'PingFang SC',sans-serif" font-size="13" fill="#6F675E" letter-spacing="1">NO. ${escapeXml(activity.id.slice(-4).toUpperCase())} / 限额 ${activity.capacity} 席</text>
  <line x1="68" y1="98" x2="682" y2="98" stroke="#264653" stroke-width="1.5"/>

  <!-- 主视觉画幅：老汉口红砖拱窗与江岸暖阳矢量插画 -->
  <g transform="translate(68, 120)">
    <rect width="614" height="352" rx="4" fill="url(#brickSky)"/>
    <!-- 隐约红砖横纹 -->
    <g stroke="#FFFFFF" stroke-opacity="0.09" stroke-width="1">
      <line x1="0" y1="44" x2="614" y2="44"/><line x1="0" y1="88" x2="614" y2="88"/>
      <line x1="0" y1="132" x2="614" y2="132"/><line x1="0" y1="176" x2="614" y2="176"/>
      <line x1="0" y1="220" x2="614" y2="220"/><line x1="0" y1="264" x2="614" y2="264"/>
      <line x1="0" y1="308" x2="614" y2="308"/>
    </g>
    <!-- 落日圆盘 -->
    <circle cx="480" cy="116" r="64" fill="url(#warmGlow)"/>
    <!-- 老里份三联拱窗立面 -->
    <g fill="#FAF7F2" opacity="0.95">
      <path d="M56 352 V176 A56 56 0 0 1 168 176 V352 Z"/>
      <path d="M214 352 V154 A68 68 0 0 1 350 154 V352 Z"/>
      <path d="M396 352 V186 A52 52 0 0 1 500 186 V352 Z"/>
    </g>
    <!-- 拱窗内部靛青窗格线条 -->
    <g stroke="#264653" stroke-width="2" fill="none" opacity="0.72">
      <line x1="112" y1="120" x2="112" y2="352"/><line x1="56" y1="210" x2="168" y2="210"/><line x1="56" y1="276" x2="168" y2="276"/>
      <line x1="282" y1="86" x2="282" y2="352"/><line x1="214" y1="196" x2="350" y2="196"/><line x1="214" y1="268" x2="350" y2="268"/>
      <line x1="448" y1="134" x2="448" y2="352"/><line x1="396" y1="226" x2="500" y2="226"/><line x1="396" y1="288" x2="500" y2="288"/>
    </g>
    <!-- 江水细波纹装饰 -->
    <path d="M0 326 Q76 312 154 326 T308 326 T462 326 T614 326 L614 352 L0 352 Z" fill="#264653" opacity="0.88"/>
    <!-- 视觉右上标签 -->
    <rect x="20" y="20" width="160" height="30" rx="2" fill="#FAF7F2" fill-opacity="0.94"/>
    <text x="100" y="40" text-anchor="middle" font-family="'PingFang SC',sans-serif" font-size="13" font-weight="600" fill="#A83C2E" letter-spacing="2">江岸在地文化体验</text>
  </g>

  <!-- 标题与副标题 -->
  ${titleSvg}
  ${subSvg}

  <!-- 亮点标签条 -->
  <g transform="translate(68, 728)">
    <rect width="84" height="26" rx="3" fill="#264653"/>
    <text x="42" y="18" text-anchor="middle" font-family="'PingFang SC',sans-serif" font-size="13" fill="#FAF7F2">活动亮点</text>
    <text x="98" y="18" font-family="'PingFang SC',sans-serif" font-size="15" fill="#413C37">${escapeXml((highlights[0] || '小规模深度体验，定格江岸城市美学').slice(0, 31))}</text>
  </g>

  <line x1="68" y1="776" x2="682" y2="776" stroke="#D8CEBF" stroke-width="1" stroke-dasharray="4 4"/>

  <!-- 底部信息栏 + 真二维码 -->
  <g transform="translate(68, 804)">
    <text x="0" y="24" font-family="'PingFang SC',sans-serif" font-size="13" font-weight="600" fill="#A83C2E" letter-spacing="2">TIME · 时间</text>
    <text x="0" y="50" font-family="'PingFang SC',sans-serif" font-size="18" font-weight="600" fill="#1E1B18">${escapeXml(activity.dateText)}</text>

    <text x="0" y="90" font-family="'PingFang SC',sans-serif" font-size="13" font-weight="600" fill="#A83C2E" letter-spacing="2">LOCATION · 地点</text>
    ${locationLines
      .map((l, idx) => `<text x="0" y="${116 + idx * 24}" font-family="'PingFang SC',sans-serif" font-size="17" fill="#2E2A26">${escapeXml(l)}</text>`)
      .join('')}

    <!-- 红线合规显式徽标 -->
    <rect x="0" y="156" width="236" height="28" rx="4" fill="#FBEAE7" stroke="#A83C2E" stroke-width="1"/>
    <text x="12" y="175" font-family="'PingFang SC',sans-serif" font-size="12.5" font-weight="600" fill="#A83C2E">🔒 仅限本活动 · 扫码独立报名</text>
  </g>

  <!-- 二维码容器 -->
  <rect x="528" y="810" width="156" height="178" rx="6" fill="#FFFFFF" stroke="#D8CEBF" stroke-width="1.2"/>
  ${qrGroup}
  <text x="606" y="974" text-anchor="middle" font-family="'PingFang SC',sans-serif" font-size="12" font-weight="600" fill="#264653">微信扫码 · 仅限本活动</text>

  <!-- 底部合规角标（《人工智能生成合成内容标识办法》显式标注） -->
  <text x="68" y="1008" font-family="'PingFang SC',sans-serif" font-size="11.5" fill="#7D746B">主办：${escapeXml(activity.host)} ｜ 报名数据独立隔离，不跨活动复用</text>
  <text x="682" y="1008" text-anchor="end" font-family="'PingFang SC',sans-serif" font-size="11.5" fill="#7D746B">AI生成合成内容 · AI辅助排版标识</text>
</svg>`;
}

function renderExhibitionPoster(activity, registerUrl) {
  const titleLines = wrapText(activity.title, 9, 3);
  const subtitleLines = wrapText(activity.subtitle || '江岸文化特展与研学现场', 20, 2);
  const locationLines = wrapText(activity.location, 21, 2);

  const titleStartY = titleLines.length === 1 ? 260 : titleLines.length === 2 ? 235 : 212;
  const titleSvg = titleLines
    .map(
      (line, i) =>
        `<text x="68" y="${titleStartY + i * 62}" font-family="'Songti SC','STSong','PingFang SC',serif" font-size="48" font-weight="700" fill="#FAF7F2" letter-spacing="3">${escapeXml(line)}</text>`
    )
    .join('');

  const qrGroup = renderQrGroup(registerUrl, { x: 546, y: 786, sizePx: 132, fg: '#1F3640', bg: '#FFFFFF', quietZone: 2 });

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 750 1050" width="750" height="1050">
  <!-- 下半米白宣纸 -->
  <rect width="750" height="1050" fill="#FAF7F2"/>
  <!-- 上半深靛青展墙 -->
  <rect width="750" height="540" fill="#1F3640"/>

  <!-- 美术馆透视几何网格线 -->
  <g stroke="#FAF7F2" stroke-opacity="0.12" stroke-width="1" fill="none">
    <line x1="68" y1="0" x2="68" y2="540"/>
    <line x1="682" y1="0" x2="682" y2="540"/>
    <line x1="0" y1="112" x2="750" y2="112"/>
    <line x1="0" y1="450" x2="750" y2="450"/>
    <circle cx="590" cy="276" r="142"/>
    <circle cx="590" cy="276" r="96"/>
    <line x1="448" y1="276" x2="732" y2="276"/>
    <line x1="590" y1="134" x2="590" y2="418"/>
  </g>
  <!-- 靛青展墙上的红砖色几何色块 -->
  <rect x="68" y="64" width="44" height="14" fill="#A83C2E"/>
  <text x="124" y="77" font-family="'PingFang SC',sans-serif" font-size="14" fill="#E6DDD0" letter-spacing="3">${escapeXml(activity.host)} · SPECIAL EVENT</text>
  <text x="682" y="77" text-anchor="end" font-family="'PingFang SC',sans-serif" font-size="13" fill="#B8C8CE">EDITION 2026</text>

  <!-- 主标题 -->
  ${titleSvg}

  <!-- 副标题 -->
  ${subtitleLines
    .map(
      (line, i) =>
        `<text x="68" y="${418 + i * 26}" font-family="'PingFang SC',sans-serif" font-size="18" fill="#D7E2E6" letter-spacing="1">${escapeXml(line)}</text>`
    )
    .join('')}

  <!-- 红砖色分割标尺 -->
  <rect x="0" y="540" width="750" height="10" fill="#A83C2E"/>

  <!-- 展签网格区 -->
  <g transform="translate(68, 594)">
    <text x="0" y="0" font-family="'PingFang SC',sans-serif" font-size="13" font-weight="600" fill="#A83C2E" letter-spacing="3">EXHIBITION BRIEF / 活动导览</text>
    <line x1="0" y1="16" x2="614" y2="16" stroke="#1F3640" stroke-width="1.5"/>

    <text x="0" y="52" font-family="'PingFang SC',sans-serif" font-size="13" fill="#6F675E">时间 SCHEDULE</text>
    <text x="150" y="52" font-family="'PingFang SC',sans-serif" font-size="18" font-weight="600" fill="#1E1B18">${escapeXml(activity.dateText)}</text>
    <line x1="0" y1="72" x2="614" y2="72" stroke="#E0D8CC" stroke-width="1"/>

    <text x="0" y="106" font-family="'PingFang SC',sans-serif" font-size="13" fill="#6F675E">地点 VENUE</text>
    ${locationLines
      .map((l, idx) => `<text x="150" y="${106 + idx * 24}" font-family="'PingFang SC',sans-serif" font-size="17" font-weight="500" fill="#1E1B18">${escapeXml(l)}</text>`)
      .join('')}
    <line x1="0" y1="146" x2="614" y2="146" stroke="#E0D8CC" stroke-width="1"/>

    <text x="0" y="182" font-family="'PingFang SC',sans-serif" font-size="13" fill="#6F675E">规模 CAPACITY</text>
    <text x="150" y="182" font-family="'PingFang SC',sans-serif" font-size="17" fill="#1F3640" font-weight="600">精品小班限额 ${activity.capacity} 席 · 凭码签到</text>
  </g>

  <!-- 左下隐私红线说明盒 -->
  <g transform="translate(68, 818)">
    <rect width="430" height="122" fill="#F2ECE2" stroke="#D7CEC0" stroke-width="1"/>
    <rect width="6" height="122" fill="#A83C2E"/>
    <text x="24" y="34" font-family="'PingFang SC',sans-serif" font-size="15" font-weight="700" fill="#1F3640">仅限本活动报名通道</text>
    <text x="24" y="64" font-family="'PingFang SC',sans-serif" font-size="13.5" fill="#4A453F">扫码填写专属 H5 报名表并确认单次授权</text>
    <text x="24" y="88" font-family="'PingFang SC',sans-serif" font-size="13.5" fill="#4A453F">数据按活动 ID 严格隔离 · 绝不跨活动复用</text>
    <text x="24" y="110" font-family="'PingFang SC',sans-serif" font-size="11.5" fill="#7D746B">SCOPE ID: ${escapeXml(activity.id)}</text>
  </g>

  <!-- 右下真二维码 -->
  <rect x="534" y="774" width="156" height="176" fill="#FFFFFF" stroke="#1F3640" stroke-width="1.5"/>
  ${qrGroup}
  <text x="612" y="938" text-anchor="middle" font-family="'PingFang SC',sans-serif" font-size="12" font-weight="600" fill="#1F3640">扫码报名 · 仅限本活动</text>

  <!-- 底部合规角标 -->
  <line x1="68" y1="984" x2="682" y2="984" stroke="#D8CEBF" stroke-width="1"/>
  <text x="68" y="1012" font-family="'PingFang SC',sans-serif" font-size="11.5" fill="#6F675E">江岸区墨以文化 · 文化活动策划与报名助手</text>
  <text x="682" y="1012" text-anchor="end" font-family="'PingFang SC',sans-serif" font-size="11.5" fill="#6F675E">AI生成合成内容 · AI辅助排版标识</text>
</svg>`;
}

function renderMarketPoster(activity, registerUrl) {
  const titleLines = wrapText(activity.title, 8, 3);
  const subtitleLines = wrapText(activity.subtitle || '江风手作 · 在地烟火雅集', 19, 2);
  const locationLines = wrapText(activity.location, 18, 2);

  const titleStartY = titleLines.length === 1 ? 372 : titleLines.length === 2 ? 344 : 322;
  const titleSvg = titleLines
    .map(
      (line, i) =>
        `<text x="375" y="${titleStartY + i * 62}" text-anchor="middle" font-family="'Songti SC','STSong','PingFang SC',serif" font-size="48" font-weight="700" fill="#2A211B" letter-spacing="3">${escapeXml(line)}</text>`
    )
    .join('');

  const qrGroup = renderQrGroup(registerUrl, { x: 514, y: 742, sizePx: 132, fg: '#2A211B', bg: '#FFFFFF', quietZone: 2 });

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 750 1050" width="750" height="1050">
  <!-- 暖宣纸市集底色 -->
  <rect width="750" height="1050" fill="#F7EFE2"/>

  <!-- 顶部江风彩旗与波浪手绘感纹样 -->
  <path d="M0 0 H750 V168 Q620 202 490 168 T240 168 T0 182 Z" fill="#B23A2B"/>
  <path d="M0 154 Q130 124 260 154 T520 154 T750 144 V178 Q620 212 490 178 T240 178 T0 192 Z" fill="#D98B43" opacity="0.55"/>

  <!-- 装饰圆灯笼与星星点缀 -->
  <g fill="#FAF3E6" opacity="0.9">
    <circle cx="92" cy="76" r="22"/><rect x="84" y="48" width="16" height="6" rx="2"/>
    <circle cx="658" cy="84" r="22"/><rect x="650" y="56" width="16" height="6" rx="2"/>
    <circle cx="152" cy="48" r="4"/><circle cx="598" cy="52" r="4"/>
  </g>
  <text x="375" y="76" text-anchor="middle" font-family="'PingFang SC',sans-serif" font-size="15" font-weight="600" fill="#FAF3E6" letter-spacing="5">${escapeXml(activity.host)}</text>
  <text x="375" y="114" text-anchor="middle" font-family="'Songti SC','PingFang SC',serif" font-size="24" font-weight="700" fill="#FFFDF9" letter-spacing="4">江 岸 烟 火 · 文 化 雅 集 邀 请 券</text>

  <!-- 复古票根主体卡片 -->
  <g>
    <rect x="54" y="218" width="642" height="744" rx="14" fill="#FFFDF9" stroke="#C9B79C" stroke-width="2"/>
    <!-- 票根撕裂线左右半圆缺口 -->
    <circle cx="54" cy="686" r="22" fill="#F7EFE2" stroke="#C9B79C" stroke-width="2"/>
    <circle cx="696" cy="686" r="22" fill="#F7EFE2" stroke="#C9B79C" stroke-width="2"/>
    <!-- 遮盖外框线形成真实缺口 -->
    <rect x="30" y="660" width="24" height="52" fill="#F7EFE2"/>
    <rect x="696" y="660" width="24" height="52" fill="#F7EFE2"/>
    <line x1="86" y1="686" x2="664" y2="686" stroke="#C9B79C" stroke-width="2" stroke-dasharray="8 7"/>
  </g>

  <!-- 朱砂竖印章 -->
  <g transform="translate(612, 248)">
    <rect width="46" height="118" rx="4" fill="none" stroke="#B23A2B" stroke-width="2.5"/>
    <text x="23" y="34" text-anchor="middle" font-family="'Songti SC',serif" font-size="20" font-weight="700" fill="#B23A2B">墨</text>
    <text x="23" y="62" text-anchor="middle" font-family="'Songti SC',serif" font-size="20" font-weight="700" fill="#B23A2B">以</text>
    <text x="23" y="90" text-anchor="middle" font-family="'Songti SC',serif" font-size="20" font-weight="700" fill="#B23A2B">文</text>
    <text x="23" y="110" text-anchor="middle" font-family="'Songti SC',serif" font-size="14" font-weight="700" fill="#B23A2B">化</text>
  </g>

  <!-- 票根内主标题 -->
  ${titleSvg}

  <!-- 副标题胶囊 -->
  <rect x="135" y="514" width="480" height="44" rx="22" fill="#F5E9D6"/>
  <text x="375" y="542" text-anchor="middle" font-family="'PingFang SC',sans-serif" font-size="17" font-weight="500" fill="#7D4E24">${escapeXml(subtitleLines[0] || '')}</text>

  <!-- 手绘波浪装饰线 + 限额标签 -->
  <path d="M180 598 Q228 584 276 598 T372 598 T468 598 T564 598" fill="none" stroke="#264653" stroke-width="2" opacity="0.65"/>
  <text x="375" y="642" text-anchor="middle" font-family="'PingFang SC',sans-serif" font-size="16" font-weight="600" fill="#264653" letter-spacing="2">限额 ${activity.capacity} 席 · 预约留位 · 报满即止</text>

  <!-- 票根下半副联：时间地点 + 真二维码 -->
  <g transform="translate(94, 738)">
    <text x="0" y="22" font-family="'PingFang SC',sans-serif" font-size="13" font-weight="700" fill="#B23A2B">活动时间</text>
    <text x="0" y="48" font-family="'PingFang SC',sans-serif" font-size="17" font-weight="600" fill="#2A211B">${escapeXml(activity.dateText)}</text>

    <text x="0" y="88" font-family="'PingFang SC',sans-serif" font-size="13" font-weight="700" fill="#B23A2B">活动地点</text>
    ${locationLines
      .map((l, idx) => `<text x="0" y="${114 + idx * 24}" font-family="'PingFang SC',sans-serif" font-size="16.5" fill="#2A211B">${escapeXml(l)}</text>`)
      .join('')}

    <rect x="0" y="156" width="268" height="28" rx="14" fill="#FBEAE7" stroke="#B23A2B" stroke-width="1"/>
    <text x="134" y="175" text-anchor="middle" font-family="'PingFang SC',sans-serif" font-size="12.5" font-weight="600" fill="#B23A2B">仅限本活动 · 报名信息不跨活动使用</text>
  </g>

  <rect x="502" y="730" width="156" height="176" rx="8" fill="#FFFFFF" stroke="#C9B79C" stroke-width="1.5"/>
  ${qrGroup}
  <text x="580" y="894" text-anchor="middle" font-family="'PingFang SC',sans-serif" font-size="12" font-weight="600" fill="#B23A2B">扫码领券报名</text>

  <!-- 底部合规角标 -->
  <text x="64" y="1008" font-family="'PingFang SC',sans-serif" font-size="11.5" fill="#7D7062">本海报仅用于「${escapeXml(activity.title.slice(0, 18))}」单次活动宣传</text>
  <text x="686" y="1008" text-anchor="end" font-family="'PingFang SC',sans-serif" font-size="11.5" fill="#7D7062">AI生成合成内容 · AI辅助排版标识</text>
</svg>`;
}

/**
 * 渲染活动海报 SVG（支持 magazine / exhibition / market 三种风格）
 */
export const AIGC_PRODUCER = '江岸区墨以文化·文化活动策划和报名助手';

/**
 * 按《人工智能生成合成内容标识办法》与 GB 45438-2025 同时加：
 * - 显式标识：海报右上角常驻「AI生成」角标 + 底部「AI生成合成内容」文字；
 * - 隐式标识：<metadata> 内 AIGC JSON（Label/ContentProducer/ProduceID 等字段）及根节点 data-aigc 属性。
 */
export function applyAigcLabel(svg, { activityId = '', style = '' } = {}) {
  const produceId = crypto.createHash('sha256').update(`${activityId}:${style}`).digest('hex').slice(0, 16);
  const meta = {
    AIGC: {
      Label: '1',
      ContentProducer: AIGC_PRODUCER,
      ProduceID: produceId,
      ReservedCode1: '',
      ContentPropagator: '',
      PropagateID: '',
      ReservedCode2: ''
    }
  };
  const head =
    `\n  <title>AI生成合成内容 · 活动海报</title>` +
    `\n  <metadata id="aigc-label">${JSON.stringify(meta).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</metadata>`;
  const badge = `
  <!-- 显式 AIGC 标识角标（勿删） -->
  <g id="aigc-explicit-label">
    <rect x="636" y="4" width="108" height="24" rx="4" fill="#1E1B18" fill-opacity="0.82"/>
    <text x="690" y="21" text-anchor="middle" font-family="'PingFang SC',sans-serif" font-size="13" font-weight="600" fill="#FFFFFF" letter-spacing="1">AI生成</text>
  </g>
</svg>`;
  return svg
    .replace(/(<svg [^>]*?)>/, '$1 data-aigc="AI生成合成" role="img" aria-label="AI生成合成的活动海报">')
    .replace(/(<svg [^>]*>)/, `$1${head}`)
    .replace(/<\/svg>\s*$/, badge);
}

export function renderPosterSvg(activity, { style = '', baseUrl = 'http://localhost:8824' } = {}) {
  const chosenStyle = ['magazine', 'exhibition', 'market'].includes(style)
    ? style
    : activity.posterStyle || 'magazine';
  const cleanBase = String(baseUrl || 'http://localhost:8824').replace(/\/+$/, '');
  const registerUrl = `${cleanBase}/register/${encodeURIComponent(activity.id)}`;

  let svg;
  if (chosenStyle === 'exhibition') {
    svg = renderExhibitionPoster(activity, registerUrl);
  } else if (chosenStyle === 'market') {
    svg = renderMarketPoster(activity, registerUrl);
  } else {
    svg = renderMagazinePoster(activity, registerUrl);
  }
  // 二维码所编码的报名地址同时写到根节点属性，便于核对扫码目标（本地为局域网地址，线上为网关子路径）
  svg = svg.replace(/(<svg [^>]*?)>/, (_, head) => `${head} data-register-url="${escapeXml(registerUrl)}">`);
  return applyAigcLabel(svg, { activityId: activity.id, style: chosenStyle });
}
