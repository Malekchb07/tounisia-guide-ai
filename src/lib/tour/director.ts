import * as THREE from "three";
import type { GuideAction } from "./character";

/**
 * Where the guide is and what it does on screen.
 *
 *  - "walkAhead": the visitor walks; the guide turns its back and walks a few
 *    metres ahead, then keeps walking in step with the visitor.
 *  - "approach": the visitor stopped; the guide comes back, turns around.
 *  - "talk":     the guide faces the visitor and tells the story of the spot.
 *  - "wait":     story finished; the guide faces the visitor, idle.
 *
 * The camera sits at the origin (eye height 1.6 m) looking down -Z, so the
 * guide faces the visitor at heading 0 and shows its back at heading PI.
 */
export type TourMode = "walkAhead" | "approach" | "talk" | "wait";

const WALK_SPEED = 1.15; // m/s
const TURN_SPEED = 3.2; // rad/s

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class GuideDirector {
  /** Where the guide stands to talk: to the side, so it never covers the view. */
  readonly talkSpot = new THREE.Vector3(0.45, 0, -3.4);
  /** Where the guide walks ahead of the visitor. */
  readonly walkSpot = new THREE.Vector3(0.15, 0, -6);
  readonly position = this.talkSpot.clone();
  heading = 0;
  /** True once the guide stands on its spot facing the right way. */
  settled = true;

  update(dt: number, mode: TourMode, speaking: boolean): { action: GuideAction; speed: number } {
    const target = mode === "walkAhead" ? this.walkSpot : this.talkSpot;
    const finalHeading = mode === "walkAhead" ? Math.PI : 0;
    const to = target.clone().sub(this.position);
    to.y = 0;
    const dist = to.length();

    if (dist > 0.04) {
      // Turn toward where we are going first, then walk there.
      const want = Math.atan2(to.x, to.z);
      const diff = wrap(want - this.heading);
      this.heading = wrap(
        this.heading + Math.sign(diff) * Math.min(Math.abs(diff), TURN_SPEED * dt),
      );
      if (Math.abs(diff) < 0.6) {
        this.position.addScaledVector(to.normalize(), Math.min(dist, WALK_SPEED * dt));
      }
      this.settled = false;
      return { action: "walk", speed: 0.6 };
    }

    const diff = wrap(finalHeading - this.heading);
    if (Math.abs(diff) > 0.03) {
      this.heading = wrap(
        this.heading + Math.sign(diff) * Math.min(Math.abs(diff), TURN_SPEED * dt),
      );
      this.settled = false;
      return { action: "walk", speed: 0.2 }; // stepping on the spot while turning
    }

    this.settled = true;
    if (mode === "walkAhead") return { action: "walk", speed: 0.6 }; // walk in step with the visitor
    return { action: speaking ? "talk" : "idle", speed: 0 };
  }

  /**
   * Place the spots for the current screen: the talking guide (about 0.9 m
   * wide with the robe and a raised hand) takes about 40% of the screen
   * width, on the right, so most of the camera view stays free.
   */
  fitView(aspect: number, tanHalfFov: number) {
    const widthPerMetre = 2 * tanHalfFov * aspect; // visible width per metre of depth
    const depth = Math.min(5.2, Math.max(3.2, 0.9 / (0.4 * widthPerMetre)));
    this.talkSpot.set(Math.min(0.7, depth * widthPerMetre * 0.22), 0, -depth);
    this.walkSpot.set(0.1, 0, -(depth + 2.6));
  }

  apply(object: THREE.Object3D) {
    object.position.copy(this.position);
    object.rotation.y = this.heading;
  }
}
