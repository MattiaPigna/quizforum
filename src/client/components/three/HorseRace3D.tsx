// Corsa dei Cavalli in 3D (Three.js). Cavalli low-poly costruiti nel codice: nessun file esterno.
// Il server manda le posizioni (0..1) circa 10 volte al secondo; qui si interpolano a 60 fps.
import { useEffect, useRef } from 'react';
import * as THREE from 'three';

export interface Horse3D { name: string; pos: number; place: number; backers: number }

const SILKS = ['#e5484d', '#3e63dd', '#f5a524', '#30a46c', '#8e4ec6', '#12a594'];
const COATS = ['#6b3f1f', '#3a2414', '#a0642e', '#d9d2c5', '#222222', '#c89a5a'];
const TRACK = 220; // lunghezza del rettilineo
const LANE = 3.4;
const START_X = -TRACK / 2;

// ---------------- costruzione del cavallo ----------------

interface HorseRig {
  root: THREE.Group;
  body: THREE.Group;
  legs: { upper: THREE.Group; lower: THREE.Group; phase: number; front: boolean }[];
  neck: THREE.Group;
  tail: THREE.Group;
  jockey: THREE.Group;
  label: THREE.Sprite;
  x: number; // posizione mostrata (interpolata)
  speed: number;
  cycle: number;
  /** metri percorsi dopo il traguardo (il cavallo rallenta e si ferma) */
  coast: number;
}

function mat(color: string, rough = 0.8) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.05, flatShading: true });
}

function numberTexture(n: number, color: string) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 96;
  const g = c.getContext('2d')!;
  g.fillStyle = color;
  g.fillRect(0, 0, 128, 96);
  g.fillStyle = '#fff';
  g.font = 'bold 72px "Segoe UI Black", Arial';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(n), 64, 52);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function labelSprite(text: string, color: string) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(10,10,25,0.78)';
  const r = 40;
  g.beginPath();
  g.roundRect(8, 16, 496, 96, r);
  g.fill();
  g.fillStyle = color;
  g.beginPath();
  g.arc(64, 64, 34, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff';
  g.font = 'bold 54px "Segoe UI Black", Arial';
  g.textBaseline = 'middle';
  g.fillText(text, 112, 66, 380);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(5.2, 1.3, 1);
  s.renderOrder = 10;
  return s;
}

function buildHorse(i: number, name: string): HorseRig {
  const coat = mat(COATS[i % COATS.length]);
  const dark = mat('#1b120b');
  const silk = mat(SILKS[i % SILKS.length], 0.5);
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // corpo
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 1.7, 4, 10), coat);
  torso.rotation.z = Math.PI / 2;
  torso.position.y = 2.15;
  torso.castShadow = true;
  body.add(torso);

  // collo e testa
  const neck = new THREE.Group();
  neck.position.set(1.05, 2.45, 0);
  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 1.3, 8), coat);
  neckMesh.position.set(0.25, 0.5, 0);
  neckMesh.rotation.z = -0.7;
  neckMesh.castShadow = true;
  neck.add(neckMesh);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.38, 0.36), coat);
  head.position.set(0.78, 1.0, 0);
  head.rotation.z = -0.45;
  head.castShadow = true;
  neck.add(head);
  const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.32), dark);
  muzzle.position.set(1.17, 0.83, 0);
  muzzle.rotation.z = -0.45;
  neck.add(muzzle);
  for (const z of [-0.12, 0.12]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.25, 4), coat);
    ear.position.set(0.5, 1.28, z);
    neck.add(ear);
  }
  const mane = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 0.1), dark);
  mane.position.set(0.15, 0.78, 0);
  mane.rotation.z = -0.7;
  neck.add(mane);
  body.add(neck);

  // coda
  const tail = new THREE.Group();
  tail.position.set(-1.45, 2.35, 0);
  const tailMesh = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.1, 6), dark);
  tailMesh.position.set(-0.2, -0.5, 0);
  tailMesh.rotation.z = -0.5;
  tail.add(tailMesh);
  body.add(tail);

  // zampe (coscia + stinco + zoccolo), fasi del galoppo
  const legs: HorseRig['legs'] = [];
  const legDefs: [number, number, number, boolean][] = [
    [0.95, 0.28, 0.0, true], [0.95, -0.28, 0.12, true],
    [-0.95, 0.28, 0.55, false], [-0.95, -0.28, 0.67, false],
  ];
  for (const [x, z, phase, front] of legDefs) {
    const upper = new THREE.Group();
    upper.position.set(x, 1.9, z);
    const u = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.12, 0.95, 6), coat);
    u.position.y = -0.47;
    u.castShadow = true;
    upper.add(u);
    const lower = new THREE.Group();
    lower.position.y = -0.92;
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.85, 6), coat);
    l.position.y = -0.42;
    l.castShadow = true;
    lower.add(l);
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.14, 6), dark);
    hoof.position.y = -0.86;
    lower.add(hoof);
    upper.add(lower);
    body.add(upper);
    legs.push({ upper, lower, phase, front });
  }

  // gualdrappa con numero
  const tex = numberTexture(i + 1, SILKS[i % SILKS.length]);
  for (const side of [1, -1]) {
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.62), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
    cloth.position.set(-0.2, 2.15, 0.64 * side);
    if (side < 0) cloth.rotation.y = Math.PI;
    body.add(cloth);
  }

  // fantino con casacca del colore del cavallo
  const jockey = new THREE.Group();
  jockey.position.set(0.15, 2.85, 0);
  const jt = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.7, 0.45), silk);
  jt.position.set(0.1, 0.35, 0);
  jt.rotation.z = -0.6;
  jt.castShadow = true;
  jockey.add(jt);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), silk);
  helmet.position.set(0.55, 0.72, 0);
  jockey.add(helmet);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), mat('#f1c9a5'));
  face.position.set(0.62, 0.6, 0);
  jockey.add(face);
  for (const z of [-0.28, 0.28]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.14), silk);
    arm.position.set(0.45, 0.35, z);
    arm.rotation.z = 0.5;
    jockey.add(arm);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.16), mat('#f4f4f4'));
    leg.position.set(0.0, -0.05, z);
    leg.rotation.z = -0.9;
    jockey.add(leg);
  }
  body.add(jockey);

  const label = labelSprite(`${i + 1} ${name}`, SILKS[i % SILKS.length]);
  label.position.set(0, 4.7, 0);
  root.add(label);

  return { root, body, legs, neck, tail, jockey, label, x: START_X, speed: 0, cycle: Math.random() * 10, coast: 0 };
}

