import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { THEMES } from './themes.js';
import {
  createGlowSpriteTexture,
  createSnowflakeTexture,
  createStarHaloTexture,
  createCandyCaneTexture,
} from './textures.js';
import { FireworksSystem } from './FireworksSystem.js';
import { MeteorShowerSystem } from './MeteorShowerSystem.js';
import { StarlightTrail } from './StarlightTrail.js';
import { PhotoManager } from './PhotoManager.js';

const TREE_PARTICLE_COUNT = 15000;
const RIBBON_PARTICLE_COUNT = 2000;
const SNOW_COUNT = 1800;
const BG_STAR_COUNT = 1600;
const BAUBLE_COUNT = 96;
const GEM_COUNT = 42;
const GIFT_COUNT = 24;
const FLAKE_CHARM_COUNT = 14;
const CANE_COUNT = 12;
const REINDEER_COUNT = 12;

export class TreeScene {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.themeIndex = 0;
    this.theme = THEMES[0];

    // Three morphological modes: 'tree' | 'galaxy' | 'heart'
    this.mode = 'tree';
    this.morphTarget = 0; // galaxy
    this.morphValue = 0;
    this.heartTarget = 0; // 3D beating starlight heart
    this.heartValue = 0;

    // Special interactive visual modes
    this.lightShowActive = false;
    this.lightShowValue = 0;
    this.wishWaveProgress = 2.0; // > 1.4 = inactive
    this.snowMode = 'normal'; // 'normal' | 'vortex' | 'reverse'
    this.snowVortexStrength = 0;
    this.snowReverseStrength = 0;

    this.beatEnergy = 0;
    this.trebleEnergy = 0;
    this.windBoostX = 0;

    // Original c07d17f camera framing
    this.cameraTarget = new THREE.Vector3(0, 0.95, 0);
    this.camAzimuth = 0.25;
    this.camAzimuthTarget = 0.25;
    this.camPolar = 1.46;
    this.camPolarTarget = 1.46;
    this.camDistance = 21.4;
    this.camDistanceTarget = 21.4;
    this.autoRotateEnabled = true;
    this.handSteeringActive = false;
    this.handParallaxX = 0;
    this.handParallaxY = 0;

    // Mouse / touch interaction state
    this.isPointerDown = false;
    this.isShiftDrawing = false;
    this.pointerMoved = false;
    this.lastPointerX = 0;
    this.lastPointerY = 0;

    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.disposed = false;

    this.initRenderer();
    this.initLights();
    this.initTextures();

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    this.initBackgroundStars();
    this.initFloorHalo();
    this.initInnerTreeCore();
    this.initTreeParticles();
    this.initRibbonParticles();
    this.initOrnaments();
    this.initHolidayCharms();
    this.initTopperStar();
    this.initSnowfall();

    this.fireworks = new FireworksSystem(this.scene, this.glowTexture);
    this.meteorShower = new MeteorShowerSystem(this.scene, this.glowTexture);
    this.starlightTrail = new StarlightTrail(
      this.scene,
      this.glowTexture,
      this.haloTexture
    );
    this.photoManager = new PhotoManager(
      this.worldGroup,
      callbacks.onPhotosChanged,
      callbacks.onFocusChanged
    );

