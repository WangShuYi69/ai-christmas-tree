import './styles/main.css';
import { THEMES } from './scene/themes.js';
import { TreeScene } from './scene/TreeScene.js';
import {
  GestureEngine,
  GESTURES,
  GESTURE_LABELS,
} from './gesture/GestureEngine.js';
import { AudioEngine } from './audio/AudioEngine.js';

const STORAGE_KEY = 'ai_christmas_tree_custom_text_v1';

const DEFAULT_TEXT = {
  title: 'MERRY CHRISTMAS',
  subtitle: '星光流转 · 隔空挥手，点亮属于你的冬日魔法',
  blessing: '愿星河长明，圣诞喜乐，万事顺遂，所愿皆成真！',
  sign: 'WINTER MAGIC · 2026',
};

function hexToRgbTuple(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

function loadCustomText() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TEXT };
    return { ...DEFAULT_TEXT, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_TEXT };
  }
}

function saveCustomText(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota / private mode issues
  }
}

class ChristmasTreeApp {
  constructor() {
    this.customText = loadCustomText();
    this.toastTimer = null;
    this.blessingTimer = null;
    this.pinchOwnedByGesture = false;
    this.wasPointing = false;
    this.zenMode = false;
    this.hudCollapsed = false;

    this.dom = {
      canvas: document.getElementById('scene-canvas'),
      video: document.getElementById('webcam-video'),
      hudCanvas: document.getElementById('hud-canvas'),
      uiLayer: document.getElementById('ui-layer'),
      dropOverlay: document.getElementById('drop-overlay'),

      modePillText: document.getElementById('mode-pill-text'),
      btnGuide: document.getElementById('btn-guide'),
      btnZen: document.getElementById('btn-zen'),
      btnZenExit: document.getElementById('btn-zen-exit'),

      heroTitle: document.getElementById('hero-title'),
      heroSubtitle: document.getElementById('hero-subtitle'),
      btnEditText: document.getElementById('btn-edit-text'),

      cameraDot: document.getElementById('camera-dot'),
      btnCamera: document.getElementById('btn-camera'),
      btnHudCollapse: document.getElementById('btn-hud-collapse'),
      hudBody: document.getElementById('hud-body'),
      hudPlaceholder: document.getElementById('hud-placeholder'),
      hudStatusText: document.getElementById('hud-status-text'),
      gestureIcon: document.getElementById('gesture-icon'),
      gestureLabel: document.getElementById('gesture-label'),
      legendChips: Array.from(document.querySelectorAll('.legend-chip')),

      focusPill: document.getElementById('focus-pill'),
      focusPillCaption: document.getElementById('focus-pill-caption'),
      btnReleaseFocus: document.getElementById('btn-release-focus'),

      blessingBanner: document.getElementById('blessing-banner'),
      blessingText: document.getElementById('blessing-text'),
      blessingSign: document.getElementById('blessing-sign'),
      toast: document.getElementById('toast'),

      photoDrawer: document.getElementById('photo-drawer'),
      photoCount: document.getElementById('photo-count'),
      photoStrip: document.getElementById('photo-strip'),
      photoFileInput: document.getElementById('photo-file-input'),
      btnUploadPhotos: document.getElementById('btn-upload-photos'),
      btnFocusNext: document.getElementById('btn-focus-next'),
      btnResetPhotos: document.getElementById('btn-reset-photos'),
      btnClosePhotos: document.getElementById('btn-close-photos'),

      btnMorph: document.getElementById('btn-morph'),
      morphIcon: document.getElementById('morph-icon'),
      morphLabel: document.getElementById('morph-label'),
      themePicker: document.getElementById('theme-picker'),
      btnFireworks: document.getElementById('btn-fireworks'),
      btnPhotos: document.getElementById('btn-photos'),

      btnMusicPlay: document.getElementById('btn-music-play'),
      musicPlayIcon: document.getElementById('music-play-icon'),
      musicPlayLabel: document.getElementById('music-play-label'),
      eqBars: document.getElementById('eq-bars'),
      btnMusicUpload: document.getElementById('btn-music-upload'),
      btnMusicMute: document.getElementById('btn-music-mute'),
      musicFileInput: document.getElementById('music-file-input'),

      editorModal: document.getElementById('editor-modal'),
      btnCloseEditor: document.getElementById('btn-close-editor'),
      btnResetText: document.getElementById('btn-reset-text'),
      btnSaveText: document.getElementById('btn-save-text'),
      inputTitle: document.getElementById('input-title'),
      inputSubtitle: document.getElementById('input-subtitle'),
      inputBlessing: document.getElementById('input-blessing'),
      inputSign: document.getElementById('input-sign'),

      guideModal: document.getElementById('guide-modal'),
      btnCloseGuide: document.getElementById('btn-close-guide'),
      btnOkGuide: document.getElementById('btn-ok-guide'),
    };

    this.initEqualizerBars();
    this.initThemePicker();
    this.applyCustomTextToDOM();

    this.audio = new AudioEngine((state) => this.syncAudioUI(state));

    this.scene = new TreeScene(this.dom.canvas, {
      onThemeChanged: (theme, idx) => this.syncThemeUI(theme, idx),
      onMorphChanged: (target) => this.syncMorphUI(target),
      onPhotosChanged: (items, hasUser) => this.renderPhotoStrip(items, hasUser),
      onFocusChanged: (focusedItem) => this.syncFocusUI(focusedItem),
    });

    this.gesture = new GestureEngine({
      videoEl: this.dom.video,
      canvasEl: this.dom.hudCanvas,
      callbacks: {
        onStatus: (state, msg) => this.syncCameraStatusUI(state, msg),
        onFrame: (frame) => this.handleGestureFrame(frame),
      },
    });

    this.syncThemeUI(THEMES[0], 0);
    this.syncMorphUI(0);
    this.syncAudioUI({
      isPlaying: false,
      isMuted: false,
      mode: 'synth',
      trackName: this.audio.trackName,
    });
    this.renderPhotoStrip(
      this.scene.photoManager.items.map((it) => ({
        id: it.id,
        caption: it.caption,
        thumbUrl: it.thumbUrl,
        isDefault: it.isDefault,
      })),
      false
    );

    this.bindUIEvents();
    this.bindDragAndDrop();
    this.bindKeyboardShortcuts();

    this.lastAnimTime = performance.now();
    this.animate();
  }

