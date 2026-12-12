import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

export const GESTURES = {
  NONE: 'NONE',
  OPEN_PALM: 'OPEN_PALM',
  FIST: 'FIST',
  PINCH: 'PINCH',
  POINT: 'POINT',
  PEACE: 'PEACE',
  THUMBS_UP: 'THUMBS_UP',
  ILY: 'ILY',
  TWO_HAND_HEART: 'TWO_HAND_HEART',
  TWO_HAND_PRAY: 'TWO_HAND_PRAY',
  TWO_HAND_SCALE: 'TWO_HAND_SCALE',
  NEUTRAL: 'NEUTRAL',
};

export const GESTURE_LABELS = {
  [GESTURES.NONE]: { label: '等待手部入镜', icon: '👀', desc: '单手或双手均可隔空操控' },
  [GESTURES.OPEN_PALM]: { label: '张掌 · 星海爆散 & 旋转', icon: '🖐️', desc: '移动手掌 360° 环游星海' },
  [GESTURES.FIST]: { label: '握拳 · 聚合圣诞树', icon: '✊', desc: '星尘重新凝聚成圣诞树' },
  [GESTURES.PINCH]: { label: '捏合 · 抓取放大回忆', icon: '🤏', desc: '左右轻挥可切图，松开放回' },
  [GESTURES.POINT]: { label: '食指 · 凌空星光画笔', icon: '☝️', desc: '划动指尖绘制璀璨星尘' },
  [GESTURES.PEACE]: { label: '比耶 · 切换灯光主题', icon: '✌️', desc: '切换奢华配色灯效' },
  [GESTURES.THUMBS_UP]: { label: '点赞 · 烟花与祝福彩蛋', icon: '👍', desc: '随机花式烟花与多条祝福' },
  [GESTURES.ILY]: { label: '爱你 · 极光瀑布灯光秀', icon: '🤟', desc: '开关绚丽流光瀑布灯效' },
  [GESTURES.TWO_HAND_HEART]: { label: '双手比心 · 3D 跳动爱心', icon: '🫶', desc: '整棵树化作璀璨星光爱心' },
  [GESTURES.TWO_HAND_PRAY]: { label: '双手合十 · 许愿流星雨', icon: '🙏', desc: '点亮树心金波与漫天流星' },
  [GESTURES.TWO_HAND_SCALE]: { label: '双手控场 · 缩放与雪魔法', icon: '🙌', desc: '拉开缩放，倾斜漩涡，举高倒流' },
  [GESTURES.NEUTRAL]: { label: '手势追踪中', icon: '✨', desc: '做出标准手势触发互动' },
};

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const MEDIAPIPE_VERSION = '0.10.35';
const MODEL_CDN_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function isFastSameOriginHost() {
  const h = window.location.hostname;
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '::1' ||
    h.startsWith('192.168.') ||
    h.startsWith('10.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
    h.endsWith('.github.io') ||
    h.endsWith('.pages.dev') ||
    h.endsWith('.vercel.app') ||
    h.endsWith('.netlify.app')
  );
}

