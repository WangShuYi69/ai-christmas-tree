import * as THREE from 'three';
import {
  createPolaroidTexture,
  createPolaroidBackTexture,
  getDefaultCardCount,
  getDefaultCardCaption,
} from './textures.js';

export class PhotoManager {
  constructor(parentGroup, onPhotosChanged = null, onFocusChanged = null) {
    this.parentGroup = parentGroup;
    this.onPhotosChanged = onPhotosChanged;
    this.onFocusChanged = onFocusChanged;

    this.group = new THREE.Group();
    this.parentGroup.add(this.group);

    this.items = [];
    this.hasUserPhotos = false;
    this.focusedId = null;
    this.nextId = 1;
    this.focusCycleIndex = 0;

    // Shared geometries & materials for efficiency
    this.frameGeo = new THREE.BoxGeometry(1.74, 2.08, 0.055);
    this.planeGeo = new THREE.PlaneGeometry(1.64, 1.98);
    this.ringGeo = new THREE.TorusGeometry(0.11, 0.022, 8, 20);
    this.backTex = createPolaroidBackTexture();
    this.backMat = new THREE.MeshBasicMaterial({
      map: this.backTex,
      color: 0xd0d0d0,
    });

    this.raycaster = new THREE.Raycaster();
    this.tempVec = new THREE.Vector3();
    this.tempForward = new THREE.Vector3();
    this.tempTargetPos = new THREE.Vector3();
    this.tempTargetQuat = new THREE.Quaternion();
    this.tempEuler = new THREE.Euler();
    this.tempQuatOffset = new THREE.Quaternion();
    this.tempMatrix = new THREE.Matrix4();

    this.loadDefaultCards();
  }

  loadDefaultCards() {
    this.clearAllMeshes();
    this.hasUserPhotos = false;
    const count = getDefaultCardCount();

    for (let i = 0; i < count; i++) {
      const texture = createPolaroidTexture({
        defaultIndex: i,
        caption: getDefaultCardCaption(i),
      });
      this.createPhotoItem({
        texture,
        caption: getDefaultCardCaption(i),
        thumbUrl: texture.image.toDataURL('image/png'),
        isDefault: true,
      });
    }

    this.layoutItems();
    this.emitChange();
  }

  async addUserFiles(fileList) {
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return 0;

    // Replace default gallery cards the first time the user uploads real photos
    if (!this.hasUserPhotos) {
      this.clearAllMeshes();
      this.hasUserPhotos = true;
    }

    let added = 0;
    for (const file of files) {
      if (this.items.length >= 18) break;
      try {
        const dataUrl = await this.readFileAsDataURL(file);
        const img = await this.loadImage(dataUrl);
        const rawName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        const caption = rawName || '珍贵瞬间 ✨';

        const texture = createPolaroidTexture({
          image: img,
          caption,
        });

        this.createPhotoItem({
          texture,
          caption,
          thumbUrl: dataUrl,
          isDefault: false,
        });
        added++;
      } catch (err) {
        console.warn('Failed to load photo:', file.name, err);
      }
    }

    this.layoutItems();
    this.emitChange();
    return added;
  }

  removePhoto(id) {
    const idx = this.items.findIndex((item) => item.id === id);
    if (idx === -1) return;

    const [removed] = this.items.splice(idx, 1);
    if (this.focusedId === id) {
      this.setFocused(null);
    }
    this.disposeItem(removed);

    if (this.items.length === 0) {
      this.loadDefaultCards();
      return;
    }

    this.layoutItems();
    this.emitChange();
  }

