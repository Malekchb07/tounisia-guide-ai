import { createFileRoute, Link } from "@tanstack/react-router";
import { Avatar } from "@/components/Avatar";
import { LanguageSelector } from "@/components/LanguageSelector";
import { GuideSelector } from "@/components/GuideSelector";
import { useGuide } from "@/lib/guides";
import { useI18n } from "@/lib/i18n";
import { Map, QrCode, Sparkles, ArrowRight, Mic, Camera } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "TourGuide AI — Discover Djerba & Medenine" },
      { name: "description", content: "Your pocket multilingual guide to Djerba and Medenine: scan QR codes at monuments and museums, browse beaches, hotels and restaurants on the map, and chat with an AI guide." },
      { property: "og:title", content: "TourGuide AI — Discover Djerba & Medenine" },
      { property: "og:description", content: "Your pocket multilingual guide to Djerba and Medenine — QR-coded monuments, an interactive map, and a friendly AI tourist guide." },
    ],
    links: [
      { rel: "canonical", href: "https://tounisia-guide-ai.lovable.app/" },
    ],
  }),
  component: Welcome,
});

function Welcome() {
  const { t } = useI18n();
  const { guide } = useGuide();
  return (
    <div className="mx-auto max-w-md px-5 py-6">
      <section className="relative overflow-hidden rounded-3xl bg-sunset p-6 text-primary-foreground shadow-warm">
        <div className="relative z-10 flex flex-col items-center text-center">
          <Avatar
            text={t(guide.id === "youssef" ? "intro_youssef" : "intro")}
            autoSpeak
            size="lg"
            showControls
          />
          <h1 className="mt-4 font-display text-3xl font-bold leading-tight">{t("appName")} — Your pocket guide to Djerba &amp; Medenine</h1>
          <p className="mt-1 text-sm opacity-95">{t("tagline")}</p>
        </div>
        <div className="pointer-events-none absolute -bottom-10 -right-10 h-40 w-40 rounded-full bg-accent/40 blur-2xl" />
      </section>

      <section className="mt-6 rounded-3xl bg-card p-5 shadow-soft">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {t("chooseGuide")}
        </h2>
        <GuideSelector />
      </section>

      <section className="mt-6 rounded-3xl bg-card p-5 shadow-soft">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {t("chooseLanguage")}
        </h2>
        <LanguageSelector />
      </section>

      <section className="mt-6 grid grid-cols-1 gap-3">
        <ActionCard to="/tour" icon={Camera} title={t("arTour")} />
        <ActionCard to="/map" icon={Map} title={t("openMap")} />
        <ActionCard to="/scan" icon={QrCode} title={t("scanQr")} />
        <ActionCard to="/assistant" icon={Sparkles} title={t("askAi")} />
        <ActionCard to="/voice-test" icon={Mic} title={t("voiceTest")} />
      </section>

      <section className="mt-6 text-center text-xs text-muted-foreground">
        <Link to="/admin" className="underline-offset-2 hover:underline">{t("admin")}</Link>
      </section>
    </div>
  );
}

function ActionCard({ to, icon: Icon, title }: { to: string; icon: typeof Map; title: string }) {
  return (
    <Link
      to={to}
      className="group flex items-center justify-between rounded-2xl border border-border bg-card px-5 py-4 shadow-soft transition hover:border-primary hover:shadow-warm"
    >
      <span className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-primary">
          <Icon className="h-5 w-5" />
        </span>
        <span className="font-medium">{title}</span>
      </span>
      <ArrowRight className="h-5 w-5 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-primary" />
    </Link>
  );
}