async function withTimeout(promise, ms, label = '操作超时') {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(label)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function fetchBufferWithProgress(url, { connectTimeoutMs = 8000, onProgress } = {}) {
  const controller = new AbortController();
  let connectTimer = setTimeout(() => controller.abort(), connectTimeoutMs);

  try {
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(connectTimer);
    connectTimer = null;

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const total = Number(res.headers.get('content-length') || 0);
    if (!res.body || !res.body.getReader) {
      const buf = new Uint8Array(await res.arrayBuffer());
      if (onProgress) onProgress(100);
      return buf;
    }

    const reader = res.body.getReader();
    const chunks = [];
    let received = 0;
    let lastReport = 0;

    while (true) {
      const chunkResult = await withTimeout(
        reader.read(),
        18000,
        '下载停滞超时'
      );
      if (chunkResult.done) break;
      chunks.push(chunkResult.value);
      received += chunkResult.value.byteLength;

      const now = performance.now();
      if (onProgress && (now - lastReport > 140 || (total && received >= total))) {
        lastReport = now;
        const pct = total
          ? Math.min(99, Math.round((received / total) * 100))
          : Math.min(95, Math.round((received / 7820000) * 100));
        onProgress(pct, received, total);
      }
    }

    const merged = new Uint8Array(received);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    if (onProgress) onProgress(100, received, total || received);
    return merged;
  } finally {
    if (connectTimer) clearTimeout(connectTimer);
  }
}

export class GestureEngine {
  constructor({ videoEl, canvasEl, callbacks = {} }) {
    this.video = videoEl;
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext('2d');
    this.callbacks = callbacks;

    this.handLandmarker = null;
    this.cachedModelBuffer = null;
    this.stream = null;
    this.running = false;
    this.initializing = false;
    this.rafId = null;
    this.previewRafId = null;
    this.lastVideoTime = -1;

    // Smoothed coordinates
    this.smoothPalmX = 0;
    this.smoothPalmY = 0;
    this.smoothPalmScale = 0.18;
    this.smoothIndexX = 0;
    this.smoothIndexY = 0;
    this.smoothPinchX = 0;
    this.smoothPinchY = 0;
    this.smoothTwoSpan = 0.45;
    this.smoothTwoTilt = 0;
    this.smoothTwoAvgY = 0;
    this.hasSmoothed = false;
    this.hasSmoothedTwo = false;

    // Swipe trajectory history for waving to flip focused Polaroids
    this.swipeHistory = [];
    this.lastSwipeTrigger = 0;

    // Hysteresis & cooldowns
    this.candidateGesture = GESTURES.NONE;
    this.candidateFrames = 0;
    this.activeGesture = GESTURES.NONE;
    this.isPinching = false;

    this.lastPeaceTrigger = 0;
    this.lastThumbsTrigger = 0;
    this.lastIlyTrigger = 0;
    this.lastHeartTrigger = 0;
    this.lastPrayTrigger = 0;

    this.accentColor = '#f5c76b';
    this.secondaryColor = '#ff70a6';
  }

  setAccentColor(hex, secondaryHex = '#ff70a6') {
    this.accentColor = hex;
    this.secondaryColor = secondaryHex;
  }

  startCameraPreviewLoop() {
    this.stopCameraPreviewLoop();
    const tick = () => {
      if (!this.initializing || this.running) return;
      if (this.video.readyState >= 2) {
        this.drawHud([], GESTURES.NONE);
      }
      this.previewRafId = requestAnimationFrame(tick);
    };
    this.previewRafId = requestAnimationFrame(tick);
  }

  stopCameraPreviewLoop() {
    if (this.previewRafId) {
      cancelAnimationFrame(this.previewRafId);
      this.previewRafId = null;
    }
  }

  async loadModelBuffer() {
    if (this.cachedModelBuffer) return this.cachedModelBuffer;

    const fastOrigin = isFastSameOriginHost();
    const sources = fastOrigin
      ? [
          { url: './mediapipe/hand_landmarker.task', label: '站内手势模型', timeout: 12000 },
          { url: MODEL_CDN_URL, label: '云端手势模型', timeout: 8000 },
        ]
      : [
          { url: MODEL_CDN_URL, label: '高速云端模型', timeout: 6000 },
          { url: './mediapipe/hand_landmarker.task', label: '主机备用模型', timeout: 12000 },
        ];

    let lastErr = null;
    for (const src of sources) {
      try {
        this.emitStatus('loading', `正在加载${src.label} 0%…`);
        const buffer = await fetchBufferWithProgress(src.url, {
          connectTimeoutMs: src.timeout,
          onProgress: (pct) => {
            this.emitStatus('loading', `正在加载${src.label} ${pct}%…`);
          },
        });
        this.cachedModelBuffer = buffer;
        return buffer;
      } catch (err) {
        lastErr = err;
        console.warn(`Model source failed (${src.url}):`, err);
      }
    }
    throw lastErr || new Error('手势模型下载失败');
  }

  async initModel() {
    if (this.handLandmarker) return;

    const fastOrigin = isFastSameOriginHost();
    const wasmSources = fastOrigin
      ? [
          { path: './mediapipe/wasm', label: '站内推理引擎' },
          {
            path: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`,
            label: 'jsDelivr 引擎',
          },
          {
            path: `https://unpkg.com/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`,
            label: 'unpkg 引擎',
          },
        ]
      : [
          {
            path: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`,
            label: 'CDN 推理引擎',
          },
          {
            path: `https://unpkg.com/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`,
            label: '备用 CDN 引擎',
          },
          { path: './mediapipe/wasm', label: '主机推理引擎' },
        ];

    const modelBuffer = await this.loadModelBuffer();

    let lastError = null;
    for (const wasmSrc of wasmSources) {
      try {
        this.emitStatus('loading', `正在初始化 ${wasmSrc.label}…`);
        const vision = await withTimeout(
          FilesetResolver.forVisionTasks(wasmSrc.path),
          12000,
          'WASM 路径解析超时'
        );

        for (const delegate of ['GPU', 'CPU']) {
          try {
            // Upgrade to numHands: 2 to unlock Two-Hand Heart, Prayer Meteor Shower, and Holographic Scale/Snow!
            this.handLandmarker = await withTimeout(
              HandLandmarker.createFromOptions(vision, {
                baseOptions: {
                  modelAssetBuffer: new Uint8Array(modelBuffer),
                  delegate,
                },
                runningMode: 'VIDEO',
                numHands: 2,
                minHandDetectionConfidence: 0.56,
                minHandPresenceConfidence: 0.54,
                minTrackingConfidence: 0.54,
              }),
              22000,
              `${wasmSrc.label} (${delegate}) 初始化超时`
            );
            return;
          } catch (delegateErr) {
            lastError = delegateErr;
            console.warn(`HandLandmarker (${wasmSrc.path}, ${delegate}) failed:`, delegateErr);
          }
        }
      } catch (err) {
        lastError = err;
        console.warn(`WASM source failed (${wasmSrc.path}):`, err);
      }
    }

    throw lastError || new Error('AI 推理引擎初始化失败');
  }

  async start() {
    if (this.running || this.initializing) return true;
    this.initializing = true;

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        this.emitStatus('error', '当前浏览器不支持摄像头（需 HTTPS 环境）');
        return false;
      }

      this.emitStatus('loading', '正在请求摄像头权限…');
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
        },
        audio: false,
      });

      this.video.srcObject = this.stream;
      await this.video.play();

      this.startCameraPreviewLoop();
      await this.initModel();

      this.stopCameraPreviewLoop();
      this.running = true;
      this.hasSmoothed = false;
      this.hasSmoothedTwo = false;
      this.swipeHistory = [];
      this.activeGesture = GESTURES.NONE;
      this.emitStatus('active', 'AI 双手追踪已开启');
      this.loop();
      return true;
    } catch (err) {
      this.stopCameraPreviewLoop();
      this.stopStreamOnly();
      let msg = 'AI 模型或摄像头加载失败，请点击重试';
      if (err?.name === 'NotAllowedError') {
        msg = '未授予摄像头权限，请在浏览器地址栏允许';
      } else if (err?.name === 'NotFoundError') {
        msg = '未检测到可用摄像头，已启用鼠标/触控模式';
      } else if (err?.message) {
        msg = `加载受阻：${err.message}（可点按钮重试）`;
      }
      this.emitStatus('error', msg);
      console.warn('GestureEngine start error:', err);
      return false;
    } finally {
      this.initializing = false;
    }
  }

  stop() {
    this.running = false;
    this.initializing = false;
    this.stopCameraPreviewLoop();
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.stopStreamOnly();
    this.activeGesture = GESTURES.NONE;
    this.isPinching = false;
    this.hasSmoothed = false;
    this.hasSmoothedTwo = false;
    this.swipeHistory = [];
    this.clearCanvas();
    this.emitStatus('idle', '摄像头已关闭（支持鼠标交互）');
    if (this.callbacks.onFrame) {
      this.callbacks.onFrame({
        detected: false,
        handCount: 0,
        gesture: GESTURES.NONE,
      });
    }
  }

  stopStreamOnly() {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
    }
  }

  emitStatus(state, message) {
    if (this.callbacks.onStatus) {
      this.callbacks.onStatus(state, message);
    }
  }

  clearCanvas() {
    if (!this.ctx) return;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  analyzeSingleHand(lm) {
    const wrist = lm[0];
    const palmSize = Math.max(dist2D(wrist, lm[9]), 0.04);

    const fingerExtended = (tipIdx, pipIdx, mcpIdx) => {
      const tipWrist = dist2D(lm[tipIdx], wrist);
      const pipWrist = dist2D(lm[pipIdx], wrist);
      const tipMcp = dist2D(lm[tipIdx], lm[mcpIdx]);
      return tipWrist > pipWrist * 1.1 && tipMcp > palmSize * 0.46;
    };

    const fingerCurled = (tipIdx, pipIdx) =>
      dist2D(lm[tipIdx], wrist) < dist2D(lm[pipIdx], wrist) * 1.07;

    const indexExt = fingerExtended(8, 6, 5);
    const middleExt = fingerExtended(12, 10, 9);
    const ringExt = fingerExtended(16, 14, 13);
    const pinkyExt = fingerExtended(20, 18, 17);

    const indexCurled = fingerCurled(8, 6);
    const middleCurled = fingerCurled(12, 10);
    const ringCurled = fingerCurled(16, 14);
    const pinkyCurled = fingerCurled(20, 18);

    const extendedCount =
      (indexExt ? 1 : 0) +
      (middleExt ? 1 : 0) +
      (ringExt ? 1 : 0) +
      (pinkyExt ? 1 : 0);

    return {
      palmSize,
      indexExt,
      middleExt,
      ringExt,
      pinkyExt,
      indexCurled,
      middleCurled,
      ringCurled,
      pinkyCurled,
      extendedCount,
    };
  }

  classifyTwoHands(hands) {
    // Sort hands left -> right in mirrored user perspective
    const sorted = [...hands].sort((a, b) => (1 - a[9].x) - (1 - b[9].x));
    const left = sorted[0];
    const right = sorted[1];

    const infoL = this.analyzeSingleHand(left);
    const infoR = this.analyzeSingleHand(right);
    const avgPalm = Math.max((infoL.palmSize + infoR.palmSize) * 0.5, 0.045);

    const palmDist = dist2D(left[9], right[9]) / avgPalm;
    const wristDist = dist2D(left[0], right[0]) / avgPalm;
    const thumbTipDist = dist2D(left[4], right[4]) / avgPalm;
    const indexTipDist = dist2D(left[8], right[8]) / avgPalm;
    const midTipDist = dist2D(left[12], right[12]) / avgPalm;

    const avgIndexY = (left[8].y + right[8].y) * 0.5;
    const avgThumbY = (left[4].y + right[4].y) * 0.5;
    const avgMidY = (left[12].y + right[12].y) * 0.5;
    const avgWristY = (left[0].y + right[0].y) * 0.5;

    // 1. Two-Hand Prayer (🙏): palms & wrists pressed together vertically, fingers pointing up
    if (
      palmDist < 0.7 &&
      wristDist < 0.85 &&
      midTipDist < 0.72 &&
      avgMidY < avgWristY - avgPalm * 0.65
    ) {
      return { raw: GESTURES.TWO_HAND_PRAY, left, right };
    }

    // 2. Two-Hand Heart (🫶): thumb tips close at bottom + index tips close above them, wrists apart
    if (
      thumbTipDist < 0.82 &&
      indexTipDist < 0.88 &&
      avgIndexY < avgThumbY - 0.012 &&
      wristDist > 0.68
    ) {
      return { raw: GESTURES.TWO_HAND_HEART, left, right };
    }

    // 3. Two-Hand Holographic Scale & Snow Control (🙌): both palms open & separated
    if (infoL.extendedCount >= 3 && infoR.extendedCount >= 3 && palmDist > 0.82) {
      const lx = (1 - (left[0].x + left[9].x) * 0.5) * 2 - 1;
      const ly = -((left[0].y + left[9].y) * 0.5 * 2 - 1);
      const rx = (1 - (right[0].x + right[9].x) * 0.5) * 2 - 1;
      const ry = -((right[0].y + right[9].y) * 0.5 * 2 - 1);
      const span = Math.hypot((rx - lx) * 0.5, (ry - ly) * 0.5);
      const tilt = ry - ly;
      const avgY = (ly + ry) * 0.5;
      return { raw: GESTURES.TWO_HAND_SCALE, left, right, span, tilt, avgY };
    }

    return null;
  }

  classifySingleHand(lm) {
    const info = this.analyzeSingleHand(lm);
    const {
      palmSize,
      indexExt,
      middleExt,
      ringExt,
      pinkyExt,
      indexCurled,
      middleCurled,
      ringCurled,
      pinkyCurled,
    } = info;

    const wrist = lm[0];
    const pinchRatio = dist2D(lm[4], lm[8]) / palmSize;
    const pinchThreshold = this.isPinching ? 0.44 : 0.36;

    // 1. Pinch (🤏)
    const indexNotTucked = dist2D(lm[8], wrist) > dist2D(lm[5], wrist) * 1.18;
    if (
      pinchRatio < pinchThreshold &&
      (middleExt || ringExt || pinkyExt || indexNotTucked)
    ) {
      return { raw: GESTURES.PINCH, palmSize, pinchRatio };
    }

    // 2. Thumbs Up (👍)
    const thumbUp =
      lm[4].y < lm[3].y - 0.015 &&
      lm[3].y < lm[2].y &&
      lm[4].y < lm[5].y - 0.035 &&
      dist2D(lm[4], lm[5]) > palmSize * 0.46;

    if (indexCurled && middleCurled && ringCurled && pinkyCurled && thumbUp) {
      return { raw: GESTURES.THUMBS_UP, palmSize, pinchRatio };
    }

    // 3. ILY / Rock-On (🤟): index + pinky extended, middle + ring curled
    if (
      indexExt &&
      pinkyExt &&
      !middleExt &&
      !ringExt &&
      middleCurled &&
      ringCurled
    ) {
      return { raw: GESTURES.ILY, palmSize, pinchRatio };
    }

    // 4. Peace / Victory (✌️): index + middle extended, ring + pinky curled
    const vSpread = dist2D(lm[8], lm[12]) / palmSize;
    if (
      indexExt &&
      middleExt &&
      !ringExt &&
      !pinkyExt &&
      ringCurled &&
      pinkyCurled &&
      vSpread > 0.24
    ) {
      return { raw: GESTURES.PEACE, palmSize, pinchRatio };
    }

    // 5. Point (☝️): index extended only, other 3 curled, not pinching
    if (
      indexExt &&
      !middleExt &&
      !ringExt &&
      !pinkyExt &&
      middleCurled &&
      ringCurled &&
      pinkyCurled &&
      pinchRatio > 0.42
    ) {
      return { raw: GESTURES.POINT, palmSize, pinchRatio };
    }

    // 6. Open Palm (🖐️): all 4 main fingers extended
    if (indexExt && middleExt && ringExt && pinkyExt) {
      return { raw: GESTURES.OPEN_PALM, palmSize, pinchRatio };
    }

    // 7. Fist (✊): all 4 fingers curled tightly
    if (indexCurled && middleCurled && ringCurled && pinkyCurled) {
      return { raw: GESTURES.FIST, palmSize, pinchRatio };
    }

    return { raw: GESTURES.NEUTRAL, palmSize, pinchRatio };
  }

  detectSwipe(palmX, palmY, now) {
    this.swipeHistory.push({ t: now, x: palmX, y: palmY });
    while (this.swipeHistory.length > 0 && now - this.swipeHistory[0].t > 280) {
      this.swipeHistory.shift();
    }
    if (now - this.lastSwipeTrigger < 780 || this.swipeHistory.length < 4) {
      return null;
    }

    const oldest = this.swipeHistory[0];
    if (now - oldest.t < 90) return null;

    const dx = palmX - oldest.x;
    const dy = palmY - oldest.y;
    if (Math.abs(dx) > 0.28 && Math.abs(dy) < Math.abs(dx) * 0.6) {
      this.lastSwipeTrigger = now;
      this.swipeHistory = [];
      return dx > 0 ? 'right' : 'left';
    }
    return null;
  }

  drawHud(hands, activeGesture) {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const ctx = this.ctx;

    ctx.save();
    ctx.clearRect(0, 0, w, h);

    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.globalAlpha = 0.72;
    ctx.drawImage(this.video, 0, 0, w, h);
    ctx.restore();

    ctx.fillStyle = 'rgba(4, 12, 10, 0.28)';
    ctx.fillRect(0, 0, w, h);

    if (!hands || hands.length === 0) return;

    const toPx = (pt) => ({
      x: (1 - pt.x) * w,
      y: pt.y * h,
    });

    // Draw each detected hand skeleton (Hand 1 = gold accent, Hand 2 = secondary accent)
    hands.forEach((lm, handIdx) => {
      const col = handIdx === 0 ? this.accentColor : this.secondaryColor;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineWidth = 2;
      ctx.strokeStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 8;

      for (const [a, b] of HAND_CONNECTIONS) {
        const pa = toPx(lm[a]);
        const pb = toPx(lm[b]);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }

      for (let i = 0; i < lm.length; i++) {
        const p = toPx(lm[i]);
        const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
        ctx.beginPath();
        ctx.arc(p.x, p.y, isTip ? 3.6 : 2.1, 0, Math.PI * 2);
        ctx.fillStyle = isTip ? '#ffffff' : col;
        ctx.fill();
      }
      ctx.restore();
    });

    // Gesture-specific energy overlays
    ctx.save();
    if (hands.length >= 2) {
      const pL = toPx(hands[0][9]);
      const pR = toPx(hands[1][9]);
      if (activeGesture === GESTURES.TWO_HAND_HEART) {
        const mx = (pL.x + pR.x) * 0.5;
        const my = (pL.y + pR.y) * 0.5;
        ctx.strokeStyle = '#ff6aa2';
        ctx.shadowColor = '#ff6aa2';
        ctx.shadowBlur = 14;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(mx, my, 24, 0, Math.PI * 2);
        ctx.stroke();
      } else if (activeGesture === GESTURES.TWO_HAND_PRAY) {
        const mx = (pL.x + pR.x) * 0.5;
        ctx.strokeStyle = '#ffe58f';
        ctx.shadowColor = '#ffe58f';
        ctx.shadowBlur = 14;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(mx, 14);
        ctx.lineTo(mx, h - 14);
        ctx.stroke();
      } else if (activeGesture === GESTURES.TWO_HAND_SCALE) {
        ctx.strokeStyle = '#7ef5ff';
        ctx.shadowColor = '#7ef5ff';
        ctx.shadowBlur = 10;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(pL.x, pL.y);
        ctx.lineTo(pR.x, pR.y);
        ctx.stroke();
      }
    } else {
      const lm = hands[0];
      if (activeGesture === GESTURES.PINCH) {
        const p4 = toPx(lm[4]);
        const p8 = toPx(lm[8]);
        ctx.beginPath();
        ctx.arc((p4.x + p8.x) / 2, (p4.y + p8.y) / 2, 13, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      } else if (activeGesture === GESTURES.POINT) {
        const p8 = toPx(lm[8]);
        ctx.beginPath();
        ctx.arc(p8.x, p8.y, 11, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  loop = () => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.loop);

    if (
      this.video.readyState < 2 ||
      this.video.currentTime === this.lastVideoTime
    ) {
      return;
    }
    this.lastVideoTime = this.video.currentTime;

    const now = performance.now();
    const results = this.handLandmarker.detectForVideo(this.video, now);
    const hands = results?.landmarks || [];

    if (hands.length === 0) {
      this.drawHud([], GESTURES.NONE);
      this.candidateGesture = GESTURES.NONE;
      this.candidateFrames = 0;
      this.isPinching = false;
      this.hasSmoothedTwo = false;
      this.swipeHistory = [];
      if (this.activeGesture !== GESTURES.NONE) {
        this.activeGesture = GESTURES.NONE;
      }
      if (this.callbacks.onFrame) {
        this.callbacks.onFrame({
          detected: false,
          handCount: 0,
          gesture: GESTURES.NONE,
        });
      }
      return;
    }

    let raw = GESTURES.NEUTRAL;
    let twoHandResult = null;
    let singleResult = null;

    if (hands.length >= 2) {
      twoHandResult = this.classifyTwoHands(hands);
      if (twoHandResult) {
        raw = twoHandResult.raw;
      }
    }

    const primaryLm = hands[0];
    if (!twoHandResult) {
      singleResult = this.classifySingleHand(primaryLm);
      raw = singleResult.raw;
    }

    if (raw === this.candidateGesture) {
      this.candidateFrames++;
    } else {
      this.candidateGesture = raw;
      this.candidateFrames = 1;
    }

    const requiredFrames =
      raw === GESTURES.PINCH ||
      raw === GESTURES.POINT ||
      raw === GESTURES.TWO_HAND_SCALE
        ? 2
        : raw === GESTURES.PEACE ||
          raw === GESTURES.THUMBS_UP ||
          raw === GESTURES.ILY ||
          raw === GESTURES.TWO_HAND_PRAY ||
          raw === GESTURES.TWO_HAND_HEART
        ? 5
        : 4;

    if (this.candidateFrames >= requiredFrames) {
      this.activeGesture = raw;
    }

    this.isPinching = this.activeGesture === GESTURES.PINCH;

    // Smoothed primary hand coords
    const palmRawX = (1 - (primaryLm[0].x + primaryLm[9].x) * 0.5) * 2 - 1;
    const palmRawY = -((primaryLm[0].y + primaryLm[9].y) * 0.5 * 2 - 1);
    const indexRawX = (1 - primaryLm[8].x) * 2 - 1;
    const indexRawY = -(primaryLm[8].y * 2 - 1);
    const pinchRawX = (1 - (primaryLm[4].x + primaryLm[8].x) * 0.5) * 2 - 1;
    const pinchRawY = -((primaryLm[4].y + primaryLm[8].y) * 0.5 * 2 - 1);
    const palmSize = singleResult?.palmSize || this.smoothPalmScale;

    if (!this.hasSmoothed) {
      this.smoothPalmX = palmRawX;
      this.smoothPalmY = palmRawY;
      this.smoothPalmScale = palmSize;
      this.smoothIndexX = indexRawX;
      this.smoothIndexY = indexRawY;
      this.smoothPinchX = pinchRawX;
      this.smoothPinchY = pinchRawY;
      this.hasSmoothed = true;
    } else {
      const a = 0.36;
      const b = 0.48;
      this.smoothPalmX += (palmRawX - this.smoothPalmX) * a;
      this.smoothPalmY += (palmRawY - this.smoothPalmY) * a;
      this.smoothPalmScale += (palmSize - this.smoothPalmScale) * 0.22;
      this.smoothIndexX += (indexRawX - this.smoothIndexX) * b;
      this.smoothIndexY += (indexRawY - this.smoothIndexY) * b;
      this.smoothPinchX += (pinchRawX - this.smoothPinchX) * b;
      this.smoothPinchY += (pinchRawY - this.smoothPinchY) * b;
    }

    // Two-hand scale / snow tilt smoothing
    if (twoHandResult && twoHandResult.raw === GESTURES.TWO_HAND_SCALE) {
      if (!this.hasSmoothedTwo) {
        this.smoothTwoSpan = twoHandResult.span;
        this.smoothTwoTilt = twoHandResult.tilt;
        this.smoothTwoAvgY = twoHandResult.avgY;
        this.hasSmoothedTwo = true;
      } else {
        this.smoothTwoSpan += (twoHandResult.span - this.smoothTwoSpan) * 0.26;
        this.smoothTwoTilt += (twoHandResult.tilt - this.smoothTwoTilt) * 0.24;
        this.smoothTwoAvgY += (twoHandResult.avgY - this.smoothTwoAvgY) * 0.22;
      }
    } else {
      this.hasSmoothedTwo = false;
    }

    // Swipe wave detection (for flipping Polaroid photos left/right)
    const swipeDir =
      hands.length === 1 &&
      this.activeGesture !== GESTURES.POINT &&
      this.activeGesture !== GESTURES.PINCH
        ? this.detectSwipe(palmRawX, palmRawY, now)
        : null;

    // One-shot cooldown triggers
    let triggeredPeace = false;
    let triggeredThumbsUp = false;
    let triggeredIly = false;
    let triggeredHeart = false;
    let triggeredPray = false;

    if (this.activeGesture === GESTURES.PEACE && now - this.lastPeaceTrigger > 1650) {
      this.lastPeaceTrigger = now;
      triggeredPeace = true;
    }
    if (
      this.activeGesture === GESTURES.THUMBS_UP &&
      now - this.lastThumbsTrigger > 2400
    ) {
      this.lastThumbsTrigger = now;
      triggeredThumbsUp = true;
    }
    if (this.activeGesture === GESTURES.ILY && now - this.lastIlyTrigger > 1800) {
      this.lastIlyTrigger = now;
      triggeredIly = true;
    }
    if (
      this.activeGesture === GESTURES.TWO_HAND_HEART &&
      now - this.lastHeartTrigger > 1800
    ) {
      this.lastHeartTrigger = now;
      triggeredHeart = true;
    }
    if (
      this.activeGesture === GESTURES.TWO_HAND_PRAY &&
      now - this.lastPrayTrigger > 2800
    ) {
      this.lastPrayTrigger = now;
      triggeredPray = true;
    }

    this.drawHud(hands, this.activeGesture);

    if (this.callbacks.onFrame) {
      this.callbacks.onFrame({
        detected: true,
        handCount: hands.length,
        gesture: this.activeGesture,
        palmX: this.smoothPalmX,
        palmY: this.smoothPalmY,
        palmScale: this.smoothPalmScale,
        indexX: this.smoothIndexX,
        indexY: this.smoothIndexY,
        pinchX: this.smoothPinchX,
        pinchY: this.smoothPinchY,
        twoHandSpan: this.smoothTwoSpan,
        twoHandTilt: this.smoothTwoTilt,
        twoHandAvgY: this.smoothTwoAvgY,
        swipeDir,
        triggeredPeace,
        triggeredThumbsUp,
        triggeredIly,
        triggeredHeart,
        triggeredPray,
      });
    }
  };
}
