/* NEON OVERDRIVE — Real-Time Three.js 3D Renderer for 大耳 (assets/da_er_3d.glb) */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const CANVAS_SIZE = 220;

class DaEr3DRenderer {
  constructor() {
    this.ready = false;
    this.canvas = document.createElement('canvas');
    this.canvas.width = CANVAS_SIZE;
    this.canvas.height = CANVAS_SIZE;

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance'
      });
      this.renderer.setSize(CANVAS_SIZE, CANVAS_SIZE, false);
      this.renderer.setPixelRatio(1);
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.18;
    } catch (err) {
      console.warn('WebGL unavailable, falling back to 2D sprites:', err);
      return;
    }

    this.scene = new THREE.Scene();

    // Slightly elevated 3/4 top-down camera so 大耳's 3D form, lop ears, and spotted fur pop clearly
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
    this.camera.position.set(0, 2.35, 3.05);
    this.camera.lookAt(0, 0.28, 0);

    // Studio + Cyber-Kawaii Neon Lighting
    const hemi = new THREE.HemisphereLight(0xdff6ff, 0x3b2654, 1.35);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.65);
    keyLight.position.set(2.5, 4.5, 3.5);
    this.scene.add(keyLight);

    this.rimCyan = new THREE.PointLight(0x5ce1ff, 2.8, 8);
    this.rimCyan.position.set(-2.0, 1.2, -1.6);
    this.scene.add(this.rimCyan);

    this.rimPink = new THREE.PointLight(0xff7eb6, 2.4, 8);
    this.rimPink.position.set(2.0, 1.0, 1.6);
    this.scene.add(this.rimPink);

    // Root ship group (rotates in 3D to face aim direction)
    this.shipGroup = new THREE.Group();
    this.scene.add(this.shipGroup);

    // Bunny sub-group (for cute idle hop & dash barrel roll)
    this.bunnyGroup = new THREE.Group();
    this.shipGroup.add(this.bunnyGroup);

    this._buildCyberPod();
    this._loadDaErGLB();
    this._setupMenuPreview();
  }

  _buildCyberPod() {
    // Sleek glowing Cyber-Kawaii Hover Ring underneath 大耳
    const ringGeo = new THREE.TorusGeometry(0.76, 0.045, 16, 48);
    this.ringMat = new THREE.MeshStandardMaterial({
      color: 0x5ce1ff,
      emissive: 0x5ce1ff,
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.6
    });
    this.hoverRing = new THREE.Mesh(ringGeo, this.ringMat);
    this.hoverRing.rotation.x = Math.PI / 2;
    this.hoverRing.position.y = 0.02;
    this.shipGroup.add(this.hoverRing);

    // Inner translucent energy saucer disc
    const discGeo = new THREE.CircleGeometry(0.72, 36);
    this.discMat = new THREE.MeshBasicMaterial({
      color: 0x5ce1ff,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide
    });
    const disc = new THREE.Mesh(discGeo, this.discMat);
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.0;
    this.shipGroup.add(disc);

    // Front carrot-orange directional emitter cone (+Z is forward)
    const tipGeo = new THREE.ConeGeometry(0.11, 0.28, 12);
    this.tipMat = new THREE.MeshStandardMaterial({
      color: 0xff8c42,
      emissive: 0xff8c42,
      emissiveIntensity: 1.2,
      roughness: 0.25
    });
    const tip = new THREE.Mesh(tipGeo, this.tipMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.set(0, 0.05, 0.92);
    this.shipGroup.add(tip);

    // Dual cute pastel thruster flames at rear (-Z)
    const flameGeo = new THREE.ConeGeometry(0.09, 0.36, 12);
    this.flameMat = new THREE.MeshBasicMaterial({
      color: 0x5ce1ff,
      transparent: true,
      opacity: 0.85
    });
    this.flames = [];
    [-0.28, 0.28].forEach((tx) => {
      const f = new THREE.Mesh(flameGeo, this.flameMat);
      f.rotation.x = -Math.PI / 2;
      f.position.set(tx, 0.04, -0.92);
      this.shipGroup.add(f);
      this.flames.push(f);
    });

    // Overdrive Golden Halo (hidden unless Overdrive active)
    const haloGeo = new THREE.TorusGeometry(0.95, 0.032, 12, 48);
    this.haloMat = new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.0
    });
    this.overdriveHalo = new THREE.Mesh(haloGeo, this.haloMat);
    this.overdriveHalo.rotation.x = Math.PI / 2;
    this.overdriveHalo.position.y = 0.32;
    this.shipGroup.add(this.overdriveHalo);
  }

  _loadDaErGLB() {
    const loader = new GLTFLoader();
    loader.load(
      'assets/da_er_3d.glb?v=4',
      (gltf) => {
        const model = gltf.scene;
        model.traverse((obj) => {
          if (obj.isMesh && obj.material) {
            obj.material.vertexColors = true;
            obj.material.roughness = 0.72;
            obj.material.metalness = 0.05;
            obj.material.needsUpdate = true;
          }
        });
        model.scale.setScalar(1.08);
        model.position.y = 0.02;
        this.bunnyGroup.add(model);
        this.ready = true;
      },
      undefined,
      (err) => {
        console.warn('Failed to load da_er_3d.glb:', err);
      }
    );
  }

  _setupMenuPreview() {
    // Render live rotating 3D 大耳 inside the start menu's #pilot3dCanvas
    const menuCanvas = document.getElementById('pilot3dCanvas');
    if (!menuCanvas) return;
    const mCtx = menuCanvas.getContext('2d');
    const animatePreview = (now) => {
      const startScreen = document.getElementById('startScreen');
      if (this.ready && startScreen && !startScreen.classList.contains('hidden')) {
        const t = now * 0.001;
        this.renderFrame(t * 1.1, 0, 0, t, false, 0);
        mCtx.clearRect(0, 0, menuCanvas.width, menuCanvas.height);
        mCtx.drawImage(this.canvas, 0, 0, menuCanvas.width, menuCanvas.height);
      }
      requestAnimationFrame(animatePreview);
    };
    requestAnimationFrame(animatePreview);
  }

  isReady() {
    return this.ready && Boolean(this.renderer);
  }

  /**
   * Renders 大耳 3D model for the current frame and returns the transparent WebGL canvas.
   * @param {number} aimAngle - 2D canvas angle in radians (0=right, PI/2=down, -PI/2=up)
   * @param {number} vx - player horizontal velocity
   * @param {number} vy - player vertical velocity
   * @param {number} time - elapsed game time in seconds
   * @param {boolean} isOverdrive - whether Overdrive mode is active
   * @param {number} dashProgress - 0..1 progress through Phase Dash (0 when not dashing)
   */
  renderFrame(aimAngle, vx, vy, time, isOverdrive, dashProgress) {
    if (!this.ready || !this.renderer) return null;

    // Map 2D screen aimAngle (0=+X right, +PI/2=+Y down) to Three.js Y-up yaw (+Z=down/front, +X=right)
    const yaw = Math.PI / 2 - aimAngle;
    this.shipGroup.rotation.y = yaw;

    // Crisp, subtle 3D banking (keeps visual grounded and tight)
    const speed = Math.hypot(vx, vy);
    this.shipGroup.rotation.x = Math.max(-0.14, Math.min(0.14, vy * 0.00028));
    this.shipGroup.rotation.z = Math.max(-0.16, Math.min(0.16, -vx * 0.00032));

    // Gentle idle hop + 360° barrel roll during Phase Dash
    this.bunnyGroup.position.y = Math.sin(time * 7 + speed * 0.003) * 0.032;
    this.bunnyGroup.rotation.z = dashProgress > 0 ? dashProgress * Math.PI * 2 : 0;

    // Thruster flicker
    const pulse = 0.85 + Math.sin(time * 38) * 0.25 + Math.min(0.55, speed / 700);
    for (let i = 0; i < this.flames.length; i++) {
      this.flames[i].scale.set(1, pulse, 1);
    }

    // Overdrive golden cyber glow vs standard sky-cyan glow
    const accentHex = isOverdrive ? 0xffe066 : 0x5ce1ff;
    this.ringMat.color.setHex(accentHex);
    this.ringMat.emissive.setHex(accentHex);
    this.discMat.color.setHex(accentHex);
    this.flameMat.color.setHex(accentHex);
    this.rimCyan.color.setHex(accentHex);

    if (isOverdrive) {
      this.haloMat.opacity = 0.72;
      this.overdriveHalo.rotation.z = time * 3.5;
      this.overdriveHalo.scale.setScalar(1 + Math.sin(time * 10) * 0.06);
    } else {
      this.haloMat.opacity = 0.0;
    }

    this.renderer.render(this.scene, this.camera);
    return this.canvas;
  }
}

window.daEr3D = new DaEr3DRenderer();
