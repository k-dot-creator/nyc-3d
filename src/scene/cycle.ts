import * as THREE from "three";

/**
 * Smoothstep that tolerates reversed edges (edge0 > edge1).
 *
 * THREE.MathUtils.smoothstep early-returns on the edge order, so asking it
 * for a descending ramp yields a hard step instead of a fade. The same is
 * true of GLSL's built-in, where reversed edges are undefined behaviour.
 * Every ramp below is descending, so they all go through this helper.
 */
function sstep(x: number, edge0: number, edge1: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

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

  /**
   * Unit vector toward the moon.
   *
   * A full moon rides opposite the sun: it clears the horizon as the sun
   * sets, crosses overhead around midnight and sets with the sunrise.
   */
  get moonDirection(): THREE.Vector3 {
    const a = this.sunAngle + Math.PI;
    return new THREE.Vector3(Math.cos(a) * 0.9, Math.sin(a) * 0.9 + 0.12, -0.3).normalize();
  }

  /** How far above the horizon the moon sits, 0..1. */
  get moonElevation(): number {
    return Math.max(0, this.moonDirection.y);
  }

  /** 0 = night, 1 = full day. */
  get dayFactor(): number {
    return sstep(this.sunElevation, -0.1, 0.18);
  }

  /** 0 = day, 1 = full night. */
  get darkness(): number {
    return 1 - sstep(this.sunElevation, -0.22, 0.02);
  }

  /**
   * Peaks when the sun sits on the horizon.
   *
   * The band is deliberately wide — it rises from 0.35 below the horizon and
   * falls off 0.25 above it — so sunrise and sunset read as a slow, warm
   * transition rather than a switch. On the default cycle speed that is
   * roughly an hour and a half of world time either side of the horizon.
   */
  get duskFactor(): number {
    const e = this.sunElevation;
    return sstep(e, -0.35, 0) * (1 - sstep(e, 0, 0.25));
  }

  /**
   * How lit the building windows are.
   *
   * Distinct from `darkness`: office lights come on once the sun is down,
   * not while it is still sitting on the horizon.
   */
  get windowLight(): number {
    return sstep(this.sunElevation, -0.04, -0.2);
  }

  /** 0..1 visibility of the sun disc. */
  get sunVisibility(): number {
    return sstep(this.sunElevation, -0.02, 0.06);
  }

  get clockLabel(): string {
    const h = Math.floor(this.hours);
    const m = Math.floor((this.hours - h) * 60);
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  get phaseLabel(): string {
    // Hour bands that line up with the sun arc used above: the sun clears
    // the horizon at 06:00 and sets at 18:00, twilight runs about 1.4h past.
    const h = this.hours % 24;
    if (h < 4.6 || h >= 19.4) return "night";
    if (h < 6.6) return "dawn";
    if (h < 11) return "morning";
    if (h < 15) return "midday";
    if (h < 16.8) return "afternoon";
    if (h < 18.4) return "golden hour";
    return "dusk";
  }
}
