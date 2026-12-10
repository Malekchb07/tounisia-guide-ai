import { useEffect, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import type { GuideConfig } from "@/lib/guides";
import { createPlaceholderGuide, loadGuideModel, type GuideCharacter } from "@/lib/tour/character";
import { GuideDirector, type TourMode } from "@/lib/tour/director";
import type { Orientation } from "@/lib/tour/motion";

type Props = {
  guide: GuideConfig;
  mode: TourMode;
  speaking: boolean;
  /** Lip-sync mouth opening 0..1, read every frame. */
  mouthRef: MutableRefObject<number>;
  /** Latest phone orientation, or null when unavailable. */
  orientationRef: MutableRefObject<Orientation | null>;
  /** Called when the guide arrives on (or leaves) its spot. */
  onSettledChange?: (settled: boolean) => void;
  className?: string;
};

const EYE_HEIGHT = 1.6;
const FOV = 55;

function blobShadow(): THREE.Mesh {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, "rgba(0,0,0,0.45)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.9),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.005;
  return m;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Transparent WebGL layer drawn over the camera image: the 3D guide walking,
 * turning and talking. Uses public/models/<guide>.glb when it exists, else a
 * procedural placeholder.
 */
export function GuideStage({
  guide,
  mode,
  speaking,
  mouthRef,
  orientationRef,
  onSettledChange,
  className,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const modeRef = useRef(mode);
  const speakingRef = useRef(speaking);
  const settledCb = useRef(onSettledChange);
  modeRef.current = mode;
  speakingRef.current = speaking;
  settledCb.current = onSettledChange;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    host.appendChild(renderer.domElement);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 50);
    camera.position.set(0, EYE_HEIGHT, 0);
    camera.rotation.order = "YXZ";
    camera.rotation.x = -0.15;

    scene.add(new THREE.HemisphereLight(0xfff4e0, 0x5a4a3a, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(1.5, 4, 3);
    scene.add(sun);

    // Everything in the "world" turns slightly against the phone's yaw.
    const world = new THREE.Group();
    scene.add(world);
    const shadow = blobShadow();
    world.add(shadow);

    const director = new GuideDirector();
    let character: GuideCharacter | null = null;
    let disposed = false;

    void (async () => {
      const real = await loadGuideModel(`/models/${guide.id}.glb`).catch((err) => {
        console.warn("[GuideStage] could not load the 3D model, using the placeholder", err);
        return null;
      });
      if (disposed) {
        real?.dispose();
        return;
      }
      character = real ?? createPlaceholderGuide(guide);
      world.add(character.object);
    })();

    const resize = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const wasSettled = director.settled && modeRef.current !== "walkAhead";
      director.fitView(camera.aspect, Math.tan(((FOV / 2) * Math.PI) / 180));
      if (wasSettled) director.position.copy(director.talkSpot);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    let yawRef: number | null = null;
    let lastSettled = director.settled;
    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      const dt = Math.min(clock.getDelta(), 0.05);

      const { action, speed } = director.update(dt, modeRef.current, speakingRef.current);
      if (character) {
        character.update(dt, { action, speed, mouth: mouthRef.current });
        director.apply(character.object);
      }
      shadow.position.set(director.position.x, 0.005, director.position.z);

      if (director.settled !== lastSettled) {
        lastSettled = director.settled;
        settledCb.current?.(lastSettled);
      }

      // Phone orientation: the guide drifts against the phone's turn, then
      // slowly re-centres so it never gets lost off screen.
      const o = orientationRef.current;
      if (o) {
        if (yawRef == null) yawRef = o.yaw;
        yawRef = wrap(yawRef + wrap(o.yaw - yawRef) * Math.min(1, dt * 0.35));
        world.rotation.y = -clamp(wrap(o.yaw - yawRef), -0.6, 0.6);
        camera.rotation.x = -0.15 + clamp(o.pitch * 0.6, -0.45, 0.45);
      }

      renderer.render(scene, camera);
    });

    return () => {
      disposed = true;
      renderer.setAnimationLoop(null);
      ro.disconnect();
      character?.dispose();
      shadow.geometry.dispose();
      (shadow.material as THREE.MeshBasicMaterial).map?.dispose();
      (shadow.material as THREE.Material).dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
    // The scene is rebuilt only when the guide changes; live values come from refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guide.id]);

  return <div ref={hostRef} className={className} aria-hidden />;
}
