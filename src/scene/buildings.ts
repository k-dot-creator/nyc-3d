import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export interface BuildingSpec {
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  baseY: number;
  color: THREE.Color;
  seed: number;
}

export interface BeaconSpec {
  x: number;
  y: number;
  z: number;
  phase: number;
}

export interface CityBuild {
  mesh: THREE.Mesh;
  details: THREE.Mesh;
  beacons: THREE.Points;
}

interface Tier {
  w: number;
  d: number;
  h: number;
  y: number;
}

// ---------------------------------------------------------------------------
// Deterministic RNG
// ---------------------------------------------------------------------------

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

function paint(geom: THREE.BufferGeometry, color: THREE.Color): void {
  const count = geom.attributes.position.count;
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    arr[i * 3] = color.r;
    arr[i * 3 + 1] = color.g;
    arr[i * 3 + 2] = color.b;
  }
  geom.setAttribute("color", new THREE.BufferAttribute(arr, 3));
}

function seedify(geom: THREE.BufferGeometry, seed: number): void {
  const count = geom.attributes.position.count;
  const arr = new Float32Array(count).fill(seed);
  geom.setAttribute("aSeed", new THREE.BufferAttribute(arr, 1));
}

/** Builds a merged, colored, seeded tower geometry for a stack of tiers. */
export function towerGeometry(
  tiers: Tier[],
  color: THREE.Color,
  seed: number,
  x: number,
  z: number,
  baseY: number
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const t of tiers) {
    const box = new THREE.BoxGeometry(t.w, t.h, t.d);
    box.translate(x, baseY + t.y + t.h / 2, z);
    paint(box, color);
    seedify(box, seed);
    parts.push(box);
  }
  const merged = mergeGeometries(parts, false);
  if (!merged) throw new Error("tower geometry merge failed");
  return merged;
}

// ---------------------------------------------------------------------------
// Window shader material
// ---------------------------------------------------------------------------

const windowGLSL = /* glsl */ `
  varying vec3 vNycPos;
  varying vec3 vNycNormal;
  varying float vNycSeed;
  uniform float uWindow;

  float nycHash(vec2 p, float s) {
    return fract(sin(dot(p, vec2(127.1, 311.7)) + s * 17.13) * 43758.5453);
  }

  // Screen-space size of one window cell. Once a cell shrinks below roughly
  // a pixel the grid can only alias, so fade the pattern out instead of
  // letting distant towers shimmer.
  float nycCellFootprint(vec2 cell) {
    vec2 fw = fwidth(cell);
    return clamp(1.0 - (max(fw.x, fw.y) - 0.16) * 1.4, 0.0, 1.0);
  }

  float nycWinMask(vec3 p, vec3 n) {
    float u = abs(n.x) > 0.5 ? p.z : p.x;
    float v = p.y;
    vec2 cell = vec2(u, v) / vec2(2.6, 3.2);

    // Derivatives have to be taken outside the branch below.
    float footprint = nycCellFootprint(cell);
    if (n.y > 0.6) return 0.0;

    vec2 f = fract(cell);
    float wx = smoothstep(0.14, 0.24, f.x) * (1.0 - smoothstep(0.70, 0.80, f.x));
    float wy = smoothstep(0.22, 0.30, f.y) * (1.0 - smoothstep(0.72, 0.80, f.y));
    return wx * wy * footprint;
  }

  vec3 nycWindowEmit(vec3 p, vec3 n, float seed) {
    float u = abs(n.x) > 0.5 ? p.z : p.x;
    float v = p.y;
    vec2 cell = vec2(u, v) / vec2(2.6, 3.2);
    vec2 f = fract(cell);
    vec2 id = floor(cell);

    // Derivatives have to be taken outside the branch below.
    float footprint = nycCellFootprint(cell);
    if (n.y > 0.6) return vec3(0.0);

    float wx = smoothstep(0.14, 0.24, f.x) * (1.0 - smoothstep(0.70, 0.80, f.x));
    float wy = smoothstep(0.22, 0.30, f.y) * (1.0 - smoothstep(0.72, 0.80, f.y));
    float mask = wx * wy;

    float face = (abs(n.x) > 0.5 ? 31.0 : 0.0) + (n.z > 0.0 ? 7.0 : 0.0);
    float h = nycHash(id + vec2(face, 0.0), seed);

    // Roughly a quarter of the windows are on, and whole floors tend to
    // share a state — empty offices give the towers their broken profile.
    float floorLit = step(0.3, nycHash(vec2(floor(v / 3.2), face), seed * 1.7));
    float lit = step(0.72, h) * floorLit;

    float warmMix = step(0.62, fract(h * 9.7));
    vec3 c = mix(vec3(1.0, 0.79, 0.52), vec3(0.78, 0.87, 1.0), warmMix);
    c *= 0.4 + 0.6 * fract(h * 27.3);
    return c * mask * lit * 1.15 * footprint;
  }
`;

