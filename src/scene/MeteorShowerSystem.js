import * as THREE from 'three';

const MAX_METEOR_PARTICLES = 2200;

export class MeteorShowerSystem {
  constructor(scene, glowTexture) {
    this.scene = scene;
    this.cursor = 0;
    this.meteors = [];

    this.positions = new Float32Array(MAX_METEOR_PARTICLES * 3);
    this.velocities = new Float32Array(MAX_METEOR_PARTICLES * 3);
    this.colors = new Float32Array(MAX_METEOR_PARTICLES * 3);
    this.ages = new Float32Array(MAX_METEOR_PARTICLES);
    this.lifetimes = new Float32Array(MAX_METEOR_PARTICLES);
    this.sizes = new Float32Array(MAX_METEOR_PARTICLES);

    this.ages.fill(999);
    this.lifetimes.fill(1);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3));
    this.geometry.setAttribute('aAge', new THREE.BufferAttribute(this.ages, 1));
    this.geometry.setAttribute('aLife', new THREE.BufferAttribute(this.lifetimes, 1));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1));

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: glowTexture },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aAge;
        attribute float aLife;
        attribute float aSize;

        uniform float uPixelRatio;

        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float p = clamp(aAge / max(aLife, 0.001), 0.0, 1.0);
          vAlpha = pow(1.0 - p, 1.8);
          vColor = aColor;

          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float sz = aSize * (1.0 - p * 0.65) * uPixelRatio;
          gl_PointSize = (aAge >= aLife) ? 0.0 : clamp(sz * (240.0 / max(-mv.z, 1.0)), 1.5, 42.0);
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

  spawnSpark(x, y, z, vx, vy, vz, color, life, size) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_METEOR_PARTICLES;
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
  }

  launchShower(accentHex = '#ffe28a', count = 16) {
    const headCol = new THREE.Color('#ffffff');
    const tailColA = new THREE.Color(accentHex);
    const tailColB = new THREE.Color('#8beeff');

    for (let i = 0; i < count; i++) {
      const fromRight = Math.random() > 0.25;
      const startX = fromRight
        ? 8 + Math.random() * 18
        : -(8 + Math.random() * 18);
      const startY = 8 + Math.random() * 11;
      const startZ = -6 - Math.random() * 16;

      const speed = 22 + Math.random() * 14;
      const dir = new THREE.Vector3(
        fromRight ? -(0.82 + Math.random() * 0.25) : 0.82 + Math.random() * 0.25,
        -(0.38 + Math.random() * 0.25),
        (Math.random() - 0.5) * 0.18
      ).normalize();

      this.meteors.push({
        delay: i * 0.18 + Math.random() * 0.22,
        elapsed: 0,
        duration: 0.72 + Math.random() * 0.45,
        pos: new THREE.Vector3(startX, startY, startZ),
        vel: dir.multiplyScalar(speed),
        headCol,
        tailCol: i % 3 === 0 ? tailColB : tailColA,
        emitAccum: 0,
      });
    }
  }

  update(dt) {
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      if (m.delay > 0) {
        m.delay -= dt;
        continue;
      }

      const stepDist = m.vel.length() * dt;
      const subSteps = Math.max(1, Math.min(8, Math.ceil(stepDist / 0.25)));
      const prev = m.pos.clone();
      m.pos.addScaledVector(m.vel, dt);
      m.elapsed += dt;

      const tmp = new THREE.Vector3();
      for (let s = 1; s <= subSteps; s++) {
        tmp.lerpVectors(prev, m.pos, s / subSteps);
        const isHead = s === subSteps;
        this.spawnSpark(
          tmp.x,
          tmp.y,
          tmp.z,
          -m.vel.x * 0.04 + (Math.random() - 0.5) * 0.5,
          -m.vel.y * 0.04 + (Math.random() - 0.5) * 0.5,
          (Math.random() - 0.5) * 0.4,
          isHead ? m.headCol : m.tailCol,
          isHead ? 0.16 : 0.48 + Math.random() * 0.42,
          isHead ? 1.55 : 0.45 + Math.random() * 0.55
        );
      }

      if (m.elapsed >= m.duration) {
        this.meteors.splice(i, 1);
      }
    }

    let dirty = false;
    for (let i = 0; i < MAX_METEOR_PARTICLES; i++) {
      if (this.ages[i] >= this.lifetimes[i]) continue;
      dirty = true;
      this.ages[i] += dt;
      const i3 = i * 3;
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
    }
  }
}
