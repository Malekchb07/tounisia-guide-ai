import { useEffect, useId, useRef } from "react";
import { GUIDE_FRAME, type GuideConfig } from "@/lib/guides";

/**
 * Animated guide built from the illustrated character in layers:
 *   arm  – the raised forearm and hand, rotated around the sleeve cuff
 *   base – the figure with the forearm cut out
 *   jaw  – lower lip and chin, dropped to open the mouth (lip-sync)
 * plus a vector mouth interior shown in the gap and vector eyelids for blinks.
 *
 * The parent drives the mouth opening; blinking, breathing, body sway and the
 * hand gesture run in a requestAnimationFrame loop that writes SVG attributes
 * directly, so the animation costs no React renders.
 */

export type MouthShape = { y: number; x: number };

type Props = {
  guide: GuideConfig;
  mouth: MouthShape;
  speaking: boolean;
  className?: string;
};

const { w: W, h: H } = GUIDE_FRAME;
const MAX_JAW_DROP = 22; // frame units at a fully open mouth

// Studs on the blue Djerbian door, in the door's own 240 x 300 space.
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

const f = (n: number) => n.toFixed(2);

export function GuideFigure({ guide, mouth, speaking, className }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const id = (name: string) => `g${uid}-${name}`;

  const bodyRef = useRef<SVGGElement>(null);
  const armRef = useRef<SVGImageElement>(null);
  const lidRefs = useRef<Array<SVGRectElement | null>>([]);
  const lashRefs = useRef<Array<SVGLineElement | null>>([]);
  const auraRef = useRef<SVGCircleElement>(null);

  const speakingRef = useRef(speaking);
  const mouthRef = useRef(mouth);
  speakingRef.current = speaking;
  mouthRef.current = mouth;

  useEffect(() => {
    if (typeof window === "undefined") return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const amp = reduced ? 0.3 : 1;
    const [px, py] = guide.armPivot;

    let raf = 0;
    const t0 = performance.now();
    let level = 0;
    let nextBlink = t0 + 1200 + Math.random() * 2500;
    let blinkStart = -1;

    const loop = (now: number) => {
      const t = (now - t0) / 1000;
      const talking = speakingRef.current;
      level += ((talking ? mouthRef.current.y : 0) - level) * 0.15;

      // Blink (0 = open, 1 = closed), with an occasional double blink.
      let closed = 0;
      if (blinkStart < 0 && now >= nextBlink) blinkStart = now;
      if (blinkStart >= 0) {
        const p = (now - blinkStart) / 170;
        if (p >= 1) {
          blinkStart = -1;
          nextBlink = now + (Math.random() < 0.15 ? 200 : 2400 + Math.random() * 3600);
        } else {
          closed = 1 - Math.abs(1 - 2 * p);
        }
      }
      guide.eyes.forEach((e, i) => {
        const hgt = 2 * e.ry * closed;
        lidRefs.current[i]?.setAttribute("height", f(hgt));
        const lash = lashRefs.current[i];
        if (lash) {
          const y = f(e.cy - e.ry + hgt);
          lash.setAttribute("y1", y);
          lash.setAttribute("y2", y);
          lash.setAttribute("opacity", closed > 0.08 ? "1" : "0");
        }
      });

      // Body: breathing, gentle sway, and a small lift with speech energy.
      const breath = 1 + Math.sin(t * 1.5) * 0.004 * Math.max(amp, 0.5);
      const sway = (Math.sin(t * 0.6) * 0.5 + (talking ? Math.sin(t * 1.7) * 0.5 : 0)) * amp;
      const lift = talking ? (-level * 5 + Math.sin(t * 3) * 1.5) * amp : 0;
      bodyRef.current?.setAttribute(
        "transform",
        `translate(0 ${f(lift)}) rotate(${f(sway)} ${W / 2} ${H}) translate(0 ${H}) scale(1 ${breath.toFixed(4)}) translate(0 ${-H})`,
      );

      // Raised hand: explains while speaking, a slow wave at rest.
      const arm = talking
        ? (Math.sin(t * 2.3) * 6 + Math.sin(t * 0.9) * 3 - level * 4) * amp
        : Math.sin(t * 0.7) * 2 * amp;
      armRef.current?.setAttribute("transform", `rotate(${f(arm)} ${px} ${py})`);

      if (auraRef.current) {
        auraRef.current.setAttribute("opacity", f(talking ? 0.35 + level * 0.3 : 0.15));
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [guide]);

  // ---- Mouth (driven by the parent's lip-sync) ----
  const drop = speaking ? Math.max(0, Math.min(1, mouth.y)) * MAX_JAW_DROP : 0;
  const [lx, ly] = guide.mouth.left;
  const [rx, ry] = guide.mouth.right;
  const cx = (lx + rx) / 2;
  const ctrl = 2 * guide.mouth.centerY - (ly + ry) / 2;
  const interior =
    `M${lx} ${ly} Q${f(cx)} ${f(ctrl)} ${rx} ${ry} ` +
    `L${f(rx - 3)} ${f(ry + drop * 0.6)} Q${f(cx)} ${f(ctrl + drop + 8)} ${f(lx + 3)} ${f(ly + drop * 0.6)} Z`;

  const src = (layer: string) => `/avatars/${guide.id}-${layer}.webp`;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={className}
      role="img"
      aria-label={guide.name}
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
        <radialGradient id={id("mouth")} cx="0.5" cy="0.2" r="0.8">
          <stop offset="0" stopColor="#6b1e1e" />
          <stop offset="1" stopColor="#2a0808" />
        </radialGradient>
        <clipPath id={id("frame")}>
          <path
            d="M14 300 L14 120 A106 106 0 0 1 226 120 L226 300 Z"
            transform={`scale(${W / 240})`}
          />
        </clipPath>
        {guide.eyes.map((e, i) => (
          <clipPath key={i} id={id(`eye${i}`)}>
            <ellipse cx={e.cx} cy={e.cy} rx={e.rx} ry={e.ry} />
          </clipPath>
        ))}
      </defs>

      {/* Djerbian blue door with white frame and studs */}
      <g transform={`scale(${W / 240})`}>
        <path d="M14 300 L14 120 A106 106 0 0 1 226 120 L226 300 Z" fill="#f7f1e3" />
        <path d="M22 300 L22 120 A98 98 0 0 1 218 120 L218 300 Z" fill={`url(#${id("door")})`} />
        {DOOR_STUDS.map(([x, y], i) => (
          <circle key={i} cx={f(x)} cy={f(y)} r="2.2" fill="#dfe8f5" opacity="0.85" />
        ))}
      </g>

      <g clipPath={`url(#${id("frame")})`}>
        <circle
          ref={auraRef}
          cx={W / 2}
          cy={H * 0.42}
          r={W * 0.45}
          fill={`url(#${id("aura")})`}
          opacity="0.15"
        />
        <g ref={bodyRef}>
          <image ref={armRef} href={src("arm")} width={W} height={H} />
          <image href={src("base")} width={W} height={H} />
          {drop > 0.5 && (
            <>
              <path d={interior} fill={`url(#${id("mouth")})`} />
              {drop > 9 && (
                <ellipse
                  cx={f(cx)}
                  cy={f(guide.mouth.centerY + drop * 0.75)}
                  rx={f((rx - lx) * 0.22)}
                  ry={f(drop * 0.22)}
                  fill="#b14d48"
                  opacity="0.9"
                />
              )}
            </>
          )}
          <image href={src("jaw")} width={W} height={H} transform={`translate(0 ${f(drop)})`} />
          {guide.eyes.map((e, i) => (
            <g key={i}>
              <g clipPath={`url(#${id(`eye${i}`)})`}>
                <rect
                  ref={(el) => {
                    lidRefs.current[i] = el;
                  }}
                  x={e.cx - e.rx}
                  y={e.cy - e.ry}
                  width={e.rx * 2}
                  height="0"
                  fill={e.lid}
                />
              </g>
              <line
                ref={(el) => {
                  lashRefs.current[i] = el;
                }}
                x1={e.cx - e.rx * 0.85}
                x2={e.cx + e.rx * 0.85}
                y1={e.cy - e.ry}
                y2={e.cy - e.ry}
                stroke="#1a0f0a"
                strokeWidth="3.5"
                strokeLinecap="round"
                opacity="0"
              />
            </g>
          ))}
        </g>
      </g>
    </svg>
  );
}
