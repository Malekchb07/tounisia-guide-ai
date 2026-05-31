import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const QuerySchema = z.object({
  text: z.string().trim().min(1).max(240),
  lang: z.enum(["en", "fr", "ar", "it", "de", "es"]),
});

export const Route = createFileRoute("/api/public/tts")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const parsed = QuerySchema.safeParse({
          text: url.searchParams.get("text") ?? "",
          lang: url.searchParams.get("lang") ?? "en",
        });

        if (!parsed.success) {
          return new Response("Invalid TTS request", { status: 400 });
        }

        const upstream = new URL("https://translate.google.com/translate_tts");
        upstream.searchParams.set("ie", "UTF-8");
        upstream.searchParams.set("client", "tw-ob");
        upstream.searchParams.set("tl", parsed.data.lang);
        upstream.searchParams.set("q", parsed.data.text);

        const response = await fetch(upstream, {
          headers: {
            "User-Agent": "Mozilla/5.0",
            Accept: "audio/mpeg,audio/*;q=0.9,*/*;q=0.8",
          },
        });

        if (!response.ok) {
          return new Response("TTS unavailable", { status: 502 });
        }

        return new Response(await response.arrayBuffer(), {
          headers: {
            "Content-Type": response.headers.get("content-type") ?? "audio/mpeg",
            "Cache-Control": "public, max-age=86400",
          },
        });
      },
    },
  },
});
