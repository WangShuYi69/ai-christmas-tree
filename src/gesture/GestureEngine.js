import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

export const GESTURES = {
  NONE: 'NONE',
  OPEN_PALM: 'OPEN_PALM',
  FIST: 'FIST',
  PINCH: 'PINCH',
  POINT: 'POINT',
  PEACE: 'PEACE',
  THUMBS_UP: 'THUMBS_UP',
  NEUTRAL: 'NEUTRAL',
};

export const GESTURE_LABELS = {
  [GESTURES.NONE]: { label: '等待手部入镜', icon: '👀', desc: '伸出手掌即可隔空操控' },
  [GESTURES.OPEN_PALM]: { label: '张掌 · 星海爆散 & 旋转', icon: '🖐️', desc: '移动手掌 360° 环游星海' },
  [GESTURES.FIST]: { label: '握拳 · 聚合圣诞树', icon: '✊', desc: '星尘重新凝聚成圣诞树' },
  [GESTURES.PINCH]: { label: '捏合 · 抓取放大回忆', icon: '🤏', desc: '松开双指放回拍立得' },
  [GESTURES.POINT]: { label: '食指 · 凌空星光画笔', icon: '☝️', desc: '划动指尖绘制璀璨星尘' },
  [GESTURES.PEACE]: { label: '比耶 · 切换灯光主题', icon: '✌️', desc: '切换奢华配色灯效' },
  [GESTURES.THUMBS_UP]: { label: '点赞 · 烟花与祝福彩蛋', icon: '👍', desc: '点亮冬夜烟花与祝福' },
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

function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

const MEDIAPIPE_VERSION = '0.10.35';
const MODEL_CDN_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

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
      // Stall guard: abort if no bytes arrive for 18 seconds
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

    // Temporal smoothing & hysteresis state
    this.smoothPalmX = 0;
    this.smoothPalmY = 0;
    this.smoothPalmScale = 0.18;
    this.smoothIndexX = 0;
    this.smoothIndexY = 0;
    this.smoothPinchX = 0;
    this.smoothPinchY = 0;
    this.hasSmoothed = false;

    this.candidateGesture = GESTURES.NONE;
    this.candidateFrames = 0;
    this.activeGesture = GESTURES.NONE;
    this.isPinching = false;

    this.lastPeaceTrigger = 0;
    this.lastThumbsTrigger = 0;
    this.accentColor = '#f5c76b';
  }

  setAccentColor(hex) {
    this.accentColor = hex;
  }

  startCameraPreviewLoop() {
    this.stopCameraPreviewLoop();
    const tick = () => {
      if (!this.initializing || this.running) return;
      if (this.video.readyState >= 2) {
        this.drawHud(null, GESTURES.NONE);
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
    // On fast static CDN hosts (*.github.io / localhost) use same-origin WASM first; on tunnels use jsDelivr CDN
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

    // Step 1: Download model weights with live percentage progress
    const modelBuffer = await this.loadModelBuffer();

    // Step 2: Initialize WASM runtime + HandLandmarker with timeout guards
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
            // Pass a fresh Uint8Array copy so delegate retry never fails on a detached buffer
            this.handLandmarker = await withTimeout(
              HandLandmarker.createFromOptions(vision, {
                baseOptions: {
                  modelAssetBuffer: new Uint8Array(modelBuffer),
                  delegate,
                },
                runningMode: 'VIDEO',
                numHands: 1,
                minHandDetectionConfidence: 0.58,
                minHandPresenceConfidence: 0.55,
                minTrackingConfidence: 0.55,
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

      // Immediately render live webcam preview in HUD while AI model loads
      this.startCameraPreviewLoop();

      await this.initModel();

      this.stopCameraPreviewLoop();
      this.running = true;
      this.hasSmoothed = false;
      this.activeGesture = GESTURES.NONE;
      this.emitStatus('active', 'AI 手势追踪已开启');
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
    this.clearCanvas();
    this.emitStatus('idle', '摄像头已关闭（支持鼠标交互）');
    if (this.callbacks.onFrame) {
      this.callbacks.onFrame({
        detected: false,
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

  classifyLandmarks(lm) {
    const wrist = lm[0];
    const palmSize = Math.max(dist2D(wrist, lm[9]), 0.04);

    const fingerExtended = (tipIdx, pipIdx, mcpIdx) => {
      const tipWrist = dist2D(lm[tipIdx], wrist);
      const pipWrist = dist2D(lm[pipIdx], wrist);
      const tipMcp = dist2D(lm[tipIdx], lm[mcpIdx]);
      return tipWrist > pipWrist * 1.1 && tipMcp > palmSize * 0.48;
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

    const pinchRatio = dist2D(lm[4], lm[8]) / palmSize;
    const pinchThreshold = this.isPinching ? 0.44 : 0.36;

    // 1. Pinch (thumb + index tip close while not tucked tightly into a closed fist)
    const indexNotTucked = dist2D(lm[8], wrist) > dist2D(lm[5], wrist) * 1.18;
    if (
      pinchRatio < pinchThreshold &&
      (middleExt || ringExt || pinkyExt || indexNotTucked)
    ) {
      return { raw: GESTURES.PINCH, palmSize, pinchRatio };
    }

    // 2. Thumbs Up (4 fingers curled + thumb extended clearly upward)
    const thumbUp =
      lm[4].y < lm[3].y - 0.015 &&
      lm[3].y < lm[2].y &&
      lm[4].y < lm[5].y - 0.035 &&
      dist2D(lm[4], lm[5]) > palmSize * 0.46;

    if (indexCurled && middleCurled && ringCurled && pinkyCurled && thumbUp) {
      return { raw: GESTURES.THUMBS_UP, palmSize, pinchRatio };
    }

    // 3. Peace / Victory (index + middle extended and spread, ring + pinky curled)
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

    // 4. Point (index finger extended, other 3 fingers curled, not pinching)
    if (
      indexExt &&
      !middleExt &&
      !ringExt &&
      !pinkyExt &&
      middleCurled &&
      ringCurled &&
      pinchRatio > 0.42
    ) {
      return { raw: GESTURES.POINT, palmSize, pinchRatio };
    }

    // 5. Open Palm (all 4 main fingers clearly extended)
    if (indexExt && middleExt && ringExt && pinkyExt) {
      return { raw: GESTURES.OPEN_PALM, palmSize, pinchRatio };
    }

    // 6. Fist (all 4 fingers curled tightly)
    if (indexCurled && middleCurled && ringCurled && pinkyCurled) {
      return { raw: GESTURES.FIST, palmSize, pinchRatio };
    }

    return { raw: GESTURES.NEUTRAL, palmSize, pinchRatio };
  }

  drawHud(lm, activeGesture) {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const ctx = this.ctx;

    ctx.save();
    ctx.clearRect(0, 0, w, h);

    // Draw mirrored webcam feed softly darkened for luxury HUD look
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.globalAlpha = 0.72;
    ctx.drawImage(this.video, 0, 0, w, h);
    ctx.restore();

    // Subtle dark vignette overlay
    ctx.fillStyle = 'rgba(4, 12, 10, 0.28)';
    ctx.fillRect(0, 0, w, h);

    if (!lm) return;

    const toPx = (pt) => ({
      x: (1 - pt.x) * w,
      y: pt.y * h,
    });

    // Draw glowing hand skeleton lines
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 2;
    ctx.strokeStyle = this.accentColor;
    ctx.shadowColor = this.accentColor;
    ctx.shadowBlur = 8;

    for (const [a, b] of HAND_CONNECTIONS) {
      const pa = toPx(lm[a]);
      const pb = toPx(lm[b]);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }

    // Draw 21 landmark nodes
    for (let i = 0; i < lm.length; i++) {
      const p = toPx(lm[i]);
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      ctx.beginPath();
      ctx.arc(p.x, p.y, isTip ? 3.8 : 2.3, 0, Math.PI * 2);
      ctx.fillStyle = isTip ? '#ffffff' : this.accentColor;
      ctx.fill();
    }

    // Gesture-specific visual highlight rings
    if (activeGesture === GESTURES.PINCH) {
      const p4 = toPx(lm[4]);
      const p8 = toPx(lm[8]);
      const mx = (p4.x + p8.x) / 2;
      const my = (p4.y + p8.y) / 2;
      ctx.beginPath();
      ctx.arc(mx, my, 13, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    } else if (activeGesture === GESTURES.POINT) {
      const p8 = toPx(lm[8]);
      ctx.beginPath();
      ctx.arc(p8.x, p8.y, 11, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    } else if (activeGesture === GESTURES.OPEN_PALM) {
      const p9 = toPx(lm[9]);
      ctx.beginPath();
      ctx.arc(p9.x, p9.y, 14, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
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
    const lm = results?.landmarks?.[0] || null;

    if (!lm) {
      this.drawHud(null, GESTURES.NONE);
      this.candidateGesture = GESTURES.NONE;
      this.candidateFrames = 0;
      this.isPinching = false;
      if (this.activeGesture !== GESTURES.NONE) {
        this.activeGesture = GESTURES.NONE;
      }
      if (this.callbacks.onFrame) {
        this.callbacks.onFrame({
          detected: false,
          gesture: GESTURES.NONE,
        });
      }
      return;
    }

    const { raw, palmSize } = this.classifyLandmarks(lm);

    // Hysteresis confirmation counts tuned per gesture for smooth responsiveness
    if (raw === this.candidateGesture) {
      this.candidateFrames++;
    } else {
      this.candidateGesture = raw;
      this.candidateFrames = 1;
    }

    const requiredFrames =
      raw === GESTURES.PINCH || raw === GESTURES.POINT
        ? 2
        : raw === GESTURES.PEACE || raw === GESTURES.THUMBS_UP
        ? 6
        : 4;

    if (this.candidateFrames >= requiredFrames) {
      this.activeGesture = raw;
    }

    this.isPinching = this.activeGesture === GESTURES.PINCH;

    // Mirrored normalized screen coords in [-1, 1]
    const palmRawX = (1 - (lm[0].x + lm[9].x) * 0.5) * 2 - 1;
    const palmRawY = -((lm[0].y + lm[9].y) * 0.5 * 2 - 1);
    const indexRawX = (1 - lm[8].x) * 2 - 1;
    const indexRawY = -(lm[8].y * 2 - 1);
    const pinchRawX = (1 - (lm[4].x + lm[8].x) * 0.5) * 2 - 1;
    const pinchRawY = -((lm[4].y + lm[8].y) * 0.5 * 2 - 1);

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
      const a = 0.35;
      const b = 0.48;
      this.smoothPalmX += (palmRawX - this.smoothPalmX) * a;
      this.smoothPalmY += (palmRawY - this.smoothPalmY) * a;
      this.smoothPalmScale += (palmSize - this.smoothPalmScale) * 0.22;
      this.smoothIndexX += (indexRawX - this.smoothIndexX) * b;
      this.smoothIndexY += (indexRawY - this.smoothIndexY) * b;
      this.smoothPinchX += (pinchRawX - this.smoothPinchX) * b;
      this.smoothPinchY += (pinchRawY - this.smoothPinchY) * b;
    }

    // One-shot Easter egg triggers with cooldowns
    let triggeredPeace = false;
    let triggeredThumbsUp = false;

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

    this.drawHud(lm, this.activeGesture);

    if (this.callbacks.onFrame) {
      this.callbacks.onFrame({
        detected: true,
        gesture: this.activeGesture,
        palmX: this.smoothPalmX,
        palmY: this.smoothPalmY,
        palmScale: this.smoothPalmScale,
        indexX: this.smoothIndexX,
        indexY: this.smoothIndexY,
        pinchX: this.smoothPinchX,
        pinchY: this.smoothPinchY,
        triggeredPeace,
        triggeredThumbsUp,
      });
    }
  };
}
