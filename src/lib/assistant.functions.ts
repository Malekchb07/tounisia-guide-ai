import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const LANG_NAMES: Record<string, string> = {
  en: "English",
  fr: "French",
  ar: "Arabic",
  it: "Italian",
  de: "German",
  es: "Spanish",
};

export const askAssistant = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      lang: z.enum(["en", "fr", "ar", "it", "de", "es"]),
      guide: z.enum(["yasmine", "youssef"]).optional(),
      question: z.string().min(1).max(1000),
      context: z
        .object({
          title: z.string().max(200),
          city: z.string().max(120).optional(),
          description: z.string().max(2000).optional(),
          historical_info: z.string().max(3000).nullable().optional(),
        })
        .optional(),
    }),
  )
  .handler(async ({ data }) => {
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) {
      return { answer: "AI is not configured.", error: "missing_api_key" as const };
    }
    const langName = LANG_NAMES[data.lang] ?? "English";
    const guideName = data.guide === "youssef" ? "Youssef" : "Yasmine";
    const sys = `You are ${guideName}, a warm, knowledgeable tourist guide for Djerba and Medenine, Tunisia. Always reply in ${langName}. Keep answers concise (max 4 short paragraphs), friendly, and grounded in well-known facts. If you don't know, say so politely.`;
    const ctx = data.context
      ? `Current place: ${data.context.title}${data.context.city ? `, ${data.context.city}` : ""}.\nAbout: ${data.context.description ?? ""}\nHistory: ${data.context.historical_info ?? ""}`
      : "No specific place selected.";

    try {
      const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-3-flash-preview",
          messages: [
            { role: "system", content: sys },
            { role: "system", content: ctx },
            { role: "user", content: data.question },
          ],
        }),
      });
      if (res.status === 429) return { answer: "", error: "rate_limited" as const };
      if (res.status === 402) return { answer: "", error: "payment_required" as const };
      if (!res.ok) {
        console.error("AI gateway error", res.status, await res.text());
        return { answer: "", error: "ai_error" as const };
      }
      const json = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const answer = json.choices?.[0]?.message?.content?.trim() ?? "";
      return { answer, error: null };
    } catch (e) {
      console.error("assistant error", e);
      return { answer: "", error: "ai_error" as const };
    }
  });
