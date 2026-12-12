import './styles/main.css';
import { THEMES } from './scene/themes.js';
import { TreeScene } from './scene/TreeScene.js';
import {
  GestureEngine,
  GESTURES,
  GESTURE_LABELS,
} from './gesture/GestureEngine.js';
import { AudioEngine } from './audio/AudioEngine.js';

const STORAGE_KEY = 'ai_christmas_tree_custom_text_v2';

const DEFAULT_BLESSINGS = [
  '愿星河长明，圣诞喜乐，万事顺遂，所愿皆成真！',
  '冬日有雪，夜空有星，愿你眼底永远闪着温暖的光。',
  '铃儿响叮当，好运正赶来，祝你圣诞快乐，岁岁常欢愉！',
  '把这一季的星光与落雪折进礼盒，送给最珍贵的你。',
  '愿平安夜的钟声，为你敲响一整年的惊喜与浪漫。',
  '雪花漫天飞舞时，愿所有美好与温柔都如约而至。',
  '星光落满松枝，愿你新的一年自由热烈、被爱包围！',
  '祝你圣诞树下有惊喜，冬日街头有热茶，身旁有爱人。',
  'May your winter sparkle with starlight, laughter, and endless warmth!',
  '愿璀璨烟花照亮你的梦想，每一个心愿都开花结果 ✨',
  '在漫天星海与飘雪之间，祝你永远保持热爱与童心。',
  '今夜星光为你而亮，祝你圣诞快乐，平安喜乐，不止今冬！',
];

const DEFAULT_TEXT = {
  title: 'MERRY CHRISTMAS',
  subtitle: '星光流转 · 单手挥洒魔法，双手点亮星河',
  blessings: [...DEFAULT_BLESSINGS],
  sign: 'WINTER MAGIC · 2026',
};

const BLESSING_STYLES = [
  { cls: '', ornament: '✦ ✦ ✦' },
  { cls: 'style-rose', ornament: '♥ ✦ ♥' },
  { cls: 'style-aurora', ornament: '❄ ✦ ❄' },
  { cls: 'style-starlight', ornament: '★ ✦ ★' },
];

const MODE_LABELS = {
  tree: '圣诞树形态',
  galaxy: '星海漫游形态',
  heart: '3D 跳动爱心形态',
};

const SNOW_MODE_UI = {
  normal: { icon: '❄️', label: '飘雪', toast: '❄️ 雪花已恢复轻盈飘落' },
  vortex: { icon: '🌀', label: '雪漩涡', toast: '🌀 雪花魔法：3D 冰雪漩涡已开启！' },
  reverse: { icon: '⏳', label: '雪倒流', toast: '⏳ 雪花魔法：时间倒流，飞雪逆空升起！' },
};

function hexToRgbTuple(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

function loadCustomText() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_TEXT, blessings: [...DEFAULT_BLESSINGS] };
    const parsed = JSON.parse(raw);
    const blessings =
      Array.isArray(parsed.blessings) && parsed.blessings.length > 0
        ? parsed.blessings
        : [...DEFAULT_BLESSINGS];
    return { ...DEFAULT_TEXT, ...parsed, blessings };
  } catch {
    return { ...DEFAULT_TEXT, blessings: [...DEFAULT_BLESSINGS] };
  }
}

function saveCustomText(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota issues
  }
}

