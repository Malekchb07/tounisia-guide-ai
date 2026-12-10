import * as THREE from "three";
import type { GuideConfig } from "@/lib/guides";

/**
 * A 3D guide the AR tour can drive. Two implementations:
 *  - loadGuideModel(): the real Yasmine / Youssef GLB described in
 *    docs/cahier-des-charges-avatar-3d.md (public/models/<id>.glb)
 *  - createPlaceholderGuide(): a simple procedural character used until the
 *    real models exist, with the same behaviours (idle, walk, talk, blink).
 *
 * Convention: the character stands on y = 0, is ~1.65 m tall and faces +Z.
 */
export type GuideAction = "idle" | "walk" | "talk";

export type GuideFrameState = {
  action: GuideAction;
  /** 0..1 walking cadence (0 = standing). */
  speed: number;
  /** 0..1 mouth opening from the lip-sync. */
  mouth: number;
};

export interface GuideCharacter {
  object: THREE.Object3D;
  update(dt: number, state: GuideFrameState): void;
  dispose(): void;
}

// ---------------------------------------------------------------------------
// Real model (GLB)
// ---------------------------------------------------------------------------

const CLIP_NAMES: Record<GuideAction, RegExp> = {
  idle: /^idle/i,
  walk: /^walk/i,
  talk: /^talk/i,
};

export async function loadGuideModel(url: string): Promise<GuideCharacter | null> {
  try {
    const head = await fetch(url, { method: "HEAD" });
    const type = head.headers.get("content-type") ?? "";
    if (!head.ok || type.includes("text/html")) return null;
  } catch {
    return null;
  }

  const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
  const gltf = await new GLTFLoader().loadAsync(url);
  const root = gltf.scene;

  // Normalise to ~1.65 m tall, feet on the ground (tolerates cm-scaled exports).
  const box = new THREE.Box3().setFromObject(root);
  const height = box.max.y - box.min.y;
  if (height > 0 && (height < 1 || height > 2.5)) root.scale.multiplyScalar(1.65 / height);
  box.setFromObject(root);
  root.position.y -= box.min.y;

  const wrapper = new THREE.Group();
  wrapper.add(root);
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.frustumCulled = false;
  });

  const mixer = new THREE.AnimationMixer(root);
  const actions: Partial<Record<GuideAction, THREE.AnimationAction>> = {};
  (Object.keys(CLIP_NAMES) as GuideAction[]).forEach((key) => {
    const clip = gltf.animations.find((c) => CLIP_NAMES[key].test(c.name));
    if (clip) actions[key] = mixer.clipAction(clip);
  });
  if (!actions.talk && actions.idle) actions.talk = actions.idle;
  let current: THREE.AnimationAction | undefined = actions.idle;
  current?.play();

  // Face: morph targets (preferred) or a jaw bone.
  const morphMeshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.morphTargetDictionary) morphMeshes.push(m);
  });
  const setMorph = (names: string[], value: number) => {
    for (const m of morphMeshes) {
      const dict = m.morphTargetDictionary!;
      for (const n of names) {
        const i = dict[n];
        if (i !== undefined && m.morphTargetInfluences) m.morphTargetInfluences[i] = value;
      }
    }
  };
  let jaw: THREE.Object3D | undefined;
  root.traverse((o) => {
    if (!jaw && /jaw/i.test(o.name)) jaw = o;
  });
  const jawRest = jaw ? jaw.rotation.x : 0;

  const blink = makeBlinker();

  return {
    object: wrapper,
    update(dt, s) {
      const next = actions[s.action] ?? actions.idle;
      if (next && next !== current) {
        next.reset().play();
        if (current) next.crossFadeFrom(current, 0.35, true);
        current = next;
      }
      if (actions.walk) actions.walk.timeScale = 0.6 + s.speed * 0.6;
      mixer.update(dt);

      setMorph(["jawOpen", "viseme_aa", "mouthOpen"], s.mouth);
      if (jaw) jaw.rotation.x = jawRest + s.mouth * 0.25;
      const b = blink(dt);
      setMorph(["eyeBlinkLeft", "eyeBlinkRight", "eyesClosed", "blink"], b);
    },
    dispose() {
      mixer.stopAllAction();
      disposeTree(wrapper);
    },
  };
}

// ---------------------------------------------------------------------------
// Placeholder character (procedural)
// ---------------------------------------------------------------------------

function makeBlinker() {
  let next = 1.5 + Math.random() * 2;
  let t = -1;
  return (dt: number) => {
    next -= dt;
    if (t < 0 && next <= 0) t = 0;
    if (t >= 0) {
      t += dt;
      const p = t / 0.16;
      if (p >= 1) {
        t = -1;
        next = Math.random() < 0.15 ? 0.2 : 2.2 + Math.random() * 3.5;
        return 0;
      }
      return 1 - Math.abs(1 - 2 * p);
    }
    return 0;
  };
}

