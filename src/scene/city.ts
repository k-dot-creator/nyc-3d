import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { BuildingSpec, buildBuildings, mulberry32 } from "./buildings";
import { createLandmarks } from "./landmarks";
import { createTraffic } from "./traffic";
import { isPark, isLandmarkZone, LAYOUT } from "./layout";
import type { Water } from "./water";

export interface City {
  group: THREE.Group;
  update: (dt: number, elapsed: number, darkness: number) => void;
}

function tint(geom: THREE.BufferGeometry, color: THREE.Color): void {
  const count = geom.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = color.r;
    arr[i * 3 + 1] = color.g;
    arr[i * 3 + 2] = color.b;
  }
  geom.setAttribute("color", new THREE.BufferAttribute(arr, 3));
}

function buildingColor(z: number, rand: () => number): THREE.Color {
  const c = new THREE.Color();
  const zone = z < -140 ? 0 : z < 130 ? 1 : 2;
  const roll = rand();

  if (zone === 2) {
    // Downtown: glass and steel
    if (roll < 0.5) c.setHSL(0.57, 0.22, 0.42 + rand() * 0.14);
    else if (roll < 0.75) c.setHSL(0.6, 0.05, 0.46 + rand() * 0.1);
    else c.setHSL(0.09, 0.16, 0.5 + rand() * 0.12);
  } else if (zone === 1) {
    // Midtown: limestone, brick, some glass
    if (roll < 0.38) c.setHSL(0.09, 0.2, 0.48 + rand() * 0.14);
    else if (roll < 0.62) c.setHSL(0.035, 0.3, 0.4 + rand() * 0.1);
    else if (roll < 0.84) c.setHSL(0.58, 0.12, 0.45 + rand() * 0.12);
    else c.setHSL(0.6, 0.04, 0.45 + rand() * 0.1);
  } else {
    // Uptown: brick walkups
    if (roll < 0.45) c.setHSL(0.035, 0.32, 0.38 + rand() * 0.1);
    else if (roll < 0.72) c.setHSL(0.09, 0.18, 0.5 + rand() * 0.12);
    else c.setHSL(0.6, 0.04, 0.44 + rand() * 0.1);
  }
  return c;
}

