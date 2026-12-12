import * as THREE from 'three';

export function createGlowSpriteTexture(size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.18, 'rgba(255, 255, 255, 0.92)');
  grad.addColorStop(0.42, 'rgba(255, 255, 255, 0.35)');
  grad.addColorStop(0.72, 'rgba(255, 255, 255, 0.08)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

export function createSnowflakeTexture(size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  // Soft outer glow
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.48);
  glow.addColorStop(0, 'rgba(255,255,255,0.95)');
  glow.addColorStop(0.35, 'rgba(225,245,255,0.45)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  // Delicate 6-fold crystal arms
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineCap = 'round';
  const r = size * 0.36;

  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 3);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -r);
    ctx.stroke();

    ctx.lineWidth = 1.6;
    for (const frac of [0.48, 0.74]) {
      const y = -r * frac;
      const branch = r * (0.34 - frac * 0.16);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(-branch * 0.72, y - branch * 0.72);
      ctx.moveTo(0, y);
      ctx.lineTo(branch * 0.72, y - branch * 0.72);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

export function createStarHaloTexture(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.5);
  core.addColorStop(0, 'rgba(255, 255, 255, 1)');
  core.addColorStop(0.16, 'rgba(255, 244, 200, 0.75)');
  core.addColorStop(0.45, 'rgba(255, 210, 120, 0.18)');
  core.addColorStop(1, 'rgba(255, 210, 120, 0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  // 4-point cinematic flare spikes
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 2);
    const spike = ctx.createLinearGradient(0, -size * 0.48, 0, size * 0.48);
    spike.addColorStop(0, 'rgba(255,255,255,0)');
    spike.addColorStop(0.47, 'rgba(255,248,220,0.45)');
    spike.addColorStop(0.5, 'rgba(255,255,255,0.95)');
    spike.addColorStop(0.53, 'rgba(255,248,220,0.45)');
    spike.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = spike;
    ctx.fillRect(-2.5, -size * 0.48, 5, size * 0.96);
    ctx.restore();
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

export function createCandyCaneTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f5efe6';
  ctx.fillRect(0, 0, 128, 128);

  // Diagonal classic peppermint red + gold micro-stripe
  ctx.fillStyle = '#d11f35';
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 15, 0);
    ctx.lineTo(i + 143, 128);
    ctx.lineTo(i + 128, 128);
    ctx.closePath();
    ctx.fill();

    // Subtle luxury gold accent thread along stripe edge
    ctx.fillStyle = '#e5bc5b';
    ctx.beginPath();
    ctx.moveTo(i + 15, 0);
    ctx.lineTo(i + 18, 0);
    ctx.lineTo(i + 146, 128);
    ctx.lineTo(i + 143, 128);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d11f35';
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 1);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

const DEFAULT_CARDS = [
  {
    title: 'STARLIGHT WISH',
    subtitle: '愿岁岁常欢愉，星光伴你前行',
    bgA: '#0b2920',
    bgB: '#1d5c42',
    accent: '#f7d070',
    motif: 'tree',
  },
  {
    title: 'WINTER WONDER',
    subtitle: '落雪成诗，温暖如初',
    bgA: '#0b1e3d',
    bgB: '#1c5685',
    accent: '#9cf0ff',
    motif: 'snowflake',
  },
  {
    title: 'GOLDEN EVE',
    subtitle: '平安夜的钟声与璀璨星河',
    bgA: '#3b0e1e',
    bgB: '#8c2238',
    accent: '#ffd984',
    motif: 'moon',
  },
  {
    title: 'MAGIC MOMENT',
    subtitle: '伸出手，把浪漫握在掌心',
    bgA: '#1c1238',
    bgB: '#53267a',
    accent: '#ff8cc8',
    motif: 'sparkle',
  },
  {
    title: 'MERRY & BRIGHT',
    subtitle: '圣诞快乐 · 万事胜意',
    bgA: '#2b1b0e',
    bgB: '#7a4a1c',
    accent: '#ffe399',
    motif: 'gift',
  },
  {
    title: 'WARMTH & JOY',
    subtitle: '把这一刻的璀璨珍藏进记忆',
    bgA: '#0f2830',
    bgB: '#1f6e78',
    accent: '#82ffdf',
    motif: 'aurora',
  },
];