  initEqualizerBars() {
    this.eqBarEls = [];
    for (let i = 0; i < 12; i++) {
      const bar = document.createElement('span');
      bar.className = 'eq-bar';
      this.dom.eqBars.appendChild(bar);
      this.eqBarEls.push(bar);
    }
  }

  initThemePicker() {
    this.themeSwatches = [];
    THEMES.forEach((theme, idx) => {
      const btn = document.createElement('button');
      btn.className = 'theme-swatch';
      btn.title = `${theme.name}（点击切换）`;
      btn.style.background = `linear-gradient(135deg, ${theme.accentHex}, ${theme.accentSecondaryHex})`;
      btn.style.setProperty('--swatch-glow', theme.accentHex);
      btn.addEventListener('click', () => {
        this.scene.applyTheme(idx, true);
        this.audio.playChime();
        this.showToast(`配色主题：${theme.name} ✨`);
      });
      this.dom.themePicker.appendChild(btn);
      this.themeSwatches.push(btn);
    });
  }

  applyCustomTextToDOM() {
    this.dom.heroTitle.textContent = this.customText.title;
    this.dom.heroSubtitle.textContent = this.customText.subtitle;
    this.dom.blessingText.textContent = this.customText.blessing;
    this.dom.blessingSign.textContent = this.customText.sign;
  }

  syncThemeUI(theme, idx) {
    document.documentElement.style.setProperty('--accent', theme.accentHex);
    document.documentElement.style.setProperty(
      '--accent-secondary',
      theme.accentSecondaryHex
    );
    document.documentElement.style.setProperty(
      '--accent-rgb',
      hexToRgbTuple(theme.accentHex)
    );
    this.gesture?.setAccentColor(theme.accentHex);

    this.themeSwatches.forEach((el, i) => {
      el.classList.toggle('active', i === idx);
    });
  }

  syncMorphUI(target) {
    const isGalaxy = target > 0.5;
    this.dom.modePillText.textContent = isGalaxy ? '星海漫游形态' : '圣诞树形态';
    this.dom.morphIcon.textContent = isGalaxy ? '🎄' : '🌌';
    this.dom.morphLabel.textContent = isGalaxy ? '聚合圣诞树' : '星海爆散';
    this.dom.btnMorph.classList.toggle('active', isGalaxy);
  }

