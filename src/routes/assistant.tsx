import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { askAssistant } from "@/lib/assistant.functions";
import { useGuide } from "@/lib/guides";
import { Avatar } from "@/components/Avatar";
import { useI18n } from "@/lib/i18n";
import { Send } from "lucide-react";

export const Route = createFileRoute("/assistant")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "AI Guide — TourGuide AI" },
      { name: "description", content: "Chat with Yasmine, your multilingual AI tourist guide for Djerba and Medenine. Ask about monuments, museums, food, beaches and local culture." },
      { property: "og:title", content: "AI Guide — TourGuide AI" },
      { property: "og:description", content: "Chat with Yasmine, the multilingual AI tourist guide for Djerba and Medenine." },
    ],
    links: [
      { rel: "canonical", href: "https://tounisia-guide-ai.lovable.app/assistant" },
    ],
  }),
  component: AssistantPage,
});

function AssistantPage() {
  const { t, lang } = useI18n();
  const { guide } = useGuide();
  const ask = useServerFn(askAssistant);
  const [q, setQ] = useState("");
  const [thread, setThread] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const question = q.trim();
    if (!question || busy) return;
    setBusy(true);
    setThread((p) => [...p, { role: "user", content: question }]);
    setQ("");
    const res = await ask({ data: { lang, question, guide: guide.id } });
    if (res.error === "rate_limited") {
      setThread((p) => [...p, { role: "assistant", content: "Rate limit — please try again." }]);
    } else if (res.error === "payment_required") {
      setThread((p) => [...p, { role: "assistant", content: "AI credits exhausted." }]);
    } else if (res.error) {
      setThread((p) => [...p, { role: "assistant", content: "Sorry, unavailable." }]);
    } else {
      setThread((p) => [...p, { role: "assistant", content: res.answer }]);
    }
    setBusy(false);
  };

  const latest = [...thread].reverse().find((m) => m.role === "assistant")?.content;

  return (
    <div className="mx-auto max-w-md px-5 py-5">
      <h1 className="sr-only">AI Tourist Guide for Djerba &amp; Medenine</h1>
      <div className="rounded-3xl bg-sunset p-5 text-primary-foreground shadow-warm">
        <div className="flex flex-col items-center text-center">
          <Avatar text={latest} autoSpeak={!!latest} size="md" showControls />
          <p className="mt-3 text-sm opacity-95">{t(guide.id === "youssef" ? "yourGuide_youssef" : "yourGuide")}</p>
        </div>
      </div>

      <ul className="mt-5 space-y-3">
        {thread.map((m, i) => (
          <li key={i} className={`rounded-2xl px-4 py-3 text-sm shadow-soft ${
            m.role === "user" ? "ml-8 bg-primary text-primary-foreground" : "mr-8 bg-card"
          }`}>
            {m.content}
          </li>
        ))}
      </ul>

      <form onSubmit={onSubmit} className="sticky bottom-2 mt-5 flex gap-2 rounded-full bg-card p-2 shadow-warm">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("askPlaceholder")}
          className="flex-1 rounded-full bg-transparent px-4 py-2 text-sm focus:outline-none"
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
  );
}
