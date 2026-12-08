// Calci di Rigore in 3D: porta con rete, portiere, tiratore, pallone e zone A-D.
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { createStage, mat, buildPerson, textTexture, textSprite, easeInOut, SILKS } from './stage';

const GW = 7.32; // larghezza porta (m)
const GH = 2.44;
const SPOT_Z = 11;
// destinazione del pallone per ogni esito (dal punto di vista del tiratore)
const TARGETS: [number, number][] = [[-2.6, 1.85], [2.6, 1.85], [-2.6, 0.45], [2.6, 0.45]];

export function Penalty3D({ outcome, round, revealed, highlight }: { outcome?: number; round: number; revealed: boolean; highlight?: boolean }) {
  const mount = useRef<HTMLDivElement>(null);
  const data = useRef({ outcome, round, revealed });
  data.current = { outcome, round, revealed };

  useEffect(() => {
    const el = mount.current;
    if (!el) return;
    const st = createStage(el, { sky: '#0e1a3a', fog: [40, 120], shadowSize: 25 });
    const { scene, camera, sun } = st;
    sun.position.set(8, 30, 20);
    scene.add(new THREE.AmbientLight('#ffffff', 0.4));

    // campo a strisce
    for (let i = -10; i < 10; i++) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(80, 3), mat(i % 2 ? '#3e9a3a' : '#47a843', 1));
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(0, 0, i * 3 + 1.5);
      stripe.receiveShadow = true;
      scene.add(stripe);
    }
    const white = new THREE.MeshBasicMaterial({ color: '#f4f4f4' });
    const line = (w: number, d: number, x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), white);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.01, z);
      scene.add(m);
    };
    line(60, 0.12, 0, 0); // linea di porta
    line(40.3, 0.12, 0, 16.5); // area di rigore
    line(0.12, 16.5, -20.15, 8.25);
    line(0.12, 16.5, 20.15, 8.25);
    line(18.3, 0.12, 0, 5.5); // area piccola
    line(0.12, 5.5, -9.15, 2.75);
    line(0.12, 5.5, 9.15, 2.75);
    const spot = new THREE.Mesh(new THREE.CircleGeometry(0.15, 16), white);
    spot.rotation.x = -Math.PI / 2;
    spot.position.set(0, 0.012, SPOT_Z);
    scene.add(spot);

    // porta
    const postMat = mat('#ffffff', 0.3);
    for (const x of [-GW / 2, GW / 2]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, GH, 12), postMat);
      p.position.set(x, GH / 2, 0);
      p.castShadow = true;
      scene.add(p);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, GW + 0.12, 12), postMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, GH, 0);
    bar.castShadow = true;
    scene.add(bar);
    // rete (griglia di linee)
    const netPts: number[] = [];
    const depth = 2;
    for (let x = -GW / 2; x <= GW / 2 + 0.01; x += 0.25) netPts.push(x, 0, -depth, x, GH, -depth, x, GH, 0, x, GH, -depth);
    for (let y = 0; y <= GH + 0.01; y += 0.25) netPts.push(-GW / 2, y, -depth, GW / 2, y, -depth);
    for (let z = 0; z >= -depth - 0.01; z -= 0.25) {
      netPts.push(-GW / 2, GH, z, GW / 2, GH, z);
      for (const x of [-GW / 2, GW / 2]) netPts.push(x, 0, z, x, GH, z);
    }
    for (let y = 0; y <= GH + 0.01; y += 0.25) for (const x of [-GW / 2, GW / 2]) netPts.push(x, y, 0, x, y, -depth);
    const netGeo = new THREE.BufferGeometry();
    netGeo.setAttribute('position', new THREE.Float32BufferAttribute(netPts, 3));
    const net = new THREE.LineSegments(netGeo, new THREE.LineBasicMaterial({ color: '#dfe6f0', transparent: true, opacity: 0.55 }));
    scene.add(net);

    // zone A-D sulla porta
    const zones: THREE.Mesh[] = [];
    ['A', 'B', 'C', 'D'].forEach((z, i) => {
      const tex = textTexture(z, { w: 256, h: 256, bg: 'rgba(255,255,255,0.9)', fg: 'rgba(0,0,0,0.55)', radius: 0, font: 'bold 150px "Segoe UI Black", Arial' });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(GW / 2 - 0.1, GH / 2 - 0.05), new THREE.MeshBasicMaterial({ map: tex, color: SILKS[i], transparent: true, opacity: 0.5, depthWrite: false }));
      m.position.set(i % 2 ? GW / 4 : -GW / 4, i < 2 ? GH * 0.75 : GH * 0.25, 0.05);
      scene.add(m);
      zones.push(m);
    });
    const eLabel = textSprite('E · fuori', 0.7);
    eLabel.position.set(GW / 2 + 2.2, 2.6, 0);
    scene.add(eLabel);
    const fLabel = textSprite('F · parato', 0.7);
    fLabel.position.set(-GW / 2 - 2.2, 2.6, 0);
    scene.add(fLabel);

    // cartelloni e tribuna dietro la porta
    const adTex = textTexture('FORUMQUIZ  ★  FORUMQUIZ  ★  FORUMQUIZ', { w: 2048, h: 128, bg: '#1d3fb8', fg: '#ffcc00', font: 'bold 90px "Segoe UI Black", Arial', radius: 0 });
    const ads = new THREE.Mesh(new THREE.BoxGeometry(44, 1, 0.2), [mat('#1d3fb8'), mat('#1d3fb8'), mat('#1d3fb8'), mat('#1d3fb8'), new THREE.MeshBasicMaterial({ map: adTex }), mat('#1d3fb8')]);
    ads.position.set(0, 0.5, -4.5);
    scene.add(ads);
    for (let row = 0; row < 8; row++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(70, 1, 1.8), mat(row % 2 ? '#3a4255' : '#444d63'));
      step.position.set(0, row + 0.5, -7 - row * 1.8);
      scene.add(step);
    }
    const crowdColors = ['#e5484d', '#3e63dd', '#f5a524', '#30a46c', '#ffffff', '#8e4ec6', '#ffcc00'];
    const crowd = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.28, 0.45, 2, 6), new THREE.MeshStandardMaterial({ roughness: 0.9 }), 8 * 110);
    let k = 0;
    const col = new THREE.Color();
    for (let row = 0; row < 8; row++) for (let c = 0; c < 110; c++) {
      crowd.setMatrixAt(k, new THREE.Matrix4().makeTranslation(-34 + c * 0.62 + (Math.random() - 0.5) * 0.3, row + 1.45, -7 - row * 1.8 + 0.2));
      crowd.setColorAt(k, col.set(crowdColors[(c * 5 + row * 3) % crowdColors.length]));
      k++;
    }
    scene.add(crowd);
    // fari dello stadio
    for (const x of [-26, 26]) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(0.6, 22, 0.6), mat('#9aa3b5'));
      tower.position.set(x, 11, -14);
      scene.add(tower);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(4, 2, 0.6), new THREE.MeshBasicMaterial({ color: '#fffbe0' }));
      lamp.position.set(x, 22, -14);
      scene.add(lamp);
    }

    // portiere e tiratore
    const keeper = buildPerson('#f5a524', { shorts: '#111', gloves: '#30a46c' });
    keeper.group.scale.setScalar(0.62);
    keeper.group.position.set(0, 0, -0.2);
    scene.add(keeper.group);
    const kicker = buildPerson('#3e63dd', { shorts: '#ffffff' });
    kicker.group.rotation.y = Math.PI;
    kicker.group.scale.setScalar(0.62);
    scene.add(kicker.group);

    // pallone
    const ballGeo = new THREE.IcosahedronGeometry(0.11, 1).toNonIndexed();
    const colors: number[] = [];
    for (let f = 0; f < ballGeo.attributes.position.count / 3; f++) {
      const c = f % 5 === 0 ? [0.08, 0.08, 0.08] : [1, 1, 1];
      colors.push(...c, ...c, ...c);
    }
    ballGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const ball = new THREE.Mesh(ballGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, flatShading: true }));
    ball.castShadow = true;
    scene.add(ball);

    camera.position.set(1.2, 3.6, SPOT_Z + 8.5);
    camera.lookAt(0, 1.1, 0);

    // stato dell'animazione del tiro
    let animRound = -1;
    let animStart = 0;
    let shot: { from: THREE.Vector3; to: THREE.Vector3; end: THREE.Vector3; keeperX: number; keeperUp: boolean; saved: boolean } | null = null;
    let firstFrame = true;
    let celebrated = false;

    const reset = () => {
      ball.position.set(0, 0.11, SPOT_Z);
      keeper.group.position.set(0, 0, -0.2);
      keeper.group.rotation.set(0, 0, 0);
      keeper.limbs.armL.rotation.z = -0.3;
      keeper.limbs.armR.rotation.z = 0.3;
      kicker.group.position.set(-2.2, 0, SPOT_Z + 2.2);
      shot = null;
      celebrated = false;
      zones.forEach((z) => ((z.material as THREE.MeshBasicMaterial).opacity = 0.5));
    };
    reset();

    st.onFrame((dt, now) => {
      const { outcome: oc, round: rd, revealed: rv } = data.current;
      // nuovo tiro
      if (!rv || oc == null) {
        if (shot || animRound !== -1) { reset(); animRound = -1; }
        // portiere che si muove sulla linea
        keeper.group.position.x = Math.sin(now / 600) * 0.6;
        keeper.limbs.armL.rotation.z = -0.4 - Math.sin(now / 300) * 0.1;
        keeper.limbs.armR.rotation.z = 0.4 + Math.sin(now / 300) * 0.1;
        firstFrame = false;
        return;
      }
      if (animRound !== rd) {
        animRound = rd;
        animStart = firstFrame ? now - 5000 : now; // pagina aperta a tiro già fatto: si mostra il risultato
        const saved = oc === 5;
        let to: THREE.Vector3;
        let keeperX: number;
        let keeperUp: boolean;
        if (oc < 4) {
          const [x, y] = TARGETS[oc];
          to = new THREE.Vector3(x, y, -0.2);
          keeperX = -Math.sign(x) * 2.2; // si tuffa dalla parte sbagliata
          keeperUp = y > 1;
        } else if (oc === 4) {
          const wide = Math.random() < 0.5;
          to = wide ? new THREE.Vector3((Math.random() < 0.5 ? -1 : 1) * (GW / 2 + 1.2), 1.2, -0.5) : new THREE.Vector3((Math.random() - 0.5) * 3, GH + 1.1, -0.5);
          keeperX = (Math.random() < 0.5 ? -1 : 1) * 1.8;
          keeperUp = true;
        } else {
          const [x, y] = TARGETS[Math.floor(Math.random() * 4)];
          to = new THREE.Vector3(x * 0.8, y, 0.3);
          keeperX = x * 0.8;
          keeperUp = y > 1;
        }
        const end = oc < 4 ? new THREE.Vector3(to.x * 0.95, 0.11, -1.8) : oc === 4 ? new THREE.Vector3(to.x * 1.6, 0.11, -6) : new THREE.Vector3(to.x, 0.11, 0.6);
        shot = { from: new THREE.Vector3(0, 0.11, SPOT_Z), to, end, keeperX, keeperUp, saved };
      }
      firstFrame = false;
      if (!shot) return;
      const t = (now - animStart) / 1000;
      // 1) rincorsa del tiratore (0 - 0.7 s)
      const run = Math.min(1, t / 0.7);
      kicker.group.position.set(-2.2 + 1.8 * run, 0, SPOT_Z + 2.2 - 1.9 * run);
      const stride = Math.sin(t * 18) * 0.7 * (run < 1 ? 1 : 0);
      kicker.limbs.legL.rotation.x = stride;
      kicker.limbs.legR.rotation.x = -stride;
      if (run >= 1) kicker.limbs.legR.rotation.x = Math.min(1.2, (t - 0.7) * 8) * -1;
      // 2) volo del pallone (0.7 - 1.5 s) e tuffo del portiere
      const fly = Math.max(0, Math.min(1, (t - 0.7) / 0.8));
      const dive = easeInOut(Math.max(0, Math.min(1, (t - 0.75) / 0.6)));
      keeper.group.position.x = shot.keeperX * dive;
      keeper.group.position.y = (shot.keeperUp ? 0.8 : 0.25) * Math.sin(dive * Math.PI * 0.9);
      keeper.group.rotation.z = -Math.sign(shot.keeperX || 1) * dive * 1.25;
      keeper.limbs.armL.rotation.z = -0.3 - dive * 2.4;
      keeper.limbs.armR.rotation.z = 0.3 + dive * 2.4;
      if (fly < 1) {
        const p = shot.from.clone().lerp(shot.to, fly);
        p.y += Math.sin(fly * Math.PI) * 0.6;
        ball.position.copy(p);
        ball.rotation.x -= dt * 25;
      } else {
        // 3) il pallone entra in rete, esce o viene bloccato, poi rimbalza a terra
        const after = Math.min(1, (t - 1.5) / 0.7);
        const p = shot.to.clone().lerp(shot.end, after);
        p.y = shot.to.y * (1 - after) + 0.11 * after + Math.abs(Math.sin(after * Math.PI * 2)) * 0.3 * (1 - after);
        ball.position.copy(p);
        if (!celebrated && t > 1.6) {
          celebrated = true;
          if (oc != null && oc < 4) {
            st.confetti(new THREE.Vector3(0, 2, -1), 10);
            (zones[oc].material as THREE.MeshBasicMaterial).opacity = 0.8;
          }
        }
      }
    });

    return () => st.dispose();
  }, []);

  return <div ref={mount} className={`absolute inset-0 ${highlight ? '' : ''}`} />;
}
