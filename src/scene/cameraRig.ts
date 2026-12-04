import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

/**
 * A fixed camera position/target pair for one of the landmarks.
 */
export interface Viewpoint {
  label: string;
  position: THREE.Vector3;
  target: THREE.Vector3;
}

/**
 * Hand-placed views of the landmarks, reachable from the keyboard.
 *
 * Each camera sits far enough back that its subject fills roughly three
 * quarters of the frame height, and off to one side so the tower is seen
 * against the sky rather than against the rest of the city.
 */
export const VIEWPOINTS: Viewpoint[] = [
  {
    label: "empire state",
    position: new THREE.Vector3(-190, 85, 250),
    target: new THREE.Vector3(10, 140, -30),
  },
  {
    label: "chrysler",
    position: new THREE.Vector3(330, 90, 60),
    target: new THREE.Vector3(88, 140, -130),
  },
  {
    label: "one wtc",
    position: new THREE.Vector3(60, 90, 600),
    target: new THREE.Vector3(72, 160, 245),
  },
  {
    label: "brooklyn bridge",
    position: new THREE.Vector3(430, 65, 300),
    target: new THREE.Vector3(255, 35, 140),
  },
  {
    label: "central park",
    position: new THREE.Vector3(0, 260, 60),
    target: new THREE.Vector3(0, 0, -195),
  },
  {
    label: "statue of liberty",
    position: new THREE.Vector3(-186, 24, 523),
    target: new THREE.Vector3(-120, 26, 470),
  },
];

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Owns the camera. Three modes:
 *  - cinematic: slow closed-spline flight around the city, looking at
 *    hand-placed target points
 *  - flight: swooping arc to a landmark viewpoint
 *  - orbit: free OrbitControls (any pointer interaction takes over)
 */
export class CameraRig {
  readonly controls: OrbitControls;
  private camera: THREE.PerspectiveCamera;
  private positionCurve: THREE.CatmullRomCurve3;
  private targetCurve: THREE.CatmullRomCurve3;
  private t = 0;
  private duration = 90;
  private smoothLook = new THREE.Vector3();
  private cinematic = true;
  private viewLabel = "";

  private flight: {
    fromPos: THREE.Vector3;
    toPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
    lift: number;
    t: number;
    duration: number;
  } | null = null;

  constructor(camera: THREE.PerspectiveCamera, dom: HTMLElement) {
    this.camera = camera;

    this.positionCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-30, 36, 600),
        new THREE.Vector3(-330, 80, 470),
        new THREE.Vector3(-420, 150, 140),
        new THREE.Vector3(-360, 250, -160),
        new THREE.Vector3(-150, 300, -450),
        new THREE.Vector3(150, 270, -500),
        new THREE.Vector3(410, 200, -280),
        new THREE.Vector3(460, 115, 70),
        new THREE.Vector3(340, 60, 300),
        new THREE.Vector3(150, 34, 540),
      ],
      true,
      "centripetal"
    );

    // Targets sit well up the towers: aiming at street level leaves the
    // skyline as a thin band in the middle of the frame.
    this.targetCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 120, 140),
        new THREE.Vector3(20, 115, 90),
        new THREE.Vector3(10, 140, -30),
        new THREE.Vector3(40, 130, -150),
        new THREE.Vector3(60, 120, -70),
        new THREE.Vector3(60, 110, -90),
        new THREE.Vector3(50, 100, 60),
        new THREE.Vector3(30, 95, 150),
        new THREE.Vector3(0, 100, 220),
        new THREE.Vector3(-40, 115, 320),
      ],
      true,
      "centripetal"
    );

    this.camera.position.copy(this.positionCurve.getPointAt(0));
    this.smoothLook.copy(this.targetCurve.getPointAt(0));
    this.camera.lookAt(this.smoothLook);

    this.controls = new OrbitControls(camera, dom);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 25;
    this.controls.maxDistance = 1800;
    // A little past vertical, so a landmark can be framed from below.
    this.controls.maxPolarAngle = Math.PI * 0.62;
    this.controls.target.copy(this.smoothLook);

    dom.addEventListener("pointerdown", () => this.exitCinematic());
  }

  get isCinematic(): boolean {
    return this.cinematic;
  }

  /** Name of the landmark currently in frame, empty in cinematic mode. */
  get currentView(): string {
    return this.viewLabel;
  }

  enableCinematic(): void {
    this.flight = null;
    this.cinematic = true;
    this.viewLabel = "";
    this.controls.enabled = true;
  }

  exitCinematic(): void {
    if (!this.cinematic && !this.flight) return;
    this.cinematic = false;
    this.flight = null;
    this.viewLabel = "";
    this.controls.enabled = true;
    this.controls.target.copy(this.smoothLook);
    this.controls.update();
  }

  /** Swoop to a landmark viewpoint, then hand control back to the user. */
  focusOn(view: Viewpoint): void {
    this.cinematic = false;
    this.viewLabel = view.label;
    this.controls.enabled = false;

    const flat = Math.hypot(
      view.position.x - this.camera.position.x,
      view.position.z - this.camera.position.z
    );
    this.flight = {
      fromPos: this.camera.position.clone(),
      toPos: view.position.clone(),
      fromTarget: this.smoothLook.clone(),
      toTarget: view.target.clone(),
      // Arc the flight over the skyline instead of through it.
      lift: Math.min(260, flat * 0.35),
      t: 0,
      duration: 2.4,
    };
  }

  update(dt: number): void {
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt / f.duration);
      const e = easeInOutCubic(f.t);

      this.camera.position.lerpVectors(f.fromPos, f.toPos, e);
      this.camera.position.y += Math.sin(e * Math.PI) * f.lift;
      this.smoothLook.lerpVectors(f.fromTarget, f.toTarget, e);
      this.camera.lookAt(this.smoothLook);
      this.controls.target.copy(this.smoothLook);

      if (f.t >= 1) {
        this.flight = null;
        this.controls.enabled = true;
        this.controls.update();
      }
    } else if (this.cinematic) {
      this.t = (this.t + dt / this.duration) % 1;
      const pos = this.positionCurve.getPointAt(this.t);
      const look = this.targetCurve.getPointAt(this.t);
      const k = 1 - Math.exp(-dt * 3.2);
      this.camera.position.lerp(pos, k);
      this.smoothLook.lerp(look, k * 1.15);
      this.camera.lookAt(this.smoothLook);
      this.controls.target.copy(this.smoothLook);
    } else {
      this.controls.update();
    }
  }
}