/** galoppo: angoli di coscia e stinco in base alla fase */
function animateHorse(h: HorseRig, dt: number, running: boolean) {
  const gallop = running ? Math.min(1, h.speed / 6) : 0;
  h.cycle += dt * (running ? 3.2 + gallop * 2.2 : 0.8);
  const t = h.cycle * Math.PI * 2;
  for (const leg of h.legs) {
    const p = t + leg.phase * Math.PI * 2;
    const amp = 0.08 + gallop * (leg.front ? 0.75 : 0.65);
    leg.upper.rotation.z = Math.sin(p) * amp * (leg.front ? 1 : 0.9);
    leg.lower.rotation.z = (leg.front ? -1 : 1) * Math.max(0, Math.sin(p + 1.2)) * amp * 1.3;
  }
  h.body.position.y = Math.abs(Math.sin(t)) * 0.28 * gallop;
  h.body.rotation.z = Math.sin(t + 0.6) * 0.06 * gallop;
  h.neck.rotation.z = Math.sin(t + 1.4) * 0.12 * gallop;
  h.tail.rotation.z = 0.2 + Math.sin(t * 0.5) * 0.25 * (0.3 + gallop);
  h.jockey.position.y = 2.85 - Math.abs(Math.sin(t)) * 0.12 * gallop;
}

// ---------------- scenario ----------------

