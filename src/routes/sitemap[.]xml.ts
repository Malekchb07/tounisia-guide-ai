import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const BASE_URL = "https://tounisia-guide-ai.lovable.app";

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const staticPaths = ["/", "/map", "/scan", "/assistant", "/voice-test"];

        let locationPaths: string[] = [];
        try {
          const { data } = await supabaseAdmin
            .from("locations")
            .select("slug");
          locationPaths = (data ?? [])
            .map((r) => r.slug)
            .filter(Boolean)
            .map((slug) => `/location/${slug}`);
        } catch {
          // sitemap should still render if DB is unavailable
        }

        const urls = [...staticPaths, ...locationPaths]
          .map((p) => `  <url><loc>${BASE_URL}${p}</loc></url>`)
          .join("\n");

        const xml =
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`;

        return new Response(xml, {
          headers: { "Content-Type": "application/xml", "Cache-Control": "public, max-age=3600" },
        });
      },
    },
  },
});
