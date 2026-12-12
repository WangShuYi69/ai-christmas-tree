import * as THREE from 'three';

const MAX_PARTICLES = 3200;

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

    // Initialize all particles as expired
    this.ages.fill(999);
    this.lifetimes.fill(1);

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
          // Sparkling crackle near the end of life
          float twinkle = 0.72 + 0.28 * sin(uTime * 22.0 + aSeed * 60.0);
          vAlpha *= (progress > 0.55 ? twinkle : 1.0);
          vColor = aColor;

          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          float size = aSize * (1.0 - progress * 0.55) * uPixelRatio;
          gl_PointSize = (aAge >= aLife) ? 0.0 : clamp(size * (240.0 / max(-mvPosition.z, 1.0)), 1.5, 48.0);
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
          gl_FragColor = vec4(vColor * 1.95, alpha);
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

  spawnParticle(x, y, z, vx, vy, vz, color, life, size) {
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
  }

  launchShow(paletteHexes, count = 4, onBurst = null) {
    const colors = paletteHexes.map((hex) => new THREE.Color(hex));
    for (let i = 0; i < count; i++) {
      const delay = i * 0.28 + Math.random() * 0.14;
      const side = i % 2 === 0 ? -1 : 1;
      const targetX = side * (3.5 + Math.random() * 6.5) + (Math.random() - 0.5) * 2.5;
      const targetY = 4.2 + Math.random() * 5.2;
      const targetZ = -3.0 - Math.random() * 6.5;

      const startX = targetX * 0.55;
      const startY = -6.0;
      const startZ = targetZ;

      const flightTime = 0.42 + Math.random() * 0.2;
      const primary = colors[i % colors.length];
      const secondary = colors[(i + 2) % colors.length];

      this.rockets.push({
        delay,
        elapsed: 0,
        flightTime,
        start: new THREE.Vector3(startX, startY, startZ),
        target: new THREE.Vector3(targetX, targetY, targetZ),
        primary,
        secondary,
        pattern: i % 3, // 0: chrysanthemum, 1: dual-ring, 2: willow
        trailTimer: 0,
        onBurst,
      });
    }
  }

  burstAt(origin, primaryColor, secondaryColor, pattern = 0) {
    const goldCore = new THREE.Color('#fff1bd');

    // Radiant inner flash core
    for (let i = 0; i < 24; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 1.2 + Math.random() * 2.2;
      this.spawnParticle(
        origin.x,
        origin.y,
        origin.z,
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.cos(phi) * speed,
        Math.sin(phi) * Math.sin(theta) * speed,
        goldCore,
        0.55 + Math.random() * 0.35,
        1.25
      );
    }

    const sparkCount = pattern === 1 ? 190 : 210;
    for (let i = 0; i < sparkCount; i++) {
      let vx, vy, vz;
      let color = i % 3 === 0 ? secondaryColor : primaryColor;
      let life = 1.35 + Math.random() * 0.9;
      let size = 0.85 + Math.random() * 0.75;

      if (pattern === 1 && i < 90) {
        // Horizontal glowing Saturn ring
        const angle = (i / 90) * Math.PI * 2;
        const speed = 6.2 + (Math.random() - 0.5) * 0.8;
        vx = Math.cos(angle) * speed;
        vy = (Math.random() - 0.5) * 0.9;
        vz = Math.sin(angle) * speed;
        color = secondaryColor;
      } else {
        // Uniform spherical chrysanthemum / willow burst
        const u = Math.random();
        const v = Math.random();
        const theta = u * 2.0 * Math.PI;
        const phi = Math.acos(2.0 * v - 1.0);
        const speed =
          pattern === 2
            ? 3.8 + Math.random() * 3.6
            : 4.5 + Math.random() * 4.2;
        vx = Math.sin(phi) * Math.cos(theta) * speed;
        vy = Math.cos(phi) * speed + (pattern === 2 ? 1.0 : 0.4);
        vz = Math.sin(phi) * Math.sin(theta) * speed;
        if (pattern === 2) {
          life = 1.9 + Math.random() * 0.9;
          color = i % 2 === 0 ? goldCore : primaryColor;
        }
      }

      this.spawnParticle(origin.x, origin.y, origin.z, vx, vy, vz, color, life, size);
    }
  }

  update(dt, elapsedTime) {
    this.material.uniforms.uTime.value = elapsedTime;

    // Update ascending firework rockets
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

    // Integrate active burst particles
    const drag = Math.pow(0.26, dt);
    const gravity = -3.4 * dt;
    let dirty = false;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.ages[i] >= this.lifetimes[i]) continue;
      dirty = true;
      this.ages[i] += dt;

      const i3 = i * 3;
      this.velocities[i3] *= drag;
      this.velocities[i3 + 1] = this.velocities[i3 + 1] * drag + gravity;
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
