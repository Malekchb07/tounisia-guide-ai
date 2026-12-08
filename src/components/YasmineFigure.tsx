import { useEffect, useId, useRef } from "react";

/**
 * Yasmine — illustrated half-body guide dressed in traditional clothing from
 * Djerba / southern Tunisia:
 *  - the tall straw hat (mdhalla) worn by Djerbian women, with a red band
 *  - a white head scarf with red and gold edging (takrita / bakhnoug style)
 *  - a red striped draped dress (melia / hrem) held by two silver-gold
 *    fibulae (khlala) linked by a chain carrying a khomsa pendant
 *  - a forehead band of coins (assaba), crescent earrings, a jasmine
 *    machmoum behind the ear, a small Amazigh chin tattoo and henna on the palm
 *
 * The parent drives the mouth (lip-sync); this component adds the "living"
 * motion on its own: blinking, gaze, breathing, head movement, eyebrow lifts
 * and a hand gesture while speaking. Motion is written straight to SVG
 * attributes from a requestAnimationFrame loop so it costs no React renders.
 */

export type MouthShape = { y: number; x: number };

type Props = {
  mouth: MouthShape;
  speaking: boolean;
  className?: string;
};

const W = 240;
const H = 300;

// Studs on the blue Djerbian door behind Yasmine (computed once).
const DOOR_STUDS: Array<[number, number]> = (() => {
  const pts: Array<[number, number]> = [];
  for (let a = 180; a <= 360; a += 15) {
    const r = (a * Math.PI) / 180;
    pts.push([120 + Math.cos(r) * 86, 120 + Math.sin(r) * 86]);
  }
  for (let y = 140; y <= 290; y += 18) {
    pts.push([34, y]);
    pts.push([206, y]);
  }
  return pts;
})();

// Coins of the forehead band, following the curve of the scarf edge.
const COINS: Array<[number, number]> = (() => {
  const pts: Array<[number, number]> = [];
  for (let x = 92; x <= 148; x += 7) {
    const k = (x - 120) / 36;
    pts.push([x, 121 + k * k * 9]);
  }
  return pts;
})();

const f = (n: number) => n.toFixed(2);

