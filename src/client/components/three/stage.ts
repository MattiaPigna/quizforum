// Base comune per le scene 3D dei minigiochi: renderer, luci, ombre, ciclo di animazione,
// coriandoli e piccoli aiuti (materiali, testi su texture).
import * as THREE from 'three';

export const SILKS = ['#e5484d', '#3e63dd', '#f5a524', '#30a46c', '#8e4ec6', '#12a594', '#d6409f', '#ff801f'];

export function mat(color: string, rough = 0.8, metal = 0.05) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, flatShading: true });
}

/** testo disegnato su una texture (etichette, cartelloni) */
export function textTexture(text: string, opts: { w?: number; h?: number; bg?: string; fg?: string; font?: string; radius?: number } = {}) {
  const { w = 512, h = 128, bg = 'rgba(10,10,25,0.8)', fg = '#fff', font = 'bold 80px "Segoe UI Black", Arial', radius = 30 } = opts;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  if (bg !== 'transparent') {
    g.fillStyle = bg;
    g.beginPath();
    g.roundRect(0, 0, w, h, radius);
    g.fill();
  }
  g.fillStyle = fg;
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 4, w - 20);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function textSprite(text: string, scale = 1, opts: Parameters<typeof textTexture>[1] = {}) {
  const tex = textTexture(text, opts);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  const w = opts.w ?? 512;
  const h = opts.h ?? 128;
  s.scale.set((w / h) * scale, scale, 1);
  s.renderOrder = 10;
  return s;
}

export function easeInOut(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export interface Stage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  sun: THREE.DirectionalLight;
  /** funzione chiamata a ogni fotogramma (dt in secondi, now in ms) */
  onFrame: (fn: (dt: number, now: number) => void) => void;
  /** coriandoli che cadono attorno a un punto */
  confetti: (at: THREE.Vector3, spread?: number) => void;
  dispose: () => void;
}

export function createStage(el: HTMLElement, opts: { sky?: string; fog?: [number, number]; shadowSize?: number } = {}): Stage {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  el.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(opts.sky ?? '#8fc7ff');
  if (opts.fog) scene.fog = new THREE.Fog(opts.sky ?? '#8fc7ff', opts.fog[0], opts.fog[1]);
  scene.add(new THREE.HemisphereLight('#ffffff', '#4f6a3a', 1.5));
  const sun = new THREE.DirectionalLight('#fff3dc', 2.3);
  sun.position.set(20, 40, 25);
  sun.castShadow = true;
  const sz = opts.shadowSize ?? 30;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera as THREE.OrthographicCamera;
  sc.left = -sz; sc.right = sz; sc.top = sz; sc.bottom = -sz; sc.far = 150;
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 500);

  // coriandoli
  const confN = 500;
  const confGeo = new THREE.BufferGeometry();
  const confPos = new Float32Array(confN * 3).fill(-1000);
  const confCol = new Float32Array(confN * 3);
  const confVel = new Float32Array(confN * 3);
  const palette = [...SILKS, '#ffcc00', '#ffffff'].map((c) => new THREE.Color(c));
  for (let j = 0; j < confN; j++) {
    const c = palette[j % palette.length];
    confCol.set([c.r, c.g, c.b], j * 3);
  }
  confGeo.setAttribute('position', new THREE.BufferAttribute(confPos, 3));
  confGeo.setAttribute('color', new THREE.BufferAttribute(confCol, 3));
  const confPts = new THREE.Points(confGeo, new THREE.PointsMaterial({ size: 0.3, vertexColors: true }));
  scene.add(confPts);
  let confOn = false;

  const frames: ((dt: number, now: number) => void)[] = [];
  const resize = () => {
    const w = el.clientWidth || 1;
    const h = el.clientHeight || 1;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(el);

  let last = performance.now();
  let raf = 0;
  const loop = () => {
    const now = performance.now();
    const dt = Math.min(1, (now - last) / 1000);
    last = now;
    for (const f of frames) f(dt, now);
    if (confOn) {
      for (let j = 0; j < confN; j++) {
        confPos[j * 3] += confVel[j * 3] * dt;
        confPos[j * 3 + 1] = Math.max(0.03, confPos[j * 3 + 1] + confVel[j * 3 + 1] * dt);
        confPos[j * 3 + 2] += confVel[j * 3 + 2] * dt + Math.sin(now / 300 + j) * 0.005;
      }
      confGeo.attributes.position.needsUpdate = true;
    }
    renderer.render(scene, camera);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  return {
    scene, camera, renderer, sun,
    onFrame: (fn) => frames.push(fn),
    confetti: (at, spread = 6) => {
      confOn = true;
      for (let j = 0; j < confN; j++) {
        confPos.set([at.x + (Math.random() - 0.5) * spread, at.y + 4 + Math.random() * 6, at.z + (Math.random() - 0.5) * spread], j * 3);
        confVel.set([(Math.random() - 0.5) * 2.5, -1.5 - Math.random() * 2, (Math.random() - 0.5) * 2.5], j * 3);
      }
    },
    dispose: () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        for (const mm of mats) { (mm as THREE.MeshStandardMaterial).map?.dispose(); mm.dispose(); }
      });
      renderer.dispose();
      if (renderer.domElement.parentElement === el) el.removeChild(renderer.domElement);
    },
  };
}

/** omino low-poly (portiere, tiratore) */
export function buildPerson(shirt: string, opts: { shorts?: string; skin?: string; gloves?: string } = {}) {
  const g = new THREE.Group();
  const skin = mat(opts.skin ?? '#f1c9a5');
  const sh = mat(shirt, 0.6);
  const shorts = mat(opts.shorts ?? '#222');
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.5), sh);
  torso.position.y = 2.05;
  torso.castShadow = true;
  g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), skin);
  head.position.y = 2.9;
  head.castShadow = true;
  g.add(head);
  const hips = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.4, 0.5), shorts);
  hips.position.y = 1.35;
  g.add(hips);
  const limbs: Record<string, THREE.Group> = {};
  const mk = (name: string, x: number, y: number, len: number, w: number, m: THREE.Material, hand?: THREE.Material) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, len, w), m);
    mesh.position.y = -len / 2;
    mesh.castShadow = true;
    pivot.add(mesh);
    if (hand) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(w * 1.5, w * 1.3, w * 1.5), hand);
      h.position.y = -len;
      pivot.add(h);
    }
    g.add(pivot);
    limbs[name] = pivot;
  };
  mk('armL', -0.58, 2.5, 1.0, 0.22, sh, opts.gloves ? mat(opts.gloves) : skin);
  mk('armR', 0.58, 2.5, 1.0, 0.22, sh, opts.gloves ? mat(opts.gloves) : skin);
  mk('legL', -0.22, 1.2, 1.2, 0.28, skin, mat('#111'));
  mk('legR', 0.22, 1.2, 1.2, 0.28, skin, mat('#111'));
  return { group: g, limbs };
}