  syncAudioUI(state) {
    this.dom.btnMusicPlay.classList.toggle('active', state.isPlaying);
    this.dom.musicPlayIcon.textContent = state.isPlaying ? '⏸' : '🎵';
    this.dom.musicPlayLabel.textContent = state.isPlaying ? '暂停' : '音乐';
    this.dom.btnMusicPlay.title = `${state.trackName}（点击播放/暂停）`;
    this.dom.btnMusicMute.textContent = state.isMuted ? '🔇' : '🔊';
  }

  syncCameraStatusUI(state, message) {
    this.dom.cameraDot.className = `hud-live-dot ${state}`;
    this.dom.hudStatusText.textContent = message;

    const isActive = state === 'active';
    const hasVideoPreview = isActive || Boolean(this.gesture?.stream);
    this.dom.hudPlaceholder.classList.toggle('hidden', hasVideoPreview);
    this.dom.btnCamera.classList.toggle('active', isActive);
    this.dom.btnCamera.textContent =
      state === 'loading'
        ? '加载中…'
        : isActive
        ? '关闭摄像头'
        : '开启摄像头';

    if (state === 'loading') {
      this.dom.gestureIcon.textContent = '⏳';
      this.dom.gestureLabel.textContent = message;
    } else if (state === 'error') {
      this.dom.gestureIcon.textContent = '⚠️';
      this.dom.gestureLabel.textContent = '加载失败，点右上角重试';
    } else if (state === 'active') {
      this.dom.gestureIcon.textContent = '✨';
      this.dom.gestureLabel.textContent = '等待手部入镜';
    }
  }

  syncFocusUI(focusedItem) {
    if (focusedItem) {
      this.dom.focusPillCaption.textContent = focusedItem.caption;
      this.dom.focusPill.classList.remove('hidden');
    } else {
      this.dom.focusPill.classList.add('hidden');
    }

    // Highlight focused thumbnail in photo drawer
    const cards = this.dom.photoStrip.querySelectorAll('.photo-thumb-card');
    cards.forEach((card) => {
      const cid = Number(card.dataset.id);
      card.classList.toggle('focused', focusedItem && focusedItem.id === cid);
    });
  }