function buildScene(scene: THREE.Scene, lanes: number) {
  scene.background = new THREE.Color('#8fc7ff');
  scene.fog = new THREE.Fog('#a9d4ff', 120, 330);

  const hemi = new THREE.HemisphereLight('#ffffff', '#4f7a3a', 1.6);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff3dc', 2.4);
  sun.position.set(40, 80, 50);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera as THREE.OrthographicCamera;
  sc.left = -140; sc.right = 140; sc.top = 40; sc.bottom = -40; sc.far = 250;
  scene.add(sun);
  scene.add(sun.target);

  const width = lanes * LANE + 2;
  // prato
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(800, 400), mat('#4f9a3c', 1));
  grass.rotation.x = -Math.PI / 2;
  grass.receiveShadow = true;
  scene.add(grass);
  // pista in terra battuta, con righe delle corsie
  const track = new THREE.Mesh(new THREE.PlaneGeometry(TRACK + 120, width), mat('#b98451', 1));
  track.rotation.x = -Math.PI / 2;
  track.position.set(0, 0.02, 0);
  track.receiveShadow = true;
  scene.add(track);
  for (let l = 1; l < lanes; l++) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(TRACK + 120, 0.06), new THREE.MeshBasicMaterial({ color: '#d9b088' }));
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.03, -width / 2 + 1 + l * LANE);
    scene.add(line);
  }
  // steccati bianchi
  const railMat = mat('#ffffff', 0.4);
  for (const z of [-width / 2 - 0.3, width / 2 + 0.3]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(TRACK + 120, 0.12, 0.12), railMat);
    rail.position.set(0, 1.25, z);
    rail.castShadow = true;
    scene.add(rail);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 1.25, 0.12), railMat, 70);
    for (let k = 0; k < 70; k++) {
      posts.setMatrixAt(k, new THREE.Matrix4().makeTranslation(-170 + k * 5, 0.62, z));
    }
    scene.add(posts);
  }
  // linea del traguardo a scacchi
  const finishX = START_X + TRACK;
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 512;
  const g = cv.getContext('2d')!;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 2; x++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 32, y * 32, 32, 32); }
  const chk = new THREE.CanvasTexture(cv);
  const finish = new THREE.Mesh(new THREE.PlaneGeometry(1.6, width), new THREE.MeshBasicMaterial({ map: chk }));
  finish.rotation.x = -Math.PI / 2;
  finish.position.set(finishX, 0.04, 0);
  scene.add(finish);
  // arco del traguardo
  const archMat = mat('#e5484d', 0.5);
  for (const z of [-width / 2 - 1, width / 2 + 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 9, 8), archMat);
    pole.position.set(finishX, 4.5, z);
    pole.castShadow = true;
    scene.add(pole);
  }
  const bc = document.createElement('canvas');
  bc.width = 1024; bc.height = 160;
  const bg = bc.getContext('2d')!;
  bg.fillStyle = '#e5484d'; bg.fillRect(0, 0, 1024, 160);
  bg.fillStyle = '#ffcc00'; bg.font = 'bold 110px "Segoe UI Black", Arial'; bg.textAlign = 'center'; bg.textBaseline = 'middle';
  bg.fillText('TRAGUARDO', 512, 84);
  const btex = new THREE.CanvasTexture(bc);
  btex.colorSpace = THREE.SRGBColorSpace;
  const banner = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.7, width + 2.4), [archMat, archMat, archMat, archMat, new THREE.MeshStandardMaterial({ map: btex }), new THREE.MeshStandardMaterial({ map: btex })]);
  banner.position.set(finishX, 8.6, 0);
  banner.rotation.y = Math.PI / 2;
  scene.add(banner);
  // cancelli di partenza
  const gateMat = mat('#30a46c', 0.6);
  for (let l = 0; l <= lanes; l++) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.2, 0.2), gateMat);
    p.position.set(START_X - 2.2, 1.6, -width / 2 + 1 + l * LANE - LANE / 2 + LANE / 2);
    scene.add(p);
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, width), gateMat);
  top.position.set(START_X - 2.2, 3.3, 0);
  scene.add(top);

  // tribune con il pubblico (dietro la pista)
  const standZ = -width / 2 - 14;
  for (let row = 0; row < 7; row++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(TRACK + 60, 1, 2.2), mat(row % 2 ? '#9aa3b5' : '#aeb6c7'));
    step.position.set(0, row * 1 + 0.5, standZ - row * 2.2);
    step.receiveShadow = true;
    scene.add(step);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(TRACK + 60, 0.5, 18), mat('#e5484d', 0.6));
  roof.position.set(0, 12, standZ - 7);
  roof.castShadow = true;
  scene.add(roof);
  const crowdColors = ['#e5484d', '#3e63dd', '#f5a524', '#30a46c', '#8e4ec6', '#ffffff', '#12a594', '#ff801f'];
  const crowdGeo = new THREE.CapsuleGeometry(0.32, 0.5, 2, 6);
  const crowd = new THREE.InstancedMesh(crowdGeo, new THREE.MeshStandardMaterial({ roughness: 0.9 }), 7 * 160);
  let k = 0;
  const col = new THREE.Color();
  for (let row = 0; row < 7; row++) {
    for (let c = 0; c < 160; c++) {
      const x = -(TRACK + 50) / 2 + c * ((TRACK + 50) / 160) + (Math.random() - 0.5) * 0.6;
      crowd.setMatrixAt(k, new THREE.Matrix4().makeTranslation(x, row * 1 + 1.55, standZ - row * 2.2 + 0.3));
      crowd.setColorAt(k, col.set(crowdColors[(c * 7 + row * 3) % crowdColors.length]));
      k++;
    }
  }
  scene.add(crowd);

  // alberi oltre la pista
  const trunk = mat('#6b4a2b');
  const leaf = mat('#2f7a35');
  for (let t = 0; t < 30; t++) {
    const x = -200 + t * 14 + Math.random() * 6;
    const z = width / 2 + 30 + Math.random() * 25;
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 3, 6), trunk);
    tr.position.set(x, 1.5, z);
    scene.add(tr);
    const lf = new THREE.Mesh(new THREE.ConeGeometry(2.6, 6, 7), leaf);
    lf.position.set(x, 5.5, z);
    lf.castShadow = true;
    scene.add(lf);
  }
  return { finishX, crowd, sun };
}

