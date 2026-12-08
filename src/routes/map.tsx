import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { LeafletMap } from "@/components/LeafletMap";
import { listLocations, type LocationCategory, type LocationRow } from "@/lib/locations.functions";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/map")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "Interactive Map — TourGuide AI" },
      { name: "description", content: "Interactive map of Djerba and Medenine: filter monuments, museums, beaches, hotels and restaurants, and open each place's guide." },
      { property: "og:title", content: "Interactive Map — TourGuide AI" },
      { property: "og:description", content: "Browse tourist places across Djerba and Medenine on an interactive, filterable map." },
    ],
    links: [
      { rel: "canonical", href: "https://tounisia-guide-ai.lovable.app/map" },
    ],
  }),
  component: MapPage,
});

const CATS: LocationCategory[] = [
  "museum",
  "historical_site",
  "monument",
  "beach",
  "hotel",
  "restaurant",
  "cultural_center",
];

function MapPage() {
  const { t } = useI18n();
  const list = useServerFn(listLocations);
  const { data, isLoading } = useQuery({ queryKey: ["locations"], queryFn: () => list() });
  const [cat, setCat] = useState<LocationCategory | "all">("all");
  const navigate = useNavigate();

  const filtered = useMemo(() => {
    const items = data ?? [];
    return cat === "all" ? items : items.filter((l) => l.category === cat);
  }, [data, cat]);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-4">
      <div className="flex gap-2 overflow-x-auto pb-1">
        <Chip active={cat === "all"} onClick={() => setCat("all")}>{t("all")}</Chip>
        {CATS.map((c) => (
          <Chip key={c} active={cat === c} onClick={() => setCat(c)}>{t(c)}</Chip>
        ))}
      </div>

      <div className="h-[58dvh] overflow-hidden rounded-3xl shadow-soft">
        {isLoading ? (
          <div className="flex h-full items-center justify-center text-muted-foreground">{t("loading")}</div>
        ) : (
          <LeafletMap
            locations={filtered}
            onSelect={(loc: LocationRow) => navigate({ to: "/location/$slug", params: { slug: loc.slug } })}
          />
        )}
      </div>

      <ul className="grid grid-cols-1 gap-2">
        {filtered.map((loc) => (
          <li key={loc.id}>
            <button
              type="button"
              onClick={() => navigate({ to: "/location/$slug", params: { slug: loc.slug } })}
              className="flex w-full items-center justify-between rounded-2xl border border-border bg-card px-4 py-3 text-left shadow-soft transition hover:border-primary"
            >
              <div>
                <p className="font-medium">{loc.title}</p>
                <p className="text-xs text-muted-foreground">{t(loc.category)} • {loc.city}</p>
              </div>
              <span className="text-xs text-muted-foreground">→</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Chip({ active, children, onClick }: { active: boolean; children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`whitespace-nowrap rounded-full border px-3.5 py-1.5 text-sm transition ${
        active
          ? "border-primary bg-primary text-primary-foreground shadow-warm"
          : "border-border bg-card text-foreground hover:border-accent"
      }`}
    >
      {children}
    </button>
  );
}