  renderPhotoStrip(items, hasUserPhotos) {
    this.dom.photoCount.textContent = hasUserPhotos
      ? `${items.length} / 18 张我的照片`
      : `${items.length} 张默认圣诞卡片`;

    this.dom.photoStrip.innerHTML = '';
    const focused = this.scene?.photoManager?.getFocusedItem() ?? null;

    items.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'photo-thumb-card';
      card.dataset.id = String(item.id);
      if (focused && focused.id === item.id) {
        card.classList.add('focused');
      }

      const img = document.createElement('img');
      img.src = item.thumbUrl;
      img.alt = item.caption;

      const cap = document.createElement('div');
      cap.className = 'photo-thumb-caption';
      cap.textContent = item.caption;

      const delBtn = document.createElement('button');
      delBtn.className = 'photo-thumb-del';
      delBtn.title = '移除这张照片';
      delBtn.textContent = '×';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.scene.photoManager.removePhoto(item.id);
      });

      card.addEventListener('click', () => {
        this.pinchOwnedByGesture = false;
        this.scene.photoManager.focusById(item.id);
        this.audio.playChime();
      });

      card.append(img, cap, delBtn);
      this.dom.photoStrip.appendChild(card);
    });
  }

  handleGestureFrame(frame) {
    const info = GESTURE_LABELS[frame.gesture] || GESTURE_LABELS[GESTURES.NONE];
    this.dom.gestureIcon.textContent = info.icon;
    this.dom.gestureLabel.textContent = info.label;

    this.dom.legendChips.forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.gesture === frame.gesture);
    });

    if (!frame.detected) {
      this.scene.endHandSteering();
      if (this.wasPointing) {
        this.scene.stopStarlight();
        this.wasPointing = false;
      }
      if (this.pinchOwnedByGesture) {
        this.scene.releasePinchFocus();
        this.pinchOwnedByGesture = false;
      }
      return;
    }

    const g = frame.gesture;

    // 1. Open Palm -> Scatter into cosmic starlight galaxy + 360° orbit & zoom
    if (g === GESTURES.OPEN_PALM) {
      if (this.scene.morphTarget < 0.5) {
        this.scene.setMorphTarget(1);
        this.audio.playMorphWhoosh(true);
        this.showToast('🖐️ 星海爆散！移动手掌自由环游');
      }
      this.scene.steerFromHand(frame.palmX, frame.palmY, frame.palmScale);
    }
    // 2. Fist -> Assemble back into luxury Christmas tree + gentle orbit
    else if (g === GESTURES.FIST) {
      if (this.scene.morphTarget > 0.5) {
        this.scene.setMorphTarget(0);
        this.audio.playMorphWhoosh(false);
        this.showToast('✊ 星光凝聚！圣诞树重塑完成');
      }
      this.scene.steerFromHand(frame.palmX, frame.palmY, frame.palmScale);
    }
    // Neutral relaxed hand still steers smoothly without switching morph mode
    else if (g === GESTURES.NEUTRAL) {
      this.scene.steerFromHand(frame.palmX, frame.palmY, frame.palmScale);
    } else {
      this.scene.endHandSteering();
    }

    // 3. Pinch -> Grab and enlarge closest Polaroid photo
    if (g === GESTURES.PINCH) {
      if (!this.pinchOwnedByGesture) {
        const picked = this.scene.pinchFocusAtNDC(frame.pinchX, frame.pinchY);
        if (picked) {
          this.pinchOwnedByGesture = true;
          this.audio.playChime();
        }
      } else {
        this.scene.handParallaxX = frame.pinchX;
        this.scene.handParallaxY = frame.pinchY;
      }
    } else if (this.pinchOwnedByGesture) {
      this.scene.releasePinchFocus();
      this.pinchOwnedByGesture = false;
    }

    // 4. Index Finger Point -> 3D Starlight Brush Trail
    if (g === GESTURES.POINT) {
      this.scene.drawStarlightAtNDC(frame.indexX, frame.indexY);
      this.wasPointing = true;
    } else if (this.wasPointing) {
      this.scene.stopStarlight();
      this.wasPointing = false;
    }

    // 5. Peace (✌️) -> Cycle luxury color theme
    if (frame.triggeredPeace) {
      const next = this.scene.nextTheme();
      this.audio.playChime();
      this.showToast(`✌️ 比耶切换配色：${next.name}`);
    }

    // 6. Thumbs Up (👍) -> Grand Fireworks + Custom Christmas Blessing Card
    if (frame.triggeredThumbsUp) {
      this.triggerCelebration('👍 点赞彩蛋 · 圣诞烟花秀');
    }
  }

  triggerCelebration(toastMsg = null) {
    this.scene.launchFireworks(5, () => this.audio.playFireworkPop());
    this.audio.playChime();
    this.showBlessingBanner();
    if (toastMsg) {
      this.showToast(toastMsg);
    }
  }

  showBlessingBanner() {
    this.dom.blessingBanner.classList.remove('hidden');
    clearTimeout(this.blessingTimer);
    this.blessingTimer = setTimeout(() => {
      this.dom.blessingBanner.classList.add('hidden');
    }, 4800);
  }

  showToast(message) {
    this.dom.toast.textContent = message;
    this.dom.toast.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.dom.toast.classList.add('hidden');
    }, 2400);
  }

  toggleZenMode(force = null) {
    this.zenMode = force !== null ? force : !this.zenMode;
    this.dom.uiLayer.classList.toggle('zen-hidden', this.zenMode);
    this.dom.btnZenExit.classList.toggle('hidden', !this.zenMode);
  }

  openEditorModal() {
    this.dom.inputTitle.value = this.customText.title;
    this.dom.inputSubtitle.value = this.customText.subtitle;
    this.dom.inputBlessing.value = this.customText.blessing;
    this.dom.inputSign.value = this.customText.sign;
    this.dom.editorModal.classList.remove('hidden');
  }

  bindUIEvents() {
    // Camera toggle
    this.dom.btnCamera.addEventListener('click', async () => {
      if (this.gesture.running) {
        this.gesture.stop();
      } else {
        await this.gesture.start();
      }
    });

    // HUD collapse toggle
    this.dom.btnHudCollapse.addEventListener('click', () => {
      this.hudCollapsed = !this.hudCollapsed;
      this.dom.hudBody.classList.toggle('hidden', this.hudCollapsed);
      this.dom.btnHudCollapse.textContent = this.hudCollapsed ? '+' : '−';
    });

    // Morph toggle button
    this.dom.btnMorph.addEventListener('click', () => {
      const next = this.scene.toggleMorph();
      this.audio.playMorphWhoosh(next > 0.5);
      this.showToast(
        next > 0.5 ? '🌌 已切换至星海漫游形态' : '🎄 已聚合为奢华圣诞树'
      );
    });

    // Fireworks + blessing button
    this.dom.btnFireworks.addEventListener('click', () => {
      this.triggerCelebration();
    });

    // Photo drawer toggle & actions
    this.dom.btnPhotos.addEventListener('click', () => {
      const opening = this.dom.photoDrawer.classList.contains('hidden');
      this.dom.photoDrawer.classList.toggle('hidden', !opening);
      this.dom.btnPhotos.classList.toggle('active', opening);
      this.dom.focusPill.classList.toggle('drawer-open', opening);
    });

    this.dom.btnClosePhotos.addEventListener('click', () => {
      this.dom.photoDrawer.classList.add('hidden');
      this.dom.btnPhotos.classList.remove('active');
      this.dom.focusPill.classList.remove('drawer-open');
    });

    this.dom.btnUploadPhotos.addEventListener('click', () => {
      this.dom.photoFileInput.click();
    });

    this.dom.photoFileInput.addEventListener('change', async (e) => {
      const count = await this.scene.photoManager.addUserFiles(e.target.files);
      e.target.value = '';
      if (count > 0) {
        this.audio.playChime();
        this.showToast(`🖼️ 已将 ${count} 张照片制成发光拍立得挂上圣诞树！`);
      }
    });

    this.dom.btnFocusNext.addEventListener('click', () => {
      this.pinchOwnedByGesture = false;
      this.scene.photoManager.focusNext();
      this.audio.playChime();
    });

    this.dom.btnResetPhotos.addEventListener('click', () => {
      this.scene.photoManager.loadDefaultCards();
      this.showToast('已恢复默认圣诞艺术卡片 ✨');
    });

    this.dom.btnReleaseFocus.addEventListener('click', () => {
      this.pinchOwnedByGesture = false;
      this.scene.releasePinchFocus();
    });

    // Music controls
    this.dom.btnMusicPlay.addEventListener('click', () => {
      const playing = this.audio.togglePlay();
      if (playing) {
        this.showToast(`🎵 正在播放：${this.audio.trackName}`);
      }
    });

    this.dom.btnMusicUpload.addEventListener('click', () => {
      this.dom.musicFileInput.click();
    });

    this.dom.musicFileInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) {
        this.audio.loadCustomFile(file);
        this.showToast(`🎵 已载入音乐：${this.audio.trackName}`);
      }
    });

    this.dom.btnMusicMute.addEventListener('click', () => {
      this.audio.toggleMute();
    });

    // Custom title & blessing editor
    this.dom.btnEditText.addEventListener('click', () => this.openEditorModal());
    this.dom.heroTitle.addEventListener('dblclick', () => this.openEditorModal());

    this.dom.btnCloseEditor.addEventListener('click', () => {
      this.dom.editorModal.classList.add('hidden');
    });

    this.dom.editorModal.addEventListener('click', (e) => {
      if (e.target === this.dom.editorModal) {
        this.dom.editorModal.classList.add('hidden');
      }
    });

    this.dom.btnResetText.addEventListener('click', () => {
      this.dom.inputTitle.value = DEFAULT_TEXT.title;
      this.dom.inputSubtitle.value = DEFAULT_TEXT.subtitle;
      this.dom.inputBlessing.value = DEFAULT_TEXT.blessing;
      this.dom.inputSign.value = DEFAULT_TEXT.sign;
    });

    this.dom.btnSaveText.addEventListener('click', () => {
      this.customText = {
        title: this.dom.inputTitle.value.trim() || DEFAULT_TEXT.title,
        subtitle: this.dom.inputSubtitle.value.trim() || DEFAULT_TEXT.subtitle,
        blessing: this.dom.inputBlessing.value.trim() || DEFAULT_TEXT.blessing,
        sign: this.dom.inputSign.value.trim() || DEFAULT_TEXT.sign,
      };
      saveCustomText(this.customText);
      this.applyCustomTextToDOM();
      this.dom.editorModal.classList.add('hidden');
      this.audio.playChime();
      this.showToast('✨ 专属标题与祝福语已保存！');
    });

    // Guide modal
    this.dom.btnGuide.addEventListener('click', () => {
      this.dom.guideModal.classList.remove('hidden');
    });
    const closeGuide = () => this.dom.guideModal.classList.add('hidden');
    this.dom.btnCloseGuide.addEventListener('click', closeGuide);
    this.dom.btnOkGuide.addEventListener('click', closeGuide);
    this.dom.guideModal.addEventListener('click', (e) => {
      if (e.target === this.dom.guideModal) closeGuide();
    });

    // Zen mode
    this.dom.btnZen.addEventListener('click', () => this.toggleZenMode(true));
    this.dom.btnZenExit.addEventListener('click', () => this.toggleZenMode(false));
  }

  bindDragAndDrop() {
    let dragDepth = 0;

    window.addEventListener('dragenter', (e) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
      dragDepth++;
      this.dom.dropOverlay.classList.remove('hidden');
    });

    window.addEventListener('dragover', (e) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      e.preventDefault();
    });

    window.addEventListener('dragleave', (e) => {
      if (!e.dataTransfer?.types?.includes('Files')) return;
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) {
        this.dom.dropOverlay.classList.add('hidden');
      }
    });

    window.addEventListener('drop', async (e) => {
      if (!e.dataTransfer?.files?.length) return;
      e.preventDefault();
      dragDepth = 0;
      this.dom.dropOverlay.classList.add('hidden');

      const files = Array.from(e.dataTransfer.files);
      const imageFiles = files.filter((f) => f.type.startsWith('image/'));
      const audioFile = files.find((f) => f.type.startsWith('audio/'));

      if (imageFiles.length > 0) {
        const added = await this.scene.photoManager.addUserFiles(imageFiles);
        if (added > 0) {
          this.audio.playChime();
          this.showToast(`🖼️ 已挂上 ${added} 张新拍立得照片！`);
        }
      }
      if (audioFile) {
        this.audio.loadCustomFile(audioFile);
        this.showToast(`🎵 已开始播放：${this.audio.trackName}`);
      }
    });
  }

  bindKeyboardShortcuts() {
    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.code === 'Escape') {
        this.dom.editorModal.classList.add('hidden');
        this.dom.guideModal.classList.add('hidden');
        this.dom.photoDrawer.classList.add('hidden');
        this.dom.btnPhotos.classList.remove('active');
        this.dom.focusPill.classList.remove('drawer-open');
        this.pinchOwnedByGesture = false;
        this.scene.releasePinchFocus();
        if (this.zenMode) this.toggleZenMode(false);
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        const next = this.scene.toggleMorph();
        this.audio.playMorphWhoosh(next > 0.5);
      } else if (e.key === 'f' || e.key === 'F') {
        this.triggerCelebration();
      } else if (e.key === 't' || e.key === 'T') {
        const theme = this.scene.nextTheme();
        this.audio.playChime();
        this.showToast(`配色主题：${theme.name} ✨`);
      } else if (e.key === 'p' || e.key === 'P') {
        this.pinchOwnedByGesture = false;
        this.scene.photoManager.focusNext();
        this.audio.playChime();
      } else if (e.key === 'm' || e.key === 'M') {
        this.audio.togglePlay();
      } else if (e.key === 'h' || e.key === 'H') {
        this.toggleZenMode();
      }
    });
  }

  animate = () => {
    requestAnimationFrame(this.animate);
    const now = performance.now();
    const dt = Math.min((now - this.lastAnimTime) / 1000, 0.05);
    this.lastAnimTime = now;

    const metrics = this.audio.sampleMetrics(dt);
    this.scene.setAudioEnergy(metrics.beat, metrics.treble);

    // Update live HUD spectrum equalizer bars
    for (let i = 0; i < this.eqBarEls.length; i++) {
      const h = Math.round(3 + metrics.bars[i] * 17);
      this.eqBarEls[i].style.height = `${h}px`;
    }

    this.scene.update();
  };
}

const app = new ChristmasTreeApp();
window.__christmasTreeApp = app;
