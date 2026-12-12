import * as THREE from 'three';

const MAX_PARTICLES = 4800;

export const FIREWORK_PATTERNS = [
  { id: 'chrysanthemum', name: '金菊流光' },
  { id: 'saturnRing', name: '星环土星' },
  { id: 'goldenWillow', name: '垂柳流金' },
  { id: 'heartBurst', name: '夜空爱心' },
  { id: 'starBurst', name: '五芒星辉' },
  { id: 'doublePeony', name: '双色牡丹' },
  { id: 'spiralGalaxy', name: '星璇花火' },
];

export class FireworksSystem {
  constructor(scene, glowTexture) {
    this.scene = scene;
    this.cursor = 0;
    this.rockets = [];

    this.positions = new Float32Array(MAX_PARTICLES * 3);
    this.velocities = new Float32Array(MAX_PARTICLES * 3);
    this.colors = new Float32Array(MAX_PARTICLES * 3);
    this.ages = new Float32Array(MAX_PARTICLES);
    this.lifetimes = new Float32Array(MAX_PARTICLES);
    this.sizes = new Float32Array(MAX_PARTICLES);
    this.seeds = new Float32Array(MAX_PARTICLES);
    this.drags = new Float32Array(MAX_PARTICLES);
    this.gravities = new Float32Array(MAX_PARTICLES);

    this.ages.fill(999);
    this.lifetimes.fill(1);
    this.drags.fill(0.26);
    this.gravities.fill(-3.4);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));
    this.geometry.setAttribute('aAge', new THREE.BufferAttribute(this.ages, 1));
    this.geometry.setAttribute('aLife', new THREE.BufferAttribute(this.lifetimes, 1));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));
    this.geometry.setAttribute('aSeed', new THREE.BufferAttribute(this.seeds, 1));

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: glowTexture },
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aAge;
        attribute float aLife;
        attribute float aSize;
        attribute float aSeed;

        uniform float uTime;
        uniform float uPixelRatio;

        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float progress = clamp(aAge / max(aLife, 0.001), 0.0, 1.0);
          vAlpha = (1.0 - progress) * (1.0 - progress);
          float twinkle = 0.68 + 0.32 * sin(uTime * 24.0 + aSeed * 65.0);
          vAlpha *= (progress > 0.48 ? twinkle : 1.0);
          vColor = aColor;

          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          float size = aSize * (1.0 - progress * 0.52) * uPixelRatio;
          gl_PointSize = (aAge >= aLife) ? 0.0 : clamp(size * (230.0 / max(-mvPosition.z, 1.0)), 1.5, 44.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          if (vAlpha <= 0.01) discard;
          vec4 tex = texture2D(uMap, gl_PointCoord);
          float alpha = tex.a * vAlpha;
          if (alpha <= 0.01) discard;
          gl_FragColor = vec4(vColor * 1.85, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.scene.add(this.points);
  }

  setPixelRatio(ratio) {
    this.material.uniforms.uPixelRatio.value = Math.min(ratio, 2);
  }

  spawnParticle(
    x,
    y,
    z,
    vx,
    vy,
    vz,
    color,
    life,
    size,
    drag = 0.26,
    gravity = -3.4
  ) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;

    const i3 = i * 3;
    this.positions[i3] = x;
    this.positions[i3 + 1] = y;
    this.positions[i3 + 2] = z;

    this.velocities[i3] = vx;
    this.velocities[i3 + 1] = vy;
    this.velocities[i3 + 2] = vz;

    this.colors[i3] = color.r;
    this.colors[i3 + 1] = color.g;
    this.colors[i3 + 2] = color.b;

    this.ages[i] = 0;
    this.lifetimes[i] = life;
    this.sizes[i] = size;
    this.seeds[i] = Math.random();
    this.drags[i] = drag;
    this.gravities[i] = gravity;
  }

  launchShow(paletteHexes, count = 6, onBurst = null) {
    const colors = paletteHexes.map((hex) => new THREE.Color(hex));
    // Shuffle 7 patterns so every firework show feels fresh and varied
    const pool = [...FIREWORK_PATTERNS].sort(() => Math.random() - 0.5);
    const chosenNames = [];

    for (let i = 0; i < count; i++) {
      const patternObj = pool[i % pool.length];
      if (i < 3) chosenNames.push(patternObj.name);

      const delay = i * 0.26 + Math.random() * 0.16;
      const side = i % 2 === 0 ? -1 : 1;
      const spreadX = i === 0 ? (Math.random() - 0.5) * 6 : side * (4.2 + Math.random() * 7.2);
      const targetX = spreadX + (Math.random() - 0.5) * 2.0;
      const targetY = 4.6 + Math.random() * 6.2;
      const targetZ = -3.5 - Math.random() * 7.5;

      const startX = targetX * 0.55;
      const startY = -6.2;
      const startZ = targetZ;

      const flightTime = 0.4 + Math.random() * 0.22;
      const cIdx = Math.floor(Math.random() * colors.length);
      const primary = colors[cIdx];
      const secondary = colors[(cIdx + 1 + Math.floor(Math.random() * (colors.length - 1))) % colors.length];

      this.rockets.push({
        delay,
        elapsed: 0,
        flightTime,
        start: new THREE.Vector3(startX, startY, startZ),
        target: new THREE.Vector3(targetX, targetY, targetZ),
        primary,
        secondary,
        pattern: patternObj.id,
        trailTimer: 0,
        onBurst,
      });
    }
    return chosenNames;
  }

  burstAt(origin, primaryColor, secondaryColor, pattern = 'chrysanthemum') {
    const goldCore = new THREE.Color('#fff2bf');
    const roseHeart = new THREE.Color('#ff5e9c');

    // Radiant core flash
    for (let i = 0; i < 22; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 1.0 + Math.random() * 2.2;
      this.spawnParticle(
        origin.x,
        origin.y,
        origin.z,
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.cos(phi) * speed,
        Math.sin(phi) * Math.sin(theta) * speed,
        goldCore,
        0.52 + Math.random() * 0.3,
        1.15
      );
    }

    if (pattern === 'heartBurst') {
      // Iconic 3D heart shell blooming in the night sky!
      const count = 170;
      const rotY = (Math.random() - 0.5) * 0.6;
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      for (let i = 0; i < count; i++) {
        const t = (i / count) * Math.PI * 2;
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy =
          13 * Math.cos(t) -
          5 * Math.cos(2 * t) -
          2 * Math.cos(3 * t) -
          Math.cos(4 * t);
        const layer = i % 2 === 0 ? 1.0 : 0.62;
        const scale = 0.44 * layer * (0.94 + Math.random() * 0.12);
        const vx0 = hx * scale;
        const vy = hy * scale;
        const vz0 = (Math.random() - 0.5) * 1.4;
        const vx = vx0 * cosR - vz0 * sinR;
        const vz = vx0 * sinR + vz0 * cosR;
        const col = i % 3 === 0 ? goldCore : i % 2 === 0 ? roseHeart : primaryColor;
        this.spawnParticle(
          origin.x,
          origin.y,
          origin.z,
          vx,
          vy,
          vz,
          col,
          1.65 + Math.random() * 0.65,
          0.95 + Math.random() * 0.55,
          0.22,
          -1.6
        );
      }
      return;
    }

    if (pattern === 'starBurst') {
      // Sharp 5-pointed star geometry burst
      const points = 5;
      const total = 190;
      for (let i = 0; i < total; i++) {
        const u = (i / total) * points * 2;
        const seg = Math.floor(u);
        const frac = u - seg;
        const a0 = (seg * Math.PI) / points + Math.PI / 2;
        const a1 = ((seg + 1) * Math.PI) / points + Math.PI / 2;
        const r0 = seg % 2 === 0 ? 7.6 : 3.2;
        const r1 = (seg + 1) % 2 === 0 ? 7.6 : 3.2;
        const vx = (Math.cos(a0) * r0 * (1 - frac) + Math.cos(a1) * r1 * frac);
        const vy = (Math.sin(a0) * r0 * (1 - frac) + Math.sin(a1) * r1 * frac);
        const vz = (Math.random() - 0.5) * 1.8;
        const col = i % 2 === 0 ? goldCore : primaryColor;
        this.spawnParticle(
          origin.x,
          origin.y,
          origin.z,
          vx,
          vy,
          vz,
          col,
          1.55 + Math.random() * 0.65,
          0.92 + Math.random() * 0.55,
          0.24,
          -2.0
        );
      }
      return;
    }

    if (pattern === 'doublePeony') {
      // Contrasting inner jewel sphere + wide outer peony shell
      for (let i = 0; i < 220; i++) {
        const isInner = i < 85;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const speed = isInner ? 2.8 + Math.random() * 1.4 : 6.4 + Math.random() * 2.2;
        this.spawnParticle(
          origin.x,
          origin.y,
          origin.z,
          Math.sin(phi) * Math.cos(theta) * speed,
          Math.cos(phi) * speed,
          Math.sin(phi) * Math.sin(theta) * speed,
          isInner ? secondaryColor : primaryColor,
          isInner ? 1.25 + Math.random() * 0.45 : 1.7 + Math.random() * 0.7,
          isInner ? 1.15 : 0.85 + Math.random() * 0.6
        );
      }
      return;
    }

    if (pattern === 'spiralGalaxy') {
      // Swirling 4-arm galactic pinwheel burst
      const tilt = (Math.random() - 0.5) * 0.8;
      const cosT = Math.cos(tilt);
      const sinT = Math.sin(tilt);
      for (let i = 0; i < 200; i++) {
        const arm = i % 4;
        const frac = i / 200;
        const angle = (arm / 4) * Math.PI * 2 + frac * 4.2;
        const speed = 2.0 + frac * 6.8;
        const vx = Math.cos(angle) * speed;
        const vy0 = (Math.random() - 0.5) * 1.2;
        const vz0 = Math.sin(angle) * speed;
        const vy = vy0 * cosT - vz0 * sinT;
        const vz = vy0 * sinT + vz0 * cosT;
        this.spawnParticle(
          origin.x,
          origin.y,
          origin.z,
          vx,
          vy,
          vz,
          i % 3 === 0 ? goldCore : i % 2 === 0 ? primaryColor : secondaryColor,
          1.6 + Math.random() * 0.7,
          0.8 + Math.random() * 0.65,
          0.25,
          -2.1
        );
      }
      return;
    }

    // Chrysanthemum, Saturn Ring, and Golden Willow
    const sparkCount = pattern === 'saturnRing' ? 210 : 220;
    for (let i = 0; i < sparkCount; i++) {
      let vx, vy, vz;
      let color = i % 3 === 0 ? secondaryColor : primaryColor;
      let life = 1.4 + Math.random() * 0.85;
      let size = 0.85 + Math.random() * 0.7;
      let drag = 0.26;
      let grav = -3.4;

      if (pattern === 'saturnRing' && i < 100) {
        const angle = (i / 100) * Math.PI * 2;
        const speed = 6.6 + (Math.random() - 0.5) * 0.7;
        vx = Math.cos(angle) * speed;
        vy = Math.sin(angle) * speed * 0.34;
        vz = Math.sin(angle) * speed * 0.94;
        color = secondaryColor;
      } else {
        const u = Math.random();
        const v = Math.random();
        const theta = u * 2.0 * Math.PI;
        const phi = Math.acos(2.0 * v - 1.0);
        const speed =
          pattern === 'goldenWillow'
            ? 3.8 + Math.random() * 3.8
            : 4.8 + Math.random() * 4.0;
        vx = Math.sin(phi) * Math.cos(theta) * speed;
        vy = Math.cos(phi) * speed + (pattern === 'goldenWillow' ? 1.4 : 0.4);
        vz = Math.sin(phi) * Math.sin(theta) * speed;
        if (pattern === 'goldenWillow') {
          life = 2.2 + Math.random() * 1.0;
          drag = 0.34;
          grav = -4.2;
          color = i % 2 === 0 ? goldCore : primaryColor;
        }
      }

      this.spawnParticle(
        origin.x,
        origin.y,
        origin.z,
        vx,
        vy,
        vz,
        color,
        life,
        size,
        drag,
        grav
      );
    }
  }

  update(dt, elapsedTime) {
    this.material.uniforms.uTime.value = elapsedTime;

    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      if (r.delay > 0) {
        r.delay -= dt;
        continue;
      }

      r.elapsed += dt;
      const t = Math.min(r.elapsed / r.flightTime, 1);
      const easeOut = 1 - (1 - t) * (1 - t);
      const pos = new THREE.Vector3().lerpVectors(r.start, r.target, easeOut);

      r.trailTimer += dt;
      if (r.trailTimer >= 0.016) {
        r.trailTimer = 0;
        this.spawnParticle(
          pos.x + (Math.random() - 0.5) * 0.14,
          pos.y + (Math.random() - 0.5) * 0.14,
          pos.z + (Math.random() - 0.5) * 0.14,
          (Math.random() - 0.5) * 0.7,
          -1.8 - Math.random() * 1.0,
          (Math.random() - 0.5) * 0.7,
          r.primary,
          0.38 + Math.random() * 0.2,
          0.72
        );
      }

      if (t >= 1) {
        this.burstAt(r.target, r.primary, r.secondary, r.pattern);
        if (r.onBurst) r.onBurst();
        this.rockets.splice(i, 1);
      }
    }

    let dirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.ages[i] >= this.lifetimes[i]) continue;
      dirty = true;
      this.ages[i] += dt;

      const drag = Math.pow(this.drags[i], dt);
      const grav = this.gravities[i] * dt;
      const i3 = i * 3;
      this.velocities[i3] *= drag;
      this.velocities[i3 + 1] = this.velocities[i3 + 1] * drag + grav;
      this.velocities[i3 + 2] *= drag;

      this.positions[i3] += this.velocities[i3] * dt;
      this.positions[i3 + 1] += this.velocities[i3 + 1] * dt;
      this.positions[i3 + 2] += this.velocities[i3 + 2] * dt;
    }

    if (dirty) {
      this.geometry.attributes.position.needsUpdate = true;
      this.geometry.attributes.aColor.needsUpdate = true;
      this.geometry.attributes.aAge.needsUpdate = true;
      this.geometry.attributes.aLife.needsUpdate = true;
      this.geometry.attributes.aSize.needsUpdate = true;
      this.geometry.attributes.aSeed.needsUpdate = true;
    }
  }
}