function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    mats.forEach((mat) => {
      const std = mat as THREE.MeshStandardMaterial;
      std.map?.dispose();
      mat.dispose();
    });
  });
}

const mat = (color: THREE.ColorRepresentation, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...extra });

function stripes(colors: string[], horizontal: boolean, repeat: number): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const band = 64 / colors.length;
  colors.forEach((col, i) => {
    g.fillStyle = col;
    if (horizontal) g.fillRect(0, i * band, 64, band);
    else g.fillRect(i * band, 0, band, 64);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(horizontal ? 1 : repeat, horizontal ? repeat : 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function mesh(geo: THREE.BufferGeometry, material: THREE.Material, pos?: [number, number, number]) {
  const m = new THREE.Mesh(geo, material);
  if (pos) m.position.set(...pos);
  m.castShadow = false;
  return m;
}

/** An open garment (coat, jacket, shawl): a tube with a gap at the front. */
function openTube(rTop: number, rBottom: number, h: number, gap: number, material: THREE.Material) {
  const geo = new THREE.CylinderGeometry(rTop, rBottom, h, 28, 1, true, gap / 2, Math.PI * 2 - gap);
  const m = mesh(geo, material);
  m.material.side = THREE.DoubleSide;
  return m;
}

type Limb = { pivot: THREE.Group; joint: THREE.Group };

function limb(
  upper: THREE.BufferGeometry,
  upperMat: THREE.Material,
  upperLen: number,
  lower: THREE.BufferGeometry,
  lowerMat: THREE.Material,
  lowerLen: number,
  end: THREE.Object3D,
): Limb {
  const pivot = new THREE.Group();
  pivot.add(mesh(upper, upperMat, [0, -upperLen / 2, 0]));
  const joint = new THREE.Group();
  joint.position.y = -upperLen;
  joint.add(mesh(lower, lowerMat, [0, -lowerLen / 2, 0]));
  end.position.y -= lowerLen;
  joint.add(end);
  pivot.add(joint);
  return { pivot, joint };
}

export function createPlaceholderGuide(guide: GuideConfig): GuideCharacter {
  const female = guide.gender === "female";
  const skin = mat(female ? "#b9775a" : "#c98a66");
  const hairMat = mat(female ? "#3b2417" : "#22160f");
  const dark = mat("#1b120c");

  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = 0.95;
  root.add(hips);

  // ---- torso & clothes ----
  const torso = new THREE.Group();
  hips.add(torso);
  const shirtMat = female
    ? mat("#f3ede2")
    : mat("#ffffff", { map: stripes(["#f4f1ea", "#2c3e6b"], true, 7) });
  const chest = mesh(new THREE.CapsuleGeometry(0.16, 0.32, 6, 16), shirtMat, [0, 0.3, 0]);
  chest.scale.set(1.15, 1, 0.75);
  torso.add(chest);

  if (female) {
    // Long open blue robe with white trim, multicolour sash.
    const robe = openTube(0.2, 0.4, 1.05, 0.75, mat("#2f62b3"));
    robe.position.y = 0.0;
    torso.add(robe);
    // White lining, only visible along the front opening.
    torso.add(openTube(0.195, 0.392, 1.04, 0.62, mat("#f2efe8")));
    const sash = mesh(
      new THREE.CylinderGeometry(0.17, 0.18, 0.09, 24),
      mat("#ffffff", { map: stripes(["#c0392b", "#e2a33b", "#2a8c7a", "#c0392b"], true, 2) }),
      [0, 0.08, 0],
    );
    sash.scale.z = 0.8;
    torso.add(sash);
    // Khomsa pendant.
    torso.add(
      mesh(
        new THREE.CircleGeometry(0.025, 6),
        mat("#d8d8d8", { metalness: 0.8, roughness: 0.3 }),
        [0, 0.36, 0.125],
      ),
    );
  } else {
    // Short navy jacket and a red-and-white striped shawl over the shoulders.
    const jacket = openTube(0.19, 0.21, 0.6, 0.5, mat("#253a6b"));
    jacket.position.y = 0.27;
    torso.add(jacket);
    const shawl = openTube(
      0.13,
      0.29,
      0.42,
      0.9,
      mat("#ffffff", { map: stripes(["#f3ece2", "#c24b4b", "#f3ece2", "#7d93c4"], false, 10) }),
    );
    shawl.position.y = 0.43;
    torso.add(shawl);
  }

  // ---- neck & head ----
  const neck = mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 12), skin, [0, 0.62, 0]);
  torso.add(neck);
  const head = new THREE.Group();
  head.position.y = 0.67;
  torso.add(head);
  const face = mesh(new THREE.SphereGeometry(0.115, 24, 20), skin, [0, 0.12, 0]);
  face.scale.set(0.92, 1.1, 0.95);
  head.add(face);

  const eyes: THREE.Mesh[] = [];
  for (const x of [-0.038, 0.038]) {
    const white = mesh(new THREE.SphereGeometry(0.019, 12, 10), mat("#fbf8f2"), [x, 0.14, 0.092]);
    white.scale.z = 0.5;
    head.add(white);
    const iris = mesh(new THREE.SphereGeometry(0.011, 10, 8), dark, [x, 0.14, 0.101]);
    head.add(iris);
    eyes.push(white, iris);
    const brow = mesh(new THREE.BoxGeometry(0.04, 0.007, 0.01), hairMat, [x, 0.172, 0.1]);
    brow.rotation.z = x < 0 ? 0.12 : -0.12;
    head.add(brow);
  }
  head.add(
    mesh(new THREE.ConeGeometry(0.012, 0.035, 8), skin, [0, 0.115, 0.11]).rotateX(Math.PI / 2),
  );

  const mouth = mesh(new THREE.SphereGeometry(0.03, 16, 8), mat("#5a1a1a"), [0, 0.072, 0.098]);
  mouth.scale.set(1, 0.18, 0.35);
  head.add(mouth);
  const lips = mesh(new THREE.TorusGeometry(0.027, 0.006, 6, 20), mat("#a8504a"), [0, 0.072, 0.1]);
  lips.scale.set(1, 0.25, 1);
  head.add(lips);

  if (female) {
    const hair = mesh(new THREE.SphereGeometry(0.128, 20, 16), hairMat, [0, 0.14, -0.018]);
    hair.scale.set(1.02, 1.05, 1);
    head.add(hair);
    const bob = mesh(
      new THREE.CylinderGeometry(0.13, 0.15, 0.16, 20, 1, true, Math.PI * 0.35, Math.PI * 1.3),
      hairMat,
      [0, 0.06, -0.01],
    );
    bob.material.side = THREE.DoubleSide;
    head.add(bob);
    // Wide straw hat with a blue band.
    const straw = mat("#d7b874", { roughness: 0.95 });
    const brim = mesh(new THREE.CylinderGeometry(0.3, 0.31, 0.012, 40), straw, [0, 0.235, 0]);
    brim.rotation.x = -0.08;
    head.add(brim);
    head.add(mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.12, 28), straw, [0, 0.3, 0]));
    head.add(
      mesh(new THREE.CylinderGeometry(0.131, 0.131, 0.03, 28), mat("#2f62b3"), [0, 0.255, 0]),
    );
    // Silver earrings.
    const silver = mat("#d0d0d0", { metalness: 0.85, roughness: 0.3 });
    head.add(mesh(new THREE.SphereGeometry(0.012, 8, 8), silver, [-0.1, 0.07, 0.02]));
    head.add(mesh(new THREE.SphereGeometry(0.012, 8, 8), silver, [0.1, 0.07, 0.02]));
  } else {
    const hair = mesh(new THREE.SphereGeometry(0.124, 20, 16), hairMat, [0, 0.145, -0.014]);
    hair.scale.set(1.04, 1, 1.02);
    head.add(hair);
    // Short beard: a shell over the lower half of the face, mouth kept in front.
    const beard = mesh(
      new THREE.SphereGeometry(0.118, 20, 12, 0, Math.PI * 2, Math.PI * 0.6, Math.PI * 0.4),
      hairMat,
      [0, 0.12, 0],
    );
    beard.scale.set(0.93, 1.1, 0.97);
    head.add(beard);
    mouth.position.z += 0.012;
    lips.position.z += 0.012;
    // Red chechia.
    head.add(
      mesh(new THREE.CylinderGeometry(0.1, 0.112, 0.1, 28), mat("#b3262e"), [0, 0.255, -0.005]),
    );
  }

  // ---- arms ----
  const sleeveMat = female ? mat("#2f62b3") : mat("#253a6b");
  const hand = () => mesh(new THREE.SphereGeometry(0.042, 12, 10), skin);
  const arms: Limb[] = [-1, 1].map((side) => {
    const l = limb(
      new THREE.CylinderGeometry(0.05, 0.045, 0.28, 12),
      sleeveMat,
      0.28,
      female
        ? new THREE.CylinderGeometry(0.05, 0.085, 0.24, 14, 1, true)
        : new THREE.CylinderGeometry(0.044, 0.04, 0.24, 12),
      female
        ? new THREE.MeshStandardMaterial({ color: "#2f62b3", side: THREE.DoubleSide })
        : sleeveMat,
      0.24,
      hand(),
    );
    if (female)
      l.joint.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 10), skin, [0, -0.16, 0]));
    l.pivot.position.set(side * 0.21, 0.52, 0);
    torso.add(l.pivot);
    return l;
  });

  // ---- legs ----
  const trouserMat = mat("#1f2a44");
  const shoeMat = female ? mat("#7a4a2a") : mat("#c9c5bc");
  const legs: Limb[] = [-1, 1].map((side) => {
    const foot = mesh(new THREE.BoxGeometry(0.09, 0.06, 0.22), shoeMat);
    foot.position.set(0, -0.02, 0.05);
    const l = limb(
      new THREE.CylinderGeometry(0.095, 0.08, 0.45, 14),
      trouserMat,
      0.45,
      new THREE.CylinderGeometry(0.075, female ? 0.055 : 0.06, 0.42, 14),
      female ? shoeMat : trouserMat,
      0.42,
      foot,
    );
    l.pivot.position.set(side * 0.095, 0, 0);
    hips.add(l.pivot);
    return l;
  });

  // ---- animation ----
  let phase = 0;
  let time = 0;
  const blink = makeBlinker();
  const pose = new Map<THREE.Object3D, THREE.Euler>();
  const approach = (o: THREE.Object3D, x: number, y: number, z: number, k: number) => {
    let e = pose.get(o);
    if (!e) pose.set(o, (e = o.rotation.clone()));
    e.x += (x - e.x) * k;
    e.y += (y - e.y) * k;
    e.z += (z - e.z) * k;
    o.rotation.copy(e);
  };

  return {
    object: root,
    update(dt, s) {
      time += dt;
      const k = Math.min(1, dt * 9);
      const walking = s.action === "walk";
      if (walking) phase += dt * (5 + s.speed * 3);
      const sw = walking ? Math.sin(phase) : 0;
      const talk = s.action === "talk";

      // Legs: swing, knee bend on the back swing.
      legs.forEach((l, i) => {
        const dir = i === 0 ? 1 : -1;
        approach(l.pivot, walking ? -sw * dir * 0.55 : 0, 0, 0, k);
        const knee = walking
          ? Math.max(0, Math.sin(phase * dir + (dir > 0 ? 0 : Math.PI) - 1.2)) * 0.9
          : 0.04;
        approach(l.joint, knee, 0, 0, k);
      });

      // Hips bob while walking, breathing at rest.
      hips.position.y = 0.95 + (walking ? Math.abs(Math.cos(phase)) * 0.03 - 0.02 : 0);
      torso.scale.set(1, 1 + Math.sin(time * 1.6) * 0.006, 1);
      approach(torso, walking ? 0.05 : 0, walking ? sw * 0.08 : Math.sin(time * 0.5) * 0.04, 0, k);

      // Arms: counter-swing when walking, explaining gestures when talking.
      arms.forEach((a, i) => {
        const side = i === 0 ? -1 : 1;
        if (walking) {
          approach(a.pivot, sw * side * 0.45, 0, side * 0.08, k);
          approach(a.joint, -0.25, 0, 0, k);
        } else if (talk && side === 1) {
          approach(
            a.pivot,
            -0.7 - Math.sin(time * 2.1) * 0.25 - s.mouth * 0.15,
            0,
            0.25 + Math.sin(time * 1.3) * 0.1,
            k,
          );
          approach(a.joint, -1.0 - Math.sin(time * 2.6) * 0.2, 0, 0, k);
        } else if (talk) {
          approach(a.pivot, -0.25 - Math.max(0, Math.sin(time * 0.8)) * 0.3, 0, -0.18, k);
          approach(a.joint, -0.5, 0, 0, k);
        } else {
          approach(a.pivot, 0, 0, side * 0.1, k);
          approach(a.joint, -0.12, 0, 0, k);
        }
      });

      // Head: nods while talking, looks around a little at rest.
      approach(
        head,
        talk
          ? Math.sin(time * 3.2) * 0.05 * (0.4 + s.mouth) - 0.03
          : walking
            ? 0.03
            : Math.sin(time * 0.7) * 0.03,
        talk ? Math.sin(time * 0.9) * 0.12 : Math.sin(time * 0.4) * 0.15,
        talk ? Math.sin(time * 1.4) * 0.05 : 0,
        k,
      );

      // Face.
      mouth.scale.y = 0.18 + s.mouth * 0.75;
      lips.scale.y = 0.25 + s.mouth * 0.8;
      const b = blink(dt);
      eyes.forEach((e) => (e.scale.y = 1 - b * 0.9));
    },
    dispose() {
      disposeTree(root);
    },
  };
}
