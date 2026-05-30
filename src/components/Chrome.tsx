import { Link, useRouterState } from "@tanstack/react-router";
import { LanguageSelector } from "./LanguageSelector";
import { useI18n } from "@/lib/i18n";
import { Map, QrCode, Sparkles, Compass } from "lucide-react";

export function TopBar() {
  const { t } = useI18n();
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <Link to="/" className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-sunset text-primary-foreground shadow-warm">
            <Compass className="h-5 w-5" />
          </div>
          <span className="font-display text-lg font-semibold tracking-tight">{t("appName")}</span>
        </Link>
        <LanguageSelector compact />
      </div>
    </header>
  );
}

export function BottomNav() {
  const { t } = useI18n();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const items = [
    { to: "/", label: t("start"), icon: Compass },
    { to: "/map", label: t("openMap"), icon: Map },
    { to: "/scan", label: t("scanQr"), icon: QrCode },
    { to: "/assistant", label: t("askAi"), icon: Sparkles },
  ] as const;
  return (
    <nav className="sticky bottom-0 z-40 border-t border-border/60 bg-background/95 backdrop-blur">
      <ul className="mx-auto grid max-w-5xl grid-cols-4">
        {items.map((it) => {
          const Icon = it.icon;
          const active = path === it.to || (it.to !== "/" && path.startsWith(it.to));
          return (
            <li key={it.to}>
              <Link
                to={it.to}
                className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition ${
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="h-5 w-5" />
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
