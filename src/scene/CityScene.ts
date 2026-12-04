import * as THREE from "three";
import { DayNightCycle } from "./cycle";
import { SkySystem } from "./sky";
import { Water } from "./water";
import { createCity, City } from "./city";
import { CameraRig, VIEWPOINTS } from "./cameraRig";
import { createPost, Post } from "./post";

export class CityScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private cycle = new DayNightCycle();
  private sky: SkySystem;
  private water: Water;
  private city: City;
  private rig: CameraRig;
  private post: Post;

  private sun: THREE.DirectionalLight;
  private moon: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private ambient: THREE.AmbientLight;
  /** 0 by day, 1 once the office lights are on. */
  private windowLight: THREE.IUniform<number> = { value: 0 };

  private elapsed = 0;
  private last = performance.now();
  private hudClock: HTMLElement | null;
  private hudPhase: HTMLElement | null;
  private hudView: HTMLElement | null;

  constructor(container: HTMLElement) {
    // --- Renderer ----------------------------------------------------------
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene.fog = new THREE.Fog(0x0b1327, 280, 1700);

    this.camera = new THREE.PerspectiveCamera(
      55,
      window.innerWidth / window.innerHeight,
      0.5,
      6000
    );

    // --- Lights ------------------------------------------------------------
    this.sun = new THREE.DirectionalLight(0xfff3de, 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const shadowCam = this.sun.shadow.camera as THREE.OrthographicCamera;
    shadowCam.left = -430;
    shadowCam.right = 430;
    shadowCam.top = 430;
    shadowCam.bottom = -430;
    shadowCam.near = 1;
    shadowCam.far = 1600;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.35;
    this.scene.add(this.sun, this.sun.target);

    this.moon = new THREE.DirectionalLight(0x8fa8ff, 0);
    this.scene.add(this.moon, this.moon.target);

    this.hemi = new THREE.HemisphereLight(0xbfdcff, 0x2f2a24, 0.5);
    this.scene.add(this.hemi);

    this.ambient = new THREE.AmbientLight(0x8899bb, 0.1);
    this.scene.add(this.ambient);

    // --- World -------------------------------------------------------------
    this.sky = new SkySystem();
    this.scene.add(this.sky.group);

    this.water = new Water();
    this.scene.add(this.water.mesh);

    this.city = createCity({ windowLight: this.windowLight, water: this.water });
    this.scene.add(this.city.group);

    this.rig = new CameraRig(this.camera, this.renderer.domElement);

    // Optional URL overrides for sharing/inspection: ?t=21.5&cam=orbit&pause=1
    const params = new URLSearchParams(window.location.search);
    const tParam = params.get("t");
    if (tParam !== null) {
      const hours = Number.parseFloat(tParam);
      if (Number.isFinite(hours)) this.cycle.hours = ((hours % 24) + 24) % 24;
    }
    if (params.get("pause") === "1") this.cycle.paused = true;
    if (params.get("cam") === "orbit") this.rig.exitCinematic();

    // --- Post --------------------------------------------------------------
    this.post = createPost(this.renderer, this.scene, this.camera);

    this.hudClock = document.getElementById("clock");
    this.hudPhase = document.getElementById("phase");
    this.hudView = document.getElementById("view");

    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("resize", this.onResize);
  }

  start(): void {
    this.renderer.setAnimationLoop(this.frame);
    this.onResize();
  }

  private frame = (): void => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.elapsed += dt;

    const cycle = this.cycle;
    cycle.advance(dt);
    const day = cycle.dayFactor;
    const dark = cycle.darkness;
    const dusk = cycle.duskFactor;
    const sunDir = cycle.sunDirection;

    // Shared uniform driving every lit window in the city.
    this.windowLight.value = cycle.windowLight;

    // --- Sun / moon / fill ------------------------------------------------
    this.sun.position.copy(sunDir).multiplyScalar(520);
    this.sun.target.position.set(0, 0, 0);
    this.sun.intensity = day * 2.8 + dusk * 0.6;
    this.sun.color.set(0xfff3de).lerp(new THREE.Color(0xff8a45), Math.min(1, dusk * 0.9));

    this.moon.position.copy(cycle.moonDirection).multiplyScalar(600);
    this.moon.target.position.set(0, 0, 0);
    this.moon.intensity = dark * 0.4;

    this.hemi.color.copy(this.sky.colors.top);
    this.hemi.groundColor.set(0x2f2a24).lerp(new THREE.Color(0x1c1510), dark);
    this.hemi.intensity = 0.22 + day * 0.46;

    // At night the fill light comes from the city itself, so it goes warm.
    this.ambient.color.set(0x8899bb).lerp(new THREE.Color(0x5a4630), dark);
    this.ambient.intensity = 0.06 + day * 0.1 + dark * 0.07;

    // --- Sky / water / fog ------------------------------------------------
    this.sky.update(cycle, dt);

    const wu = this.water.uniforms;
    wu.uTime.value = this.elapsed;
    wu.uDay.value = day;
    wu.uDusk.value = dusk;
    wu.uHorizon.value.copy(this.sky.colors.horizon);
    wu.uSunDir.value.copy(sunDir);
    wu.uSunColor.value.copy(this.sun.color);
    wu.uSunIntensity.value = day * 2.4 + dusk * 0.8;

    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(this.sky.colors.horizon);
    fog.far = 1400 + day * 600;

    // --- City / camera / post --------------------------------------------
    this.city.update(dt, this.elapsed, dark);
    this.rig.update(dt);

    // Night is lit by the city itself, so exposure stays low and the bloom
    // stays restrained — otherwise every lit window turns into a white blob.
    this.renderer.toneMappingExposure = 0.95 + day * 0.12 - dark * 0.14;
    this.post.bloom.strength = 0.2 + dark * 0.22 + dusk * 0.08;
    this.post.update(this.elapsed);
    this.post.composer.render();

    // --- HUD --------------------------------------------------------------
    if (this.hudClock) this.hudClock.textContent = cycle.clockLabel;
    if (this.hudPhase) {
      this.hudPhase.textContent = cycle.paused
        ? `${cycle.phaseLabel} · paused`
        : cycle.phaseLabel;
    }
    if (this.hudView) this.hudView.textContent = this.rig.currentView;
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === "Digit1") {
      this.rig.enableCinematic();
    } else if (e.code === "Digit2") {
      this.rig.exitCinematic();
      this.cycle.hours = 12.5;
    } else if (e.code === "Digit3") {
      this.rig.exitCinematic();
      this.cycle.hours = 21.8;
    } else if (e.code === "Space") {
      e.preventDefault();
      this.cycle.paused = !this.cycle.paused;
    } else {
      // 4..9 jump to the landmark viewpoints.
      const digit = e.code.startsWith("Digit") ? Number(e.code.slice(5)) : 0;
      const view = VIEWPOINTS[digit - 4];
      if (view) this.rig.focusOn(view);
    }
  };

  private onResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.post.setSize(w, h);
  };
}
