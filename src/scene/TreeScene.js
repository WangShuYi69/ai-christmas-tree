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
} from './textures.js';
import { FireworksSystem } from './FireworksSystem.js';
import { StarlightTrail } from './StarlightTrail.js';
import { PhotoManager } from './PhotoManager.js';

const TREE_PARTICLE_COUNT = 15000;
const RIBBON_PARTICLE_COUNT = 2000;
const SNOW_COUNT = 1800;
const BG_STAR_COUNT = 1600;
const BAUBLE_COUNT = 140;
const GEM_COUNT = 52;
const GIFT_COUNT = 28;

export class TreeScene {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.themeIndex = 0;
    this.theme = THEMES[0];

    this.morphTarget = 0; // 0 = assembled Christmas tree, 1 = cosmic starlight galaxy
    this.morphValue = 0;
    this.beatEnergy = 0;
    this.trebleEnergy = 0;
    this.windBoostX = 0;

    // Smooth spherical camera state (framed gracefully between top header and bottom dock)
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
    this.initTopperStar();
    this.initSnowfall();

    this.fireworks = new FireworksSystem(this.scene, this.glowTexture);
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

    // Studio environment map for dazzling metallic ornament reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.95;
    pmrem.dispose();

    // Post-processing with calibrated luxury UnrealBloom (crisp glints without washing out core)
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

