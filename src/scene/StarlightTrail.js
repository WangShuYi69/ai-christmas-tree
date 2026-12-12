import * as THREE from 'three';

const MAX_TRAIL_PARTICLES = 1800;

export class StarlightTrail {
  constructor(scene, glowTexture, haloTexture) {
    this.scene = scene;
    this.cursor = 0;
    this.lastEmitPos = null;
    this.isDrawing = false;
    this.brushColor = new THREE.Color('#ffe07d');
    this.secondaryColor = new THREE.Color('#ffffff');

    this.raycaster = new THREE.Raycaster();
    this.plane = new THREE.Plane();
    this.planeNormal = new THREE.Vector3();
    this.planeAnchor = new THREE.Vector3();
    this.intersectPoint = new THREE.Vector3();

    this.positions = new Float32Array(MAX_TRAIL_PARTICLES * 3);
    this.velocities = new Float32Array(MAX_TRAIL_PARTICLES * 3);
    this.colors = new Float32Array(MAX_TRAIL_PARTICLES * 3);
    this.ages = new Float32Array(MAX_TRAIL_PARTICLES);
    this.lifetimes = new Float32Array(MAX_TRAIL_PARTICLES);
    this.sizes = new Float32Array(MAX_TRAIL_PARTICLES);
    this.seeds = new Float32Array(MAX_TRAIL_PARTICLES);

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
          float p = clamp(aAge / max(aLife, 0.001), 0.0, 1.0);
          float fadeIn = smoothstep(0.0, 0.06, p);
          float fadeOut = 1.0 - smoothstep(0.25, 1.0, p);
          float twinkle = 0.72 + 0.28 * sin(uTime * 14.0 + aSeed * 50.0);

          vAlpha = fadeIn * fadeOut * twinkle;
          vColor = aColor;

          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          float size = aSize * (1.15 - p * 0.65) * uPixelRatio;
          gl_PointSize = (aAge >= aLife) ? 0.0 : clamp(size * (230.0 / max(-mvPosition.z, 1.0)), 1.5, 42.0);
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
          gl_FragColor = vec4(vColor * 1.75, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.scene.add(this.points);

    // Glowing wand cursor sprite that follows fingertip
    this.wandSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: haloTexture,
        color: this.brushColor,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.wandSprite.scale.set(1.5, 1.5, 1);
    this.scene.add(this.wandSprite);
    this.wandTargetOpacity = 0;
  }

  setPixelRatio(ratio) {
    this.material.uniforms.uPixelRatio.value = Math.min(ratio, 2);
  }

  setColor(hex) {
    this.brushColor.set(hex);
    this.wandSprite.material.color.set(hex);
  }

  stopStroke() {
    this.lastEmitPos = null;
    this.isDrawing = false;
    this.wandTargetOpacity = 0;
  }

  emitAtNDC(ndcX, ndcY, camera) {
    this.raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera);

    // Place drawing plane in front of the tree facing camera
    camera.getWorldDirection(this.planeNormal);
    this.planeAnchor.copy(camera.position).addScaledVector(this.planeNormal, 11.5);
    this.plane.setFromNormalAndCoplanarPoint(
      this.planeNormal.clone().negate(),
      this.planeAnchor
    );

    if (!this.raycaster.ray.intersectPlane(this.plane, this.intersectPoint)) {
      return;
    }

    const curr = this.intersectPoint.clone();
    this.wandSprite.position.lerp(curr, this.isDrawing ? 0.55 : 1.0);
    this.wandTargetOpacity = 0.95;
    this.isDrawing = true;

    if (!this.lastEmitPos || this.lastEmitPos.distanceTo(curr) > 6.0) {
      this.spawnCluster(curr, 6);
      this.lastEmitPos = curr;
      return;
    }

    const dist = this.lastEmitPos.distanceTo(curr);
    const steps = Math.max(1, Math.min(12, Math.ceil(dist / 0.16)));
    const temp = new THREE.Vector3();

    for (let s = 1; s <= steps; s++) {
      temp.lerpVectors(this.lastEmitPos, curr, s / steps);
      this.spawnCluster(temp, s === steps ? 4 : 2);
    }

    this.lastEmitPos.copy(curr);
  }

  spawnCluster(pos, count) {
    for (let k = 0; k < count; k++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % MAX_TRAIL_PARTICLES;
      const i3 = i * 3;

      const spread = k === 0 ? 0.05 : 0.24;
      this.positions[i3] = pos.x + (Math.random() - 0.5) * spread;
      this.positions[i3 + 1] = pos.y + (Math.random() - 0.5) * spread;
      this.positions[i3 + 2] = pos.z + (Math.random() - 0.5) * spread;

      this.velocities[i3] = (Math.random() - 0.5) * 0.55;
      this.velocities[i3 + 1] = 0.18 + Math.random() * 0.45;
      this.velocities[i3 + 2] = (Math.random() - 0.5) * 0.55;

      const c = Math.random() < 0.35 ? this.secondaryColor : this.brushColor;
      this.colors[i3] = c.r;
      this.colors[i3 + 1] = c.g;
      this.colors[i3 + 2] = c.b;

      this.ages[i] = 0;
      this.lifetimes[i] = 1.8 + Math.random() * 1.5;
      this.sizes[i] = k === 0 ? 1.15 : 0.45 + Math.random() * 0.7;
      this.seeds[i] = Math.random();
    }
  }

  update(dt, elapsedTime) {
    this.material.uniforms.uTime.value = elapsedTime;

    // Animate wand cursor glow
    const mat = this.wandSprite.material;
    mat.opacity += (this.wandTargetOpacity - mat.opacity) * Math.min(1, dt * 12);
    const pulse = 1.35 + Math.sin(elapsedTime * 10) * 0.22;
    this.wandSprite.scale.set(pulse, pulse, 1);

    let dirty = false;
    for (let i = 0; i < MAX_TRAIL_PARTICLES; i++) {
      if (this.ages[i] >= this.lifetimes[i]) continue;
      dirty = true;
      this.ages[i] += dt;

      const i3 = i * 3;
      const swirl = Math.sin(elapsedTime * 2.5 + this.seeds[i] * 20) * 0.18;
      this.positions[i3] += (this.velocities[i3] + swirl) * dt;
      this.positions[i3 + 1] += this.velocities[i3 + 1] * dt;
      this.positions[i3 + 2] += this.velocities[i3 + 2] * dt;

      this.velocities[i3] *= 0.985;
      this.velocities[i3 + 1] *= 0.99;
      this.velocities[i3 + 2] *= 0.985;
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
