import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { QrCode } from "lucide-react";

export const Route = createFileRoute("/scan")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "Scan QR — TourGuide AI" },
      { name: "description", content: "Scan a location QR code at any Djerba or Medenine landmark to instantly open its multilingual interactive guide." },
      { property: "og:title", content: "Scan QR — TourGuide AI" },
      { property: "og:description", content: "Scan a location QR code to open its interactive multilingual guide." },
    ],
    links: [
      { rel: "canonical", href: "https://tounisia-guide-ai.lovable.app/scan" },
    ],
  }),
  component: ScanPage,
});

function ScanPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const containerId = "qr-reader";
  const [error, setError] = useState<string | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scannerRef = useRef<any>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;
        const scanner = new Html5Qrcode(containerId);
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (decoded) => {
            // Accept tour links (/tour?place=slug&point=n), location URLs, or a bare slug.
            let slug = decoded.trim();
            try {
              const u = new URL(decoded);
              const parts = u.pathname.split("/").filter(Boolean);
              if (parts[parts.length - 1] === "tour") {
                const place = u.searchParams.get("place") ?? undefined;
                const point = Number(u.searchParams.get("point")) || undefined;
                scanner.stop().catch(() => {});
                navigate({ to: "/tour", search: { place, point } });
                return;
              }
              const idx = parts.indexOf("location");
              if (idx >= 0 && parts[idx + 1]) slug = parts[idx + 1];
            } catch {
              // not a URL — treat as slug
            }
            scanner.stop().catch(() => {});
            navigate({ to: "/location/$slug", params: { slug } });
          },
          () => {},
        );
      } catch (e) {
        console.error(e);
        setError(t("permissionNeeded"));
      }
    })();
    return () => {
      cancelled = true;
      const s = scannerRef.current;
      if (s) s.stop().catch(() => {}).then(() => s.clear?.());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto max-w-md px-5 py-5">
      <div className="rounded-3xl bg-card p-4 shadow-soft">
        <div className="flex items-center gap-2">
          <QrCode className="h-5 w-5 text-primary" />
          <h1 className="font-display text-xl font-semibold">{t("scanQr")}</h1>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{t("pointCamera")}</p>
        <div id={containerId} className="mt-4 overflow-hidden rounded-2xl bg-black" style={{ minHeight: 320 }} />
        {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
      </div>
    </div>
  );
}
