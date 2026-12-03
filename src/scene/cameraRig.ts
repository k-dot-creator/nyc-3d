import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

/**
 * Owns the camera. Two modes:
 *  - cinematic: slow closed-spline flight around the city, looking at
 *    hand-placed target points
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

    this.targetCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 70, 200),
        new THREE.Vector3(20, 70, 160),
        new THREE.Vector3(10, 80, -20),
        new THREE.Vector3(40, 90, -180),
        new THREE.Vector3(60, 80, -60),
        new THREE.Vector3(60, 70, -100),
        new THREE.Vector3(40, 60, 80),
        new THREE.Vector3(20, 55, 160),
        new THREE.Vector3(0, 50, 240),
        new THREE.Vector3(-60, 45, 360),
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
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.target.copy(this.smoothLook);

    dom.addEventListener("pointerdown", () => this.exitCinematic());
  }

  get isCinematic(): boolean {
    return this.cinematic;
  }

  enableCinematic(): void {
    this.cinematic = true;
  }

  exitCinematic(): void {
    if (!this.cinematic) return;
    this.cinematic = false;
    this.controls.target.copy(this.smoothLook);
    this.controls.update();
  }

  update(dt: number): void {
    if (this.cinematic) {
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
