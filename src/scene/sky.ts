import * as THREE from "three";
import type { DayNightCycle } from "./cycle";

const skyVert = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const skyFrag = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uGround;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uMoonDir;
  uniform float uSunVisibility;
  uniform float uMoonVisibility;
  uniform float uDusk;
  varying vec3 vDir;

  float hash(vec3 p) {
    return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  }

  void main() {
    vec3 dir = normalize(vDir);
    float h = dir.y;

    float up = smoothstep(0.0, 0.55, h);
    vec3 col = mix(uHorizon, uTop, up);

    float below = smoothstep(0.02, -0.22, h);
    col = mix(col, uGround, below);

    // Warm band hugging the horizon. It is strongest on the sun's side of
    // the sky and only slightly warm everywhere else, the way a real
    // twilight gradient behaves.
    vec3 sunFlat = normalize(vec3(uSunDir.x, 0.0, uSunDir.z) + 1e-5);
    vec3 dirFlat = normalize(vec3(dir.x, 0.0, dir.z) + 1e-5);
    float toward = clamp(dot(dirFlat, sunFlat), 0.0, 1.0);
    float band = pow(clamp(1.0 - abs(h), 0.0, 1.0), 6.0);
    col += uSunColor * band * uDusk * (0.10 + 0.5 * pow(toward, 2.0));

    // Sun disc + tight glow + broad scattering halo
    float sd = clamp(dot(dir, uSunDir), 0.0, 1.0);
    float disc = smoothstep(0.99935, 0.99975, sd);
    float glow = pow(sd, 220.0);
    float halo = pow(sd, 30.0);
    col += uSunColor
         * (disc * 18.0 + glow * 2.2 + halo * (0.1 + 0.55 * uDusk))
         * uSunVisibility;

    // Moon disc (crisp, cool)
    float md = clamp(dot(dir, uMoonDir), 0.0, 1.0);
    float moonDisc = smoothstep(0.99965, 0.99988, md);
    col += vec3(0.78, 0.85, 1.0) * moonDisc * 2.4 * uMoonVisibility;

    // Dither to hide gradient banding
    col += (hash(dir * 900.0) - 0.5) * 0.004;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export interface SkyColors {
  top: THREE.Color;
  horizon: THREE.Color;
  ground: THREE.Color;
}

export class SkySystem {
  readonly group = new THREE.Group();
  readonly colors: SkyColors = {
    top: new THREE.Color("#3e7fd4"),
    horizon: new THREE.Color("#bfe0ff"),
    ground: new THREE.Color("#20242c"),
  };

  private dome: THREE.Mesh;
  private domeUniforms: Record<string, THREE.IUniform>;
  private stars: THREE.Points;
  private starUniforms: Record<string, THREE.IUniform>;
  private clouds: THREE.Sprite[] = [];
  private cloudMaterial: THREE.SpriteMaterial;
  private cloudSpeed: number[] = [];
  private elapsed = 0;

  constructor() {
    // --- Sky dome -----------------------------------------------------------
    this.domeUniforms = {
      uTop: { value: this.colors.top.clone() },
      uHorizon: { value: this.colors.horizon.clone() },
      uGround: { value: this.colors.ground.clone() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color("#fff2dd") },
      uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
      uSunVisibility: { value: 1 },
      uMoonVisibility: { value: 0 },
      uDusk: { value: 0 },
    };
    const domeMat = new THREE.ShaderMaterial({
      uniforms: this.domeUniforms,
      vertexShader: skyVert,
      fragmentShader: skyFrag,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(4200, 48, 24), domeMat);
    this.dome.frustumCulled = false;
    this.group.add(this.dome);

    // --- Stars --------------------------------------------------------------
    const starCount = 1800;
    const positions = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const phases = new Float32Array(starCount);
    for (let i = 0; i < starCount; i++) {
      // Uniform-ish direction, keep above horizon
      const theta = Math.random() * Math.PI * 2;
      const y = 0.06 + Math.random() * 0.94;
      const r = Math.sqrt(1 - y * y);
      const R = 3900;
      positions[i * 3 + 0] = Math.cos(theta) * r * R;
      positions[i * 3 + 1] = y * R;
      positions[i * 3 + 2] = Math.sin(theta) * r * R;
      sizes[i] = 0.9 + Math.random() * 2.2;
      phases[i] = Math.random() * Math.PI * 2;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    starGeo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    this.starUniforms = {
      uTime: { value: 0 },
      uNight: { value: 0 },
    };
    const starMat = new THREE.ShaderMaterial({
      uniforms: this.starUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aPhase;
        varying float vPhase;
        uniform float uTime;
        void main() {
          vPhase = aPhase;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * (1.6 + 0.4 * sin(uTime * 1.7 + aPhase));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vPhase;
        uniform float uNight;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          float a = smoothstep(0.5, 0.08, d);
          float twinkle = 0.75 + 0.25 * sin(vPhase * 7.0);
          gl_FragColor = vec4(vec3(0.82, 0.88, 1.0), a * uNight * 0.9 * twinkle);
        }
      `,
    });
    this.stars = new THREE.Points(starGeo, starMat);
    this.stars.frustumCulled = false;
    this.group.add(this.stars);

    // --- Clouds -------------------------------------------------------------
    const cloudTex = makeCloudTexture();
    this.cloudMaterial = new THREE.SpriteMaterial({
      map: cloudTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.4,
      fog: false,
      color: new THREE.Color("#ffffff"),
    });
    for (let i = 0; i < 14; i++) {
      const sprite = new THREE.Sprite(this.cloudMaterial);
      const angle = Math.random() * Math.PI * 2;
      const radius = 500 + Math.random() * 1400;
      sprite.position.set(
        Math.cos(angle) * radius,
        380 + Math.random() * 340,
        Math.sin(angle) * radius
      );
      const w = 320 + Math.random() * 500;
      sprite.scale.set(w, w * 0.38, 1);
      this.cloudSpeed.push(2.5 + Math.random() * 5);
      this.clouds.push(sprite);
      this.group.add(sprite);
    }
  }

  /** Push cycle-derived colors/positions into uniforms. */
  update(cycle: DayNightCycle, dt: number): void {
    const day = cycle.dayFactor;
    const dark = cycle.darkness;
    const dusk = cycle.duskFactor;

    const topDay = new THREE.Color("#3e7fd4");
    const topDusk = new THREE.Color("#2a2050");
    const topNight = new THREE.Color("#030509");
    const horDay = new THREE.Color("#bfdcff");
    const horDusk = new THREE.Color("#ff7d3f");
    const horNight = new THREE.Color("#0b1327");
    const gndDay = new THREE.Color("#5a6472");
    const gndNight = new THREE.Color("#04060a");

    this.colors.top.copy(topNight).lerp(topDay, day).lerp(topDusk, dusk * 0.8);
    this.colors.horizon.copy(horNight).lerp(horDay, day).lerp(horDusk, dusk * 0.82);
    this.colors.ground.copy(gndNight).lerp(gndDay, day * 0.6);

    this.domeUniforms.uTop.value.copy(this.colors.top);
    this.domeUniforms.uHorizon.value.copy(this.colors.horizon);
    this.domeUniforms.uGround.value.copy(this.colors.ground);
    this.domeUniforms.uSunDir.value.copy(cycle.sunDirection);
    this.domeUniforms.uMoonDir.value.copy(cycle.moonDirection);
    this.domeUniforms.uSunColor.value
      .set("#fff3de")
      .lerp(new THREE.Color("#ff8a45"), Math.min(1, dusk * 1.1));
    this.domeUniforms.uSunVisibility.value = cycle.sunVisibility;
    this.domeUniforms.uMoonVisibility.value =
      dark * Math.min(1, Math.max(0, (cycle.moonElevation - 0.02) / 0.16));
    this.domeUniforms.uDusk.value = dusk;

    // Stars: fade with night, slow rotation
    this.starUniforms.uNight.value = dark;
    this.starUniforms.uTime.value = this.elapsed;
    this.stars.rotation.y = this.elapsed * 0.004;

    // Clouds: tint from sky, drift eastward, fade at night
    const cloudDay = new THREE.Color("#ffffff");
    const cloudDusk = new THREE.Color("#ffcfae");
    const cloudNight = new THREE.Color("#12182a");
    this.cloudMaterial.color.copy(cloudNight).lerp(cloudDay, day).lerp(cloudDusk, dusk * 0.85);
    this.cloudMaterial.opacity = 0.12 + day * 0.33 + dusk * 0.08;

    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.position.x += this.cloudSpeed[i] * dt;
      if (c.position.x > 2400) c.position.x = -2400;
    }
    this.elapsed += dt;
  }
}

/** Soft blobby cloud sprite generated once into a canvas texture. */
function makeCloudTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  ctx.clearRect(0, 0, 256, 128);
  for (let i = 0; i < 30; i++) {
    const x = 34 + Math.random() * 188;
    const y = 40 + Math.random() * 52;
    const r = 10 + Math.random() * 30;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(255,255,255,0.55)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