function drawDefaultArt(ctx, x, y, w, h, card) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, card.bgA);
  grad.addColorStop(1, card.bgB);
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Subtle decorative starry sky dots
  for (let i = 0; i < 42; i++) {
    const sx = x + ((i * 97 + 23) % w);
    const sy = y + ((i * 53 + 17) % (h * 0.85));
    const sr = 1 + (i % 3) * 0.9;
    ctx.fillStyle = i % 4 === 0 ? card.accent : 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  const cx = x + w / 2;
  const cy = y + h * 0.44;

  // Radial backlit halo
  const halo = ctx.createRadialGradient(cx, cy, 8, cx, cy, w * 0.42);
  halo.addColorStop(0, `${card.accent}55`);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = card.accent;
  ctx.fillStyle = card.accent;
  ctx.lineWidth = 3;

  if (card.motif === 'tree') {
    for (let t = 0; t < 3; t++) {
      const topY = cy - 92 + t * 44;
      const halfW = 36 + t * 28;
      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx - halfW, topY + 64);
      ctx.lineTo(cx + halfW, topY + 64);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fill();
      ctx.stroke();
    }
    drawFiveStar(ctx, cx, cy - 102, 18, 8, card.accent);
  } else if (card.motif === 'snowflake') {
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -86);
      ctx.moveTo(0, -45);
      ctx.lineTo(-22, -66);
      ctx.moveTo(0, -45);
      ctx.lineTo(22, -66);
      ctx.stroke();
    }
    ctx.restore();
  } else if (card.motif === 'moon') {
    ctx.beginPath();
    ctx.arc(cx - 10, cy, 66, 0.35 * Math.PI, 1.78 * Math.PI, false);
    ctx.arc(cx + 18, cy - 10, 56, 1.65 * Math.PI, 0.45 * Math.PI, true);
    ctx.closePath();
    ctx.fill();
    drawFiveStar(ctx, cx + 52, cy - 42, 16, 7, '#ffffff');
    drawFiveStar(ctx, cx + 26, cy + 16, 10, 4.5, card.accent);
  } else if (card.motif === 'sparkle') {
    drawFourSparkle(ctx, cx, cy, 82, 20, card.accent);
    drawFourSparkle(ctx, cx - 72, cy - 52, 26, 7, '#ffffff');
    drawFourSparkle(ctx, cx + 70, cy + 46, 32, 8, card.accent);
  } else if (card.motif === 'gift') {
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(cx - 64, cy - 40, 128, 108);
    ctx.strokeRect(cx - 64, cy - 40, 128, 108);
    ctx.strokeRect(cx - 72, cy - 60, 144, 24);
    ctx.beginPath();
    ctx.moveTo(cx, cy - 60);
    ctx.lineTo(cx, cy + 68);
    ctx.moveTo(cx - 64, cy + 14);
    ctx.lineTo(cx + 64, cy + 14);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx - 22, cy - 72, 22, 12, -0.3, 0, Math.PI * 2);
    ctx.ellipse(cx + 22, cy - 72, 22, 12, 0.3, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Aurora waves
    for (let wv = 0; wv < 3; wv++) {
      ctx.beginPath();
      ctx.lineWidth = 5 - wv;
      ctx.strokeStyle = wv === 1 ? '#ffffffaa' : card.accent;
      for (let px = x; px <= x + w; px += 12) {
        const py =
          cy - 18 + wv * 26 + Math.sin((px - x) * 0.02 + wv * 1.4) * 28;
        if (px === x) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    drawFiveStar(ctx, cx, cy - 64, 18, 7, '#ffffff');
  }

  // Subtle inset gold title label
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '600 22px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.fillText(card.title, cx, y + h - 28);

  // Subtle decorative border inside artwork
  ctx.strokeStyle = `${card.accent}66`;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 14, y + 14, w - 28, h - 28);

  ctx.restore();
}