// ---------------- componente ----------------

export function HorseRace3D({ horses, stage }: { horses: Horse3D[]; stage: string }) {
  const mount = useRef<HTMLDivElement>(null);
  const data = useRef({ horses, stage });
  data.current = { horses, stage };
  const n = horses.length;
  const names = horses.map((h) => h.name).join('|');

  useEffect(() => {
    const el = mount.current;
    if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const { finishX, sun } = buildScene(scene, n);
    const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.5, 600);

    const width = n * LANE + 2;
    const rigs = data.current.horses.map((h, i) => {
      const r = buildHorse(i, h.name);
      r.root.position.set(START_X, 0, -width / 2 + 1 + LANE / 2 + i * LANE);
      r.x = START_X + h.pos * TRACK;
      scene.add(r.root);
      return r;
    });

    // polvere sollevata dagli zoccoli
    const dustCount = 400;
    const dustGeo = new THREE.BufferGeometry();
    const dustPos = new Float32Array(dustCount * 3);
    const dustVel = new Float32Array(dustCount * 3);
    const dustLife = new Float32Array(dustCount);
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: '#d8b48a', size: 0.5, transparent: true, opacity: 0.55, depthWrite: false }));
    scene.add(dust);
    let dustI = 0;

    // coriandoli per il vincitore
    const confN = 500;
    const confGeo = new THREE.BufferGeometry();
    const confPos = new Float32Array(confN * 3).fill(-100);
    const confCol = new Float32Array(confN * 3);
    const confVel = new Float32Array(confN * 3);
    const palette = SILKS.map((c) => new THREE.Color(c)).concat([new THREE.Color('#ffcc00'), new THREE.Color('#ffffff')]);
    for (let j = 0; j < confN; j++) {
      const c = palette[j % palette.length];
      confCol.set([c.r, c.g, c.b], j * 3);
    }
    confGeo.setAttribute('position', new THREE.BufferAttribute(confPos, 3));
    confGeo.setAttribute('color', new THREE.BufferAttribute(confCol, 3));
    const confetti = new THREE.Points(confGeo, new THREE.PointsMaterial({ size: 0.45, vertexColors: true }));
    scene.add(confetti);
    let confStarted = false;

    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    const camPos = new THREE.Vector3(START_X + 16, 14, width / 2 + 22);
    const camLook = new THREE.Vector3(START_X, 2, 0);
    // se la pagina si apre a corsa già finita, i cavalli sono già fermi al loro posto
    const openedDone = data.current.stage === 'done';
    let last = performance.now();
    let raf = 0;
    const loop = () => {
      const now = performance.now();
      const realDt = Math.min(1, (now - last) / 1000);
      const dt = Math.min(0.05, realDt);
      last = now;
      // inseguimento indipendente dai fotogrammi al secondo
      const follow = (rate: number) => 1 - Math.exp(-rate * realDt);
      const { horses: hs, stage: st } = data.current;
      const running = st === 'race' || st === 'done';

      rigs.forEach((r, i) => {
        const target = START_X + (hs[i]?.pos ?? 0) * TRACK;
        const prev = r.x;
        // interpolazione morbida verso la posizione del server
        r.x += (target - r.x) * follow(8);
        const v = (r.x - prev) / Math.max(realDt, 0.001);
        const finished = (hs[i]?.place ?? 0) > 0;
        if (finished) {
          // dopo il traguardo continua per inerzia rallentando
          // si fermano scaglionati: il vincitore più avanti
          const maxCoast = 22 - ((hs[i]?.place ?? 1) - 1) * 3;
          if (openedDone) r.coast = maxCoast;
          r.speed = Math.max(0, r.speed - realDt * 7);
          r.coast = Math.min(maxCoast, r.coast + Math.max(r.speed, r.coast < maxCoast ? 4 : 0) * realDt);
          if (r.coast >= maxCoast) r.speed = 0;
        } else {
          r.speed += (v - r.speed) * follow(5);
        }
        r.root.position.x = r.x + r.coast;
        animateHorse(r, dt, running && r.speed > 0.6);
        // polvere
        if (running && r.speed > 2 && Math.random() < 0.6) {
          const j = dustI++ % dustCount;
          dustPos[j * 3] = r.root.position.x - 1.2;
          dustPos[j * 3 + 1] = 0.3;
          dustPos[j * 3 + 2] = r.root.position.z + (Math.random() - 0.5);
          dustVel[j * 3] = -2 - Math.random() * 2;
          dustVel[j * 3 + 1] = 1 + Math.random();
          dustVel[j * 3 + 2] = (Math.random() - 0.5) * 1.5;
          dustLife[j] = 1;
        }
      });
      for (let j = 0; j < dustCount; j++) {
        if (dustLife[j] <= 0) { dustPos[j * 3 + 1] = -10; continue; }
        dustLife[j] -= dt * 0.9;
        dustPos[j * 3] += dustVel[j * 3] * dt;
        dustPos[j * 3 + 1] += dustVel[j * 3 + 1] * dt;
        dustPos[j * 3 + 2] += dustVel[j * 3 + 2] * dt;
        dustVel[j * 3 + 1] -= dt * 2;
      }
      dustGeo.attributes.position.needsUpdate = true;

      if (st === 'done') {
        const wIdx = hs.findIndex((h) => h.place === 1);
        const w = rigs[wIdx];
        if (w && !confStarted) {
          confStarted = true;
          for (let j = 0; j < confN; j++) {
            confPos.set([w.root.position.x + (Math.random() - 0.5) * 6, 10 + Math.random() * 6, w.root.position.z + (Math.random() - 0.5) * 6], j * 3);
            confVel.set([(Math.random() - 0.5) * 3, -2 - Math.random() * 2, (Math.random() - 0.5) * 3], j * 3);
          }
        }
        for (let j = 0; j < confN; j++) {
          confPos[j * 3] += confVel[j * 3] * realDt;
          confPos[j * 3 + 1] = Math.max(0.05, confPos[j * 3 + 1] + confVel[j * 3 + 1] * realDt);
          confPos[j * 3 + 2] += confVel[j * 3 + 2] * realDt + Math.sin(now / 300 + j) * 0.01;
        }
        confGeo.attributes.position.needsUpdate = true;
        // il vincitore salta di gioia
        if (w) w.root.position.y = Math.abs(Math.sin(now / 250)) * 0.6;
      }

      // telecamera: prima vista dei cancelli, poi segue il gruppo, alla fine il traguardo
      // la telecamera segue le posizioni vere (non quelle interpolate) per non restare indietro
      const xs = rigs.map((r, i) => Math.max(r.root.position.x, START_X + (hs[i]?.pos ?? 0) * TRACK));
      const lead = Math.max(...xs);
      const avg = xs.reduce((a, b) => a + b, 0) / xs.length;
      let tp: THREE.Vector3;
      let tl: THREE.Vector3;
      if (st === 'choose') {
        const t = now / 1000;
        tp = new THREE.Vector3(START_X + 16 + Math.sin(t * 0.25) * 5, 14, width / 2 + 22);
        tl = new THREE.Vector3(START_X + 3, 1.2, -1);
      } else if (st === 'done') {
        tp = new THREE.Vector3(finishX + 10, 11, width / 2 + 25);
        tl = new THREE.Vector3(finishX + 15, 1.8, -1);
      } else {
        const focus = avg * 0.35 + lead * 0.65;
        tp = new THREE.Vector3(focus + 2, 15, width / 2 + 27);
        tl = new THREE.Vector3(focus + 5, 1.2, -2);
      }
      camPos.lerp(tp, follow(3));
      camLook.lerp(tl, follow(3.5));
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      sun.position.set(camLook.x + 40, 80, 50);
      sun.target.position.set(camLook.x, 0, 0);

      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        for (const mm of mats) { (mm as THREE.MeshStandardMaterial).map?.dispose(); mm.dispose(); }
      });
      el.removeChild(renderer.domElement);
    };
    // la scena si ricostruisce solo se cambiano numero o nomi dei cavalli
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, names]);

  return <div ref={mount} className="absolute inset-0" />;
}
