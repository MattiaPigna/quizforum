// Lucky Marbles in 3D: tabellone verticale con pioli, biglia metallica, cestelli con i punti.
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { createStage, mat, textTexture, SILKS } from './stage';

const W = 16;
const H = 18;
const LETTERS = 'ABCDEFG';

export function Marbles3D({ points, path, basket, pattern }: { points: number[]; path?: number[]; basket?: number; pattern: string }) {
  const mount = useRef<HTMLDivElement>(null);
  const data = useRef({ path, basket });
  data.current = { path, basket };
  const key = points.join(',') + pattern;

  useEffect(() => {
    const el = mount.current;
    if (!el) return;
    const st = createStage(el, { sky: '#0d1430', shadowSize: 14 });
    const { scene, camera, sun } = st;
    sun.position.set(6, 12, 16);
    const n = points.length;
    const rows = 10;

    // tabellone
    const board = new THREE.Mesh(new THREE.BoxGeometry(W + 1.2, H + 2.5, 0.5), mat('#1b2a6b', 0.5));
    board.position.set(0, H / 2 - 0.5, -0.4);
    board.receiveShadow = true;
    scene.add(board);
    const frame = mat('#ffcc00', 0.35, 0.4);
    for (const x of [-(W + 1.2) / 2, (W + 1.2) / 2]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.4, H + 2.5, 1.2), frame);
      side.position.set(x, H / 2 - 0.5, 0);
      side.castShadow = true;
      scene.add(side);
    }
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(W + 1.6, 0.4, 1.2), frame);
    topBar.position.set(0, H + 0.75, 0);
    scene.add(topBar);
    // titolo
    const title = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.4), new THREE.MeshBasicMaterial({ map: textTexture('LUCKY MARBLES', { w: 1024, h: 160, bg: '#e5484d', fg: '#fff', radius: 40, font: 'bold 100px "Segoe UI Black", Arial' }) }));
    title.position.set(0, H + 1.8, 0.1);
    scene.add(title);

    // pioli: corrispondono alle righe del percorso calcolato dal server
    const pegMat = new THREE.MeshStandardMaterial({ color: '#e8ecff', roughness: 0.2, metalness: 0.6 });
    const pegGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.9, 10);
    const rowY = (r: number) => H - 1.6 - (r / rows) * (H - 5);
    for (let r = 0; r < rows; r++) {
      const count = pattern === 'zigzag' ? 9 + (r % 2) : r + 4;
      for (let c = 0; c < count; c++) {
        const x = pattern === 'zigzag' ? (c - (count - 1) / 2) * (W / 10) : (c - (count - 1) / 2) * (W / 14);
        const peg = new THREE.Mesh(pegGeo, pegMat);
        peg.rotation.x = Math.PI / 2;
        peg.position.set(x, rowY(r), 0.1);
        peg.castShadow = true;
        scene.add(peg);
      }
    }
    // cestelli con divisori ed etichette
    const bw = W / n;
    const baskets: THREE.Mesh[] = [];
    for (let i = 0; i < n; i++) {
      const tex = textTexture(`${LETTERS[i]}  ${points[i]}`, { w: 512, h: 256, bg: SILKS[i % SILKS.length], fg: '#fff', radius: 20, font: 'bold 110px "Segoe UI Black", Arial' });
      const b = new THREE.Mesh(new THREE.BoxGeometry(bw - 0.15, 2.2, 0.6), [mat(SILKS[i % SILKS.length]), mat(SILKS[i % SILKS.length]), mat(SILKS[i % SILKS.length]), mat(SILKS[i % SILKS.length]), new THREE.MeshStandardMaterial({ map: tex }), mat(SILKS[i % SILKS.length])]);
      b.position.set(-W / 2 + bw * (i + 0.5), 1.1, 0.15);
      scene.add(b);
      baskets.push(b);
      if (i > 0) {
        const div = new THREE.Mesh(new THREE.BoxGeometry(0.15, 3.2, 1), frame);
        div.position.set(-W / 2 + bw * i, 1.6, 0.2);
        scene.add(div);
      }
    }
    // stelline luminose attorno
    const starsGeo = new THREE.BufferGeometry();
    const sp: number[] = [];
    for (let i = 0; i < 300; i++) sp.push((Math.random() - 0.5) * 80, Math.random() * 40 - 5, -10 - Math.random() * 30);
    starsGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    scene.add(new THREE.Points(starsGeo, new THREE.PointsMaterial({ color: '#ffffff', size: 0.15 })));

    // biglia
    const marble = new THREE.Mesh(new THREE.SphereGeometry(0.42, 32, 20), new THREE.MeshStandardMaterial({ color: '#f2f6ff', roughness: 0.18, metalness: 0.35, emissive: '#3a4a80', emissiveIntensity: 0.35 }));
    marble.castShadow = true;
    scene.add(marble);

    camera.position.set(0, H / 2 + 0.6, 31);
    camera.lookAt(0, H / 2 + 0.3, 0);

    let startAt = 0;
    let lastPath = '';
    let celebrated = false;
    const DURATION = 4500;
    st.onFrame((_dt, now) => {
      const { path: p, basket: bk } = data.current;
      const sig = p ? p.join(',') : '';
      if (sig !== lastPath) {
        lastPath = sig;
        startAt = p ? now : 0;
        celebrated = false;
        baskets.forEach((b) => b.scale.set(1, 1, 1));
      }
      if (!p) {
        // biglia in attesa in alto, oscilla
        marble.position.set(Math.sin(now / 500) * 0.6, H + 0.1, 0.4);
        return;
      }
      const t = Math.min(1, (now - startAt) / DURATION);
      const f = t * (p.length - 1);
      const i = Math.min(p.length - 2, Math.floor(f));
      const k = f - i;
      const x0 = (p[i] - 0.5) * W;
      const x1 = (p[i + 1] - 0.5) * W;
      const y0 = i === 0 ? H + 0.1 : rowY(i - 1) + 0.5;
      const y1 = rowY(i) + 0.5;
      // rimbalzo tra un piolo e l'altro
      marble.position.set(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * 0.55, 0.45);
      if (t >= 1) {
        marble.position.set(x1, 1.6, 0.45);
        if (bk != null && !celebrated) {
          celebrated = true;
          st.confetti(new THREE.Vector3(-W / 2 + bw * (bk + 0.5), 3, 1), 4);
        }
        if (bk != null) baskets[bk].scale.setScalar(1 + Math.abs(Math.sin(now / 200)) * 0.08);
      }
    });

    return () => st.dispose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return <div ref={mount} className="absolute inset-0" />;
}