class ChristmasTreeApp {
  constructor() {
    this.customText = loadCustomText();
    this.blessingBag = [];
    this.lastBlessing = '';
    this.lastStyleIdx = -1;

    this.toastTimer = null;
    this.blessingTimer = null;
    this.pinchOwnedByGesture = false;
    this.wasPointing = false;
    this.twoHandSnowActive = false;
    this.zenMode = false;
    this.hudCollapsed = false;
    this.activeLegendTab = 'single';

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
      tabSingle: document.getElementById('tab-single'),
      tabDouble: document.getElementById('tab-double'),
      legendSingle: document.getElementById('legend-single'),
      legendDouble: document.getElementById('legend-double'),
      legendChips: Array.from(document.querySelectorAll('.legend-chip')),

      focusPill: document.getElementById('focus-pill'),
      focusPillCaption: document.getElementById('focus-pill-caption'),
      btnFocusPrev: document.getElementById('btn-focus-prev'),
      btnFocusNextInline: document.getElementById('btn-focus-next-inline'),
      btnReleaseFocus: document.getElementById('btn-release-focus'),

      blessingBanner: document.getElementById('blessing-banner'),
      blessingOrnament: document.getElementById('blessing-ornament'),
      blessingText: document.getElementById('blessing-text'),
      blessingMeta: document.getElementById('blessing-meta'),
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
      btnHeart: document.getElementById('btn-heart'),
      themePicker: document.getElementById('theme-picker'),
      btnFireworks: document.getElementById('btn-fireworks'),
      btnMeteor: document.getElementById('btn-meteor'),
      btnLightshow: document.getElementById('btn-lightshow'),
      btnSnow: document.getElementById('btn-snow'),
      snowIcon: document.getElementById('snow-icon'),
      snowLabel: document.getElementById('snow-label'),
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
      onModeChanged: (mode) => this.syncModeUI(mode),
      onLightShowChanged: (active) => this.syncLightShowUI(active),
      onSnowModeChanged: (snowMode) => this.syncSnowUI(snowMode),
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
    this.syncModeUI('tree');
    this.syncLightShowUI(false);
    this.syncSnowUI('normal');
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
    this.dom.blessingSign.textContent = this.customText.sign;
    this.blessingBag = [];
  }

  pickNextRandomBlessing() {
    const list =
      this.customText.blessings && this.customText.blessings.length > 0
        ? this.customText.blessings
        : DEFAULT_BLESSINGS;

    if (list.length === 1) return list[0];

    if (this.blessingBag.length === 0) {
      this.blessingBag = [...list].sort(() => Math.random() - 0.5);
      // Prevent back-to-back duplicate on reshuffle
      if (this.blessingBag[0] === this.lastBlessing && this.blessingBag.length > 1) {
        const swap = this.blessingBag.shift();
        this.blessingBag.push(swap);
      }
    }

    const picked = this.blessingBag.shift();
    this.lastBlessing = picked;
    return picked;
  }

  setLegendTab(tab) {
    if (this.activeLegendTab === tab) return;
    this.activeLegendTab = tab;
    const isDouble = tab === 'double';
    this.dom.tabSingle.classList.toggle('active', !isDouble);
    this.dom.tabDouble.classList.toggle('active', isDouble);
    this.dom.legendSingle.classList.toggle('hidden', isDouble);
    this.dom.legendDouble.classList.toggle('hidden', !isDouble);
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
    this.gesture?.setAccentColor(theme.accentHex, theme.accentSecondaryHex);

    this.themeSwatches.forEach((el, i) => {
      el.classList.toggle('active', i === idx);
    });
  }

  syncModeUI(mode) {
    this.dom.modePillText.textContent = MODE_LABELS[mode] || '圣诞树形态';

    const isGalaxy = mode === 'galaxy';
    const isHeart = mode === 'heart';

    this.dom.morphIcon.textContent = isGalaxy ? '🎄' : '🌌';
    this.dom.morphLabel.textContent = isGalaxy ? '聚树' : '星海';
    this.dom.btnMorph.classList.toggle('active', isGalaxy);
    this.dom.btnHeart.classList.toggle('active', isHeart);
  }

  syncLightShowUI(active) {
    this.dom.btnLightshow.classList.toggle('active', active);
  }