export function createBuildingMaterial(
  windowLight: THREE.IUniform<number>
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.8,
    metalness: 0.22,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindow = windowLight;

    shader.vertexShader =
      "attribute float aSeed;\nvarying vec3 vNycPos;\nvarying vec3 vNycNormal;\nvarying float vNycSeed;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vNycPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vNycNormal = normal;
        vNycSeed = aSeed;`
      );

    shader.fragmentShader =
      windowGLSL +
      shader.fragmentShader
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          float nycWin = nycWinMask(vNycPos, vNycNormal);
          diffuseColor.rgb *= 1.0 - nycWin * 0.45;
          diffuseColor.rgb += nycWin * vec3(0.035, 0.05, 0.065);`
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, 0.3, nycWin);`
        )
        .replace(
          "#include <metalnessmap_fragment>",
          `#include <metalnessmap_fragment>
          metalnessFactor = mix(metalnessFactor, 0.5, nycWin);`
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          totalEmissiveRadiance += nycWindowEmit(vNycPos, vNycNormal, vNycSeed) * uWindow;`
        );
  };
  mat.customProgramCacheKey = () => "nyc-windows-v2";
  return mat;
}

// ---------------------------------------------------------------------------
// City builder
// ---------------------------------------------------------------------------

const TIER_PATTERNS: Record<number, number[]> = {
  1: [1],
  2: [0.56, 0.44],
  3: [0.42, 0.33, 0.25],
  4: [0.35, 0.28, 0.22, 0.15],
};

function planTiers(spec: BuildingSpec, rand: () => number): Tier[] {
  let levels = 1;
  if (spec.height > 130) levels = 3 + (rand() < 0.45 ? 1 : 0);
  else if (spec.height > 70) levels = 2 + (rand() < 0.3 ? 1 : 0);
  else if (spec.height > 34) levels = 1 + (rand() < 0.35 ? 1 : 0);

  const fractions = TIER_PATTERNS[levels];
  const tiers: Tier[] = [];
  let y = 0;
  let w = spec.width;
  let d = spec.depth;
  for (let i = 0; i < levels; i++) {
    const h = spec.height * fractions[i];
    tiers.push({ w, d, h, y });
    y += h;
    const shrink = 0.82 - i * 0.03;
    w *= shrink;
    d *= shrink;
  }
  return tiers;
}

