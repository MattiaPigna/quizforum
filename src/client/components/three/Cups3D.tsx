// Trova la Pallina in 3D: tavolo, coppette che si mescolano, pallina.
// Gli scambi arrivano dal server (stageAt, swaps, swapMs) e qui vengono animati con l'orologio sincronizzato.
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { createStage, mat, textSprite } from './stage';
import { serverNow } from '../../lib/socket';

export interface CupsData {
  cups: number;
  stage: 'show' | 'shuffle' | 'vote';
  stageAt: number;
  ball: number;
  swaps: [number, number][];
  swapMs: number;
  final?: number;
  round: number;
}

export function Cups3D({ m, phase }: { m: CupsData; phase: string }) {
  const mount = useRef<HTMLDivElement>(null);
  const data = useRef({ m, phase });
  data.current = { m, phase };
  const n = m.cups;

  useEffect(() => {
    const el = mount.current;
    if (!el) return;
    const st = createStage(el, { sky: '#1a0f2e', shadowSize: 12 });
    const { scene, camera, sun } = st;
    sun.position.set(4, 14, 8);
    sun.intensity = 2.6;
    // faretto sul tavolo
    const spot = new THREE.SpotLight('#fff1c9', 60, 30, 0.6, 0.5);
    spot.position.set(0, 12, 4);
    spot.castShadow = true;
    scene.add(spot);
    scene.add(spot.target);

    const spacing = 2.6;
    const width = n * spacing + 2;
    // tavolo
    const top = new THREE.Mesh(new THREE.BoxGeometry(width + 2, 0.3, 6), mat('#6b3f1f', 0.6));
    top.position.y = -0.15;
    top.receiveShadow = true;
    scene.add(top);
    const felt = new THREE.Mesh(new THREE.PlaneGeometry(width + 1.2, 5.2), mat('#1f6b3a', 1));
    felt.rotation.x = -Math.PI / 2;
    felt.position.y = 0.01;
    felt.receiveShadow = true;
    scene.add(felt);
    for (const x of [-(width + 2) / 2 + 0.4, (width + 2) / 2 - 0.4]) for (const z of [-2.6, 2.6]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4, 0.4), mat('#4a2a14'));
      leg.position.set(x, -2.2, z);
      scene.add(leg);
    }
    // pavimento a scacchi lontano
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), mat('#2a1d3f', 1));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -4.2;
    floor.receiveShadow = true;
    scene.add(floor);
    // tenda di velluto sullo sfondo
    for (let i = 0; i < 30; i++) {
      const fold = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 20, 8, 1, false, 0, Math.PI), mat(i % 2 ? '#7a0f1f' : '#8d1426', 0.9));
      fold.position.set(-22 + i * 1.5, 5, -9);
      fold.rotation.y = Math.PI;
      scene.add(fold);
    }

    // coppette (tronco di cono con bordo)
    const cupMat = new THREE.MeshStandardMaterial({ color: '#d41c2a', roughness: 0.25, metalness: 0.1 });
    const rimMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 });
    const cups = Array.from({ length: n }, () => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 1.7, 24, 1, true), cupMat);
      body.position.y = 0.85;
      body.castShadow = true;
      g.add(body);
      const cap = new THREE.Mesh(new THREE.CircleGeometry(0.55, 24), cupMat);
      cap.rotation.x = -Math.PI / 2;
      cap.position.y = 1.7;
      g.add(cap);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.06, 8, 24), rimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.04;
      g.add(rim);
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.04, 8, 24), rimMat);
      stripe.rotation.x = Math.PI / 2;
      stripe.position.y = 0.6;
      g.add(stripe);
      scene.add(g);
      return g;
    });
    const labels = Array.from({ length: n }, (_, i) => {
      const s = textSprite(String(i + 1), 0.9, { w: 128, h: 128, bg: 'rgba(255,204,0,0.95)', fg: '#111', radius: 64, font: 'bold 90px "Segoe UI Black", Arial' });
      s.position.set((i - (n - 1) / 2) * spacing, -0.0, 2.2);
      scene.add(s);
      return s;
    });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.32, 24, 16), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 }));
    ball.castShadow = true;
    ball.position.y = 0.32;
    scene.add(ball);

    camera.position.set(0, 6.5, 9.5);
    camera.lookAt(0, 0.6, 0);
    const slotX = (s: number) => (s - (n - 1) / 2) * spacing;
    let revealAt = 0;
    let celebrated = false;

    st.onFrame((dt, now) => {
      const { m: d, phase: ph } = data.current;
      // posizione (slot) di ogni coppetta dopo gli scambi già avvenuti
      const slotOf = Array.from({ length: n }, (_, i) => i);
      const elapsed = serverNow() - d.stageAt;
      const done = d.stage === 'show' ? 0 : d.stage === 'shuffle' ? Math.min(d.swaps.length, Math.floor(elapsed / d.swapMs)) : d.swaps.length;
      for (let k = 0; k < done; k++) {
        const [a, b] = d.swaps[k];
        const ca = slotOf.indexOf(a);
        const cb = slotOf.indexOf(b);
        slotOf[ca] = b;
        slotOf[cb] = a;
      }
      let moving: { a: number; b: number; t: number } | null = null;
      if (d.stage === 'shuffle' && done < d.swaps.length && ph === 'question') {
        moving = { a: d.swaps[done][0], b: d.swaps[done][1], t: (elapsed % d.swapMs) / d.swapMs };
      }
      const revealSlot = ph === 'reveal' && d.final != null ? d.final : null;
      if (revealSlot != null && !revealAt) revealAt = now;
      if (revealSlot == null) { revealAt = 0; celebrated = false; }

      cups.forEach((cup, i) => {
        const from = slotOf[i];
        let x = slotOf ? slotX(from) : 0;
        let z = 0;
        if (moving && (from === moving.a || from === moving.b)) {
          const to = from === moving.a ? moving.b : moving.a;
          const e = moving.t < 0.5 ? 2 * moving.t * moving.t : 1 - Math.pow(-2 * moving.t + 2, 2) / 2;
          x = slotX(from) + (slotX(to) - slotX(from)) * e;
          z = Math.sin(moving.t * Math.PI) * (from === moving.a ? 1.3 : -1.3);
        }
        let lift = 0;
        // all'inizio si alza la coppetta con la pallina
        if (d.stage === 'show' && ph === 'question' && from === d.ball) {
          const t = Math.max(0, elapsed);
          lift = t < 1600 ? Math.sin(Math.min(1, t / 1600) * Math.PI) * 1.6 : 0;
        }
        if (revealSlot != null && from === revealSlot) lift = Math.min(1, (now - revealAt) / 500) * 1.8;
        cup.position.set(x, lift, z);
        cup.rotation.z = lift ? -lift * 0.12 : 0;
      });
      // pallina: sotto la coppetta giusta (visibile solo all'inizio e alla rivelazione)
      const ballSlot = d.stage === 'show' && ph === 'question' ? d.ball : revealSlot;
      ball.visible = ballSlot != null;
      if (ballSlot != null) ball.position.set(slotX(ballSlot), 0.32, 0);
      labels.forEach((l) => (l.visible = d.stage === 'vote' || ph !== 'question'));
      if (revealSlot != null && !celebrated && now - revealAt > 500) {
        celebrated = true;
        st.confetti(new THREE.Vector3(slotX(revealSlot), 1, 0), 4);
      }
      void dt;
    });

    return () => st.dispose();
  }, [n]);

  return <div ref={mount} className="absolute inset-0" />;
}
