import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";

const VignetteGrainShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uVignette: { value: 0.55 },
    uGrain: { value: 0.028 },
    uSaturation: { value: 1.06 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uSaturation;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 c = tex.rgb;

      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, uSaturation);

      float d = distance(vUv, vec2(0.5));
      float vig = 1.0 - uVignette * smoothstep(0.28, 0.85, d) * 0.9;
      c *= vig;

      float grain = (hash(vUv * vec2(1920.0, 1080.0) + fract(uTime) * 101.0) - 0.5) * uGrain;
      c += grain;

      gl_FragColor = vec4(c, tex.a);
    }
  `,
};

export interface Post {
  composer: EffectComposer;
  bloom: UnrealBloomPass;
  update: (elapsed: number) => void;
  setSize: (w: number, h: number) => void;
}

export function createPost(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera
): Post {
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));

  composer.addPass(new RenderPass(scene, camera));

  const bloom = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.4,
    0.55,
    0.82
  );
  composer.addPass(bloom);

  composer.addPass(new OutputPass());

  const vignette = new ShaderPass(VignetteGrainShader);
  vignette.renderToScreen = true;
  composer.addPass(vignette);

  const update = (elapsed: number): void => {
    vignette.uniforms.uTime.value = elapsed;
  };

  const setSize = (w: number, h: number): void => {
    composer.setSize(w, h);
    bloom.setSize(w, h);
  };

  return { composer, bloom, update, setSize };
}
