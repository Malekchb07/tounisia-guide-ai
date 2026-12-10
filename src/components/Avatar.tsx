import { Volume2, Square, RotateCcw } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { GuideFigure } from "@/components/GuideFigure";
import { useGuide } from "@/lib/guides";
import { useGuideSpeech } from "@/hooks/use-guide-speech";

type Props = {
  text?: string;
  autoSpeak?: boolean;
  size?: "sm" | "md" | "lg";
  showControls?: boolean;
};

export function Avatar({ text, autoSpeak = false, size = "md", showControls = true }: Props) {
  const { t } = useI18n();
  const { guide } = useGuide();
  const { speaking, blocked, mouth, speak, stop, retrySpeak } = useGuideSpeech({ text, autoSpeak });

  const dim =
    size === "lg" ? "h-[340px] w-[272px]" : size === "sm" ? "h-[120px] w-24" : "h-56 w-[180px]";

  return (
    <div className="flex flex-col items-center gap-3">
      <div className={`relative ${dim} avatar-bob`}>
        <div className="absolute inset-x-2 bottom-0 top-6 rounded-t-full bg-sunset opacity-30 blur-2xl" />
        <GuideFigure
          guide={guide}
          mouth={mouth}
          speaking={speaking}
          className="relative h-full w-full drop-shadow-xl"
        />
      </div>
      {showControls && text && (
        <button
          type="button"
          data-avatar-speech-control="true"
          onClick={speaking ? stop : speak}
          className="inline-flex items-center gap-2 rounded-full bg-card px-4 py-2 text-sm font-medium text-foreground shadow-soft transition hover:bg-secondary"
        >
          {speaking ? <Square className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          {speaking ? t("stop") : t("listen")}
        </button>
      )}
      {blocked && (
        <button
          type="button"
          data-avatar-speech-control="true"
          onClick={retrySpeak}
          className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-soft transition hover:bg-primary/90"
        >
          <RotateCcw className="h-4 w-4" />
          {t("trySpeaking")}
        </button>
      )}
    </div>
  );
}
