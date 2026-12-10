/**
 * Phone motion for the AR tour: step detection (is the visitor walking?) and
 * the phone's yaw / pitch, so the 3D guide shifts a little when the visitor
 * turns the phone instead of being glued to the screen.
 */

type PermissionApi = { requestPermission?: () => Promise<"granted" | "denied"> };

/** Must be called from a tap (iOS asks the visitor for motion access). */
export async function requestMotionPermission(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const motion = (window.DeviceMotionEvent as unknown as PermissionApi | undefined)
      ?.requestPermission;
    const orient = (window.DeviceOrientationEvent as unknown as PermissionApi | undefined)
      ?.requestPermission;
    const results = await Promise.all([
      motion ? motion.call(window.DeviceMotionEvent) : Promise.resolve("granted"),
      orient ? orient.call(window.DeviceOrientationEvent) : Promise.resolve("granted"),
    ]);
    return results.every((r) => r === "granted");
  } catch {
    return false;
  }
}

export type Orientation = { yaw: number; pitch: number }; // radians

export function startMotionSensing(handlers: {
  onWalkingChange: (walking: boolean) => void;
  onOrientation: (o: Orientation) => void;
}): () => void {
  if (typeof window === "undefined") return () => {};

  let gravity = 9.81;
  let lastStep = 0;
  const steps: number[] = [];
  let walking = false;
  let sawMotion = false;

  const onMotion = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x == null || a.y == null || a.z == null) return;
    sawMotion = true;
    const m = Math.hypot(a.x, a.y, a.z);
    gravity = gravity * 0.92 + m * 0.08;
    const dyn = m - gravity;
    const now = performance.now();
    if (dyn > 1.4 && now - lastStep > 300) {
      lastStep = now;
      steps.push(now);
      while (steps.length && now - steps[0] > 2000) steps.shift();
    }
  };

  // Walking = at least 2 steps in the last 1.6 s; stopped after 1.8 s without steps.
  const tick = window.setInterval(() => {
    if (!sawMotion) return;
    const now = performance.now();
    const recent = steps.filter((t) => now - t < 1600).length;
    const next = walking ? now - lastStep < 1800 : recent >= 2;
    if (next !== walking) {
      walking = next;
      handlers.onWalkingChange(walking);
    }
  }, 200);

  const onOrient = (e: DeviceOrientationEvent) => {
    if (e.alpha == null || e.beta == null) return;
    handlers.onOrientation({
      yaw: (e.alpha * Math.PI) / 180,
      pitch: ((e.beta - 90) * Math.PI) / 180,
    });
  };

  window.addEventListener("devicemotion", onMotion);
  window.addEventListener("deviceorientation", onOrient);
  return () => {
    window.clearInterval(tick);
    window.removeEventListener("devicemotion", onMotion);
    window.removeEventListener("deviceorientation", onOrient);
  };
}