export function createCity(opts: {
  windowLight: THREE.IUniform<number>;
  water: Water;
}): City {
  const group = new THREE.Group();
  const rand = mulberry32(20240607);
  const specs: BuildingSpec[] = [];

  // -------------------------------------------------------------------------
  // Manhattan lots
  // -------------------------------------------------------------------------
  for (const x of LAYOUT.columns) {
    for (const z of LAYOUT.rows) {
      if (isPark(x, z) || isLandmarkZone(x, z)) continue;
      if (x > 150 && Math.abs(z - 140) < 25) continue; // bridge corridor
      if (rand() < 0.15) continue; // plaza

      const distMid = Math.hypot(x - 10, z + 30);
      const distDown = Math.hypot(x - 72, z - 245);
      const density = Math.max(
        Math.exp(-distMid / 150),
        Math.exp(-distDown / 120)
      );

      const split = rand() < 0.34;
      const count = split ? 2 : 1;
      for (let k = 0; k < count; k++) {
        const width = split ? 12 + rand() * 6 : 20 + rand() * 15;
        const depth = split ? 10 + rand() * 6 : 12 + rand() * 8;
        const r = rand();
        let height = 16 + Math.pow(r, 2.2) * (30 + density * 150);
        if (rand() > 0.87) height += density * 55;
        height = Math.min(height, 205);

        specs.push({
          x: x + (split ? (k === 0 ? -9.5 : 9.5) : (rand() - 0.5) * 6),
          z: z + (rand() - 0.5) * 4,
          width,
          depth,
          height,
          baseY: 0.25,
          color: buildingColor(z, rand),
          seed: rand() * 100000,
        });
      }
    }
  }

  // -------------------------------------------------------------------------
  // Brooklyn low-rise
  // -------------------------------------------------------------------------
  for (let x = 350; x <= 700; x += 40) {
    for (let z = -330; z <= 330; z += 36) {
      if (rand() < 0.45) continue;
      const nearBridge = Math.hypot(x - 380, z - 140);
      if (nearBridge < 42) continue;

      const r = rand();
      const height = 8 + Math.pow(r, 2) * (nearBridge < 220 ? 48 : 20);
      const color = new THREE.Color();
      if (rand() < 0.6) color.setHSL(0.035, 0.3, 0.36 + rand() * 0.1);
      else color.setHSL(0.6, 0.04, 0.4 + rand() * 0.1);

      specs.push({
        x,
        z,
        width: 16 + rand() * 14,
        depth: 14 + rand() * 12,
        height,
        baseY: 0.06,
        color,
        seed: rand() * 100000,
      });
    }
  }

  // -------------------------------------------------------------------------
  // Land platforms + asphalt
  // -------------------------------------------------------------------------
  const platformMat = new THREE.MeshStandardMaterial({ color: 0x2b2e35, roughness: 1 });
  const islandPlatform = new THREE.Mesh(new THREE.BoxGeometry(360, 2.4, 620), platformMat);
  islandPlatform.position.y = -1.2;
  islandPlatform.receiveShadow = true;
  group.add(islandPlatform);

  const brooklynPlatform = new THREE.Mesh(new THREE.BoxGeometry(400, 2.2, 700), platformMat);
  brooklynPlatform.position.set(520, -1.1, 0);
  brooklynPlatform.receiveShadow = true;
  group.add(brooklynPlatform);

  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 1 });
  const islandAsphalt = new THREE.Mesh(new THREE.PlaneGeometry(360, 620), asphaltMat);
  islandAsphalt.rotation.x = -Math.PI / 2;
  islandAsphalt.position.y = 0.06;
  islandAsphalt.receiveShadow = true;
  group.add(islandAsphalt);

  const brooklynAsphalt = new THREE.Mesh(new THREE.PlaneGeometry(400, 700), asphaltMat);
  brooklynAsphalt.rotation.x = -Math.PI / 2;
  brooklynAsphalt.position.set(520, 0.06, 0);
  brooklynAsphalt.receiveShadow = true;
  group.add(brooklynAsphalt);

  // -------------------------------------------------------------------------
  // Sidewalk slabs (merged into one draw call)
  // -------------------------------------------------------------------------
  const slabParts: THREE.BufferGeometry[] = [];
  const slabBase = new THREE.Color("#5c6067");
  for (const x of LAYOUT.columns) {
    for (const z of LAYOUT.rows) {
      if (isPark(x, z)) continue;
      if (x > 150 && Math.abs(z - 140) < 25) continue;
      const slab = new THREE.BoxGeometry(34, 0.22, 22);
      slab.translate(x, 0.14, z);
      const c = slabBase.clone().offsetHSL(0, 0, (rand() - 0.5) * 0.05);
      tint(slab, c);
      slabParts.push(slab);
    }
  }
  const slabsGeo = mergeGeometries(slabParts, false);
  if (slabsGeo) {
    const slabs = new THREE.Mesh(
      slabsGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 })
    );
    slabs.receiveShadow = true;
    group.add(slabs);
  }

  // -------------------------------------------------------------------------
  // Central Park
  // -------------------------------------------------------------------------
  const park = LAYOUT.park;
  const parkW = park.x1 - park.x0;
  const parkD = park.z1 - park.z0;
  const parkCx = (park.x0 + park.x1) / 2;
  const parkCz = (park.z0 + park.z1) / 2;

  const grass = new THREE.Mesh(
    new THREE.BoxGeometry(parkW, 0.4, parkD),
    new THREE.MeshStandardMaterial({ color: 0x2f4d2c, roughness: 1 })
  );
  grass.position.set(parkCx, 0.15, parkCz);
  grass.receiveShadow = true;
  group.add(grass);

  const pathMat = new THREE.MeshStandardMaterial({ color: 0x8f8569, roughness: 1 });
  const pathA = new THREE.Mesh(new THREE.BoxGeometry(parkW, 0.05, 3.5), pathMat);
  pathA.position.set(parkCx, 0.37, parkCz);
  group.add(pathA);
  const pathB = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.05, parkD), pathMat);
  pathB.position.set(parkCx - 12, 0.37, parkCz);
  group.add(pathB);

  const pondX = parkCx + 18;
  const pondZ = parkCz + 8;
  const pond = opts.water.makePond(24, pondX, 0.6, pondZ);
  group.add(pond);
  const rim = new THREE.Mesh(
    new THREE.RingGeometry(24, 26.5, 48),
    new THREE.MeshStandardMaterial({ color: 0x4a4d52, roughness: 1 })
  );
  rim.rotation.x = -Math.PI / 2;
  rim.position.set(pondX, 0.4, pondZ);
  group.add(rim);

  // Trees around the park (instanced)
  const treeCount = 130;
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 2.4, 6);
  trunkGeo.translate(0, 1.2, 0);
  const leafGeo = new THREE.IcosahedronGeometry(1.75, 1);
  leafGeo.translate(0, 3.2, 0);

  const trunkMesh = new THREE.InstancedMesh(
    trunkGeo,
    new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 1 }),
    treeCount
  );
  const leafMesh = new THREE.InstancedMesh(
    leafGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }),
    treeCount
  );
  trunkMesh.castShadow = true;
  leafMesh.castShadow = true;

  const dummy = new THREE.Object3D();
  const leafColor = new THREE.Color();
  let placed = 0;
  let guard = 0;
  while (placed < treeCount && guard < treeCount * 30) {
    guard++;
    const tx = park.x0 + 4 + rand() * (parkW - 8);
    const tz = park.z0 + 4 + rand() * (parkD - 8);
    if (Math.hypot(tx - pondX, tz - pondZ) < 30) continue;
    const s = 0.75 + rand() * 0.7;
    dummy.position.set(tx, 0.35, tz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunkMesh.setMatrixAt(placed, dummy.matrix);
    leafMesh.setMatrixAt(placed, dummy.matrix);
    leafColor.setHSL(0.28, 0.35, 0.24 + rand() * 0.12);
    leafMesh.setColorAt(placed, leafColor);
    placed++;
  }
  trunkMesh.count = placed;
  leafMesh.count = placed;
  leafMesh.instanceMatrix.needsUpdate = true;
  if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
  group.add(trunkMesh, leafMesh);

  // -------------------------------------------------------------------------
  // Procedural buildings (merged)
  // -------------------------------------------------------------------------
  const cityBuild = buildBuildings(specs, opts.windowLight);
  group.add(cityBuild.mesh, cityBuild.details, cityBuild.beacons);

  // -------------------------------------------------------------------------
  // Landmarks + traffic
  // -------------------------------------------------------------------------
  const landmarks = createLandmarks(opts.windowLight);
  group.add(landmarks.group, landmarks.beacons);

  const traffic = createTraffic();
  group.add(traffic.group);

  // -------------------------------------------------------------------------
  const beaconMats = [cityBuild.beacons, landmarks.beacons].map(
    (p) => p.material as THREE.ShaderMaterial
  );

  const update = (dt: number, elapsed: number, darkness: number): void => {
    traffic.update(dt, darkness);
    for (const m of beaconMats) m.uniforms.uTime.value = elapsed;
  };

  return { group, update };
}