function drawFiveStar(ctx, cx, cy, outerR, innerR, fill) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

function drawFourSparkle(ctx, cx, cy, outerR, innerR, fill) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

export function getDefaultCardCount() {
  return DEFAULT_CARDS.length;
}

export function getDefaultCardCaption(index) {
  return DEFAULT_CARDS[index % DEFAULT_CARDS.length].subtitle;
}

export function createPolaroidTexture({ image = null, defaultIndex = 0, caption = '' }) {
  const width = 512;
  const height = 620;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Warm cream Polaroid paper (kept slightly under pure white so bloom won't wash it out)
  const paper = ctx.createLinearGradient(0, 0, width, height);
  paper.addColorStop(0, '#ebe5d8');
  paper.addColorStop(1, '#dfd6c5');
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);

  // Subtle gold hairline border
  ctx.strokeStyle = '#c59d4a';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, width - 20, height - 20);

  // Photo inset area
  const pad = 28;
  const photoW = width - pad * 2;
  const photoH = 456;

  ctx.save();
  ctx.fillStyle = '#101418';
  ctx.fillRect(pad, pad, photoW, photoH);

  if (image) {
    // Aspect-ratio cover crop
    const imgW = image.naturalWidth || image.width;
    const imgH = image.naturalHeight || image.height;
    const scale = Math.max(photoW / imgW, photoH / imgH);
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    const dx = pad + (photoW - drawW) / 2;
    const dy = pad + (photoH - drawH) / 2;

    ctx.beginPath();
    ctx.rect(pad, pad, photoW, photoH);
    ctx.clip();
    ctx.drawImage(image, dx, dy, drawW, drawH);

    // Slight warm vignette for luxury look
    const vig = ctx.createRadialGradient(
      width / 2,
      pad + photoH / 2,
      photoW * 0.35,
      width / 2,
      pad + photoH / 2,
      photoW * 0.72
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = vig;
    ctx.fillRect(pad, pad, photoW, photoH);
  } else {
    const card = DEFAULT_CARDS[defaultIndex % DEFAULT_CARDS.length];
    drawDefaultArt(ctx, pad, pad, photoW, photoH, card);
  }
  ctx.restore();

  // Inner photo bevel frame
  ctx.strokeStyle = 'rgba(180, 145, 76, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(pad, pad, photoW, photoH);

  // Caption area
  const cardCaption =
    caption ||
    (image ? 'Merry Christmas ✨' : DEFAULT_CARDS[defaultIndex % DEFAULT_CARDS.length].subtitle);

  ctx.fillStyle = '#2d241c';
  ctx.font = '500 22px "Noto Serif SC", "Microsoft YaHei", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Trim overly long caption gracefully
  const maxChars = 19;
  const displayCaption =
    cardCaption.length > maxChars ? `${cardCaption.slice(0, maxChars - 1)}…` : cardCaption;
  ctx.fillText(displayCaption, width / 2, pad + photoH + 56);

  // Tiny gold diamond flourish
  ctx.fillStyle = '#b98b34';
  ctx.font = '14px Georgia, serif';
  ctx.fillText('✦  WINTER MEMORIES  ✦', width / 2, height - 34);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function createPolaroidBackTexture() {
  const width = 512;
  const height = 620;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#17231e');
  grad.addColorStop(1, '#0e1613');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#c59d4a';
  ctx.lineWidth = 5;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  ctx.strokeStyle = 'rgba(197, 157, 74, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(32, 32, width - 64, height - 64);

  drawFourSparkle(ctx, width / 2, height / 2 - 20, 62, 16, '#d6ac55');

  ctx.fillStyle = '#d6ac55';
  ctx.font = '600 22px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('MERRY CHRISTMAS', width / 2, height / 2 + 78);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
