import { GUIDE_IDS, GUIDES, useGuide } from "@/lib/guides";

// Head-and-shoulders thumbnail cut from the guide's base layer.
const THUMB = 64;
const IMG_W = (THUMB * 920) / 300; // ~300 frame units across the head
const HEAD = { x: 590, y: 255 };

export function GuideSelector() {
  const { guide, setGuide } = useGuide();
  return (
    <div className="grid grid-cols-2 gap-3">
      {GUIDE_IDS.map((id) => {
        const g = GUIDES[id];
        const active = g.id === guide.id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            onClick={() => setGuide(id)}
            className={`flex items-center gap-3 rounded-2xl border-2 px-3 py-2 text-left transition ${
              active
                ? "border-primary bg-primary/10 shadow-warm"
                : "border-border bg-card hover:border-accent"
            }`}
          >
            <span
              className="relative shrink-0 overflow-hidden rounded-full bg-[#1f5fa8]"
              style={{ width: THUMB, height: THUMB }}
            >
              <img
                src={`/avatars/${id}-base.webp`}
                alt=""
                className="absolute max-w-none"
                style={{
                  width: IMG_W,
                  left: THUMB / 2 - (HEAD.x * IMG_W) / 920,
                  top: THUMB / 2 - (HEAD.y * IMG_W) / 920,
                }}
              />
            </span>
            <span className="font-display text-lg font-semibold">{g.name}</span>
          </button>
        );
      })}
    </div>
  );
}
