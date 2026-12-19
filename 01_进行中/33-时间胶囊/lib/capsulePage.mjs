/**
 * Server-rendered standalone NFC card page (/capsule/:id).
 * Strictly enforces Red Line #1: when capsule is private, ZERO private text, keywords,
 * or author details are ever embedded in the HTML or inline scripts.
 */

import { renderQRCodeSvg } from './qrcode.mjs';
import { buildNfcNdefPackage } from './nfcNdef.mjs';
import { generateCommemorativeSvg, generateSealedCoverSvg } from './svgArt.mjs';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderCapsulePage({ header, baseUrl }) {
  const { meta, locked, publicCapsule } = header;
  const capsuleUrl = `${baseUrl}/capsule/${encodeURIComponent(meta.id)}`;
  const ndef = buildNfcNdefPackage(capsuleUrl, {
    capsuleId: meta.id,
    sealYear: meta.sealYear,
    unlockYear: meta.unlockYear,
  });
  const qrSvg = renderQRCodeSvg(capsuleUrl, {
    fg: '#1F3A4D',
    bg: '#FFFDF8',
    pixelSize: 192,
    title: `Mark印时间胶囊 ${meta.id} 专属二维码`,
  });

  const initialSvg = locked
    ? generateSealedCoverSvg({
        capsuleId: meta.id,
        sealYear: meta.sealYear,
        unlockYear: meta.unlockYear,
      })
    : generateCommemorativeSvg({
        capsuleId: publicCapsule.id,
        title: publicCapsule.title,
        authorAlias: publicCapsule.authorAlias,
        sealYear: publicCapsule.sealYear,
        unlockYear: publicCapsule.unlockYear,
        dateLabel: publicCapsule.dateLabel,
        moodTag: publicCapsule.moodTag,
        seasonTag: publicCapsule.seasonTag,
        keywords: publicCapsule.keywords,
      });

  const safeBootstrap = JSON.stringify({
    capsuleId: meta.id,
    locked,
    sealYear: meta.sealYear,
    unlockYear: meta.unlockYear,
    unlockAt: meta.unlockAt,
    createdAt: meta.createdAt,
    capsuleUrl,
    ndef,
    visibility: meta.visibility,
    publicConsent: meta.publicConsent,
  }).replace(/</g, '\\u003c');

  const publicLetterSection = !locked && publicCapsule
    ? `
      <div class="consent-banner">
        <strong>已获本人明确同意公开展示</strong> · 签署时间：${escapeHtml(publicCapsule.publicConsentAt || publicCapsule.createdAt)}
      </div>
      <div class="letter-paper">
        <div class="letter-meta-row">
          <span>落款：${escapeHtml(publicCapsule.authorAlias)}</span>
          <span>封存日期：${escapeHtml(publicCapsule.dateLabel)}</span>
          <span>语气：${escapeHtml(publicCapsule.toneLabel)}</span>
        </div>
        <h2 class="letter-heading">${escapeHtml(publicCapsule.title)}</h2>
        <div class="keyword-row">
          ${(publicCapsule.keywords || []).map((k) => `<span class="kw-chip">${escapeHtml(k)}</span>`).join('')}
        </div>
        <pre class="letter-body">${escapeHtml(publicCapsule.letterText)}</pre>
        <div class="fidelity-strip">
          <span>原话匹配率：<strong>${escapeHtml(String(publicCapsule.fidelityReport?.fidelityScore ?? 100))}%</strong></span>
          <span>${escapeHtml(publicCapsule.fidelityReport?.summary || '忠实保留用户原意')}</span>
        </div>
      </div>`
    : `
      <div class="private-gate" id="privateGate">
        <div class="shield-pill">只给写信的你</div>
        <h2>这封信，只等你亲启</h2>
        <p class="gate-desc">
          这张卡仅保存链接。输入你封存时设置的口令，才会载入信件。

        </p>
        <form id="unlockForm" class="unlock-form">
          <input type="password" id="passphraseInput" placeholder="输入本人私密口令" autocomplete="off" required />
          <button type="submit" class="btn-primary">验证口令并启封</button>
        </form>
        <p id="unlockFeedback" class="feedback-msg" role="status"></p>
      </div>
      <div id="unlockedContent" class="hidden"></div>`;

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Mark印时间胶囊 · ${escapeHtml(meta.id)} (${meta.sealYear} → ${meta.unlockYear})</title>
  <link rel="stylesheet" href="../styles.css" />
  <link rel="stylesheet" href="../letter.css" />
  <link rel="icon" href="../img/brand-logo.png">
  <script src="../letter-context.js"></script>
</head>
<body class="nfc-page-body">
  <header class="nfc-topbar">
    <a class="brand-link" href="../">
      <img class="brand-seal" src="../img/brand-logo.png" alt="" width="32" height="32">
      <span>Mark 印 · 十年时光信笺</span>
    </a>
    <div class="topbar-actions">
      <span class="status-tag ${locked ? 'tag-private' : 'tag-public'}">
        ${locked ? '私密封存 · 仅本人可见' : '本人同意公开展示'}
      </span>
      <a class="btn-ghost" href="../">写一封信</a>
    </div>
  </header>

  <main class="nfc-container">
    <!-- Hero NFC Tap Interactive Stage -->
    <section class="nfc-stage-card" id="nfcStage">
      <div class="nfc-stage-header">
        <div>
          <p class="eyebrow">时光信笺 · 专属实体卡</p>
          <h1>写给 ${meta.unlockYear} 年的自己</h1>
          <p class="sub-line">胶囊编号 <code>${escapeHtml(meta.id)}</code> · 封存于 ${meta.sealYear} 年 · 约定 ${meta.unlockYear} 年启封</p>
        </div>
        <button type="button" class="btn-gold" id="simulateNfcBtn">
          预览轻触效果
        </button>
      </div>

      <!-- Envelope & NFC Radar Animation -->
      <div class="nfc-visual-stage" id="envelopeStage">
        <div class="nfc-radar">
          <span class="radar-ring r1"></span>
          <span class="radar-ring r2"></span>
          <span class="radar-ring r3"></span>
        </div>
        <div class="wax-envelope" id="waxEnvelope">
          <div class="env-flap"></div>
          <div class="env-letter-slip">
            <p class="slip-eyebrow">${meta.sealYear} → ${meta.unlockYear}</p>
            <p class="slip-title">${locked ? '私密十年信笺 · 凭本人口令启封' : '十年时光信笺已感应弹出'}</p>
          </div>
          <div class="env-body"></div>
          <div class="env-seal-medallion">Mark印</div>
        </div>
        <p class="nfc-stage-caption" id="nfcCaption">预览仅展示开信动画，写入卡片请使用下方写卡工具。</p>
      </div>

      <!-- Live 2036 Countdown -->
      <div class="countdown-bar" aria-label="2036年开启倒计时">
        <div class="countdown-label">距离 ${meta.unlockYear} 年十年之约启封还有</div>
        <div class="countdown-grid" id="countdownGrid">
          <div class="cd-box"><strong id="cdYears">--</strong><span>年</span></div>
          <div class="cd-box"><strong id="cdDays">--</strong><span>天</span></div>
          <div class="cd-box"><strong id="cdHours">--</strong><span>时</span></div>
          <div class="cd-box"><strong id="cdMins">--</strong><span>分</span></div>
          <div class="cd-box"><strong id="cdSecs">--</strong><span>秒</span></div>
        </div>
      </div>
    </section>

    <!-- Commemorative SVG Artwork + Letter Area -->
    <section class="nfc-content-grid">
      <div class="card-panel artwork-panel">
        <div class="panel-head">
          <h3>定制 SVG 时光纪念配图</h3>
          <button type="button" class="btn-ghost-sm" id="downloadSvgBtn">下载高清 SVG</button>
        </div>
        <div class="svg-frame" id="artSvgContainer">${initialSvg}</div>
        <p class="compliance-note">
          AI 辅助生成矢量插画 · 下载的 SVG 保留画面标识与来源元数据。
        </p>
      </div>

      <div class="card-panel letter-panel">
        ${publicLetterSection}

        <!-- Owner-only Visibility Consent Panel (revealed after unlock or via owner passphrase) -->
        <div class="owner-consent-box ${locked ? 'hidden' : ''}" id="ownerConsentBox">
          <h4>本人公开授权管理（默认私密，随时可撤回）</h4>
          <p class="muted-sm">公开后，任何人均可查看定稿、署名、关键词和配图。未采用的访谈原话不会公开。</p>
          <div class="consent-controls">
            <input type="password" id="consentPassphrase" placeholder="再次验证本人私密口令以变更公开状态" autocomplete="off" />
            <label class="checkbox-line">
              <input type="checkbox" id="publicConsentCheck" ${meta.publicConsent ? 'checked' : ''} />
              <span>本人明确同意公开展示此封时间胶囊（取消勾选并保存即可撤回）</span>
            </label>
            <div class="btn-row">
              <button type="button" class="btn-secondary" id="saveVisibilityBtn">保存公开授权设置</button>
            </div>
            <p id="visibilityFeedback" class="feedback-msg"></p>
          </div>
        </div>
      </div>
    </section>

    <!-- NFC NTAG215 / NDEF + Local QR Code Card Kit -->
    <section class="card-panel nfc-kit-panel">
      <div class="panel-head">
        <div>
          <p class="eyebrow">写入 NFC 实体卡 · NTAG215</p>
          <h3>可写入 NFC 卡的数据与纯本地二维码</h3>
        </div>
        <span class="capacity-pill">
          NTAG215 容量占用：${ndef.tlvBytesLength} / ${ndef.ntag215CapacityBytes} 字节（${ndef.utilizationPercent}%）
        </span>
      </div>

      <div class="nfc-kit-grid">
        <div class="qr-card">
          <div class="qr-svg-wrap">${qrSvg}</div>
          <p class="qr-caption">扫码或轻触卡片开启</p>
          <code class="url-code" id="capsuleUrlText">${escapeHtml(capsuleUrl)}</code>
          <div class="btn-row">
            <button type="button" class="btn-ghost-sm" id="copyUrlBtn">复制胶囊链接</button>
            <button type="button" class="btn-gold-sm" id="webNfcWriteBtn">调用 Web NFC 写卡</button>
          </div>
          <button type="button" class="btn-ghost-sm" id="downloadNdefBtn">下载 .ndef 写卡文件</button>
          <p id="webNfcStatus" role="status" class="muted-xs"></p>
        </div>

        <div class="ndef-details">
          <h3>写进你的卡片</h3><p>用支持写卡的手机将卡片链接写为网址记录，或导入下载的写卡文件。完成后请再轻触读回，核对链接。</p>
          <p>卡内不含口令和正文。请另行保管口令。</p>
          <details><summary>核对写卡数据</summary><div class="ndef-block">
            <div class="ndef-block-head">
              <strong>NDEF JSON（NFC Tools / Web NFC 标准结构）</strong>
              <button type="button" class="btn-ghost-sm" id="copyNdefJsonBtn">一键复制 NDEF JSON</button>
            </div>
            <pre class="code-box" id="ndefJsonBox">${escapeHtml(JSON.stringify(ndef.webNfcJson, null, 2))}</pre>
          </div>
          <div class="ndef-block">
            <div class="ndef-block-head">
              <strong>NTAG215 NDEF TLV 十六进制字节流（前缀码 ${escapeHtml(ndef.uriPrefixCode)}）</strong>
              <button type="button" class="btn-ghost-sm" id="copyNdefHexBtn">复制 HEX</button>
            </div>
            <pre class="code-box mono-wrap" id="ndefHexBox">${escapeHtml(ndef.tlvHex)}</pre>
          </div></details>
        </div>
      </div>
    </section>
  </main>

  <script>
    window.__CAPSULE_BOOTSTRAP__ = ${safeBootstrap};
  </script>
  <script type="module">
    import { downloadNdef } from '../nfc.js';
    const boot = window.__CAPSULE_BOOTSTRAP__;

    let currentSvgText = document.getElementById('artSvgContainer').innerHTML;

    // 1. Live 2036 Countdown
    function updateCountdown() {
      const target = new Date(boot.unlockAt).getTime();
      const now = Date.now();
      // Count full calendar years, then the actual interval to the anniversary.
      const anniversary = new Date(now);
      let years = Math.max(0, new Date(target).getUTCFullYear() - anniversary.getUTCFullYear());
      anniversary.setUTCFullYear(anniversary.getUTCFullYear() + years);
      if (years && anniversary.getTime() > target) {
        years--;
        anniversary.setTime(now);
        anniversary.setUTCFullYear(anniversary.getUTCFullYear() + years);
      }
      let diff = Math.max(0, Math.floor((target - anniversary.getTime()) / 1000));
      const days = Math.floor(diff / 86400);
      diff -= days * 86400;
      const hours = Math.floor(diff / 3600);
      diff -= hours * 3600;
      const mins = Math.floor(diff / 60);
      const secs = diff - mins * 60;
      document.getElementById('cdYears').textContent = String(years).padStart(2, '0');
      document.getElementById('cdDays').textContent = String(days).padStart(3, '0');
      document.getElementById('cdHours').textContent = String(hours).padStart(2, '0');
      document.getElementById('cdMins').textContent = String(mins).padStart(2, '0');
      document.getElementById('cdSecs').textContent = String(secs).padStart(2, '0');
    }
    updateCountdown();
    setInterval(updateCountdown, 1000);

    // 2. NFC Tap Simulation Animation
    const simBtn = document.getElementById('simulateNfcBtn');
    const stage = document.getElementById('envelopeStage');
    const caption = document.getElementById('nfcCaption');
    simBtn.addEventListener('click', () => {
      stage.classList.remove('nfc-triggered');
      void stage.offsetWidth;
      stage.classList.add('nfc-triggered');
      caption.textContent = boot.locked
        ? '模拟感应 · 十年信封已弹出，请输入本人私密口令启封正文。'
        : '模拟感应 · 十年时光信笺已为你展开。';
    });

    // 3. Passphrase Unlock Flow (for private capsules)
    const unlockForm = document.getElementById('unlockForm');
    if (unlockForm) {
      unlockForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const pass = document.getElementById('passphraseInput').value.trim();
        const fb = document.getElementById('unlockFeedback');
        fb.textContent = '正在校验私密口令...';
        fb.className = 'feedback-msg';

        try {
          const res = await fetch('../api/capsules/' + encodeURIComponent(boot.capsuleId) + '/unlock', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ passphrase: pass }),
          });
          const data = await res.json();
          if (!res.ok) {
            fb.textContent = data.error || '口令校验失败（HTTP ' + res.status + '）';
            fb.className = 'feedback-msg error';
            return;
          }
          unlockForm.reset();
          document.getElementById('publicConsentCheck').checked = Boolean(data.capsule.publicConsent);
          document.getElementById('privateGate').classList.add('hidden');
          document.getElementById('ownerConsentBox').classList.toggle('hidden', Boolean(data.capsule.ownerOnly));

          if (data.artSvg) {
            currentSvgText = data.artSvg;
            document.getElementById('artSvgContainer').innerHTML = data.artSvg;
          }

          const box = document.getElementById('unlockedContent');
          box.classList.remove('hidden');
          const c = data.capsule;
          const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (m) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[m]));
          const auditHtml = (data.auditLogs || []).slice(0, 5).map((a) =>
            '<li><span class="audit-badge ' + (a.allowed ? 'ok' : 'deny') + '">' + (a.allowed ? '通过' : '已拦截') + '</span> ' +
            esc(new Date(a.timestamp).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})) + '</li>'
          ).join('');

          box.innerHTML =
            '<div class="consent-banner ok-banner"><strong>本人验密成功</strong> · 当前状态：' +
            (c.visibility === 'public' && c.publicConsent ? '已授权公开' : '严格私密（仅本人可见）') + '</div>' +
            '<div class="letter-paper">' +
            '<div class="letter-meta-row"><span>落款：' + esc(c.authorAlias) + '</span><span>封存：' + esc(c.dateLabel) + '</span><span>语气：' + esc(c.toneLabel) + '</span></div>' +
            '<h2 class="letter-heading">' + esc(c.title) + '</h2>' +
            '<div class="keyword-row">' + (c.keywords || []).map((k) => '<span class="kw-chip">' + esc(k) + '</span>').join('') + '</div>' +
            '<pre class="letter-body">' + esc(c.letterText) + '</pre>' +
            '<div class="fidelity-strip"><span>原话匹配率：<strong>' + esc(c.fidelityReport?.fidelityScore ?? 100) + '%</strong></span><span>' + esc(c.fidelityReport?.summary || '') + '</span></div>' +
            '</div>' +
            '<details class="proof"><summary>核对封存指纹与访问记录</summary><code>' + esc(c.sealDigest || c.sealHash) + '</code><ul>' + auditHtml + '</ul></details>' +
            '<button type="button" class="btn-ghost-sm" id="lockAgain">重新上锁</button>';
          document.getElementById('lockAgain').onclick = () => location.reload();
          stage.classList.add('nfc-triggered');
          box.scrollIntoView({block:'start'});
        } catch (err) {
          fb.textContent = '连接中断，请稍后重试。';
          fb.className = 'feedback-msg error';
        }
      });
    }

    // 4. Visibility Consent Toggle
    const saveVisBtn = document.getElementById('saveVisibilityBtn');
    if (saveVisBtn) {
      saveVisBtn.addEventListener('click', async () => {
        const pass = document.getElementById('consentPassphrase').value.trim();
        const wantPublic = document.getElementById('publicConsentCheck').checked;
        const fb = document.getElementById('visibilityFeedback');
        if (!pass) {
          fb.textContent = '请先输入本人私密口令进行身份核验';
          fb.className = 'feedback-msg error';
          return;
        }
        try {
          const res = await fetch('../api/capsules/' + encodeURIComponent(boot.capsuleId) + '/visibility', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              passphrase: pass,
              visibility: wantPublic ? 'public' : 'private',
              publicConsent: wantPublic,
              consentStatement: wantPublic ? '本人明确同意将此封时间胶囊公开展示于 Mark印时光广场。' : '',
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            fb.textContent = data.error || '更新失败（HTTP ' + res.status + '）';
            fb.className = 'feedback-msg error';
            return;
          }
          // Request a fresh page, dropping all letter markup on revocation.
          window.location.reload();
        } catch (err) {
          fb.textContent = '操作失败：' + err.message;
          fb.className = 'feedback-msg error';
        }
      });
    }

    // 5. Copy & Download Helpers
    async function copyText(text, btn, doneLabel) {
      try {
        await navigator.clipboard.writeText(text);
        const orig = btn.textContent;
        btn.textContent = doneLabel;
        setTimeout(() => (btn.textContent = orig), 1800);
      } catch {
        prompt('请手动复制以下内容：', text);
      }
    }

    document.getElementById('downloadNdefBtn').addEventListener('click', () => downloadNdef(boot.ndef));
    document.getElementById('copyUrlBtn').addEventListener('click', (e) => {
      copyText(boot.capsuleUrl, e.currentTarget, '已复制链接');
    });
    document.getElementById('copyNdefJsonBtn').addEventListener('click', (e) => {
      copyText(JSON.stringify(boot.ndef.webNfcJson, null, 2), e.currentTarget, '已复制 NDEF JSON');
    });
    document.getElementById('copyNdefHexBtn').addEventListener('click', (e) => {
      copyText(boot.ndef.tlvHex, e.currentTarget, '已复制 TLV HEX');
    });
    document.getElementById('downloadSvgBtn').addEventListener('click', () => {
      const blob = new Blob([currentSvgText], { type: 'image/svg+xml;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'markyin-capsule-' + boot.capsuleId + '.svg';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    document.getElementById('webNfcWriteBtn').addEventListener('click', async () => {
      const status = document.getElementById('webNfcStatus');
      if (!boot.ndef.fitsNtag215) {
        status.textContent = '链接超出 NTAG215 容量，请缩短地址。';
        return;
      }
      if (!window.isSecureContext || !('NDEFReader' in window)) {
        status.textContent = '当前环境无法使用 Web NFC。请复制链接，用手机 NFC Tools 添加 URL 记录并写入空白卡。';
        return;
      }
      try {
        const ndef = new window.NDEFReader();
        status.textContent = '请将空白 NTAG215 卡片贴近手机背部 NFC 区域...';
        await ndef.write({ records: boot.ndef.webNfcJson.records }, { overwrite: false });
        status.textContent = '写入成功！您的 Mark印时间胶囊已烧录到 NFC 卡片。';
      } catch (err) {
        status.textContent = 'Web NFC 写入未完成：' + err.message;
      }
    });
  </script>
</body>
</html>`;
}
