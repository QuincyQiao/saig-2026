// 墨以文化 · 以 1120 × 840 的底片坐标排版，显示与导出共用同一块画布。
(function () {
  'use strict';

  const W = 1120, H = 840;
  const serif = '"Songti SC", STSong, "Noto Serif SC", "Source Han Serif SC", serif';
  const ink = '#302d25';
  const products = { postcard: '明信片', tote: '帆布袋', magnet: '冰箱贴' };
  const styles = { line: '线稿版画', flat: '扁平几何', seal: '纹样印章' };
  const blanks = new Map();

  function formatCaption(theme, styleName) {
    const title = theme.trim().replace(/\s+([，。！？；：、])/gu, '$1');
    return title + (/[，。！？；：、]$/u.test(title) ? '· ' : ' · ') + styleName;
  }

  function loadImage(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('打样图片加载失败，请重新选择纹样'));
      img.src = url;
    });
  }

  function blank(product) {
    if (!blanks.has(product)) {
      const photo = loadImage(`./img/mockups/mockup-${product}.jpg`);
      blanks.set(product, photo);
      photo.catch(() => blanks.delete(product));
    }
    return blanks.get(product);
  }

  async function artwork(project, variant, artUrl) {
    const v = project.variants?.find(item => item.id === variant);
    const base = `api/craft/projects/${encodeURIComponent(project.id)}`;
    try {
      const img = await loadImage(artUrl || v?.artUrl || `${base}/art/${variant}`);
      return { img, x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
    } catch {
      // /svg/:variant 是含出血和题签的明信片稿，只取其中的画心。
      const img = await loadImage(v?.svgUrl || `${base}/svg/${variant}`);
      const dx = img.naturalWidth / 154, dy = img.naturalHeight / 106;
      return { img, x: 9.5 * dx, y: 8.8 * dy, w: 135 * dx, h: 79.7 * dy };
    }
  }

  function print(ctx, art, x, y, w, h, opacity) {
    const scale = Math.max(w / art.w, h / art.h);
    const sw = w / scale, sh = h / scale;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = opacity;
    ctx.drawImage(art.img, art.x + (art.w - sw) / 2, art.y + (art.h - sh) / 2, sw, sh, x, y, w, h);
    ctx.restore();
  }

  function badge(ctx, right, cy, size) {
    ctx.save();
    ctx.font = `500 ${size}px "PingFang SC", "Noto Sans SC", sans-serif`;
    const text = 'AI辅助生成';
    const w = ctx.measureText(text).width + size * 1.6, h = size * 1.9;
    ctx.beginPath();
    ctx.roundRect(right - w, cy - h / 2, w, h, h * 0.19);
    ctx.fillStyle = 'rgba(28,38,35,0.79)';
    ctx.fill();
    ctx.fillStyle = '#fffcf3';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, right - w / 2, cy + 0.5);
    ctx.restore();
    return right - w;
  }

  function caption(ctx, project, styleName, x, y, w, tote) {
    const r = tote ? 4.2 : 5.5;
    const end = badge(ctx, x + w, y, tote ? 13 : 16);
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    (project.palette || project.motif?.palette || ['#983524', '#d49d54', '#303d3c']).slice(0, 3).forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x + r + i * 3 * r, y, r, 0, Math.PI * 2);
      ctx.fill();
    });
    const left = x + 10 * r;
    ctx.font = `600 ${tote ? 18 : 21}px ${serif}`;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = ink;
    const chars = Array.from(project.theme.trim());
    let text = formatCaption(project.theme, styleName);
    while (chars.length && ctx.measureText(text).width > end - left - 16) {
      chars.pop();
      text = formatCaption(chars.join('') + '…', styleName);
    }
    ctx.fillText(text, left, y);
    ctx.restore();
  }

  function tote(ctx, art, project, styleName) {
    const x = W * 0.295, y = H * 0.440, w = W * 0.390, h = H * 0.370;
    print(ctx, art, x, y, w, h, 0.90);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(63,46,25,0.5)';
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    caption(ctx, project, styleName, x, y + h + 43, w, true);
  }

  function magnet(ctx, art) {
    const x = W * 0.1170, y = H * 0.1726, w = W * 0.7640, h = H * 0.6274;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, W * 0.030);
    ctx.clip();
    print(ctx, art, x, y, w, h, 0.94);
    const glaze = ctx.createLinearGradient(x, y, x + w, y + h);
    glaze.addColorStop(0, 'rgba(255,255,255,0.22)');
    glaze.addColorStop(0.34, 'rgba(255,255,255,0.06)');
    glaze.addColorStop(0.65, 'rgba(255,255,255,0)');
    ctx.fillStyle = glaze;
    ctx.fillRect(x, y, w, h);
    const shade = ctx.createRadialGradient(0, 0, 0.75, 0, 0, 1.4);
    shade.addColorStop(0, 'rgba(61,39,15,0)');
    shade.addColorStop(1, 'rgba(61,39,15,0.14)');
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(w / 2, h / 2);
    ctx.fillStyle = shade;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(61,39,15,0.5)';
    ctx.beginPath();
    ctx.roundRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5, W * 0.030 - 0.75);
    ctx.stroke();
    badge(ctx, x + w - 26, y + h - 39, 17);
    ctx.restore();
  }

  function front(ctx, art, project, styleName, w, h) {
    // 保留完整的屋脊、街面和藏书票边饰，按原画横纵比居中装裱。
    const height = 0.78 * h, width = Math.min(w - 64, height * art.w / art.h);
    const x = (w - width) / 2, y = 0.06 * h;
    print(ctx, art, x, y, width, height, 0.94);
    ctx.strokeStyle = 'rgba(90,68,39,0.56)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x, y, width, height);
    caption(ctx, project, styleName, x, h * 0.918, width, false);
  }

  function postmark(ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.17);
    ctx.fillStyle = ctx.strokeStyle = 'rgba(156,53,37,0.83)';
    for (const r of [53, 48]) {
      ctx.lineWidth = r === 53 ? 2.3 : 1;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, 2 * Math.PI);
      ctx.stroke();
    }
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (const dy of [-12, 0, 12]) {
      ctx.moveTo(-157, dy);
      ctx.bezierCurveTo(-129, dy - 14, -91, dy + 14, -60, dy);
    }
    for (const dy of [-16, 16]) {
      ctx.moveTo(-45, dy);
      ctx.lineTo(45, dy);
    }
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = `bold 18px ${serif}`;
    ctx.fillText('武汉·江岸', 0, 6);
    ctx.font = '12px Georgia, serif';
    ctx.fillText('HANKOU', 0, 33);
    ctx.beginPath();
    ctx.moveTo(0, -39);
    ctx.lineTo(5, -31);
    ctx.lineTo(0, -23);
    ctx.lineTo(-5, -31);
    ctx.fill();
    ctx.restore();
  }

  function back(ctx, project, w, h) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    const mid = w * 0.55, margin = 47;
    ctx.strokeStyle = 'rgba(104,83,53,0.52)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(mid, margin);
    ctx.lineTo(mid, h - margin);
    for (let i = 0; i < 4; i++) {
      const y = h - 123 - i * 58;
      ctx.moveTo(mid + 40, y);
      ctx.lineTo(w - margin, y);
    }
    ctx.stroke();
    ctx.setLineDash([5, 5]);
    ctx.strokeRect(w - margin - 106, margin, 106, 134);
    ctx.setLineDash([]);
    postmark(ctx, w - margin - 130, margin + 99);

    const message = project.notes?.trim() || project.subtitle || project.motif?.description || '江岸老街百年砖石肌理，留住一段汉口记忆。';
    ctx.font = `24px ${serif}`;
    ctx.fillStyle = ink;
    const lines = [];
    let line = '';
    for (const ch of message) {
      if (ch === '\n' || (ctx.measureText(line + ch).width > mid - margin * 2 - 12 && !/[，。！？；：、”）]/u.test(ch))) {
        lines.push(line);
        line = '';
      }
      if (ch !== '\n') line += ch;
    }
    lines.push(line);
    const leading = Math.min(44, (h - 174) / lines.length);
    lines.forEach((text, i) => ctx.fillText(text, margin, 99 + i * leading));
    ctx.font = `600 17px ${serif}`;
    ctx.fillStyle = '#716350';
    ctx.fillText('墨以文化 · 汉口老街数字策展', margin, h - margin - 4);
    ctx.restore();
    badge(ctx, w - margin, h - margin - 10, 15);
  }

  async function render({ canvas, product, side = 'front', artUrl, project, variant, variantName }) {
    const isBack = product === 'postcard' && side === 'back';
    const [photo, art] = await Promise.all([blank(product), isBack ? null : artwork(project, variant, artUrl)]);
    const width = Math.max(W, Math.ceil(canvas.clientWidth * (window.devicePixelRatio || 1) / 4) * 4);
    canvas.width = width;
    canvas.height = width * H / W;
    canvas.dataset.side = isBack ? 'back' : 'front';
    const ctx = canvas.getContext('2d');
    ctx.scale(width / W, width / W);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(photo, 0, 0, W, H);
    const name = variantName || styles[variant];
    if (product === 'tote') tote(ctx, art, project, name);
    else if (product === 'magnet') magnet(ctx, art);
    else {
      ctx.translate(W * 0.1018, H * 0.1548);
      const w = W * 0.7937, h = H * 0.6893;
      if (isBack) back(ctx, project, w, h);
      else front(ctx, art, project, name, w, h);
    }
    return canvas;
  }

  // PNG iTXt 非压缩 UTF-8，CRC 覆盖块类型和数据，不含长度字段。
  function itxt(record) {
    const data = new TextEncoder().encode('iTXtAIGC\0\0\0\0\0' + JSON.stringify(record));
    const chunk = new Uint8Array(8 + data.length);
    const view = new DataView(chunk.buffer);
    view.setUint32(0, data.length - 4);
    chunk.set(data, 4);
    let crc = 0xffffffff;
    for (const byte of data) {
      crc ^= byte;
      for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    view.setUint32(chunk.length - 4, crc ^ 0xffffffff);
    return chunk;
  }

  async function exportPng(canvas, project, product, variant) {
    const record = {
      Label: '1', ContentProducer: '墨以文化',
      ProduceID: [project.id, variant, product, canvas.dataset.side, 'mockup'].join('-'),
      ReservedCode1: '', ContentPropagator: '', PropagateID: '', ReservedCode2: ''
    };
    const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!png) throw new Error('无法生成打样 PNG，请重试');
    // PNG 文件签名和固定长度的 IHDR 块占前 33 字节。
    const file = new Blob([png.slice(0, 33), itxt(record), png.slice(33)], { type: 'image/png' });
    const theme = project.theme.trim().replace(/[\\/:*?"<>|]+/g, '-');
    const a = document.createElement('a');
    a.download = `墨以-${theme}-${products[product]}-实物打样.png`;
    a.href = URL.createObjectURL(file);
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return a.download;
  }

  window.MoyiMockup = { render, exportPng, formatCaption };
})();