    this.applyTheme(0, false);
    this.bindPointerEvents();
    this.onResize();
    window.addEventListener('resize', this.handleResize);
  }

  initRenderer() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.theme.bgHex);
    this.scene.fog = new THREE.FogExp2(this.theme.fogHex, this.theme.fogDensity);

    this.camera = new THREE.PerspectiveCamera(
      46,
      window.innerWidth / window.innerHeight,
      0.1,
      160
    );

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.95;
    pmrem.dispose();

    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.42,
      0.38,
      0.88
    );
    this.composer.addPass(this.bloomPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  initLights() {
    this.ambientLight = new THREE.AmbientLight(this.theme.lights.ambient, 1.3);
    this.scene.add(this.ambientLight);

    this.keyLight = new THREE.DirectionalLight(this.theme.lights.key, 2.2);
    this.keyLight.position.set(10, 14, 12);
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.PointLight(this.theme.lights.rim, 28, 36, 1.6);
    this.rimLight.position.set(-10, 4, -8);
    this.scene.add(this.rimLight);

    this.accentLight = new THREE.PointLight(this.theme.lights.accent, 22, 32, 1.6);
    this.accentLight.position.set(8, -2, 8);
    this.scene.add(this.accentLight);

    this.topperLight = new THREE.PointLight(this.theme.starColor, 20, 28, 1.5);
    this.topperLight.position.set(0, 7.1, 0);
    this.scene.add(this.topperLight);
  }

  initTextures() {
    this.glowTexture = createGlowSpriteTexture(128);
    this.snowTexture = createSnowflakeTexture(128);
    this.haloTexture = createStarHaloTexture(256);
    this.candyCaneTexture = createCandyCaneTexture();
  }

  initBackgroundStars() {
    const positions = new Float32Array(BG_STAR_COUNT * 3);
    const sizes = new Float32Array(BG_STAR_COUNT);
    const phases = new Float32Array(BG_STAR_COUNT);

    for (let i = 0; i < BG_STAR_COUNT; i++) {
      const r = 34 + Math.random() * 55;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi) * 0.75 + 6;
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      sizes[i] = 0.55 + Math.random() * 1.4;
      phases[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.bgStarMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.glowTexture },
        uTime: { value: 0 },
        uColor: { value: new THREE.Color('#dbeeff') },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      },
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vAlpha;

        void main() {
          vAlpha = 0.25 + 0.55 * (0.5 + 0.5 * sin(uTime * 1.6 + aPhase));
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(aSize * uPixelRatio * (180.0 / max(-mv.z, 1.0)), 1.0, 12.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uColor;
        varying float vAlpha;

        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          if (tex.a < 0.04) discard;
          gl_FragColor = vec4(uColor, tex.a * vAlpha * 0.75);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.bgStars = new THREE.Points(geo, this.bgStarMaterial);
    this.scene.add(this.bgStars);
  }

  initFloorHalo() {
    // Original c07d17f clean dark obsidian starry floor + delicate golden halo rings
    this.floorGroup = new THREE.Group();
    this.floorGroup.position.y = -6.28;
    this.worldGroup.add(this.floorGroup);

    this.floorRingMats = [];
    const ringRadii = [
      [5.1, 5.22, 0.45],
      [6.4, 6.48, 0.24],
      [3.3, 3.36, 0.28],
    ];

    for (const [inner, outer, opacity] of ringRadii) {
      const geo = new THREE.RingGeometry(inner, outer, 96);
      const mat = new THREE.MeshBasicMaterial({
        color: this.theme.floorGlow,
        transparent: true,
        opacity,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      this.floorGroup.add(mesh);
      this.floorRingMats.push({ mat, baseOpacity: opacity });
    }

    const discGeo = new THREE.CircleGeometry(6.8, 64);
    this.floorDiscMat = new THREE.MeshBasicMaterial({
      map: this.glowTexture,
      color: this.theme.floorGlow,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const disc = new THREE.Mesh(discGeo, this.floorDiscMat);
    disc.rotation.x = -Math.PI / 2;
    this.floorGroup.add(disc);
  }

  initInnerTreeCore() {
    // Original c07d17f deep dark-velvet emerald layered inner core for luxury contrast
    this.innerCoreGroup = new THREE.Group();
    this.innerCoreMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.theme.foliagePrimary).multiplyScalar(0.24),
      roughness: 0.82,
      metalness: 0.14,
      transparent: true,
      opacity: 0.88,
    });

    const tiers = [
      { y: -4.2, r: 4.15, h: 3.6 },
      { y: -1.9, r: 3.45, h: 3.5 },
      { y: 0.4, r: 2.75, h: 3.3 },
      { y: 2.5, r: 2.02, h: 3.1 },
      { y: 4.5, r: 1.25, h: 3.2 },
    ];

    for (const tier of tiers) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(tier.r, tier.h, 28, 1, false),
        this.innerCoreMat
      );
      cone.position.y = tier.y;
      this.innerCoreGroup.add(cone);
    }

    this.worldGroup.add(this.innerCoreGroup);
  }

  sampleTreeSurfacePoint(normH, radiusOffset = 0, fullness = 0.85) {
    const y = -6.0 + normH * 12.6;
    const baseRadius = Math.pow(1.0 - normH, 0.88) * 4.85;
    const tierScallop =
      1.0 + 0.16 * Math.sin(normH * Math.PI * 16.0) * (1.0 - normH * 0.45);
    const maxR = Math.max(0.14, baseRadius * tierScallop);
    const r =
      maxR * (1.0 - fullness + fullness * Math.sqrt(Math.random())) + radiusOffset;
    const angle = Math.random() * Math.PI * 2;
    return {
      x: Math.cos(angle) * r,
      y,
      z: Math.sin(angle) * r,
      angle,
      r,
    };
  }

  sampleGalaxyPoint(biasOuter = false) {
    const arm = Math.floor(Math.random() * 3);
    const armAngle = (arm / 3) * Math.PI * 2;
    const dist = biasOuter
      ? 5.0 + Math.pow(Math.random(), 0.72) * 13.5
      : 1.2 + Math.pow(Math.random(), 0.68) * 15.8;
    const spin = dist * 0.44;
    const spread = (0.35 + dist * 0.11) * (Math.random() - 0.5) * 2.2;
    const angle = armAngle + spin + spread * 0.28;

    const x = Math.cos(angle) * dist + (Math.random() - 0.5) * 1.4;
    const y =
      (Math.random() - 0.5) * (3.6 - Math.min(dist * 0.14, 2.2)) +
      Math.sin(dist * 0.4) * 0.5;
    const z = Math.sin(angle) * dist + (Math.random() - 0.5) * 1.4;

    const tilt = 0.32;
    const ty = y * Math.cos(tilt) - z * Math.sin(tilt);
    const tz = y * Math.sin(tilt) + z * Math.cos(tilt);
    return { x, y: ty + 0.3, z: tz };
  }

  sampleHeartPoint(shellBias = 0.82) {
    const t = Math.random() * Math.PI * 2;
    const hx = 16 * Math.pow(Math.sin(t), 3);
    const hy =
      13 * Math.cos(t) -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t);

    const fill =
      Math.random() < shellBias
        ? 0.86 + Math.random() * 0.16
        : 0.28 + Math.pow(Math.random(), 0.55) * 0.65;

    const edgeFactor = Math.max(
      0.15,
      Math.sqrt(Math.max(0, 1.0 - Math.pow(fill * 0.92, 2)))
    );
    const zSign = Math.random() < 0.5 ? -1 : 1;
    const zDepth =
      zSign *
      (0.45 + Math.random() * 0.55) *
      (1.2 + edgeFactor * 2.4) *
      (0.45 + 0.55 * Math.abs(Math.sin(t)));

    const scale = 0.35;
    return {
      x: hx * scale * fill + (Math.random() - 0.5) * 0.18,
      y: hy * scale * fill + 1.05 + (Math.random() - 0.5) * 0.18,
      z: zDepth * (0.75 + 0.25 * fill),
    };
  }

  initTreeParticles() {
    const treePositions = new Float32Array(TREE_PARTICLE_COUNT * 3);
    const galaxyPositions = new Float32Array(TREE_PARTICLE_COUNT * 3);
    const heartPositions = new Float32Array(TREE_PARTICLE_COUNT * 3);
    const colors = new Float32Array(TREE_PARTICLE_COUNT * 3);
    const sizes = new Float32Array(TREE_PARTICLE_COUNT);
    const randoms = new Float32Array(TREE_PARTICLE_COUNT);
    const kinds = new Float32Array(TREE_PARTICLE_COUNT);

    this.treeParticleKinds = kinds;
    this.treeParticleSubIndex = new Uint8Array(TREE_PARTICLE_COUNT);

    for (let i = 0; i < TREE_PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      const roll = Math.random();
      let kind = 0;
      if (roll > 0.93) kind = 3;
      else if (roll > 0.81) kind = 2;
      else if (roll > 0.62) kind = 1;

      kinds[i] = kind;
      this.treeParticleSubIndex[i] = Math.floor(Math.random() * 4);
      randoms[i] = Math.random();

      const normH = Math.pow(Math.random(), 0.78);
      let tp;
      if (kind === 3) {
        tp = this.sampleTreeSurfacePoint(normH, 0.35 + Math.random() * 1.25, 0.12);
        sizes[i] = 0.42 + Math.random() * 0.52;
      } else if (kind === 2) {
        tp = this.sampleTreeSurfacePoint(normH, 0.12 + Math.random() * 0.24, 0.16);
        sizes[i] = 0.72 + Math.random() * 0.82;
      } else if (kind === 1) {
        tp = this.sampleTreeSurfacePoint(normH, 0.06, 0.24);
        sizes[i] = 0.45 + Math.random() * 0.5;
      } else {
        tp = this.sampleTreeSurfacePoint(normH, 0.02, 0.38);
        sizes[i] = 0.44 + Math.random() * 0.56;
      }

      treePositions[i3] = tp.x;
      treePositions[i3 + 1] = tp.y;
      treePositions[i3 + 2] = tp.z;

      const gp = this.sampleGalaxyPoint(kind === 3);
      galaxyPositions[i3] = gp.x;
      galaxyPositions[i3 + 1] = gp.y;
      galaxyPositions[i3 + 2] = gp.z;

      const hp = this.sampleHeartPoint(kind === 0 ? 0.84 : 0.9);
      heartPositions[i3] = hp.x;
      heartPositions[i3 + 1] = hp.y;
      heartPositions[i3 + 2] = hp.z;
    }

    this.treeGeo = new THREE.BufferGeometry();
    this.treeGeo.setAttribute('position', new THREE.BufferAttribute(treePositions, 3));
    this.treeGeo.setAttribute('aGalaxyPos', new THREE.BufferAttribute(galaxyPositions, 3));
    this.treeGeo.setAttribute('aHeartPos', new THREE.BufferAttribute(heartPositions, 3));
    this.treeGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    this.treeGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this.treeGeo.setAttribute('aRandom', new THREE.BufferAttribute(randoms, 1));
    this.treeGeo.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));

    this.treeMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.glowTexture },
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uHeart: { value: 0 },
        uHeartbeat: { value: 0 },
        uLightShow: { value: 0 },
        uWishWave: { value: 2.0 },
        uBeat: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aGalaxyPos;
        attribute vec3 aHeartPos;
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aRandom;
        attribute float aKind;

        uniform float uTime;
        uniform float uMorph;
        uniform float uHeart;
        uniform float uHeartbeat;
        uniform float uLightShow;
        uniform float uWishWave;
        uniform float uBeat;
        uniform float uPixelRatio;

        varying vec3 vColor;
        varying float vAlpha;
        varying float vBrightness;

        vec3 hsv2rgb(vec3 c) {
          vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
          vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
          return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
        }

        void main() {
          float delay = aRandom * 0.24;

          float tg = clamp((uMorph - delay) / (1.0 - 0.24), 0.0, 1.0);
          float smoothG = tg * tg * (3.0 - 2.0 * tg);

          float th = clamp((uHeart - delay * 0.8) / (1.0 - 0.19), 0.0, 1.0);
          float smoothH = th * th * (3.0 - 2.0 * th);

          vec3 pos = mix(position, aGalaxyPos, smoothG);
          pos = mix(pos, aHeartPos, smoothH);

          float vortex = sin(smoothG * 3.14159265) + sin(smoothH * 3.14159265) * 0.7;
          float swirlAngle = vortex * (1.8 + aRandom * 1.4);
          float cs = cos(swirlAngle);
          float sn = sin(swirlAngle);
          pos.xz = mat2(cs, -sn, sn, cs) * pos.xz;
          pos.y += vortex * (aRandom - 0.5) * 2.2;

          if (smoothH > 0.01) {
            vec3 hc = vec3(0.0, 1.05, 0.0);
            pos = hc + (pos - hc) * (1.0 + uHeartbeat * 0.085 * smoothH);
          }

          float disperse = max(smoothG, smoothH);
          float breath = sin(uTime * 1.8 + aRandom * 25.0 + pos.y * 0.6) * 0.06;
          pos.x += breath * (0.4 + disperse * 1.4);
          pos.y += cos(uTime * 1.4 + aRandom * 18.0) * (0.04 + disperse * 0.14);

          if (aKind > 1.5) {
            pos *= 1.0 + uBeat * 0.032;
          }

          float normY = clamp((pos.y + 6.0) / 12.6, 0.0, 1.0);
          float wishPulse = exp(-pow(normY - uWishWave, 2.0) * 48.0);

          vec3 col = aColor;

          if (smoothH > 0.01) {
            vec3 roseA = vec3(1.0, 0.24, 0.48);
            vec3 roseB = vec3(1.0, 0.72, 0.84);
            vec3 roseGold = vec3(1.0, 0.84, 0.58);
            vec3 heartCol = mix(roseA, (aRandom > 0.68 ? roseGold : roseB), aRandom);
            col = mix(col, heartCol, smoothH * 0.86);
          }

          if (uLightShow > 0.01) {
            float cascadeHue = fract(normY * 0.85 + uTime * 0.42 + aRandom * 0.14);
            float scanWave = 0.5 + 0.5 * sin(normY * 9.0 + uTime * 5.5);
            vec3 aurora = hsv2rgb(vec3(cascadeHue, 0.82, 1.0));
            col = mix(col, aurora, uLightShow * (0.45 + 0.5 * scanWave));
          }

          col = mix(col, vec3(1.0, 0.94, 0.7), wishPulse * 0.85);

          float twinkleSpeed = aKind > 1.5 ? 4.8 : 2.1;
          float twinkle = 0.65 + 0.35 * sin(uTime * twinkleSpeed + aRandom * 62.8);

          float baseAlpha = 0.26;
          float baseBright = 0.68;
          if (aKind > 2.5) {
            baseAlpha = 0.46;
            baseBright = 1.05;
          } else if (aKind > 1.5) {
            baseAlpha = 0.76;
            baseBright = 1.28 + uBeat * 0.65;
          } else if (aKind > 0.5) {
            baseAlpha = 0.34;
            baseBright = 0.88 + uBeat * 0.2;
          }

          vColor = col;
          vAlpha = min(1.0, baseAlpha * (1.0 + disperse * 0.65) + wishPulse * 0.45) * twinkle;
          vBrightness = baseBright * (1.0 + disperse * 0.24 + uLightShow * 0.32 + uHeartbeat * smoothH * 0.32) + wishPulse * 0.95;

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          float beatSize = aKind > 1.5 ? (1.0 + uBeat * 0.32) : 1.0;
          float finalSize = aSize * beatSize * (1.0 + disperse * 0.36 + wishPulse * 0.5) * uPixelRatio;
          gl_PointSize = clamp(finalSize * (132.0 / max(-mvPosition.z, 1.0)), 1.5, 28.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vBrightness;

        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          float alpha = tex.a * vAlpha;
          if (alpha < 0.03) discard;
          gl_FragColor = vec4(vColor * vBrightness, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.treePoints = new THREE.Points(this.treeGeo, this.treeMaterial);
    this.worldGroup.add(this.treePoints);
  }

  initRibbonParticles() {
    // Original c07d17f delicate fine sparkling dotted spiral loops (5.5 graceful turns, no thick neon tube!)
    const treePositions = new Float32Array(RIBBON_PARTICLE_COUNT * 3);
    const galaxyPositions = new Float32Array(RIBBON_PARTICLE_COUNT * 3);
    const heartPositions = new Float32Array(RIBBON_PARTICLE_COUNT * 3);
    const sizes = new Float32Array(RIBBON_PARTICLE_COUNT);
    const phases = new Float32Array(RIBBON_PARTICLE_COUNT);

    for (let i = 0; i < RIBBON_PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      const strand = i % 2;
      const u = i / RIBBON_PARTICLE_COUNT;
      const y = -5.75 + u * 12.2;
      const coneR = Math.pow(1.0 - u, 0.86) * 5.05 + 0.22;
      const angle = u * Math.PI * 2 * 5.5 + strand * Math.PI;
      const jitter = (Math.random() - 0.5) * 0.16;

      treePositions[i3] = Math.cos(angle) * (coneR + jitter);
      treePositions[i3 + 1] = y + (Math.random() - 0.5) * 0.14;
      treePositions[i3 + 2] = Math.sin(angle) * (coneR + jitter);

      const gRadius = 3.5 + u * 13.5;
      const gAngle = u * Math.PI * 4.5 + strand * Math.PI;
      galaxyPositions[i3] = Math.cos(gAngle) * gRadius;
      galaxyPositions[i3 + 1] = Math.sin(u * Math.PI * 3.0 + strand) * 2.4;
      galaxyPositions[i3 + 2] = Math.sin(gAngle) * gRadius;

      const ht = u * Math.PI * 2;
      const hx = 16 * Math.pow(Math.sin(ht), 3) * 0.37;
      const hy =
        (13 * Math.cos(ht) -
          5 * Math.cos(2 * ht) -
          2 * Math.cos(3 * ht) -
          Math.cos(4 * ht)) *
          0.37 +
        1.05;
      heartPositions[i3] = hx + (Math.random() - 0.5) * 0.16;
      heartPositions[i3 + 1] = hy + (Math.random() - 0.5) * 0.16;
      heartPositions[i3 + 2] = (strand === 0 ? 1 : -1) * 0.55 + Math.sin(ht * 6) * 0.35;

      sizes[i] = 0.72 + Math.random() * 0.78;
      phases[i] = u * 18.0 + Math.random() * 3.0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(treePositions, 3));
    geo.setAttribute('aGalaxyPos', new THREE.BufferAttribute(galaxyPositions, 3));
    geo.setAttribute('aHeartPos', new THREE.BufferAttribute(heartPositions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.ribbonMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.glowTexture },
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uHeart: { value: 0 },
        uHeartbeat: { value: 0 },
        uLightShow: { value: 0 },
        uBeat: { value: 0 },
        uColor: { value: new THREE.Color(this.theme.ribbonColor) },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aGalaxyPos;
        attribute vec3 aHeartPos;
        attribute float aSize;
        attribute float aPhase;

        uniform float uTime;
        uniform float uMorph;
        uniform float uHeart;
        uniform float uHeartbeat;
        uniform float uLightShow;
        uniform float uBeat;
        uniform float uPixelRatio;

        varying float vFlow;
        varying float vHue;

        void main() {
          float smoothG = uMorph * uMorph * (3.0 - 2.0 * uMorph);
          float smoothH = uHeart * uHeart * (3.0 - 2.0 * uHeart);
          vec3 pos = mix(position, aGalaxyPos, smoothG);
          pos = mix(pos, aHeartPos, smoothH);

          if (smoothH > 0.01) {
            vec3 hc = vec3(0.0, 1.05, 0.0);
            pos = hc + (pos - hc) * (1.0 + uHeartbeat * 0.095 * smoothH);
          }

          float wave = 0.5 + 0.5 * sin(aPhase - uTime * (4.2 + uLightShow * 5.0));
          vFlow = 0.55 + 0.45 * wave;
          vHue = fract(aPhase * 0.08 + uTime * 0.35);

          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          gl_Position = projectionMatrix * mv;
          float size = aSize * (0.78 + 0.38 * wave + uBeat * 0.32) * uPixelRatio;
          gl_PointSize = clamp(size * (135.0 / max(-mv.z, 1.0)), 1.5, 22.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uColor;
        uniform float uBeat;
        uniform float uLightShow;
        varying float vFlow;
        varying float vHue;

        vec3 hsv2rgb(vec3 c) {
          vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
          vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
          return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
        }

        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          if (tex.a < 0.04) discard;
          vec3 col = mix(uColor, vec3(1.0, 0.96, 0.86), vFlow * 0.35);
          if (uLightShow > 0.01) {
            col = mix(col, hsv2rgb(vec3(vHue, 0.78, 1.0)), uLightShow * 0.78);
          }
          gl_FragColor = vec4(col * (1.15 + uBeat * 0.4 + uLightShow * 0.35), tex.a * vFlow * 0.46);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.ribbonPoints = new THREE.Points(geo, this.ribbonMaterial);
    this.worldGroup.add(this.ribbonPoints);

    // Sweeping 3.2-turn flowing festive multicolor LED light-strip complementing the fine gold sparkle loops!
    const stripTurns = 3.2;
    const stripPts = [];
    for (let i = 0; i <= 140; i++) {
      const u = i / 140;
      const y = -5.6 + u * 12.0;
      const coneR = Math.pow(1.0 - u, 0.87) * 5.02 + 0.25;
      const angle = u * Math.PI * 2 * stripTurns + 0.35;
      stripPts.push(new THREE.Vector3(Math.cos(angle) * coneR, y, Math.sin(angle) * coneR));
    }
    const stripCurve = new THREE.CatmullRomCurve3(stripPts);
    const stripGeo = new THREE.TubeGeometry(stripCurve, 240, 0.042, 10, false);
    const stripHaloGeo = new THREE.TubeGeometry(stripCurve, 220, 0.115, 8, false);

    this.colorStripMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0.96 },
        uBeat: { value: 0 },
        uLightShow: { value: 0 },
        uHaloMode: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewDir;

        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormalView = normalize(normalMatrix * normal);
          vViewDir = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uBeat;
        uniform float uLightShow;
        uniform float uHaloMode;

        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewDir;

        // High-saturation jewel-tone holiday gradient (stays richly colorful under ACES Filmic!)
        vec3 holidayGradient(float t) {
          float p = fract(t) * 5.0;
          vec3 c0 = vec3(1.0, 0.68, 0.06);  // Deep 24K Liquid Gold
          vec3 c1 = vec3(1.0, 0.08, 0.34);  // Vivid Ruby Rose
          vec3 c2 = vec3(0.02, 0.92, 0.54); // Vivid Aurora Emerald
          vec3 c3 = vec3(0.04, 0.72, 1.0);  // Vivid Ice Cyan
          vec3 c4 = vec3(0.68, 0.18, 1.0);  // Vivid Starlight Violet
          if (p < 1.0) return mix(c0, c1, smoothstep(0.0, 1.0, p));
          if (p < 2.0) return mix(c1, c2, smoothstep(0.0, 1.0, p - 1.0));
          if (p < 3.0) return mix(c2, c3, smoothstep(0.0, 1.0, p - 2.0));
          if (p < 4.0) return mix(c3, c4, smoothstep(0.0, 1.0, p - 3.0));
          return mix(c4, c0, smoothstep(0.0, 1.0, p - 4.0));
        }

        void main() {
          float speed = 0.16 + uLightShow * 0.36;
          vec3 baseCol = holidayGradient(vUv.x * 2.6 - uTime * speed);

          float shimmer = 0.8 + 0.25 * sin(vUv.x * 32.0 - uTime * (4.0 + uLightShow * 4.5));
          float facing = max(dot(normalize(vNormalView), normalize(vViewDir)), 0.0);

          if (uHaloMode > 0.5) {
            // Soft saturated colored aura around the fiber-optic core
            float haloFalloff = pow(facing, 1.8);
            gl_FragColor = vec4(baseCol * (1.15 + uBeat * 0.45), uOpacity * 0.34 * haloFalloff);
          } else {
            // Crisp jewel-saturated LED light-strip core (minimal white mix to avoid desaturation!)
            vec3 finalCol = mix(baseCol, vec3(1.0, 0.96, 0.9), pow(facing, 3.0) * 0.12);
            float intensity = (1.12 + uBeat * 0.42 + uLightShow * 0.32) * shimmer;
            gl_FragColor = vec4(finalCol * intensity, uOpacity * (0.78 + 0.22 * facing));
          }
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.colorStripHaloMat = this.colorStripMat.clone();
    this.colorStripHaloMat.uniforms.uHaloMode.value = 1.0;

    this.colorStripGroup = new THREE.Group();
    this.colorStripMesh = new THREE.Mesh(stripGeo, this.colorStripMat);
    this.colorStripHaloMesh = new THREE.Mesh(stripHaloGeo, this.colorStripHaloMat);
    this.colorStripGroup.add(this.colorStripHaloMesh, this.colorStripMesh);
    this.worldGroup.add(this.colorStripGroup);
  }

  initOrnaments() {
    this.dummyObj = new THREE.Object3D();
    this.tmpVecA = new THREE.Vector3();
    this.tmpColor = new THREE.Color();

    // 1. Original c07d17f glossy metallic baubles (140 bold jewel spheres)
    const baubleGeo = new THREE.SphereGeometry(0.24, 20, 16);
    this.baubleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.9,
      roughness: 0.14,
      emissive: 0x2a1c08,
      emissiveIntensity: 0.35,
    });
    this.baubleMesh = new THREE.InstancedMesh(baubleGeo, this.baubleMat, BAUBLE_COUNT);
    this.baubleData = [];

    for (let i = 0; i < BAUBLE_COUNT; i++) {
      const normH = 0.05 + (i / BAUBLE_COUNT) * 0.87;
      const coneR = Math.pow(1.0 - normH, 0.88) * 4.85;
      const tierBump = 1.0 + 0.14 * Math.sin(normH * Math.PI * 16.0);
      const r = Math.max(0.45, coneR * tierBump * (0.86 + Math.random() * 0.22));
      const angle = i * 2.39996 + (Math.random() - 0.5) * 0.35;
      const y = -5.8 + normH * 12.0;

      const g = this.sampleGalaxyPoint(true);
      const h = this.sampleHeartPoint(0.92);
      this.baubleData.push({
        treePos: new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r),
        galaxyPos: new THREE.Vector3(g.x, g.y, g.z),
        heartPos: new THREE.Vector3(h.x, h.y, h.z),
        scale: 0.72 + Math.random() * 0.68,
        seed: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 1.4,
        colorIdx: i % 5,
      });
    }
    this.worldGroup.add(this.baubleMesh);

    // 2. Original c07d17f faceted crystal gems (52)
    const gemGeo = new THREE.OctahedronGeometry(0.22, 0);
    this.gemMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.95,
      roughness: 0.08,
      emissive: 0x443311,
      emissiveIntensity: 0.65,
    });
    this.gemMesh = new THREE.InstancedMesh(gemGeo, this.gemMat, GEM_COUNT);
    this.gemData = [];

    for (let i = 0; i < GEM_COUNT; i++) {
      const normH = 0.08 + (i / GEM_COUNT) * 0.86;
      const coneR = Math.pow(1.0 - normH, 0.86) * 5.0;
      const angle = i * 3.88322 + 1.1;
      const y = -5.5 + normH * 11.7;
      const g = this.sampleGalaxyPoint(false);
      const h = this.sampleHeartPoint(0.95);

      this.gemData.push({
        treePos: new THREE.Vector3(Math.cos(angle) * coneR, y, Math.sin(angle) * coneR),
        galaxyPos: new THREE.Vector3(g.x * 0.95, g.y + 0.5, g.z * 0.95),
        heartPos: new THREE.Vector3(h.x * 1.06, h.y, h.z * 1.06),
        scale: 0.75 + Math.random() * 0.65,
        seed: Math.random() * Math.PI * 2,
        rotSpeed: 0.6 + Math.random() * 1.2,
        colorIdx: i % 5,
      });
    }
    this.worldGroup.add(this.gemMesh);

    // 3. Original c07d17f luxury wrapped gift boxes with gold ribbon crosses
    const giftGeo = new THREE.BoxGeometry(0.64, 0.58, 0.64);
    this.giftMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.35,
      roughness: 0.28,
      emissive: 0x1a0b0b,
      emissiveIntensity: 0.22,
    });
    this.giftMesh = new THREE.InstancedMesh(giftGeo, this.giftMat, GIFT_COUNT);

    this.giftWrapMat = new THREE.MeshStandardMaterial({
      color: 0xf5cb62,
      metalness: 0.92,
      roughness: 0.16,
      emissive: 0x452d08,
      emissiveIntensity: 0.45,
    });
    this.giftWrapMeshA = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.67, 0.61, 0.12),
      this.giftWrapMat,
      GIFT_COUNT
    );
    this.giftWrapMeshB = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.12, 0.61, 0.67),
      this.giftWrapMat,
      GIFT_COUNT
    );

    this.giftData = [];
    for (let i = 0; i < GIFT_COUNT; i++) {
      const isGround = i < 16;
      let tx, ty, tz, sc;
      if (isGround) {
        const ring = i < 8 ? 3.85 + Math.random() * 1.0 : 4.8 + Math.random() * 1.1;
        const angle = (i / 16) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
        sc = 0.85 + Math.random() * 0.62;
        tx = Math.cos(angle) * ring;
        ty = -6.22 + sc * 0.29;
        tz = Math.sin(angle) * ring;
      } else {
        const normH = 0.12 + ((i - 16) / 8) * 0.46;
        const r = Math.pow(1.0 - normH, 0.86) * 4.7;
        const angle = i * 2.1 + 0.4;
        sc = 0.52 + Math.random() * 0.22;
        tx = Math.cos(angle) * r;
        ty = -5.3 + normH * 10.4;
        tz = Math.sin(angle) * r;
      }

      const g = this.sampleGalaxyPoint(true);
      const h = this.sampleHeartPoint(0.72);
      this.giftData.push({
        treePos: new THREE.Vector3(tx, ty, tz),
        galaxyPos: new THREE.Vector3(g.x * 0.85, g.y - 0.8, g.z * 0.85),
        heartPos: new THREE.Vector3(h.x * 1.15, h.y - 0.3, h.z * 1.15),
        baseRotY: Math.random() * Math.PI * 2,
        scale: sc,
        seed: Math.random() * Math.PI * 2,
        colorIdx: i % 4,
      });
    }

    this.worldGroup.add(this.giftMesh, this.giftWrapMeshA, this.giftWrapMeshB);
  }

  createReindeerGeometry() {
    // Sleek sculpted 3D leaping golden reindeer silhouette with branched antlers
    const s = new THREE.Shape();
    const pts = [
      [0.10, -0.02], // chest
      [0.15, 0.09],  // front neck
      [0.24, 0.14],  // lower jaw
      [0.27, 0.17],  // nose tip
      [0.22, 0.20],  // snout bridge
      [0.17, 0.21],  // forehead
      [0.20, 0.29],  // front antler stem
      [0.24, 0.32],  // front antler tine
      [0.21, 0.34],
      [0.18, 0.29],
      [0.16, 0.38],  // main antler crown tip
      [0.13, 0.37],
      [0.13, 0.27],
      [0.09, 0.32],  // rear antler tine
      [0.07, 0.30],
      [0.11, 0.22],  // antler base
      [0.08, 0.22],  // ear tip
      [0.05, 0.20],
      [0.09, 0.17],  // nape
      [0.06, 0.06],  // withers
      [-0.08, 0.04], // back arch
      [-0.16, 0.06], // croup
      [-0.21, 0.11], // perky tail tip
      [-0.22, 0.06],
      [-0.17, 0.01], // rump
      [-0.26, -0.10],// rear leaping leg
      [-0.29, -0.18],// rear hoof
      [-0.25, -0.19],
      [-0.17, -0.08],
      [-0.14, -0.15],// inner hind leg
      [-0.18, -0.24],
      [-0.14, -0.25],
      [-0.08, -0.11],
      [0.03, -0.09], // sleek belly
      [0.10, -0.18], // tucked foreleg
      [0.07, -0.25],
      [0.11, -0.26],
      [0.15, -0.16],
      [0.22, -0.12], // reaching foreleg
      [0.26, -0.16],
      [0.28, -0.13],
      [0.19, -0.06],
    ];
    s.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      s.lineTo(pts[i][0], pts[i][1]);
    }
    s.closePath();

    const geo = new THREE.ExtrudeGeometry(s, {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    geo.center();
    return geo;
  }

  initHolidayCharms() {
    // 1. 14 Crystalline 6-point 3D Snowflake Charms
    const flakeShape = new THREE.Shape();
    for (let i = 0; i < 12; i++) {
      const r = i % 2 === 0 ? 0.27 : 0.088;
      const a = (i * Math.PI) / 6;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) flakeShape.moveTo(x, y);
      else flakeShape.lineTo(x, y);
    }
    flakeShape.closePath();
    const flakeGeo = new THREE.ExtrudeGeometry(flakeShape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    flakeGeo.center();

    this.flakeCharmMat = new THREE.MeshStandardMaterial({
      color: 0xebf8ff,
      metalness: 0.88,
      roughness: 0.1,
      emissive: 0x4ca8d8,
      emissiveIntensity: 0.52,
    });
    this.flakeCharmMesh = new THREE.InstancedMesh(
      flakeGeo,
      this.flakeCharmMat,
      FLAKE_CHARM_COUNT
    );
    this.flakeCharmData = [];

    for (let i = 0; i < FLAKE_CHARM_COUNT; i++) {
      const normH = 0.12 + (i / FLAKE_CHARM_COUNT) * 0.78;
      const r = Math.pow(1.0 - normH, 0.88) * 4.92 + 0.18;
      const angle = i * 2.85 + 1.9;
      const y = -5.4 + normH * 11.4;
      const g = this.sampleGalaxyPoint(true);
      const h = this.sampleHeartPoint(0.95);
      this.flakeCharmData.push({
        treePos: new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r),
        galaxyPos: new THREE.Vector3(g.x, g.y, g.z),
        heartPos: new THREE.Vector3(h.x * 1.08, h.y, h.z * 1.08),
        scale: 0.86 + Math.random() * 0.34,
        seed: Math.random() * Math.PI * 2,
      });
    }
    this.worldGroup.add(this.flakeCharmMesh);

    // 2. 12 Classic Peppermint Candy Canes (J-hook TubeGeometry + spiral stripe texture)
    const caneCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.34, 0),
      new THREE.Vector3(0, 0.12, 0),
      new THREE.Vector3(0.03, 0.25, 0),
      new THREE.Vector3(0.13, 0.3, 0),
      new THREE.Vector3(0.22, 0.24, 0),
      new THREE.Vector3(0.24, 0.14, 0),
    ]);
    const caneGeo = new THREE.TubeGeometry(caneCurve, 22, 0.044, 10, false);
    this.caneMat = new THREE.MeshStandardMaterial({
      map: this.candyCaneTexture,
      roughness: 0.22,
      metalness: 0.12,
      emissive: 0x22080a,
      emissiveIntensity: 0.22,
    });
    this.caneMesh = new THREE.InstancedMesh(caneGeo, this.caneMat, CANE_COUNT);
    this.caneData = [];

    for (let i = 0; i < CANE_COUNT; i++) {
      const normH = 0.11 + (i / CANE_COUNT) * 0.72;
      const r = Math.pow(1.0 - normH, 0.88) * 4.86 + 0.18;
      const angle = i * 2.45 + 0.45;
      const y = -5.3 + normH * 11.0;
      const g = this.sampleGalaxyPoint(false);
      const h = this.sampleHeartPoint(0.88);
      this.caneData.push({
        treePos: new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r),
        galaxyPos: new THREE.Vector3(g.x, g.y, g.z),
        heartPos: new THREE.Vector3(h.x, h.y, h.z),
        angle,
        scale: 0.88 + Math.random() * 0.26,
        seed: Math.random() * Math.PI * 2,
      });
    }
    this.worldGroup.add(this.caneMesh);

    // 3. 12 Brushed 24K Gold Leaping Reindeer Charms!
    const reindeerGeo = this.createReindeerGeometry();
    this.reindeerMat = new THREE.MeshStandardMaterial({
      color: 0xf8d26e,
      metalness: 0.94,
      roughness: 0.14,
      emissive: 0x422a07,
      emissiveIntensity: 0.45,
    });
    this.reindeerMesh = new THREE.InstancedMesh(
      reindeerGeo,
      this.reindeerMat,
      REINDEER_COUNT
    );
    this.reindeerData = [];

    for (let i = 0; i < REINDEER_COUNT; i++) {
      const normH = 0.14 + (i / REINDEER_COUNT) * 0.7;
      const r = Math.pow(1.0 - normH, 0.88) * 4.92 + 0.22;
      const angle = i * 2.65 + 1.25;
      const y = -5.2 + normH * 10.9;
      const g = this.sampleGalaxyPoint(true);
      const h = this.sampleHeartPoint(0.92);
      this.reindeerData.push({
        treePos: new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r),
        galaxyPos: new THREE.Vector3(g.x, g.y, g.z),
        heartPos: new THREE.Vector3(h.x * 1.05, h.y, h.z * 1.05),
        angle,
        scale: 0.96 + Math.random() * 0.28,
        seed: Math.random() * Math.PI * 2,
      });
    }
    this.worldGroup.add(this.reindeerMesh);
  }

  initTopperStar() {
    this.topperGroup = new THREE.Group();
    this.topperTreePos = new THREE.Vector3(0, 6.95, 0);
    this.topperGalaxyPos = new THREE.Vector3(0, 0.5, 0);
    this.topperHeartPos = new THREE.Vector3(0, 1.35, 0);
    this.topperGroup.position.copy(this.topperTreePos);

    const starShape = new THREE.Shape();
    const outerR = 0.92;
    const innerR = 0.4;
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / 5 + Math.PI / 2;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) starShape.moveTo(x, y);
      else starShape.lineTo(x, y);
    }
    starShape.closePath();

    const starGeo = new THREE.ExtrudeGeometry(starShape, {
      depth: 0.18,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.08,
      bevelSegments: 3,
    });
    starGeo.center();

    this.starMat = new THREE.MeshStandardMaterial({
      color: this.theme.starColor,
      emissive: this.theme.starEmissive,
      emissiveIntensity: 1.15,
      metalness: 0.88,
      roughness: 0.12,
    });
    this.starMesh = new THREE.Group();
    const starBladeA = new THREE.Mesh(starGeo, this.starMat);
    const starBladeB = new THREE.Mesh(starGeo, this.starMat);
    starBladeB.rotation.y = Math.PI / 2;
    this.starMesh.add(starBladeA, starBladeB);
    this.topperGroup.add(this.starMesh);

    const ringMat = new THREE.MeshBasicMaterial({
      color: this.theme.starColor,
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.topperRingMat = ringMat;

    this.astroRingA = new THREE.Mesh(
      new THREE.TorusGeometry(1.32, 0.022, 10, 64),
      ringMat
    );
    this.astroRingB = new THREE.Mesh(
      new THREE.TorusGeometry(1.56, 0.016, 10, 64),
      ringMat
    );
    this.astroRingB.rotation.x = Math.PI / 2.6;
    this.topperGroup.add(this.astroRingA, this.astroRingB);

    this.starHaloMat = new THREE.SpriteMaterial({
      map: this.haloTexture,
      color: this.theme.starColor,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.starHalo = new THREE.Sprite(this.starHaloMat);
    this.starHalo.scale.set(3.2, 3.2, 1);
    this.topperGroup.add(this.starHalo);

    this.worldGroup.add(this.topperGroup);
  }

  initSnowfall() {
    const positions = new Float32Array(SNOW_COUNT * 3);
    const sizes = new Float32Array(SNOW_COUNT);
    const speeds = new Float32Array(SNOW_COUNT);
    const phases = new Float32Array(SNOW_COUNT);

    for (let i = 0; i < SNOW_COUNT; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 44;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 30 + 2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 44;
      sizes[i] = 0.45 + Math.random() * 1.15;
      speeds[i] = 0.7 + Math.random() * 1.35;
      phases[i] = Math.random() * Math.PI * 2;
    }

    this.snowPositions = positions;
    this.snowSpeeds = speeds;
    this.snowPhases = phases;

    this.snowGeo = new THREE.BufferGeometry();
    this.snowGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.snowGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this.snowGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.snowMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.snowTexture },
        uColor: { value: new THREE.Color(this.theme.snowColor) },
        uTime: { value: 0 },
        uReverseGlow: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      },
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vAlpha;

        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          vAlpha = 0.45 + 0.35 * sin(uTime * 1.5 + aPhase);
          gl_PointSize = clamp(aSize * uPixelRatio * (190.0 / max(-mv.z, 1.0)), 1.5, 22.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uColor;
        uniform float uReverseGlow;
        varying float vAlpha;

        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          if (tex.a < 0.04) discard;
          vec3 col = mix(uColor * 0.92, vec3(0.65, 0.95, 1.0) * 1.35, uReverseGlow);
          gl_FragColor = vec4(col, tex.a * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.snowPoints = new THREE.Points(this.snowGeo, this.snowMaterial);
    this.scene.add(this.snowPoints);
  }

  applyTheme(index, notify = true) {
    this.themeIndex = ((index % THEMES.length) + THEMES.length) % THEMES.length;
    const t = THEMES[this.themeIndex];
    this.theme = t;

    this.scene.background.set(t.bgHex);
    this.scene.fog.color.set(t.fogHex);
    this.scene.fog.density = t.fogDensity;

    this.ambientLight.color.set(t.lights.ambient);
    this.keyLight.color.set(t.lights.key);
    this.rimLight.color.set(t.lights.rim);
    this.accentLight.color.set(t.lights.accent);
    this.topperLight.color.set(t.starColor);

    if (this.innerCoreMat) {
      this.innerCoreMat.color.set(t.foliagePrimary).multiplyScalar(0.24);
    }

    const colAttr = this.treeGeo.attributes.aColor;
    const cPrimary = new THREE.Color(t.foliagePrimary);
    const cSecondary = new THREE.Color(t.foliageSecondary);
    const cHighlight = new THREE.Color(t.foliageHighlight);
    const cFairies = t.fairyLights.map((h) => new THREE.Color(h));
    const tmp = new THREE.Color();

    for (let i = 0; i < TREE_PARTICLE_COUNT; i++) {
      const kind = this.treeParticleKinds[i];
      const sub = this.treeParticleSubIndex[i];
      if (kind === 0) {
        tmp.copy(cPrimary).lerp(cSecondary, (sub + 0.5) / 4.2);
      } else if (kind === 1) {
        tmp.copy(cSecondary).lerp(cHighlight, 0.55 + sub * 0.12);
      } else if (kind === 2) {
        tmp.copy(cFairies[sub % cFairies.length]);
      } else {
        tmp.copy(cHighlight);
      }
      colAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    colAttr.needsUpdate = true;

    this.ribbonMaterial.uniforms.uColor.value.set(t.ribbonColor);
    this.starMat.color.set(t.starColor);
    this.starMat.emissive.set(t.starEmissive);
    this.topperRingMat.color.set(t.starColor);
    this.starHaloMat.color.set(t.starColor);

    this.floorDiscMat.color.set(t.floorGlow);
    for (const r of this.floorRingMats) {
      r.mat.color.set(t.floorGlow);
    }
    this.snowMaterial.uniforms.uColor.value.set(t.snowColor);
    this.starlightTrail.setColor(t.brushColor);
    this.photoManager.setAccentColor(t.accentHex);

    const ornColors = t.ornaments.map((h) => new THREE.Color(h));
    for (let i = 0; i < BAUBLE_COUNT; i++) {
      this.baubleMesh.setColorAt(i, ornColors[this.baubleData[i].colorIdx % ornColors.length]);
    }
    this.baubleMesh.instanceColor.needsUpdate = true;

    for (let i = 0; i < GEM_COUNT; i++) {
      this.gemMesh.setColorAt(i, ornColors[this.gemData[i].colorIdx % ornColors.length]);
    }
    this.gemMesh.instanceColor.needsUpdate = true;

    const giftColors = t.gifts.map((h) => new THREE.Color(h));
    for (let i = 0; i < GIFT_COUNT; i++) {
      this.giftMesh.setColorAt(i, giftColors[this.giftData[i].colorIdx % giftColors.length]);
    }
    this.giftMesh.instanceColor.needsUpdate = true;
    this.giftWrapMat.color.set(t.ribbonColor);
    if (this.reindeerMat) {
      this.reindeerMat.color.set(t.ribbonColor);
    }
    if (this.flakeCharmMat) {
      this.flakeCharmMat.emissive.set(t.accentHex).multiplyScalar(0.5);
    }

    if (notify && this.callbacks.onThemeChanged) {
      this.callbacks.onThemeChanged(t, this.themeIndex);
    }
  }

  nextTheme() {
    this.applyTheme(this.themeIndex + 1, true);
    return this.theme;
  }

  setMode(newMode) {
    if (!['tree', 'galaxy', 'heart'].includes(newMode)) return;
    if (this.mode === newMode) return;
    this.mode = newMode;
    this.morphTarget = newMode === 'galaxy' ? 1 : 0;
    this.heartTarget = newMode === 'heart' ? 1 : 0;
    if (this.callbacks.onModeChanged) {
      this.callbacks.onModeChanged(newMode);
    }
  }

  setMorphTarget(target) {
    this.setMode(target > 0.5 ? 'galaxy' : 'tree');
  }

  toggleMorph() {
    const next = this.mode === 'galaxy' ? 'tree' : 'galaxy';
    this.setMode(next);
    return next === 'galaxy' ? 1 : 0;
  }

  toggleHeartMode() {
    const next = this.mode === 'heart' ? 'tree' : 'heart';
    this.setMode(next);
    return next === 'heart';
  }

  toggleLightShow(force = null) {
    this.lightShowActive = force !== null ? force : !this.lightShowActive;
    if (this.callbacks.onLightShowChanged) {
      this.callbacks.onLightShowChanged(this.lightShowActive);
    }
    return this.lightShowActive;
  }

  setSnowMode(mode) {
    if (this.snowMode === mode) return;
    this.snowMode = mode;
    if (this.callbacks.onSnowModeChanged) {
      this.callbacks.onSnowModeChanged(mode);
    }
  }

  cycleSnowMode() {
    const order = ['normal', 'vortex', 'reverse'];
    const next = order[(order.indexOf(this.snowMode) + 1) % order.length];
    this.setSnowMode(next);
    return next;
  }

  triggerWishMeteorShower() {
    this.wishWaveProgress = -0.15;
    this.meteorShower.launchShower(this.theme.starColor, 16);
  }

  launchFireworks(count = 6, onBurst = null) {
    return this.fireworks.launchShow(this.theme.fireworks, count, onBurst);
  }

  steerFromHand(normX, normY, palmScale) {
    this.handSteeringActive = true;
    this.handParallaxX = normX;
    this.handParallaxY = normY;

    const desiredAzimuth = normX * Math.PI * 1.15;
    const desiredPolar = THREE.MathUtils.clamp(1.42 - normY * 0.42, 0.85, 2.02);
    const desiredDist = THREE.MathUtils.clamp(24.5 - palmScale * 26.0, 12.0, 26.0);

    const prevAz = this.camAzimuthTarget;
    this.camAzimuthTarget += (desiredAzimuth - this.camAzimuthTarget) * 0.14;
    this.camPolarTarget += (desiredPolar - this.camPolarTarget) * 0.12;
    this.camDistanceTarget += (desiredDist - this.camDistanceTarget) * 0.09;

    const deltaAz = this.camAzimuthTarget - prevAz;
    this.windBoostX = THREE.MathUtils.clamp(this.windBoostX + deltaAz * 14, -7, 7);
  }

  steerTwoHands(span, tilt, avgY) {
    this.handSteeringActive = true;
    const desiredDist = THREE.MathUtils.clamp(28.5 - span * 22.0, 11.2, 27.5);
    this.camDistanceTarget += (desiredDist - this.camDistanceTarget) * 0.16;
    this.camAzimuthTarget += tilt * 0.06;

    if (avgY > 0.34) {
      this.setSnowMode('reverse');
    } else if (Math.abs(tilt) > 0.18) {
      this.setSnowMode('vortex');
    } else {
      this.setSnowMode('normal');
    }
  }

  endHandSteering() {
    this.handSteeringActive = false;
  }

  drawStarlightAtNDC(ndcX, ndcY) {
    this.starlightTrail.emitAtNDC(ndcX, ndcY, this.camera);
  }

  stopStarlight() {
    this.starlightTrail.stopStroke();
  }

  pinchFocusAtNDC(ndcX, ndcY) {
    this.handParallaxX = ndcX;
    this.handParallaxY = ndcY;
    return this.photoManager.focusNearestToScreen(ndcX, ndcY, this.camera);
  }

  releasePinchFocus() {
    this.photoManager.releaseFocus();
  }

  setAudioEnergy(beat, treble) {
    this.beatEnergy = beat;
    this.trebleEnergy = treble;
  }

  bindPointerEvents() {
    this.canvas.addEventListener('pointerdown', (e) => {
      this.isPointerDown = true;
      this.pointerMoved = false;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.isShiftDrawing = e.shiftKey;

      if (this.isShiftDrawing) {
        const ndc = this.clientToNDC(e.clientX, e.clientY);
        this.drawStarlightAtNDC(ndc.x, ndc.y);
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.isPointerDown) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      if (Math.hypot(dx, dy) > 3) {
        this.pointerMoved = true;
      }
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      if (this.isShiftDrawing || e.shiftKey) {
        const ndc = this.clientToNDC(e.clientX, e.clientY);
        this.drawStarlightAtNDC(ndc.x, ndc.y);
      } else {
        this.camAzimuthTarget -= dx * 0.0068;
        this.camPolarTarget = THREE.MathUtils.clamp(
          this.camPolarTarget - dy * 0.0052,
          0.72,
          2.12
        );
        this.windBoostX = THREE.MathUtils.clamp(this.windBoostX - dx * 0.05, -6, 6);
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (!this.isPointerDown) return;
      const wasShift = this.isShiftDrawing;
      this.isPointerDown = false;
      this.isShiftDrawing = false;
      if (wasShift) {
        this.stopStarlight();
        return;
      }
      if (!this.pointerMoved && e.target === this.canvas) {
        const ndc = this.clientToNDC(e.clientX, e.clientY);
        this.photoManager.pickAtNDC(ndc.x, ndc.y, this.camera);
      }
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.camDistanceTarget = THREE.MathUtils.clamp(
          this.camDistanceTarget + e.deltaY * 0.012,
          10.0,
          28.0
        );
      },
      { passive: false }
    );

    this.canvas.addEventListener('dblclick', () => {
      this.toggleMorph();
    });
  }

  clientToNDC(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 2 - 1,
      y: -((clientY - rect.top) / rect.height) * 2 + 1,
    };
  }

  handleResize = () => {
    this.onResize();
  };

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pr = Math.min(window.devicePixelRatio, 2);

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);

    this.treeMaterial.uniforms.uPixelRatio.value = pr;
    this.ribbonMaterial.uniforms.uPixelRatio.value = pr;
    this.snowMaterial.uniforms.uPixelRatio.value = pr;
    this.bgStarMaterial.uniforms.uPixelRatio.value = pr;
    this.fireworks.setPixelRatio(pr);
    this.meteorShower.setPixelRatio(pr);
    this.starlightTrail.setPixelRatio(pr);
  }

  blendTriple(outVec, treePos, galaxyPos, heartPos, smoothG, smoothH) {
    this.tmpVecA.lerpVectors(treePos, galaxyPos, smoothG);
    outVec.lerpVectors(this.tmpVecA, heartPos, smoothH);
  }

  updateOrnaments(elapsed, smoothG, smoothH, heartbeat) {
    const disperse = Math.max(smoothG, smoothH);
    const beatScale = 1.0 + this.beatEnergy * 0.14 + heartbeat * smoothH * 0.12;
    const dummy = this.dummyObj;

    for (let i = 0; i < BAUBLE_COUNT; i++) {
      const d = this.baubleData[i];
      this.blendTriple(dummy.position, d.treePos, d.galaxyPos, d.heartPos, smoothG, smoothH);
      dummy.position.y += Math.sin(elapsed * 1.4 + d.seed) * (0.04 + disperse * 0.22);
      dummy.rotation.set(elapsed * d.rotSpeed * disperse, elapsed * 0.5 + d.seed, 0);
      const sc = d.scale * (1.0 + disperse * 0.2) * beatScale;
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      this.baubleMesh.setMatrixAt(i, dummy.matrix);
    }
    this.baubleMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < GEM_COUNT; i++) {
      const d = this.gemData[i];
      this.blendTriple(dummy.position, d.treePos, d.galaxyPos, d.heartPos, smoothG, smoothH);
      dummy.position.y += Math.cos(elapsed * 1.7 + d.seed) * (0.06 + disperse * 0.25);
      dummy.rotation.set(
        elapsed * d.rotSpeed,
        elapsed * d.rotSpeed * 1.3 + d.seed,
        elapsed * 0.4
      );
      const sc = d.scale * (1.0 + disperse * 0.3 + this.trebleEnergy * 0.25);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      this.gemMesh.setMatrixAt(i, dummy.matrix);
    }
    this.gemMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < GIFT_COUNT; i++) {
      const d = this.giftData[i];
      this.blendTriple(dummy.position, d.treePos, d.galaxyPos, d.heartPos, smoothG, smoothH);
      dummy.position.y += Math.sin(elapsed * 1.1 + d.seed) * (0.02 + disperse * 0.3);
      dummy.rotation.set(
        disperse * Math.sin(elapsed * 0.6 + d.seed) * 0.7,
        d.baseRotY + disperse * elapsed * 0.4,
        disperse * Math.cos(elapsed * 0.5 + d.seed) * 0.5
      );
      const sc = d.scale * (1.0 - disperse * 0.14 + this.beatEnergy * 0.06);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      this.giftMesh.setMatrixAt(i, dummy.matrix);
      this.giftWrapMeshA.setMatrixAt(i, dummy.matrix);
      this.giftWrapMeshB.setMatrixAt(i, dummy.matrix);
    }
    this.giftMesh.instanceMatrix.needsUpdate = true;
    this.giftWrapMeshA.instanceMatrix.needsUpdate = true;
    this.giftWrapMeshB.instanceMatrix.needsUpdate = true;

    // 4. Crystalline 6-point snowflakes
    for (let i = 0; i < FLAKE_CHARM_COUNT; i++) {
      const d = this.flakeCharmData[i];
      this.blendTriple(dummy.position, d.treePos, d.galaxyPos, d.heartPos, smoothG, smoothH);
      dummy.rotation.set(
        Math.sin(elapsed * 0.9 + d.seed) * 0.3,
        elapsed * 0.95 + d.seed,
        elapsed * 0.35
      );
      dummy.scale.setScalar(d.scale * (1.0 + this.trebleEnergy * 0.18));
      dummy.updateMatrix();
      this.flakeCharmMesh.setMatrixAt(i, dummy.matrix);
    }
    this.flakeCharmMesh.instanceMatrix.needsUpdate = true;

    // 5. Peppermint candy canes
    for (let i = 0; i < CANE_COUNT; i++) {
      const d = this.caneData[i];
      this.blendTriple(dummy.position, d.treePos, d.galaxyPos, d.heartPos, smoothG, smoothH);
      dummy.rotation.set(
        Math.sin(elapsed * 1.4 + d.seed) * 0.12,
        -d.angle + Math.PI * 0.5 + disperse * elapsed * 0.7,
        0.18 + Math.cos(elapsed * 1.2 + d.seed) * 0.1
      );
      dummy.scale.setScalar(d.scale);
      dummy.updateMatrix();
      this.caneMesh.setMatrixAt(i, dummy.matrix);
    }
    this.caneMesh.instanceMatrix.needsUpdate = true;

    // 6. Brushed 24K golden leaping reindeer charms
    for (let i = 0; i < REINDEER_COUNT; i++) {
      const d = this.reindeerData[i];
      this.blendTriple(dummy.position, d.treePos, d.galaxyPos, d.heartPos, smoothG, smoothH);
      dummy.position.y += Math.sin(elapsed * 1.6 + d.seed) * (0.04 + disperse * 0.22);
      // Tangential orientation around the tree so every leaping reindeer displays its profile gracefully!
      dummy.rotation.set(
        Math.sin(elapsed * 1.1 + d.seed) * 0.08,
        -d.angle + Math.PI * 0.5 + disperse * elapsed * 0.55,
        Math.cos(elapsed * 1.3 + d.seed) * 0.09
      );
      dummy.scale.setScalar(d.scale * (1.0 + this.beatEnergy * 0.1));
      dummy.updateMatrix();
      this.reindeerMesh.setMatrixAt(i, dummy.matrix);
    }
    this.reindeerMesh.instanceMatrix.needsUpdate = true;
  }

  updateSnow(dt, elapsed) {
    this.windBoostX *= Math.pow(0.25, dt);

    const targetVortex = this.snowMode === 'vortex' ? 1 : 0;
    const targetReverse = this.snowMode === 'reverse' ? 1 : 0;
    const rate = 1 - Math.exp(-dt * 4.0);
    this.snowVortexStrength += (targetVortex - this.snowVortexStrength) * rate;
    this.snowReverseStrength += (targetReverse - this.snowReverseStrength) * rate;
    this.snowMaterial.uniforms.uReverseGlow.value = this.snowReverseStrength;

    const pos = this.snowPositions;

    for (let i = 0; i < SNOW_COUNT; i++) {
      const i3 = i * 3;
      const spd = this.snowSpeeds[i];
      const ph = this.snowPhases[i];

      let x = pos[i3];
      let y = pos[i3 + 1];
      let z = pos[i3 + 2];

      if (this.snowVortexStrength > 0.02) {
        const r = Math.max(2.0, Math.hypot(x, z));
        const swirlSpeed = (2.6 + 8.5 / r) * this.snowVortexStrength;
        const tx = -z / r;
        const tz = x / r;
        x += tx * swirlSpeed * dt;
        z += tz * swirlSpeed * dt;
      }

      x += (Math.sin(elapsed * 0.8 + ph) * 0.45 + this.windBoostX * 0.55) * dt;
      z += Math.cos(elapsed * 0.7 + ph) * 0.38 * dt;

      const verticalDir = 1.0 - this.snowReverseStrength * 2.15;
      y -= spd * verticalDir * dt;

      if (y < -11.5) {
        y = 17.5;
        x = (Math.random() - 0.5) * 44;
        z = (Math.random() - 0.5) * 44;
      } else if (y > 18.0) {
        y = -11.0;
        x = (Math.random() - 0.5) * 44;
        z = (Math.random() - 0.5) * 44;
      }
      if (x > 23) x = -23;
      if (x < -23) x = 23;
      if (z > 23) z = -23;
      if (z < -23) z = 23;

      pos[i3] = x;
      pos[i3 + 1] = y;
      pos[i3 + 2] = z;
    }

    this.snowGeo.attributes.position.needsUpdate = true;
    this.snowMaterial.uniforms.uTime.value = elapsed;
  }

  update() {
    if (this.disposed) return;

    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    const morphRate = 1 - Math.exp(-dt * 2.8);
    this.morphValue += (this.morphTarget - this.morphValue) * morphRate;
    this.heartValue += (this.heartTarget - this.heartValue) * morphRate;
    this.lightShowValue +=
      ((this.lightShowActive ? 1 : 0) - this.lightShowValue) *
      (1 - Math.exp(-dt * 3.5));

    const smoothG =
      this.morphValue * this.morphValue * (3 - 2 * this.morphValue);
    const smoothH =
      this.heartValue * this.heartValue * (3 - 2 * this.heartValue);
    const disperse = Math.max(smoothG, smoothH);

    if (this.wishWaveProgress < 1.5) {
      this.wishWaveProgress += dt * 0.78;
    }

    const hbPhase = (this.elapsed * 1.18) % 1.0;
    const lub = Math.exp(-Math.pow((hbPhase - 0.14) / 0.065, 2));
    const dub = Math.exp(-Math.pow((hbPhase - 0.3) / 0.075, 2)) * 0.65;
    const heartbeat = lub + dub;

    const hasFocus = this.photoManager.getFocusedItem() !== null;
    if (
      this.autoRotateEnabled &&
      !this.isPointerDown &&
      !this.handSteeringActive &&
      !hasFocus
    ) {
      const spinSpeed =
        smoothH > 0.5
          ? 0.22
          : 0.14 - smoothG * 0.05 + this.lightShowValue * 0.14;
      this.camAzimuthTarget += dt * spinSpeed;
    }

    const camLerp = 1 - Math.exp(-dt * 6.0);
    this.camAzimuth += (this.camAzimuthTarget - this.camAzimuth) * camLerp;
    this.camPolar += (this.camPolarTarget - this.camPolar) * camLerp;
    this.camDistance += (this.camDistanceTarget - this.camDistance) * camLerp;

    const sinP = Math.sin(this.camPolar);
    this.camera.position.set(
      this.cameraTarget.x + this.camDistance * sinP * Math.sin(this.camAzimuth),
      this.cameraTarget.y + this.camDistance * Math.cos(this.camPolar),
      this.cameraTarget.z + this.camDistance * sinP * Math.cos(this.camAzimuth)
    );
    this.camera.lookAt(this.cameraTarget);

    this.treeMaterial.uniforms.uTime.value = this.elapsed;
    this.treeMaterial.uniforms.uMorph.value = this.morphValue;
    this.treeMaterial.uniforms.uHeart.value = this.heartValue;
    this.treeMaterial.uniforms.uHeartbeat.value = heartbeat;
    this.treeMaterial.uniforms.uLightShow.value = this.lightShowValue;
    this.treeMaterial.uniforms.uWishWave.value = this.wishWaveProgress;
    this.treeMaterial.uniforms.uBeat.value = this.beatEnergy;

    this.ribbonMaterial.uniforms.uTime.value = this.elapsed;
    this.ribbonMaterial.uniforms.uMorph.value = this.morphValue;
    this.ribbonMaterial.uniforms.uHeart.value = this.heartValue;
    this.ribbonMaterial.uniforms.uHeartbeat.value = heartbeat;
    this.ribbonMaterial.uniforms.uLightShow.value = this.lightShowValue;
    this.ribbonMaterial.uniforms.uBeat.value = this.beatEnergy;

    this.bgStarMaterial.uniforms.uTime.value = this.elapsed;
    this.bgStars.rotation.y = this.elapsed * 0.012;

    // Fade inner velvet core & flowing multicolor light-strip cleanly on Galaxy/Heart morph
    const coreVis = Math.max(0, 1.0 - disperse * 1.45);
    if (this.innerCoreGroup && this.innerCoreMat) {
      this.innerCoreMat.opacity = coreVis * 0.88;
      this.innerCoreGroup.visible = coreVis > 0.02;
      this.innerCoreGroup.scale.setScalar(1.0 - disperse * 0.45);
    }

    if (this.colorStripGroup && this.colorStripMat && this.colorStripHaloMat) {
      this.colorStripGroup.visible = coreVis > 0.02;
      for (const mat of [this.colorStripMat, this.colorStripHaloMat]) {
        mat.uniforms.uTime.value = this.elapsed;
        mat.uniforms.uOpacity.value = 0.94 * coreVis;
        mat.uniforms.uBeat.value = this.beatEnergy;
        mat.uniforms.uLightShow.value = this.lightShowValue;
      }
    }

    this.updateOrnaments(this.elapsed, smoothG, smoothH, heartbeat);

    this.blendTriple(
      this.topperGroup.position,
      this.topperTreePos,
      this.topperGalaxyPos,
      this.topperHeartPos,
      smoothG,
      smoothH
    );
    this.topperGroup.position.y += Math.sin(this.elapsed * 2.1) * 0.09;

    const wishTopperFlare = Math.exp(-Math.pow(1.0 - this.wishWaveProgress, 2) * 32);
    const spinMul = 1.0 + this.lightShowValue * 1.8 + wishTopperFlare * 2.0;
    this.starMesh.rotation.y += dt * 0.9 * spinMul;
    this.astroRingA.rotation.z += dt * 0.7 * spinMul;
    this.astroRingA.rotation.x = Math.sin(this.elapsed * 0.6) * 0.35;
    this.astroRingB.rotation.y -= dt * 0.85 * spinMul;

    const starBeat =
      1.0 +
      this.beatEnergy * 0.24 +
      heartbeat * smoothH * 0.22 +
      wishTopperFlare * 0.55;
    const haloScale = (3.1 + Math.sin(this.elapsed * 3.0) * 0.28) * starBeat;
    this.starHalo.scale.set(haloScale, haloScale, 1);
    this.starMat.emissiveIntensity =
      1.15 + this.beatEnergy * 0.75 + wishTopperFlare * 1.4 + this.lightShowValue * 0.45;
    this.topperLight.position.copy(this.topperGroup.position);
    this.topperLight.intensity = 20 + this.beatEnergy * 14 + wishTopperFlare * 24;

    // Original c07d17f floor halo rings
    const floorVis = 1.0 - disperse;
    this.floorGroup.rotation.y = this.elapsed * (0.16 + this.lightShowValue * 0.25);
    this.floorDiscMat.opacity = 0.22 * floorVis * (1.0 + this.beatEnergy * 0.3);
    for (const r of this.floorRingMats) {
      r.mat.opacity = r.baseOpacity * floorVis;
    }

    this.worldGroup.updateMatrixWorld();
    this.photoManager.update(
      dt,
      this.elapsed,
      this.morphValue,
      this.heartValue,
      this.camera,
      this.handParallaxX,
      this.handParallaxY
    );
    this.updateSnow(dt, this.elapsed);
    this.fireworks.update(dt, this.elapsed);
    this.meteorShower.update(dt);
    this.starlightTrail.update(dt, this.elapsed);

    this.bloomPass.strength =
      0.42 + this.beatEnergy * 0.15 + this.lightShowValue * 0.08 + wishTopperFlare * 0.18;

    this.composer.render();
  }

  dispose() {
    this.disposed = true;
    window.removeEventListener('resize', this.handleResize);
    this.envRenderTarget?.dispose();
    this.renderer.dispose();
  }
}
