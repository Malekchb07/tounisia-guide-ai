import { useEffect, useRef, useState } from "react";
import { useI18n, LANGUAGES, type Lang } from "@/lib/i18n";
import { Volume2, Square, RotateCcw } from "lucide-react";

type Props = {
  text?: string;
  autoSpeak?: boolean;
  size?: "sm" | "md" | "lg";
  showControls?: boolean;
};

function pickVoice(lang: Lang): SpeechSynthesisVoice | undefined {
  if (typeof window === "undefined") return undefined;
  const voices = window.speechSynthesis?.getVoices?.() ?? [];
  const target = LANGUAGES.find((l) => l.code === lang)?.bcp47 ?? "en-US";
  return (
    voices.find((v) => v.lang === target) ||
    voices.find((v) => v.lang.startsWith(target.slice(0, 2)))
  );
}

export function Avatar({ text, autoSpeak = false, size = "md", showControls = true }: Props) {
  const { lang, t } = useI18n();
  const [speaking, setSpeaking] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speakingRef = useRef(false);

  useEffect(() => { speakingRef.current = speaking; }, [speaking]);

  const dim = size === "lg" ? "h-44 w-44" : size === "sm" ? "h-20 w-20" : "h-32 w-32";

  const playBeep = () => {
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = 660;
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.2, ctx.currentTime + 0.05);
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 1);
      osc.connect(gain).connect(ctx.destination);
      setSpeaking(true);
      osc.start();
      osc.stop(ctx.currentTime + 1.05);
      osc.onended = () => { setSpeaking(false); ctx.close(); };
    } catch {
      setSpeaking(false);
    }
  };

  const doSpeak = () => {
    if (typeof window === "undefined" || !text) return;
    if (!("speechSynthesis" in window)) { playBeep(); return; }
    const synth = window.speechSynthesis;
    try { synth.cancel(); } catch {}
    try { synth.resume(); } catch {}
    const u = new SpeechSynthesisUtterance(text);
    const bcp = LANGUAGES.find((l) => l.code === lang)?.bcp47 ?? "en-US";
    const v = pickVoice(lang);
    if (v) u.voice = v;
    u.lang = bcp;
    u.rate = 0.98;
    u.pitch = 1.05;
    let started = false;
    u.onstart = () => { started = true; setSpeaking(true); };
    u.onend = () => setSpeaking(false);
    u.onerror = () => { setSpeaking(false); if (!started) playBeep(); };
    utteranceRef.current = u;
    setTimeout(() => synth.speak(u), 60);
    // Fallback to beep if TTS never starts (mobile autoplay block / missing voices)
    setTimeout(() => { if (!started) playBeep(); }, 1500);
  };

  const speak = () => {
    setBlocked(false);
    if (typeof window === "undefined") return;
    if (!("speechSynthesis" in window)) { doSpeak(); return; }
    const synth = window.speechSynthesis;
    if (synth.getVoices().length === 0) {
      const handler = () => {
        synth.removeEventListener("voiceschanged", handler);
        doSpeak();
      };
      synth.addEventListener("voiceschanged", handler);
      synth.getVoices();
      setTimeout(doSpeak, 600);
    } else {
      doSpeak();
    }
  };

  const retrySpeak = () => {
    setBlocked(false);
    speak();
  };

  const stop = () => {
    if (typeof window !== "undefined") {
      try { window.speechSynthesis?.cancel(); } catch {}
    }
    setSpeaking(false);
  };

  useEffect(() => {
    if (!autoSpeak || !text) return;
    let spoken = false;
    let checkId: ReturnType<typeof setTimeout>;

    const trigger = () => {
      if (spoken) return;
      spoken = true;
      setBlocked(false);
      doSpeak();
      cleanup();
    };

    const cleanup = () => {
      window.removeEventListener("pointerdown", trigger);
      window.removeEventListener("keydown", trigger);
      window.removeEventListener("touchstart", trigger);
      window.removeEventListener("scroll", trigger);
    };

    const id = setTimeout(() => {
      speak();
      // If nothing audibly plays after a generous window, show retry control
      checkId = setTimeout(() => {
        if (!speakingRef.current) {
          setBlocked(true);
        } else {
          spoken = true;
        }
      }, 2200);

      setTimeout(() => {
        if (!spoken) {
          window.addEventListener("pointerdown", trigger);
          window.addEventListener("keydown", trigger);
          window.addEventListener("touchstart", trigger);
          window.addEventListener("scroll", trigger);
        }
      }, 500);
    }, 300);

    return () => {
      clearTimeout(id);
      clearTimeout(checkId);
      cleanup();
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, lang, autoSpeak]);

  useEffect(() => () => stop(), []);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className={`relative ${dim} avatar-bob`}>
        {/* Soft halo */}
        <div className="absolute inset-0 rounded-full bg-sunset opacity-30 blur-2xl" />
        <svg viewBox="0 0 200 200" className="relative h-full w-full drop-shadow-xl" aria-hidden>
          <defs>
            <linearGradient id="skin" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#f5d6b8" />
              <stop offset="1" stopColor="#e0b08a" />
            </linearGradient>
            <linearGradient id="scarf" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="oklch(0.585 0.155 38)" />
              <stop offset="1" stopColor="oklch(0.42 0.12 28)" />
            </linearGradient>
            <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="oklch(0.82 0.13 84)" />
              <stop offset="1" stopColor="oklch(0.974 0.014 80)" />
            </linearGradient>
          </defs>
          <circle cx="100" cy="100" r="96" fill="url(#bg)" />
          {/* Headscarf */}
          <path d="M40 110 C40 60, 160 60, 160 110 L160 150 C160 175, 130 190, 100 190 C70 190, 40 175, 40 150 Z" fill="url(#scarf)" />
          {/* Face */}
          <ellipse cx="100" cy="115" rx="44" ry="50" fill="url(#skin)" />
          {/* Hair edge */}
          <path d="M60 90 Q100 75 140 90 L140 100 Q100 88 60 100 Z" fill="oklch(0.27 0.04 145)" opacity="0.6" />
          {/* Eyes */}
          <g>
            <ellipse cx="84" cy="112" rx="4" ry={speaking ? 4 : 5} fill="#2b1d12" />
            <ellipse cx="116" cy="112" rx="4" ry={speaking ? 4 : 5} fill="#2b1d12" />
          </g>
          {/* Blush */}
          <circle cx="74" cy="132" r="6" fill="oklch(0.7 0.13 25)" opacity="0.35" />
          <circle cx="126" cy="132" r="6" fill="oklch(0.7 0.13 25)" opacity="0.35" />
          {/* Mouth (animated) */}
          <g style={{ transformOrigin: "100px 148px" }} className={speaking ? "avatar-mouth-talking" : ""}>
            <ellipse cx="100" cy="148" rx="11" ry={speaking ? 7 : 2.5} fill="#7a2a1a" />
          </g>
          {/* Earring */}
          <circle cx="56" cy="130" r="3" fill="oklch(0.82 0.13 84)" />
          <circle cx="144" cy="130" r="3" fill="oklch(0.82 0.13 84)" />
        </svg>
      </div>
      {showControls && text && (
        <button
          type="button"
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
