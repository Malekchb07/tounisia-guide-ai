import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

/**
 * The two virtual guides. Their layers live in public/avatars/ and are built
 * by scripts/build-guide-avatars.py; the coordinates below are in the layers'
 * frame (920 x 1150) and come from that script's printed config.
 */
export type GuideId = "yasmine" | "youssef";

export type GuideConfig = {
  id: GuideId;
  name: string;
  gender: "female" | "male";
  /** Corners of the lip line and its lowest point, where the jaw opens. */
  mouth: { left: [number, number]; right: [number, number]; centerY: number };
  eyes: Array<{ cx: number; cy: number; rx: number; ry: number; lid: string }>;
  armPivot: [number, number];
  /** Speech pitch for browser voices. */
  pitch: number;
};

export const GUIDE_FRAME = { w: 920, h: 1150 };

export const GUIDES: Record<GuideId, GuideConfig> = {
  yasmine: {
    id: "yasmine",
    name: "Yasmine",
    gender: "female",
    mouth: { left: [546, 317], right: [629, 315], centerY: 331 },
    eyes: [
      { cx: 541, cy: 245, rx: 24, ry: 14, lid: "#945339" },
      { cx: 635, cy: 245, rx: 24, ry: 14, lid: "#9b573b" },
    ],
    armPivot: [212, 642],
    pitch: 1.05,
  },
  youssef: {
    id: "youssef",
    name: "Youssef",
    gender: "male",
    mouth: { left: [549, 317], right: [629, 315], centerY: 329 },
    eyes: [
      { cx: 546, cy: 242, rx: 22, ry: 12, lid: "#bf7a58" },
      { cx: 632, cy: 242, rx: 22, ry: 12, lid: "#b77052" },
    ],
    armPivot: [212, 642],
    pitch: 0.92,
  },
};

export const GUIDE_IDS = Object.keys(GUIDES) as GuideId[];

type Ctx = { guide: GuideConfig; setGuide: (id: GuideId) => void };
const GuideContext = createContext<Ctx | null>(null);

export function GuideProvider({ children }: { children: ReactNode }) {
  const [id, setId] = useState<GuideId>("yasmine");
  useEffect(() => {
    const stored = typeof window !== "undefined" ? localStorage.getItem("guide") : null;
    if (stored && stored in GUIDES) setId(stored as GuideId);
  }, []);
  const setGuide = (next: GuideId) => {
    setId(next);
    if (typeof window !== "undefined") localStorage.setItem("guide", next);
  };
  return (
    <GuideContext.Provider value={{ guide: GUIDES[id], setGuide }}>
      {children}
    </GuideContext.Provider>
  );
}

export function useGuide() {
  const c = useContext(GuideContext);
  if (!c) throw new Error("useGuide must be used inside GuideProvider");
  return c;
}
