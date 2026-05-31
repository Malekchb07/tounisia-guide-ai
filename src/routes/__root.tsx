import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { I18nProvider } from "@/lib/i18n";
import { installSpeechWarmupListeners, preloadSpeechVoices } from "@/lib/speech";
import { Toaster } from "@/components/ui/sonner";
import { TopBar, BottomNav } from "@/components/Chrome";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <p className="mt-4 text-muted-foreground">This place doesn't exist on our map.</p>
        <Link
          to="/"
          className="mt-6 inline-flex rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground"
        >
          Home
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-xl font-semibold">Something went wrong</h1>
        <p className="mt-2 text-sm text-muted-foreground">{error.message}</p>
        <button
          onClick={() => {
            router.invalidate();
            reset();
          }}
          className="mt-6 rounded-full bg-primary px-5 py-2 text-sm font-medium text-primary-foreground"
        >
          Try again
        </button>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#c4654a" },
      { title: "TourGuide AI — Djerba & Medenine" },
      {
        name: "description",
        content:
          "Multilingual mobile guide to Djerba and Medenine — monuments, museums, beaches, hotels and restaurants, with a friendly AI guide.",
      },
      { property: "og:title", content: "TourGuide AI — Djerba & Medenine" },
      {
        property: "og:description",
        content: "Discover Djerba and Medenine with an AI tourist guide.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: "TourGuide AI — Djerba & Medenine" },
      { name: "description", content: "TourGuide AI is a mobile tourism app that uses QR codes to unlock interactive guides for attractions." },
      { property: "og:description", content: "TourGuide AI is a mobile tourism app that uses QR codes to unlock interactive guides for attractions." },
      { name: "twitter:description", content: "TourGuide AI is a mobile tourism app that uses QR codes to unlock interactive guides for attractions." },
      { property: "og:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/7PPnitc1ljaAsCFoJXNXIsDawrD3/social-images/social-1780243407231-app_tourist.webp" },
      { name: "twitter:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/7PPnitc1ljaAsCFoJXNXIsDawrD3/social-images/social-1780243407231-app_tourist.webp" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,700&family=Manrope:wght@400;500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  useEffect(() => {
    void preloadSpeechVoices();
    return installSpeechWarmupListeners();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <div className="flex min-h-dvh flex-col bg-sea">
          <TopBar />
          <main className="flex-1">
            <Outlet />
          </main>
          <BottomNav />
        </div>
        <Toaster />
      </I18nProvider>
    </QueryClientProvider>
  );
}