export function buildBuildings(
  specs: BuildingSpec[],
  windowLight: THREE.IUniform<number>
): CityBuild {
  const mainParts: THREE.BufferGeometry[] = [];
  const detailParts: THREE.BufferGeometry[] = [];
  const beacons: BeaconSpec[] = [];

  const gray = new THREE.Color("#565b63");
  const darkMetal = new THREE.Color("#3a3f47");
  const silver = new THREE.Color("#9aa3b0");
  const wood = new THREE.Color("#5a4632");
  const woodDark = new THREE.Color("#38291a");

  for (const spec of specs) {
    const rand = mulberry32(spec.seed);
    const tiers = planTiers(spec, rand);
    const geo = towerGeometry(tiers, spec.color, spec.seed / 1000, spec.x, spec.z, spec.baseY);
    mainParts.push(geo);

    const top = tiers[tiers.length - 1];
    const roofY = spec.baseY + spec.height;

    // Rooftop AC / mechanical box
    if (top.w > 8 && rand() < 0.55) {
      const bw = 2 + rand() * Math.min(4, top.w * 0.3);
      const bh = 1 + rand() * 1.8;
      const bd = 2 + rand() * Math.min(4, top.d * 0.3);
      const box = new THREE.BoxGeometry(bw, bh, bd);
      box.translate(
        spec.x + (rand() - 0.5) * (top.w - bw - 1.5),
        roofY + bh / 2,
        spec.z + (rand() - 0.5) * (top.d - bd - 1.5)
      );
      paint(box, gray);
      detailParts.push(box);
    }

    // NYC water tower on mid-rise roofs
    if (spec.height > 22 && spec.height < 100 && top.w > 9 && rand() < 0.45) {
      const s = 0.8 + rand() * 0.5;
      const tx = spec.x + (rand() - 0.5) * (top.w - 8);
      const tz = spec.z + (rand() - 0.5) * (top.d - 8);

      const base = new THREE.CylinderGeometry(1.1 * s, 1.3 * s, 1.6 * s, 8);
      base.translate(tx, roofY + 0.8 * s, tz);
      paint(base, darkMetal);
      detailParts.push(base);

      const tank = new THREE.CylinderGeometry(2.3 * s, 2.3 * s, 4.2 * s, 10);
      tank.translate(tx, roofY + 3.7 * s, tz);
      paint(tank, wood);
      detailParts.push(tank);

      const cap = new THREE.ConeGeometry(2.6 * s, 2.0 * s, 10);
      cap.translate(tx, roofY + 6.8 * s, tz);
      paint(cap, woodDark);
      detailParts.push(cap);
    }

    // Antenna masts with beacons on tall towers
    if (spec.height > 145) {
      const mastH = 10 + rand() * 26;
      const mast = new THREE.CylinderGeometry(0.35, 0.65, mastH, 6);
      mast.translate(spec.x, roofY + mastH / 2, spec.z);
      paint(mast, darkMetal);
      detailParts.push(mast);
      beacons.push({
        x: spec.x,
        y: roofY + mastH + 0.4,
        z: spec.z,
        phase: rand(),
      });
    }

    // Occasional art-deco spire
    if (spec.height > 170 && rand() < 0.5) {
      const spireH = 16 + rand() * 24;
      const spire = new THREE.ConeGeometry(2.6, spireH, 4);
      spire.rotateY(Math.PI / 4);
      spire.translate(spec.x, roofY + 5 + spireH / 2, spec.z);
      paint(spire, silver);
      detailParts.push(spire);
    }
  }

  const mergedMain = mergeGeometries(mainParts, false);
  if (!mergedMain) throw new Error("city merge failed");
  const material = createBuildingMaterial(windowLight);
  const mesh = new THREE.Mesh(mergedMain, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;

  const mergedDetails = mergeGeometries(detailParts, false);
  let details: THREE.Mesh;
  if (mergedDetails) {
    details = new THREE.Mesh(
      mergedDetails,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.45 })
    );
  } else {
    details = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  }
  details.castShadow = false;
  details.receiveShadow = false;

  return { mesh, details, beacons: createBeaconPoints(beacons) };
}

/** Blinking red aviation beacons as GPU points. */
export function createBeaconPoints(beacons: BeaconSpec[]): THREE.Points {
  const positions = new Float32Array(beacons.length * 3);
  const phases = new Float32Array(beacons.length);
  for (let i = 0; i < beacons.length; i++) {
    positions[i * 3] = beacons[i].x;
    positions[i * 3 + 1] = beacons[i].y;
    positions[i * 3 + 2] = beacons[i].z;
    phases[i] = beacons[i].phase;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    vertexShader: /* glsl */ `
      attribute float aPhase;
      varying float vPhase;
      varying float vDistance;
      void main() {
        vPhase = aPhase;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDistance = -mv.z;
        gl_PointSize = clamp(260.0 / max(vDistance, 1.0), 1.5, 6.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying float vPhase;
      varying float vDistance;
      void main() {
        float blink = step(0.55, fract(vPhase + uTime * 0.45));
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.1, d) * blink;
        float fade = smoothstep(2200.0, 500.0, vDistance);
        gl_FragColor = vec4(1.0, 0.18, 0.12, a * fade);
      }
    `,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return points;
}
