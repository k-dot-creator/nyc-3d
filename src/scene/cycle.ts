import * as THREE from "three";

/**
 * Pure time-of-day state for the 24h cycle.
 * No lights, no materials — just hours, sun direction and blend factors.
 */
export class DayNightCycle {
  /** Current time in hours [0,24). */
  hours = 17.0;
  /** How many in-world hours pass per real second. */
  speedHoursPerSec = 0.05;
  paused = false;

  advance(dtSec: number): void {
    if (this.paused) return;
    this.hours = (this.hours + this.speedHoursPerSec * Math.min(dtSec, 0.1)) % 24;
  }

  /** Sun angle along its arc: 0 at 06:00 (east), PI at 18:00 (west). */
  private get sunAngle(): number {
    return ((this.hours - 6) / 12) * Math.PI;
  }

  /** Sine of the sun's elevation; >0 daytime, <0 night. */
  get sunElevation(): number {
    return Math.sin(this.sunAngle);
  }

  /** Unit vector pointing from the city toward the sun. */
  get sunDirection(): THREE.Vector3 {
    const a = this.sunAngle;
    return new THREE.Vector3(Math.cos(a), Math.sin(a), 0.32).normalize();
  }

  /** Unit vector toward the moon (roughly opposite the sun). */
  get moonDirection(): THREE.Vector3 {
    const a = this.sunAngle + Math.PI;
    return new THREE.Vector3(Math.cos(a) * 0.9, Math.sin(a) * 0.75 + 0.25, -0.3).normalize();
  }

  /** 0 = night, 1 = full day. */
  get dayFactor(): number {
    return THREE.MathUtils.smoothstep(this.sunElevation, -0.08, 0.3);
  }

  /** 0 = day, 1 = full night. */
  get darkness(): number {
    return 1 - THREE.MathUtils.smoothstep(this.sunElevation, -0.18, 0.12);
  }

  /** Peaks when the sun sits near the horizon (sunrise / sunset). */
  get duskFactor(): number {
    const e = this.sunElevation;
    const nearHorizon = 1 - Math.min(1, Math.abs(e) / 0.3);
    const aboveHorizon = THREE.MathUtils.smoothstep(e, -0.22, 0.02);
    return THREE.MathUtils.clamp(nearHorizon * aboveHorizon, 0, 1);
  }

  /** 0..1 visibility of the sun disc. */
  get sunVisibility(): number {
    return THREE.MathUtils.smoothstep(this.sunElevation, -0.03, 0.08);
  }

  get clockLabel(): string {
    const h = Math.floor(this.hours);
    const m = Math.floor((this.hours - h) * 60);
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  get phaseLabel(): string {
    const h = this.hours % 24;
    if (h < 5) return "night";
    if (h < 7) return "dawn";
    if (h < 11) return "morning";
    if (h < 15) return "midday";
    if (h < 17.5) return "afternoon";
    if (h < 19.5) return "golden hour";
    if (h < 21) return "dusk";
    return "night";
  }
}