  syncSnowUI(snowMode) {
    const cfg = SNOW_MODE_UI[snowMode] || SNOW_MODE_UI.normal;
    this.dom.snowIcon.textContent = cfg.icon;
    this.dom.snowLabel.textContent = cfg.label;
    this.dom.btnSnow.classList.toggle('active', snowMode !== 'normal');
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
      this.dom.gestureLabel.textContent = '等待单/双手入镜';
    }
  }

  syncFocusUI(focusedItem) {
    if (focusedItem) {
      this.dom.focusPillCaption.textContent = focusedItem.caption;
      this.dom.focusPill.classList.remove('hidden');
    } else {
      this.dom.focusPill.classList.add('hidden');
    }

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

    // Auto-switch HUD legend tab when user raises both hands
    if (frame.handCount >= 2) {
      this.setLegendTab('double');
    } else if (frame.handCount === 1 && frame.gesture !== GESTURES.NONE) {
      this.setLegendTab('single');
    }

    this.dom.legendChips.forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.gesture === frame.gesture);
    });

    if (!frame.detected) {
      this.scene.endHandSteering();
      if (this.twoHandSnowActive) {
        this.scene.setSnowMode('normal');
        this.twoHandSnowActive = false;
      }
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

    // --- TWO-HAND MAGIC GESTURES ---
    // 1. Two-Hand Heart (🫶) -> Morph entire tree into beating 3D Starlight Heart!
    if (frame.triggeredHeart) {
      const enteringHeart = this.scene.toggleHeartMode();
      if (enteringHeart) {
        this.audio.playHeartChime();
        this.showToast('🫶 双手比心！圣诞树化作 3D 跳动星光爱心');
      } else {
        this.audio.playMorphWhoosh(false);
        this.showToast('🎄 已重塑回奢华圣诞树');
      }
    }

    // 2. Two-Hand Prayer (🙏) -> 3D Meteor Shower + Golden Wish Wave!
    if (frame.triggeredPray) {
      this.triggerWishMeteorShower('🙏 双手合十许愿 · 璀璨流星雨降临！');
    }

    // 3. Two-Hand Holographic Scale & Snow Vortex / Time-Reversal Magic (🙌)
    if (g === GESTURES.TWO_HAND_SCALE) {
      this.twoHandSnowActive = true;
      this.scene.steerTwoHands(
        frame.twoHandSpan,
        frame.twoHandTilt,
        frame.twoHandAvgY
      );
    } else {
      if (this.twoHandSnowActive) {
        this.scene.setSnowMode('normal');
        this.twoHandSnowActive = false;
      }

      // --- SINGLE-HAND STEERING & MORPH ---
      if (g === GESTURES.OPEN_PALM) {
        if (this.scene.mode !== 'galaxy') {
          this.scene.setMode('galaxy');
          this.audio.playMorphWhoosh(true);
          this.showToast('🖐️ 星海爆散！移动手掌自由环游');
        }
        this.scene.steerFromHand(frame.palmX, frame.palmY, frame.palmScale);
      } else if (g === GESTURES.FIST) {
        if (this.scene.mode !== 'tree') {
          this.scene.setMode('tree');
          this.audio.playMorphWhoosh(false);
          this.showToast('✊ 星光凝聚！圣诞树重塑完成');
        }
        this.scene.steerFromHand(frame.palmX, frame.palmY, frame.palmScale);
      } else if (g === GESTURES.NEUTRAL) {
        this.scene.steerFromHand(frame.palmX, frame.palmY, frame.palmScale);
      } else {
        this.scene.endHandSteering();
      }
    }

    // 4. Swipe Wave (👋) -> Flip next / prev Polaroid when inspecting a photo!
    if (frame.swipeDir && this.scene.photoManager.getFocusedItem()) {
      if (frame.swipeDir === 'left') {
        this.scene.photoManager.focusNext();
        this.showToast('👋 向左挥手 · 下一张回忆');
      } else {
        this.scene.photoManager.focusPrev();
        this.showToast('👋 向右挥手 · 上一张回忆');
      }
      this.audio.playChime();
    }

    // 5. Pinch (🤏) -> Grab & focus closest Polaroid photo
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

    // 6. Index Finger Point (☝️) -> 3D Starlight Brush Trail
    if (g === GESTURES.POINT) {
      this.scene.drawStarlightAtNDC(frame.indexX, frame.indexY);
      this.wasPointing = true;
    } else if (this.wasPointing) {
      this.scene.stopStarlight();
      this.wasPointing = false;
    }

    // 7. Peace (✌️) -> Cycle luxury theme
    if (frame.triggeredPeace) {
      const next = this.scene.nextTheme();
      this.audio.playChime();
      this.showToast(`✌️ 比耶切换配色：${next.name}`);
    }

    // 8. Thumbs Up (👍) -> 7-Pattern Random Fireworks + Random Multi-Style Blessing
    if (frame.triggeredThumbsUp) {
      this.triggerCelebration('👍 点赞彩蛋 · 随机花式烟花与祝福');
    }

    // 9. ILY / Rock-On (🤟) -> Toggle Aurora Cascade Light Show!
    if (frame.triggeredIly) {
      const active = this.scene.toggleLightShow();
      this.audio.playChime();
      this.showToast(
        active ? '🤟 极光流光瀑布灯光秀已开启！' : '🤟 已退出极光灯光秀'
      );
    }
  }

  triggerCelebration(toastMsg = null) {
    const count = 5 + Math.floor(Math.random() * 3); // 5-7 staggered varied shells
    const patternNames = this.scene.launchFireworks(count, () =>
      this.audio.playFireworkPop()
    );
    this.audio.playChime();
    const metaLabel =
      patternNames && patternNames.length > 0
        ? `🎆 本轮烟花：${patternNames.join(' · ')}`
        : '';
    this.showBlessingBanner(metaLabel);
    if (toastMsg) {
      this.showToast(toastMsg);
    }
  }

  triggerWishMeteorShower(toastMsg = '🌠 许愿流星雨划过夜空，心愿已点亮！') {
    this.scene.triggerWishMeteorShower();
    this.audio.playWishArpeggio();
    this.showBlessingBanner('🌠 许愿流星雨 · 树心金波直冲星顶', 2);
    if (toastMsg) {
      this.showToast(toastMsg);
    }
  }

  showBlessingBanner(metaText = '', forcedStyleIdx = null) {
    const blessing = this.pickNextRandomBlessing();
    let styleIdx =
      forcedStyleIdx !== null
        ? forcedStyleIdx
        : Math.floor(Math.random() * BLESSING_STYLES.length);
    if (forcedStyleIdx === null && styleIdx === this.lastStyleIdx) {
      styleIdx = (styleIdx + 1) % BLESSING_STYLES.length;
    }
    this.lastStyleIdx = styleIdx;

    const style = BLESSING_STYLES[styleIdx];
    this.dom.blessingBanner.className = `blessing-banner ${style.cls}`.trim();
    this.dom.blessingOrnament.textContent = style.ornament;
    this.dom.blessingText.textContent = blessing;
    this.dom.blessingMeta.textContent = metaText;
    this.dom.blessingMeta.classList.toggle('hidden', !metaText);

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
    }, 2600);
  }

  toggleZenMode(force = null) {
    this.zenMode = force !== null ? force : !this.zenMode;
    this.dom.uiLayer.classList.toggle('zen-hidden', this.zenMode);
    this.dom.btnZenExit.classList.toggle('hidden', !this.zenMode);
  }

  openEditorModal() {
    this.dom.inputTitle.value = this.customText.title;
    this.dom.inputSubtitle.value = this.customText.subtitle;
    this.dom.inputBlessing.value = this.customText.blessings.join('\n');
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

    // HUD collapse & legend tabs
    this.dom.btnHudCollapse.addEventListener('click', () => {
      this.hudCollapsed = !this.hudCollapsed;
      this.dom.hudBody.classList.toggle('hidden', this.hudCollapsed);
      this.dom.btnHudCollapse.textContent = this.hudCollapsed ? '+' : '−';
    });
    this.dom.tabSingle.addEventListener('click', () => this.setLegendTab('single'));
    this.dom.tabDouble.addEventListener('click', () => this.setLegendTab('double'));

    // Galaxy morph button
    this.dom.btnMorph.addEventListener('click', () => {
      const next = this.scene.toggleMorph();
      this.audio.playMorphWhoosh(next > 0.5);
      this.showToast(
        next > 0.5 ? '🌌 已切换至星海漫游形态' : '🎄 已聚合为奢华圣诞树'
      );
    });

    // 3D Beating Heart morph button
    this.dom.btnHeart.addEventListener('click', () => {
      const isHeart = this.scene.toggleHeartMode();
      if (isHeart) {
        this.audio.playHeartChime();
        this.showToast('💖 圣诞树已化作 3D 跳动星光爱心！');
      } else {
        this.audio.playMorphWhoosh(false);
        this.showToast('🎄 已重塑回奢华圣诞树');
      }
    });

    // Fireworks + random blessings
    this.dom.btnFireworks.addEventListener('click', () => {
      this.triggerCelebration();
    });

    // Wish Meteor Shower button
    this.dom.btnMeteor.addEventListener('click', () => {
      this.triggerWishMeteorShower();
    });

    // Aurora Waterfall Light Show toggle
    this.dom.btnLightshow.addEventListener('click', () => {
      const active = this.scene.toggleLightShow();
      this.audio.playChime();
      this.showToast(
        active ? '🌈 极光流光瀑布灯光秀已开启！' : '🌈 已关闭极光灯光秀'
      );
    });

    // Snow Magic cycle (Normal / Vortex / Reverse Time)
    this.dom.btnSnow.addEventListener('click', () => {
      const next = this.scene.cycleSnowMode();
      this.audio.playChime();
      this.showToast(SNOW_MODE_UI[next].toast);
    });

    // Photo drawer toggle & controls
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

    this.dom.btnFocusPrev.addEventListener('click', () => {
      this.pinchOwnedByGesture = false;
      this.scene.photoManager.focusPrev();
      this.audio.playChime();
    });

    this.dom.btnFocusNextInline.addEventListener('click', () => {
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

    // Custom title & multi-blessing editor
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
      this.dom.inputBlessing.value = DEFAULT_BLESSINGS.join('\n');
      this.dom.inputSign.value = DEFAULT_TEXT.sign;
    });

    this.dom.btnSaveText.addEventListener('click', () => {
      const lines = this.dom.inputBlessing.value
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);

      this.customText = {
        title: this.dom.inputTitle.value.trim() || DEFAULT_TEXT.title,
        subtitle: this.dom.inputSubtitle.value.trim() || DEFAULT_TEXT.subtitle,
        blessings: lines.length > 0 ? lines : [...DEFAULT_BLESSINGS],
        sign: this.dom.inputSign.value.trim() || DEFAULT_TEXT.sign,
      };
      saveCustomText(this.customText);
      this.applyCustomTextToDOM();
      this.dom.editorModal.classList.add('hidden');
      this.audio.playChime();
      this.showToast(`✨ 已保存专属标题与 ${this.customText.blessings.length} 条随机祝福！`);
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
      } else if (e.key === 'l' || e.key === 'L') {
        const isHeart = this.scene.toggleHeartMode();
        if (isHeart) this.audio.playHeartChime();
        else this.audio.playMorphWhoosh(false);
      } else if (e.key === 'f' || e.key === 'F') {
        this.triggerCelebration();
      } else if (e.key === 's' || e.key === 'S') {
        this.triggerWishMeteorShower();
      } else if (e.key === 'd' || e.key === 'D') {
        const active = this.scene.toggleLightShow();
        this.audio.playChime();
        this.showToast(active ? '🌈 极光灯光秀已开启！' : '🌈 已关闭极光灯光秀');
      } else if (e.key === 'n' || e.key === 'N') {
        const next = this.scene.cycleSnowMode();
        this.audio.playChime();
        this.showToast(SNOW_MODE_UI[next].toast);
      } else if (e.key === 't' || e.key === 'T') {
        const theme = this.scene.nextTheme();
        this.audio.playChime();
        this.showToast(`配色主题：${theme.name} ✨`);
      } else if (e.key === 'p' || e.key === 'P') {
        this.pinchOwnedByGesture = false;
        this.scene.photoManager.focusNext();
        this.audio.playChime();
      } else if (e.key === 'ArrowRight' && this.scene.photoManager.getFocusedItem()) {
        this.scene.photoManager.focusNext();
        this.audio.playChime();
      } else if (e.key === 'ArrowLeft' && this.scene.photoManager.getFocusedItem()) {
        this.scene.photoManager.focusPrev();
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

    for (let i = 0; i < this.eqBarEls.length; i++) {
      const h = Math.round(3 + metrics.bars[i] * 17);
      this.eqBarEls[i].style.height = `${h}px`;
    }

    this.scene.update();
  };
}

const app = new ChristmasTreeApp();
window.__christmasTreeApp = app;
