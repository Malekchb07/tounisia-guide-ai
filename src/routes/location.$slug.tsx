import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { getLocationBySlug, listLocations } from "@/lib/locations.functions";
import { askAssistant } from "@/lib/assistant.functions";
import { useGuide } from "@/lib/guides";
import { Avatar } from "@/components/Avatar";
import { useI18n } from "@/lib/i18n";
import { ArrowLeft, Camera, Clock, MapPin, Send, Sparkles } from "lucide-react";

export const Route = createFileRoute("/location/$slug")({
  head: ({ params }) => {
    const name = params.slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    const title = `${name} — TourGuide AI`;
    const description = `Discover ${name} in Djerba & Medenine: history, opening hours, nearby places and a multilingual AI guide to answer your questions on the go.`;
    const url = `https://tounisia-guide-ai.lovable.app/location/${params.slug}`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: LocationPage,
});

function LocationPage() {
  const { slug } = Route.useParams();
  const { t, lang } = useI18n();
  const { guide } = useGuide();
  const navigate = useNavigate();
  const get = useServerFn(getLocationBySlug);
  const list = useServerFn(listLocations);
  const ask = useServerFn(askAssistant);

  const { data: loc, isLoading } = useQuery({
    queryKey: ["location", slug],
    queryFn: () => get({ data: { slug } }),
  });
  const { data: all } = useQuery({ queryKey: ["locations"], queryFn: () => list() });

  const [q, setQ] = useState("");
  const [thread, setThread] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [busy, setBusy] = useState(false);

  const narration = useMemo(() => {
    if (!loc) return "";
    return [loc.description, loc.historical_info].filter(Boolean).join(" ");
  }, [loc]);

  const nearby = useMemo(() => {
    if (!loc || !all) return [];
    return all
      .filter((l) => l.id !== loc.id)
      .map((l) => ({ l, d: dist(loc.latitude, loc.longitude, l.latitude, l.longitude) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 3)
      .map(({ l }) => l);
  }, [loc, all]);

  if (isLoading) return <div className="p-8 text-center text-muted-foreground">{t("loading")}</div>;
  if (!loc) return <div className="p-8 text-center text-muted-foreground">{t("notFound")}</div>;

  const onAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const question = q.trim();
    if (!question || busy) return;
    setBusy(true);
    setThread((p) => [...p, { role: "user", content: question }]);
    setQ("");
    try {
      const res = await ask({
        data: {
          lang,
          question,
          guide: guide.id,
          context: {
            title: loc.title,
            city: loc.city,
            description: loc.description,
            historical_info: loc.historical_info,
          },
        },
      });
      if (res.error === "rate_limited") {
        setThread((p) => [...p, { role: "assistant", content: "Rate limit — please try again in a moment." }]);
      } else if (res.error === "payment_required") {
        setThread((p) => [...p, { role: "assistant", content: "AI credits exhausted. Please add credits in Workspace settings." }]);
      } else if (res.error) {
        setThread((p) => [...p, { role: "assistant", content: "Sorry, the guide is unavailable right now." }]);
      } else {
        setThread((p) => [...p, { role: "assistant", content: res.answer }]);
      }
    } finally {
      setBusy(false);
    }
  };

  const lastAssistant = [...thread].reverse().find((m) => m.role === "assistant")?.content;

  return (
    <div className="mx-auto max-w-md pb-6">
      <div className="relative h-56 overflow-hidden">
        {loc.images[0] ? (
          <img src={loc.images[0]} alt={loc.title} className="h-full w-full object-cover" />
        ) : (
          <div className="h-full w-full bg-olive-grad" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/20 to-transparent" />
        <button
          type="button"
          onClick={() => navigate({ to: "/map" })}
          className="absolute left-3 top-3 inline-flex h-10 w-10 items-center justify-center rounded-full bg-background/80 backdrop-blur"
          aria-label={t("back")}
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
      </div>

      <div className="-mt-12 space-y-5 px-5">
        <div className="rounded-3xl bg-card p-5 shadow-warm">
          <span className="inline-flex rounded-full bg-accent/30 px-3 py-0.5 text-xs font-medium uppercase tracking-wide text-foreground">
            {t(loc.category)}
          </span>
          <h1 className="mt-2 font-display text-2xl font-bold leading-tight">{loc.title}</h1>
          <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
            <MapPin className="h-4 w-4" /> {loc.city}, {loc.country}
          </p>

          <div className="mt-4 flex items-start gap-4">
            <Avatar text={narration} autoSpeak size="sm" showControls />
            <p className="flex-1 text-sm leading-relaxed text-foreground/90">{loc.description}</p>
          </div>

          <Link
            to="/tour"
            search={{ place: loc.slug }}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 font-semibold text-primary-foreground shadow-warm"
          >
            <Camera className="h-5 w-5" />
            {t("arTour")}
          </Link>
        </div>

        {loc.historical_info && (
          <div className="rounded-3xl bg-card p-5 shadow-soft">
            <h2 className="font-display text-lg font-semibold">{t("history")}</h2>
            <p className="mt-2 text-sm leading-relaxed text-foreground/90">{loc.historical_info}</p>
          </div>
        )}

        {loc.opening_hours && (
          <div className="flex items-center gap-3 rounded-2xl bg-card p-4 text-sm shadow-soft">
            <Clock className="h-4 w-4 text-primary" />
            <span><strong>{t("openingHours")}:</strong> {loc.opening_hours}</span>
          </div>
        )}

        <div className="rounded-3xl bg-card p-5 shadow-soft">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <Sparkles className="h-5 w-5 text-primary" /> {t("askAi")}
          </h2>
          {lastAssistant && (
            <div className="mt-3 rounded-2xl bg-secondary/60 p-3 text-sm leading-relaxed">
              {lastAssistant}
            </div>
          )}
          <ul className="mt-3 space-y-2">
            {thread.slice(0, -2).map((m, i) => (
              <li key={i} className={`text-xs ${m.role === "user" ? "text-foreground" : "text-muted-foreground"}`}>
                <strong>{m.role === "user" ? "•" : "—"}</strong> {m.content}
              </li>
            ))}
          </ul>
          <form onSubmit={onAsk} className="mt-3 flex gap-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("askPlaceholder")}
              className="flex-1 rounded-full border border-border bg-background px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <button
              type="submit"
              disabled={busy || !q.trim()}
              aria-label="Send question"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>

        {nearby.length > 0 && (
          <div>
            <h2 className="mb-2 px-1 font-display text-lg font-semibold">{t("nearby")}</h2>
            <ul className="space-y-2">
              {nearby.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => navigate({ to: "/location/$slug", params: { slug: n.slug } })}
                    className="flex w-full items-center justify-between rounded-2xl border border-border bg-card px-4 py-3 text-left shadow-soft hover:border-primary"
                  >
                    <span>
                      <p className="font-medium">{n.title}</p>
                      <p className="text-xs text-muted-foreground">{t(n.category)}</p>
                    </span>
                    <span className="text-xs text-muted-foreground">→</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

function dist(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
