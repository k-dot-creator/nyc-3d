import * as THREE from "three";

const waterVert = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldPos;
  void main() {
    vec3 p = position;
    float w =
      sin(p.x * 0.035 + uTime * 0.9) * 0.30 +
      sin(p.z * 0.048 - uTime * 1.15) * 0.24 +
      sin((p.x + p.z) * 0.017 + uTime * 0.55) * 0.35;
    p.y += w;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const waterFrag = /* glsl */ `
  uniform float uTime;
  uniform float uDay;
  uniform float uDusk;
  uniform vec3 uHorizon;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunIntensity;
  varying vec3 vWorldPos;

  void main() {
    vec3 viewDir = normalize(cameraPosition - vWorldPos);

    float dx = cos(vWorldPos.x * 0.035 + uTime * 0.9) * 0.035 * 0.30
             + cos((vWorldPos.x + vWorldPos.z) * 0.017 + uTime * 0.55) * 0.017 * 0.35;
    float dz = cos(vWorldPos.z * 0.048 - uTime * 1.15) * 0.048 * 0.24
             + cos((vWorldPos.x + vWorldPos.z) * 0.017 + uTime * 0.55) * 0.017 * 0.35;
    vec3 n = normalize(vec3(-dx * 3.0, 1.0, -dz * 3.0));

    vec3 deepDay = vec3(0.045, 0.105, 0.155);
    vec3 deepNight = vec3(0.005, 0.011, 0.024);
    vec3 deep = mix(deepNight, deepDay, uDay + uDusk * 0.2);

    float fres = pow(1.0 - clamp(dot(viewDir, n), 0.0, 1.0), 4.0);
    vec3 col = mix(deep, uHorizon * 0.72, fres * 0.52);

    // Wind-ripple sheen breaks up the mirror at grazing angles
    float sheen = 0.5 + 0.5 * sin(vWorldPos.x * 0.6 + vWorldPos.z * 0.42 + uTime * 1.4);
    col += uHorizon * sheen * 0.022 * (0.4 + fres);

    // Sun glitter
    vec3 r = reflect(-uSunDir, n);
    float spec = pow(max(dot(r, viewDir), 0.0), 220.0);
    col += uSunColor * spec * uSunIntensity * 3.2;

    // Fine sparkle
    float glint = sin(vWorldPos.x * 13.0 + uTime * 2.1) * sin(vWorldPos.z * 11.0 - uTime * 1.7);
    col += uHorizon * pow(max(glint, 0.0), 18.0) * 0.12 * uDay;

    // Distance fade into the horizon
    float dist = distance(vWorldPos, cameraPosition);
    float fogF = smoothstep(900.0, 2600.0, dist);
    col = mix(col, uHorizon, fogF);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export interface WaterUniforms {
  [key: string]: THREE.IUniform;
  uTime: THREE.IUniform<number>;
  uDay: THREE.IUniform<number>;
  uDusk: THREE.IUniform<number>;
  uHorizon: THREE.IUniform<THREE.Color>;
  uSunDir: THREE.IUniform<THREE.Vector3>;
  uSunColor: THREE.IUniform<THREE.Color>;
  uSunIntensity: THREE.IUniform<number>;
}

export class Water {
  readonly material: THREE.ShaderMaterial;
  readonly mesh: THREE.Mesh;
  readonly uniforms: WaterUniforms;

  constructor() {
    this.uniforms = {
      uTime: { value: 0 },
      uDay: { value: 1 },
      uDusk: { value: 0 },
      uHorizon: { value: new THREE.Color("#bfdcff") },
      uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3) },
      uSunColor: { value: new THREE.Color("#fff2dd") },
      uSunIntensity: { value: 2.0 },
    };
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: waterVert,
      fragmentShader: waterFrag,
      fog: false,
    });

    const geo = new THREE.PlaneGeometry(5200, 5200, 180, 180);
    geo.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.position.y = -0.55;
    this.mesh.receiveShadow = false;
    this.mesh.frustumCulled = false;
  }

  /** Pond geometry that shares this material (same shader, own transform). */
  makePond(radius: number, x: number, y: number, z: number): THREE.Mesh {
    const geo = new THREE.CircleGeometry(radius, 48);
    geo.rotateX(-Math.PI / 2);
    const pond = new THREE.Mesh(geo, this.material);
    pond.position.set(x, y, z);
    return pond;
  }
}