export function YasmineFigure({ mouth, speaking, className }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const id = (name: string) => `y${uid}-${name}`;

  const headRef = useRef<SVGGElement>(null);
  const torsoRef = useRef<SVGGElement>(null);
  const armRef = useRef<SVGGElement>(null);
  const browsRef = useRef<SVGGElement>(null);
  const lidLRef = useRef<SVGGElement>(null);
  const lidRRef = useRef<SVGGElement>(null);
  const pupilLRef = useRef<SVGGElement>(null);
  const pupilRRef = useRef<SVGGElement>(null);
  const auraRef = useRef<SVGCircleElement>(null);

  // Latest speech values for the animation loop, without restarting it.
  const speakingRef = useRef(speaking);
  const mouthRef = useRef(mouth);
  speakingRef.current = speaking;
  mouthRef.current = mouth;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const amp = reduced ? 0.3 : 1;

    let raf = 0;
    const t0 = performance.now();
    let level = 0; // smoothed speech energy 0..1
    let nextBlink = t0 + 1500 + Math.random() * 2500;
    let blinkStart = -1;
    let gaze = { x: 0, y: 0 };
    let gazeTarget = { x: 0, y: 0 };
    let nextGaze = t0 + 1200;
    let browLift = 0;
    let nextBrowAccent = t0 + 900;
    let browAccentUntil = 0;

    const loop = (now: number) => {
      const t = (now - t0) / 1000;
      const talking = speakingRef.current;
      const target = talking ? mouthRef.current.y : 0;
      level += (target - level) * 0.18;

      // Blink: quick close/open, occasionally a double blink.
      if (blinkStart < 0 && now >= nextBlink) blinkStart = now;
      let lid = 1;
      if (blinkStart >= 0) {
        const p = (now - blinkStart) / 150;
        if (p >= 1) {
          blinkStart = -1;
          nextBlink = now + (Math.random() < 0.15 ? 180 : 2200 + Math.random() * 3800);
        } else {
          lid = 0.08 + 0.92 * Math.abs(1 - 2 * p);
        }
      }

      // Gaze: small saccades; mostly looks at the visitor while talking.
      if (now >= nextGaze) {
        const spread = talking ? 0.6 : 1.6;
        gazeTarget = {
          x: (Math.random() - 0.5) * 2 * spread,
          y: (Math.random() - 0.5) * spread * 0.8,
        };
        nextGaze = now + (talking ? 1400 : 900) + Math.random() * 2600;
      }
      gaze = {
        x: gaze.x + (gazeTarget.x - gaze.x) * 0.25,
        y: gaze.y + (gazeTarget.y - gaze.y) * 0.25,
      };

      // Eyebrows: follow speech energy, with occasional expressive lifts.
      if (talking && now >= nextBrowAccent) {
        browAccentUntil = now + 380;
        nextBrowAccent = now + 1800 + Math.random() * 2600;
      }
      const browTarget = talking ? level * 1.6 + (now < browAccentUntil ? 2.4 : 0) : 0;
      browLift += (browTarget - browLift) * 0.2;

      // Head: gentle idle sway; livelier nods and tilts while speaking.
      const tilt =
        (Math.sin(t * 0.7) * 1.6 +
          (talking ? Math.sin(t * 1.9) * 2.4 + Math.sin(t * 3.7) * 0.8 : 0)) *
        amp;
      const nod = talking
        ? (-level * 2 + Math.sin(t * 3.1) * 0.7) * amp
        : Math.sin(t * 0.9) * 0.6 * amp;
      const turn = talking ? Math.sin(t * 1.3) * 1.2 * amp : Math.sin(t * 0.45) * 0.8 * amp;

      // Breathing: chest rises a little.
      const breath = 1 + Math.sin(t * 1.5) * 0.008 * Math.max(amp, 0.5);

      // Hand: presents / explains while speaking, rests otherwise.
      const arm = talking
        ? (Math.sin(t * 2.2) * 7 + Math.sin(t * 0.9) * 4 - level * 6) * amp
        : (Math.sin(t * 0.6) * 1.5 + 4) * amp;

      headRef.current?.setAttribute(
        "transform",
        `translate(${f(turn)} ${f(nod)}) rotate(${f(tilt)} 120 220)`,
      );
      torsoRef.current?.setAttribute(
        "transform",
        `translate(0 300) scale(1 ${breath.toFixed(4)}) translate(0 -300)`,
      );
      armRef.current?.setAttribute("transform", `rotate(${f(arm)} 206 300)`);
      browsRef.current?.setAttribute("transform", `translate(0 ${f(-browLift)})`);
      lidLRef.current?.setAttribute("transform", `scale(1 ${lid.toFixed(3)})`);
      lidRRef.current?.setAttribute("transform", `scale(1 ${lid.toFixed(3)})`);
      const pupil = `translate(${f(gaze.x)} ${f(gaze.y)})`;
      pupilLRef.current?.setAttribute("transform", pupil);
      pupilRRef.current?.setAttribute("transform", pupil);
      if (auraRef.current) {
        auraRef.current.setAttribute("opacity", f(talking ? 0.35 + level * 0.35 : 0.18));
        auraRef.current.setAttribute("r", f(talking ? 104 + level * 8 : 100));
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // ---- Mouth geometry (driven by the parent's lip-sync) ----
  const cx = 120;
  const cy = 172;
  const open = speaking ? Math.max(0, Math.min(1, mouth.y)) * 7 : 0; // vertical opening
  const half = speaking ? 8 + Math.max(0, Math.min(1, mouth.x)) * 4.5 : 9.5; // half width
  const smile = speaking ? 0.6 : 1.8; // resting smile lifts the corners
  const lowerY = cy + open * 1.3;
  const jaw = open * 0.55;

  const mouthOpening = `M${f(cx - half)} ${f(cy - smile)} Q${f(cx)} ${f(cy - 1.5 - open * 0.25)} ${f(cx + half)} ${f(cy - smile)} Q${f(cx)} ${f(lowerY + 1.2)} ${f(cx - half)} ${f(cy - smile)} Z`;
  const upperLip = `M${f(cx - half - 1.2)} ${f(cy - smile)} Q${f(cx - half * 0.5)} ${f(cy - 4.2 - open * 0.2)} ${f(cx)} ${f(cy - 2.6 - open * 0.25)} Q${f(cx + half * 0.5)} ${f(cy - 4.2 - open * 0.2)} ${f(cx + half + 1.2)} ${f(cy - smile)} Q${f(cx)} ${f(cy - 0.6 - open * 0.25)} ${f(cx - half - 1.2)} ${f(cy - smile)} Z`;
  const lowerLip = `M${f(cx - half - 1.2)} ${f(cy - smile)} Q${f(cx)} ${f(lowerY + 5.2)} ${f(cx + half + 1.2)} ${f(cy - smile)} Q${f(cx)} ${f(lowerY + 1.4)} ${f(cx - half - 1.2)} ${f(cy - smile)} Z`;
  const chinY = 196 + jaw;
  const facePath = `M86 142 C86 112, 154 112, 154 142 C154 ${f(170 + jaw * 0.5)}, 140 ${f(chinY)}, 120 ${f(chinY)} C100 ${f(chinY)}, 86 ${f(170 + jaw * 0.5)}, 86 142 Z`;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={className}
      aria-hidden
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={id("door")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2f78c4" />
          <stop offset="1" stopColor="#123f78" />
        </linearGradient>
        <radialGradient id={id("aura")} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffe3a3" />
          <stop offset="1" stopColor="#ffe3a3" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id("skin")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#efc7a2" />
          <stop offset="1" stopColor="#d9a47c" />
        </linearGradient>
        <linearGradient id={id("melia")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c8323a" />
          <stop offset="1" stopColor="#7e1620" />
        </linearGradient>
        <pattern
          id={id("stripes")}
          width="16"
          height="16"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(8)"
        >
          <rect x="0" width="2" height="16" fill="#f1c24b" opacity="0.85" />
          <rect x="5" width="1.2" height="16" fill="#fff6e6" opacity="0.7" />
          <rect x="10" width="1" height="16" fill="#2a0c10" opacity="0.35" />
        </pattern>
        <linearGradient id={id("scarf")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fffaf1" />
          <stop offset="1" stopColor="#e9dcc6" />
        </linearGradient>
        <linearGradient id={id("straw")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f3d98f" />
          <stop offset="1" stopColor="#c99b47" />
        </linearGradient>
        <linearGradient id={id("gold")} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe9a6" />
          <stop offset="0.5" stopColor="#e0b23f" />
          <stop offset="1" stopColor="#a87818" />
        </linearGradient>
        <clipPath id={id("frame")}>
          <path d="M14 300 L14 120 A106 106 0 0 1 226 120 L226 300 Z" />
        </clipPath>
      </defs>

      {/* Djerbian blue door with white frame and studs */}
      <path d="M14 300 L14 120 A106 106 0 0 1 226 120 L226 300 Z" fill="#f7f1e3" />
      <path d="M22 300 L22 120 A98 98 0 0 1 218 120 L218 300 Z" fill={`url(#${id("door")})`} />
      {DOOR_STUDS.map(([x, y], i) => (
        <circle key={i} cx={f(x)} cy={f(y)} r="2.2" fill="#dfe8f5" opacity="0.85" />
      ))}

      <g clipPath={`url(#${id("frame")})`}>
        <circle
          ref={auraRef}
          cx="120"
          cy="150"
          r="100"
          fill={`url(#${id("aura")})`}
          opacity="0.18"
        />

        {/* ---------- Torso: melia dress, fibulae, chain, khomsa ---------- */}
        <g ref={torsoRef}>
          <path
            d="M24 304 C26 256, 58 226, 100 216 L140 216 C182 226, 214 256, 216 304 Z"
            fill={`url(#${id("melia")})`}
          />
          <path
            d="M24 304 C26 256, 58 226, 100 216 L140 216 C182 226, 214 256, 216 304 Z"
            fill={`url(#${id("stripes")})`}
            opacity="0.55"
          />
          {/* embroidered border of the drape */}
          <path
            d="M60 304 C66 270, 84 248, 104 236 M180 304 C174 270, 156 248, 136 236"
            stroke={`url(#${id("gold")})`}
            strokeWidth="4"
            fill="none"
          />
          <path
            d="M60 304 C66 270, 84 248, 104 236 M180 304 C174 270, 156 248, 136 236"
            stroke="#7e1620"
            strokeWidth="1"
            strokeDasharray="2 3"
            fill="none"
          />
          {/* chain between the two fibulae */}
          <path
            d="M74 240 Q120 292 166 240"
            stroke={`url(#${id("gold")})`}
            strokeWidth="1.6"
            strokeDasharray="3 1.5"
            fill="none"
          />
          <path d="M80 246 Q120 284 160 246" stroke="#e0b23f" strokeWidth="0.9" fill="none" />
          {/* fibulae (khlala) */}
          {[74, 166].map((x) => (
            <g key={x} transform={`translate(${x} 238)`}>
              <circle r="8" fill={`url(#${id("gold")})`} stroke="#8a6212" strokeWidth="0.8" />
              <circle r="4.5" fill="none" stroke="#8a6212" strokeWidth="0.8" />
              <circle r="1.8" fill="#2f78c4" />
              <path d="M0 -8 L0 -18" stroke="#c9a03a" strokeWidth="1.6" strokeLinecap="round" />
            </g>
          ))}
          {/* khomsa (hand of Fatima) pendant */}
          <g transform="translate(120 268)">
            <path d="M0 -6 L0 -1" stroke="#c9a03a" strokeWidth="1" />
            <path
              d="M-6 4 L-6 -1 Q-6 -3 -4.5 -3 Q-3 -3 -3 -1 L-3 -3.5 Q-3 -5.5 -1.5 -5.5 Q0 -5.5 0 -3.5 Q0 -5.5 1.5 -5.5 Q3 -5.5 3 -3.5 L3 -1 Q3 -3 4.5 -3 Q6 -3 6 -1 L6 4 Q6 10 0 11 Q-6 10 -6 4 Z"
              fill={`url(#${id("gold")})`}
              stroke="#8a6212"
              strokeWidth="0.6"
            />
            <circle cy="4.5" r="1.8" fill="#2f78c4" />
          </g>
        </g>

        {/* ---------- Head group (moves as a whole) ---------- */}
        <g ref={headRef}>
          {/* scarf behind the face, falling on the shoulders */}
          <path
            d="M70 120 C66 86, 174 86, 170 120 L178 200 C182 228, 152 240, 120 240 C88 240, 58 228, 62 200 Z"
            fill={`url(#${id("scarf")})`}
            stroke="#b3262e"
            strokeWidth="3"
          />
          <path
            d="M76 124 C73 96, 167 96, 164 124 L171 200 C174 222, 150 233, 120 233 C90 233, 66 222, 69 200 Z"
            fill="none"
            stroke="#e0b23f"
            strokeWidth="1.2"
            strokeDasharray="4 2"
          />
          {/* folds */}
          <path
            d="M74 170 Q80 205 96 228 M166 170 Q160 205 144 228"
            stroke="#d8c8ae"
            strokeWidth="1.5"
            fill="none"
          />

          {/* face */}
          <path d={facePath} fill={`url(#${id("skin")})`} />
          {/* hair line under the scarf */}
          <path d="M88 134 C96 118, 144 118, 152 134 C144 126, 96 126, 88 134 Z" fill="#2a1810" />
          {/* front fold of the scarf framing the face */}
          <path
            d="M82 134 C84 100, 156 100, 158 134 C150 116, 90 116, 82 134 Z"
            fill={`url(#${id("scarf")})`}
            stroke="#b3262e"
            strokeWidth="1.4"
          />
          {/* assaba: coin band on the forehead */}
          <path d="M88 126 Q120 112 152 126" stroke="#c9a03a" strokeWidth="1" fill="none" />
          {COINS.map(([x, y], i) => (
            <circle
              key={i}
              cx={f(x)}
              cy={f(y)}
              r="2.3"
              fill={`url(#${id("gold")})`}
              stroke="#8a6212"
              strokeWidth="0.4"
            />
          ))}

          {/* hat shadow on the forehead */}
          <ellipse cx="120" cy="131" rx="30" ry="4" fill="#5a2e14" opacity="0.12" />

          {/* eyebrows */}
          <g ref={browsRef}>
            <path
              d="M96 139 Q105 133 115 137"
              stroke="#2a1810"
              strokeWidth="2.6"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M125 137 Q135 133 144 139"
              stroke="#2a1810"
              strokeWidth="2.6"
              strokeLinecap="round"
              fill="none"
            />
          </g>

          {/* eyes with kohl */}
          {(
            [
              [106, 148, lidLRef, pupilLRef, -1],
              [134, 148, lidRRef, pupilRRef, 1],
            ] as const
          ).map(([ex, ey, lidRef, pupilRef, side]) => (
            <g key={ex} transform={`translate(${ex} ${ey})`}>
              <g ref={lidRef}>
                <path d="M-9 0 Q0 -6.5 9 0 Q0 5.5 -9 0 Z" fill="#fffdf8" />
                <g ref={pupilRef}>
                  <circle r="4.3" fill="#4a2a16" />
                  <circle r="2.1" fill="#120a05" />
                  <circle cx="-1.4" cy="-1.5" r="1.1" fill="#fff" />
                </g>
                <path
                  d="M-9.6 0.3 Q0 -7 9.6 0.3 L12.5 -2.2"
                  stroke="#1b120c"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  fill="none"
                  transform={side < 0 ? "scale(-1 1)" : undefined}
                />
                <path
                  d="M-8 1.6 Q0 5.2 8 1.6"
                  stroke="#1b120c"
                  strokeWidth="0.7"
                  fill="none"
                  opacity="0.7"
                />
              </g>
            </g>
          ))}

          {/* nose */}
          <path
            d="M120 152 Q117.5 162 114.5 166 Q119 169.5 124.5 166"
            stroke="#b07f5c"
            strokeWidth="1.4"
            strokeLinecap="round"
            fill="none"
          />

          {/* cheeks */}
          <circle cx="99" cy="166" r="7" fill="#e2806e" opacity="0.28" />
          <circle cx="141" cy="166" r="7" fill="#e2806e" opacity="0.28" />

          {/* mouth (lip-synced) */}
          <path d={mouthOpening} fill="#4e1212" />
          {open > 1.6 && (
            <ellipse
              cx={cx}
              cy={f(cy - 0.6 + open * 0.12)}
              rx={f(half * 0.62)}
              ry={f(Math.min(2, open * 0.28))}
              fill="#fbf6ef"
            />
          )}
          {open > 3.5 && (
            <ellipse
              cx={cx}
              cy={f(cy + open * 0.95)}
              rx={f(half * 0.5)}
              ry={f(open * 0.3)}
              fill="#c0504a"
            />
          )}
          <path d={upperLip} fill="#b2444a" />
          <path d={lowerLip} fill="#c25656" />

          {/* Amazigh chin tattoo, moves with the jaw */}
          <g transform={`translate(0 ${f(jaw)})`} fill="#3d5878" opacity="0.5">
            <circle cx="120" cy="186" r="0.9" />
            <circle cx="120" cy="189.5" r="0.9" />
            <circle cx="116.8" cy="188" r="0.8" />
            <circle cx="123.2" cy="188" r="0.8" />
          </g>

          {/* crescent earrings */}
          {[82, 158].map((x) => (
            <g key={x} transform={`translate(${x} 170)`}>
              <path
                d="M-6 0 A6 6 0 1 0 6 0"
                stroke={`url(#${id("gold")})`}
                strokeWidth="2"
                fill="none"
              />
              <circle cx="0" cy="8.5" r="1.6" fill="#e0b23f" />
              <circle cx="-4.4" cy="6" r="1.1" fill="#b3262e" />
              <circle cx="4.4" cy="6" r="1.1" fill="#b3262e" />
            </g>
          ))}

          {/* jasmine machmoum tucked behind the ear */}
          <g transform="translate(160 128)">
            <path d="M0 0 L-6 14" stroke="#5f7d3a" strokeWidth="1.2" />
            {[
              [0, 0],
              [5, -3],
              [-4, -4],
              [3, 4],
              [-5, 3],
            ].map(([x, y], i) => (
              <g key={i} transform={`translate(${x} ${y})`}>
                {[0, 72, 144, 216, 288].map((a) => (
                  <ellipse
                    key={a}
                    cx="0"
                    cy="-1.8"
                    rx="1.1"
                    ry="1.9"
                    fill="#ffffff"
                    stroke="#e8e0d0"
                    strokeWidth="0.3"
                    transform={`rotate(${a})`}
                  />
                ))}
                <circle r="0.7" fill="#f2cf5b" />
              </g>
            ))}
          </g>

          {/* Djerbian straw hat (mdhalla) */}
          <g transform="translate(0 6)">
            <ellipse
              cx="120"
              cy="98"
              rx="84"
              ry="15"
              fill={`url(#${id("straw")})`}
              stroke="#a77c34"
              strokeWidth="1"
            />
            <ellipse cx="120" cy="101" rx="70" ry="9" fill="#8b6428" opacity="0.25" />
            {[0, 1, 2, 3].map((i) => (
              <ellipse
                key={i}
                cx="120"
                cy="98"
                rx={46 + i * 10}
                ry={8 + i * 1.6}
                fill="none"
                stroke="#b58c43"
                strokeWidth="0.6"
                opacity="0.55"
              />
            ))}
            <path
              d="M88 99 L97 40 Q120 31 143 40 L152 99 Q120 106 88 99 Z"
              fill={`url(#${id("straw")})`}
              stroke="#a77c34"
              strokeWidth="1"
            />
            {[50, 60, 70, 80].map((y) => {
              const k = (y - 40) / 59;
              const hw = 23 + k * 9;
              return (
                <path
                  key={y}
                  d={`M${f(120 - hw)} ${y} Q120 ${y + 4} ${f(120 + hw)} ${y}`}
                  stroke="#b58c43"
                  strokeWidth="0.7"
                  fill="none"
                  opacity="0.6"
                />
              );
            })}
            {/* hat band */}
            <path d="M90 86 Q120 93 150 86 L151.5 95 Q120 102 88.5 95 Z" fill="#b3262e" />
            <path d="M90 90.5 Q120 97.5 150 90.5" stroke="#1d1d1d" strokeWidth="1.2" fill="none" />
            <path
              d="M89 88 Q120 95 151 88"
              stroke="#f1c24b"
              strokeWidth="0.6"
              fill="none"
              strokeDasharray="2 2"
            />
          </g>
        </g>

        {/* ---------- Gesturing hand with henna ---------- */}
        <g ref={armRef}>
          <path d="M184 306 L172 258 Q182 248 196 256 L222 306 Z" fill={`url(#${id("melia")})`} />
          <path
            d="M184 306 L172 258 Q182 248 196 256 L222 306 Z"
            fill={`url(#${id("stripes")})`}
            opacity="0.5"
          />
          <path
            d="M171 259 Q183 249 197 257"
            stroke={`url(#${id("gold")})`}
            strokeWidth="4"
            fill="none"
          />
          <g transform="translate(184 238) rotate(-12)">
            {/* fingers */}
            {[
              [-7, -13, 12],
              [-2.3, -16, 15],
              [2.4, -15.5, 14.5],
              [7, -12, 11.5],
            ].map(([x, y, h], i) => (
              <rect
                key={i}
                x={x - 2.3}
                y={y}
                width="4.6"
                height={h + 6}
                rx="2.3"
                fill="#e5b38d"
                stroke="#c48d66"
                strokeWidth="0.5"
              />
            ))}
            {/* palm */}
            <path
              d="M-10 -2 Q-11 12 -2 15 L4 15 Q11 12 10 -2 Q0 -6 -10 -2 Z"
              fill="#e7b690"
              stroke="#c48d66"
              strokeWidth="0.6"
            />
            {/* thumb */}
            <path
              d="M-9 3 Q-17 -2 -16 -8 Q-14 -10 -12 -7 L-7 0 Z"
              fill="#e5b38d"
              stroke="#c48d66"
              strokeWidth="0.5"
            />
            {/* henna */}
            <g stroke="#8a3b1c" strokeWidth="0.7" fill="none" opacity="0.8">
              <circle cx="0" cy="6" r="2.6" />
              <circle cx="0" cy="6" r="0.8" fill="#8a3b1c" />
              <path d="M-4 11 Q0 13.5 4 11" />
              <path d="M-7 -12 h4.6 M-2.3 -15 h4.6 M2.4 -14.5 h4.6 M4.7 -11 h4.6" />
            </g>
          </g>
        </g>
      </g>
    </svg>
  );
}