  createPhotoItem({ texture, caption, thumbUrl, isDefault }) {
    const id = this.nextId++;
    const meshGroup = new THREE.Group();
    meshGroup.userData.photoId = id;

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0xd9ad50,
      metalness: 0.88,
      roughness: 0.22,
      emissive: 0x3b2608,
      emissiveIntensity: 0.18,
    });
    const frameMesh = new THREE.Mesh(this.frameGeo, frameMat);
    frameMesh.userData.photoId = id;
    meshGroup.add(frameMesh);

    // Keep Polaroid card slightly below bloom threshold so user photos stay vivid & sharp
    const frontMat = new THREE.MeshBasicMaterial({
      map: texture,
      color: 0xd6d6d6,
    });
    const frontMesh = new THREE.Mesh(this.planeGeo, frontMat);
    frontMesh.position.z = 0.03;
    frontMesh.userData.photoId = id;
    meshGroup.add(frontMesh);

    const backMesh = new THREE.Mesh(this.planeGeo, this.backMat);
    backMesh.position.z = -0.03;
    backMesh.rotation.y = Math.PI;
    backMesh.userData.photoId = id;
    meshGroup.add(backMesh);

    const ringMesh = new THREE.Mesh(this.ringGeo, frameMat);
    ringMesh.position.y = 1.12;
    meshGroup.add(ringMesh);

    this.group.add(meshGroup);

    const item = {
      id,
      caption,
      thumbUrl,
      isDefault,
      mesh: meshGroup,
      frameMat,
      frontMat,
      texture,
      treePos: new THREE.Vector3(),
      treeQuat: new THREE.Quaternion(),
      galaxyPos: new THREE.Vector3(),
      galaxyQuat: new THREE.Quaternion(),
      heartPos: new THREE.Vector3(),
      heartQuat: new THREE.Quaternion(),
      seed: Math.random() * Math.PI * 2,
      baseScale: 0.72,
    };

    this.items.push(item);
    return item;
  }

  layoutItems() {
    const count = this.items.length;
    if (count === 0) return;

    const dummy = new THREE.Object3D();

    this.items.forEach((item, index) => {
      const t = count === 1 ? 0.5 : index / Math.max(count - 1, 1);

      // Tree slot: gracefully spiraled around the outer silhouette of the Christmas tree
      const yTree = -3.7 + t * 6.9;
      const normH = (yTree + 6.2) / 13.0; // 0 at bottom, 1 at top
      const coneR = Math.max(0.85, (1.0 - normH) * 4.55);
      const radiusTree = coneR + 0.85;
      const angleTree = index * 2.39996 + 0.5; // Golden angle distribution

      item.treePos.set(
        Math.cos(angleTree) * radiusTree,
        yTree,
        Math.sin(angleTree) * radiusTree
      );

      dummy.position.copy(item.treePos);
      dummy.lookAt(
        item.treePos.x * 2,
        item.treePos.y + 0.35,
        item.treePos.z * 2
      );
      dummy.rotateZ((Math.sin(index * 1.7) * 0.1));
      item.treeQuat.copy(dummy.quaternion);

      // Galaxy slot: panoramic floating memory ring around the cosmos
      const angleGalaxy = (index / count) * Math.PI * 2 + 0.3;
      const radiusGalaxy = 8.4 + (index % 3) * 1.35;
      const yGalaxy = Math.sin(angleGalaxy * 2.0 + index) * 2.6 + 0.4;

      item.galaxyPos.set(
        Math.cos(angleGalaxy) * radiusGalaxy,
        yGalaxy,
        Math.sin(angleGalaxy) * radiusGalaxy
      );

      dummy.position.copy(item.galaxyPos);
      dummy.lookAt(0, yGalaxy * 0.4, 0);
      dummy.rotateY(Math.PI);
      item.galaxyQuat.copy(dummy.quaternion);

      // Heart mode slot: romantic luminous halo orbiting around the beating 3D Heart
      const angleHeart = (index / count) * Math.PI * 2 + 0.4;
      const radiusHeart = 7.4 + (index % 2) * 1.1;
      const yHeart = Math.sin(angleHeart * 2.0) * 1.6 + 0.6;
      item.heartPos.set(
        Math.cos(angleHeart) * radiusHeart,
        yHeart,
        Math.sin(angleHeart) * radiusHeart
      );
      dummy.position.copy(item.heartPos);
      dummy.lookAt(0, yHeart * 0.5, 0);
      dummy.rotateY(Math.PI);
      item.heartQuat.copy(dummy.quaternion);

      // Snap freshly added items to initial position
      if (item.mesh.position.lengthSq() === 0) {
        item.mesh.position.copy(item.treePos);
        item.mesh.quaternion.copy(item.treeQuat);
        item.mesh.scale.setScalar(item.baseScale);
      }
    });
  }

  getFocusedItem() {
    if (this.focusedId === null) return null;
    return this.items.find((it) => it.id === this.focusedId) || null;
  }

  setFocused(id) {
    if (this.focusedId === id) return;
    this.focusedId = id;
    if (this.onFocusChanged) {
      this.onFocusChanged(this.getFocusedItem());
    }
  }

  focusById(id) {
    const exists = this.items.some((it) => it.id === id);
    if (!exists) return;
    this.setFocused(this.focusedId === id ? null : id);
  }

  focusNext() {
    if (this.items.length === 0) return;
    if (this.focusedId !== null) {
      const idx = this.items.findIndex((it) => it.id === this.focusedId);
      const nextIdx = (idx + 1) % this.items.length;
      this.focusCycleIndex = nextIdx;
      this.setFocused(this.items[nextIdx].id);
      return;
    }
    const item = this.items[this.focusCycleIndex % this.items.length];
    this.focusCycleIndex = (this.focusCycleIndex + 1) % this.items.length;
    this.setFocused(item.id);
  }

  focusPrev() {
    if (this.items.length === 0) return;
    if (this.focusedId !== null) {
      const idx = this.items.findIndex((it) => it.id === this.focusedId);
      const prevIdx = (idx - 1 + this.items.length) % this.items.length;
      this.focusCycleIndex = prevIdx;
      this.setFocused(this.items[prevIdx].id);
      return;
    }
    const prevIdx =
      (this.focusCycleIndex - 1 + this.items.length) % this.items.length;
    this.focusCycleIndex = prevIdx;
    this.setFocused(this.items[prevIdx].id);
  }

  focusNearestToScreen(ndcX, ndcY, camera) {
    if (this.items.length === 0) return null;
    if (this.focusedId !== null) return this.getFocusedItem();

    // First try exact raycast hit
    this.raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera);
    const hits = this.raycaster.intersectObjects(this.group.children, true);
    if (hits.length > 0 && hits[0].object.userData.photoId) {
      this.setFocused(hits[0].object.userData.photoId);
      return this.getFocusedItem();
    }

    // Otherwise pick the visible Polaroid closest to the pinch coordinates in screen space
    let bestItem = null;
    let bestScore = Infinity;

    for (const item of this.items) {
      item.mesh.getWorldPosition(this.tempVec);
      this.tempVec.project(camera);
      if (this.tempVec.z > 1) continue; // Behind camera

      const dx = this.tempVec.x - ndcX;
      const dy = this.tempVec.y - ndcY;
      // Favor items near the pinch cursor and closer to camera
      const score = Math.hypot(dx, dy) + Math.max(0, this.tempVec.z) * 0.25;
      if (score < bestScore) {
        bestScore = score;
        bestItem = item;
      }
    }

    if (bestItem) {
      this.setFocused(bestItem.id);
    }
    return bestItem;
  }

  pickAtNDC(ndcX, ndcY, camera) {
    this.raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera);
    const hits = this.raycaster.intersectObjects(this.group.children, true);
    if (hits.length > 0 && hits[0].object.userData.photoId) {
      const hitId = hits[0].object.userData.photoId;
      this.setFocused(this.focusedId === hitId ? null : hitId);
      return true;
    }
    if (this.focusedId !== null) {
      this.setFocused(null);
      return true;
    }
    return false;
  }

  releaseFocus() {
    if (this.focusedId !== null) {
      this.setFocused(null);
    }
  }

  setAccentColor(hex) {
    const emissive = new THREE.Color(hex).multiplyScalar(0.35);
    for (const item of this.items) {
      item.frameMat.emissive.copy(emissive);
    }
  }

  update(
    dt,
    elapsedTime,
    morphProgress,
    heartProgress,
    camera,
    parallaxX = 0,
    parallaxY = 0
  ) {
    const smoothMorph = morphProgress * morphProgress * (3 - 2 * morphProgress);
    const smoothHeart = heartProgress * heartProgress * (3 - 2 * heartProgress);
    const invParentMatrix = this.tempMatrix.copy(this.group.matrixWorld).invert();
    const lerpFactor = 1 - Math.exp(-dt * 7.5);
    const tmpPos2 = new THREE.Vector3();
    const tmpQuat2 = new THREE.Quaternion();

    for (const item of this.items) {
      const isFocused = item.id === this.focusedId;

      if (isFocused) {
        // Compute focus target directly in front of camera, converted into parentGroup local space
        camera.getWorldDirection(this.tempForward);
        this.tempTargetPos
          .copy(camera.position)
          .addScaledVector(this.tempForward, 5.15);
        this.tempTargetPos.y -= 0.08;
        this.tempTargetPos.applyMatrix4(invParentMatrix);

        // Face camera cleanly with subtle interactive parallax tilt
        const parentWorldQuat = new THREE.Quaternion();
        this.group.getWorldQuaternion(parentWorldQuat);
        this.tempTargetQuat.copy(parentWorldQuat).invert().multiply(camera.quaternion);
        this.tempEuler.set(
          -parallaxY * 0.14 + Math.sin(elapsedTime * 1.4) * 0.025,
          parallaxX * 0.18 + Math.cos(elapsedTime * 1.1) * 0.03,
          0
        );
        this.tempQuatOffset.setFromEuler(this.tempEuler);
        this.tempTargetQuat.multiply(this.tempQuatOffset);

        item.mesh.position.lerp(this.tempTargetPos, lerpFactor);
        item.mesh.quaternion.slerp(this.tempTargetQuat, lerpFactor);

        const targetScale = 1.48;
        item.mesh.scale.lerp(
          this.tempVec.set(targetScale, targetScale, targetScale),
          lerpFactor
        );

        item.frameMat.emissiveIntensity +=
          (1.25 - item.frameMat.emissiveIntensity) * lerpFactor;
      } else {
        // Interpolate smoothly between Tree, Galaxy, and Heart slots
        tmpPos2.lerpVectors(item.treePos, item.galaxyPos, smoothMorph);
        this.tempTargetPos.lerpVectors(tmpPos2, item.heartPos, smoothHeart);
        const bob =
          Math.sin(elapsedTime * 1.35 + item.seed) *
          (0.08 + Math.max(smoothMorph, smoothHeart) * 0.16);
        this.tempTargetPos.y += bob;

        tmpQuat2.slerpQuaternions(item.treeQuat, item.galaxyQuat, smoothMorph);
        this.tempTargetQuat.slerpQuaternions(tmpQuat2, item.heartQuat, smoothHeart);

        // Gentle wind sway when hanging on tree
        this.tempEuler.set(
          Math.sin(elapsedTime * 1.1 + item.seed) * 0.05,
          Math.cos(elapsedTime * 0.8 + item.seed) * 0.07,
          Math.sin(elapsedTime * 0.9 + item.seed) * 0.04
        );
        this.tempQuatOffset.setFromEuler(this.tempEuler);
        this.tempTargetQuat.multiply(this.tempQuatOffset);

        item.mesh.position.lerp(this.tempTargetPos, lerpFactor);
        item.mesh.quaternion.slerp(this.tempTargetQuat, lerpFactor);

        const targetScale =
          item.baseScale * (1 + Math.max(smoothMorph, smoothHeart) * 0.25);
        item.mesh.scale.lerp(
          this.tempVec.set(targetScale, targetScale, targetScale),
          lerpFactor
        );

        item.frameMat.emissiveIntensity +=
          (0.22 - item.frameMat.emissiveIntensity) * lerpFactor;
      }
    }
  }

  disposeItem(item) {
    this.group.remove(item.mesh);
    item.frameMat.dispose();
    item.frontMat.dispose();
    item.texture.dispose();
  }

  clearAllMeshes() {
    this.setFocused(null);
    for (const item of this.items) {
      this.disposeItem(item);
    }
    this.items = [];
  }

  emitChange() {
    if (this.onPhotosChanged) {
      this.onPhotosChanged(
        this.items.map((it) => ({
          id: it.id,
          caption: it.caption,
          thumbUrl: it.thumbUrl,
          isDefault: it.isDefault,
        })),
        this.hasUserPhotos
      );
    }
  }

  readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }
}
