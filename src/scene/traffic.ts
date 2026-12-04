import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { LAYOUT } from "./layout";
import { mulberry32 } from "./buildings";

interface Car {
  axis: "x" | "z";
  lane: number;
  offset: number;
  speed: number;
  quaternion: THREE.Quaternion;
}

export interface Traffic {
  group: THREE.Group;
  update: (dt: number, darkness: number) => void;
}

export function createTraffic(): Traffic {
  const group = new THREE.Group();
  const rand = mulberry32(4242);

  // -------------------------------------------------------------------------
  // Cars
  // -------------------------------------------------------------------------
  const body = new THREE.BoxGeometry(1.8, 0.85, 4.0);
  body.translate(0, 0.62, 0);
  const cabin = new THREE.BoxGeometry(1.55, 0.55, 2.0);
  cabin.translate(0, 1.3, -0.15);
  const carGeo = mergeGeometries([body, cabin], false);
  if (!carGeo) throw new Error("car geometry merge failed");

  const carMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.4,
    roughness: 0.4,
    emissive: new THREE.Color(0xffcf8a),
    emissiveIntensity: 0,
  });

  const cars: Car[] = [];
  const pushLane = (axis: "x" | "z", lane: number, count: number): void => {
    const span = axis === "z" ? 600 : 340;
    for (let i = 0; i < count; i++) {
      cars.push({
        axis,
        lane,
        offset: rand() * span,
        speed: 5 + rand() * 9,
        quaternion:
          axis === "z"
            ? new THREE.Quaternion()
            : new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)),
      });
    }
  };

  // Avenues: skip ±22 which would cut through Central Park
  for (const x of LAYOUT.avenues) {
    if (Math.abs(x) < 30) continue;
    pushLane("z", x, 6);
  }
  // Streets: skip those crossing the park
  for (const z of LAYOUT.streets) {
    if (z >= LAYOUT.park.z0 && z <= LAYOUT.park.z1) continue;
    pushLane("x", z, 5);
  }

  const carMesh = new THREE.InstancedMesh(carGeo, carMat, cars.length);
  carMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  carMesh.castShadow = false;
  carMesh.frustumCulled = false;

  const palette = [
    new THREE.Color("#e8b31a"),
    new THREE.Color("#e8b31a"),
    new THREE.Color("#e8b31a"),
    new THREE.Color("#1a1c20"),
    new THREE.Color("#d9dde2"),
    new THREE.Color("#7d1f1f"),
    new THREE.Color("#1f3a6e"),
    new THREE.Color("#3d3d42"),
  ];
  for (let i = 0; i < cars.length; i++) {
    carMesh.setColorAt(i, palette[Math.floor(rand() * palette.length)]);
  }
  group.add(carMesh);

  const dummy = new THREE.Object3D();

  const updateCars = (t: number): void => {
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      const span = car.axis === "z" ? 600 : 340;
      const s = ((car.offset + t * car.speed) % span) - span / 2;
      if (car.axis === "z") {
        dummy.position.set(car.lane, 0.05, s);
      } else {
        dummy.position.set(s, 0.05, car.lane);
      }
      dummy.quaternion.copy(car.quaternion);
      // Scale is shared with the other instanced meshes below, so it has
      // to be reset for every car.
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      carMesh.setMatrixAt(i, dummy.matrix);
    }
    carMesh.instanceMatrix.needsUpdate = true;
  };

  // -------------------------------------------------------------------------
  // Street lamps
  // -------------------------------------------------------------------------
  const lamps: Array<{ x: number; z: number; rotY: number }> = [];
  for (let ai = 0; ai < LAYOUT.avenues.length; ai++) {
    const x = LAYOUT.avenues[ai];
    if (Math.abs(x) < 30) continue;
    for (let si = 0; si < LAYOUT.streets.length; si += 2) {
      const z = LAYOUT.streets[si];
      const onWest = (si + ai) % 2 === 0;
      lamps.push({ x: x + (onWest ? -9 : 9), z, rotY: onWest ? 0 : Math.PI });
    }
  }

  const poleGeo = (() => {
    const pole = new THREE.CylinderGeometry(0.14, 0.2, 7.5, 6);
    pole.translate(0, 3.75, 0);
    const arm = new THREE.BoxGeometry(2.6, 0.14, 0.14);
    arm.translate(1.25, 7.35, 0);
    const merged = mergeGeometries([pole, arm], false);
    if (!merged) throw new Error("lamp geometry merge failed");
    return merged;
  })();

  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x23262c,
    metalness: 0.65,
    roughness: 0.5,
  });
  const poleMesh = new THREE.InstancedMesh(poleGeo, poleMat, lamps.length);
  poleMesh.frustumCulled = false;

  const headGeo = new THREE.SphereGeometry(0.34, 8, 6);
  const headMat = new THREE.MeshStandardMaterial({
    color: 0x1a1c1f,
    emissive: new THREE.Color(0xffbf72),
    emissiveIntensity: 0,
  });
  const headMesh = new THREE.InstancedMesh(headGeo, headMat, lamps.length);
  headMesh.frustumCulled = false;

  for (let i = 0; i < lamps.length; i++) {
    const lamp = lamps[i];
    dummy.position.set(lamp.x, 0, lamp.z);
    dummy.rotation.set(0, lamp.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleMesh.setMatrixAt(i, dummy.matrix);

    dummy.position.set(
      lamp.x + Math.cos(lamp.rotY) * 2.5,
      7.25,
      lamp.z - Math.sin(lamp.rotY) * 2.5
    );
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    headMesh.setMatrixAt(i, dummy.matrix);
  }
  group.add(poleMesh, headMesh);

  // -------------------------------------------------------------------------
  // Pools of lamplight on the road. Without them the streets are a black
  // void at night and the city looks like it is floating.
  // -------------------------------------------------------------------------
  const poolTex = makeRadialTexture();
  const poolMat = new THREE.MeshBasicMaterial({
    map: poolTex,
    color: new THREE.Color(0xffb968),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const poolGeo = new THREE.PlaneGeometry(1, 1);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMesh = new THREE.InstancedMesh(poolGeo, poolMat, lamps.length);
  poolMesh.frustumCulled = false;
  poolMesh.renderOrder = 2;

  const poolDummy = new THREE.Object3D();
  for (let i = 0; i < lamps.length; i++) {
    const lamp = lamps[i];
    poolDummy.position.set(
      lamp.x + Math.cos(lamp.rotY) * 2.5,
      0.12,
      lamp.z - Math.sin(lamp.rotY) * 2.5
    );
    poolDummy.rotation.set(0, 0, 0);
    poolDummy.scale.set(26, 1, 26);
    poolDummy.updateMatrix();
    poolMesh.setMatrixAt(i, poolDummy.matrix);
  }
  group.add(poolMesh);

  // -------------------------------------------------------------------------
  let elapsed = 0;

  const update = (dt: number, darkness: number): void => {
    elapsed += dt;
    updateCars(elapsed);
    carMat.emissiveIntensity = darkness * 0.22;
    headMat.emissiveIntensity = darkness * 2.4;
    poolMat.opacity = darkness * 0.7;
  };

  return { group, update };
}

/** Soft radial falloff used for the pools of lamplight. */
function makeRadialTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,0.85)");
  g.addColorStop(0.35, "rgba(255,255,255,0.32)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
