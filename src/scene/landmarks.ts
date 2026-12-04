import * as THREE from "three";
import {
  BeaconSpec,
  createBeaconPoints,
  createBuildingMaterial,
  towerGeometry,
} from "./buildings";

interface TierSpec {
  w: number;
  d: number;
  h: number;
  y: number;
}

export interface Landmarks {
  group: THREE.Group;
  beacons: THREE.Points;
}

/** A cylinder stretched between two points — used for limbs and cables. */
function limb(
  a: THREE.Vector3,
  b: THREE.Vector3,
  rBottom: number,
  rTop: number,
  material: THREE.Material
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(rTop, rBottom, len, 8),
    material
  );
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.normalize()
  );
  mesh.castShadow = true;
  return mesh;
}

export function createLandmarks(windowLight: THREE.IUniform<number>): Landmarks {
  const group = new THREE.Group();
  const beacons: BeaconSpec[] = [];
  const windowMat = createBuildingMaterial(windowLight);

  const stone = new THREE.MeshStandardMaterial({ color: 0x8a8478, roughness: 0.9 });

  // =========================================================================
  // Empire State Building — (10, -30)
  // =========================================================================
  {
    const tiers: TierSpec[] = [
      { w: 70, d: 56, h: 46, y: 0 },
      { w: 52, d: 44, h: 70, y: 46 },
      { w: 38, d: 34, h: 40, y: 116 },
      { w: 24, d: 24, h: 24, y: 156 },
      { w: 15, d: 15, h: 16, y: 180 },
    ];
    const geo = towerGeometry(tiers, new THREE.Color("#b8b09a"), 0.311, 10, -30, 0.25);
    const mesh = new THREE.Mesh(geo, windowMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    // Crown mast + antenna
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 3.4, 42, 8),
      new THREE.MeshStandardMaterial({ color: 0x9aa3b0, metalness: 0.85, roughness: 0.35 })
    );
    mast.position.set(10, 196 + 21, -30);
    group.add(mast);

    const antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.9, 46, 6),
      new THREE.MeshStandardMaterial({ color: 0x3a3f47, metalness: 0.7, roughness: 0.4 })
    );
    antenna.position.set(10, 196 + 42 + 23, -30);
    group.add(antenna);

    beacons.push({ x: 10, y: 196 + 42 + 46 + 0.5, z: -30, phase: 0.0 });
    beacons.push({ x: 10, y: 196 + 2, z: -30, phase: 0.4 });
  }

  // =========================================================================
  // Chrysler Building — (88, -130)
  // =========================================================================
  {
    const tiers: TierSpec[] = [
      { w: 54, d: 48, h: 40, y: 0 },
      { w: 40, d: 38, h: 70, y: 40 },
      { w: 28, d: 30, h: 40, y: 110 },
      { w: 20, d: 22, h: 16, y: 150 },
    ];
    const geo = towerGeometry(tiers, new THREE.Color("#a9a49b"), 0.517, 88, -130, 0.25);
    const mesh = new THREE.Mesh(geo, windowMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    const crownMat = new THREE.MeshStandardMaterial({
      color: 0xd8dde6,
      metalness: 0.95,
      roughness: 0.24,
      // Floodlit at night: a soft silver glow, not a blue neon cone.
      emissive: new THREE.Color(0x7d879b),
      emissiveIntensity: 0.35,
    });

    // Sunburst crown: stacked shrinking cones
    let coneY = 166;
    for (let i = 0; i < 6; i++) {
      const r = 16 - i * 2.4;
      const h = 7;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), crownMat);
      cone.position.set(88, coneY + h / 2, -130);
      cone.rotation.y = i * 0.35;
      cone.castShadow = true;
      group.add(cone);
      coneY += h * 0.82;
    }
    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.2, 34, 5), crownMat);
    spire.position.set(88, coneY + 17, -130);
    group.add(spire);

    beacons.push({ x: 88, y: coneY + 34 + 0.5, z: -130, phase: 0.7 });
  }

  // =========================================================================
  // One World Trade Center — (72, 245)
  // =========================================================================
  {
    const H = 268;
    const W = 40;
    const tapered = new THREE.BoxGeometry(W, H, W);
    const pos = tapered.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) > H * 0.49) {
        pos.setX(i, pos.getX(i) * 0.64);
        pos.setZ(i, pos.getZ(i) * 0.64);
      }
    }
    pos.needsUpdate = true;
    tapered.rotateY(Math.PI / 4);
    tapered.translate(72, 0.25 + H / 2, 245);

    const colorCount = tapered.attributes.position.count;
    const colors = new Float32Array(colorCount * 3);
    const glass = new THREE.Color("#9fc3dd");
    for (let i = 0; i < colorCount; i++) {
      colors[i * 3] = glass.r;
      colors[i * 3 + 1] = glass.g;
      colors[i * 3 + 2] = glass.b;
    }
    tapered.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const seeds = new Float32Array(colorCount).fill(0.913);
    tapered.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));

    const tower = new THREE.Mesh(tapered, windowMat);
    tower.castShadow = true;
    tower.receiveShadow = true;
    group.add(tower);

    const parapet = new THREE.Mesh(
      new THREE.BoxGeometry(30, 3, 30),
      new THREE.MeshStandardMaterial({ color: 0xb8c6d4, metalness: 0.7, roughness: 0.3 })
    );
    parapet.position.set(72, 0.25 + H + 1.5, 245);
    group.add(parapet);

    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 1.6, 62, 8),
      new THREE.MeshStandardMaterial({ color: 0xc8d2de, metalness: 0.9, roughness: 0.25 })
    );
    spire.position.set(72, 0.25 + H + 3 + 31, 245);
    group.add(spire);

    beacons.push({ x: 72, y: 0.25 + H + 3 + 62 + 0.5, z: 245, phase: 0.2 });
  }

  // =========================================================================
  // Statue of Liberty — (-120, 470)
  // =========================================================================
  {
    const statue = new THREE.Group();
    statue.position.set(-120, 0, 470);

    const island = new THREE.Mesh(
      new THREE.CylinderGeometry(16, 19, 3.2, 28),
      new THREE.MeshStandardMaterial({ color: 0x3c4550, roughness: 1 })
    );
    island.position.y = -0.8;
    island.receiveShadow = true;
    statue.add(island);

    // Star Island fort: a low stone apron under the pedestal
    const fort = new THREE.Mesh(
      new THREE.CylinderGeometry(11, 12.5, 2.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x6d675c, roughness: 0.95 })
    );
    fort.position.y = 1.1;
    fort.castShadow = true;
    fort.receiveShadow = true;
    statue.add(fort);

    // Pedestal: stepped stone block
    const pedestalBase = new THREE.Mesh(new THREE.BoxGeometry(12, 1.6, 12), stone);
    pedestalBase.position.y = 2.9;
    pedestalBase.castShadow = true;
    statue.add(pedestalBase);

    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(8.6, 8.6, 8.6), stone);
    pedestal.position.y = 8;
    pedestal.castShadow = true;
    statue.add(pedestal);

    const copper = new THREE.MeshStandardMaterial({
      color: 0x6fae9a,
      roughness: 0.55,
      metalness: 0.2,
    });

    // --- Body ---------------------------------------------------------------
    const V = (x: number, y: number, z: number): THREE.Vector3 =>
      new THREE.Vector3(x, y, z);

    // Robe, widening toward the hem
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 3.1, 12, 14), copper);
    robe.position.y = 17.5;
    robe.castShadow = true;
    statue.add(robe);

    // Vertical folds in the robe. The skirt tapers from 3.1 at the hem to
    // 1.75 at the waist, so each fold follows that slope and pokes out of
    // the surface rather than sitting flat on it.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const foot = new THREE.Vector3(Math.cos(a) * 3.22, 11.7, Math.sin(a) * 3.22);
      const tip = new THREE.Vector3(Math.cos(a) * 1.9, 23.4, Math.sin(a) * 1.9);
      statue.add(limb(foot, tip, 0.3, 0.12, copper));
    }

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.7, 5.4, 12), copper);
    torso.position.y = 26.2;
    torso.castShadow = true;
    statue.add(torso);

    const shoulders = new THREE.Mesh(new THREE.SphereGeometry(1.3, 14, 10), copper);
    shoulders.position.y = 28.7;
    shoulders.scale.set(1.15, 0.72, 0.85);
    shoulders.castShadow = true;
    statue.add(shoulders);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.62, 1, 10), copper);
    neck.position.y = 29.7;
    statue.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), copper);
    head.position.y = 30.9;
    head.scale.set(0.92, 1.08, 0.95);
    head.castShadow = true;
    statue.add(head);

    // Seven-ray crown
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.15, 1.9, 4), copper);
      spike.position.set(Math.cos(a) * 0.92, 31.9, Math.sin(a) * 0.92);
      spike.rotation.set(Math.sin(a) * 0.28, 0, -Math.cos(a) * 0.28);
      statue.add(spike);
    }

    // --- Torch arm (her right, on +x) ---------------------------------------
    const shoulderR = V(1.15, 28.4, 0.1);
    const elbowR = V(2.55, 29.1, 0.05);
    const handR = V(3.85, 30.5, 0);
    statue.add(limb(shoulderR, elbowR, 0.46, 0.4, copper));
    statue.add(limb(elbowR, handR, 0.4, 0.32, copper));

    // Torch: a stem, a cup and a flame that the hand actually holds
    const torchStem = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.9, 8), copper);
    torchStem.position.set(3.95, 30.9, 0);
    statue.add(torchStem);

    const torchCup = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.28, 0.75, 10), copper);
    torchCup.position.set(3.98, 31.7, 0);
    statue.add(torchCup);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.62, 2.6, 10),
      new THREE.MeshStandardMaterial({
        color: 0xffd27a,
        emissive: new THREE.Color(0xff9a33),
        emissiveIntensity: 2.2,
        roughness: 0.6,
      })
    );
    flame.position.set(3.98, 33.1, 0);
    statue.add(flame);

    const flameGlow = new THREE.PointLight(0xff9a33, 14, 60, 2);
    flameGlow.position.set(3.98, 33.1, 0);
    statue.add(flameGlow);

    // --- Tablet arm (her left, on -x) ---------------------------------------
    const shoulderL = V(-1.15, 28.4, 0.1);
    const elbowL = V(-1.95, 26.3, 0.3);
    const handL = V(-1.75, 24.4, 0.85);
    statue.add(limb(shoulderL, elbowL, 0.46, 0.4, copper));
    statue.add(limb(elbowL, handL, 0.4, 0.32, copper));

    const tablet = new THREE.Mesh(new THREE.BoxGeometry(2.3, 3.3, 0.32), copper);
    tablet.position.set(-1.62, 24.7, 1.15);
    tablet.rotation.set(0.12, -0.22, 0.08);
    tablet.castShadow = true;
    statue.add(tablet);

    group.add(statue);
  }

  // =========================================================================
  // Brooklyn Bridge — spans x 178 → 332 at z = 140
  // =========================================================================
  {
    const bridge = new THREE.Group();
    const zc = 140;
    const deckY = 13;
    const x1 = 205;
    const x2 = 305;

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(170, 1.4, 13),
      new THREE.MeshStandardMaterial({ color: 0x22252b, roughness: 0.95 })
    );
    deck.position.set(255, deckY, zc);
    deck.receiveShadow = true;
    bridge.add(deck);

    // Stone towers with twin pinnacles
    for (const tx of [x1, x2]) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(8, 46, 16), stone);
      tower.position.set(tx, deckY + 23, zc);
      tower.castShadow = true;
      bridge.add(tower);

      for (const dz of [-5.5, 5.5]) {
        const pinnacle = new THREE.Mesh(new THREE.BoxGeometry(2.6, 7, 2.6), stone);
        pinnacle.position.set(tx, deckY + 46 + 3.5, zc + dz);
        bridge.add(pinnacle);
      }
      beacons.push({ x: tx, y: deckY + 46 + 7.5, z: zc, phase: Math.random() });
    }

    // Main cables (two planes) + suspenders
    const cableMat = new THREE.LineBasicMaterial({ color: 0xb0a890 });
    const cableY = (x: number): number => {
      if (x < x1) {
        const t = (x - 178) / (x1 - 178);
        return THREE.MathUtils.lerp(deckY + 2, deckY + 46, t);
      }
      if (x > x2) {
        const t = (x - x2) / (332 - x2);
        return THREE.MathUtils.lerp(deckY + 46, deckY + 2, t);
      }
      const t = (x - x1) / (x2 - x1);
      return deckY + 46 - 22 * 4 * t * (1 - t);
    };

    for (const dz of [-6, 6]) {
      const pts: THREE.Vector3[] = [];
      for (let x = 178; x <= 332; x += 2) {
        pts.push(new THREE.Vector3(x, cableY(x), zc + dz));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeo = new THREE.TubeGeometry(curve, 120, 0.35, 5, false);
      bridge.add(new THREE.Mesh(tubeGeo, cableMat));

      // Suspenders in the main span
      const susPositions: number[] = [];
      for (let x = x1 + 4; x < x2; x += 5) {
        susPositions.push(x, cableY(x), zc + dz, x, deckY + 0.7, zc + dz);
      }
      const susGeo = new THREE.BufferGeometry();
      susGeo.setAttribute(
        "position",
        new THREE.BufferAttribute(new Float32Array(susPositions), 3)
      );
      bridge.add(new THREE.LineSegments(susGeo, cableMat));
    }

    // Anchor blocks
    for (const ax of [174, 336]) {
      const anchor = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 18), stone);
      anchor.position.set(ax, deckY - 3, zc);
      bridge.add(anchor);
    }

    group.add(bridge);
  }

  return { group, beacons: createBeaconPoints(beacons) };
}