    this.topperLight = new THREE.PointLight(this.theme.starColor, 26, 28, 1.5);
    this.topperLight.position.set(0, 7.1, 0);
    this.scene.add(this.topperLight);
  }

  initTextures() {
    this.glowTexture = createGlowSpriteTexture(128);
    this.snowTexture = createSnowflakeTexture(128);
    this.haloTexture = createStarHaloTexture(256);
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

    // Soft radial glow disc under tree
    const discGeo = new THREE.CircleGeometry(6.8, 64);
    this.floorDiscMat = new THREE.MeshBasicMaterial({
      map: this.glowTexture,
      color: this.theme.floorGlow,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const disc = new THREE.Mesh(discGeo, this.floorDiscMat);
    disc.rotation.x = -Math.PI / 2;
    this.floorGroup.add(disc);
  }

  initInnerTreeCore() {
    // Deep velvet sculpted inner evergreen core: provides realistic 3D depth occlusion
    // so front baubles/photos pop vividly, and dissolves smoothly when morphing to galaxy!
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
    // Rich 8-tier scalloped pine silhouette
    const y = -6.0 + normH * 12.6;
    const baseRadius = Math.pow(1.0 - normH, 0.88) * 4.85;
    const tierScallop = 1.0 + 0.16 * Math.sin(normH * Math.PI * 16.0) * (1.0 - normH * 0.45);
    const maxR = Math.max(0.14, baseRadius * tierScallop);
    const r = maxR * (1.0 - fullness + fullness * Math.sqrt(Math.random())) + radiusOffset;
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
    // Majestic 3-arm logarithmic spiral galaxy tilted subtly in space
    const arm = Math.floor(Math.random() * 3);
    const armAngle = (arm / 3) * Math.PI * 2;
    const dist = biasOuter
      ? 5.0 + Math.pow(Math.random(), 0.72) * 13.5
      : 1.2 + Math.pow(Math.random(), 0.68) * 15.8;
    const spin = dist * 0.44;
    const spread = (0.35 + dist * 0.11) * (Math.random() - 0.5) * 2.2;
    const angle = armAngle + spin + spread * 0.28;

    let x = Math.cos(angle) * dist + (Math.random() - 0.5) * 1.4;
    let y = (Math.random() - 0.5) * (3.6 - Math.min(dist * 0.14, 2.2)) + Math.sin(dist * 0.4) * 0.5;
    let z = Math.sin(angle) * dist + (Math.random() - 0.5) * 1.4;

    // Gentle galactic plane tilt (18 deg)
    const tilt = 0.32;
    const ty = y * Math.cos(tilt) - z * Math.sin(tilt);
    const tz = y * Math.sin(tilt) + z * Math.cos(tilt);
    return { x, y: ty + 0.3, z: tz };
  }

  initTreeParticles() {
    const treePositions = new Float32Array(TREE_PARTICLE_COUNT * 3);
    const galaxyPositions = new Float32Array(TREE_PARTICLE_COUNT * 3);
    const colors = new Float32Array(TREE_PARTICLE_COUNT * 3);
    const sizes = new Float32Array(TREE_PARTICLE_COUNT);
    const randoms = new Float32Array(TREE_PARTICLE_COUNT);
    const kinds = new Float32Array(TREE_PARTICLE_COUNT);

    this.treeParticleKinds = kinds;
    this.treeParticleSubIndex = new Uint8Array(TREE_PARTICLE_COUNT);

    for (let i = 0; i < TREE_PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      const roll = Math.random();
      let kind = 0; // 0: deep foliage, 1: golden highlight tip, 2: glowing fairy light, 3: aura stardust
      if (roll > 0.93) kind = 3;
      else if (roll > 0.81) kind = 2;
      else if (roll > 0.62) kind = 1;

      kinds[i] = kind;
      this.treeParticleSubIndex[i] = Math.floor(Math.random() * 4);
      randoms[i] = Math.random();

      // Distribute more densely toward the lower-middle boughs for lush volume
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
    }

    this.treeGeo = new THREE.BufferGeometry();
    this.treeGeo.setAttribute('position', new THREE.BufferAttribute(treePositions, 3));
    this.treeGeo.setAttribute('aGalaxyPos', new THREE.BufferAttribute(galaxyPositions, 3));
    this.treeGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    this.treeGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this.treeGeo.setAttribute('aRandom', new THREE.BufferAttribute(randoms, 1));
    this.treeGeo.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));

    this.treeMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.glowTexture },
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uBeat: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aGalaxyPos;
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aRandom;
        attribute float aKind;

        uniform float uTime;
        uniform float uMorph;
        uniform float uBeat;
        uniform float uPixelRatio;

        varying vec3 vColor;
        varying float vAlpha;
        varying float vBrightness;

        void main() {
          // Staggered vortex transition per particle for dreamy swirl morph
          float delay = aRandom * 0.24;
          float t = clamp((uMorph - delay) / (1.0 - 0.24), 0.0, 1.0);
          float smoothT = t * t * (3.0 - 2.0 * t);

          vec3 pos = mix(position, aGalaxyPos, smoothT);

          // Dramatic spiral vortex swirl mid-transition
          float vortex = sin(smoothT * 3.14159265);
          float swirlAngle = vortex * (1.8 + aRandom * 1.4);
          float cs = cos(swirlAngle);
          float sn = sin(swirlAngle);
          pos.xz = mat2(cs, -sn, sn, cs) * pos.xz;
          pos.y += vortex * (aRandom - 0.5) * 2.2;

          // Subtle organic living breeze + audio beat expansion
          float breath = sin(uTime * 1.8 + aRandom * 25.0 + pos.y * 0.6) * 0.06;
          pos.x += breath * (0.4 + smoothT * 1.4);
          pos.y += cos(uTime * 1.4 + aRandom * 18.0) * (0.04 + smoothT * 0.14);

          if (aKind > 1.5) {
            pos *= 1.0 + uBeat * 0.032;
          }

          float twinkleSpeed = aKind > 1.5 ? 4.8 : 2.1;
          float twinkle = 0.65 + 0.35 * sin(uTime * twinkleSpeed + aRandom * 62.8);

          // Calibrated per-role alpha & HDR brightness: lush emerald foliage + crisp jewel fairy lights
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
          // Slightly brighten when dispersed into open cosmic galaxy
          vColor = aColor;
          vAlpha = min(1.0, baseAlpha * (1.0 + smoothT * 0.65)) * twinkle;
          vBrightness = baseBright * (1.0 + smoothT * 0.24);

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          float beatSize = aKind > 1.5 ? (1.0 + uBeat * 0.32) : 1.0;
          float finalSize = aSize * beatSize * (1.0 + smoothT * 0.36) * uPixelRatio;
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
    // Luminous double-helix golden ribbon wrapping up the Christmas tree
    const treePositions = new Float32Array(RIBBON_PARTICLE_COUNT * 3);
    const galaxyPositions = new Float32Array(RIBBON_PARTICLE_COUNT * 3);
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

      // Unfurls into sweeping golden cosmic ribbon arms in galaxy mode
      const gRadius = 3.5 + u * 13.5;
      const gAngle = u * Math.PI * 4.5 + strand * Math.PI;
      galaxyPositions[i3] = Math.cos(gAngle) * gRadius;
      galaxyPositions[i3 + 1] = Math.sin(u * Math.PI * 3.0 + strand) * 2.4;
      galaxyPositions[i3 + 2] = Math.sin(gAngle) * gRadius;

      sizes[i] = 0.72 + Math.random() * 0.78;
      phases[i] = u * 18.0 + Math.random() * 3.0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(treePositions, 3));
    geo.setAttribute('aGalaxyPos', new THREE.BufferAttribute(galaxyPositions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.ribbonMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.glowTexture },
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uBeat: { value: 0 },
        uColor: { value: new THREE.Color(this.theme.ribbonColor) },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aGalaxyPos;
        attribute float aSize;
        attribute float aPhase;

        uniform float uTime;
        uniform float uMorph;
        uniform float uBeat;
        uniform float uPixelRatio;

        varying float vFlow;

        void main() {
          float smoothT = uMorph * uMorph * (3.0 - 2.0 * uMorph);
          vec3 pos = mix(position, aGalaxyPos, smoothT);

          float wave = 0.5 + 0.5 * sin(aPhase - uTime * 4.2);
          vFlow = 0.55 + 0.45 * wave;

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
        varying float vFlow;

        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          if (tex.a < 0.04) discard;
          vec3 col = mix(uColor, vec3(1.0, 0.96, 0.86), vFlow * 0.35);
          gl_FragColor = vec4(col * (1.15 + uBeat * 0.4), tex.a * vFlow * 0.42);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.ribbonPoints = new THREE.Points(geo, this.ribbonMaterial);
    this.worldGroup.add(this.ribbonPoints);
  }

  initOrnaments() {
    this.dummyObj = new THREE.Object3D();

    // 1. Glossy metallic baubles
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
      this.baubleData.push({
        treePos: new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r),
        galaxyPos: new THREE.Vector3(g.x, g.y, g.z),
        scale: 0.72 + Math.random() * 0.68,
        seed: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 1.4,
        colorIdx: i % 5,
      });
    }
    this.worldGroup.add(this.baubleMesh);

    // 2. Faceted diamond/star crystal gems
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

      this.gemData.push({
        treePos: new THREE.Vector3(Math.cos(angle) * coneR, y, Math.sin(angle) * coneR),
        galaxyPos: new THREE.Vector3(g.x * 0.95, g.y + 0.5, g.z * 0.95),
        scale: 0.75 + Math.random() * 0.65,
        seed: Math.random() * Math.PI * 2,
        rotSpeed: 0.6 + Math.random() * 1.2,
        colorIdx: i % 5,
      });
    }
    this.worldGroup.add(this.gemMesh);

    // 3. Luxury wrapped gift boxes around the base & lower boughs + golden ribbon wrap
    const giftGeo = new THREE.BoxGeometry(0.64, 0.58, 0.64);
    this.giftMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.35,
      roughness: 0.28,
      emissive: 0x1a0b0b,
      emissiveIntensity: 0.22,
    });
    this.giftMesh = new THREE.InstancedMesh(giftGeo, this.giftMat, GIFT_COUNT);

    const wrapGeo = new THREE.BoxGeometry(0.67, 0.61, 0.12);
    this.giftWrapMat = new THREE.MeshStandardMaterial({
      color: 0xf5cb62,
      metalness: 0.92,
      roughness: 0.16,
      emissive: 0x452d08,
      emissiveIntensity: 0.45,
    });
    this.giftWrapMeshA = new THREE.InstancedMesh(wrapGeo, this.giftWrapMat, GIFT_COUNT);
    const wrapGeoB = new THREE.BoxGeometry(0.12, 0.61, 0.67);
    this.giftWrapMeshB = new THREE.InstancedMesh(wrapGeoB, this.giftWrapMat, GIFT_COUNT);

    this.giftData = [];
    for (let i = 0; i < GIFT_COUNT; i++) {
      const isGround = i < 18;
      let tx, ty, tz, sc;
      if (isGround) {
        const ring = i < 10 ? 3.5 + Math.random() * 1.4 : 4.7 + Math.random() * 1.3;
        const angle = (i / 18) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
        sc = 0.85 + Math.random() * 0.65;
        tx = Math.cos(angle) * ring;
        ty = -6.22 + sc * 0.29;
        tz = Math.sin(angle) * ring;
      } else {
        const normH = 0.1 + ((i - 18) / 10) * 0.48;
        const r = Math.pow(1.0 - normH, 0.86) * 4.7;
        const angle = i * 2.1 + 0.4;
        sc = 0.52 + Math.random() * 0.24;
        tx = Math.cos(angle) * r;
        ty = -5.3 + normH * 10.5;
        tz = Math.sin(angle) * r;
      }

      const g = this.sampleGalaxyPoint(true);
      this.giftData.push({
        treePos: new THREE.Vector3(tx, ty, tz),
        galaxyPos: new THREE.Vector3(g.x * 0.85, g.y - 0.8, g.z * 0.85),
        baseRotY: Math.random() * Math.PI * 2,
        scale: sc,
        seed: Math.random() * Math.PI * 2,
        colorIdx: i % 4,
      });
    }

    this.worldGroup.add(this.giftMesh);
    this.worldGroup.add(this.giftWrapMeshA);
    this.worldGroup.add(this.giftWrapMeshB);
  }

  initTopperStar() {
    this.topperGroup = new THREE.Group();
    this.topperTreePos = new THREE.Vector3(0, 6.95, 0);
    this.topperGalaxyPos = new THREE.Vector3(0, 0.5, 0);
    this.topperGroup.position.copy(this.topperTreePos);

    // Extruded beveled 5-pointed luxury star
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

    // Counter-rotating golden astrolabe rings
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

    // Radiant 4-point starburst halo sprite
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
        varying float vAlpha;

        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          if (tex.a < 0.04) discard;
          gl_FragColor = vec4(uColor * 0.92, tex.a * vAlpha);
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

    // Update lights
    this.ambientLight.color.set(t.lights.ambient);
    this.keyLight.color.set(t.lights.key);
    this.rimLight.color.set(t.lights.rim);
    this.accentLight.color.set(t.lights.accent);
    this.topperLight.color.set(t.starColor);

    // Update tree particles colors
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

    // Update inner velvet core color
    if (this.innerCoreMat) {
      this.innerCoreMat.color.set(t.foliagePrimary).multiplyScalar(0.24);
    }

    // Update ribbon, star, floor, snow, starlight trail, photo frame glow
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

    // Update ornament instance colors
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

    if (notify && this.callbacks.onThemeChanged) {
      this.callbacks.onThemeChanged(t, this.themeIndex);
    }
  }

  nextTheme() {
    this.applyTheme(this.themeIndex + 1, true);
    return this.theme;
  }

  setMorphTarget(target) {
    const clamped = Math.max(0, Math.min(1, target));
    if (Math.abs(this.morphTarget - clamped) > 0.01) {
      this.morphTarget = clamped;
      if (this.callbacks.onMorphChanged) {
        this.callbacks.onMorphChanged(clamped);
      }
    }
  }

  toggleMorph() {
    this.setMorphTarget(this.morphTarget > 0.5 ? 0 : 1);
    return this.morphTarget;
  }

  launchFireworks(count = 4, onBurst = null) {
    this.fireworks.launchShow(this.theme.fireworks, count, onBurst);
  }

  // Called by GestureEngine when palm steers camera
  steerFromHand(normX, normY, palmScale) {
    // normX, normY in [-1, 1] (mirrored user perspective)
    this.handSteeringActive = true;
    this.handParallaxX = normX;
    this.handParallaxY = normY;

    const desiredAzimuth = normX * Math.PI * 1.15;
    const desiredPolar = THREE.MathUtils.clamp(1.42 - normY * 0.42, 0.85, 2.02);
    // Larger palm (hand closer) zooms in gently; smaller palm zooms out
    const desiredDist = THREE.MathUtils.clamp(22.5 - palmScale * 26.0, 11.2, 23.5);

    const prevAz = this.camAzimuthTarget;
    this.camAzimuthTarget += (desiredAzimuth - this.camAzimuthTarget) * 0.14;
    this.camPolarTarget += (desiredPolar - this.camPolarTarget) * 0.12;
    this.camDistanceTarget += (desiredDist - this.camDistanceTarget) * 0.09;

    // Give snowfall a gentle breeze responding to hand sweeping
    const deltaAz = this.camAzimuthTarget - prevAz;
    this.windBoostX = THREE.MathUtils.clamp(this.windBoostX + deltaAz * 14, -7, 7);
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
      // Click without dragging picks/releases Polaroid photo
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
    this.starlightTrail.setPixelRatio(pr);
  }

  updateOrnaments(elapsed, smoothMorph) {
    const beatScale = 1.0 + this.beatEnergy * 0.14;
    const dummy = this.dummyObj;

    // Glossy metallic baubles
    for (let i = 0; i < BAUBLE_COUNT; i++) {
      const d = this.baubleData[i];
      dummy.position.lerpVectors(d.treePos, d.galaxyPos, smoothMorph);
      dummy.position.y += Math.sin(elapsed * 1.4 + d.seed) * (0.04 + smoothMorph * 0.22);
      dummy.rotation.set(
        elapsed * d.rotSpeed * smoothMorph,
        elapsed * 0.5 + d.seed,
        0
      );
      const sc = d.scale * (1.0 + smoothMorph * 0.25) * beatScale;
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      this.baubleMesh.setMatrixAt(i, dummy.matrix);
    }
    this.baubleMesh.instanceMatrix.needsUpdate = true;

    // Faceted crystal gems
    for (let i = 0; i < GEM_COUNT; i++) {
      const d = this.gemData[i];
      dummy.position.lerpVectors(d.treePos, d.galaxyPos, smoothMorph);
      dummy.position.y += Math.cos(elapsed * 1.7 + d.seed) * (0.06 + smoothMorph * 0.25);
      dummy.rotation.set(
        elapsed * d.rotSpeed,
        elapsed * d.rotSpeed * 1.3 + d.seed,
        elapsed * 0.4
      );
      const sc = d.scale * (1.0 + smoothMorph * 0.35 + this.trebleEnergy * 0.25);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      this.gemMesh.setMatrixAt(i, dummy.matrix);
    }
    this.gemMesh.instanceMatrix.needsUpdate = true;

    // Luxury wrapped gift boxes + cross gold ribbons
    for (let i = 0; i < GIFT_COUNT; i++) {
      const d = this.giftData[i];
      dummy.position.lerpVectors(d.treePos, d.galaxyPos, smoothMorph);
      dummy.position.y += Math.sin(elapsed * 1.1 + d.seed) * (0.02 + smoothMorph * 0.3);
      dummy.rotation.set(
        smoothMorph * Math.sin(elapsed * 0.6 + d.seed) * 0.7,
        d.baseRotY + smoothMorph * elapsed * 0.4,
        smoothMorph * Math.cos(elapsed * 0.5 + d.seed) * 0.5
      );
      const sc = d.scale * (1.0 - smoothMorph * 0.12 + this.beatEnergy * 0.06);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      this.giftMesh.setMatrixAt(i, dummy.matrix);
      this.giftWrapMeshA.setMatrixAt(i, dummy.matrix);
      this.giftWrapMeshB.setMatrixAt(i, dummy.matrix);
    }
    this.giftMesh.instanceMatrix.needsUpdate = true;
    this.giftWrapMeshA.instanceMatrix.needsUpdate = true;
    this.giftWrapMeshB.instanceMatrix.needsUpdate = true;
  }

  updateSnow(dt, elapsed) {
    this.windBoostX *= Math.pow(0.25, dt);
    const pos = this.snowPositions;

    for (let i = 0; i < SNOW_COUNT; i++) {
      const i3 = i * 3;
      const spd = this.snowSpeeds[i];
      const ph = this.snowPhases[i];

      pos[i3] += (Math.sin(elapsed * 0.8 + ph) * 0.45 + this.windBoostX * 0.55) * dt;
      pos[i3 + 1] -= spd * dt;
      pos[i3 + 2] += Math.cos(elapsed * 0.7 + ph) * 0.38 * dt;

      if (pos[i3 + 1] < -11.5) {
        pos[i3 + 1] = 17.5;
        pos[i3] = (Math.random() - 0.5) * 44;
        pos[i3 + 2] = (Math.random() - 0.5) * 44;
      }
      if (pos[i3] > 23) pos[i3] = -23;
      if (pos[i3] < -23) pos[i3] = 23;
    }

    this.snowGeo.attributes.position.needsUpdate = true;
    this.snowMaterial.uniforms.uTime.value = elapsed;
  }

  update() {
    if (this.disposed) return;

    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    // Smooth morph progress
    const morphRate = 1 - Math.exp(-dt * 2.8);
    this.morphValue += (this.morphTarget - this.morphValue) * morphRate;
    const smoothMorph =
      this.morphValue * this.morphValue * (3 - 2 * this.morphValue);

    // Gentle idle turntable spin when user isn't dragging or steering by hand
    const hasFocus = this.photoManager.getFocusedItem() !== null;
    if (
      this.autoRotateEnabled &&
      !this.isPointerDown &&
      !this.handSteeringActive &&
      !hasFocus
    ) {
      this.camAzimuthTarget += dt * (0.14 - smoothMorph * 0.05);
    }

    // Damped spherical camera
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

    // Update shaders
    this.treeMaterial.uniforms.uTime.value = this.elapsed;
    this.treeMaterial.uniforms.uMorph.value = this.morphValue;
    this.treeMaterial.uniforms.uBeat.value = this.beatEnergy;

    this.ribbonMaterial.uniforms.uTime.value = this.elapsed;
    this.ribbonMaterial.uniforms.uMorph.value = this.morphValue;
    this.ribbonMaterial.uniforms.uBeat.value = this.beatEnergy;

    this.bgStarMaterial.uniforms.uTime.value = this.elapsed;
    this.bgStars.rotation.y = this.elapsed * 0.012;

    // Update ornaments
    this.updateOrnaments(this.elapsed, smoothMorph);

    // Update crown topper star
    this.topperGroup.position.lerpVectors(
      this.topperTreePos,
      this.topperGalaxyPos,
      smoothMorph
    );
    this.topperGroup.position.y += Math.sin(this.elapsed * 2.1) * 0.09;
    this.starMesh.rotation.y = this.elapsed * 0.9;
    this.astroRingA.rotation.z = this.elapsed * 0.7;
    this.astroRingA.rotation.x = Math.sin(this.elapsed * 0.6) * 0.35;
    this.astroRingB.rotation.y = -this.elapsed * 0.85;

    // Dissolve inner velvet core cleanly as tree scatters into galaxy
    if (this.innerCoreGroup && this.innerCoreMat) {
      const coreVis = Math.max(0, 1.0 - smoothMorph * 1.45);
      this.innerCoreMat.opacity = coreVis * 0.88;
      this.innerCoreGroup.visible = coreVis > 0.02;
      const coreScale = 1.0 - smoothMorph * 0.45;
      this.innerCoreGroup.scale.setScalar(coreScale);
    }

    const starBeat = 1.0 + this.beatEnergy * 0.24;
    const haloScale = (3.1 + Math.sin(this.elapsed * 3.0) * 0.28) * starBeat;
    this.starHalo.scale.set(haloScale, haloScale, 1);
    this.starMat.emissiveIntensity = 1.15 + this.beatEnergy * 0.75;
    this.topperLight.position.copy(this.topperGroup.position);
    this.topperLight.intensity = 20 + this.beatEnergy * 14;

    // Fade floor magic rings smoothly when scattering into space
    const floorVis = 1.0 - smoothMorph;
    this.floorGroup.rotation.y = this.elapsed * 0.16;
    this.floorDiscMat.opacity = 0.22 * floorVis * (1.0 + this.beatEnergy * 0.3);
    for (const r of this.floorRingMats) {
      r.mat.opacity = r.baseOpacity * floorVis;
    }

    // Update Polaroid photos, snowfall, fireworks, and starlight brush
    this.worldGroup.updateMatrixWorld();
    this.photoManager.update(
      dt,
      this.elapsed,
      this.morphValue,
      this.camera,
      this.handParallaxX,
      this.handParallaxY
    );
    this.updateSnow(dt, this.elapsed);
    this.fireworks.update(dt, this.elapsed);
    this.starlightTrail.update(dt, this.elapsed);

    // Subtle bloom pulse on heavy music beats
    this.bloomPass.strength = 0.42 + this.beatEnergy * 0.15;

    this.composer.render();
  }

  dispose() {
    this.disposed = true;
    window.removeEventListener('resize', this.handleResize);
    this.envRenderTarget?.dispose();
    this.renderer.dispose();
  }
}
