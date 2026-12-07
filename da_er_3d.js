/* NEON OVERDRIVE — Realistic Three.js 3D Renderer for 大耳 (assets/da_er_3d.glb) */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const IS_MOBILE = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
const CANVAS_SIZE = IS_MOBILE ? 168 : 240;

class DaEr3DRenderer {
  constructor() {
    this.ready = false;
    this.contextLost = false;
    this.lastRenderStamp = -1;
    this.canvas = document.createElement('canvas');
    this.canvas.width = CANVAS_SIZE;
    this.canvas.height = CANVAS_SIZE;

    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
      this.ready = false;
    });

    this.canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.ready = Boolean(this.modelLoaded);
    });

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        alpha: true,
        antialias: !IS_MOBILE,
        powerPreference: IS_MOBILE ? 'default' : 'high-performance'
      });
      this.renderer.setSize(CANVAS_SIZE, CANVAS_SIZE, false);
      this.renderer.setPixelRatio(1);
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.12;
    } catch (err) {
      console.warn('WebGL unavailable, falling back to 2D sprites:', err);
      return;
    }

    this.scene = new THREE.Scene();

    // Closer 3/4 camera so 大耳's realistic fur texture, face, and floppy lop ears are super clear
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
    this.camera.position.set(0, 1.95, 2.75);
    this.camera.lookAt(0, 0.36, 0.04);

    // Natural Photographic Studio Lighting (preserves true-to-life white/grey-brown fur colors)
    const ambient = new THREE.AmbientLight(0xffffff, 1.15);
    this.scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0xfffdf8, 0x453d56, 0.95);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffaf0, 1.45);
    keyLight.position.set(2.2, 4.2, 3.6);
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdff4ff, 0.65);
    fillLight.position.set(-2.6, 2.0, 2.0);
    this.scene.add(fillLight);

    // Subtle cyber rim light underneath for hover-pod glow
    this.rimLight = new THREE.PointLight(0x5ce1ff, 1.2, 6);
    this.rimLight.position.set(0, -0.5, -1.2);
    this.scene.add(this.rimLight);

    this.shipGroup = new THREE.Group();
    this.scene.add(this.shipGroup);

    this.bunnyGroup = new THREE.Group();
    this.shipGroup.add(this.bunnyGroup);

    this._buildCyberPod();
    this._loadDaErGLB();
    this._setupMenuPreview();
  }

  _buildCyberPod() {
    // Glowing Cyber-Kawaii Hover Ring underneath 大耳
    const ringGeo = new THREE.TorusGeometry(0.78, 0.04, 12, 40);
    this.ringMat = new THREE.MeshStandardMaterial({
      color: 0x5ce1ff,
      emissive: 0x5ce1ff,
      emissiveIntensity: 1.2,
      roughness: 0.25,
      metalness: 0.5
    });
    this.hoverRing = new THREE.Mesh(ringGeo, this.ringMat);
    this.hoverRing.rotation.x = Math.PI / 2;
    this.hoverRing.position.y = 0.02;
    this.shipGroup.add(this.hoverRing);

    const discGeo = new THREE.CircleGeometry(0.74, 32);
    this.discMat = new THREE.MeshBasicMaterial({
      color: 0x5ce1ff,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide
    });
    const disc = new THREE.Mesh(discGeo, this.discMat);
    disc.rotation.x = -Math.PI / 2;
    this.shipGroup.add(disc);

    // Front carrot-orange directional emitter chevron (+Z is forward)
    const tipGeo = new THREE.ConeGeometry(0.10, 0.26, 10);
    this.tipMat = new THREE.MeshStandardMaterial({
      color: 0xff8c42,
      emissive: 0xff8c42,
      emissiveIntensity: 1.1,
      roughness: 0.3
    });
    const tip = new THREE.Mesh(tipGeo, this.tipMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.set(0, 0.04, 0.94);
    this.shipGroup.add(tip);

    // Dual pastel thruster flames at rear (-Z)
    const flameGeo = new THREE.ConeGeometry(0.085, 0.34, 10);
    this.flameMat = new THREE.MeshBasicMaterial({
      color: 0x5ce1ff,
      transparent: true,
      opacity: 0.82
    });
    this.flames = [];
    [-0.28, 0.28].forEach((tx) => {
      const f = new THREE.Mesh(flameGeo, this.flameMat);
      f.rotation.x = -Math.PI / 2;
      f.position.set(tx, 0.04, -0.92);
      this.shipGroup.add(f);
      this.flames.push(f);
    });

    // Overdrive Golden Halo
    const haloGeo = new THREE.TorusGeometry(0.95, 0.03, 10, 40);
    this.haloMat = new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.0
    });
    this.overdriveHalo = new THREE.Mesh(haloGeo, this.haloMat);
    this.overdriveHalo.rotation.x = Math.PI / 2;
    this.overdriveHalo.position.y = 0.34;
    this.shipGroup.add(this.overdriveHalo);
  }

  _loadDaErGLB() {
    const loader = new GLTFLoader();
    loader.load(
      'assets/da_er_3d.glb?v=8',
      (gltf) => {
        const model = gltf.scene;
        model.traverse((obj) => {
          if (obj.isMesh && obj.material) {
            // Preserve the embedded 1024x1024 realistic photographic fur texture
            obj.material.roughness = 0.88;
            obj.material.metalness = 0.0;
            obj.material.side = THREE.DoubleSide;
            obj.material.needsUpdate = true;
          }
        });
        model.scale.setScalar(1.16);
        model.position.y = 0.02;
        this.bunnyGroup.add(model);
        this.modelLoaded = true;
        this.ready = !this.contextLost;
      },
      undefined,
      (err) => {
        console.warn('Failed to load da_er_3d.glb:', err);
      }
    );
  }

  _setupMenuPreview() {
    const menuCanvas = document.getElementById('pilot3dCanvas');
    if (!menuCanvas) return;
    const mCtx = menuCanvas.getContext('2d');
    let lastMenuTick = 0;

    const animatePreview = (now) => {
      const startScreen = document.getElementById('startScreen');
      const visible = startScreen && !startScreen.classList.contains('hidden');
      // Throttle menu preview to ~30fps on mobile to save GPU/battery
      if (visible && this.isReady() && now - lastMenuTick > (IS_MOBILE ? 33 : 16)) {
        lastMenuTick = now;
        const t = now * 0.001;
        this.renderFrame(t * 1.0, 0, 0, t, false, 0, now);
        mCtx.clearRect(0, 0, menuCanvas.width, menuCanvas.height);
        mCtx.drawImage(this.canvas, 0, 0, menuCanvas.width, menuCanvas.height);
      }
      requestAnimationFrame(animatePreview);
    };
    requestAnimationFrame(animatePreview);
  }

  isReady() {
    return this.ready && !this.contextLost && Boolean(this.renderer);
  }

  renderFrame(aimAngle, vx, vy, time, isOverdrive, dashProgress, frameStamp = -1) {
    if (!this.isReady()) return null;

    // Guard: never re-render WebGL more than once per frame
    if (frameStamp >= 0 && frameStamp === this.lastRenderStamp) {
      return this.canvas;
    }
    this.lastRenderStamp = frameStamp;

    const yaw = Math.PI / 2 - aimAngle;
    this.shipGroup.rotation.y = yaw;

    const speed = Math.hypot(vx, vy);
    this.shipGroup.rotation.x = Math.max(-0.12, Math.min(0.12, vy * 0.00024));
    this.shipGroup.rotation.z = Math.max(-0.14, Math.min(0.14, -vx * 0.00028));

    this.bunnyGroup.position.y = Math.sin(time * 7 + speed * 0.003) * 0.028;
    this.bunnyGroup.rotation.z = dashProgress > 0 ? dashProgress * Math.PI * 2 : 0;

    const pulse = 0.85 + Math.sin(time * 36) * 0.22 + Math.min(0.5, speed / 750);
    for (let i = 0; i < this.flames.length; i++) {
      this.flames[i].scale.set(1, pulse, 1);
    }

    const accentHex = isOverdrive ? 0xffe066 : 0x5ce1ff;
    this.ringMat.color.setHex(accentHex);
    this.ringMat.emissive.setHex(accentHex);
    this.discMat.color.setHex(accentHex);
    this.flameMat.color.setHex(accentHex);
    this.rimLight.color.setHex(accentHex);

    if (isOverdrive) {
      this.haloMat.opacity = 0.72;
      this.overdriveHalo.rotation.z = time * 3.5;
    } else {
      this.haloMat.opacity = 0.0;
    }

    this.renderer.render(this.scene, this.camera);
    return this.canvas;
  }
}

window.daEr3D = new DaEr3DRenderer();
